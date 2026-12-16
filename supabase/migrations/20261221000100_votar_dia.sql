-- Passar o dia por votação (2 ou mais jogadores) e relógio em tempo real por jogador.
-- Relógio: o dia começa às 06h quando o dia passa e anda em tempo real até 23h59. Quem já fez a coisa do dia
-- (manhã usada, "não fazer nada" ou todos os treinos) vai pras 18h só pra si.

-- o passo de passar dias, sem checar quem pediu (só as funções abaixo chamam)
create or replace function avancar_dias(p_world uuid, p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; n int := 0; i int; sims int := 0;
begin
  select * into w from worlds where id = p_world for update;
  if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
    raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
  end if;
  for i in 1 .. greatest(1, least(coalesce(p_days, 1), 14)) loop
    -- dia de jogo com amigos: para aqui; os jogos só da IA do dia acontecem sozinhos
    if human_match_due(w.id, w.game_date) then exit; end if;
    sims := sims + sim_day_ai(w.id, w.game_date);
    w.game_date := w.game_date + 1; n := n + 1;
    update worlds set game_date = w.game_date where id = w.id;
    insert into day_news (player_id, day, kind, title, body)
      select id, w.game_date, 'lesao', 'Liberado pelo departamento médico', 'Você está recuperado e pode voltar a jogar.'
        from players where world_id = w.id and user_id is not null and injured_until is not null and injured_until - 1 <= current_date;
    perform daily_tick(w.id);
    perform reveal_nights(w.id, w.game_date);
  end loop;
  if n = 0 then raise exception 'Hoje é dia de jogo: comece a rodada primeiro.'; end if;
  -- chegou num dia só com jogos dos outros: eles já acontecem
  if not human_match_due(w.id, w.game_date) then sims := sims + sim_day_ai(w.id, w.game_date); end if;
  return jsonb_build_object('passed', n, 'simulated', sims);
end $$;

-- o botão antigo do calendário continua só pra save com 1 jogador
create or replace function advance_days(p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; w uuid := current_world_id();
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  if (select count(*) from players where world_id = w and user_id is not null) >= 2 then
    raise exception 'Com 2 ou mais jogadores o dia passa por votação';
  end if;
  if not can_run_calendar() then raise exception 'Só o técnico passa os dias.'; end if;
  r := avancar_dias(w, p_days);
  return game_calendar() || r;
end $$;

alter table cidade_presenca add column if not exists voto int check (voto in (1,3));
alter table cidade_presenca add column if not exists voto_dia date;

-- chamado a cada poucos segundos por quem está no site: marca presença, registra o voto e passa o dia quando todos votaram.
-- p_voto: 1 ou 3 (dias), 0 tira o voto, null só consulta.
create or replace function dia_votacao(p_voto int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; humanos int; online int; votos int; dias int; aviso text; passou int := 0; r jsonb;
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
    select * into w from worlds where id = w.id for update;   -- dois votos ao mesmo tempo não passam 2x
  end if;
  select count(*), count(*) filter (where voto is not null and voto_dia = w.game_date), min(voto) filter (where voto_dia = w.game_date)
    into online, votos, dias from cidade_presenca where world_id = w.id and visto > clock_timestamp() - interval '40 seconds';
  if humanos >= 2 and p_voto in (1,3) and online >= 2 and votos = online then
    if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
      aviso := 'Tem jogo rolando agora. Espere a rodada terminar.';
    elsif human_match_due(w.id, w.game_date) then
      aviso := 'Hoje é dia de jogo: o técnico precisa começar a rodada.';
    else
      r := avancar_dias(w.id, dias);
      passou := (r->>'passed')::int;
    end if;
    update cidade_presenca set voto = null where world_id = w.id;
    votos := 0;
  end if;
  return jsonb_build_object('humanos', humanos, 'online', online, 'votos', votos, 'passou', passou, 'aviso', aviso,
    'meu', (select voto from cidade_presenca where player_id = me.id and voto_dia = w.game_date),
    'nomes', (select coalesce(jsonb_agg(p.nickname order by p.nickname), '[]') from cidade_presenca c join players p on p.id = c.player_id
               where c.world_id = w.id and c.visto > clock_timestamp() - interval '40 seconds'));
end $$;

-- relógio de cada jogador
create or replace function mundo_relogio() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; lim int; feito timestamptz;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then return null; end if;
  select * into w from worlds where id = me.world_id;
  lim := case when me.club_id is null then 2 else trainings_limit(me.club_id) end;
  feito := least(
    (select min(created_at) from life_log where player_id = me.id and day = w.game_date and slot = 'manha'),
    (select created_at from training_sessions where player_id = me.id and day = w.game_date order by created_at offset greatest(lim - 1, 0) limit 1));
  return jsonb_build_object('day', w.game_date,
    'seg', greatest(0, extract(epoch from clock_timestamp() - w.dia_inicio)),
    'feito_seg', case when feito is null then null else greatest(0, extract(epoch from clock_timestamp() - feito)) end);
end $$;

-- a manhã vale até as 18h; a noite, pra quem já está de noite. Nada trava à meia-noite.
create or replace function life_log_hora() returns trigger language plpgsql security definer set search_path = public as $$
declare me players; w worlds; seg numeric; lim int; fez boolean;
begin
  select * into me from players where id = new.player_id;
  select * into w from worlds where id = me.world_id;
  seg := extract(epoch from clock_timestamp() - w.dia_inicio);
  if new.slot = 'manha' and seg >= 43260 then raise exception 'Já anoiteceu: a manhã de hoje passou'; end if;
  if new.slot = 'noite' and new.action <> 'nada' and seg < 43200 then
    lim := case when me.club_id is null then 2 else trainings_limit(me.club_id) end;
    fez := exists (select 1 from life_log where player_id = me.id and day = w.game_date and slot = 'manha')
        or (select count(*) from training_sessions where player_id = me.id and day = w.game_date) >= lim;
    if not fez then raise exception 'Ainda é dia pra você: faça a sua manhã primeiro'; end if;
  end if;
  return new;
end $$;

revoke execute on function avancar_dias(uuid, int) from public, anon, authenticated;
revoke execute on function advance_days(int), dia_votacao(int), mundo_relogio() from public, anon;
grant execute on function advance_days(int), dia_votacao(int), mundo_relogio() to authenticated;
revoke execute on function life_log_hora() from public, anon, authenticated;

update worlds set dia_inicio = clock_timestamp();   -- todo save começa este relógio às 06h
