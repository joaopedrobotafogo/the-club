begin;
-- Começar a rodada por votação: com 2 ou mais online, todos os online votam (não só o técnico).
alter table cidade_presenca add column if not exists voto_rodada date;

-- o passo de começar a rodada, sem checar quem pediu
create or replace function iniciar_rodada(p_world uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; m matches; started int := 0; simulated int := 0;
begin
  select * into w from worlds where id = p_world for update;
  if not exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
    raise exception 'Hoje não tem rodada. Passe os dias até o dia do jogo.';
  end if;
  for m in select * from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date
            order by scheduled_at for update skip locked loop
    if match_has_humans(m) then
      perform start_match(m.id);
      update matches set mode = 'acao', host_user = null, host_sid = null, host_seen = null, lobby_at = now(), ready_users = '{}' where id = m.id;
      update match_events set data = jsonb_set(data, '{text}', to_jsonb(replace(data->>'text', 'Rola a bola! ', 'Times no vestiário. ')))
       where match_id = m.id and kind = 'apito' and minute = 0;
      started := started + 1;
    else perform sim_match_full(m.id); simulated := simulated + 1; end if;
  end loop;
  update cidade_presenca set voto_rodada = null where world_id = p_world;
  return jsonb_build_object('started', started, 'simulated', simulated);
end $$;

create or replace function start_round() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  if not can_run_calendar() then raise exception 'Só o técnico começa a rodada (ou todos os online votam).'; end if;
  r := iniciar_rodada(current_world_id());
  return r || game_calendar();
end $$;

-- voto pra começar a rodada; começa quando todos que estão online votaram (mínimo 2)
create or replace function rodada_votar(p_voto boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; humanos int; online int; votos int; r jsonb;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into w from worlds where id = me.world_id for update;
  insert into cidade_presenca (player_id, world_id, visto) values (me.id, w.id, clock_timestamp())
  on conflict (player_id) do update set world_id = excluded.world_id, visto = excluded.visto;
  update cidade_presenca set voto_rodada = case when p_voto then w.game_date end where player_id = me.id;
  select count(*) into humanos from players where world_id = w.id and user_id is not null;
  select count(*), count(*) filter (where voto_rodada = w.game_date) into online, votos
    from cidade_presenca where world_id = w.id and visto > clock_timestamp() - interval '40 seconds';
  if humanos >= 2 and online >= 2 and votos = online and p_voto then
    if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
      raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
    end if;
    r := iniciar_rodada(w.id);
  end if;
  return coalesce(r, '{}'::jsonb) || jsonb_build_object('votos', votos, 'online', online) || game_calendar();
end $$;

-- dia_votacao passa a devolver também os votos da rodada (mesmo polling de 5 s)
create or replace function dia_votacao(p_voto int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; humanos int; online int; votos int; dias int; aviso text; passou int := 0; r jsonb; rv int; rmeu boolean;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then return null; end if;
  select * into w from worlds where id = me.world_id;
  insert into cidade_presenca (player_id, world_id, visto) values (me.id, w.id, clock_timestamp())
  on conflict (player_id) do update set world_id = excluded.world_id, visto = excluded.visto;
  if p_voto in (1,3) then update cidade_presenca set voto = p_voto, voto_dia = w.game_date where player_id = me.id;
  elsif p_voto = 0 then update cidade_presenca set voto = null where player_id = me.id;
  end if;
  select count(*) into humanos from players where world_id = w.id and user_id is not null;
  if humanos >= 2 and p_voto in (1,3) then
    select * into w from worlds where id = w.id for update;
  end if;
  select count(*), count(*) filter (where voto is not null and voto_dia = w.game_date), min(voto) filter (where voto_dia = w.game_date),
         count(*) filter (where voto_rodada = w.game_date)
    into online, votos, dias, rv from cidade_presenca where world_id = w.id and visto > clock_timestamp() - interval '40 seconds';
  if humanos >= 2 and p_voto in (1,3) and online >= 2 and votos = online then
    if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
      aviso := 'Tem jogo rolando agora. Espere a rodada terminar.';
    elsif human_match_due(w.id, w.game_date) then
      aviso := 'Hoje é dia de jogo: o técnico ou todos os online votando começam a rodada.';
    else
      r := avancar_dias(w.id, dias);
      passou := (r->>'passed')::int;
    end if;
    update cidade_presenca set voto = null where world_id = w.id;
    votos := 0;
  end if;
  select (voto_rodada = w.game_date) into rmeu from cidade_presenca where player_id = me.id;
  return jsonb_build_object('humanos', humanos, 'online', online, 'votos', votos, 'passou', passou, 'aviso', aviso,
    'rodada_votos', rv, 'rodada_meu', coalesce(rmeu, false),
    'meu', (select voto from cidade_presenca where player_id = me.id and voto_dia = w.game_date),
    'nomes', (select coalesce(jsonb_agg(p.nickname order by p.nickname), '[]') from cidade_presenca c join players p on p.id = c.player_id
               where c.world_id = w.id and c.visto > clock_timestamp() - interval '40 seconds'));
end $$;

revoke execute on function iniciar_rodada(uuid) from public, anon, authenticated;
revoke execute on function rodada_votar(boolean), dia_votacao(int) from public, anon;
grant execute on function rodada_votar(boolean), dia_votacao(int) to authenticated;
do $$ begin
  if position('iniciar_rodada' in pg_get_functiondef('start_round()'::regprocedure)) = 0 then raise exception 'start_round não mudou'; end if;
end $$;
commit;
