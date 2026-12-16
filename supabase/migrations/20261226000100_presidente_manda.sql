begin;
-- O presidente pode tudo no clube: vale como diretor e treinador em todas as permissões.
create or replace function has_club_role(p_club uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from club_roles r
    where r.club_id = p_club and r.ended_at is null and (r.role = any(p_roles) or r.role = 'presidente')
      and r.player_id = my_player_id()
  ) or exists (select 1 from profiles where id = auth.uid() and is_admin)
$$;

create or replace function is_coach_of(p_player uuid, p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_player is not null and (
    human_coach_of(p_club) = p_player
    or exists (select 1 from club_roles r where r.club_id = p_club and r.player_id = p_player and r.ended_at is null and r.role in ('treinador','presidente')))
$$;

-- conversa do intervalo: o técnico ou o presidente
create or replace function halftime_talk(p_match uuid, p_talk text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := my_player_id(); side text; ht jsonb;
begin
  if not talk_pool() ? p_talk then raise exception 'Fala inválida'; end if;
  select * into m from matches where id = p_match for update;
  ht := m.live_state->'halftime';
  if ht is null or (ht->>'done')::boolean then raise exception 'Não é hora do intervalo'; end if;
  if is_coach_of(me, m.home_club_id) then side := 'home';
  elsif is_coach_of(me, m.away_club_id) then side := 'away';
  else raise exception 'Só o treinador ou o presidente falam no vestiário'; end if;
  ht := ht || jsonb_build_object(side, p_talk);
  update matches set live_state = jsonb_set(live_state, '{halftime}', ht) where id = m.id;
  if (ht ? 'home' or human_coach_of(m.home_club_id) is null) and (ht ? 'away' or human_coach_of(m.away_club_id) is null) then
    perform apply_halftime(m.id);
  end if;
  return jsonb_build_object('ok', true, 'talk', p_talk);
end $$;

-- tira o treinador humano do cargo (ele continua no clube)
create or replace function dismiss_human_coach(p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c coaches;
begin
  select * into c from coaches where club_id = p_club and status = 'ativo' and not is_ai;
  if c.id is null then return; end if;
  update coaches set status = 'livre', club_id = null where id = c.id;
  update career_entries set ended_at = now() where coach_id = c.id and ended_at is null;
  update club_roles set ended_at = now() where club_id = p_club and role = 'treinador' and ended_at is null;
  update players set is_coach = false where id = c.player_id;
  insert into locker_messages (club_id, kind, body) values (p_club, 'diretoria', c.name || ' deixou o comando técnico.');
  perform log_history(p_club, c.player_id, 'treinador_saiu', c.name || ' deixou o cargo de treinador');
end $$;
revoke all on function dismiss_human_coach(uuid) from public, anon, authenticated;

-- o presidente pode ser o treinador mesmo com amigos no clube, e assume no lugar do treinador atual
create or replace function become_coach(p_club uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p players;
begin
  select * into p from players where id = my_player_id();
  if p.club_id is distinct from p_club then raise exception 'Você não é deste clube'; end if;
  if (select kind from clubs where id = p_club) <> 'usuario' then raise exception 'Só em clubes dos jogadores'; end if;
  if human_coach_of(p_club) = p.id then raise exception 'Você já é o treinador'; end if;
  if has_club_role(p_club, array['presidente']) then perform dismiss_human_coach(p_club); end if;
  return install_human_coach(p.id, p_club);
end $$;

-- Milan B (save CERTO TESTE): sai Felipe Ferreira, entra Botafogo
do $$
declare clube uuid := '9bdec63e-2071-4578-908f-9dc25abb1bd5'; bota uuid := '9138315f-20ba-4903-9027-92a40f2cb7c8'; fel uuid := '5f3f370e-ee27-4eb2-836b-4ea9ed9ae234';
begin
  if human_coach_of(clube) is distinct from fel then raise exception 'O técnico atual não é o Felipe'; end if;
  perform dismiss_human_coach(clube);
  perform install_human_coach(bota, clube);
  if human_coach_of(clube) is distinct from bota then raise exception 'A troca não funcionou'; end if;
end $$;
commit;
