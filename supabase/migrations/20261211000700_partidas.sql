-- ============================================================
-- FASE 4 — PARTIDAS
-- Calendário (turno e returno), motor lance a lance no banco (todos veem a mesma partida),
-- decisões dos humanos (4 opções + barrinha), modo automático, tabela, estatísticas, XP,
-- fim de temporada com acesso e rebaixamento.
-- ============================================================

alter table matches add column if not exists last_tick timestamptz;
alter table matches add column if not exists home_strength numeric;
alter table matches add column if not exists away_strength numeric;
create index if not exists matches_due on matches (status, scheduled_at);
create index if not exists matches_comp_round on matches (competition_id, round);
create index if not exists match_events_match on match_events (match_id, id);
create index if not exists match_decisions_open on match_decisions (match_id) where resolved_at is null;

update worlds set settings = settings || '{"round_interval_hours": 24, "kickoff_hour": 21, "tick_ms": 1800, "live_window_minutes": 20}'::jsonb
 where not settings ? 'round_interval_hours';

-- o primeiro jogador humano do mundo vira administrador (quem criou o mundo)
update profiles set is_admin = true
 where id = (select user_id from players where user_id is not null order by created_at limit 1)
   and not exists (select 1 from profiles where is_admin);

-- Decisões: as mesmas do treino (gerado de src/lib/game/lances.ts por scripts/lances-json.mts)
create or replace function lance_pool() returns jsonb language sql immutable as $j$ select '{"finalizacao":{"situations":[{"text":"Cara a cara com o goleiro!","options":["colocado","forte","cavadinha","driblar_gk","rasteiro","trivela"]},{"text":"A bola sobra na entrada da área.","options":["colocado","forte","primeira","trivela","rasteiro"]},{"text":"Cruzamento na medida, você chega na área.","options":["cabeca","primeira","forte","colocado"]}],"pool":{"colocado":{"id":"colocado","label":"Chute colocado","attr":"precisao","diff":1,"win":"GOL! No cantinho!","lose":"Pra fora, raspando a trave."},"forte":{"id":"forte","label":"Chute forte","attr":"chute","diff":2,"win":"GOL! Bomba no ângulo!","lose":"Isolou na arquibancada."},"cavadinha":{"id":"cavadinha","label":"Cavadinha","attr":"controle","diff":3,"win":"GOL de cavadinha! Que categoria!","lose":"O goleiro ficou em pé e pegou."},"driblar_gk":{"id":"driblar_gk","label":"Driblar o goleiro","attr":"agilidade","diff":3,"win":"Driblou e empurrou pro gol!","lose":"O goleiro abafou."},"primeira":{"id":"primeira","label":"Chute de primeira","attr":"chute","diff":2,"win":"GOL de primeira!","lose":"Pegou mal na bola."},"cabeca":{"id":"cabeca","label":"Cabeçada","attr":"cabeceio","diff":2,"win":"GOL de cabeça!","lose":"Cabeceou por cima."},"rasteiro":{"id":"rasteiro","label":"Rasteiro no canto","attr":"precisao","diff":1,"win":"GOL rasteiro, sem chance!","lose":"O goleiro espalmou."},"trivela":{"id":"trivela","label":"De trivela","attr":"controle","diff":3,"win":"GOL de trivela! Golaço!","lose":"A curva não veio."}}},"dribles":{"situations":[{"text":"O lateral vem marcar de frente.","options":["caneta","elastico","arrancada","corte","pedalada","chapeu"]},{"text":"Marcador colado nas suas costas.","options":["proteger","corte","elastico","caneta","chapeu"]},{"text":"Espaço pela ponta, zagueiro chegando.","options":["arrancada","pedalada","corte","chapeu","elastico"]}],"pool":{"caneta":{"id":"caneta","label":"Caneta","attr":"controle","diff":3,"win":"CANETA! A torcida foi à loucura!","lose":"Ele fechou as pernas a tempo."},"elastico":{"id":"elastico","label":"Elástico","attr":"agilidade","diff":3,"win":"Elástico perfeito, deixou pra trás!","lose":"Perdeu a bola no meio do movimento."},"arrancada":{"id":"arrancada","label":"Arrancada","attr":"velocidade","diff":1,"win":"Deixou o marcador comendo poeira!","lose":"Ele acompanhou e tomou a bola."},"corte":{"id":"corte","label":"Corte seco","attr":"agilidade","diff":2,"win":"Corte seco, marcador no chão!","lose":"Escorregou no corte."},"proteger":{"id":"proteger","label":"Proteger e girar","attr":"forca","diff":1,"win":"Segurou o tranco e girou!","lose":"Foi desarmado no corpo."},"pedalada":{"id":"pedalada","label":"Pedalada","attr":"conducao","diff":2,"win":"Pedalou e passou!","lose":"Pedalou demais e perdeu o tempo."},"chapeu":{"id":"chapeu","label":"Chapéu","attr":"controle","diff":3,"win":"CHAPÉU! Que humilhação!","lose":"A bola subiu demais e ele pegou."}}},"passes":{"situations":[{"text":"O atacante dá o pique nas costas da zaga.","options":["enfiada","lancamento","curto","calcanhar","inversao"]},{"text":"Você recebe no meio, time todo marcado.","options":["tabela","curto","inversao","calcanhar","enfiada"]},{"text":"Bola na ponta, área cheia.","options":["cruzamento","curto","tabela","calcanhar","lancamento"]}],"pool":{"curto":{"id":"curto","label":"Passe rasteiro","attr":"passe_curto","diff":1,"win":"Passe redondinho!","lose":"Passou forte demais."},"lancamento":{"id":"lancamento","label":"Lançamento longo","attr":"passe_longo","diff":2,"win":"Lançamento de 40 metros no peito!","lose":"Saiu pela linha de fundo."},"enfiada":{"id":"enfiada","label":"Enfiada entre zagueiros","attr":"visao","diff":3,"win":"Enfiada perfeita, deixou na cara do gol!","lose":"O zagueiro interceptou."},"tabela":{"id":"tabela","label":"Tabelinha","attr":"passe_curto","diff":2,"win":"Tabela de primeira, linda jogada!","lose":"O passe de volta não veio."},"cruzamento":{"id":"cruzamento","label":"Cruzamento","attr":"passe_longo","diff":2,"win":"Cruzou na cabeça do atacante!","lose":"Cruzou direto pro goleiro."},"calcanhar":{"id":"calcanhar","label":"De calcanhar","attr":"controle","diff":3,"win":"Passe de calcanhar! Que visão!","lose":"Ninguém entendeu, perdeu a bola."},"inversao":{"id":"inversao","label":"Inverter o jogo","attr":"visao","diff":2,"win":"Inverteu e achou o ponta livre!","lose":"A bola ficou curta."}}},"penaltis":{"situations":[{"text":"Pênalti! O estádio em silêncio…","options":["alto_esq","rasteiro_dir","meio","paradinha","forte_meio","rasteiro_esq"]}],"pool":{"alto_esq":{"id":"alto_esq","label":"Alto no canto esquerdo","attr":"precisao","diff":2,"win":"GOL! Na gaveta!","lose":"Por cima do travessão."},"rasteiro_dir":{"id":"rasteiro_dir","label":"Rasteiro no canto direito","attr":"precisao","diff":1,"win":"GOL! Goleiro foi pro outro lado.","lose":"O goleiro adivinhou."},"meio":{"id":"meio","label":"Cavadinha no meio","attr":"concentracao","diff":3,"win":"GOL! Cavadinha com frieza total!","lose":"O goleiro ficou parado e pegou."},"paradinha":{"id":"paradinha","label":"Paradinha","attr":"decisao","diff":3,"win":"GOL! Esperou o goleiro cair.","lose":"O juiz não deixou, pegou fraco."},"forte_meio":{"id":"forte_meio","label":"Bomba no meio","attr":"chute","diff":2,"win":"GOL! Estufou a rede!","lose":"Bateu no goleiro."},"rasteiro_esq":{"id":"rasteiro_esq","label":"Rasteiro no canto esquerdo","attr":"precisao","diff":1,"win":"GOL! Seguro.","lose":"O goleiro espalmou."}}},"defesa":{"situations":[{"text":"Atacante partindo em velocidade.","options":["carrinho","bote","acompanhar","antecipar","falta"]},{"text":"Ele ajeita para chutar de fora da área.","options":["bloqueio","bote","carrinho","acompanhar"]},{"text":"Cruzamento venenoso na sua área.","options":["cabeceio_def","antecipar","bloqueio","acompanhar"]}],"pool":{"carrinho":{"id":"carrinho","label":"Carrinho","attr":"desarme","diff":3,"win":"Carrinho limpo, bola pra lateral!","lose":"Chegou atrasado: falta e amarelo."},"bote":{"id":"bote","label":"Dar o bote","attr":"desarme","diff":2,"win":"Roubou a bola!","lose":"Ele cortou e passou."},"acompanhar":{"id":"acompanhar","label":"Acompanhar e fechar","attr":"marcacao","diff":1,"win":"Fechou o espaço, ele recuou.","lose":"Ele ganhou na velocidade."},"antecipar":{"id":"antecipar","label":"Antecipar","attr":"posicionamento","diff":2,"win":"Antecipou e saiu jogando!","lose":"Errou o tempo da bola."},"falta":{"id":"falta","label":"Falta tática","attr":"decisao","diff":1,"win":"Parou o contra-ataque com inteligência.","lose":"Falta feia: cartão amarelo."},"bloqueio":{"id":"bloqueio","label":"Bloquear o chute","attr":"posicionamento","diff":2,"win":"Travou o chute!","lose":"A bola desviou e entrou."},"cabeceio_def":{"id":"cabeceio_def","label":"Cabeceio de afastamento","attr":"cabeceio","diff":1,"win":"Tirou de cabeça!","lose":"Furou a cabeçada."}}},"goleiro":{"situations":[{"text":"Chute colocado buscando o ângulo!","options":["ponte","espalmar","encaixar","meio_gol","milagre"]},{"text":"Atacante sai sozinho na sua cara.","options":["sair_pes","meio_gol","milagre","espalmar"]},{"text":"Escanteio fechado na pequena área.","options":["socar","encaixar","espalmar","meio_gol"]}],"pool":{"ponte":{"id":"ponte","label":"Voar na ponte","attr":"elasticidade","diff":2,"win":"Que voo! Tirou do ângulo!","lose":"Não alcançou."},"espalmar":{"id":"espalmar","label":"Espalmar","attr":"reflexos","diff":1,"win":"Espalmou para escanteio!","lose":"A bola passou por baixo."},"sair_pes":{"id":"sair_pes","label":"Sair nos pés","attr":"saida_gol","diff":2,"win":"Saiu nos pés com coragem!","lose":"Ele tocou por cima."},"meio_gol":{"id":"meio_gol","label":"Fechar o ângulo","attr":"posicionamento","diff":1,"win":"Bem posicionado, encaixou fácil.","lose":"Ele achou o cantinho."},"encaixar":{"id":"encaixar","label":"Encaixar","attr":"reflexos","diff":2,"win":"Encaixou firme!","lose":"Soltou o rebote."},"socar":{"id":"socar","label":"Socar a bola","attr":"saida_gol","diff":1,"win":"Saiu socando, afastou o perigo!","lose":"Furou a saída."},"milagre":{"id":"milagre","label":"Defesa com o pé","attr":"reflexos","diff":3,"win":"MILAGRE! Defesa com o pé!","lose":"Gol por baixo das pernas."}}}}'::jsonb $j$;

create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

create or replace function line_of(p_pos text) returns text language sql immutable as $$
  select case when p_pos = 'GOL' then 'GOL' when p_pos in ('ZAG','LAT') then 'DEF' when p_pos in ('VOL','MEI') then 'MID' else 'ATT' end
$$;

create or replace function clampn(v numeric, lo numeric, hi numeric) returns numeric language sql immutable as $$
  select greatest(lo, least(hi, v))
$$;
create or replace function clampn(v double precision, lo numeric, hi numeric) returns numeric language sql immutable as $$
  select greatest(lo, least(hi, v::numeric))
$$;

-- ------------------------------------------------------------ ESCALAÇÃO AUTOMÁTICA
-- Humanos sempre jogam (ocupam vaga na linha deles, ou em outra linha se a deles encher).
create or replace function auto_lineup(p_match uuid, p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  form text; slots jsonb; st uuid[] := '{}'; bench uuid[] := '{}'; r record; l text; x text; placed boolean;
begin
  if exists (select 1 from lineups where match_id = p_match and club_id = p_club) then return; end if;
  select coalesce(co.preferred_formation, c.formation, '2-3-1') into form
    from clubs c left join coaches co on co.club_id = c.id and co.status = 'ativo' where c.id = p_club;
  if form !~ '^\d-\d-\d$' then form := '2-3-1'; end if;
  slots := jsonb_build_object('GOL', 1, 'DEF', split_part(form, '-', 1)::int, 'MID', split_part(form, '-', 2)::int, 'ATT', split_part(form, '-', 3)::int);
  for r in
    select p.id, p.position, p.user_id is not null as human from players p
     where p.club_id = p_club and (p.injured_until is null or p.injured_until <= current_date)
     order by (p.user_id is not null) desc, p.overall * (0.6 + p.condition / 250.0) desc
  loop
    l := line_of(r.position); placed := false;
    if (slots->>l)::int > 0 then
      st := st || r.id; slots := jsonb_set(slots, array[l], to_jsonb((slots->>l)::int - 1)); placed := true;
    elsif r.human and l <> 'GOL' then
      foreach x in array array['MID','ATT','DEF'] loop
        if (slots->>x)::int > 0 then
          st := st || r.id; slots := jsonb_set(slots, array[x], to_jsonb((slots->>x)::int - 1)); placed := true; exit;
        end if;
      end loop;
    end if;
    if not placed then bench := bench || r.id; end if;
  end loop;
  -- faltou gente numa linha: completa com o melhor do banco
  while coalesce(array_length(st, 1), 0) < 7 and coalesce(array_length(bench, 1), 0) > 0 loop
    st := st || bench[1]; bench := bench[2:];
  end loop;
  insert into lineups (match_id, club_id, formation, starters, bench) values (p_match, p_club, form, st, bench[1:5]);
end $$;

create or replace function team_strength(p_ids uuid[]) returns numeric language sql stable as $$
  select coalesce(avg(overall * (0.75 + condition / 400.0)), 50) from players where id = any(p_ids)
$$;

-- ------------------------------------------------------------ CALENDÁRIO
create or replace function start_season() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  w worlds; s seasons; comp record; ids uuid[]; n int; rounds int; r int; i int; a uuid; b uuid; tmp uuid[];
  first_kick timestamptz; total int := 0; hrs int; kh int;
begin
  if not is_admin() then raise exception 'Só o administrador do mundo inicia a temporada'; end if;
  select * into w from worlds where id = current_world_id();
  select * into s from seasons where id = w.current_season_id for update;
  if s.status <> 'pre' then raise exception 'A temporada já começou'; end if;
  hrs := coalesce((w.settings->>'round_interval_hours')::int, 24);
  kh := coalesce((w.settings->>'kickoff_hour')::int, 21);
  -- 1ª rodada: hoje no horário (ou amanhã, se já passou)
  first_kick := (date_trunc('day', now() at time zone 'America/Sao_Paulo') + make_interval(hours => kh)) at time zone 'America/Sao_Paulo';
  if first_kick < now() + interval '10 minutes' then first_kick := first_kick + interval '1 day'; end if;

  for comp in select c.* from competitions c where c.season_id = s.id and c.kind = 'liga' loop
    select array_agg(e.club_id order by random()) into ids
      from competition_entries e join clubs cl on cl.id = e.club_id where e.competition_id = comp.id and cl.status = 'ativo';
    n := coalesce(array_length(ids, 1), 0);
    if n < 2 then continue; end if;
    if n % 2 = 1 then ids := ids || null::uuid; n := n + 1; end if;   -- folga
    rounds := n - 1;
    for r in 0 .. rounds - 1 loop
      for i in 0 .. n / 2 - 1 loop
        a := ids[1 + i]; b := ids[n - i];
        if a is not null and b is not null then
          if (r + i) % 2 = 1 then tmp := array[a]; a := b; b := tmp[1]; end if;
          insert into matches (world_id, season_id, competition_id, round, home_club_id, away_club_id, scheduled_at)
          values (w.id, s.id, comp.id, r + 1, a, b, first_kick + make_interval(hours => hrs * r));
          insert into matches (world_id, season_id, competition_id, round, home_club_id, away_club_id, scheduled_at)
          values (w.id, s.id, comp.id, r + 1 + rounds, b, a, first_kick + make_interval(hours => hrs * (r + rounds)));
          total := total + 2;
        end if;
      end loop;
      -- rotação do método do círculo (o 1º fica fixo)
      ids := array[ids[1]] || ids[n] || ids[2:n - 1];
    end loop;
    update competitions set status = 'andamento' where id = comp.id;
  end loop;
  update seasons set status = 'andamento', starts_at = (first_kick at time zone 'America/Sao_Paulo')::date where id = s.id;
  insert into news (world_id, kind, title, body)
  values (w.id, 'noticia', 'A bola vai rolar! Temporada ' || s.year || ' começa',
          'A tabela foi sorteada: ' || total || ' jogos em 4 séries. A 1ª rodada é ' ||
          to_char(first_kick at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24"h"') || '.');
  perform log_history(null, null, 'temporada_inicio', 'Começou a temporada ' || s.year, jsonb_build_object('jogos', total));
  return jsonb_build_object('matches', total, 'first', first_kick);
end $$;

-- Admin: antecipa a próxima rodada para agora (bom para testar e para jogar quando a turma está online)
create or replace function play_next_round_now() returns int
language plpgsql security definer set search_path = public as $$
declare s uuid; nxt timestamptz; n int;
begin
  if not is_admin() then raise exception 'Só o administrador do mundo pode antecipar a rodada'; end if;
  select current_season_id into s from worlds where id = current_world_id();
  select min(scheduled_at) into nxt from matches where season_id = s and status = 'agendada';
  if nxt is null then raise exception 'Não há rodada pendente'; end if;
  update matches set scheduled_at = now() where season_id = s and status = 'agendada' and scheduled_at = nxt;
  get diagnostics n = row_count;
  -- as rodadas seguintes ficam no mesmo ritmo a partir de agora
  update matches set scheduled_at = scheduled_at - (nxt - now()) where season_id = s and status = 'agendada' and scheduled_at > nxt;
  return n;
end $$;

-- ------------------------------------------------------------ MOTOR
create or replace function match_has_humans(m matches) returns boolean language sql stable as $$
  select exists (select 1 from players where club_id in (m.home_club_id, m.away_club_id) and user_id is not null)
$$;

create or replace function ensure_stats(p_match uuid, p_player uuid, p_club uuid) returns void language sql as $$
  insert into match_player_stats (match_id, player_id, club_id) values (p_match, p_player, p_club) on conflict do nothing
$$;

create or replace function add_stat(p_match uuid, p_player uuid, p_field text, p_n int default 1) returns void
language plpgsql as $$
begin
  if p_player is null then return; end if;
  execute format('update match_player_stats set %I = %I + $1 where match_id = $2 and player_id = $3', p_field, p_field)
    using p_n, p_match, p_player;
end $$;

create or replace function start_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; lh lineups; la lineups; pid uuid;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'agendada' then return; end if;
  perform auto_lineup(m.id, m.home_club_id);
  perform auto_lineup(m.id, m.away_club_id);
  select * into lh from lineups where match_id = m.id and club_id = m.home_club_id;
  select * into la from lineups where match_id = m.id and club_id = m.away_club_id;
  foreach pid in array lh.starters loop perform ensure_stats(m.id, pid, m.home_club_id); end loop;
  foreach pid in array la.starters loop perform ensure_stats(m.id, pid, m.away_club_id); end loop;
  update matches set status = 'ao_vivo', minute = 0, started_at = now(), last_tick = now() - interval '10 seconds',
         home_strength = team_strength(lh.starters) * 1.04, away_strength = team_strength(la.starters),
         live_state = jsonb_build_object('pending', null, 'poss_home', 0, 'poss_away', 0)
   where id = m.id;
  insert into match_events (match_id, minute, kind, data) values (m.id, 0, 'apito', '{"text":"Rola a bola! Começa o jogo."}');
end $$;

-- Sorteia situação + 4 opções da categoria
create or replace function roll_options(p_cat text) returns jsonb language sql volatile as $$
  with s as (
    select x as sit from jsonb_array_elements(lance_pool()->p_cat->'situations') x order by random() limit 1
  )
  select jsonb_build_object('situation', s.sit->>'text', 'options',
         (select jsonb_agg(lance_pool()->p_cat->'pool'->o order by random())
            from (select o from jsonb_array_elements_text(s.sit->'options') o order by random() limit 4) q))
  from s
$$;

-- Chance de sucesso (mesma fórmula do treino em src/lib/game/lances.ts)
create or replace function lance_chance(p_attr int, p_diff int, p_acc numeric) returns numeric language sql immutable as $$
  select clampn(0.12 + p_acc * 0.6 + (p_attr - 50) / 180.0 - (p_diff - 1) * 0.09, 0.05, 0.97)
$$;

-- Precisão da IA na barrinha (quem está ausente também usa isso)
create or replace function ai_acc(p_attr int) returns numeric language sql volatile as $$
  select clampn(0.3 + (p_attr - 45) / 90.0 + (random() - 0.5) * 0.55, 0, 1)
$$;

-- IA escolhe uma das opções (prefere as mais fáceis; marrento arrisca mais)
create or replace function ai_pick(p_opts jsonb, p_personality text) returns jsonb language sql volatile as $$
  select o from jsonb_array_elements(p_opts) o
   order by random() * case when p_personality in ('marrento','individualista','ambicioso')
                            then (o->>'diff')::int else 4 - (o->>'diff')::int end desc
   limit 1
$$;

-- Decide um passo do lance para um jogador. Retorna {wait:true} (humano ao vivo) ou {success, option, acc}.
create or replace function lance_decide(p_match uuid, p_pending jsonb, p_player uuid, p_cat text, p_live boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players; roll jsonb; opt jsonb; acc numeric; ok boolean; did uuid; secs int; m matches;
begin
  -- resposta já registrada para este passo
  if p_pending ? 'res' and (p_pending->'res'->>'player')::uuid = p_player then return p_pending->'res'; end if;
  select * into pl from players where id = p_player;
  select * into m from matches where id = p_match;
  roll := roll_options(p_cat);
  if pl.user_id is not null and p_live then
    select coalesce((settings->>'decision_seconds')::int, 20) into secs from worlds where id = m.world_id;
    insert into match_decisions (match_id, player_id, minute, situation, options, expires_at, outcome)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', now() + make_interval(secs => secs), p_cat)
    returning id into did;
    return jsonb_build_object('wait', true, 'decision', did);
  end if;
  opt := ai_pick(roll->'options', pl.personality);
  acc := ai_acc(coalesce((pl.attrs->>(opt->>'attr'))::int, 40));
  ok := random() < lance_chance(coalesce((pl.attrs->>(opt->>'attr'))::int, 40), (opt->>'diff')::int, acc);
  if pl.user_id is not null then   -- humano ausente: fica registrado como automático
    insert into match_decisions (match_id, player_id, minute, situation, options, chosen_option, timing, outcome, auto, expires_at, resolved_at)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', opt->>'id', round(acc, 3),
            case when ok then 'sucesso' else 'falha' end, true, now(), now());
  end if;
  return jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', p_player);
end $$;

create or replace function pname(p_id uuid) returns text language sql stable as $$ select nickname from players where id = p_id $$;

create or replace function lance_event(p_match uuid, p_minute int, p_kind text, p_club uuid, p_player uuid, p_assist uuid, p_text text, p_extra jsonb default '{}')
returns void language sql as $$
  insert into match_events (match_id, minute, kind, club_id, player_id, assist_player_id, data)
  values (p_match, p_minute, p_kind, p_club, p_player, p_assist, jsonb_build_object('text', p_text) || p_extra)
$$;

-- Continua o lance pendente até acabar ou até precisar de uma decisão humana.
create or replace function lance_continue(p_match uuid, p_live boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  m matches; p jsonb; st text; team uuid; opp uuid; atk uuid; def uuid; gk uuid; shooter uuid; assist uuid;
  res jsonb; human_def boolean; ok boolean; txt text; mine uuid[]; theirs uuid[]; q uuid; save numeric; gka int; sha int;
  is_home boolean;
begin
  select * into m from matches where id = p_match;
  p := m.live_state->'pending';
  if p is null or p = 'null'::jsonb then return 'livre'; end if;
  team := (p->>'team')::uuid; is_home := team = m.home_club_id;
  opp := case when is_home then m.away_club_id else m.home_club_id end;
  atk := (p->>'atk')::uuid; def := (p->>'def')::uuid; gk := (p->>'gk')::uuid;

  loop
    st := p->>'stage';
    if st = 'build' then
      res := lance_decide(m.id, p, atk, p->>'cat', p_live);
      if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', atk); exit; end if;
      p := p - 'res' - 'decision' - 'waiting';
      if (res->>'success')::boolean then
        if p->>'cat' = 'passes' then
          select starters into mine from lineups where match_id = m.id and club_id = team;
          q := pick_player(array_remove(mine, atk), 'atk');
          perform add_stat(m.id, atk, 'key_passes');
          p := p || jsonb_build_object('shooter', coalesce(q, atk), 'assist', atk, 'stage', 'def');
          perform lance_event(m.id, m.minute, 'jogada', team, atk, null, res->'option'->>'win' || ' (' || pname(atk) || ')');
        else
          p := p || jsonb_build_object('shooter', atk, 'stage', 'def');
          perform lance_event(m.id, m.minute, 'jogada', team, atk, null, res->'option'->>'win' || ' (' || pname(atk) || ')');
        end if;
      else
        perform lance_event(m.id, m.minute, 'perdeu', team, atk, null, res->'option'->>'lose' || ' (' || pname(atk) || ')');
        p := null; exit;
      end if;

    elsif st = 'def' then
      human_def := exists (select 1 from players where id = def and user_id is not null);
      if human_def or random() < 0.5 then
        if human_def then
          res := lance_decide(m.id, p, def, 'defesa', p_live);
          if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', def); exit; end if;
          p := p - 'res' - 'decision' - 'waiting';
          ok := (res->>'success')::boolean;
          txt := case when ok then res->'option'->>'win' else res->'option'->>'lose' end;
        else
          ok := random() < clampn(0.2 + ((select overall from players where id = def) - (select overall from players where id = (p->>'shooter')::uuid)) / 200.0, 0.08, 0.4);
          txt := case when ok then 'Desarme de ' || pname(def) || '!' else null end;
        end if;
        if ok then
          perform add_stat(m.id, def, 'tackles');
          perform lance_event(m.id, m.minute, 'desarme', opp, def, null, coalesce(txt, 'Desarme!') || case when human_def then ' (' || pname(def) || ')' else '' end);
          p := null; exit;
        elsif human_def then
          perform lance_event(m.id, m.minute, 'jogada', opp, def, null, txt || ' (' || pname(def) || ')');
        end if;
      end if;
      p := p || jsonb_build_object('stage', 'shot');

    elsif st = 'shot' then
      shooter := coalesce((p->>'shooter')::uuid, atk);
      res := lance_decide(m.id, p, shooter, 'finalizacao', p_live);
      if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', shooter); exit; end if;
      p := p - 'res' - 'decision' - 'waiting';
      perform add_stat(m.id, shooter, 'shots');
      if (res->>'success')::boolean then
        p := p || jsonb_build_object('stage', 'gk', 'shot_text', res->'option'->>'win', 'shot_attr', (res->'option'->>'attr'));
      else
        perform lance_event(m.id, m.minute, 'chance', team, shooter, null, res->'option'->>'lose' || ' (' || pname(shooter) || ')');
        p := null; exit;
      end if;

    elsif st = 'gk' then
      shooter := coalesce((p->>'shooter')::uuid, atk);
      assist := (p->>'assist')::uuid;
      if gk is not null and exists (select 1 from players where id = gk and user_id is not null) then
        res := lance_decide(m.id, p, gk, 'goleiro', p_live);
        if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', gk); exit; end if;
        p := p - 'res' - 'decision' - 'waiting';
        ok := (res->>'success')::boolean;   -- sucesso do goleiro = defesa
        txt := case when ok then res->'option'->>'win' || ' (' || pname(gk) || ')' else null end;
      else
        select coalesce(((attrs->>'reflexos')::int + (attrs->>'elasticidade')::int + (attrs->>'posicionamento')::int) / 3, 40) into gka from players where id = gk;
        select coalesce((attrs->>coalesce(p->>'shot_attr', 'chute'))::int, 50) into sha from players where id = shooter;
        save := clampn(0.3 + (coalesce(gka, 35) - sha) / 140.0, 0.1, 0.62);
        ok := gk is not null and random() < save;
        txt := case when ok then 'Defesaça de ' || pname(gk) || '!' else null end;
      end if;
      if ok then
        perform add_stat(m.id, gk, 'saves');
        perform lance_event(m.id, m.minute, 'defesa', opp, gk, null, txt);
      else
        perform add_stat(m.id, shooter, 'goals');
        perform add_stat(m.id, assist, 'assists');
        if is_home then update matches set home_goals = home_goals + 1 where id = m.id;
        else update matches set away_goals = away_goals + 1 where id = m.id; end if;
        perform lance_event(m.id, m.minute, 'gol', team, shooter, assist,
          coalesce(p->>'shot_text', 'GOL!') || ' — ' || pname(shooter) || coalesce(', passe de ' || pname(assist), ''));
      end if;
      p := null; exit;
    else
      p := null; exit;
    end if;
  end loop;

  update matches set live_state = jsonb_set(coalesce(live_state, '{}'), '{pending}', coalesce(p, 'null'::jsonb)) where id = m.id;
  return case when p is null then 'livre' else 'decisao' end;
end $$;

create or replace function pick_player(p_ids uuid[], p_role text) returns uuid language plpgsql volatile as $$
declare ids uuid[]; ws numeric[]; tot numeric := 0; x numeric; acc numeric := 0; i int;
begin
  select array_agg(p.id), array_agg(
           (case p_role
              when 'atk' then case p.position when 'ATA' then 5 when 'PON' then 4 when 'MEI' then 3 when 'VOL' then 1.5 when 'LAT' then 1.3 when 'ZAG' then 0.5 else 0 end
              else case p.position when 'ZAG' then 4 when 'LAT' then 3 when 'VOL' then 3 when 'MEI' then 1 when 'PON' then 0.6 when 'ATA' then 0.3 else 0 end
            end) * case when p.user_id is not null then 3.2 else 1 end)
    into ids, ws from players p where p.id = any(p_ids);
  if ids is null then return null; end if;
  for i in 1 .. array_length(ws, 1) loop tot := tot + ws[i]; end loop;
  if tot <= 0 then return ids[1]; end if;
  x := random() * tot;
  for i in 1 .. array_length(ws, 1) loop
    acc := acc + ws[i];
    if acc >= x and ws[i] > 0 then return ids[i]; end if;
  end loop;
  return ids[array_length(ids, 1)];
end $$;

-- Um minuto de jogo
create or replace function match_step(p_match uuid, p_live boolean) returns text
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; team uuid; opp uuid; mine uuid[]; theirs uuid[]; atk uuid; def uuid; gk uuid; cat text; x numeric;
begin
  select * into m from matches where id = p_match;
  if m.status <> 'ao_vivo' then return m.status; end if;
  if m.live_state->'pending' is not null and m.live_state->'pending' <> 'null'::jsonb then
    return lance_continue(m.id, p_live);
  end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  if m.minute >= mins then perform finish_match(m.id); return 'encerrada'; end if;
  update matches set minute = minute + 1 where id = m.id returning * into m;
  if m.minute = mins / 2 then
    perform lance_event(m.id, m.minute, 'intervalo', null, null, null, 'Fim do 1º tempo: ' || m.home_goals || ' x ' || m.away_goals);
  end if;
  if random() < 0.37 then
    if random() < m.home_strength / (m.home_strength + m.away_strength) then team := m.home_club_id; opp := m.away_club_id;
    else team := m.away_club_id; opp := m.home_club_id; end if;
    select starters into mine from lineups where match_id = m.id and club_id = team;
    select starters into theirs from lineups where match_id = m.id and club_id = opp;
    atk := pick_player(mine, 'atk');
    def := pick_player(theirs, 'def');
    select id into gk from players where id = any(theirs) and position = 'GOL' limit 1;
    x := random();
    cat := case when x < 0.38 then 'finalizacao' when x < 0.7 then 'dribles' else 'passes' end;
    update matches set live_state = jsonb_set(live_state, '{pending}', jsonb_build_object(
      'team', team, 'atk', atk, 'def', def, 'gk', gk, 'cat', cat, 'shooter', atk,
      'stage', case when cat = 'finalizacao' then 'def' else 'build' end)) where id = m.id;
    return lance_continue(m.id, p_live);
  end if;
  return 'livre';
end $$;

-- Responde a decisão (o cliente manda a opção e a precisão da barrinha)
create or replace function answer_decision(p_decision uuid, p_option text, p_timing numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d match_decisions; pl players; opt jsonb; ok boolean; acc numeric; m matches;
begin
  select * into d from match_decisions where id = p_decision for update;
  if d.id is null then raise exception 'Decisão não encontrada'; end if;
  select * into pl from players where id = d.player_id;
  if pl.user_id is distinct from auth.uid() then raise exception 'Essa decisão não é sua'; end if;
  if d.resolved_at is not null then raise exception 'Tempo esgotado: a decisão já foi tomada'; end if;
  if now() > d.expires_at + interval '4 seconds' then raise exception 'Tempo esgotado'; end if;
  select o into opt from jsonb_array_elements(d.options) o where o->>'id' = p_option;
  if opt is null then raise exception 'Opção inválida'; end if;
  acc := clampn(coalesce(p_timing, 0), 0, 1);
  ok := random() < lance_chance(coalesce((pl.attrs->>(opt->>'attr'))::int, 40), (opt->>'diff')::int, acc);
  update match_decisions set chosen_option = p_option, timing = round(acc, 3), outcome = case when ok then 'sucesso' else 'falha' end,
         resolved_at = now() where id = d.id;
  select * into m from matches where id = d.match_id for update;
  update matches set live_state = jsonb_set(live_state, '{pending}',
           (live_state->'pending') || jsonb_build_object('res', jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', pl.id)))
   where id = m.id;
  perform lance_continue(m.id, true);
  update matches set last_tick = now() where id = m.id;
  return jsonb_build_object('success', ok, 'text', case when ok then opt->>'win' else opt->>'lose' end, 'acc', acc,
                            'chance', lance_chance(coalesce((pl.attrs->>(opt->>'attr'))::int, 40), (opt->>'diff')::int, acc));
end $$;

-- Decisão vencida: a IA decide pelo jogador
create or replace function expire_decision(p_match uuid, p_live boolean default true) returns boolean
language plpgsql security definer set search_path = public as $$
declare d match_decisions; pl players; opt jsonb; acc numeric; ok boolean;
begin
  select * into d from match_decisions where match_id = p_match and resolved_at is null and expires_at < now() order by expires_at limit 1 for update;
  if d.id is null then return false; end if;
  select * into pl from players where id = d.player_id;
  opt := ai_pick(d.options, pl.personality);
  acc := ai_acc(coalesce((pl.attrs->>(opt->>'attr'))::int, 40)) * 0.8;   -- não respondeu: decide no susto
  ok := random() < lance_chance(coalesce((pl.attrs->>(opt->>'attr'))::int, 40), (opt->>'diff')::int, acc);
  update match_decisions set chosen_option = opt->>'id', timing = round(acc, 3), outcome = case when ok then 'sucesso' else 'falha' end,
         auto = true, resolved_at = now() where id = d.id;
  update matches set live_state = jsonb_set(live_state, '{pending}',
           (live_state->'pending') || jsonb_build_object('res', jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', pl.id)))
   where id = p_match;
  perform lance_continue(p_match, p_live);
  return true;
end $$;

-- Simula o resto da partida sem esperar ninguém
create or replace function sim_match_full(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i int := 0; st text;
begin
  perform start_match(p_match);
  -- decisão aberta de humano: IA decide
  update match_decisions set expires_at = now() - interval '1 second' where match_id = p_match and resolved_at is null;
  perform expire_decision(p_match, false);
  loop
    st := match_step(p_match, false);
    i := i + 1;
    exit when st = 'encerrada' or i > 400;
  end loop;
  update match_decisions set resolved_at = now(), auto = true, outcome = coalesce(nullif(outcome, ''), 'falha')
   where match_id = p_match and resolved_at is null;
end $$;

-- Fim de jogo: notas, MVP, tabela, XP, moral, notícias
create or replace function finish_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; r record; res int; xp int; hname text; aname text; comp competitions; human_clubs uuid[]; left_n int;
begin
  select * into m from matches where id = p_match for update;
  if m.status = 'encerrada' then return; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  update matches set status = 'encerrada', finished_at = now(), minute = mins,
         live_state = jsonb_set(coalesce(live_state, '{}'), '{pending}', 'null') where id = m.id;
  perform lance_event(m.id, mins, 'apito', null, null, null, 'Fim de jogo: ' || m.home_goals || ' x ' || m.away_goals);

  -- notas
  for r in select s.*, (s.club_id = m.home_club_id) home, p.position, p.user_id from match_player_stats s join players p on p.id = s.player_id where s.match_id = m.id loop
    res := case when r.home then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
    update match_player_stats set minutes = mins,
      rating = clampn(6.0 + r.goals * 1.1 + r.assists * 0.7 + r.key_passes * 0.25 + r.tackles * 0.35 + r.saves * 0.45 + r.shots * 0.05
                      + res * 0.4
                      - case when r.position = 'GOL' then 0.35 * (case when r.home then m.away_goals else m.home_goals end) else 0 end
                      + (select coalesce(sum(case when outcome = 'sucesso' then 0.2 else -0.1 end), 0) from match_decisions
                          where match_id = m.id and player_id = r.player_id and resolved_at is not null)
                      + (random() - 0.5) * 0.6, 3, 10)
     where match_id = m.id and player_id = r.player_id;
  end loop;
  update matches set mvp_player_id = (select player_id from match_player_stats where match_id = m.id order by rating desc, goals desc limit 1) where id = m.id;

  -- tabela
  if m.competition_id is not null then
    update competition_entries set played = played + 1,
      won = won + (m.home_goals > m.away_goals)::int, drawn = drawn + (m.home_goals = m.away_goals)::int, lost = lost + (m.home_goals < m.away_goals)::int,
      goals_for = goals_for + m.home_goals, goals_against = goals_against + m.away_goals,
      points = points + case when m.home_goals > m.away_goals then 3 when m.home_goals = m.away_goals then 1 else 0 end
     where competition_id = m.competition_id and club_id = m.home_club_id;
    update competition_entries set played = played + 1,
      won = won + (m.away_goals > m.home_goals)::int, drawn = drawn + (m.home_goals = m.away_goals)::int, lost = lost + (m.away_goals < m.home_goals)::int,
      goals_for = goals_for + m.away_goals, goals_against = goals_against + m.home_goals,
      points = points + case when m.away_goals > m.home_goals then 3 when m.home_goals = m.away_goals then 1 else 0 end
     where competition_id = m.competition_id and club_id = m.away_club_id;
  end if;

  -- cansaço e moral
  update players set condition = greatest(20, condition - 12)
   where id in (select player_id from match_player_stats where match_id = m.id);
  update players set morale = least(100, greatest(0, morale + case
      when (club_id = m.home_club_id and m.home_goals > m.away_goals) or (club_id = m.away_club_id and m.away_goals > m.home_goals) then 5
      when m.home_goals = m.away_goals then 0 else -4 end))
   where club_id in (m.home_club_id, m.away_club_id);

  -- XP dos humanos
  for r in select s.*, p.user_id, (s.club_id = m.home_club_id) home from match_player_stats s join players p on p.id = s.player_id
            where s.match_id = m.id and p.user_id is not null loop
    res := case when r.home then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
    xp := greatest(15, 30 + case res when 1 then 20 when 0 then 8 else 0 end + r.goals * 20 + r.assists * 12 + r.tackles * 4 + r.saves * 5
                       + round((r.rating - 6) * 10)::int + case when r.player_id = (select mvp_player_id from matches where id = m.id) then 25 else 0 end);
    update match_player_stats set xp_gained = xp where match_id = m.id and player_id = r.player_id;
    perform grant_xp(r.player_id, xp, 'partida');
    update players set popularity = least(100, popularity + r.goals * 2 + case when res = 1 then 1 else 0 end),
                       prestige = least(100, prestige + case when r.rating >= 8 then 2 when r.rating >= 7 then 1 else 0 end)
     where id = r.player_id;
  end loop;

  -- notícias e vestiário (só jogos com clube dos amigos)
  select array_agg(id) into human_clubs from clubs where id in (m.home_club_id, m.away_club_id) and kind = 'usuario';
  if human_clubs is not null then
    select short_name into hname from clubs where id = m.home_club_id;
    select short_name into aname from clubs where id = m.away_club_id;
    insert into news (world_id, club_id, kind, title, body)
    values (m.world_id, human_clubs[1], 'analise', hname || ' ' || m.home_goals || ' x ' || m.away_goals || ' ' || aname,
            coalesce('Destaque: ' || (select nickname from players where id = (select mvp_player_id from matches where id = m.id)) || '. ', '')
            || coalesce((select string_agg(pname(player_id) || ' (' || minute || '''' || ')', ', ' order by minute) from match_events where match_id = m.id and kind = 'gol'), 'Sem gols.'));
    insert into locker_messages (club_id, kind, body)
    select c, 'partida', 'Fim de jogo: ' || hname || ' ' || m.home_goals || ' x ' || m.away_goals || ' ' || aname from unnest(human_clubs) c;
  end if;

  -- acabou a temporada?
  select count(*) into left_n from matches where season_id = m.season_id and status <> 'encerrada';
  if left_n = 0 and m.season_id is not null then perform end_season(m.season_id); end if;
end $$;

-- Avança o mundo: inicia jogos do horário, simula os que não têm humanos, encerra ao vivo abandonados
create or replace function world_tick() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; started int := 0; simulated int := 0; win int;
begin
  select coalesce((settings->>'live_window_minutes')::int, 20) into win from worlds where id = current_world_id();
  perform recover_condition();
  for m in select * from matches where status = 'agendada' and scheduled_at <= now() order by scheduled_at limit 80 for update skip locked loop
    if match_has_humans(m) then perform start_match(m.id); started := started + 1;
    else perform sim_match_full(m.id); simulated := simulated + 1; end if;
  end loop;
  for m in select * from matches where status = 'ao_vivo' and started_at < now() - make_interval(mins => win) for update skip locked loop
    perform sim_match_full(m.id); simulated := simulated + 1;
  end loop;
  return jsonb_build_object('started', started, 'simulated', simulated);
end $$;

-- Relógio da partida ao vivo (quem está assistindo chama a cada ~2 s)
create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;   -- outro cliente está avançando
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if not locked then null;
  elsif m.status = 'agendada' and m.scheduled_at <= now() then perform start_match(m.id); select * into m from matches where id = p_match; end if;
  if locked and m.status = 'ao_vivo' then
    select coalesce((settings->>'tick_ms')::int, 1800) into ms from worlds where id = m.world_id;
    if exists (select 1 from match_decisions where match_id = m.id and resolved_at is null) then
      perform expire_decision(m.id);
    elsif m.last_tick is null or now() - m.last_tick >= make_interval(secs => ms / 1000.0) then
      perform match_step(m.id, true);
      update matches set last_tick = now() where id = m.id;
    end if;
    select * into m from matches where id = p_match;
  end if;
  select jsonb_build_object('id', d.id, 'player_id', d.player_id, 'situation', d.situation, 'options', d.options,
                            'expires_at', d.expires_at, 'category', d.outcome, 'nickname', p.nickname, 'user_id', p.user_id)
    into dec from match_decisions d join players p on p.id = d.player_id
   where d.match_id = m.id and d.resolved_at is null order by d.expires_at limit 1;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now());
end $$;

-- ------------------------------------------------------------ FIM DE TEMPORADA
create or replace function end_season(p_season uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s seasons; w uuid; ns uuid; d record; comp competitions; champ uuid; up uuid[]; down uuid[]; r record; victim clubs; nc uuid;
  ups int; downs int;
begin
  select * into s from seasons where id = p_season for update;
  if s.status = 'encerrada' then return; end if;
  w := s.world_id;
  select (settings->>'promoted')::int, (settings->>'relegated')::int into ups, downs from worlds where id = w;
  ups := coalesce(ups, 3); downs := coalesce(downs, 3);
  create temp table _moves (club_id uuid, from_tier int, to_tier int) on commit drop;

  for d in select * from divisions where world_id = w order by tier loop
    select * into comp from competitions where season_id = s.id and kind = 'liga' and division_id = d.id;
    if comp.id is null then continue; end if;
    select array_agg(club_id order by points desc, goals_for - goals_against desc, goals_for desc) into up
      from competition_entries where competition_id = comp.id;
    champ := up[1];
    insert into trophies (world_id, season_id, competition_id, club_id, title) values (w, s.id, comp.id, champ, comp.name);
    insert into news (world_id, club_id, kind, title, body)
    select w, champ, 'premio', name || ' é campeão da ' || d.name || '!', 'Título da ' || comp.name || '.' from clubs where id = champ;
    perform log_history(champ, null, 'titulo', (select name from clubs where id = champ) || ' conquistou a ' || comp.name);
    if d.tier > 1 then insert into _moves select x, d.tier, d.tier - 1 from unnest(up[1:ups]) x; end if;
    if d.tier < (select max(tier) from divisions where world_id = w) then
      insert into _moves select x, d.tier, d.tier + 1 from unnest(up[array_length(up, 1) - downs + 1:array_length(up, 1)]) x;
    end if;
    update competitions set status = 'encerrada' where id = comp.id;
  end loop;

  for r in select mv.club_id, dv.id div_id, dv.name dname, mv.from_tier, mv.to_tier from _moves mv join divisions dv on dv.world_id = w and dv.tier = mv.to_tier loop
    update clubs set division_id = r.div_id where id = r.club_id;
    insert into news (world_id, club_id, kind, title)
    select w, r.club_id, 'noticia', name || case when r.to_tier < r.from_tier then ' sobe para a ' else ' cai para a ' end || r.dname
      from clubs where id = r.club_id;
    perform log_history(r.club_id, null, case when r.to_tier < r.from_tier then 'acesso' else 'rebaixamento' end,
      (select name from clubs where id = r.club_id) || case when r.to_tier < r.from_tier then ' subiu para a ' else ' caiu para a ' end || r.dname);
  end loop;

  -- clubes de amigos que esperavam a temporada acabar entram agora (no lugar do clube real mais fraco da série)
  for r in select * from clubs where world_id = w and status = 'aguardando' loop
    select * into victim from clubs where division_id = r.division_id and kind = 'real' and status = 'ativo' order by reputation asc, random() limit 1;
    if victim.id is not null then
      update clubs set status = 'fora', division_id = null where id = victim.id;
      update clubs set status = 'ativo' where id = r.id;
    end if;
  end loop;

  update seasons set status = 'encerrada', ends_at = current_date where id = s.id;
  insert into seasons (world_id, number, year, status) values (w, s.number + 1, s.year + 1, 'pre') returning id into ns;
  update worlds set current_season_id = ns where id = w;
  for d in select * from divisions where world_id = w loop
    insert into competitions (world_id, season_id, kind, division_id, name) values (w, ns, 'liga', d.id, d.name || ' ' || (s.year + 1)) returning id into nc;
    insert into competition_entries (competition_id, club_id) select nc, id from clubs where division_id = d.id and status = 'ativo';
  end loop;
  -- descanso
  update players set condition = 100, injured_until = null where world_id = w;
  insert into news (world_id, kind, title, body) values (w, 'noticia', 'Fim da temporada ' || s.year,
    'Campeões coroados, acessos e rebaixamentos definidos. A pré-temporada ' || (s.year + 1) || ' está aberta.');
  perform log_history(null, null, 'temporada_fim', 'Terminou a temporada ' || s.year);
end $$;

-- condição física volta 3 pontos por hora de descanso (rodado pelo world_tick no máximo 1x por hora)
create or replace function recover_condition() returns void language plpgsql security definer set search_path = public as $$
declare w worlds; hrs int;
begin
  select * into w from worlds where id = current_world_id() for update;
  hrs := floor(extract(epoch from now() - coalesce((w.settings->>'last_recover')::timestamptz, now() - interval '1 hour')) / 3600);
  if hrs < 1 then return; end if;
  update players set condition = least(100, condition + 3 * least(hrs, 30)) where world_id = w.id and condition < 100;
  update worlds set settings = settings || jsonb_build_object('last_recover', now()) where id = w.id;
end $$;

-- ------------------------------------------------------------ ESTATÍSTICAS DA TEMPORADA
create or replace view player_season_stats with (security_invoker = true) as
select m.season_id, s.player_id, s.club_id, count(*)::int as jogos, sum(s.goals)::int as gols, sum(s.assists)::int as assistencias,
       sum(s.saves)::int as defesas, sum(s.tackles)::int as desarmes, round(avg(s.rating), 2) as nota,
       count(*) filter (where m.mvp_player_id = s.player_id)::int as mvps
  from match_player_stats s join matches m on m.id = s.match_id
 where m.status = 'encerrada'
 group by m.season_id, s.player_id, s.club_id;
grant select on player_season_stats to authenticated;

-- ------------------------------------------------------------ PERMISSÕES
do $$
declare f text;
begin
  foreach f in array array[
    'auto_lineup(uuid,uuid)','start_match(uuid)','lance_decide(uuid,jsonb,uuid,text,boolean)','lance_continue(uuid,boolean)',
    'match_step(uuid,boolean)','expire_decision(uuid,boolean)','sim_match_full(uuid)','finish_match(uuid)','end_season(uuid)',
    'ensure_stats(uuid,uuid,uuid)','add_stat(uuid,uuid,text,integer)','lance_event(uuid,integer,text,uuid,uuid,uuid,text,jsonb)',
    'recover_condition()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['start_season()','play_next_round_now()','world_tick()','match_tick(uuid)','answer_decision(uuid,text,numeric)','is_admin()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
