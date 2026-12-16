-- Garagem: cada casa tem um número de vagas (casa melhor = garagem maior e mais bonita).
-- Carro e moto ocupam vaga; bicicleta e patinete cabem em qualquer canto.
-- A garagem que vale é a da casa onde você mora (a escolhida; sem escolha, a melhor que você tem).

create or replace function house_garage(p_house text) returns int
language sql immutable as $$
  select case p_house
    when 'kitnet' then 1 when 'loft' then 1 when 'apartamento' then 2 when 'sobrado' then 2
    when 'casa' then 3 when 'sitio' then 3 when 'casa_praia' then 4 when 'cobertura' then 4
    when 'fazenda' then 5 when 'mansao' then 6 when 'ilha' then 8 else 1 end
$$;

-- casa onde o jogador mora
create or replace function player_house(p_player uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.wardrobe->>'casa' from players p
      where p.id = p_player and exists (select 1 from player_items i where i.player_id = p.id and i.item_id = p.wardrobe->>'casa')),
    (select i.item_id from player_items i where i.player_id = p_player and shop_item(i.item_id)->>'kind' = 'casa'
      order by (shop_item(i.item_id)->>'price')::bigint desc limit 1))
$$;

create or replace function garage_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := my_player_id(); h text; used int;
begin
  if me is null then raise exception 'Crie seu personagem primeiro'; end if;
  h := player_house(me);
  select count(*) into used from player_items i where i.player_id = me and shop_item(i.item_id)->>'kind' = 'carro' and i.item_id not in ('bike', 'patinete');
  return jsonb_build_object('house', h, 'slots', house_garage(h), 'used', used,
    'table', (select jsonb_object_agg(x, house_garage(x)) from unnest(array['kitnet','loft','apartamento','sobrado','casa','sitio','casa_praia','cobertura','fazenda','mansao','ilha']) x));
end $$;

CREATE OR REPLACE FUNCTION public.buy_item(p_item text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me players; it jsonb; price bigint; vagas int; usadas int; antes bigint;
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  it := shop_item(p_item);
  if it is null then raise exception 'Item não existe'; end if;
  price := (it->>'price')::bigint;
  if price = 0 then raise exception 'Esse já é seu'; end if;
  if exists (select 1 from player_items where player_id = me.id and item_id = p_item) then raise exception 'Você já tem esse item'; end if;
  if me.money < price then raise exception 'Dinheiro insuficiente: faltam %', brl(price - me.money); end if;
  -- carro e moto precisam de vaga na garagem da sua casa
  if it->>'kind' = 'carro' and p_item not in ('bike', 'patinete') then
    vagas := house_garage(player_house(me.id));
    select count(*) into usadas from player_items i where i.player_id = me.id and shop_item(i.item_id)->>'kind' = 'carro' and i.item_id not in ('bike', 'patinete');
    if usadas >= vagas then
      raise exception 'Sua garagem está cheia (% de % vagas). Compre uma casa maior no ClubHome.', usadas, vagas;
    end if;
  end if;
  antes := coalesce((shop_item(player_house(me.id))->>'price')::bigint, 0);   -- preço da casa onde mora hoje
  update players set money = money - price,
         morale = least(100, morale + coalesce((it->>'morale')::int, 0)),
         popularity = least(100, popularity + coalesce((it->>'pop')::int, 0))
   where id = me.id;
  insert into player_items (player_id, item_id, price) values (me.id, p_item, price);
  if it->>'kind' = 'roupa' then
    update players set wardrobe = wardrobe || jsonb_build_object(it->>'occasion', p_item) where id = me.id;
  end if;
  -- casa nova e melhor que a atual: você já se muda pra ela (e a garagem nova vale na hora)
  if it->>'kind' = 'casa' and price > antes then
    update players set wardrobe = coalesce(wardrobe, '{}') || jsonb_build_object('casa', p_item) where id = me.id;
  end if;
  if (it->>'kind') in ('casa','carro') or coalesce((it->>'pop')::int, 0) >= 3 then
    perform channel_post(random_channel(), me.id, 'compra', me.nickname || ' comprou ' || lower(it->>'name') || '! A vida de boleiro tá diferente.');
  end if;
  return jsonb_build_object('money', me.money - price, 'item', it);
end $function$;
