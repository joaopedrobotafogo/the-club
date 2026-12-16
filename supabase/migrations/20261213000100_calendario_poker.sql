-- ============================================================
-- CALENDÁRIO VIRTUAL + PÔQUER DE VERDADE (Texas Hold'em)
-- O tempo do jogo não anda sozinho: tem uma data do jogo (worlds.game_date) que só avança
-- com "Passar 1 dia" / "Passar 3 dias". Rodadas às quartas e domingos. No dia do jogo aparece
-- "Começar rodada". Manhã/noite/cassino/treinos/campanhas contam por dia do jogo.
-- ============================================================

alter table worlds add column if not exists game_date date;
update worlds set game_date = (now() at time zone 'America/Sao_Paulo')::date where game_date is null;

alter table training_sessions add column if not exists day date;
update training_sessions set day = (created_at at time zone 'America/Sao_Paulo')::date where day is null;
alter table club_actions add column if not exists day date;
update club_actions set day = (created_at at time zone 'America/Sao_Paulo')::date where day is null;

-- hoje = a data do jogo
create or replace function sp_today() returns date language sql stable security definer set search_path = public as $$
  select coalesce((select game_date from worlds where id = current_world_id()), (now() at time zone 'America/Sao_Paulo')::date)
$$;
alter table training_sessions alter column day set default sp_today();
alter table club_actions alter column day set default sp_today();

-- horário (virtual) do jogo: 16h do dia
create or replace function game_kick(p_day date) returns timestamptz language sql immutable as $$
  select (p_day + time '16:00') at time zone 'America/Sao_Paulo'
$$;
create or replace function match_day(p_at timestamptz) returns date language sql immutable as $$
  select (p_at at time zone 'America/Sao_Paulo')::date
$$;
-- dias de rodada: quarta e domingo (como no Brasileirão)
create or replace function next_match_day(p_day date) returns date language sql immutable as $$
  select min(d)::date from generate_series(p_day, p_day + 6, interval '1 day') d where extract(dow from d) in (0, 3)
$$;
-- n-ésimo dia de rodada depois de p_base (n = 0 é o próprio p_base, que já é dia de rodada)
create or replace function round_day(p_base date, p_n int) returns date language sql immutable as $$
  select d::date from generate_series(p_base, p_base + p_n * 4 + 7, interval '1 day') d
   where extract(dow from d) in (0, 3) order by d offset p_n limit 1
$$;

-- remarca os jogos que faltam: quartas e domingos a partir do próximo dia de rodada
do $$
declare w worlds; rmin int; base date;
begin
  for w in select * from worlds loop
    select min(round) into rmin from matches where season_id = w.current_season_id and status = 'agendada';
    if rmin is null then continue; end if;
    base := next_match_day(w.game_date + 1);
    update matches set scheduled_at = game_kick(round_day(base, round - rmin))
     where season_id = w.current_season_id and status = 'agendada';
  end loop;
end $$;

-- a recuperação agora é por dia do jogo (dentro de advance_days)
create or replace function recover_condition() returns void language plpgsql security definer set search_path = public as $$
begin
  return;
end $$;

-- um dia passa: descanso, lesões andam
create or replace function daily_tick(p_world uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update players p set condition = least(100, condition + 10 + 4 * facility_level(p.club_id, 'ala_medica')
                                   + case when p.user_id is not null and house_tier(p.id) >= 2 then 3 else 0 end)
   where world_id = p_world and condition < 100;
  update players set injured_until = case when injured_until - 1 <= current_date then null else injured_until - 1 end
   where world_id = p_world and injured_until is not null;
end $$;

create or replace function game_calendar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w worlds; me players; nx matches; today int; live int; s seasons;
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
  return jsonb_build_object(
    'date', w.game_date, 'dow', extract(dow from w.game_date)::int,
    'season_status', s.status, 'season_year', s.year,
    'round_today', today, 'live', live,
    'my_live', (select id from matches where world_id = w.id and status = 'ao_vivo' and me.club_id in (home_club_id, away_club_id) limit 1),
    'next', case when nx.id is null then null else jsonb_build_object('id', nx.id, 'round', nx.round, 'date', match_day(nx.scheduled_at),
             'days', match_day(nx.scheduled_at) - w.game_date, 'home', nx.home_club_id, 'away', nx.away_club_id, 'status', nx.status) end,
    'next_round_date', (select min(match_day(scheduled_at)) from matches where season_id = w.current_season_id and status = 'agendada')
  );
end $$;

-- Passar 1 dia / Passar 3 dias: para no dia de jogo (aí é "Começar rodada")
create or replace function advance_days(p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; n int := 0; i int;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
    raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
  end if;
  for i in 1 .. greatest(1, least(coalesce(p_days, 1), 7)) loop
    if exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
      exit;
    end if;
    w.game_date := w.game_date + 1; n := n + 1;
    perform daily_tick(w.id);
  end loop;
  if n = 0 then raise exception 'Hoje é dia de jogo: comece a rodada primeiro.'; end if;
  update worlds set game_date = w.game_date where id = w.id;
  return game_calendar() || jsonb_build_object('passed', n);
end $$;

-- Começar rodada: jogos com humanos ficam ao vivo, os outros são simulados na hora
create or replace function start_round() returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; m matches; started int := 0; simulated int := 0;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if not exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
    raise exception 'Hoje não tem rodada. Passe os dias até o dia do jogo.';
  end if;
  for m in select * from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date
            order by scheduled_at for update skip locked loop
    if match_has_humans(m) then perform start_match(m.id); started := started + 1;
    else perform sim_match_full(m.id); simulated := simulated + 1; end if;
  end loop;
  return jsonb_build_object('started', started, 'simulated', simulated) || game_calendar();
end $$;

-- o mundo não inicia mais jogos sozinho: só encerra os ao vivo abandonados
create or replace function world_tick() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; simulated int := 0; win int;
begin
  select coalesce((settings->>'live_window_minutes')::int, 20) into win from worlds where id = current_world_id();
  for m in select * from matches where status = 'ao_vivo' and started_at < now() - make_interval(mins => win) for update skip locked loop
    perform sim_match_full(m.id); simulated := simulated + 1;
  end loop;
  return jsonb_build_object('started', 0, 'simulated', simulated);
end $$;

-- atalho do administrador: pula até o dia da próxima rodada e começa
create or replace function play_next_round_now() returns int
language plpgsql security definer set search_path = public as $$
declare w worlds; d date; r jsonb;
begin
  if not is_admin() then raise exception 'Só o administrador do mundo pode antecipar a rodada'; end if;
  select * into w from worlds where id = current_world_id() for update;
  select min(match_day(scheduled_at)) into d from matches where season_id = w.current_season_id and status = 'agendada';
  if d is null then raise exception 'Não há rodada pendente'; end if;
  while w.game_date < d loop w.game_date := w.game_date + 1; perform daily_tick(w.id); end loop;
  update worlds set game_date = w.game_date where id = w.id;
  r := start_round();
  return coalesce((r->>'started')::int, 0) + coalesce((r->>'simulated')::int, 0);
end $$;

-- tem jogo hoje ou amanhã (dia do jogo)?
create or replace function match_soon(p_club uuid) returns boolean language sql stable as $$
  select p_club is not null and exists (select 1 from matches where status in ('agendada','ao_vivo')
    and (home_club_id = p_club or away_club_id = p_club) and match_day(scheduled_at) <= sp_today() + 1)
$$;

create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if not locked then null;
  end if;   -- jogo só começa pelo "Começar rodada"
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
                            'expires_at', d.expires_at, 'category', d.outcome, 'nickname', p.nickname, 'user_id', p.user_id, 'weight', d.weight)
    into dec from match_decisions d join players p on p.id = d.player_id
   where d.match_id = m.id and d.resolved_at is null order by d.expires_at limit 1;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  ht := m.live_state->'halftime';
  if ht is not null then
    ht := ht || jsonb_build_object('home_coach', (select user_id from players where id = human_coach_of(m.home_club_id)),
                                   'away_coach', (select user_id from players where id = human_coach_of(m.away_club_id)));
  end if;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', ht,
                            'referee', m.referee, 'crowd', m.crowd,
                            'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)));
end $$;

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
  hrs := 0;   -- rodadas às quartas e domingos (round_day)
  kh := coalesce((w.settings->>'kickoff_hour')::int, 21);
  -- 1ª rodada: hoje no horário (ou amanhã, se já passou)
  first_kick := game_kick(next_match_day(sp_today() + 1));   -- 1ª rodada: próxima quarta ou domingo do jogo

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
          values (w.id, s.id, comp.id, r + 1, a, b, game_kick(round_day(match_day(first_kick), r)));
          insert into matches (world_id, season_id, competition_id, round, home_club_id, away_club_id, scheduled_at)
          values (w.id, s.id, comp.id, r + 1 + rounds, b, a, game_kick(round_day(match_day(first_kick), r + rounds)));
          total := total + 2;
        end if;
      end loop;
      -- rotação do método do círculo (o 1º fica fixo)
      ids := array[ids[1]] || ids[n] || ids[2:n - 1];
    end loop;
    perform rebalance_home(comp.id);
    update competitions set status = 'andamento' where id = comp.id;
  end loop;
  update seasons set status = 'andamento', starts_at = (first_kick at time zone 'America/Sao_Paulo')::date where id = s.id;
  insert into news (world_id, kind, title, body)
  values (w.id, 'noticia', 'A bola vai rolar! Temporada ' || s.year || ' começa',
          'A tabela foi sorteada: ' || total || ' jogos em 4 séries. A 1ª rodada é ' ||
          to_char(first_kick at time zone 'America/Sao_Paulo', 'DD/MM') || '.');
  perform log_history(null, null, 'temporada_inicio', 'Começou a temporada ' || s.year, jsonb_build_object('jogos', total));
  perform set_season_goals(s.id);   -- meta da diretoria para cada clube
  return jsonb_build_object('matches', total, 'first', first_kick);
end $$;

create or replace function end_season(p_season uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s seasons; w uuid; ns uuid; d record; comp competitions; champ uuid; up uuid[]; r record; victim clubs; nc uuid;
  ups int; downs int; pos int; hc uuid; met boolean;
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
    -- meta da diretoria: cumpriu ou não
    for r in select c.id, c.name, c.season_goal from clubs c where c.id = any(up) and c.kind = 'usuario' and c.season_goal is not null loop
      pos := array_position(up, r.id);
      met := pos <= (r.season_goal->>'pos')::int;
      hc := human_coach_of(r.id);
      if hc is not null then
        perform rel_add(hc, 'diretoria', case when met then 25 else -25 end,
          case when met then 'Meta cumprida: ' else 'Meta não cumprida: ' end || (r.season_goal->>'label') || ' (terminou em ' || pos || 'º)');
      end if;
      perform rel_add(p.id, 'diretoria', case when met then 5 else -5 end, case when met then 'Meta da temporada cumprida' else 'Meta da temporada não cumprida' end)
         from players p where p.club_id = r.id and p.user_id is not null and p.career = 'jogador';
      insert into locker_messages (club_id, kind, body) values (r.id, 'diretoria',
        case when met then 'Meta cumprida! A diretoria pediu "' || (r.season_goal->>'label') || '" e o time terminou em ' || pos || 'º.'
             else 'Meta não cumprida. A diretoria pediu "' || (r.season_goal->>'label') || '" e o time terminou em ' || pos || 'º.' end);
    end loop;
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

  for r in select * from clubs where world_id = w and status = 'aguardando' loop
    select * into victim from clubs where division_id = r.division_id and kind = 'real' and status = 'ativo' order by reputation asc, random() limit 1;
    if victim.id is not null then
      update clubs set status = 'fora', division_id = null where id = victim.id;
      update clubs set status = 'ativo' where id = r.id;
    end if;
  end loop;

  update seasons set status = 'encerrada', ends_at = sp_today() where id = s.id;
  insert into seasons (world_id, number, year, status) values (w, s.number + 1, s.year + 1, 'pre') returning id into ns;
  update worlds set current_season_id = ns where id = w;
  for d in select * from divisions where world_id = w loop
    insert into competitions (world_id, season_id, kind, division_id, name) values (w, ns, 'liga', d.id, d.name || ' ' || (s.year + 1)) returning id into nc;
    insert into competition_entries (competition_id, club_id) select nc, id from clubs where division_id = d.id and status = 'ativo';
  end loop;
  perform set_season_goals(ns);
  update players set condition = 100, injured_until = null where world_id = w;
  insert into news (world_id, kind, title, body) values (w, 'noticia', 'Fim da temporada ' || s.year,
    'Campeões coroados, acessos e rebaixamentos definidos. A pré-temporada ' || (s.year + 1) || ' está aberta.');
  perform log_history(null, null, 'temporada_fim', 'Terminou a temporada ' || s.year);
end $$;

create or replace function submit_training(p_kind text, p_attempts int, p_successes int, p_score int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me players; today int; lim int; xp int; res jsonb; lvl int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  if me.career = 'treinador' then raise exception 'Treinador não treina na academia: ele comanda o treino'; end if;
  if p_attempts <> 5 or p_successes not between 0 and 5 or p_score not between 0 and 500 then raise exception 'Treino inválido'; end if;
  lim := trainings_limit(me.club_id);
  lvl := facility_level(me.club_id, 'academia');
  select count(*) into today from training_sessions where player_id = me.id and day = sp_today();
  if today >= lim then raise exception 'Você já treinou % vezes hoje. Passe o dia para treinar de novo.', lim; end if;
  xp := round((10 + p_successes * 6 + p_score / 50) * (1 + (lvl - 1) * 0.1));
  insert into training_sessions (player_id, kind, attempts, successes, score, xp) values (me.id, p_kind, p_attempts, p_successes, p_score, xp);
  update players set condition = greatest(0, condition - 4) where id = me.id;
  if p_successes >= 4 then perform rel_add(me.id, 'tecnico', 1, 'Treino caprichado'); end if;
  res := grant_xp(me.id, xp, 'treino_' || p_kind);
  return res || jsonb_build_object('xp_gained', xp, 'left_today', lim - today - 1);
end $$;

create or replace function run_campaign(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; c clubs; cp jsonb; lvl int; cost bigint; gain bigint := 0; txt text; v_won int; v_played int;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['presidente','diretor']) then raise exception 'Só o presidente ou o diretor fazem campanhas'; end if;
  select * into c from clubs where id = me.club_id for update;
  select x into cp from jsonb_array_elements(campaign_catalog()) x where x->>'id' = p_kind;
  if cp is null then raise exception 'Campanha inválida'; end if;
  lvl := facility_level(c.id, 'imprensa');
  if lvl < (cp->>'level')::int then raise exception 'Precisa da sala de imprensa nível %', cp->>'level'; end if;
  if exists (select 1 from club_actions where club_id = c.id and kind = 'campanha' and day = sp_today()) then
    raise exception 'Uma campanha por dia. A próxima libera no próximo dia do jogo.';
  end if;
  cost := (cp->>'cost')::bigint;
  if c.budget < cost then raise exception 'Caixa insuficiente: custa %', brl(cost); end if;
  select coalesce(sum(e.won), 0), coalesce(sum(e.played), 0) into v_won, v_played from competition_entries e
    join competitions k on k.id = e.competition_id where e.club_id = c.id and k.season_id = (select current_season_id from worlds where id = c.world_id);
  case p_kind
    when 'socio' then update clubs set fans = round(fans * (1.06 + lvl * 0.01)) where id = c.id; txt := 'Programa de sócio-torcedor lançado: a torcida cresceu!';
    when 'ingresso' then update clubs set cheap_tickets = true, hype = least(40, hype + 12) where id = c.id; txt := 'Ingresso a preço popular: casa cheia no próximo jogo!';
    when 'redes' then update players set popularity = least(100, popularity + 3) where club_id = c.id; txt := 'Campanha nas redes no ar: o elenco está bombando!';
      perform rel_add(p.id, 'imprensa', 3, 'Campanha do clube nas redes') from players p where p.club_id = c.id and p.user_id is not null;
    when 'camisa' then gain := round((60000 + random() * 120000) * (0.6 + case when v_played > 0 then v_won::numeric / v_played else 0.4 end) * (1 + lvl * 0.15));
      txt := 'Camisa nova esgotando nas lojas: ' || brl(gain) || ' em vendas.';
    when 'festa' then update clubs set hype = least(40, hype + 25), morale = least(100, morale + 5) where id = c.id; txt := 'Festa da torcida marcada: o estádio vai pegar fogo!';
    when 'tv' then gain := round(250000 + random() * 250000); txt := 'Acordo de TV fechado: ' || brl(gain) || ' no caixa.';
  end case;
  update clubs set budget = budget - cost + gain where id = c.id;
  if cost > 0 then insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, (select current_season_id from worlds where id = c.world_id), -cost, 'campanha', cp->>'name'); end if;
  if gain > 0 then insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, (select current_season_id from worlds where id = c.world_id), gain, 'campanha', cp->>'name'); end if;
  insert into club_actions (club_id, kind, data) values (c.id, 'campanha', jsonb_build_object('id', p_kind, 'gain', gain, 'cost', cost));
  insert into locker_messages (club_id, kind, body) values (c.id, 'diretoria', txt);
  perform channel_post('ge', null, 'clube', c.name || ': ' || txt);
  return jsonb_build_object('text', txt, 'gain', gain, 'cost', cost);
end $$;

create or replace function set_sponsor(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; c clubs; o jsonb; fee bigint := 0;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['presidente','diretor']) then raise exception 'Só o presidente ou o diretor fecham patrocínio'; end if;
  select * into c from clubs where id = me.club_id for update;
  select x into o from jsonb_array_elements(sponsor_offers(c.id)) x where x->>'name' = p_name;
  if o is null then raise exception 'Proposta não disponível'; end if;
  if c.sponsor is not null then
    if exists (select 1 from club_actions where club_id = c.id and kind = 'patrocinio' and day > sp_today() - 3) then
      raise exception 'O contrato atual é novo: só dá para trocar daqui a 3 dias';
    end if;
    fee := coalesce((c.sponsor->>'per_round')::bigint, 0) * 2;   -- multa: 2 rodadas do contrato atual
  end if;
  update clubs set sponsor = o, budget = budget - fee where id = c.id;
  update club_kits set design = design || jsonb_build_object('sponsor', o->>'name') where club_id = c.id and kind <> 'goleiro';
  update club_kits set design = design || jsonb_build_object('sponsor', o->>'name') where club_id = c.id and kind = 'goleiro';
  if fee > 0 then insert into finance_ledger (club_id, amount, kind, description) values (c.id, -fee, 'patrocinio', 'Multa de rescisão'); end if;
  insert into club_actions (club_id, kind, data) values (c.id, 'patrocinio', o);
  insert into locker_messages (club_id, kind, body) values (c.id, 'diretoria', 'Novo patrocinador master: ' || (o->>'name') || ' (' || brl((o->>'per_round')::bigint) || ' por rodada).');
  perform channel_post('espn', null, 'clube', c.name || ' fecha com ' || (o->>'name') || ' como patrocinador master.');
  return o;
end $$;

create or replace function social_post(p_caption text, p_media_path text, p_media_type text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := my_player_id(); pid bigint;
begin
  if me is null then raise exception 'Crie seu personagem primeiro'; end if;
  if coalesce(trim(p_caption), '') = '' and p_media_path is null then raise exception 'Escreva algo ou envie uma foto/vídeo'; end if;
  if p_media_path is not null and split_part(p_media_path, '/', 1) <> me::text then raise exception 'Arquivo inválido'; end if;
  if (select count(*) from social_posts where player_id = me and channel is null and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'Calma! Espere um pouco antes de postar de novo';
  end if;
  insert into social_posts (world_id, player_id, caption, media_path, media_type)
  values (current_world_id(), me, nullif(trim(p_caption), ''), p_media_path, case when p_media_path is null then null else p_media_type end)
  returning id into pid;
  update players set popularity = least(100, popularity + 1)
   where id = me and (select count(*) from social_posts where player_id = me and channel is null and created_at > (now() at time zone 'America/Sao_Paulo')::date) <= 2;
  return pid;
end $$;

create or replace function casino_check(me players, p_game text, p_bet bigint) returns void
language plpgsql security definer set search_path = public as $$
declare d date := sp_today(); lim int := case p_game when 'slots' then 10 when 'poker' then 5 else 1 end;
begin
  if not exists (select 1 from life_log where player_id = me.id and day = d and slot = 'noite' and action = 'cassino') then
    raise exception 'Vá ao cassino primeiro (a noite de hoje)';
  end if;
  if (select count(*) from life_log where player_id = me.id and day = d and slot = 'cassino' and action = p_game) >= lim then
    raise exception 'Limite de hoje: % rodada(s) de %', lim, p_game;
  end if;
  if p_bet < 10 then raise exception 'Aposta mínima: R$ 10'; end if;
  if p_bet > me.money then raise exception 'Você só pode apostar o que tem (%)', brl(me.money); end if;
end $$;

-- ------------------------------------------------------------ MANDO ALTERNADO (casa / fora)
-- sequência atual de um clube antes da rodada: +k = k jogos seguidos em casa, -k = k fora
create or replace function venue_streak(p_comp uuid, p_club uuid, p_round int) returns int
language plpgsql stable set search_path = public as $$
declare v boolean; f boolean; k int := 0;
begin
  for v in select home_club_id = p_club from matches
            where competition_id = p_comp and round < p_round and p_club in (home_club_id, away_club_id) order by round desc loop
    if f is null then f := v; end if;
    exit when v <> f;
    k := k + 1;
  end loop;
  return case when f then k when f = false then -k else 0 end;
end $$;

-- reequilibra o turno (jogos ainda não disputados) e espelha no returno
create or replace function rebalance_home(p_comp uuid) returns int
language plpgsql security definer set search_path = public as $$
declare total int; half int; r int; m matches; hs int; aws int; swap boolean; n int := 0;
begin
  select max(round) into total from matches where competition_id = p_comp;
  if total is null then return 0; end if;
  half := total / 2;
  for r in 1 .. half loop
    for m in select * from matches where competition_id = p_comp and round = r and status = 'agendada' order by id loop
      hs := venue_streak(p_comp, m.home_club_id, r);
      aws := venue_streak(p_comp, m.away_club_id, r);
      -- manda quem está há mais tempo fora (ou menos tempo em casa)
      swap := aws < hs;
      if swap then
        update matches set home_club_id = m.away_club_id, away_club_id = m.home_club_id where id = m.id;
        update matches set home_club_id = m.home_club_id, away_club_id = m.away_club_id
         where competition_id = p_comp and round > half and status = 'agendada'
           and home_club_id = m.away_club_id and away_club_id = m.home_club_id;
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function rebalance_home(uuid) from anon, authenticated, public;

-- arruma a temporada atual
do $$
declare c record;
begin
  for c in select co.id from competitions co join worlds w on w.current_season_id = co.season_id where co.kind = 'liga' loop
    perform rebalance_home(c.id);
  end loop;
end $$;

-- ------------------------------------------------------------ PÔQUER TEXAS HOLD'EM (você + 3 da casa)
-- carta: 0..51 (valor = c % 13: 0=2 … 12=A; naipe = c / 13). Tudo sorteado e decidido no servidor.

-- força de 5 cartas: categoria * 15^5 + desempate
create or replace function poker_score5(p int[]) returns bigint language plpgsql immutable as $$
declare cnt int[] := array_fill(0, array[13]); x int; flush boolean; st int := -1; uniq int[]; g int[]; c1 int; c2 int; cat int; tb int[]; sc bigint; i int;
begin
  foreach x in array p loop cnt[x % 13 + 1] := cnt[x % 13 + 1] + 1; end loop;
  flush := (select count(distinct v / 13) from unnest(p) v) = 1;
  select array_agg(v order by v desc) into uniq from (select distinct v % 13 v from unnest(p) v) z;
  if array_length(uniq, 1) = 5 then
    if uniq[1] - uniq[5] = 4 then st := uniq[1];
    elsif uniq = array[12, 3, 2, 1, 0] then st := 3; end if;
  end if;
  select array_agg(rk order by c desc, rk desc) into g from (select gi - 1 rk, cnt[gi] c from generate_series(1, 13) gi where cnt[gi] > 0) z;
  c1 := cnt[g[1] + 1]; c2 := case when array_length(g, 1) > 1 then cnt[g[2] + 1] else 0 end;
  if st >= 0 and flush then cat := 8; tb := array[st];
  elsif c1 = 4 then cat := 7; tb := g;
  elsif c1 = 3 and c2 = 2 then cat := 6; tb := g;
  elsif flush then cat := 5; tb := uniq;
  elsif st >= 0 then cat := 4; tb := array[st];
  elsif c1 = 3 then cat := 3; tb := g;
  elsif c1 = 2 and c2 = 2 then cat := 2; tb := g;
  elsif c1 = 2 then cat := 1; tb := g;
  else cat := 0; tb := uniq; end if;
  sc := cat::bigint * 759375;   -- 15^5
  for i in 1 .. least(5, array_length(tb, 1)) loop sc := sc + (tb[i] + 1)::bigint * (15 ^ (5 - i))::bigint; end loop;
  return sc;
end $$;

-- melhor mão de 5 a 7 cartas
create or replace function poker_best(p int[]) returns bigint language plpgsql immutable as $$
declare n int := coalesce(array_length(p, 1), 0); a int; b int; best bigint := -1; s bigint; rest int[]; i int;
begin
  if n < 5 then return -1; end if;
  if n = 5 then return poker_score5(p); end if;
  if n = 6 then
    for a in 1 .. 6 loop
      rest := '{}'; for i in 1 .. 6 loop if i <> a then rest := rest || p[i]; end if; end loop;
      s := poker_score5(rest); if s > best then best := s; end if;
    end loop;
    return best;
  end if;
  for a in 1 .. n - 1 loop
    for b in a + 1 .. n loop
      rest := '{}'; for i in 1 .. n loop if i <> a and i <> b then rest := rest || p[i]; end if; end loop;
      s := poker_score5(rest); if s > best then best := s; end if;
    end loop;
  end loop;
  return best;
end $$;

create or replace function poker_name(p_score bigint) returns text language sql immutable as $$
  select case (p_score / 759375)::int when 8 then case when p_score % 759375 / 50625 = 13 then 'Royal flush' else 'Straight flush' end
    when 7 then 'Quadra' when 6 then 'Full house' when 5 then 'Flush' when 4 then 'Sequência' when 3 then 'Trinca'
    when 2 then 'Dois pares' when 1 then 'Um par' else 'Carta alta' end
$$;

-- nome da mão com o que está na mesa (pré-flop: par ou carta alta)
create or replace function holdem_hint(p_hole int[], p_board int[]) returns text language plpgsql immutable as $$
declare r text[] := array['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
begin
  if coalesce(array_length(p_board, 1), 0) < 3 then
    if p_hole[1] % 13 = p_hole[2] % 13 then return 'Par de ' || r[p_hole[1] % 13 + 1]; end if;
    return 'Carta alta ' || r[greatest(p_hole[1] % 13, p_hole[2] % 13) + 1];
  end if;
  return poker_name(poker_best(p_hole || p_board));
end $$;

-- força estimada (0..1) para a casa decidir
create or replace function holdem_strength(p_hole int[], p_board int[]) returns numeric language plpgsql immutable as $$
declare a int := p_hole[1] % 13; b int := p_hole[2] % 13; s numeric; sc bigint; cat int; suits int;
begin
  if coalesce(array_length(p_board, 1), 0) = 0 then
    if a = b then return 0.5 + a / 26.0; end if;
    s := (greatest(a, b) * 1.4 + least(a, b)) / 40.0;
    if p_hole[1] / 13 = p_hole[2] / 13 then s := s + 0.06; end if;
    if abs(a - b) = 1 then s := s + 0.04; end if;
    return least(0.95, s);
  end if;
  sc := poker_best(p_hole || p_board); cat := (sc / 759375)::int;
  s := case cat when 0 then 0.12 + greatest(a, b) / 60.0 when 1 then 0.38 + ((sc % 759375) / 50625) / 40.0 when 2 then 0.64
               when 3 then 0.76 else 0.86 + cat / 100.0 end;
  -- projeto de flush
  if cat < 5 and array_length(p_board, 1) < 5 then
    select max(n) into suits from (select count(*) n from unnest(p_hole || p_board) v group by v / 13) z;
    if suits = 4 then s := s + 0.12; end if;
  end if;
  return least(0.99, s);
end $$;

create or replace function holdem_npc(p_hole int[], p_board int[], p_to_call bigint, p_raises int, p_style int) returns text
language plpgsql volatile as $$
declare s numeric;
begin
  s := holdem_strength(p_hole, p_board) + (random() * 0.22 - 0.11);
  if p_style = 0 then s := s - 0.04; elsif p_style = 2 then s := s + 0.06; end if;
  if p_to_call = 0 then
    if p_raises < 2 and (s > 0.62 and random() < 0.7 or p_style = 2 and random() < 0.12) then return 'raise'; end if;
    return 'check';
  end if;
  if p_style = 2 then s := s + 0.08; end if;   -- o blefador corre menos
  if s < 0.27 then return 'fold'; end if;
  if p_raises < 2 and s > 0.72 and random() < 0.55 then return 'raise'; end if;
  return 'call';
end $$;

-- p_action: deal (p_bet = valor da aposta), fold, check, call, raise
create or replace function casino_holdem(p_action text, p_bet bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me players; h casino_hands; st jsonb; cards int[]; hole int[]; opp int[]; board int[]; shown int; street int; pot bigint; u bigint;
  lvl bigint; raises int; put bigint[]; tot bigint[]; folded boolean[]; acted boolean[]; last text[]; seat int; inc bigint; amt bigint;
  act text; alive int; i int; guard int := 0; done boolean := false; res text; pay bigint := 0; best bigint; sc bigint[]; winners int;
  names text[] := array['Você', 'Tio Bigode', 'Gringo', 'Dona Cida']; styles int[] := array[1, 0, 2, 1];
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;

  if p_action = 'deal' then
    if coalesce(p_bet, 0) < 10 then raise exception 'Aposta mínima: R$ 10'; end if;
    perform casino_check(me, 'poker', p_bet * 13);
    if exists (select 1 from casino_hands where player_id = me.id and status = 'aberta') then raise exception 'Termine a mão aberta primeiro'; end if;
    cards := deck_draw('{}', 13);
    hole := cards[1:2]; opp := cards[3:8]; board := cards[9:13];
    u := p_bet; pot := u * 4; shown := 0; street := 0; lvl := 0; raises := 0;
    put := array[0, 0, 0, 0]::bigint[]; tot := array[u, u, u, u]::bigint[];
    folded := array[false, false, false, false]; acted := array[false, false, false, false]; last := array['', '', '', ''];
    update players set money = money - u where id = me.id;
    insert into casino_hands (player_id, game, bet, state) values (me.id, 'poker', u, '{}'::jsonb) returning * into h;
    insert into life_log (player_id, slot, action, data) values (me.id, 'cassino', 'poker', jsonb_build_object('bet', u, 'hand', h.id, 'holdem', true));
    seat := 1;   -- você fala primeiro em toda rua
  else
    select * into h from casino_hands where player_id = me.id and status = 'aberta' and game = 'poker' order by created_at desc limit 1 for update;
    if h.id is null or h.state->>'kind' is distinct from 'holdem' then raise exception 'Nenhuma mão aberta'; end if;
    st := h.state;
    select array_agg(x::int) into hole from jsonb_array_elements_text(st->'hole') x;
    select array_agg(x::int) into opp from jsonb_array_elements_text(st->'opp') x;
    select array_agg(x::int) into board from jsonb_array_elements_text(st->'board') x;
    select array_agg(x::bigint) into put from jsonb_array_elements_text(st->'put') x;
    select array_agg(x::bigint) into tot from jsonb_array_elements_text(st->'tot') x;
    select array_agg(x::boolean) into folded from jsonb_array_elements_text(st->'folded') x;
    select array_agg(x::boolean) into acted from jsonb_array_elements_text(st->'acted') x;
    select array_agg(x) into last from jsonb_array_elements_text(st->'last') x;
    shown := (st->>'shown')::int; street := (st->>'street')::int; pot := (st->>'pot')::bigint; u := h.bet;
    lvl := (st->>'lvl')::bigint; raises := (st->>'raises')::int;
    -- sua jogada
    inc := case when street >= 2 then u * 2 else u end;
    if p_action = 'fold' then
      folded[1] := true; last[1] := 'Desistiu'; done := true; res := 'desistiu';
    elsif p_action = 'check' then
      if put[1] < lvl then raise exception 'Tem aposta para pagar'; end if;
      acted[1] := true; last[1] := 'Mesa';
    elsif p_action = 'call' then
      amt := lvl - put[1];
      if amt <= 0 then raise exception 'Nada para pagar'; end if;
      if me.money < amt then raise exception 'Dinheiro insuficiente'; end if;
      update players set money = money - amt where id = me.id;
      put[1] := lvl; tot[1] := tot[1] + amt; pot := pot + amt; acted[1] := true; last[1] := 'Pagou';
    elsif p_action = 'raise' then
      if raises >= 2 then raise exception 'Limite de aumentos nesta rodada'; end if;
      lvl := lvl + inc; amt := lvl - put[1];
      if me.money < amt then raise exception 'Dinheiro insuficiente'; end if;
      update players set money = money - amt where id = me.id;
      put[1] := lvl; tot[1] := tot[1] + amt; pot := pot + amt; raises := raises + 1;
      acted := array[true, false, false, false]; last[1] := case when raises = 1 then 'Apostou' else 'Aumentou' end;
    elsif p_action = 'state' then null;   -- só reabrir a mão na tela
    else raise exception 'Jogada inválida'; end if;
    seat := case when p_action = 'state' then 1 else 2 end;
  end if;

  -- a casa joga até ser a sua vez de novo ou a mão acabar
  while not done loop
    guard := guard + 1; if guard > 60 then exit; end if;
    alive := (select count(*) from unnest(folded) f where not f);
    if alive = 1 then done := true; res := case when folded[1] then 'desistiu' else 'todos_correram' end; exit; end if;
    -- rua fechada?
    if (select bool_and(folded[k] or (acted[k] and put[k] = lvl)) from generate_series(1, 4) k) then
      if street = 3 then done := true; res := 'showdown'; exit; end if;
      street := street + 1; shown := case street when 1 then 3 when 2 then 4 else 5 end;
      put := array[0, 0, 0, 0]::bigint[]; lvl := 0; raises := 0;
      for i in 1 .. 4 loop acted[i] := false; if not folded[i] then last[i] := ''; end if; end loop;
      seat := 1;
      continue;
    end if;
    if folded[seat] or (acted[seat] and put[seat] = lvl) then seat := seat % 4 + 1; continue; end if;
    if seat = 1 then exit; end if;   -- sua vez
    inc := case when street >= 2 then u * 2 else u end;
    act := holdem_npc(array[opp[seat * 2 - 3], opp[seat * 2 - 2]], board[1:shown], lvl - put[seat], raises, styles[seat]);
    if act = 'fold' then folded[seat] := true; last[seat] := 'Desistiu';
    elsif act = 'check' then acted[seat] := true; last[seat] := 'Mesa';
    elsif act = 'call' then amt := lvl - put[seat]; put[seat] := lvl; tot[seat] := tot[seat] + amt; pot := pot + amt; acted[seat] := true; last[seat] := 'Pagou';
    else
      lvl := lvl + inc; amt := lvl - put[seat]; put[seat] := lvl; tot[seat] := tot[seat] + amt; pot := pot + amt; raises := raises + 1;
      for i in 1 .. 4 loop acted[i] := (i = seat); end loop;
      last[seat] := case when raises = 1 then 'Apostou' else 'Aumentou' end;
    end if;
    seat := seat % 4 + 1;
  end loop;

  st := jsonb_build_object('kind', 'holdem', 'hole', to_jsonb(hole), 'opp', to_jsonb(opp), 'board', to_jsonb(board), 'shown', shown,
        'street', street, 'pot', pot, 'lvl', lvl, 'raises', raises, 'put', to_jsonb(put), 'tot', to_jsonb(tot),
        'folded', to_jsonb(folded), 'acted', to_jsonb(acted), 'last', to_jsonb(last));

  if done then
    if res = 'showdown' then
      shown := 5;
      sc := array[-1, -1, -1, -1]::bigint[];
      sc[1] := case when folded[1] then -1 else poker_best(hole || board) end;
      for i in 2 .. 4 loop if not folded[i] then sc[i] := poker_best(array[opp[i * 2 - 3], opp[i * 2 - 2]] || board); end if; end loop;
      best := (select max(x) from unnest(sc) x);
      winners := (select count(*) from unnest(sc) x where x = best);
      if sc[1] = best then pay := pot / winners; res := case when winners > 1 then 'dividiu' else 'ganhou' end; else res := 'perdeu'; end if;
      st := st || jsonb_build_object('shown', 5, 'scores', to_jsonb(sc));
    elsif res = 'todos_correram' then pay := pot;
    end if;
    if pay > 0 then update players set money = money + pay where id = me.id; end if;
    st := st || jsonb_build_object('result', res, 'payout', pay);
    update casino_hands set state = st, status = 'fechada', payout = pay where id = h.id;
  else
    update casino_hands set state = st where id = h.id;
  end if;

  return jsonb_build_object(
    'done', done, 'result', res, 'payout', pay, 'bet', u, 'pot', pot,
    'hole', to_jsonb(hole), 'board', to_jsonb(board[1:shown]), 'street', street,
    'to_call', greatest(0, lvl - put[1]), 'can_raise', raises < 2, 'raise_by', case when street >= 2 then u * 2 else u end + greatest(0, lvl - put[1]),
    'hint', holdem_hint(hole, board[1:shown]),
    'money', (select money from players where id = me.id),
    'seats', (select jsonb_agg(jsonb_build_object('name', names[k], 'folded', folded[k], 'last', last[k], 'in', tot[k],
                 'cards', case when k > 1 and done and res in ('ganhou','perdeu','dividiu') and not folded[k] then to_jsonb(array[opp[k * 2 - 3], opp[k * 2 - 2]]) else null end,
                 'hand', case when k > 1 and done and res in ('ganhou','perdeu','dividiu') and not folded[k] then poker_name(poker_best(array[opp[k * 2 - 3], opp[k * 2 - 2]] || board)) else null end)
               order by k) from generate_series(1, 4) k)
  );
end $$;

-- mãos antigas do pôquer de 5 cartas que ficaram abertas: devolve a aposta
update players p set money = money + h.bet from casino_hands h where h.player_id = p.id and h.status = 'aberta' and h.game = 'poker';
update casino_hands set status = 'fechada', payout = bet where status = 'aberta' and game = 'poker';


grant execute on function game_calendar() to authenticated;
grant execute on function advance_days(int) to authenticated;
grant execute on function start_round() to authenticated;
grant execute on function casino_holdem(text, bigint) to authenticated;
revoke execute on function daily_tick(uuid) from anon, authenticated, public;
