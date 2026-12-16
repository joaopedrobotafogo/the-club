-- Suspensão por cartões: o 3º amarelo (em partidas diferentes) tira o jogador da próxima partida do clube.
-- Amarelo que virou vermelho no mesmo jogo não entra na conta. Cumpriu a suspensão, a contagem recomeça do zero.
alter table players add column if not exists yellow_acc int not null default 0;
alter table players add column if not exists suspended_games int not null default 0;

create or replace function cards_after_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status <> 'encerrada' or old.status = 'encerrada' then return new; end if;
  -- 1) quem estava suspenso cumpriu nesta partida do clube
  update players set suspended_games = suspended_games - 1
   where club_id in (new.home_club_id, new.away_club_id) and suspended_games > 0;
  -- 2) amarelos deste jogo
  for r in
    select s.player_id, s.club_id, p.nickname, p.yellow_acc, p.world_id
      from match_player_stats s join players p on p.id = s.player_id
     where s.match_id = new.id and s.yellow > 0 and coalesce(s.red, 0) = 0
  loop
    if r.yellow_acc + 1 >= 3 then
      update players set yellow_acc = 0, suspended_games = suspended_games + 1 where id = r.player_id;
      insert into news (world_id, club_id, player_id, kind, title, body)
      values (r.world_id, r.club_id, r.player_id, 'noticia', r.nickname || ' está suspenso',
              'Terceiro cartão amarelo: ' || r.nickname || ' cumpre suspensão e fica fora da próxima partida.');
    else
      update players set yellow_acc = yellow_acc + 1 where id = r.player_id;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists cards_after_match on matches;
create trigger cards_after_match after update of status on matches
  for each row execute function cards_after_match();

-- escalação automática: suspenso não entra (nem no banco)
CREATE OR REPLACE FUNCTION public.pick_lineup(p_club uuid)
 RETURNS TABLE(formation text, starters uuid[], bench uuid[], source text, set_by uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  cl club_lineups; form text; ok boolean := false; ai_coach boolean;
  g uuid[] := '{}'; d uuid[] := '{}'; m uuid[] := '{}'; a uuid[] := '{}'; rest uuid[] := '{}';
  nd int; nm int; na int; r record; l text; placed boolean; x text;
begin
  select * into cl from club_lineups c where c.club_id = p_club;
  if found then
    select count(*) = 7 into ok from players p
     where p.id = any(cl.starters) and p.club_id = p_club and p.career = 'jogador' and (p.injured_until is null or p.injured_until <= current_date) and p.suspended_games = 0;
    ok := ok and array_length(cl.starters, 1) = 7;
  end if;
  if ok then
    return query select cl.formation, cl.starters,
      coalesce((select array_agg(b) from unnest(cl.bench) b join players p on p.id = b
                 where p.club_id = p_club and p.career = 'jogador' and (p.injured_until is null or p.injured_until <= current_date) and p.suspended_games = 0), '{}'),
      'treinador'::text, cl.set_by;
    return;
  end if;

  select coalesce(co.is_ai, true) into ai_coach from coaches co where co.club_id = p_club and co.status = 'ativo';
  ai_coach := coalesce(ai_coach, true);
  select coalesce(co.preferred_formation, c.formation, '2-3-1') into form
    from clubs c left join coaches co on co.club_id = c.id and co.status = 'ativo' where c.id = p_club;
  if form !~ '^\d-\d-\d$' then form := '2-3-1'; end if;
  nd := split_part(form, '-', 1)::int; nm := split_part(form, '-', 2)::int; na := split_part(form, '-', 3)::int;
  for r in
    select p.id, p.position,
           (p.user_id is not null and (not ai_coach or rel_get(p.id, 'tecnico') > -40)) as human
      from players p
     where p.club_id = p_club and p.career = 'jogador' and (p.injured_until is null or p.injured_until <= current_date) and p.suspended_games = 0
     order by (p.user_id is not null and (not ai_coach or rel_get(p.id, 'tecnico') > -40)) desc,
              (p.overall + case when p.user_id is not null then rel_get(p.id, 'tecnico') / 10 else 0 end) * (0.6 + p.condition / 250.0) desc
  loop
    l := line_of(r.position); placed := true;
    if l = 'GOL' and coalesce(array_length(g, 1), 0) < 1 then g := g || r.id;
    elsif l = 'DEF' and coalesce(array_length(d, 1), 0) < nd then d := d || r.id;
    elsif l = 'MID' and coalesce(array_length(m, 1), 0) < nm then m := m || r.id;
    elsif l = 'ATT' and coalesce(array_length(a, 1), 0) < na then a := a || r.id;
    elsif r.human and l <> 'GOL' then
      placed := false;
      foreach x in array array['MID','ATT','DEF'] loop
        if x = 'MID' and coalesce(array_length(m, 1), 0) < nm then m := m || r.id; placed := true; exit; end if;
        if x = 'ATT' and coalesce(array_length(a, 1), 0) < na then a := a || r.id; placed := true; exit; end if;
        if x = 'DEF' and coalesce(array_length(d, 1), 0) < nd then d := d || r.id; placed := true; exit; end if;
      end loop;
    else placed := false;
    end if;
    if not placed then rest := rest || r.id; end if;
  end loop;
  while coalesce(array_length(g, 1), 0) < 1 and coalesce(array_length(rest, 1), 0) > 0 loop g := g || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(d, 1), 0) < nd and coalesce(array_length(rest, 1), 0) > 0 loop d := d || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(m, 1), 0) < nm and coalesce(array_length(rest, 1), 0) > 0 loop m := m || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(a, 1), 0) < na and coalesce(array_length(rest, 1), 0) > 0 loop a := a || rest[1]; rest := rest[2:]; end loop;
  return query select form, g || d || m || a, rest[1:5], 'auto'::text, null::uuid;
end $function$;

-- escalação do treinador: avisa quando o escolhido está suspenso
CREATE OR REPLACE FUNCTION public.set_club_lineup(p_formation text, p_starters uuid[], p_bench uuid[])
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
  p_bench := coalesce(p_bench, '{}');
  select string_agg(nickname, ', ') into susp from players where id = any(p_starters || p_bench) and suspended_games > 0;
  if susp is not null then raise exception 'Suspenso por cartões: %', susp; end if;
  select count(*) into n from players where id = any(p_starters) and club_id = me.club_id and career = 'jogador' and (injured_until is null or injured_until <= current_date);
  if n <> 7 then raise exception 'Algum titular não está disponível'; end if;
  if array_length(p_bench, 1) > 5 then raise exception 'No máximo 5 reservas'; end if;
  if p_bench && p_starters then raise exception 'Reserva não pode ser titular'; end if;
  if (select count(*) from players where id = any(p_bench) and club_id = me.club_id and career = 'jogador') <> coalesce(array_length(p_bench, 1), 0) then
    raise exception 'Reserva inválido'; end if;
  insert into club_lineups (club_id, formation, starters, bench, set_by, updated_at)
  values (me.club_id, p_formation, p_starters, p_bench, me.id, now())
  on conflict (club_id) do update set formation = excluded.formation, starters = excluded.starters, bench = excluded.bench,
    set_by = excluded.set_by, updated_at = now();
  return lineup_view(me.club_id);
end $function$;
