begin;
-- Sala do jogo: com 2 ou mais prontos, a partida começa sozinha em 15 segundos.
alter table matches add column if not exists countdown_at timestamptz;

create or replace function acao_kickoff(p_match uuid, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update matches set lobby_at = null, countdown_at = null, started_at = now(), last_tick = now(), minute = 0,
         host_user = null, host_sid = null, host_seen = null
   where id = p_match and status = 'ao_vivo' and lobby_at is not null;
  if found then perform lance_event(p_match, 0, 'apito', null, null, null, p_text); end if;
end $$;

create or replace function acao_pronto(p_match uuid, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; hs jsonb; need uuid[]; n int; me uuid := auth.uid();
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
  -- 2 ou mais prontos: relógio de 15 s; se alguém desfizer e sobrar menos de 2, o relógio para
  select count(*) into n from unnest(need) u where u = any(m.ready_users);
  update matches set countdown_at = case when n >= 2 then coalesce(countdown_at, now() + interval '15 seconds') end where id = m.id;
  return jsonb_build_object('started', false, 'ready', m.ready_users);
end $$;

create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb; ck text; cn text; lob jsonb;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  -- (a partida só começa pelo "Começar rodada" do técnico; abrir a página não dá mais o apito)
  -- sala: acabou o relógio de 15 s → começa; quem não está online joga com a IA até entrar
  if locked and m.status = 'ao_vivo' and m.lobby_at is not null and m.countdown_at <= now() then
    perform acao_kickoff(m.id, 'Acabou o tempo de espera. Rola a bola! Quem não está online joga com a IA até entrar.');
    select * into m from matches where id = p_match;
  end if;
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
    lob := jsonb_build_object('since', m.lobby_at, 'wait', 90, 'starts_at', m.countdown_at, 'ready', to_jsonb(m.ready_users), 'humans', match_humans(m.id));
  end if;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', ht,
                            'referee', m.referee, 'crowd', m.crowd, 'competition', jsonb_build_object('kind', ck, 'name', cn),
                            'speed', coalesce(m.speed, 1), 'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)),
                            'mode', m.mode, 'host_sid', m.host_sid, 'fut', case when m.mode = 'acao' then match_fut(m) end, 'lobby', lob,
                            'host_alive', m.host_seen is not null and m.host_seen > now() - interval '15 seconds');
end $$;

-- salas abertas agora começam sem relógio; confere se as funções novas entraram
do $$ begin
  if position('countdown_at' in pg_get_functiondef('match_tick(uuid)'::regprocedure)) = 0 then raise exception 'match_tick não mudou'; end if;
end $$;
commit;
