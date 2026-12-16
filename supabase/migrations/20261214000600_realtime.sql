-- ============================================================
-- THE CLUB — TEMPO REAL (14/12)
-- Em vez de mandar cada linha alterada (a rodada mexe em milhares por segundo),
-- cada comando que muda algo num save solta um "pulso" curto: save + assunto.
-- No máximo 1 pulso por assunto por segundo em cada save. As telas de quem está
-- naquele save escutam os pulsos e recarregam só o que mudou.
-- ============================================================
begin;

create table if not exists live_pulse (
  id bigserial primary key,
  world_id uuid not null references worlds(id) on delete cascade,
  topic text not null,
  club_id uuid,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists live_pulse_recent on live_pulse (world_id, topic, created_at desc);
alter table live_pulse enable row level security;
drop policy if exists live_pulse_read on live_pulse;
create policy live_pulse_read on live_pulse for select to authenticated using (true);
alter table live_pulse replica identity default;

-- solta o pulso (com trava de 1 por segundo por assunto/save)
create or replace function live_emit(p_world uuid, p_topic text, p_club uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_world is null then return; end if;
  if exists (select 1 from live_pulse where world_id = p_world and topic = p_topic
              and coalesce(club_id, '00000000-0000-0000-0000-000000000000') = coalesce(p_club, '00000000-0000-0000-0000-000000000000')
              and created_at > clock_timestamp() - interval '1 second') then
    return;
  end if;
  insert into live_pulse (world_id, topic, club_id) values (p_world, p_topic, p_club);
  if random() < 0.03 then delete from live_pulse where created_at < clock_timestamp() - interval '10 minutes'; end if;
end $$;

-- gatilho por comando: tg_argv[0] = assunto, tg_argv[1] = como achar o save (world, self, club [com o clube], clubw [só o save], player, match)
create or replace function live_pulse_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text := tg_argv[0]; how text := tg_argv[1]; r record; expr text; cexpr text := 'null::uuid';
begin
  expr := case how
    when 'world'  then 'x.world_id'
    when 'self'   then 'x.id'
    when 'club'   then '(select c.world_id from clubs c where c.id = x.club_id)'
    when 'clubw'  then '(select c.world_id from clubs c where c.id = x.club_id)'
    when 'player' then '(select p.world_id from players p where p.id = x.player_id)'
    when 'match'  then '(select m.world_id from matches m where m.id = x.match_id)'
  end;
  if how in ('club') then cexpr := 'x.club_id'; end if;
  for r in execute format('select distinct %s as w, %s as c from nt x limit 50', expr, cexpr) loop
    perform live_emit(r.w, t, r.c);
  end loop;
  return null;
end $$;

-- cria os 3 gatilhos (inserir, mudar, apagar) de uma tabela
create or replace function live_attach(p_table text, p_topic text, p_how text) returns void
language plpgsql security definer set search_path = public as $$
begin
  execute format('drop trigger if exists live_ins on %I', p_table);
  execute format('drop trigger if exists live_upd on %I', p_table);
  execute format('drop trigger if exists live_del on %I', p_table);
  execute format('create trigger live_ins after insert on %I referencing new table as nt for each statement execute function live_pulse_trg(%L, %L)', p_table, p_topic, p_how);
  execute format('create trigger live_upd after update on %I referencing new table as nt for each statement execute function live_pulse_trg(%L, %L)', p_table, p_topic, p_how);
  execute format('create trigger live_del after delete on %I referencing old table as nt for each statement execute function live_pulse_trg(%L, %L)', p_table, p_topic, p_how);
end $$;

select live_attach('worlds', 'mundo', 'self');
select live_attach('seasons', 'mundo', 'world');
select live_attach('players', 'jogadores', 'world');
select live_attach('clubs', 'clubes', 'world');
select live_attach('club_roles', 'clube', 'club');
select live_attach('coaches', 'clube', 'world');
select live_attach('club_join_requests', 'clube', 'club');
select live_attach('club_facilities', 'clube', 'club');
select live_attach('club_kits', 'clube', 'club');
select live_attach('club_lineups', 'escalacao', 'club');
select live_attach('lineups', 'escalacao', 'club');
select live_attach('contracts', 'jogadores', 'player');
select live_attach('matches', 'jogos', 'world');
select live_attach('competition_entries', 'tabela', 'clubw');
select live_attach('news', 'noticias', 'world');
select live_attach('history_log', 'noticias', 'world');
select live_attach('transfer_offers', 'mercado', 'world');
select live_attach('training_sessions', 'treino', 'player');
select live_attach('day_news', 'dia', 'player');
select live_attach('locker_events', 'clube', 'club');
select live_attach('votes', 'clube', 'club');

do $$ begin
  begin alter publication supabase_realtime add table live_pulse; exception when duplicate_object then null; end;
end $$;

revoke execute on function live_emit(uuid, text, uuid) from public, anon, authenticated;
revoke execute on function live_pulse_trg() from public, anon, authenticated;
revoke execute on function live_attach(text, text, text) from public, anon, authenticated;

commit;
