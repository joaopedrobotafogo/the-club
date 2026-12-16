-- Patrocínios do jogador: propostas pela série do clube, pagas todo mês do CALENDÁRIO DO JOGO.
begin;

create table if not exists patrocinios (
  player_id uuid primary key references players(id) on delete cascade,
  world_id uuid not null references worlds(id) on delete cascade,
  marca text,                       -- null = sem contrato (a data do próximo mês continua valendo)
  serie text not null,
  valor bigint not null,
  prox date not null,               -- próximo pagamento
  total bigint not null default 0   -- quanto já pingou
);
create index if not exists patrocinios_mundo on patrocinios (world_id, prox) where marca is not null;
alter table patrocinios enable row level security;
drop policy if exists patrocinios_ver on patrocinios;
create policy patrocinios_ver on patrocinios for select to authenticated using (player_id = my_player_id());
revoke insert, update, delete on patrocinios from anon, authenticated;

create or replace function patrocinio_marcas() returns table (marca text, serie text, valor bigint)
language sql immutable as $$
  values ('Nike','A',300000::bigint), ('Adidas','A',200000), ('Puma','A',100000), ('On','A',50000),
         ('Umbro','B',10000), ('New Balance','B',5000), ('Mizuno','B',3500),
         ('Topper','C',2000), ('Joma','C',1500), ('Kappa','C',1000),
         ('Kelme','D',800), ('Dalponte','D',500), ('Lotto','D',300)
$$;

create or replace function patrocinio_serie(p_player uuid) returns text
language sql stable security definer set search_path = public as $$
  select d.code from players p join clubs c on c.id = p.club_id join divisions d on d.id = c.division_id where p.id = p_player
$$;

create or replace function patrocinio_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; s text;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Entre em um save'; end if;
  s := case when me.career = 'treinador' then null else patrocinio_serie(me.id) end;
  return jsonb_build_object(
    'serie', s,
    'contrato', (select jsonb_build_object('marca', marca, 'valor', valor, 'prox', prox, 'total', total) from patrocinios where player_id = me.id and marca is not null),
    'ofertas', coalesce((select jsonb_agg(jsonb_build_object('marca', m.marca, 'valor', m.valor) order by m.valor desc) from patrocinio_marcas() m where m.serie = s), '[]'::jsonb));
end $$;

create or replace function patrocinio_assinar(p_marca text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; s text; o record; atual patrocinios; hoje date; prox_dia date; pago bigint := 0;
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Entre em um save'; end if;
  if me.career = 'treinador' then raise exception 'Patrocínio de chuteira é pra quem joga'; end if;
  s := patrocinio_serie(me.id);
  select * into o from patrocinio_marcas() m where m.marca = p_marca and m.serie = s;
  if not found then raise exception 'Essa marca não fez proposta pra você'; end if;
  select game_date into hoje from worlds where id = me.world_id;
  select * into atual from patrocinios where player_id = me.id for update;
  -- paga na assinatura, mas só uma vez por mês: trocar de marca não paga de novo
  if atual.player_id is not null and atual.prox > hoje then
    prox_dia := atual.prox;
  else
    pago := o.valor; prox_dia := (hoje + interval '1 month')::date;
    update players set money = money + pago where id = me.id;
  end if;
  insert into patrocinios (player_id, world_id, marca, serie, valor, prox, total) values (me.id, me.world_id, o.marca, s, o.valor, prox_dia, pago)
  on conflict (player_id) do update set marca = excluded.marca, serie = excluded.serie, valor = excluded.valor, prox = excluded.prox, total = patrocinios.total + excluded.total;
  return jsonb_build_object('pago', pago, 'prox', prox_dia);
end $$;

create or replace function patrocinio_encerrar() returns void
language sql security definer set search_path = public as $$
  update patrocinios set marca = null where player_id = my_player_id()
$$;

-- o mês virou no jogo: paga (ou encerra, se o jogador mudou de série)
create or replace function patrocinio_pagar() returns trigger
language plpgsql security definer set search_path = public as $$
declare p patrocinios; d date;
begin
  for p in select * from patrocinios where world_id = new.id and marca is not null and prox <= new.game_date for update loop
    if patrocinio_serie(p.player_id) is distinct from p.serie then
      update patrocinios set marca = null where player_id = p.player_id;
      insert into day_news (player_id, day, kind, title, body) values (p.player_id, new.game_date, 'patrocinio', 'Contrato com a ' || p.marca || ' encerrado',
        'Você mudou de divisão. Veja as novas propostas em Meu jogador.');
    else
      d := p.prox;
      while d <= new.game_date loop
        update players set money = money + p.valor where id = p.player_id;
        update patrocinios set total = total + p.valor where player_id = p.player_id;
        d := (d + interval '1 month')::date;
      end loop;
      update patrocinios set prox = d where player_id = p.player_id;
      insert into day_news (player_id, day, kind, title, body) values (p.player_id, new.game_date, 'patrocinio', 'Patrocínio da ' || p.marca || ' na conta', brl(p.valor) || ' caíram no seu ClubBank.');
    end if;
  end loop;
  return null;
end $$;
drop trigger if exists patrocinio_pagar on worlds;
create trigger patrocinio_pagar after update of game_date on worlds for each row when (new.game_date > old.game_date) execute function patrocinio_pagar();

revoke execute on function patrocinio_pagar(), patrocinio_serie(uuid) from public, anon, authenticated;
revoke execute on function patrocinio_status(), patrocinio_assinar(text), patrocinio_encerrar() from public, anon;
grant execute on function patrocinio_status(), patrocinio_assinar(text), patrocinio_encerrar() to authenticated;

commit;
