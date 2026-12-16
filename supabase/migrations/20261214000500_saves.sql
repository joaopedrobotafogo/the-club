-- ============================================================
-- THE CLUB — SAVES (14/12)
-- Cada conta tem até 5 saves. Cada save é um mundo próprio (60 clubes, temporada própria).
-- Um personagem por save (jogador ou técnico). Amigos entram no save pelo convite do clube
-- ou pelo código do save. O "mundo atual" passa a ser o save ativo da conta.
-- ============================================================
begin;

alter table worlds add column if not exists owner_id uuid references auth.users(id) on delete set null;
alter table worlds add column if not exists invite_code text;
create unique index if not exists worlds_invite_code_key on worlds (invite_code) where invite_code is not null;

create table if not exists account_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  active_world uuid references worlds(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table account_state enable row level security;
drop policy if exists account_state_own on account_state;
create policy account_state_own on account_state for select to authenticated using (user_id = auth.uid());

create table if not exists save_visits (
  user_id uuid not null references auth.users(id) on delete cascade,
  world_id uuid not null references worlds(id) on delete cascade,
  last_seen timestamptz not null default now(),
  primary key (user_id, world_id)
);
alter table save_visits enable row level security;
drop policy if exists save_visits_own on save_visits;
create policy save_visits_own on save_visits for select to authenticated using (user_id = auth.uid());

-- mundo atual = save ativo da conta (sem login / sem save: o Mundo 1)
create or replace function current_world_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select a.active_world from account_state a join worlds w on w.id = a.active_world where a.user_id = auth.uid()),
    (select id from worlds order by created_at limit 1))
$$;

-- limite de 5 saves por conta (conta o mundo em que já tem personagem)
create or replace function check_save_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and not exists (select 1 from players where user_id = new.user_id and world_id = new.world_id and id <> new.id) then
    if (select count(distinct world_id) from players where user_id = new.user_id and world_id <> new.world_id) >= 5 then
      raise exception 'Você já tem 5 saves. Apague um para começar outro.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists players_save_limit on players;
create trigger players_save_limit before insert or update of user_id on players for each row execute function check_save_limit();

create or replace function seed_world(p_name text, p_year int, p_owner uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  w uuid; s uuid; d record; c jsonb; cid uuid; comp uuid;
  data jsonb := '{
  "A": [
    ["Flamengo","Flamengo","FLA","Rio de Janeiro","RJ","#c8102e","#111111","#111111","listras_h","Maracanã","Mengão",1895,95,"#ffffff","#111111"],
    ["Palmeiras","Palmeiras","PAL","São Paulo","SP","#006437","#ffffff","#ffffff","liso","Allianz Parque","Verdão",1914,94,"#ffffff","#006437"],
    ["Botafogo","Botafogo","BOT","Rio de Janeiro","RJ","#111111","#ffffff","#ffffff","listras_v","Nilton Santos","Glorioso",1904,90,"#111111","#111111"],
    ["Corinthians","Corinthians","COR","São Paulo","SP","#ffffff","#111111","#111111","liso","Neo Química Arena","Timão",1910,90,"#111111","#ffffff"],
    ["São Paulo","São Paulo","SAO","São Paulo","SP","#ffffff","#c8102e","#111111","faixa_peito","Morumbis","Tricolor",1930,89,"#ffffff","#ffffff"],
    ["Atlético Mineiro","Atlético-MG","CAM","Belo Horizonte","MG","#111111","#ffffff","#ffffff","listras_v","Arena MRV","Galo",1908,89,"#111111","#111111"],
    ["Fluminense","Fluminense","FLU","Rio de Janeiro","RJ","#7a1c34","#0b6e3d","#ffffff","tricolor_v","Maracanã","Tricolor",1902,88,"#ffffff","#ffffff"],
    ["Grêmio","Grêmio","GRE","Porto Alegre","RS","#0d80bf","#111111","#ffffff","tricolor_v","Arena do Grêmio","Imortal",1903,87,"#111111","#ffffff"],
    ["Internacional","Internacional","INT","Porto Alegre","RS","#c8102e","#ffffff","#ffffff","liso","Beira-Rio","Colorado",1909,87,"#ffffff","#c8102e"],
    ["Cruzeiro","Cruzeiro","CRU","Belo Horizonte","MG","#0033a0","#ffffff","#ffffff","liso","Mineirão","Raposa",1921,86,"#ffffff","#ffffff"],
    ["Vasco da Gama","Vasco","VAS","Rio de Janeiro","RJ","#ffffff","#111111","#c8102e","faixa_diagonal","São Januário","Gigante da Colina",1898,85,"#ffffff","#ffffff"],
    ["Santos","Santos","SAN","Santos","SP","#ffffff","#111111","#111111","liso","Vila Belmiro","Peixe",1912,84,"#ffffff","#ffffff"],
    ["Bahia","Bahia","BAH","Salvador","BA","#ffffff","#0033a0","#c8102e","faixa_peito","Arena Fonte Nova","Esquadrão",1931,84,"#0033a0","#ffffff"],
    ["Athletico Paranaense","Athletico-PR","CAP","Curitiba","PR","#c8102e","#111111","#111111","listras_h","Ligga Arena","Furacão",1924,84,"#111111","#111111"],
    ["Red Bull Bragantino","Bragantino","RBB","Bragança Paulista","SP","#ffffff","#c8102e","#0b2a5c","liso","Nabi Abi Chedid","Massa Bruta",1928,80,"#ffffff","#ffffff"]
  ],
  "B": [
    ["Fortaleza","Fortaleza","FOR","Fortaleza","CE","#c8102e","#0033a0","#ffffff","tricolor_h","Castelão","Leão do Pici",1918,78,"#0033a0","#ffffff"],
    ["Vitória","Vitória","VIT","Salvador","BA","#c8102e","#111111","#111111","listras_h","Barradão","Leão da Barra",1899,76,"#111111","#c8102e"],
    ["Coritiba","Coritiba","CFC","Curitiba","PR","#ffffff","#00693e","#111111","faixa_peito","Couto Pereira","Coxa",1909,76,"#111111","#ffffff"],
    ["Sport Recife","Sport","SPO","Recife","PE","#c8102e","#111111","#ffd100","listras_h","Ilha do Retiro","Leão da Ilha",1905,76,"#111111","#111111"],
    ["Ceará","Ceará","CEA","Fortaleza","CE","#111111","#ffffff","#ffffff","listras_v","Castelão","Vozão",1914,76,"#111111","#ffffff"],
    ["Mirassol","Mirassol","MIR","Mirassol","SP","#ffd100","#0a7d3b","#0a7d3b","liso","Maião","Leão",1925,74,"#0a7d3b","#ffd100"],
    ["Remo","Remo","REM","Belém","PA","#0b2a5c","#ffffff","#ffffff","liso","Baenão","Leão Azul",1905,73,"#ffffff","#0b2a5c"],
    ["Chapecoense","Chapecoense","CHA","Chapecó","SC","#00843d","#ffffff","#ffffff","liso","Arena Condá","Chape",1973,72,"#ffffff","#00843d"],
    ["Goiás","Goiás","GOI","Goiânia","GO","#00843d","#ffffff","#ffffff","liso","Serrinha","Verdão",1943,72,"#ffffff","#00843d"],
    ["Juventude","Juventude","JUV","Caxias do Sul","RS","#00843d","#ffffff","#ffffff","liso","Alfredo Jaconi","Ju",1913,70,"#ffffff","#ffffff"],
    ["América Mineiro","América-MG","AME","Belo Horizonte","MG","#00843d","#ffffff","#111111","liso","Independência","Coelho",1912,70,"#111111","#00843d"],
    ["Cuiabá","Cuiabá","CUI","Cuiabá","MT","#ffd100","#00843d","#00843d","liso","Arena Pantanal","Dourado",2001,69,"#00843d","#ffd100"],
    ["Atlético Goianiense","Atlético-GO","ACG","Goiânia","GO","#c8102e","#111111","#111111","listras_v","Antônio Accioly","Dragão",1937,69,"#111111","#c8102e"],
    ["Criciúma","Criciúma","CRI","Criciúma","SC","#ffd100","#111111","#ffffff","tricolor_v","Heriberto Hülse","Tigre",1947,68,"#111111","#ffffff"],
    ["Ponte Preta","Ponte Preta","PON","Campinas","SP","#ffffff","#111111","#111111","faixa_diagonal","Moisés Lucarelli","Macaca",1900,68,"#111111","#ffffff"]
  ],
  "C": [
    ["Avaí","Avaí","AVA","Florianópolis","SC","#0059a8","#ffffff","#ffffff","listras_v","Ressacada","Leão da Ilha",1923,64,"#ffffff","#0059a8"],
    ["Novorizontino","Novorizontino","NOV","Novo Horizonte","SP","#ffd100","#111111","#111111","liso","Jorge Ismael de Biasi","Tigre do Vale",2010,64,"#111111","#ffd100"],
    ["Paysandu","Paysandu","PAY","Belém","PA","#4fc3f7","#ffffff","#ffffff","listras_v","Curuzu","Papão",1914,62,"#0b2a5c","#ffffff"],
    ["CRB","CRB","CRB","Maceió","AL","#c8102e","#ffffff","#ffffff","listras_h","Rei Pelé","Galo da Pajuçara",1912,62,"#ffffff","#c8102e"],
    ["Náutico","Náutico","NAU","Recife","PE","#c8102e","#ffffff","#ffffff","listras_v","Aflitos","Timbu",1901,62,"#ffffff","#c8102e"],
    ["Vila Nova","Vila Nova","VIL","Goiânia","GO","#c8102e","#ffffff","#ffffff","liso","Onésio Brasileiro Alvarenga","Tigre",1943,62,"#ffffff","#c8102e"],
    ["Operário Ferroviário","Operário-PR","OPE","Ponta Grossa","PR","#111111","#ffffff","#ffffff","listras_v","Germano Krüger","Fantasma",1912,61,"#111111","#111111"],
    ["Guarani","Guarani","GUA","Campinas","SP","#00843d","#ffffff","#ffffff","liso","Brinco de Ouro","Bugre",1911,60,"#ffffff","#00843d"],
    ["Santa Cruz","Santa Cruz","SCZ","Recife","PE","#ffffff","#c8102e","#111111","faixa_peito","Arruda","Cobra Coral",1914,60,"#111111","#ffffff"],
    ["Londrina","Londrina","LEC","Londrina","PR","#0098d8","#ffffff","#ffffff","liso","Estádio do Café","Tubarão",1956,58,"#ffffff","#0098d8"],
    ["Botafogo-SP","Botafogo-SP","BFC","Ribeirão Preto","SP","#c8102e","#ffffff","#111111","tricolor_v","Santa Cruz","Pantera",1918,58,"#111111","#ffffff"],
    ["Figueirense","Figueirense","FIG","Florianópolis","SC","#111111","#ffffff","#ffffff","listras_v","Orlando Scarpelli","Furacão do Estreito",1921,58,"#111111","#111111"],
    ["São Bernardo","São Bernardo","SBE","São Bernardo do Campo","SP","#ffd100","#111111","#111111","liso","Primeiro de Maio","Tigre do ABC",2004,56,"#111111","#ffd100"],
    ["Athletic Club","Athletic","ATH","São João del-Rei","MG","#111111","#ffffff","#ffffff","liso","Joaquim Portugal","Esquadrão de Aço",1909,55,"#111111","#111111"],
    ["Ituano","Ituano","ITU","Itu","SP","#c8102e","#111111","#111111","listras_h","Novelli Júnior","Galo de Itu",1947,55,"#111111","#c8102e"]
  ],
  "D": [
    ["Ferroviária","Ferroviária","AFE","Araraquara","SP","#7a1c34","#ffffff","#ffffff","liso","Fonte Luminosa","Locomotiva",1950,54,"#ffffff","#7a1c34"],
    ["Inter de Limeira","Inter de Limeira","INL","Limeira","SP","#111111","#ffffff","#ffffff","listras_v","Limeirão","Leão da Paulista",1913,52,"#111111","#111111"],
    ["Amazonas","Amazonas","AMA","Manaus","AM","#ffd100","#111111","#111111","listras_v","Carlos Zamith","Onça-Pintada",2019,52,"#111111","#ffd100"],
    ["Volta Redonda","Volta Redonda","VRE","Volta Redonda","RJ","#ffd100","#111111","#ffffff","listras_v","Raulino de Oliveira","Voltaço",1976,52,"#111111","#ffd100"],
    ["Maringá","Maringá","MGA","Maringá","PR","#1f4fa0","#ffffff","#ffffff","liso",null,"Dogão",2010,52,"#ffffff","#1f4fa0"],
    ["Botafogo-PB","Botafogo-PB","BPB","João Pessoa","PB","#111111","#ffffff","#ffffff","listras_v","Almeidão","Belo",1931,50,"#111111","#111111"],
    ["Caxias","Caxias","CAX","Caxias do Sul","RS","#7a1c34","#ffffff","#ffffff","liso","Centenário","Grená",1935,50,"#ffffff","#7a1c34"],
    ["Ypiranga","Ypiranga","YPI","Erechim","RS","#ffd100","#00843d","#00843d","liso","Colosso da Lagoa","Canarinho",1924,49,"#00843d","#ffd100"],
    ["Confiança","Confiança","CON","Aracaju","SE","#0059a8","#ffffff","#ffffff","liso","Batistão","Dragão",1936,48,"#ffffff","#0059a8"],
    ["Brusque","Brusque","BRU","Brusque","SC","#ffd100","#00843d","#c8102e","liso","Augusto Bauer","Quadricolor",1987,48,"#00843d","#ffd100"],
    ["Floresta","Floresta","FLO","Fortaleza","CE","#00843d","#ffffff","#ffffff","liso",null,"Lobo da Vila",1954,46,"#ffffff","#00843d"],
    ["Maranhão","Maranhão","MAC","São Luís","MA","#0033a0","#c8102e","#ffffff","listras_v","Castelão (MA)","Bode Gregório",1932,46,"#ffffff","#0033a0"],
    ["Itabaiana","Itabaiana","ITB","Itabaiana","SE","#0033a0","#c8102e","#ffffff","liso","Etelvino Mendonça","Tremendão",1938,45,"#ffffff","#0033a0"],
    ["Barra","Barra","BAR","Balneário Camboriú","SC","#0f3d91","#ffffff","#ffffff","liso",null,"Barra",2013,44,"#ffffff","#0f3d91"],
    ["Anápolis","Anápolis","ANA","Anápolis","GO","#c8102e","#ffffff","#ffffff","liso","Jonas Duarte","Galo da Comarca",1946,44,"#ffffff","#c8102e"]
  ]}';
begin

  insert into worlds (name, owner_id, settings, game_date)
  values (p_name, p_owner, coalesce((select settings - 'last_recover' from worlds order by created_at limit 1), '{}'), (now() at time zone 'America/Sao_Paulo')::date)
  returning id into w;
  insert into seasons (world_id, number, year, status) values (w, 1, p_year, 'pre') returning id into s;
  update worlds set current_season_id = s where id = w;

  insert into divisions (world_id, code, tier, name, base_budget, npc_min, npc_max) values
    (w, 'A', 1, 'Série A', 40000000, 66, 82),
    (w, 'B', 2, 'Série B', 12000000, 58, 72),
    (w, 'C', 3, 'Série C', 4000000, 50, 64),
    (w, 'D', 4, 'Série D', 1200000, 42, 56);

  for d in select * from divisions where world_id = w order by tier loop
    insert into competitions (world_id, season_id, kind, division_id, name)
    values (w, s, 'liga', d.id, d.name || ' ' || p_year) returning id into comp;

    for c in select * from jsonb_array_elements(data->d.code) loop
      insert into clubs (world_id, division_id, kind, name, short_name, tag, city, state, founded_year, stadium, nickname,
                         colors, budget, fans, reputation)
      values (w, d.id, 'real', c->>0, c->>1, c->>2, c->>3, c->>4, (c->>11)::int, c->>9, c->>10,
              jsonb_build_object('primary', c->>5, 'secondary', c->>6, 'accent', c->>7, 'pattern', c->>8,
                                 'shorts', c->>13, 'socks', c->>14),
              round(d.base_budget * (0.6 + random() * 0.9)), ((c->>12)::int * (c->>12)::int * 12), (c->>12)::int)
      returning id into cid;
      perform default_kits(cid);
      perform fill_squad_with_npcs(cid, d.npc_min + greatest(0, ((c->>12)::int - 80) / 3), d.npc_max);
      perform gen_coach(w, cid, (c->>12)::int);
      insert into competition_entries (competition_id, club_id) values (comp, cid);
    end loop;
  end loop;

  insert into news (world_id, kind, title, body) values
    (w, 'noticia', 'Começa a era The Club', 'Sessenta clubes, quatro séries, três sobem e três caem. A pré-temporada ' || p_year || ' está aberta: crie seu jogador, funde seu clube e escreva sua história.');
  insert into history_log (world_id, kind, summary) values (w, 'mundo_criado', 'O universo The Club foi criado com 60 clubes em 4 séries');
  return w;
end $$;

create or replace function save_code() returns text language sql volatile as $$
  select upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6))
$$;

-- novo save: cria o mundo, abre a temporada e vira o save ativo
create or replace function create_save(p_name text, p_year int default 2027) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w uuid; n int; nm text := nullif(trim(p_name), '');
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select count(*) into n from (select world_id from players where user_id = auth.uid() union select id from worlds where owner_id = auth.uid()
                               and not exists (select 1 from players p where p.world_id = worlds.id and p.user_id is not null and p.user_id <> auth.uid())) x;
  if n >= 5 then raise exception 'Você já tem 5 saves. Apague um para começar outro.'; end if;
  if exists (select 1 from worlds where owner_id = auth.uid() and created_at > now() - interval '30 seconds') then raise exception 'Espere um pouco antes de criar outro save'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if char_length(coalesce(nm, '')) > 40 then raise exception 'Nome até 40 letras'; end if;
  w := seed_world(coalesce(nm, 'Save ' || (n + 1)), p_year, auth.uid());
  update worlds set invite_code = save_code() where id = w;
  insert into account_state (user_id, active_world) values (auth.uid(), w)
  on conflict (user_id) do update set active_world = excluded.active_world, updated_at = now();
  insert into save_visits (user_id, world_id) values (auth.uid(), w) on conflict do nothing;
  perform start_season();
  return jsonb_build_object('world', w, 'code', (select invite_code from worlds where id = w));
end $$;

-- trocar de save (qualquer save que você tem personagem, criou ou foi convidado)
create or replace function set_active_save(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  if not exists (select 1 from worlds where id = p_world) then raise exception 'Save não encontrado'; end if;
  insert into account_state (user_id, active_world) values (auth.uid(), p_world)
  on conflict (user_id) do update set active_world = excluded.active_world, updated_at = now();
  insert into save_visits (user_id, world_id) values (auth.uid(), p_world)
  on conflict (user_id, world_id) do update set last_seen = now();
end $$;

-- entrar no save de um amigo pelo código (depois cria o personagem)
create or replace function join_save(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds;
begin
  select * into w from worlds where invite_code = upper(trim(p_code));
  if w.id is null then raise exception 'Código de save não encontrado'; end if;
  perform set_active_save(w.id);
  return jsonb_build_object('world', w.id, 'name', w.name, 'has_player', exists (select 1 from players where world_id = w.id and user_id = auth.uid()));
end $$;

create or replace function save_info(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', w.id, 'name', w.name, 'year', s.year,
           'owner', (select nickname from players where world_id = w.id and user_id = w.owner_id),
           'humans', (select count(*) from players where world_id = w.id and user_id is not null))
    from worlds w left join seasons s on s.id = w.current_season_id where w.invite_code = upper(trim(p_code))
$$;

-- meus saves
create or replace function my_saves() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'active')::boolean desc, x->>'last_seen' desc nulls last), '[]') from (
    select jsonb_build_object('id', w.id, 'name', w.name, 'code', w.invite_code, 'mine', w.owner_id = auth.uid(),
             'active', w.id = current_world_id(), 'year', s.year, 'season', s.number, 'game_date', w.game_date,
             'last_seen', v.last_seen, 'created_at', w.created_at,
             'humans', (select count(*) from players where world_id = w.id and user_id is not null),
             'player', (select jsonb_build_object('id', p.id, 'nickname', p.nickname, 'career', p.career, 'position', p.position,
                                'overall', p.overall, 'level', p.level, 'appearance', p.appearance)
                          from players p where p.world_id = w.id and p.user_id = auth.uid()),
             'club', (select jsonb_build_object('id', c.id, 'name', c.short_name, 'tag', c.tag, 'colors', c.colors, 'crest_path', c.crest_path,
                               'crest_url', c.crest_url, 'crest_version', c.crest_version, 'crest_design', c.crest_design, 'division', d.code)
                        from players p join clubs c on c.id = p.club_id left join divisions d on d.id = c.division_id
                       where p.world_id = w.id and p.user_id = auth.uid())) x
      from worlds w
      left join seasons s on s.id = w.current_season_id
      left join save_visits v on v.world_id = w.id and v.user_id = auth.uid()
     where exists (select 1 from players p where p.world_id = w.id and p.user_id = auth.uid())
        or w.owner_id = auth.uid() or v.user_id is not null
        or w.id = current_world_id()
  ) q
$$;

-- apaga um mundo inteiro na ordem certa (há chaves sem cascata entre jogos, clubes e jogadores)
create or replace function purge_world(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update worlds set current_season_id = null where id = p_world;
  delete from match_events where match_id in (select id from matches where world_id = p_world);
  delete from lineups where match_id in (select id from matches where world_id = p_world);
  delete from matches where world_id = p_world;
  update club_join_requests set decided_by = null where decided_by in (select id from players where world_id = p_world);
  update locker_events set resolved_by = null where resolved_by in (select id from players where world_id = p_world);
  update transfer_offers set created_by = null where created_by in (select id from players where world_id = p_world);
  update votes set created_by = null where created_by in (select id from players where world_id = p_world);
  delete from finance_ledger where season_id in (select id from seasons where world_id = p_world);
  update clubs set division_id = null where world_id = p_world;
  delete from competitions where world_id = p_world;
  delete from worlds where id = p_world;
end $$;

-- apagar um save: se só você joga nele (e você criou), o mundo inteiro some; senão você só sai dele
create or replace function delete_save(p_world uuid) returns text
language plpgsql security definer set search_path = public as $$
declare w worlds; others int; me players;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select * into w from worlds where id = p_world;
  if w.id is null then raise exception 'Save não encontrado'; end if;
  select count(*) into others from players where world_id = w.id and user_id is not null and user_id <> auth.uid();
  delete from save_visits where user_id = auth.uid() and world_id = w.id;
  update account_state set active_world = null where user_id = auth.uid() and active_world = w.id;
  if w.owner_id = auth.uid() and others = 0 and w.id <> (select id from worlds order by created_at limit 1) then
    perform purge_world(w.id);
    return 'apagado';
  end if;
  -- sai do save: seu personagem vira da IA (o clube continua)
  select * into me from players where world_id = w.id and user_id = auth.uid();
  if me.id is not null then
    delete from club_roles where player_id = me.id;
    update players set user_id = null where id = me.id;
  end if;
  if w.owner_id = auth.uid() then
    update worlds set owner_id = (select user_id from players where world_id = w.id and user_id is not null order by created_at limit 1) where id = w.id;
  end if;
  return 'saiu';
end $$;

-- convite de clube: primeiro leva a conta pro save do clube
create or replace function invite_activate(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c clubs;
begin
  select * into c from clubs where invite_code = lower(trim(p_code)) and status <> 'fora';
  if c.id is null then raise exception 'Convite inválido ou trocado pelo clube'; end if;
  perform set_active_save(c.world_id);
  return jsonb_build_object('world', c.world_id, 'has_player', exists (select 1 from players where world_id = c.world_id and user_id = auth.uid()));
end $$;

create or replace function join_by_invite(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; c clubs; rid uuid;
begin
  select * into c from clubs where invite_code = lower(trim(p_code)) and status <> 'fora';
  if c.id is null then raise exception 'Convite inválido ou trocado pelo clube'; end if;
  perform set_active_save(c.world_id);
  pid := my_player_id();
  if pid is null then raise exception 'Crie seu personagem neste save primeiro'; end if;
  if (select club_id from players where id = pid) = c.id then return c.id; end if;
  if exists (select 1 from club_roles where player_id = pid and ended_at is null and role = 'presidente') then
    raise exception 'Você é presidente de outro clube. Passe a presidência antes de trocar de clube.';
  end if;
  update club_join_requests set status = 'recusado' where player_id = pid and status = 'pendente';
  insert into club_join_requests (club_id, player_id, message) values (c.id, pid, 'Entrou pelo link de convite') returning id into rid;
  perform join_accept_core(rid, true, pid);
  return c.id;
end $$;

-- Mundo 1 ganha código também
update worlds set invite_code = save_code() where invite_code is null;
-- quem já joga no Mundo 1 fica com ele como save ativo
insert into account_state (user_id, active_world)
select distinct p.user_id, p.world_id from players p where p.user_id is not null on conflict (user_id) do nothing;
insert into save_visits (user_id, world_id) select distinct p.user_id, p.world_id from players p where p.user_id is not null on conflict do nothing;

revoke execute on function seed_world(text, int, uuid) from public, anon, authenticated;
revoke execute on function check_save_limit() from public, anon, authenticated;
revoke execute on function purge_world(uuid) from public, anon, authenticated;
grant execute on function create_save(text, int) to authenticated;
grant execute on function set_active_save(uuid) to authenticated;
grant execute on function join_save(text) to authenticated;
grant execute on function save_info(text) to anon, authenticated;
grant execute on function my_saves() to authenticated;
grant execute on function delete_save(uuid) to authenticated;
grant execute on function join_by_invite(text) to authenticated;
grant execute on function invite_activate(text) to authenticated;

commit;
