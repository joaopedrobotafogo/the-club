-- Clube fundado no meio da temporada entra NA HORA (antes ficava "aguardando" e sem jogos até a próxima temporada)
begin;

-- o clube novo herda a vaga do clube da IA: linha da tabela da liga e os jogos ainda não jogados
create or replace function club_take_slot(p_new uuid, p_old uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s uuid; nm text;
begin
  select w.current_season_id into s from clubs c join worlds w on w.id = c.world_id where c.id = p_new;
  delete from lineups where club_id = p_old and match_id in (select id from matches where season_id = s and status = 'agendada');
  update matches set home_club_id = p_new where season_id = s and status = 'agendada' and home_club_id = p_old;
  update matches set away_club_id = p_new where season_id = s and status = 'agendada' and away_club_id = p_old;
  update competition_entries set club_id = p_new
   where club_id = p_old and competition_id in (select id from competitions where season_id = s and kind = 'liga');
  update clubs n set status = 'ativo', division_id = o.division_id from clubs o where n.id = p_new and o.id = p_old;
  update clubs set status = 'fora', division_id = null where id = p_old;
  update clubs n set season_goal = jsonb_build_object('season', (select number from seasons where id = s), 'pos', 12, 'label', 'Não cair (até o 12º)')
   where n.id = p_new;
  select name into nm from clubs where id = p_old;
  insert into news (world_id, club_id, kind, title, body)
  select world_id, id, 'noticia', name || ' entra na ' || coalesce((select d.name from divisions d where d.id = clubs.division_id), 'liga') || ' no lugar do ' || nm,
         'O clube assume a campanha e os jogos que faltavam do ' || nm || ' nesta temporada.'
    from clubs where id = p_new;
end $$;

create or replace function create_club(
  p_name text, p_short text, p_tag text, p_city text, p_state text, p_country text, p_founded int,
  p_stadium text, p_nickname text, p_colors jsonb, p_history text, p_philosophy text, p_division text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  w uuid := current_world_id(); pid uuid := my_player_id(); me players; d divisions; s seasons;
  cid uuid; victim clubs; st text := 'ativo';
begin
  if pid is null then raise exception 'Crie seu jogador antes de fundar um clube'; end if;
  select * into me from players where id = pid;
  if me.club_id is not null and exists (select 1 from clubs where id = me.club_id and kind = 'usuario') then
    raise exception 'Você já faz parte de um clube. Saia dele antes de fundar outro.';
  end if;
  if char_length(trim(p_name)) < 3 then raise exception 'Nome do clube muito curto'; end if;
  select * into d from divisions where world_id = w and code = upper(p_division);
  if d.id is null then raise exception 'Série inválida'; end if;
  select * into s from seasons where id = (select current_season_id from worlds where id = w);

  -- vaga: pega o clube "real" mais fraco da série
  select * into victim from clubs where division_id = d.id and kind = 'real' and status = 'ativo'
   order by reputation asc, random() limit 1;
  if victim.id is null then raise exception 'A Série % não tem vaga livre', d.code; end if;

  -- temporada em andamento: o clube assume já a vaga (tabela e jogos que faltam) do clube da IA

  insert into clubs (world_id, division_id, status, kind, name, short_name, tag, city, state, country, founded_year, stadium,
                     nickname, colors, history, philosophy, budget, fans, reputation, created_by)
  values (w, d.id, st, 'usuario', trim(p_name), trim(p_short), upper(trim(p_tag)), p_city, p_state, coalesce(p_country, 'Brasil'),
          coalesce(p_founded, extract(year from now())::int), p_stadium, p_nickname,
          coalesce(p_colors, '{"primary":"#1f8f4a","secondary":"#ffffff"}'), p_history, p_philosophy,
          d.base_budget, case d.code when 'A' then 25000 when 'B' then 9000 when 'C' then 3500 else 1200 end,
          case d.code when 'A' then 62 when 'B' then 48 when 'C' then 36 else 25 end, auth.uid())
  returning id into cid;

  perform club_take_slot(cid, victim.id);

  -- fundador entra no clube e vira presidente
  update contracts set status = 'rescindido' where player_id = pid and status = 'ativo';
  update players set club_id = cid where id = pid;
  update career_entries set ended_at = now() where player_id = pid and ended_at is null;
  insert into career_entries (world_id, player_id, club_id, club_name, role, note) values (w, pid, cid, trim(p_name), 'jogador', 'Fundador');
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  values (pid, cid, 5000, 500000, coalesce(s.number, 1), coalesce(s.number, 1) + 2);
  insert into club_roles (club_id, role, player_id) values (cid, 'presidente', pid);

  perform default_kits(cid);
  perform fill_squad_with_npcs(cid, d.npc_min, d.npc_max);
  perform gen_coach(w, cid, case d.code when 'A' then 70 when 'B' then 55 when 'C' then 42 else 30 end);

  insert into locker_messages (club_id, kind, body)
  values (cid, 'sistema', 'Bem-vindos ao ' || trim(p_name) || '! O clube foi fundado por ' || me.nickname || '.');
  insert into news (world_id, club_id, player_id, kind, title, body)
  values (w, cid, pid, 'noticia', 'Nasce o ' || trim(p_name),
          me.nickname || ' funda o ' || trim(p_name) || ' e o clube vai disputar a ' || d.name ||
          case when st = 'ativo' then ', no lugar do ' || victim.name || '.' else ' a partir da próxima temporada.' end);
  perform log_history(cid, pid, 'clube_fundado', me.nickname || ' fundou o ' || trim(p_name) || ' na ' || d.name,
                      jsonb_build_object('division', d.code, 'replaced', victim.name, 'status', st));
  return cid;
end $$;

-- clubes que estavam esperando a próxima temporada entram agora
do $$
declare r record; v uuid;
begin
  for r in select c.* from clubs c join worlds w on w.id = c.world_id join seasons s on s.id = w.current_season_id
            where c.status = 'aguardando' and c.kind = 'usuario' and s.status = 'andamento' loop
    select id into v from clubs where division_id = r.division_id and kind = 'real' and status = 'ativo' order by reputation asc, random() limit 1;
    if v is not null then perform club_take_slot(r.id, v); end if;
  end loop;
end $$;

commit;
