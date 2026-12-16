-- ============================================================
-- THE CLUB — TÉCNICO MANDA NA RODADA + TODOS PRONTOS ANTES DO APITO (16/12)
--  • Só o técnico passa os dias e começa a rodada (save sem técnico de verdade: qualquer um, como antes).
--  • Jogo com amigos não começa direto: abre a sala do jogo. Cada amigo do jogo (jogadores escalados
--    e os técnicos) clica "Pronto"; com todos prontos a bola rola. O técnico escolhe antes a formação,
--    o estilo e os titulares. Quem sumir: depois de 90 s o técnico pode começar sem esperar.
--  • Durante o jogo o técnico muda estilo e formação sem pausar (as trocas já existiam).
--  • A partida não começa mais sozinha só por abrir a página (só pelo "Começar rodada").
-- ============================================================
begin;

alter table matches add column if not exists lobby_at timestamptz;
alter table matches add column if not exists ready_users uuid[] not null default '{}';

-- é técnico (de verdade) desse clube?
create or replace function is_coach_of(p_player uuid, p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_player is not null and (
    human_coach_of(p_club) = p_player
    or exists (select 1 from club_roles r where r.club_id = p_club and r.player_id = p_player and r.ended_at is null and r.role = 'treinador'))
$$;

-- técnicos de verdade do save (nomes), para avisar quem pode passar os dias
create or replace function world_coaches(p_world uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(distinct jsonb_build_object('player', x.pid, 'name', p.nickname, 'club', x.club_id)), '[]')
    from (select co.player_id pid, co.club_id from coaches co join clubs c on c.id = co.club_id
           where c.world_id = p_world and co.status = 'ativo' and not co.is_ai
          union
          select r.player_id, r.club_id from club_roles r join clubs c on c.id = r.club_id
           where c.world_id = p_world and r.ended_at is null and r.role = 'treinador') x
    join players p on p.id = x.pid and p.user_id is not null
$$;

-- posso mexer no calendário? (save com técnico de verdade: só ele; sem técnico: qualquer um)
create or replace function can_run_calendar() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare w uuid := current_world_id(); co jsonb; me uuid := my_player_id();
begin
  if exists (select 1 from profiles where id = auth.uid() and is_admin) then return true; end if;
  co := world_coaches(w);
  if jsonb_array_length(co) = 0 then return true; end if;
  return exists (select 1 from jsonb_array_elements(co) x where (x->>'player')::uuid = me);
end $$;

create or replace function game_calendar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w worlds; me players; nx matches; today int; live int; s seasons; co jsonb;
begin
  select * into w from worlds where id = current_world_id();
  select * into s from seasons where id = w.current_season_id;
  select * into me from players where id = my_player_id();
  select count(*) into today from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date;
  select count(*) into live from matches where world_id = w.id and status = 'ao_vivo';
  if me.club_id is not null then
    select * into nx from matches where season_id = w.current_season_id and status in ('agendada','ao_vivo')
       and (home_club_id = me.club_id or away_club_id = me.club_id) order by scheduled_at limit 1;
  end if;
  co := world_coaches(w.id);
  return jsonb_build_object(
    'date', w.game_date, 'dow', extract(dow from w.game_date)::int,
    'season_status', s.status, 'season_year', s.year,
    'round_today', today, 'live', live,
    'my_live', (select id from matches where world_id = w.id and status = 'ao_vivo' and me.club_id in (home_club_id, away_club_id) limit 1),
    'my_lobby', exists (select 1 from matches where world_id = w.id and status = 'ao_vivo' and lobby_at is not null and me.club_id in (home_club_id, away_club_id)),
    'can_run', can_run_calendar(),
    'coaches', (select coalesce(jsonb_agg(x->>'name'), '[]') from jsonb_array_elements(co) x),
    'next', case when nx.id is null then null else jsonb_build_object('id', nx.id, 'round', nx.round, 'date', match_day(nx.scheduled_at),
             'days', match_day(nx.scheduled_at) - w.game_date, 'home', nx.home_club_id, 'away', nx.away_club_id, 'status', nx.status) end,
    'next_round_date', (select min(match_day(scheduled_at)) from matches where season_id = w.current_season_id and status = 'agendada')
  );
end $$;

create or replace function advance_days(p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; n int := 0; i int;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  if not can_run_calendar() then raise exception 'Só o técnico passa os dias.'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
    raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
  end if;
  for i in 1 .. greatest(1, least(coalesce(p_days, 1), 7)) loop
    if exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
      exit;
    end if;
    w.game_date := w.game_date + 1; n := n + 1;
    insert into day_news (player_id, day, kind, title, body)
      select id, w.game_date, 'lesao', 'Liberado pelo departamento médico', 'Você está recuperado e pode voltar a jogar.'
        from players where world_id = w.id and user_id is not null and injured_until is not null and injured_until - 1 <= current_date;
    perform daily_tick(w.id);
    perform reveal_nights(w.id, w.game_date);
  end loop;
  if n = 0 then raise exception 'Hoje é dia de jogo: comece a rodada primeiro.'; end if;
  update worlds set game_date = w.game_date where id = w.id;
  return game_calendar() || jsonb_build_object('passed', n);
end $$;

-- rodada: jogo com humano abre a sala (todos prontos → bola rola); o resto é simulado na hora
create or replace function start_round() returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; m matches; started int := 0; simulated int := 0;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  if not can_run_calendar() then raise exception 'Só o técnico começa a rodada.'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if not exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
    raise exception 'Hoje não tem rodada. Passe os dias até o dia do jogo.';
  end if;
  for m in select * from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date
            order by scheduled_at for update skip locked loop
    if match_has_humans(m) then
      perform start_match(m.id);
      update matches set mode = 'acao', host_user = null, host_sid = null, host_seen = null, lobby_at = now(), ready_users = '{}' where id = m.id;
      update match_events set data = jsonb_set(data, '{text}', to_jsonb(replace(data->>'text', 'Rola a bola! ', 'Times no vestiário. ')))
       where match_id = m.id and kind = 'apito' and minute = 0;
      started := started + 1;
    else perform sim_match_full(m.id); simulated := simulated + 1; end if;
  end loop;
  return jsonb_build_object('started', started, 'simulated', simulated) || game_calendar();
end $$;

-- técnico do jogo: o clube dele nessa partida
create or replace function my_coach_club(m matches) returns uuid
language sql stable security definer set search_path = public as $$
  select case when is_coach_of(my_player_id(), m.home_club_id) then m.home_club_id
              when is_coach_of(my_player_id(), m.away_club_id) then m.away_club_id
              when exists (select 1 from profiles where id = auth.uid() and is_admin)
                   and (select club_id from players where id = my_player_id()) in (m.home_club_id, m.away_club_id)
                then (select club_id from players where id = my_player_id()) end
$$;

-- quem do jogo é gente de verdade: jogadores escalados (titulares e banco) e os técnicos
create or replace function match_humans(p_match uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (select * from matches where id = p_match),
  ids as (
    select unnest(l.starters || l.bench) pid, l.club_id, false coach from lineups l, m where l.match_id = m.id
    union
    select human_coach_of(c), c, true from m, unnest(array[m.home_club_id, m.away_club_id]) c where human_coach_of(c) is not null
    union
    select r.player_id, r.club_id, true from m, club_roles r
     where r.club_id in (m.home_club_id, m.away_club_id) and r.ended_at is null and r.role = 'treinador'
  )
  select coalesce(jsonb_agg(jsonb_build_object('user', p.user_id, 'player', p.id, 'name', p.nickname, 'club', x.club_id, 'coach', x.coach)
                            order by x.coach desc, p.nickname), '[]')
    from (select distinct on (pid) pid, club_id, coach from ids order by pid, coach desc) x
    join players p on p.id = x.pid and p.user_id is not null
$$;

-- apito de verdade: sai da sala e a bola rola (o anfitrião assume quando entrar)
create or replace function acao_kickoff(p_match uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update matches set lobby_at = null, started_at = now(), last_tick = now(), minute = 0,
         host_user = null, host_sid = null, host_seen = null
   where id = p_match and status = 'ao_vivo' and lobby_at is not null;
  if found then perform lance_event(p_match, 0, 'apito', null, null, null, p_text); end if;
end $$;

-- "Pronto" (ou desfaz): com todos prontos, começa
create or replace function acao_pronto(p_match uuid, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; hs jsonb; need uuid[]; me uuid := auth.uid();
begin
  select * into m from matches where id = p_match for update;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if m.status <> 'ao_vivo' or m.lobby_at is null then return jsonb_build_object('started', true); end if;
  hs := match_humans(m.id);
  select array_agg(distinct (x->>'user')::uuid) into need from jsonb_array_elements(hs) x;
  if not (me = any(coalesce(need, '{}'))) then raise exception 'Você não está nesse jogo'; end if;
  update matches set ready_users = case when p_on then array(select distinct u from unnest(ready_users || me) u)
                                         else array_remove(ready_users, me) end
   where id = m.id returning * into m;
  if not exists (select 1 from unnest(need) u where not (u = any(m.ready_users))) then
    perform acao_kickoff(m.id, 'Todos prontos. Rola a bola!');
    return jsonb_build_object('started', true);
  end if;
  return jsonb_build_object('started', false, 'ready', m.ready_users);
end $$;

-- alguém sumiu: depois de 90 s o técnico (ou, sem técnico, quem está no jogo) começa sem esperar
create or replace function acao_comecar_ja(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := my_player_id(); hs jsonb;
begin
  select * into m from matches where id = p_match for update;
  if m.id is null or m.status <> 'ao_vivo' or m.lobby_at is null then return; end if;
  hs := match_humans(m.id);
  if not (my_coach_club(m) is not null
          or (human_coach_of(m.home_club_id) is null and human_coach_of(m.away_club_id) is null
              and exists (select 1 from jsonb_array_elements(hs) x where (x->>'player')::uuid = me))) then
    raise exception 'Só o técnico começa sem esperar';
  end if;
  if now() - m.lobby_at < interval '90 seconds' then raise exception 'Espere os amigos mais um pouco (90 s)'; end if;
  perform acao_kickoff(m.id, 'O técnico mandou começar. Quem não ficou pronto joga com a IA até entrar.');
end $$;

-- estilo do time (defensivo / equilibrado / ofensivo): vale na hora, sem pausar
create or replace function set_team_style(p_match uuid, p_style text) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; cl uuid; me players;
begin
  if p_style not in ('def', 'eq', 'of') then raise exception 'Estilo inválido'; end if;
  select * into m from matches where id = p_match;
  if m.id is null or m.status <> 'ao_vivo' then raise exception 'O jogo não está rolando'; end if;
  cl := my_coach_club(m);
  if cl is null then raise exception 'Só o técnico muda o estilo do time'; end if;
  select * into me from players where id = my_player_id();
  update lineups set tactic = coalesce(tactic, '{}'::jsonb) || jsonb_build_object('style', p_style) where match_id = m.id and club_id = cl;
  if m.lobby_at is null then
    perform lance_event(m.id, m.minute, 'apito', cl, me.id, null, 'O técnico ' || me.nickname || ' mandou o time jogar ' ||
      case p_style when 'def' then 'fechado (defensivo)' when 'of' then 'pra frente (ofensivo)' else 'equilibrado' end || '.');
  end if;
end $$;

-- formação: antes do apito ou com o jogo rolando
create or replace function set_match_formation(p_match uuid, p_form text) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; cl uuid; me players;
begin
  if p_form not in ('2-3-1', '3-2-1', '2-2-2', '3-1-2') then raise exception 'Formação inválida'; end if;
  select * into m from matches where id = p_match;
  if m.id is null or m.status <> 'ao_vivo' then raise exception 'O jogo não está rolando'; end if;
  cl := my_coach_club(m);
  if cl is null then raise exception 'Só o técnico muda a formação'; end if;
  select * into me from players where id = my_player_id();
  update lineups set formation = p_form where match_id = m.id and club_id = cl;
  if m.lobby_at is null then
    perform lance_event(m.id, m.minute, 'apito', cl, me.id, null, 'O técnico ' || me.nickname || ' mudou o time para o ' || p_form || '.');
  end if;
end $$;

-- antes do apito o técnico troca titular e reserva à vontade (não conta como substituição)
create or replace function lobby_swap(p_match uuid, p_out uuid, p_in uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; cl uuid; l lineups; olds numeric; news numeric; ns uuid[];
begin
  select * into m from matches where id = p_match for update;
  if m.id is null or m.status <> 'ao_vivo' or m.lobby_at is null then raise exception 'Isso só dá antes do apito'; end if;
  cl := my_coach_club(m);
  if cl is null then raise exception 'Só o técnico mexe nos titulares'; end if;
  select * into l from lineups where match_id = m.id and club_id = cl for update;
  if not (p_out = any(l.starters)) or not (p_in = any(l.bench)) then raise exception 'Escolha um titular e um reserva'; end if;
  if exists (select 1 from players where id = p_in and injured_until is not null and injured_until > current_date) then raise exception 'Ele está lesionado'; end if;
  olds := team_strength(l.starters);
  ns := array_replace(l.starters, p_out, p_in);
  news := team_strength(ns);
  update lineups set starters = ns, bench = array_replace(l.bench, p_in, p_out) where match_id = m.id and club_id = cl;
  delete from match_player_stats where match_id = m.id and player_id = p_out;
  perform ensure_stats(m.id, p_in, cl);
  if cl = m.home_club_id then update matches set home_strength = home_strength * news / greatest(olds, 1) where id = m.id;
  else update matches set away_strength = away_strength * news / greatest(olds, 1) where id = m.id; end if;
end $$;

-- estilo do time: o que o técnico escolheu; senão as instruções dos titulares (ou a personalidade do técnico da IA)
create or replace function side_style(p_match uuid, p_club uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select l.tactic->>'style' from lineups l where l.match_id = p_match and l.club_id = p_club and l.tactic->>'style' in ('def', 'eq', 'of')),
    (select case when x.o - x.s >= 2 then 'of' when x.s - x.o >= 2 then 'def' end
       from (select count(*) filter (where e.value = 'ousada') o, count(*) filter (where e.value = 'segura') s
               from lineups l, jsonb_each_text(coalesce(l.tactic->'instr', '{}'::jsonb)) e
              where l.match_id = p_match and l.club_id = p_club and e.key in (select unnest(l.starters)::text)) x),
    (select case personality when 'ofensivo' then 'of' when 'defensivo' then 'def' end
       from coaches where club_id = p_club and status = 'ativo' and is_ai limit 1),
    'eq')
$$;

create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb; ck text; cn text; lob jsonb;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  -- (a partida só começa pelo "Começar rodada" do técnico; abrir a página não dá mais o apito)
  -- modo jogado: o servidor só confere se o anfitrião está vivo (na sala, ninguém joga ainda)
  if locked and m.status = 'ao_vivo' and m.mode = 'acao' and m.lobby_at is null then
    if (m.host_seen is null and now() - m.started_at > interval '40 seconds') or m.host_seen < now() - interval '25 seconds' then
      perform acao_to_sim(m.id);
      select * into m from matches where id = p_match;
    end if;
  end if;
  if locked and m.status = 'ao_vivo' and m.mode = 'sim' then
    select coalesce((settings->>'tick_ms')::int, 1800) into ms from worlds where id = m.world_id;
    if exists (select 1 from match_decisions where match_id = m.id and resolved_at is null) then
      perform expire_decision(m.id);
    elsif m.last_tick is null or now() - m.last_tick >= make_interval(secs => ms / 1000.0 / greatest(coalesce(m.speed, 1), 1)) then
      perform match_step(m.id, true);
      perform ai_subs(m.id);
      update matches set last_tick = now() where id = m.id;
    end if;
    select * into m from matches where id = p_match;
  end if;
  select jsonb_build_object('id', d.id, 'player_id', d.player_id, 'situation', d.situation, 'options', d.options,
                            'expires_at', d.expires_at, 'category', d.outcome, 'nickname', p.nickname, 'user_id', p.user_id,
                            'weight', d.weight, 'kind', d.kind, 'club_id', (select club_id from lineups where match_id = m.id and d.player_id = any(starters) limit 1))
    into dec from match_decisions d join players p on p.id = d.player_id
   where d.match_id = m.id and d.resolved_at is null and m.mode = 'sim' order by d.expires_at limit 1;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  select kind, name into ck, cn from competitions where id = m.competition_id;
  ht := m.live_state->'halftime';
  if ht is not null then
    ht := ht || jsonb_build_object('home_coach', (select user_id from players where id = human_coach_of(m.home_club_id)),
                                   'away_coach', (select user_id from players where id = human_coach_of(m.away_club_id)));
  end if;
  if m.status = 'ao_vivo' and m.lobby_at is not null then
    lob := jsonb_build_object('since', m.lobby_at, 'wait', 90, 'ready', to_jsonb(m.ready_users), 'humans', match_humans(m.id));
  end if;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', ht,
                            'referee', m.referee, 'crowd', m.crowd, 'competition', jsonb_build_object('kind', ck, 'name', cn),
                            'speed', coalesce(m.speed, 1), 'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)),
                            'mode', m.mode, 'host_sid', m.host_sid, 'fut', case when m.mode = 'acao' then match_fut(m) end, 'lobby', lob,
                            'host_alive', m.host_seen is not null and m.host_seen > now() - interval '15 seconds');
end $$;

-- entrar na partida jogada: na sala ninguém vira anfitrião (o jogo ainda não começou)
create or replace function acao_entrar(p_match uuid, p_sid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; was text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  select * into m from matches where id = p_match for update;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if m.world_id <> current_world_id() then raise exception 'Essa partida é de outro save'; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  if m.status = 'ao_vivo' and m.lobby_at is null and match_has_humans(m)
     and (m.mode = 'sim' or m.host_sid = p_sid or m.host_seen is null or m.host_seen < now() - interval '12 seconds') then
    was := m.mode;
    update matches set mode = 'acao', host_user = auth.uid(), host_sid = p_sid, host_seen = now() where id = m.id
    returning * into m;
    if was = 'sim' then
      update match_decisions set resolved_at = now() where match_id = m.id and resolved_at is null;
      perform lance_event(m.id, m.minute, 'apito', null, null, null, 'Os jogadores entraram em campo: a partida volta a ser jogada.');
    end if;
  end if;
  return jsonb_build_object('status', m.status, 'mode', m.mode, 'host', m.host_sid = p_sid, 'host_sid', m.host_sid,
                            'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals);
end $$;

do $$
declare f text;
begin
  foreach f in array array['is_coach_of(uuid,uuid)','world_coaches(uuid)','match_humans(uuid)','acao_kickoff(uuid,text)','my_coach_club(matches)','side_style(uuid,uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['can_run_calendar()','game_calendar()','advance_days(integer)','start_round()','acao_pronto(uuid,boolean)','acao_comecar_ja(uuid)',
    'set_team_style(uuid,text)','set_match_formation(uuid,text)','lobby_swap(uuid,uuid,uuid)','match_tick(uuid)','acao_entrar(uuid,text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
