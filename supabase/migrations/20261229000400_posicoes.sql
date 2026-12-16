-- Posições: jogador escalado fora da posição perde overall, e dá pra treinar para aprender outra posição.
-- Perda (simétrica): ATA → MEI -10, → LAT (ala) -15, → ZAG -25, e assim por diante. Goleiro na linha (ou o contrário) -40.
-- Aprender uma posição leva no mínimo 45 dias do jogo (1 mês e meio); quanto mais diferente, mais tempo (45 + 3 por ponto de perda).
-- A prancheta do técnico guarda a posição exata de cada titular (slots) e onde ele foi colocado no campo (spots).

alter table players add column if not exists learned_positions text[] not null default '{}';
alter table club_lineups add column if not exists slots text[];
alter table club_lineups add column if not exists spots jsonb;
alter table lineups add column if not exists slots text[];

create table if not exists position_training (
  player_id uuid primary key references players(id) on delete cascade,
  position text not null,
  started_on date not null,
  ready_on date not null,
  created_at timestamptz not null default now()
);
alter table position_training enable row level security;   -- só pelas funções abaixo

create or replace function pos_penalty(a text, b text) returns int
language sql immutable as $$
  select case when a is null or b is null or a = b then 0
    when a = 'GOL' or b = 'GOL' then 40
    else coalesce((select v from (values
      ('ZAG','LAT',6), ('ZAG','VOL',8), ('ZAG','MEI',18), ('ZAG','PON',22), ('ZAG','ATA',25),
      ('LAT','VOL',8), ('LAT','MEI',12), ('LAT','PON',8), ('LAT','ATA',15),
      ('VOL','MEI',6), ('VOL','PON',14), ('VOL','ATA',18),
      ('MEI','PON',6), ('MEI','ATA',10), ('PON','ATA',5)) t(x, y, v)
      where (x = a and y = b) or (x = b and y = a)), 15) end
$$;

-- perda de um jogador numa posição (0 se é a dele ou se já aprendeu)
create or replace function slot_penalty(p_pos text, p_learned text[], p_slot text) returns int
language sql immutable as $$
  select case when p_slot is null or p_slot = p_pos or p_slot = any(coalesce(p_learned, '{}')) then 0 else pos_penalty(p_pos, p_slot) end
$$;

-- posição da vaga i (1 = goleiro) quando a escalação não diz: a do próprio jogador se ele está na linha dele
create or replace function lineup_slot(p_form text, p_slots text[], i int, p_pos text) returns text
language sql immutable as $$
  select coalesce(p_slots[i], case when i = 1 then 'GOL' else (
    select case when line_of(p_pos) = ln then p_pos when ln = 'DEF' then 'ZAG' when ln = 'MID' then 'MEI' else 'ATA' end
      from (select case when i - 1 <= split_part(p_form, '-', 1)::int then 'DEF'
                        when i - 1 <= split_part(p_form, '-', 1)::int + split_part(p_form, '-', 2)::int then 'MID' else 'ATT' end ln) z) end)
$$;

-- força do time no lance a lance: conta a perda de quem joga fora da posição
CREATE OR REPLACE FUNCTION public.lineup_strength(p_match uuid, p_club uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  select coalesce(avg((p.overall - slot_penalty(p.position, p.learned_positions, lineup_slot(l.formation, l.slots, x.i::int, p.position))
                       + match_bonus(p_match, p.id)) * (0.75 + p.condition / 400.0)), 50)
    from lineups l cross join lateral unnest(l.starters) with ordinality x(pid, i) join players p on p.id = x.pid
   where l.match_id = p_match and l.club_id = p_club
$function$;

-- escalação do treinador: agora com a posição de cada titular e onde ele foi colocado na prancheta
drop function if exists public.set_club_lineup(text, uuid[], uuid[]);
CREATE OR REPLACE FUNCTION public.set_club_lineup(p_formation text, p_starters uuid[], p_bench uuid[], p_slots text[] default null, p_spots jsonb default null)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me players; n int; s int; susp text;
begin
  select * into me from players where id = my_player_id();
  if me.id is null or me.club_id is null then raise exception 'Você não está em um clube'; end if;
  if not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador pode mudar a escalação'; end if;
  if p_formation !~ '^\d-\d-\d$' then raise exception 'Formação inválida'; end if;
  s := split_part(p_formation, '-', 1)::int + split_part(p_formation, '-', 2)::int + split_part(p_formation, '-', 3)::int;
  if s <> 6 then raise exception 'A formação precisa somar 6 jogadores de linha'; end if;
  if coalesce(array_length(p_starters, 1), 0) <> 7 then raise exception 'Escolha 7 titulares'; end if;
  if (select count(distinct x) from unnest(p_starters) x) <> 7 then raise exception 'Jogador repetido entre os titulares'; end if;
  if p_slots is not null and (array_length(p_slots, 1) <> 7 or p_slots[1] <> 'GOL'
      or exists (select 1 from unnest(p_slots) x where x not in ('GOL','ZAG','LAT','VOL','MEI','PON','ATA'))) then
    raise exception 'Posições inválidas na prancheta';
  end if;
  p_bench := coalesce(p_bench, '{}');
  select string_agg(nickname, ', ') into susp from players where id = any(p_starters || p_bench) and suspended_games > 0;
  if susp is not null then raise exception 'Suspenso por cartões: %', susp; end if;
  select count(*) into n from players where id = any(p_starters) and club_id = me.club_id and career = 'jogador' and (injured_until is null or injured_until <= current_date);
  if n <> 7 then raise exception 'Algum titular não está disponível'; end if;
  if array_length(p_bench, 1) > 5 then raise exception 'No máximo 5 reservas'; end if;
  if p_bench && p_starters then raise exception 'Reserva não pode ser titular'; end if;
  if (select count(*) from players where id = any(p_bench) and club_id = me.club_id and career = 'jogador') <> coalesce(array_length(p_bench, 1), 0) then
    raise exception 'Reserva inválido'; end if;
  insert into club_lineups (club_id, formation, starters, bench, set_by, updated_at, slots, spots)
  values (me.club_id, p_formation, p_starters, p_bench, me.id, now(), p_slots, p_spots)
  on conflict (club_id) do update set formation = excluded.formation, starters = excluded.starters, bench = excluded.bench,
    set_by = excluded.set_by, updated_at = now(), slots = excluded.slots, spots = excluded.spots;
  return lineup_view(me.club_id);
end $function$;

CREATE OR REPLACE FUNCTION public.lineup_view(p_club uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare pl record; cl club_lineups;
begin
  select * into pl from pick_lineup(p_club);
  if pl.source = 'treinador' then select * into cl from club_lineups where club_id = p_club; end if;
  return jsonb_build_object('formation', pl.formation, 'starters', to_jsonb(pl.starters), 'bench', to_jsonb(coalesce(pl.bench, '{}')),
    'source', pl.source, 'set_by', pl.set_by, 'can_edit', has_club_role(p_club, array['treinador']),
    'slots', case when cl.starters = pl.starters then to_jsonb(cl.slots) end, 'spots', case when cl.starters = pl.starters then cl.spots end);
end $function$;

-- escalação da partida leva as posições da prancheta junto
CREATE OR REPLACE FUNCTION public.auto_lineup(p_match uuid, p_club uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare pl record; roles jsonb; cap uuid; sl text[];
begin
  if exists (select 1 from lineups where match_id = p_match and club_id = p_club) then return; end if;
  select * into pl from pick_lineup(p_club);
  if pl.source = 'treinador' then select slots into sl from club_lineups where club_id = p_club and starters = pl.starters; end if;
  roles := club_match_roles(p_club);
  select player_id into cap from club_roles where club_id = p_club and role = 'capitao' and ended_at is null and player_id = any(pl.starters) limit 1;
  if cap is null then
    select id into cap from players where id = any(pl.starters) order by (attrs->>'lideranca')::int desc nulls last limit 1;
  end if;
  roles := roles || jsonb_build_object('capitao', cap);
  insert into lineups (match_id, club_id, formation, starters, bench, captain_id, tactic, set_by, slots)
  values (p_match, p_club, pl.formation, pl.starters, coalesce(pl.bench, '{}'), cap,
          jsonb_build_object('ordered', true, 'source', pl.source, 'roles', roles), pl.set_by, sl);
end $function$;

-- ---------- treino de posição ----------
create or replace function position_training_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me players; t position_training; gd date;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  select game_date into gd from worlds where id = me.world_id;
  select * into t from position_training where player_id = me.id;
  return jsonb_build_object('position', me.position, 'learned', to_jsonb(me.learned_positions), 'today', gd,
    'training', case when t.player_id is null then null else jsonb_build_object('position', t.position, 'started_on', t.started_on, 'ready_on', t.ready_on,
                     'total', t.ready_on - t.started_on, 'left', greatest(0, t.ready_on - coalesce(gd, current_date))) end,
    'options', (select jsonb_agg(jsonb_build_object('pos', x, 'penalty', pos_penalty(me.position, x), 'days', 45 + 3 * pos_penalty(me.position, x)) order by pos_penalty(me.position, x))
                  from unnest(array['GOL','ZAG','LAT','VOL','MEI','PON','ATA']) x where x <> me.position and not (x = any(me.learned_positions))));
end $$;

create or replace function start_position_training(p_pos text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; gd date; days int;
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  if me.career <> 'jogador' then raise exception 'Só jogador treina posição'; end if;
  if p_pos not in ('GOL','ZAG','LAT','VOL','MEI','PON','ATA') then raise exception 'Posição inválida'; end if;
  if p_pos = me.position or p_pos = any(me.learned_positions) then raise exception 'Você já sabe jogar nessa posição'; end if;
  if exists (select 1 from position_training where player_id = me.id) then raise exception 'Você já está treinando uma posição. Cancele antes de começar outra.'; end if;
  select game_date into gd from worlds where id = me.world_id;
  gd := coalesce(gd, current_date);
  days := 45 + 3 * pos_penalty(me.position, p_pos);
  insert into position_training (player_id, position, started_on, ready_on) values (me.id, p_pos, gd, gd + days);
  return position_training_status();
end $$;

create or replace function cancel_position_training() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  delete from position_training where player_id = my_player_id();
  return position_training_status();
end $$;

-- fim do treino: vira posição aprendida (roda todo dia do jogo)
create or replace function position_training_tick(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gd date; r record;
begin
  select game_date into gd from worlds where id = p_world;
  for r in select t.*, p.nickname from position_training t join players p on p.id = t.player_id where p.world_id = p_world and t.ready_on <= gd loop
    update players set learned_positions = array_append(learned_positions, r.position) where id = r.player_id and not (r.position = any(learned_positions));
    delete from position_training where player_id = r.player_id;
    insert into day_news (player_id, day, kind, title, body)
    values (r.player_id, gd, 'treino', 'Nova posição aprendida: ' || r.position, 'Agora você joga de ' || r.position || ' sem perder overall.');
  end loop;
end $$;

-- o dia do jogo: condição (igual à migração de lesões) + treino de posição
CREATE OR REPLACE FUNCTION public.daily_tick(p_world uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  update players p set condition = least(100, condition + 10 + 4 * facility_level(p.club_id, 'ala_medica'))
   where world_id = p_world and condition < 100 and user_id is null;
  update players p set condition = least(100, condition + 3 + case when house_tier(p.id) >= 2 then 2 else 0 end)
   where world_id = p_world and condition < 100 and user_id is not null;
  update players set injured_until = case when injured_until - 1 <= current_date then null else injured_until - 1 end
   where world_id = p_world and injured_until is not null;
  perform position_training_tick(p_world);
  perform market_tick(p_world);
end $function$;
