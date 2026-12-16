-- "treinou Nx" dos colegas na academia: conta pelo dia do JOGO (worlds.game_date), não pelo relógio
begin;
create or replace function trained_today(p_club uuid) returns table (player_id uuid, vezes int)
language sql stable security definer set search_path = public as $$
  select t.player_id, count(*)::int from training_sessions t join players p on p.id = t.player_id
   where p.club_id = p_club and t.day = sp_today()
   group by t.player_id
$$;
grant execute on function trained_today(uuid) to authenticated;
commit;
