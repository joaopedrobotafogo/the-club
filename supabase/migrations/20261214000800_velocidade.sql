-- ============================================================
-- THE CLUB — VELOCIDADE DA PARTIDA (14/12)
-- O treinador (humano) de um dos times escolhe 1x, 1,5x ou 2x. O relógio do jogo
-- anda mais rápido para todo mundo que está assistindo (o servidor manda no ritmo).
-- ============================================================
begin;

alter table matches add column if not exists speed numeric not null default 1;
alter table matches drop constraint if exists matches_speed_check;
alter table matches add constraint matches_speed_check check (speed in (1, 1.5, 2));

create or replace function set_match_speed(p_match uuid, p_speed numeric) returns numeric
language plpgsql security definer set search_path = public as $$
declare m matches; me players; club uuid;
begin
  if p_speed not in (1, 1.5, 2) then raise exception 'Velocidade: 1x, 1,5x ou 2x'; end if;
  select * into m from matches where id = p_match;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if m.status = 'encerrada' then raise exception 'A partida já acabou'; end if;
  select * into me from players where id = my_player_id();
  club := case when me.club_id in (m.home_club_id, m.away_club_id) then me.club_id end;
  if club is null or not (human_coach_of(club) = me.id or has_club_role(club, array['treinador'])) then
    raise exception 'Só o treinador de um dos times muda a velocidade';
  end if;
  update matches set speed = p_speed where id = m.id;
  if m.status = 'ao_vivo' and coalesce(m.speed, 1) <> p_speed then
    perform lance_event(m.id, m.minute, 'apito', club, me.id, null,
      'O treinador ' || me.nickname || ' mudou a velocidade do jogo para ' || replace(p_speed::text, '.', ',') || 'x.');
  end if;
  return p_speed;
end $$;

create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb; ck text; cn text;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if not locked then null;
  elsif m.status = 'agendada' and m.scheduled_at <= now() then perform start_match(m.id); select * into m from matches where id = p_match; end if;
  if locked and m.status = 'ao_vivo' then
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
   where d.match_id = m.id and d.resolved_at is null order by d.expires_at limit 1;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  select kind, name into ck, cn from competitions where id = m.competition_id;
  ht := m.live_state->'halftime';
  if ht is not null then
    ht := ht || jsonb_build_object('home_coach', (select user_id from players where id = human_coach_of(m.home_club_id)),
                                   'away_coach', (select user_id from players where id = human_coach_of(m.away_club_id)));
  end if;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', ht,
                            'referee', m.referee, 'crowd', m.crowd, 'competition', jsonb_build_object('kind', ck, 'name', cn),
                            'speed', coalesce(m.speed, 1), 'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)));
end $$;

grant execute on function set_match_speed(uuid, numeric) to authenticated;
grant execute on function match_tick(uuid) to authenticated;

commit;
