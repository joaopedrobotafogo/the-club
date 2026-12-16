-- Relógio da cidade, igual pra todos do save: 5 min de dia (06h-18h) + 5 min de noite (18h-00h).
-- À meia-noite para e espera o técnico passar o dia (quando game_date muda, o relógio volta pras 06h).

alter table worlds add column if not exists dia_inicio timestamptz not null default now();

create or replace function relogio_novo_dia() returns trigger language plpgsql set search_path = public as $$
begin
  if new.game_date is distinct from old.game_date then new.dia_inicio := clock_timestamp(); end if;
  return new;
end $$;
drop trigger if exists relogio_novo_dia on worlds;
create trigger relogio_novo_dia before update on worlds for each row execute function relogio_novo_dia();

-- quem está com a cidade aberta agora (sem gatilho de tempo real, pra não disparar atualização a cada 5 s)
create table if not exists cidade_presenca (
  player_id uuid primary key references players(id) on delete cascade,
  world_id uuid not null references worlds(id) on delete cascade,
  visto timestamptz not null default now()
);
alter table cidade_presenca enable row level security;   -- só as funções abaixo mexem

-- Estado do relógio. Também marca presença e adianta o relógio quando todo mundo que está na cidade já escolheu:
--   manhã escolhida por todos -> pula pra noite; noite "não fazer nada" por todos -> pula pra meia-noite.
create or replace function mundo_relogio() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; seg numeric; gente int; manha int; noite int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then return null; end if;
  select * into w from worlds where id = me.world_id;
  insert into cidade_presenca (player_id, world_id, visto) values (me.id, w.id, clock_timestamp())
  on conflict (player_id) do update set world_id = excluded.world_id, visto = excluded.visto;
  select count(*),
         count(*) filter (where exists (select 1 from life_log l where l.player_id = a.player_id and l.day = w.game_date and l.slot = 'manha')),
         count(*) filter (where exists (select 1 from life_log l where l.player_id = a.player_id and l.day = w.game_date and l.slot = 'noite' and l.action = 'nada'))
    into gente, manha, noite
    from cidade_presenca a where a.world_id = w.id and a.visto > clock_timestamp() - interval '20 seconds';
  seg := extract(epoch from clock_timestamp() - w.dia_inicio);
  if seg < 300 and manha = gente then
    update worlds set dia_inicio = clock_timestamp() - interval '300 seconds' where id = w.id and dia_inicio = w.dia_inicio;
    seg := 300;
  elsif seg >= 300 and seg < 600 and noite = gente then
    update worlds set dia_inicio = clock_timestamp() - interval '600 seconds' where id = w.id and dia_inicio = w.dia_inicio;
    seg := 600;
  end if;
  return jsonb_build_object('seg', least(seg, 600), 'day', w.game_date, 'aqui', gente, 'manha', manha, 'noite', noite);
end $$;

-- "não fazer nada" na manhã ou na noite
create or replace function mundo_nada(p_slot text) returns void
language plpgsql security definer set search_path = public as $$
declare me players; d date := sp_today();
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  if p_slot not in ('manha','noite') then raise exception 'Turno inválido'; end if;
  if exists (select 1 from life_log where player_id = me.id and day = d and slot = p_slot) then
    raise exception 'Você já escolheu esse turno hoje';
  end if;
  insert into life_log (player_id, day, slot, action) values (me.id, d, p_slot, 'nada');
end $$;

-- cada coisa na sua hora (a manhã tem 1 min de folga pra quem começou o futevôlei no fim da tarde)
create or replace function life_log_hora() returns trigger language plpgsql security definer set search_path = public as $$
declare seg numeric;
begin
  select extract(epoch from clock_timestamp() - w.dia_inicio) into seg
    from players p join worlds w on w.id = p.world_id where p.id = new.player_id;
  if seg >= 600 then raise exception 'Já é meia-noite: espere o técnico passar o dia'; end if;
  if new.slot = 'manha' and seg >= 360 then raise exception 'Já anoiteceu: a manhã de hoje passou'; end if;
  if new.slot = 'noite' and new.action <> 'nada' and seg < 300 then raise exception 'Ainda é dia: a noite começa às 18h'; end if;
  return new;
end $$;
drop trigger if exists life_log_hora on life_log;
create trigger life_log_hora before insert on life_log for each row when (new.slot in ('manha','noite')) execute function life_log_hora();

revoke execute on function mundo_relogio(), mundo_nada(text) from public, anon;
grant execute on function mundo_relogio(), mundo_nada(text) to authenticated;
revoke execute on function life_log_hora(), relogio_novo_dia() from public, anon, authenticated;
