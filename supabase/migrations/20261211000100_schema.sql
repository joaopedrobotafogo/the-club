-- THE CLUB — estrutura base do universo
-- Módulos: mundo/séries/temporadas, pessoas (jogadores/treinadores), clubes (escudo/uniformes/cargos),
-- competições/partidas/lances, vestiário/relações, mercado/finanças, imprensa, histórico.
-- Regra geral: todos os usuários logados LEEM o universo; ESCRITA só por funções (RPC) com as regras do jogo.
-- Exceção: mensagens do vestiário (insert direto, só membro do clube).

create extension if not exists pgcrypto;

-- ============================================================ MUNDO
create table worlds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  settings jsonb not null default '{
    "clubs_per_division": 15,
    "promoted": 3,
    "relegated": 3,
    "squad_size": 12,
    "max_squad": 18,
    "match_minutes": 40,
    "decision_seconds": 20,
    "trainings_per_day": 3
  }',
  current_season_id uuid,
  created_at timestamptz not null default now()
);

create table divisions (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  code text not null check (code in ('A','B','C','D')),
  tier int not null,
  name text not null,
  base_budget bigint not null,
  npc_min int not null,
  npc_max int not null,
  unique (world_id, code)
);

create table seasons (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  number int not null,
  year int not null,
  status text not null default 'pre' check (status in ('pre','andamento','encerrada')),
  starts_at date,
  ends_at date,
  created_at timestamptz not null default now(),
  unique (world_id, number)
);
alter table worlds add constraint worlds_current_season_fk foreign key (current_season_id) references seasons(id);

-- ============================================================ PERFIS
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================ CLUBES
create table clubs (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  division_id uuid references divisions(id),          -- null = fora das séries
  status text not null default 'ativo' check (status in ('ativo','aguardando','fora')),
  kind text not null default 'real' check (kind in ('real','usuario')),
  name text not null,
  short_name text not null,
  tag text not null check (char_length(tag) between 2 and 4),
  city text,
  state text,
  country text not null default 'Brasil',
  founded_year int,
  stadium text,
  nickname text,
  colors jsonb not null default '{"primary":"#1f8f4a","secondary":"#ffffff","accent":"#111111"}',
  history text,
  philosophy text,
  crest_path text,                 -- PNG enviado (bucket crests); se nulo usa crest_design
  crest_version int not null default 0,
  crest_design jsonb,              -- escudo feito no editor
  budget bigint not null default 0,
  fans int not null default 1000,
  reputation int not null default 50 check (reputation between 1 and 100),
  morale int not null default 60 check (morale between 0 and 100),
  formation text not null default '2-3-1',
  play_style text not null default 'equilibrado',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index on clubs (world_id, division_id);
create unique index clubs_world_name_uq on clubs (world_id, lower(name));

create table club_kits (
  club_id uuid not null references clubs(id) on delete cascade,
  kind text not null check (kind in ('titular','reserva','terceiro','goleiro')),
  design jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (club_id, kind)
);

-- ============================================================ PESSOAS
create table players (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,   -- null = NPC
  club_id uuid references clubs(id) on delete set null,
  first_name text not null,
  last_name text not null,
  nickname text not null,
  age int not null check (age between 15 and 45),
  nationality text not null default 'Brasil',
  shirt_number int check (shirt_number between 1 and 99),
  foot text not null default 'D' check (foot in ('D','E','A')),
  height_cm int not null default 178 check (height_cm between 150 and 210),
  weight_kg int not null default 74 check (weight_kg between 50 and 120),
  position text not null check (position in ('GOL','ZAG','LAT','VOL','MEI','PON','ATA')),
  specialization text,
  personality text not null default 'profissional',
  appearance jsonb not null default '{}',
  attrs jsonb not null,
  overall int not null default 40,
  level int not null default 1,
  xp int not null default 0,
  attr_points int not null default 0,
  condition int not null default 100 check (condition between 0 and 100),   -- condição física
  morale int not null default 60 check (morale between 0 and 100),
  popularity int not null default 10 check (popularity between 0 and 100),  -- torcida
  respect int not null default 30 check (respect between 0 and 100),        -- companheiros
  prestige int not null default 10 check (prestige between 0 and 100),      -- mercado
  market_value bigint not null default 0,
  injured_until date,
  is_coach boolean not null default false,   -- humano que também é treinador
  real_ref text,                             -- referência do jogador real (importação)
  created_at timestamptz not null default now(),
  unique (world_id, user_id)
);
create index on players (club_id);
create index on players (world_id, overall desc);

create table coaches (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  club_id uuid references clubs(id) on delete set null,
  is_ai boolean not null default true,
  player_id uuid references players(id) on delete cascade,   -- treinador humano = jogador do clube
  name text not null,
  age int not null default 50,
  nationality text not null default 'Brasil',
  appearance jsonb not null default '{}',
  personality text not null default 'equilibrado'
    check (personality in ('ofensivo','defensivo','equilibrado','disciplinador','motivador','autoritario','estrategista')),
  philosophy text,
  preferred_formation text not null default '2-3-1',
  reputation int not null default 50 check (reputation between 1 and 100),
  experience int not null default 1,
  status text not null default 'ativo' check (status in ('ativo','livre','aposentado')),
  created_at timestamptz not null default now()
);
create unique index coaches_one_active_per_club on coaches (club_id) where status = 'ativo' and club_id is not null;

-- Carreira (jogador ou treinador) por clube — nunca é apagada
create table career_entries (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  player_id uuid references players(id) on delete cascade,
  coach_id uuid references coaches(id) on delete cascade,
  club_id uuid references clubs(id) on delete set null,
  club_name text not null,
  role text not null default 'jogador',
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  note text
);

-- ============================================================ CARGOS E POLÍTICA
create table club_roles (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  role text not null check (role in ('presidente','diretor','treinador','capitao','vice_capitao','comissao')),
  player_id uuid references players(id) on delete cascade,
  coach_id uuid references coaches(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index club_roles_unique_active on club_roles (club_id, role)
  where ended_at is null and role <> 'comissao';

create table club_join_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  message text,
  status text not null default 'pendente' check (status in ('pendente','aceito','recusado','cancelado')),
  decided_by uuid references players(id),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index join_req_one_pending on club_join_requests (club_id, player_id) where status = 'pendente';

create table votes (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  kind text not null,               -- treinador, capitao, livre…
  title text not null,
  options jsonb not null,           -- [{id, label, player_id?}]
  status text not null default 'aberta' check (status in ('aberta','encerrada')),
  result jsonb,
  created_by uuid references players(id),
  closes_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table vote_ballots (
  vote_id uuid not null references votes(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  option_id text not null,
  created_at timestamptz not null default now(),
  primary key (vote_id, player_id)
);

-- ============================================================ CONTRATOS / MERCADO / FINANÇAS
create table contracts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  club_id uuid not null references clubs(id) on delete cascade,
  salary bigint not null default 0,          -- por mês, em reais
  release_clause bigint not null default 0,
  starts_season int not null,
  ends_season int not null,
  is_loan boolean not null default false,
  status text not null default 'ativo' check (status in ('ativo','encerrado','rescindido')),
  created_at timestamptz not null default now()
);
create unique index contracts_one_active on contracts (player_id) where status = 'ativo';

create table transfer_offers (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  buyer_club_id uuid not null references clubs(id) on delete cascade,
  seller_club_id uuid references clubs(id) on delete set null,
  kind text not null default 'transferencia' check (kind in ('transferencia','emprestimo','livre')),
  fee bigint not null default 0,
  salary bigint not null default 0,
  contract_seasons int not null default 1,
  status text not null default 'pendente'
    check (status in ('pendente','aceita_clube','aceita','recusada','contraproposta','cancelada','expirada')),
  parent_id uuid references transfer_offers(id),
  message text,
  created_by uuid references players(id),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create table finance_ledger (
  id bigserial primary key,
  club_id uuid not null references clubs(id) on delete cascade,
  season_id uuid references seasons(id),
  amount bigint not null,
  kind text not null,      -- bilheteria, salario, transferencia, premio, patrocinio…
  description text,
  created_at timestamptz not null default now()
);

-- ============================================================ COMPETIÇÕES E PARTIDAS
create table competitions (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  season_id uuid not null references seasons(id) on delete cascade,
  kind text not null check (kind in ('liga','copa','supercopa','internacional','amistoso','torneio')),
  division_id uuid references divisions(id),
  name text not null,
  status text not null default 'agendada' check (status in ('agendada','andamento','encerrada')),
  created_at timestamptz not null default now()
);

create table competition_entries (
  competition_id uuid not null references competitions(id) on delete cascade,
  club_id uuid not null references clubs(id) on delete cascade,
  played int not null default 0,
  won int not null default 0,
  drawn int not null default 0,
  lost int not null default 0,
  goals_for int not null default 0,
  goals_against int not null default 0,
  points int not null default 0,
  primary key (competition_id, club_id)
);

create table matches (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  season_id uuid references seasons(id) on delete cascade,
  competition_id uuid references competitions(id) on delete cascade,
  round int,
  home_club_id uuid not null references clubs(id),
  away_club_id uuid not null references clubs(id),
  scheduled_at timestamptz,
  status text not null default 'agendada' check (status in ('agendada','ao_vivo','encerrada','adiada')),
  minute int not null default 0,
  home_goals int not null default 0,
  away_goals int not null default 0,
  seed bigint not null default (floor(random() * 2147483647))::bigint,
  mvp_player_id uuid references players(id),
  live_state jsonb,
  started_at timestamptz,
  finished_at timestamptz
);
create index on matches (competition_id, round);
create index on matches (home_club_id);
create index on matches (away_club_id);

create table lineups (
  match_id uuid not null references matches(id) on delete cascade,
  club_id uuid not null references clubs(id) on delete cascade,
  formation text not null,
  starters uuid[] not null,
  bench uuid[] not null default '{}',
  captain_id uuid references players(id),
  tactic jsonb not null default '{}',
  set_by uuid references players(id),       -- null = treinador IA
  created_at timestamptz not null default now(),
  primary key (match_id, club_id)
);

create table match_events (
  id bigserial primary key,
  match_id uuid not null references matches(id) on delete cascade,
  minute int not null,
  kind text not null,   -- gol, chance, defesa, cartao_amarelo, cartao_vermelho, lesao, substituicao, decisao, apito
  club_id uuid references clubs(id),
  player_id uuid references players(id),
  assist_player_id uuid references players(id),
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on match_events (match_id, minute);

-- O momento do jogador humano: 4 decisões sorteadas + barrinha de precisão
create table match_decisions (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references matches(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  minute int not null,
  situation text not null,                 -- contra-ataque, cara a cara, falta frontal…
  options jsonb not null,                  -- 4 opções [{id,label,attr,difficulty}]
  chosen_option text,
  timing numeric(4,3),                     -- 0..1 (1 = no centro do verde)
  outcome text,                            -- gol, defesa, passe_certo, perdeu…
  auto boolean not null default false,     -- decidido pela IA (jogador ausente)
  expires_at timestamptz not null,
  resolved_at timestamptz
);
create index on match_decisions (player_id) where resolved_at is null;

create table match_player_stats (
  match_id uuid not null references matches(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  club_id uuid not null references clubs(id) on delete cascade,
  minutes int not null default 0,
  goals int not null default 0,
  assists int not null default 0,
  shots int not null default 0,
  key_passes int not null default 0,
  tackles int not null default 0,
  saves int not null default 0,
  yellow int not null default 0,
  red int not null default 0,
  rating numeric(3,1) not null default 6.0,
  xp_gained int not null default 0,
  primary key (match_id, player_id)
);

-- ============================================================ TREINO / PROGRESSÃO / CONDIÇÃO
create table training_sessions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  kind text not null check (kind in ('finalizacao','dribles','passes','penaltis','defesa','goleiro','fisico')),
  attempts int not null,
  successes int not null,
  score int not null,
  xp int not null,
  created_at timestamptz not null default now()
);
create index on training_sessions (player_id, created_at desc);

create table xp_log (
  id bigserial primary key,
  player_id uuid not null references players(id) on delete cascade,
  amount int not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create table injuries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  match_id uuid references matches(id) on delete set null,
  kind text not null,
  severity int not null check (severity between 1 and 5),
  starts_at date not null default current_date,
  ends_at date not null,
  created_at timestamptz not null default now()
);

-- ============================================================ VESTIÁRIO E RELAÇÕES
create table relationships (
  player_a uuid not null references players(id) on delete cascade,
  player_b uuid not null references players(id) on delete cascade,
  friendship int not null default 0 check (friendship between -100 and 100),   -- negativo = inimizade
  respect int not null default 0 check (respect between -100 and 100),
  trust int not null default 0 check (trust between -100 and 100),             -- negativo = desconfiança
  rivalry int not null default 0 check (rivalry between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (player_a, player_b),
  check (player_a < player_b)
);

create table locker_messages (
  id bigserial primary key,
  club_id uuid not null references clubs(id) on delete cascade,
  author_player_id uuid references players(id) on delete set null,
  author_coach_id uuid references coaches(id) on delete set null,
  kind text not null default 'mensagem' check (kind in ('mensagem','treinador','diretoria','sistema','partida')),
  body text not null check (char_length(body) between 1 and 2000),
  reply_to bigint references locker_messages(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on locker_messages (club_id, created_at desc);

create table locker_events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  template text not null,
  title text not null,
  body text not null,
  involved uuid[] not null default '{}',
  options jsonb not null,             -- [{id,label,effects}]
  decider_role text,                  -- quem decide (capitao, treinador, todos…)
  status text not null default 'aberto' check (status in ('aberto','resolvido','expirado')),
  chosen_option text,
  resolved_by uuid references players(id),
  consequences jsonb,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============================================================ IMPRENSA / PRÊMIOS / HISTÓRICO
create table news (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  club_id uuid references clubs(id) on delete set null,
  player_id uuid references players(id) on delete set null,
  kind text not null default 'noticia',     -- noticia, rumor, entrevista, coletiva, analise, premio
  title text not null,
  body text,
  created_at timestamptz not null default now()
);
create index on news (world_id, created_at desc);

create table awards (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  season_id uuid not null references seasons(id) on delete cascade,
  kind text not null,       -- melhor_jogador, artilheiro, melhor_goleiro, revelacao, melhor_do_clube, melhor_contratacao, melhor_tecnico
  player_id uuid references players(id) on delete set null,
  coach_id uuid references coaches(id) on delete set null,
  club_id uuid references clubs(id) on delete set null,
  value numeric,
  created_at timestamptz not null default now()
);

create table trophies (
  id uuid primary key default gen_random_uuid(),
  world_id uuid not null references worlds(id) on delete cascade,
  season_id uuid not null references seasons(id) on delete cascade,
  competition_id uuid references competitions(id) on delete set null,
  club_id uuid references clubs(id) on delete set null,
  title text not null,
  created_at timestamptz not null default now()
);

-- Livro do universo: toda decisão importante, para sempre
create table history_log (
  id bigserial primary key,
  world_id uuid not null references worlds(id) on delete cascade,
  club_id uuid references clubs(id) on delete set null,
  player_id uuid references players(id) on delete set null,
  actor_user uuid references auth.users(id) on delete set null,
  kind text not null,
  summary text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on history_log (world_id, created_at desc);
create index on history_log (club_id, created_at desc);
