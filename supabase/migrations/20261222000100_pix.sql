-- PIX do ClubBank: um jogador manda dinheiro do jogo para outro humano do mesmo save.
begin;

create table if not exists pix (
  id bigint generated always as identity primary key,
  world_id uuid not null references worlds(id) on delete cascade,
  from_id uuid not null references players(id) on delete cascade,
  to_id uuid not null references players(id) on delete cascade,
  amount bigint not null check (amount > 0),
  msg text,
  created_at timestamptz not null default now()
);
create index if not exists pix_from on pix (from_id, created_at desc);
create index if not exists pix_to on pix (to_id, created_at desc);

-- cada um só vê o que mandou ou recebeu; ninguém grava direto (só pela função abaixo)
alter table pix enable row level security;
drop policy if exists pix_ver on pix;
create policy pix_ver on pix for select to authenticated using (from_id = my_player_id() or to_id = my_player_id());
revoke insert, update, delete on pix from anon, authenticated;

create or replace function pix_enviar(p_para uuid, p_valor bigint, p_msg text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare eu uuid := my_player_id(); me players; ele players;
begin
  if eu is null then raise exception 'Entre em um save'; end if;
  if p_para is null or p_para = eu then raise exception 'Escolha um amigo'; end if;
  if p_valor is null or p_valor < 1 then raise exception 'Valor inválido'; end if;
  -- trava os dois na mesma ordem (dois PIX cruzados ao mesmo tempo não se prendem)
  perform 1 from players where id in (eu, p_para) order by id for update;
  select * into me from players where id = eu;
  select * into ele from players where id = p_para;
  if ele.id is null or ele.user_id is null or ele.world_id <> me.world_id then raise exception 'Só dá pra mandar para amigos do seu save'; end if;
  if me.money < p_valor then raise exception 'Saldo insuficiente'; end if;
  update players set money = money - p_valor where id = eu;
  update players set money = money + p_valor where id = p_para;
  insert into pix (world_id, from_id, to_id, amount, msg) values (me.world_id, eu, p_para, p_valor, nullif(left(trim(p_msg), 60), ''));
  return jsonb_build_object('money', me.money - p_valor);
end $$;
revoke execute on function pix_enviar(uuid, bigint, text) from public, anon;
grant execute on function pix_enviar(uuid, bigint, text) to authenticated;

commit;
