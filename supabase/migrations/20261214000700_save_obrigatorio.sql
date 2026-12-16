-- ============================================================
-- THE CLUB — CONTA NOVA NÃO CAI NO MUNDO 1 (14/12)
-- Antes: conta sem save ativo caía no Mundo 1 (via fallback) e via os clubes antigos.
-- Agora: logado sem save ativo → usa o save onde já tem personagem; se não tiver nenhum,
-- fica sem mundo e o jogo manda pra "Meus saves" (criar ou entrar com código).
-- Sem login (rotinas do servidor) continua no Mundo 1.
-- E: quem cria o save vira administrador dele (antes criar save falhava para quem não era admin).
-- ============================================================
begin;

create or replace function current_world_id() returns uuid
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then (select id from worlds order by created_at limit 1)
    else coalesce(
      (select a.active_world from account_state a join worlds w on w.id = a.active_world where a.user_id = auth.uid()),
      (select p.world_id from players p where p.user_id = auth.uid() order by p.created_at desc limit 1))
  end
$$;

-- quem criou o save é o administrador dele (inicia temporada, antecipa rodada)
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
      or exists (select 1 from worlds where id = current_world_id() and owner_id = auth.uid() and auth.uid() is not null)
$$;

-- personagem só nasce dentro de um save escolhido
create or replace function check_save_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.world_id is null then raise exception 'Escolha ou crie um save primeiro (Meus saves).'; end if;
  if new.user_id is not null and not exists (select 1 from players where user_id = new.user_id and world_id = new.world_id and id <> new.id) then
    if (select count(distinct world_id) from players where user_id = new.user_id and world_id <> new.world_id) >= 5 then
      raise exception 'Você já tem 5 saves. Apague um para começar outro.';
    end if;
  end if;
  return new;
end $$;

-- tempo real: não solta pulso de save que está sendo apagado (senão apagar save dava erro)
create or replace function live_emit(p_world uuid, p_topic text, p_club uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_world is null or not exists (select 1 from worlds where id = p_world) then return; end if;
  if exists (select 1 from live_pulse where world_id = p_world and topic = p_topic
              and coalesce(club_id, '00000000-0000-0000-0000-000000000000') = coalesce(p_club, '00000000-0000-0000-0000-000000000000')
              and created_at > clock_timestamp() - interval '1 second') then
    return;
  end if;
  insert into live_pulse (world_id, topic, club_id) values (p_world, p_topic, p_club);
  if random() < 0.03 then delete from live_pulse where created_at < clock_timestamp() - interval '10 minutes'; end if;
end $$;
revoke execute on function live_emit(uuid, text, uuid) from public, anon, authenticated;

-- quem já tem personagem e ainda não tem save ativo: fixa o save do personagem
insert into account_state (user_id, active_world)
select distinct on (p.user_id) p.user_id, p.world_id from players p where p.user_id is not null order by p.user_id, p.created_at desc
on conflict (user_id) do nothing;

commit;
