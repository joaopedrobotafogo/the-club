-- Lesões e condição física.
-- 1) Lesão pode sair em qualquer partida (FUT7 ou simulada), não só em falta do lance a lance.
--    Chance pequena por jogador e maior para quem entra cansado; ala médica melhor encurta.
-- 2) Recuperar condição: quem é jogador de verdade recupera pouco parado (+3 por dia, +2 com casa boa);
--    o grosso vem da ala médica do CT. Os jogadores da IA continuam como antes.

create or replace function injuries_after_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; days int; gd date; chance numeric;
begin
  if new.status <> 'encerrada' or old.status = 'encerrada' then return new; end if;
  select game_date into gd from worlds where id = new.world_id;
  for r in
    select s.player_id, s.club_id, p.nickname, p.user_id, p.world_id, greatest(0, p.condition - coalesce(s.fatigue, 12)) cond
      from match_player_stats s join players p on p.id = s.player_id
     where s.match_id = new.id and (p.injured_until is null or p.injured_until <= current_date)
  loop
    -- ~1,2% inteiro; cansado sobe bem (abaixo de 50% de condição ~4%, abaixo de 30% ~7%)
    chance := 0.012 + case when r.cond < 30 then 0.055 when r.cond < 50 then 0.028 when r.cond < 65 then 0.01 else 0 end;
    if random() >= chance then continue; end if;
    days := greatest(2, rnd(3, 12) - (facility_level(r.club_id, 'ala_medica') - 1));
    update players set injured_until = current_date + days where id = r.player_id;
    insert into news (world_id, club_id, player_id, kind, title, body)
    values (r.world_id, r.club_id, r.player_id, 'noticia', r.nickname || ' se machuca',
            r.nickname || ' sentiu uma lesão e desfalca o time por ' || days || ' dia(s).');
    if r.user_id is not null then
      insert into day_news (player_id, day, kind, title, body)
      values (r.player_id, coalesce(gd, current_date), 'lesao', 'Você se machucou',
              'Ficou ' || days || ' dia(s) fora. Faça tratamento na ala médica do CT para voltar antes.');
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists injuries_after_match on matches;
create trigger injuries_after_match after update of status on matches
  for each row execute function injuries_after_match();

CREATE OR REPLACE FUNCTION public.daily_tick(p_world uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- IA: recupera como sempre recuperou
  update players p set condition = least(100, condition + 10 + 4 * facility_level(p.club_id, 'ala_medica'))
   where world_id = p_world and condition < 100 and user_id is null;
  -- gente de verdade: parado recupera pouco; o resto é na ala médica
  update players p set condition = least(100, condition + 3 + case when house_tier(p.id) >= 2 then 2 else 0 end)
   where world_id = p_world and condition < 100 and user_id is not null;
  update players set injured_until = case when injured_until - 1 <= current_date then null else injured_until - 1 end
   where world_id = p_world and injured_until is not null;
  perform market_tick(p_world);
end $function$;

CREATE OR REPLACE FUNCTION public.medical_treatment()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me players; lvl int; gain int; d date := sp_today();
begin
  select * into me from players where id = my_player_id() for update;
  if me.club_id is null then raise exception 'Só no CT do seu clube'; end if;
  if exists (select 1 from life_log where player_id = me.id and day = d and slot = 'medico') then raise exception 'Você já fez tratamento hoje'; end if;
  lvl := facility_level(me.club_id, 'ala_medica');
  gain := 14 + lvl * 6;
  update players set condition = least(100, condition + gain),
         injured_until = case when injured_until is not null and injured_until > current_date then injured_until - (lvl / 2 + 1) else injured_until end
   where id = me.id;
  insert into life_log (player_id, day, slot, action, data) values (me.id, d, 'medico', 'tratamento', jsonb_build_object('gain', gain));
  return jsonb_build_object('gain', gain, 'condition', least(100, me.condition + gain));
end $function$;
