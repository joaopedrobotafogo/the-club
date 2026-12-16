begin;
-- Horário do jogo sorteado de verdade, emissora sorteada (não só Cazé TV) e catálogo da loja ampliado.

-- ------------------------------------------------------------ HORÁRIO
-- qualquer dia pode ter jogo de manhã, de tarde ou de noite
create or replace function kick_time(p_day date) returns timestamptz language sql volatile as $$
  select (p_day + (array[time '11:00', time '13:30', time '15:00', time '16:00', time '17:00', time '18:30', time '19:00', time '20:00', time '21:30'])
                  [1 + floor(random() * 9)::int]) at time zone 'America/Sao_Paulo'
$$;
-- os jogos que ainda não começaram ganham hora nova, no MESMO dia
update matches set scheduled_at = kick_time(match_day(scheduled_at)) where status = 'agendada' and scheduled_at is not null;

-- ------------------------------------------------------------ EMISSORA
create or replace function random_channel() returns text language sql volatile as $$
  select (array['cazetv', 'donos', 'ge', 'espn'])[1 + floor(random() * 4)::int]
$$;
revoke execute on function random_channel() from public, anon, authenticated;

create or replace function match_fut(m matches) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ck text; cn text; maxr int; imp text := 'liga'; atmo text := 'liga'; trophy boolean := false; tv text;
        hr int; tod text; serie text; derby boolean;
begin
  select kind, name into ck, cn from competitions where id = m.competition_id;
  serie := upper(substring(coalesce(cn, '') from '(?i)s[ée]rie\s+([a-d])'));
  select count(*) = 2 into derby from clubs where id in (m.home_club_id, m.away_club_id) and kind = 'usuario';
  if ck is null or ck = 'amistoso' then imp := 'amistoso'; atmo := 'amistoso';
  else
    if ck = 'liga' then
      select max(round) into maxr from matches where competition_id = m.competition_id;
      if m.round = maxr then atmo := 'final'; end if;    -- última rodada da liga: clima de decisão
    elsif m.stage = 'f' and m.leg is null then imp := 'final'; atmo := 'final'; trophy := true;   -- final única
    elsif m.stage in ('f', 'sf') then atmo := 'final';  -- decisão de ida e volta: estádio de final
    end if;
  end if;
  if derby and atmo = 'liga' then atmo := 'final'; end if;  -- clássico dos amigos: estádio de decisão
  -- luz do jogo: vem só da hora marcada (a mesma que aparece no calendário)
  hr := extract(hour from coalesce(m.scheduled_at, now()) at time zone 'America/Sao_Paulo');
  tod := case when hr >= 18 or hr < 5 then 'noite' when hr < 15 then 'dia' else 'tarde' end;
  -- emissora: sorteada por jogo, com a mesma chance para as quatro (o mesmo jogo fica sempre na mesma)
  tv := (array['cazetv', 'donos', 'ge', 'espn'])[1 + mod(abs(hashtext('tv:' || m.id::text)::bigint), 4)::int];
  return jsonb_build_object('tod', tod, 'imp', imp, 'atmo', atmo, 'trophy', trophy, 'tv', tv, 'serie', coalesce(serie, 'A'),
    'style', jsonb_build_object('home', side_style(m.id, m.home_club_id), 'away', side_style(m.id, m.away_club_id)),
    'coach', jsonb_build_object('home', human_coach_of(m.home_club_id) is not null, 'away', human_coach_of(m.away_club_id) is not null));
end $$;

create or replace function buy_item(p_item text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; it jsonb; price bigint;
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  it := shop_item(p_item);
  if it is null then raise exception 'Item não existe'; end if;
  price := (it->>'price')::bigint;
  if price = 0 then raise exception 'Esse já é seu'; end if;
  if exists (select 1 from player_items where player_id = me.id and item_id = p_item) then raise exception 'Você já tem esse item'; end if;
  if me.money < price then raise exception 'Dinheiro insuficiente: faltam %', brl(price - me.money); end if;
  update players set money = money - price,
         morale = least(100, morale + coalesce((it->>'morale')::int, 0)),
         popularity = least(100, popularity + coalesce((it->>'pop')::int, 0))
   where id = me.id;
  insert into player_items (player_id, item_id, price) values (me.id, p_item, price);
  if it->>'kind' = 'roupa' then
    update players set wardrobe = wardrobe || jsonb_build_object(it->>'occasion', p_item) where id = me.id;
  end if;
  if (it->>'kind') in ('casa','carro') or coalesce((it->>'pop')::int, 0) >= 3 then
    perform channel_post(random_channel(), me.id, 'compra', me.nickname || ' comprou ' || lower(it->>'name') || '! A vida de boleiro tá diferente.');
  end if;
  return jsonb_build_object('money', me.money - price, 'item', it);
end $$;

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
    perform channel_post(random_channel(), me.id, 'cassino', me.nickname || ' quebrou a banca no ' || case p_game when 'poker' then 'pôquer' when 'blackjack' then 'blackjack' else 'caça-níquel' end || '! Saiu do cassino com ' || brl(delta) || ' a mais.');
    perform rel_add(me.id, 'imprensa', 1, 'Ganhou alto no cassino');
    perform rel_add(me.id, 'diretoria', -2, 'Cassino virou notícia');
    msgs := msgs || 'Virou notícia na TV'::text;
  elsif delta <= -10000 and not exists (select 1 from life_log where player_id = me.id and day = d and slot = 'cassino' and action like 'mundo:%' and (data->>'delta')::bigint <= -10000 and id <> currval(pg_get_serial_sequence('life_log', 'id'))) then
    update players set morale = greatest(0, morale - 3) where id = me.id;
    perform rel_add(me.id, 'diretoria', -1, 'Perdeu alto no cassino');
    msgs := msgs || 'Moral -3 (perdeu alto)'::text;
  end if;
  return jsonb_build_object('money', me.money + delta, 'delta', delta, 'clamped', delta <> coalesce(p_delta, 0), 'msgs', to_jsonb(msgs));
end $$;

-- ------------------------------------------------------------ LOJA (32 itens de antes + 50 novos)
create or replace function shop_catalog() returns jsonb language sql immutable as $$ select '[
 {"id":"terno_cinza","kind":"roupa","occasion":"social","name":"Terno cinza","price":0,"morale":0},
 {"id":"terno_preto","kind":"roupa","occasion":"social","name":"Terno preto slim","price":1500,"morale":2},
 {"id":"terno_azul","kind":"roupa","occasion":"social","name":"Terno azul-marinho","price":2800,"morale":3},
 {"id":"terno_branco","kind":"roupa","occasion":"social","name":"Terno branco de gala","price":9000,"morale":5,"pop":2},
 {"id":"camiseta","kind":"roupa","occasion":"festa","name":"Camiseta básica","price":0,"morale":0},
 {"id":"florida","kind":"roupa","occasion":"festa","name":"Camisa florida","price":450,"morale":2},
 {"id":"jaqueta","kind":"roupa","occasion":"festa","name":"Jaqueta de couro","price":2200,"morale":3},
 {"id":"grife","kind":"roupa","occasion":"festa","name":"Look de grife","price":12000,"morale":5,"pop":3},
 {"id":"regata","kind":"roupa","occasion":"praia","name":"Regata e bermuda","price":0,"morale":0},
 {"id":"sunga","kind":"roupa","occasion":"praia","name":"Sunga e boné","price":300,"morale":2},
 {"id":"praia_grife","kind":"roupa","occasion":"praia","name":"Kit praia de grife","price":3500,"morale":3,"pop":1},
 {"id":"blazer","kind":"roupa","occasion":"cassino","name":"Blazer simples","price":0,"morale":0},
 {"id":"smoking","kind":"roupa","occasion":"cassino","name":"Smoking","price":6000,"morale":4},
 {"id":"smoking_ouro","kind":"roupa","occasion":"cassino","name":"Smoking dourado","price":20000,"morale":6,"pop":3},
 {"id":"agasalho","kind":"roupa","occasion":"treino","name":"Agasalho do clube","price":0,"morale":0},
 {"id":"agasalho_premium","kind":"roupa","occasion":"treino","name":"Agasalho premium","price":900,"morale":2},
 {"id":"kitnet","kind":"casa","name":"Kitnet","price":15000,"morale":6,"tier":1},
 {"id":"apartamento","kind":"casa","name":"Apartamento","price":90000,"morale":8,"tier":2},
 {"id":"casa","kind":"casa","name":"Casa com quintal","price":320000,"morale":10,"tier":3},
 {"id":"casa_praia","kind":"casa","name":"Casa na praia","price":950000,"morale":12,"tier":4,"pop":2},
 {"id":"mansao","kind":"casa","name":"Mansão","price":3200000,"morale":16,"tier":5,"pop":5},
 {"id":"bike","kind":"carro","name":"Bicicleta","price":900,"morale":2,"tier":1},
 {"id":"moto","kind":"carro","name":"Moto 160","price":14000,"morale":4,"tier":2},
 {"id":"popular","kind":"carro","name":"Carro popular","price":38000,"morale":5,"tier":3},
 {"id":"seda","kind":"carro","name":"Sedã","price":140000,"morale":7,"tier":4},
 {"id":"suv","kind":"carro","name":"SUV","price":380000,"morale":9,"tier":5,"pop":1},
 {"id":"esportivo","kind":"carro","name":"Esportivo","price":1600000,"morale":12,"tier":6,"pop":3},
 {"id":"importado","kind":"carro","name":"Importado de luxo","price":4200000,"morale":15,"tier":7,"pop":5},
 {"id":"oculos","kind":"luxo","name":"Óculos escuros","price":1200,"morale":2,"pop":1},
 {"id":"cordao","kind":"luxo","name":"Cordão de ouro","price":4500,"morale":3,"pop":2},
 {"id":"relogio","kind":"luxo","name":"Relógio de luxo","price":28000,"morale":5,"pop":3},
 {"id":"fone","kind":"luxo","name":"Fone de jogador","price":2500,"morale":2,"pop":1},
 {"id":"terno_vinho","kind":"roupa","occasion":"social","name":"Terno vinho","price":3800,"morale":3},
 {"id":"terno_bege","kind":"roupa","occasion":"social","name":"Terno bege de verão","price":4200,"morale":3},
 {"id":"terno_verde","kind":"roupa","occasion":"social","name":"Terno verde-garrafa","price":6500,"morale":4,"pop":1},
 {"id":"terno_risca","kind":"roupa","occasion":"social","name":"Terno risca de giz","price":15000,"morale":6,"pop":2},
 {"id":"polo","kind":"roupa","occasion":"festa","name":"Polo e calça cáqui","price":380,"morale":1},
 {"id":"moletom","kind":"roupa","occasion":"festa","name":"Moletom cinza","price":650,"morale":2},
 {"id":"jaqueta_jeans","kind":"roupa","occasion":"festa","name":"Jaqueta jeans","price":1300,"morale":2},
 {"id":"linho","kind":"roupa","occasion":"festa","name":"Camisa de linho","price":1800,"morale":2},
 {"id":"jaqueta_college","kind":"roupa","occasion":"festa","name":"Jaqueta college","price":3200,"morale":3,"pop":1},
 {"id":"streetwear","kind":"roupa","occasion":"festa","name":"Kit streetwear","price":6500,"morale":4,"pop":2},
 {"id":"regata_brasil","kind":"roupa","occasion":"praia","name":"Regata do Brasil","price":500,"morale":2},
 {"id":"surfista","kind":"roupa","occasion":"praia","name":"Kit surfista","price":700,"morale":2},
 {"id":"tropical","kind":"roupa","occasion":"praia","name":"Kit tropical com chapéu","price":1600,"morale":3},
 {"id":"smoking_vinho","kind":"roupa","occasion":"cassino","name":"Smoking vinho","price":8000,"morale":4,"pop":1},
 {"id":"smoking_branco","kind":"roupa","occasion":"cassino","name":"Smoking branco","price":11000,"morale":5,"pop":1},
 {"id":"smoking_veludo","kind":"roupa","occasion":"cassino","name":"Smoking de veludo azul","price":35000,"morale":7,"pop":4},
 {"id":"regata_treino","kind":"roupa","occasion":"treino","name":"Regata de treino","price":450,"morale":1},
 {"id":"corta_vento","kind":"roupa","occasion":"treino","name":"Corta-vento do clube","price":1400,"morale":2},
 {"id":"loft","kind":"casa","name":"Loft industrial","price":55000,"morale":7,"tier":1},
 {"id":"sobrado","kind":"casa","name":"Sobrado","price":210000,"morale":9,"tier":2},
 {"id":"sitio","kind":"casa","name":"Sítio com açude","price":580000,"morale":11,"tier":3},
 {"id":"cobertura","kind":"casa","name":"Cobertura com piscina","price":1700000,"morale":14,"tier":4,"pop":3},
 {"id":"fazenda","kind":"casa","name":"Fazenda","price":2400000,"morale":15,"tier":4,"pop":3},
 {"id":"ilha","kind":"casa","name":"Ilha particular","price":15000000,"morale":25,"tier":6,"pop":12},
 {"id":"patinete","kind":"carro","name":"Patinete elétrico","price":2800,"morale":2,"tier":1},
 {"id":"fusca","kind":"carro","name":"Fusca clássico","price":28000,"morale":5,"tier":2},
 {"id":"hatch","kind":"carro","name":"Hatch turbo","price":75000,"morale":6,"tier":3},
 {"id":"moto_esportiva","kind":"carro","name":"Moto esportiva","price":85000,"morale":7,"tier":3,"pop":1},
 {"id":"picape","kind":"carro","name":"Picape 4x4","price":240000,"morale":8,"tier":4},
 {"id":"jipe","kind":"carro","name":"Jipe de trilha","price":310000,"morale":8,"tier":4,"pop":1},
 {"id":"conversivel","kind":"carro","name":"Conversível","price":720000,"morale":10,"tier":5,"pop":2},
 {"id":"eletrico","kind":"carro","name":"Elétrico de luxo","price":900000,"morale":10,"tier":5,"pop":2},
 {"id":"blindado","kind":"carro","name":"Blindado preto","price":2400000,"morale":13,"tier":6,"pop":4},
 {"id":"hipercarro","kind":"carro","name":"Hipercarro","price":12000000,"morale":20,"tier":8,"pop":9},
 {"id":"bone_grife","kind":"luxo","name":"Boné de grife","price":1500,"morale":2,"pop":1},
 {"id":"mochila","kind":"luxo","name":"Mochila de couro","price":3800,"morale":2,"pop":1},
 {"id":"pulseira","kind":"luxo","name":"Pulseira de ouro","price":8000,"morale":3,"pop":2},
 {"id":"oculos_ouro","kind":"luxo","name":"Óculos com armação de ouro","price":9000,"morale":3,"pop":2},
 {"id":"brinco","kind":"luxo","name":"Brinco de diamante","price":18000,"morale":4,"pop":2},
 {"id":"corrente_prata","kind":"luxo","name":"Corrente cravejada","price":55000,"morale":6,"pop":4},
 {"id":"relogio_diamante","kind":"luxo","name":"Relógio de diamantes","price":180000,"morale":8,"pop":6},
 {"id":"videogame","kind":"luxo","name":"Videogame e TV gamer","price":6500,"morale":4},
 {"id":"cachorro","kind":"luxo","name":"Cachorro caramelo","price":1200,"morale":6,"pop":1},
 {"id":"sinuca","kind":"luxo","name":"Mesa de sinuca","price":14000,"morale":4},
 {"id":"adega","kind":"luxo","name":"Adega climatizada","price":32000,"morale":4,"pop":1},
 {"id":"jetski","kind":"luxo","name":"Jet ski","price":95000,"morale":7,"pop":2},
 {"id":"lancha","kind":"luxo","name":"Lancha","price":650000,"morale":10,"pop":4},
 {"id":"helicoptero","kind":"luxo","name":"Helicóptero","price":6800000,"morale":16,"pop":8},
 {"id":"iate","kind":"luxo","name":"Iate","price":18000000,"morale":22,"pop":12},
 {"id":"jatinho","kind":"luxo","name":"Jatinho particular","price":35000000,"morale":28,"pop":15}
]'::jsonb $$;
commit;
