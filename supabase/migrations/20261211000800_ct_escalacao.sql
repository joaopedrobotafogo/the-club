-- CT: escalação definida pelo treinador (usada nos próximos jogos)
begin;

create table if not exists club_lineups (
  club_id uuid primary key references clubs(id) on delete cascade,
  formation text not null,
  starters uuid[] not null,          -- ordem por posição no campo: [GOL, DEF..., MEI..., ATA...]
  bench uuid[] not null default '{}',
  set_by uuid references players(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table club_lineups enable row level security;
drop policy if exists club_lineups_read on club_lineups;
create policy club_lineups_read on club_lineups for select to authenticated using (true);
grant select on club_lineups to authenticated;

-- escalação escolhida: a do treinador (se ainda válida) ou a automática; starters sempre em ordem de posição
create or replace function pick_lineup(p_club uuid)
returns table (formation text, starters uuid[], bench uuid[], source text, set_by uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  cl club_lineups; form text; ok boolean := false;
  g uuid[] := '{}'; d uuid[] := '{}'; m uuid[] := '{}'; a uuid[] := '{}'; rest uuid[] := '{}';
  nd int; nm int; na int; r record; l text; placed boolean; x text;
begin
  select * into cl from club_lineups c where c.club_id = p_club;
  if found then
    select count(*) = 7 into ok from players p
     where p.id = any(cl.starters) and p.club_id = p_club and (p.injured_until is null or p.injured_until <= current_date);
    ok := ok and array_length(cl.starters, 1) = 7;
  end if;
  if ok then
    return query select cl.formation, cl.starters,
      coalesce((select array_agg(b) from unnest(cl.bench) b join players p on p.id = b
                 where p.club_id = p_club and (p.injured_until is null or p.injured_until <= current_date)), '{}'),
      'treinador'::text, cl.set_by;
    return;
  end if;

  select coalesce(co.preferred_formation, c.formation, '2-3-1') into form
    from clubs c left join coaches co on co.club_id = c.id and co.status = 'ativo' where c.id = p_club;
  if form !~ '^\d-\d-\d$' then form := '2-3-1'; end if;
  nd := split_part(form, '-', 1)::int; nm := split_part(form, '-', 2)::int; na := split_part(form, '-', 3)::int;
  for r in
    select p.id, p.position, p.user_id is not null as human from players p
     where p.club_id = p_club and (p.injured_until is null or p.injured_until <= current_date)
     order by (p.user_id is not null) desc, p.overall * (0.6 + p.condition / 250.0) desc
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
  -- linhas incompletas: completa com o melhor que sobrou
  while coalesce(array_length(g, 1), 0) < 1 and coalesce(array_length(rest, 1), 0) > 0 loop g := g || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(d, 1), 0) < nd and coalesce(array_length(rest, 1), 0) > 0 loop d := d || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(m, 1), 0) < nm and coalesce(array_length(rest, 1), 0) > 0 loop m := m || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(a, 1), 0) < na and coalesce(array_length(rest, 1), 0) > 0 loop a := a || rest[1]; rest := rest[2:]; end loop;
  return query select form, g || d || m || a, rest[1:5], 'auto'::text, null::uuid;
end $$;

create or replace function auto_lineup(p_match uuid, p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pl record;
begin
  if exists (select 1 from lineups where match_id = p_match and club_id = p_club) then return; end if;
  select * into pl from pick_lineup(p_club);
  insert into lineups (match_id, club_id, formation, starters, bench, tactic, set_by)
  values (p_match, p_club, pl.formation, pl.starters, coalesce(pl.bench, '{}'), jsonb_build_object('ordered', true, 'source', pl.source), pl.set_by);
end $$;

-- o que o vestiário mostra
create or replace function lineup_view(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare pl record;
begin
  select * into pl from pick_lineup(p_club);
  return jsonb_build_object('formation', pl.formation, 'starters', to_jsonb(pl.starters), 'bench', to_jsonb(coalesce(pl.bench, '{}')),
    'source', pl.source, 'set_by', pl.set_by, 'can_edit', has_club_role(p_club, array['treinador']));
end $$;

-- só o treinador salva
create or replace function set_club_lineup(p_formation text, p_starters uuid[], p_bench uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; n int; s int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null or me.club_id is null then raise exception 'Você não está em um clube'; end if;
  if not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador pode mudar a escalação'; end if;
  if p_formation !~ '^\d-\d-\d$' then raise exception 'Formação inválida'; end if;
  s := split_part(p_formation, '-', 1)::int + split_part(p_formation, '-', 2)::int + split_part(p_formation, '-', 3)::int;
  if s <> 6 then raise exception 'A formação precisa somar 6 jogadores de linha'; end if;
  if coalesce(array_length(p_starters, 1), 0) <> 7 then raise exception 'Escolha 7 titulares'; end if;
  if (select count(distinct x) from unnest(p_starters) x) <> 7 then raise exception 'Jogador repetido entre os titulares'; end if;
  select count(*) into n from players where id = any(p_starters) and club_id = me.club_id and (injured_until is null or injured_until <= current_date);
  if n <> 7 then raise exception 'Algum titular não está disponível'; end if;
  p_bench := coalesce(p_bench, '{}');
  if array_length(p_bench, 1) > 5 then raise exception 'No máximo 5 reservas'; end if;
  if p_bench && p_starters then raise exception 'Reserva não pode ser titular'; end if;
  if (select count(*) from players where id = any(p_bench) and club_id = me.club_id) <> coalesce(array_length(p_bench, 1), 0) then
    raise exception 'Reserva inválido'; end if;
  insert into club_lineups (club_id, formation, starters, bench, set_by, updated_at)
  values (me.club_id, p_formation, p_starters, p_bench, me.id, now())
  on conflict (club_id) do update set formation = excluded.formation, starters = excluded.starters, bench = excluded.bench,
    set_by = excluded.set_by, updated_at = now();
  return lineup_view(me.club_id);
end $$;

create or replace function reset_club_lineup() returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where id = my_player_id();
  if not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador pode mudar a escalação'; end if;
  delete from club_lineups where club_id = me.club_id;
end $$;

-- quem treinou hoje (para mostrar na academia)
create or replace function trained_today(p_club uuid) returns table (player_id uuid, vezes int)
language sql stable security definer set search_path = public as $$
  select t.player_id, count(*)::int from training_sessions t join players p on p.id = t.player_id
   where p.club_id = p_club and t.created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
   group by t.player_id
$$;

revoke all on function pick_lineup(uuid) from public, anon, authenticated;
revoke all on function auto_lineup(uuid, uuid) from public, anon, authenticated;
grant execute on function lineup_view(uuid) to authenticated;
grant execute on function set_club_lineup(text, uuid[], uuid[]) to authenticated;
grant execute on function reset_club_lineup() to authenticated;
grant execute on function trained_today(uuid) to authenticated;

commit;
