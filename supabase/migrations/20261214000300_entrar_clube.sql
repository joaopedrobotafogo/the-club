-- ============================================================
-- THE CLUB — ENTRAR NUM CLUBE (14/12)
-- Ao criar a conta: fundar um clube, entrar pelo link de convite do amigo (entra direto)
-- ou procurar o clube pelo nome e pedir para entrar (o presidente/treinador aceita).
-- ============================================================
begin;

alter table clubs add column if not exists invite_code text;
create unique index if not exists clubs_invite_code on clubs (invite_code) where invite_code is not null;

-- núcleo do "aceitar pedido" (usado pelo presidente e pelo link de convite)
create or replace function join_accept_core(p_request uuid, p_accept boolean, p_by uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r club_join_requests; p players; c clubs; s seasons; npc uuid; maxsq int;
begin
  select * into r from club_join_requests where id = p_request and status = 'pendente' for update;
  if r.id is null then raise exception 'Pedido não encontrado'; end if;
  select * into p from players where id = r.player_id;
  select * into c from clubs where id = r.club_id;
  if p_accept and p.career = 'treinador' and exists (select 1 from coaches where club_id = c.id and status = 'ativo' and not is_ai) then
    raise exception 'O clube já tem um treinador humano';
  end if;
  update club_join_requests set status = case when p_accept then 'aceito' else 'recusado' end,
         decided_by = p_by, decided_at = now() where id = r.id;
  if not p_accept then return; end if;

  select * into s from seasons where id = (select current_season_id from worlds where id = c.world_id);
  select (settings->>'max_squad')::int into maxsq from worlds where id = c.world_id;

  if p.career = 'jogador' and (select count(*) from players where club_id = c.id and career = 'jogador') >= maxsq then
    select id into npc from players where club_id = c.id and user_id is null and position = p.position order by overall limit 1;
    if npc is null then select id into npc from players where club_id = c.id and user_id is null order by overall limit 1; end if;
    update players set club_id = null where id = npc;
    update contracts set status = 'rescindido' where player_id = npc and status = 'ativo';
  end if;

  delete from club_roles where player_id = p.id and ended_at is null and club_id <> c.id;
  update coaches set status = 'livre', club_id = null where player_id = p.id and status = 'ativo' and club_id <> c.id;
  update contracts set status = 'rescindido' where player_id = p.id and status = 'ativo';
  update players set club_id = c.id, is_coach = false,
         shirt_number = case when p.career = 'treinador' then null
                             when exists (select 1 from players where club_id = c.id and shirt_number = p.shirt_number) then null else p.shirt_number end
   where id = p.id;
  update career_entries set ended_at = now() where player_id = p.id and ended_at is null;
  insert into career_entries (world_id, player_id, club_id, club_name, role) values (c.world_id, p.id, c.id, c.name, p.career);
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  values (p.id, c.id, case when p.career = 'treinador' then 8000 else 5000 end, 300000, coalesce(s.number, 1), coalesce(s.number, 1) + 1);
  if p.career = 'treinador' then
    perform install_human_coach(p.id, c.id);
  else
    insert into locker_messages (club_id, kind, body) values (c.id, 'sistema', p.nickname || ' é o novo reforço do ' || c.name || '!');
  end if;
  perform log_history(c.id, p.id, 'entrou_clube', p.nickname || ' entrou no ' || c.name || ' como ' || p.career);
end $$;

create or replace function decide_join(p_request uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r club_join_requests;
begin
  select * into r from club_join_requests where id = p_request and status = 'pendente';
  if r.id is null then raise exception 'Pedido não encontrado'; end if;
  if not has_club_role(r.club_id, array['presidente','diretor','treinador']) then raise exception 'Sem permissão'; end if;
  perform join_accept_core(p_request, p_accept, my_player_id());
end $$;

-- link de convite do clube (presidente, diretor ou treinador)
create or replace function club_invite(p_new boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare me players; code text;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['presidente','diretor','treinador']) then raise exception 'Só presidente, diretor ou treinador geram convite'; end if;
  select invite_code into code from clubs where id = me.club_id;
  if code is null or p_new then
    code := substr(md5(random()::text || clock_timestamp()::text || me.club_id::text), 1, 10);
    code := regexp_replace(code, '[^a-z0-9]', 'x', 'g');
    update clubs set invite_code = code where id = me.club_id;
  end if;
  return code;
end $$;

-- o que aparece na página do convite (também para quem ainda não tem conta)
create or replace function invite_info(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'short_name', c.short_name, 'tag', c.tag, 'city', c.city, 'colors', c.colors,
           'crest_path', c.crest_path, 'crest_url', c.crest_url, 'crest_version', c.crest_version, 'crest_design', c.crest_design, 'kind', c.kind,
           'division', (select name from divisions where id = c.division_id),
           'humans', (select count(*) from players where club_id = c.id and user_id is not null),
           'president', (select p.nickname from club_roles r join players p on p.id = r.player_id where r.club_id = c.id and r.role = 'presidente' and r.ended_at is null limit 1))
    from clubs c where c.invite_code = lower(trim(p_code)) and c.status <> 'fora'
$$;

-- entra direto pelo link
create or replace function join_by_invite(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid := my_player_id(); c clubs; rid uuid;
begin
  if pid is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into c from clubs where invite_code = lower(trim(p_code)) and status <> 'fora';
  if c.id is null then raise exception 'Convite inválido ou trocado pelo clube'; end if;
  if (select club_id from players where id = pid) = c.id then return c.id; end if;
  if exists (select 1 from club_roles where player_id = pid and ended_at is null and role = 'presidente') then
    raise exception 'Você é presidente de outro clube. Passe a presidência antes de trocar de clube.';
  end if;
  update club_join_requests set status = 'recusado' where player_id = pid and status = 'pendente';
  insert into club_join_requests (club_id, player_id, message) values (c.id, pid, 'Entrou pelo link de convite') returning id into rid;
  perform join_accept_core(rid, true, pid);
  return c.id;
end $$;

-- busca de clubes dos amigos pelo nome
create or replace function find_clubs(p_q text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]') from (
    select jsonb_build_object('id', c.id, 'name', c.name, 'short_name', c.short_name, 'tag', c.tag, 'city', c.city, 'colors', c.colors,
             'crest_path', c.crest_path, 'crest_url', c.crest_url, 'crest_version', c.crest_version, 'crest_design', c.crest_design, 'kind', c.kind,
             'division', (select name from divisions where id = c.division_id),
             'humans', (select count(*) from players where club_id = c.id and user_id is not null),
             'pending', exists (select 1 from club_join_requests r where r.club_id = c.id and r.player_id = my_player_id() and r.status = 'pendente')) x
      from clubs c
     where c.world_id = current_world_id() and c.kind = 'usuario' and c.status <> 'fora'
       and (p_q is null or c.name ilike '%' || p_q || '%' or c.short_name ilike '%' || p_q || '%' or c.tag ilike '%' || p_q || '%')
     order by c.created_at desc limit 40) q
$$;

revoke execute on function join_accept_core(uuid, boolean, uuid) from public, anon, authenticated;
grant execute on function invite_info(text) to anon, authenticated;
grant execute on function club_invite(boolean) to authenticated;
grant execute on function join_by_invite(text) to authenticated;
grant execute on function find_clubs(text) to authenticated;
grant execute on function decide_join(uuid, boolean) to authenticated;

commit;
