-- =====================================================================
-- MUNDO ABERTO (a cidade pixel do amigo do João) ligado à carreira.
-- A cidade roda em public/mundo/index.html (dentro da tela Vida) e conversa com o site.
--  * mundo_status(): tudo que a cidade precisa (dinheiro, itens, roupa, carro, relações, manhã/noite)
--  * mundo_cassino(): as fichas do cassino da cidade SÃO o dinheiro do jogador
--  * mundo_treino(): treino de finalização (10 cobranças) vale XP como o treino da academia
--  * mundo_usar(): guarda o carro e os acessórios que você está usando
-- =====================================================================
begin;

create or replace function mundo_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; d date := sp_today(); c clubs; k contracts; net bigint; rounds int; trains int; lim int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into c from clubs where id = me.club_id;
  select * into k from contracts where player_id = me.id and status = 'ativo' order by ends_season desc limit 1;
  select coalesce(sum((data->>'delta')::bigint), 0), count(*) into net, rounds
    from life_log where player_id = me.id and day = d and slot = 'cassino' and action like 'mundo:%';
  select count(*) into trains from training_sessions where player_id = me.id and day = d;
  lim := case when me.club_id is null then 2 else trainings_limit(me.club_id) end;
  return jsonb_build_object(
    'day', d,
    'me', jsonb_build_object('id', me.id, 'nickname', me.nickname, 'appearance', me.appearance, 'wardrobe', coalesce(me.wardrobe, '{}'),
      'money', me.money, 'condition', me.condition, 'morale', me.morale, 'popularity', me.popularity,
      'level', me.level, 'xp', me.xp, 'overall', me.overall, 'career', me.career, 'position', me.position),
    'club', case when c.id is null then null else jsonb_build_object('name', c.name, 'short', c.short_name, 'tag', c.tag, 'colors', c.colors) end,
    'contract', case when k.id is null then null else jsonb_build_object('salary', k.salary, 'per_match', k.salary / 10, 'ends_season', k.ends_season) end,
    'catalogo', shop_catalog(),
    'items', (select coalesce(jsonb_agg(item_id), '[]') from player_items where player_id = me.id),
    'manha', (select jsonb_build_object('action', action, 'data', data) from life_log where player_id = me.id and day = d and slot = 'manha' limit 1),
    'noite', (select jsonb_build_object('action', action, 'data', data) from life_log where player_id = me.id and day = d and slot = 'noite' limit 1),
    'match_soon', match_soon(me.club_id),
    'relations', (select coalesce(jsonb_object_agg(kind, value), '{}') from player_relations where player_id = me.id),
    'cassino', jsonb_build_object('net', net, 'rounds', rounds, 'max_rounds', 150, 'max_win', 100000),
    'treino', jsonb_build_object('today', trains, 'limit', lim),
    'amigos', (select coalesce(jsonb_agg(nickname order by popularity desc), '[]') from players where world_id = me.world_id and user_id is not null and id <> me.id),
    'log', (select coalesce(jsonb_agg(x order by x.id desc), '[]') from (select id, kind, delta, reason, created_at from relation_log where player_id = me.id order by id desc limit 12) x),
    'extrato', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
        (select 'compra' as kind, shop_item(item_id)->>'name' as label, -price as value, created_at as at
           from player_items where player_id = me.id and price > 0 order by created_at desc limit 15)
        union all
        (select 'cassino', case when action like 'mundo:%' then initcap(substr(action, 7)) else initcap(action) end,
                coalesce((data->>'delta')::bigint, (data->>'win')::bigint - (data->>'bet')::bigint, 0), created_at
           from life_log where player_id = me.id and slot = 'cassino' order by created_at desc limit 15)
      ) x)
  );
end $$;

-- Cassino da cidade: o jogo manda quanto as fichas mudaram; o banco confere e mexe no dinheiro.
-- Só vale numa noite de cassino. Até 150 rodadas e no máximo R$ 100 mil de lucro por noite.
create or replace function mundo_cassino(p_game text, p_delta bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; d date := sp_today(); net bigint; rounds int; delta bigint := coalesce(p_delta, 0); msgs text[] := '{}';
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  if p_game not in ('poker','blackjack','slots') then raise exception 'Jogo inválido'; end if;
  if not exists (select 1 from life_log where player_id = me.id and day = d and slot = 'noite' and action = 'cassino') then
    raise exception 'O cassino é a sua noite: entre nele à noite primeiro';
  end if;
  select coalesce(sum((data->>'delta')::bigint), 0), count(*) into net, rounds
    from life_log where player_id = me.id and day = d and slot = 'cassino' and action like 'mundo:%';
  if rounds >= 150 then raise exception 'O gerente do cassino pediu pra você ir pra casa (limite da noite)'; end if;
  delta := greatest(delta, -me.money);                 -- não perde o que não tem
  delta := least(delta, greatest(0, 100000 - net));    -- lucro máximo da noite
  if delta = 0 and coalesce(p_delta, 0) = 0 then
    return jsonb_build_object('money', me.money, 'delta', 0, 'msgs', '[]'::jsonb);
  end if;
  update players set money = money + delta where id = me.id;
  insert into life_log (player_id, day, slot, action, data) values (me.id, d, 'cassino', 'mundo:' || p_game, jsonb_build_object('delta', delta));
  -- relações: noite grande no cassino vira assunto
  if delta >= 20000 and not exists (select 1 from life_log where player_id = me.id and day = d and slot = 'cassino' and action like 'mundo:%' and (data->>'delta')::bigint >= 20000 and id <> currval(pg_get_serial_sequence('life_log', 'id'))) then
    perform channel_post('cazetv', me.id, 'cassino', me.nickname || ' quebrou a banca no ' || case p_game when 'poker' then 'pôquer' when 'blackjack' then 'blackjack' else 'caça-níquel' end || '! Saiu do cassino com ' || brl(delta) || ' a mais.');
    perform rel_add(me.id, 'imprensa', 1, 'Ganhou alto no cassino');
    perform rel_add(me.id, 'diretoria', -2, 'Cassino virou notícia');
    msgs := msgs || 'Virou notícia na Cazé TV'::text;
  elsif delta <= -10000 and not exists (select 1 from life_log where player_id = me.id and day = d and slot = 'cassino' and action like 'mundo:%' and (data->>'delta')::bigint <= -10000 and id <> currval(pg_get_serial_sequence('life_log', 'id'))) then
    update players set morale = greatest(0, morale - 3) where id = me.id;
    perform rel_add(me.id, 'diretoria', -1, 'Perdeu alto no cassino');
    msgs := msgs || 'Moral -3 (perdeu alto)'::text;
  end if;
  return jsonb_build_object('money', me.money + delta, 'delta', delta, 'clamped', delta <> coalesce(p_delta, 0), 'msgs', to_jsonb(msgs));
end $$;

-- Treino de finalização da cidade (10 cobranças: pênaltis e faltas). Conta no limite de treinos do dia.
create or replace function mundo_treino(p_gols int, p_pontos int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; today int; lim int; lvl int; xp int; g int := greatest(0, least(10, coalesce(p_gols, 0)));
        pts int := greatest(0, least(5000, coalesce(p_pontos, 0))); res jsonb;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  if me.career = 'treinador' then raise exception 'Treinador não bate pênalti: ele comanda o treino'; end if;
  lim := case when me.club_id is null then 2 else trainings_limit(me.club_id) end;
  lvl := case when me.club_id is null then 1 else facility_level(me.club_id, 'academia') end;
  select count(*) into today from training_sessions where player_id = me.id and day = sp_today();
  if today >= lim then raise exception 'Você já treinou % vezes hoje. Passe o dia para treinar de novo.', lim; end if;
  xp := round((10 + g * 3 + least(10, pts / 250)) * (1 + (lvl - 1) * 0.1));
  insert into training_sessions (player_id, kind, attempts, successes, score, xp) values (me.id, 'finalizacao', 10, g, least(500, pts / 10), xp);
  update players set condition = greatest(0, condition - 4) where id = me.id;
  if g >= 7 then perform rel_add(me.id, 'tecnico', 1, 'Caprichou na finalização'); end if;
  res := grant_xp(me.id, xp, 'treino_finalizacao');
  return res || jsonb_build_object('xp_gained', xp, 'left_today', lim - today - 1);
end $$;

-- O que você está usando na cidade: carro (wardrobe.veiculo), casa onde mora (wardrobe.casa) e acessórios (wardrobe.acessorios = 'oculos,cordao')
create or replace function mundo_usar(p_kind text, p_value text) returns void
language plpgsql security definer set search_path = public as $$
declare me players; it jsonb; v text; ok text[] := '{}';
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  if p_kind = 'veiculo' then
    if p_value is not null and p_value <> '' then
      it := shop_item(p_value);
      if it is null or it->>'kind' <> 'carro' then raise exception 'Veículo inválido'; end if;
      if not exists (select 1 from player_items where player_id = me.id and item_id = p_value) then raise exception 'Compre esse veículo primeiro'; end if;
    end if;
    update players set wardrobe = coalesce(wardrobe, '{}') || jsonb_build_object('veiculo', coalesce(p_value, '')) where id = me.id;
  elsif p_kind = 'casa' then
    it := shop_item(p_value);
    if it is null or it->>'kind' <> 'casa' then raise exception 'Casa inválida'; end if;
    if not exists (select 1 from player_items where player_id = me.id and item_id = p_value) then raise exception 'Compre essa casa primeiro'; end if;
    update players set wardrobe = coalesce(wardrobe, '{}') || jsonb_build_object('casa', p_value) where id = me.id;
  elsif p_kind = 'acessorios' then
    foreach v in array string_to_array(coalesce(p_value, ''), ',') loop
      it := shop_item(v);
      if it is not null and it->>'kind' = 'luxo' and exists (select 1 from player_items where player_id = me.id and item_id = v) then ok := ok || v; end if;
    end loop;
    update players set wardrobe = coalesce(wardrobe, '{}') || jsonb_build_object('acessorios', array_to_string(ok, ',')) where id = me.id;
  else
    raise exception 'Tipo inválido';
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['mundo_status()','mundo_cassino(text,bigint)','mundo_treino(integer,integer)','mundo_usar(text,text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
