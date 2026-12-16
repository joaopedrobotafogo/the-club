-- O dia começa às 08h: a manhã vale até as 18h (10 h depois de passar o dia).
create or replace function life_log_hora() returns trigger language plpgsql security definer set search_path = public as $$
declare me players; w worlds; seg numeric; lim int; fez boolean;
begin
  select * into me from players where id = new.player_id;
  select * into w from worlds where id = me.world_id;
  seg := extract(epoch from clock_timestamp() - w.dia_inicio);
  if new.slot = 'manha' and seg >= 36060 then raise exception 'Já anoiteceu: a manhã de hoje passou'; end if;
  if new.slot = 'noite' and new.action <> 'nada' and seg < 36000 then
    lim := case when me.club_id is null then 2 else trainings_limit(me.club_id) end;
    fez := exists (select 1 from life_log where player_id = me.id and day = w.game_date and slot = 'manha')
        or (select count(*) from training_sessions where player_id = me.id and day = w.game_date) >= lim;
    if not fez then raise exception 'Ainda é dia pra você: faça a sua manhã primeiro'; end if;
  end if;
  return new;
end $$;
