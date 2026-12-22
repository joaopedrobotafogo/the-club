-- Alívio do banco, parte 2 (22/12). Medido no pg_stat_statements de 11 a 22/12:
--   avisos ao vivo por postgres_changes 3.032 s | dia_votacao 2.509 s | game_calendar 1.532 s
-- Aplicar ANTES de publicar o site novo. O site antigo continua funcionando (live_pulse segue na publicação).
begin;
set local lock_timeout = '5s';

-- 1) Partidas: quase toda tela filtra por temporada ou "ao vivo neste save" e lia a tabela inteira
create index if not exists matches_season_status on matches (season_id, status, scheduled_at);
create index if not exists matches_ao_vivo on matches (world_id) where status = 'ao_vivo';
drop index if exists matches_comp_round;   -- repetido: igual a matches_competition_id_round_idx
create index if not exists club_roles_player on club_roles (player_id) where ended_at is null;
create index if not exists coaches_player on coaches (player_id);
create index if not exists training_sessions_player_day on training_sessions (player_id, day);

-- 2) Presença/voto: gravada a cada poucos segundos e descartável. Sem diário de gravação (se o banco cair, ela só recomeça vazia)
alter table cidade_presenca set unlogged;

-- 3) Avisos ao vivo por Broadcast: o servidor de tempo real para de consultar o banco sem parar.
--    Vai só o assunto (e o clube), nunca o conteúdo.
create or replace function live_emit(p_world uuid, p_topic text, p_club uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_world is null or not exists (select 1 from worlds where id = p_world) then return; end if;
  if exists (select 1 from live_pulse where world_id = p_world and topic = p_topic
              and coalesce(club_id, '00000000-0000-0000-0000-000000000000') = coalesce(p_club, '00000000-0000-0000-0000-000000000000')
              and created_at > clock_timestamp() - interval '1 second') then
    return;
  end if;
  insert into live_pulse (world_id, topic, club_id) values (p_world, p_topic, p_club);
  perform realtime.send(jsonb_build_object('topic', p_topic, 'club_id', p_club), 'pulso', 'save-' || p_world, false);
  if random() < 0.03 then delete from live_pulse where created_at < clock_timestamp() - interval '10 minutes'; end if;
end $$;
revoke execute on function live_emit(uuid, text, uuid) from public, anon, authenticated;

-- Clubgram e conversa do vestiário: avisam sem a trava de 1 por segundo, pra nenhuma mensagem ficar pra trás
create or replace function live_msg_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare w uuid; c uuid;
begin
  if current_setting('theclub.sem_live', true) = '1' then return null; end if;
  if tg_table_name = 'social_posts' then w := new.world_id;
  else c := new.club_id; select world_id into w from clubs where id = c;
  end if;
  if w is not null then
    perform realtime.send(jsonb_build_object('topic', tg_argv[0], 'club_id', c), 'pulso', 'save-' || w, false);
  end if;
  return null;
end $$;
revoke execute on function live_msg_trg() from public, anon, authenticated;
drop trigger if exists live_msg on social_posts;
create trigger live_msg after insert on social_posts for each row execute function live_msg_trg('social');
drop trigger if exists live_msg on locker_messages;
create trigger live_msg after insert on locker_messages for each row execute function live_msg_trg('chat');

-- 4) Calendário: mesma resposta, sem converter a data de cada partida e com os técnicos calculados uma vez só
create or replace function game_calendar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w worlds; me players; nx matches; today int; live int; s seasons; co jsonb; cp competitions; amanha timestamptz; pode boolean;
begin
  select * into w from worlds where id = current_world_id();
  select * into s from seasons where id = w.current_season_id;
  select * into me from players where id = my_player_id();
  amanha := (w.game_date + 1)::timestamp at time zone 'America/Sao_Paulo';
  select count(*) into today from matches where season_id = w.current_season_id and status = 'agendada' and scheduled_at < amanha;
  select count(*) into live from matches where world_id = w.id and status = 'ao_vivo';
  if me.club_id is not null then
    select * into nx from matches where season_id = w.current_season_id and status in ('agendada','ao_vivo')
       and (home_club_id = me.club_id or away_club_id = me.club_id) order by scheduled_at limit 1;
    select * into cp from competitions where id = nx.competition_id;
  end if;
  co := world_coaches(w.id);
  -- mesma regra de can_run_calendar()
  pode := exists (select 1 from profiles where id = auth.uid() and is_admin)
       or jsonb_array_length(co) = 0
       or exists (select 1 from jsonb_array_elements(co) x where (x->>'player')::uuid = me.id);
  return jsonb_build_object(
    'date', w.game_date, 'dow', extract(dow from w.game_date)::int,
    'season_status', s.status, 'season_year', s.year,
    'round_today', today, 'live', live,
    'my_live', (select id from matches where world_id = w.id and status = 'ao_vivo' and me.club_id in (home_club_id, away_club_id) limit 1),
    'my_lobby', exists (select 1 from matches where world_id = w.id and status = 'ao_vivo' and lobby_at is not null and me.club_id in (home_club_id, away_club_id)),
    'can_run', pode,
    'coaches', (select coalesce(jsonb_agg(x->>'name'), '[]') from jsonb_array_elements(co) x),
    'next', case when nx.id is null then null else jsonb_build_object('id', nx.id, 'round', nx.round, 'date', match_day(nx.scheduled_at),
             'days', match_day(nx.scheduled_at) - w.game_date, 'home', nx.home_club_id, 'away', nx.away_club_id, 'status', nx.status,
             'at', nx.scheduled_at, 'stage', nx.stage, 'leg', nx.leg, 'comp', coalesce(cp.short, cp.name), 'kind', cp.kind,
             'opp', case when nx.home_club_id = me.club_id then nx.away_club_id else nx.home_club_id end,
             'is_home', nx.home_club_id = me.club_id) end,
    'next_round_date', (select match_day(min(scheduled_at)) from matches where season_id = w.current_season_id and status = 'agendada')
  );
end $$;

commit;
