-- ============================================================
-- THE CLUB — CARREIRA E VIDA (12/12)
-- Jogador ou treinador, dinheiro, salários, valor de mercado, compras, guarda-roupa,
-- relações (-100 a +100), CT com níveis (+ ala médica), imprensa do presidente
-- (campanhas e patrocínio), vida fora de campo (futevôlei, chegar cedo, festa, cassino)
-- e rede social (Resenha) com os perfis das emissoras.
-- ============================================================
begin;

-- ------------------------------------------------------------ COLUNAS NOVAS
alter table players add column if not exists career text not null default 'jogador';
alter table players drop constraint if exists players_career_check;
alter table players add constraint players_career_check check (career in ('jogador','treinador'));
alter table players drop constraint if exists players_age_check;
alter table players add constraint players_age_check check (age between 15 and 80);   -- treinador pode ser mais velho
alter table players add column if not exists money bigint not null default 0;
alter table players add column if not exists wardrobe jsonb not null default '{}';

alter table clubs add column if not exists match_roles jsonb not null default '{}';   -- {craque, falta, penalti, escanteio, funcoes:{id:funcao}}
alter table clubs add column if not exists season_goal jsonb;                          -- {pos, label, season}
alter table clubs add column if not exists sponsor jsonb;                              -- {name, per_round, color}
alter table clubs add column if not exists hype int not null default 0;                -- torcida empolgada para o próximo jogo em casa
alter table clubs add column if not exists cheap_tickets boolean not null default false;

-- dinheiro inicial de quem já existe
update players set money = 2000 where user_id is not null and money = 0;

-- ------------------------------------------------------------ AJUDANTES DE TEMPO
create or replace function sp_today() returns date language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create or replace function brl(p bigint) returns text language sql immutable as $$
  select 'R$ ' || replace(to_char(p, 'FM999G999G999G990'), ',', '.')
$$;

-- ------------------------------------------------------------ RELAÇÕES (-100 a +100)
create table if not exists player_relations (
  player_id uuid not null references players(id) on delete cascade,
  kind text not null check (kind in ('tecnico','diretoria','elenco','torcida','imprensa')),
  value int not null default 0 check (value between -100 and 100),
  updated_at timestamptz not null default now(),
  primary key (player_id, kind)
);

create table if not exists relation_log (
  id bigserial primary key,
  player_id uuid not null references players(id) on delete cascade,
  kind text not null,
  delta int not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists relation_log_player on relation_log (player_id, id desc);

create or replace function rel_add(p_player uuid, p_kind text, p_delta int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_player is null or p_delta = 0 then return; end if;
  if not exists (select 1 from players where id = p_player and user_id is not null) then return; end if;   -- só humanos
  insert into player_relations (player_id, kind, value) values (p_player, p_kind, greatest(-100, least(100, p_delta)))
  on conflict (player_id, kind) do update set value = greatest(-100, least(100, player_relations.value + p_delta)), updated_at = now();
  insert into relation_log (player_id, kind, delta, reason) values (p_player, p_kind, p_delta, p_reason);
end $$;

create or replace function rel_get(p_player uuid, p_kind text) returns int language sql stable as $$
  select coalesce((select value from player_relations where player_id = p_player and kind = p_kind), 0)
$$;

-- trocou de clube: técnico, diretoria e elenco começam do zero
create or replace function players_club_changed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and new.club_id is distinct from old.club_id then
    update player_relations set value = 0, updated_at = now() where player_id = new.id and kind in ('tecnico','diretoria','elenco');
  end if;
  return new;
end $$;
drop trigger if exists players_club_changed on players;
create trigger players_club_changed after update of club_id on players for each row execute function players_club_changed();

-- ------------------------------------------------------------ VALOR DE MERCADO E OVERALL DO TREINADOR
-- Humano começa valendo "1 salgado e 1 Guaravita" (0) e, depois de subir de nível, a partir de R$ 10 mil.
create or replace function players_before_write() returns trigger
language plpgsql as $$
begin
  if new.career = 'treinador' then
    new.overall := greatest(1, least(99, round((coalesce((new.attrs->>'tatica')::numeric, 40) + coalesce((new.attrs->>'motivacao')::numeric, 40)
                   + coalesce((new.attrs->>'gestao')::numeric, 40) + coalesce((new.attrs->>'disciplina')::numeric, 40)
                   + coalesce((new.attrs->>'leitura')::numeric, 40)) / 5)))::int;
  else
    new.overall := calc_overall(new.position, new.attrs);
  end if;
  if new.user_id is not null then
    new.market_value := case when new.level <= 1 then 0
      else round(10000 * power(1.32, new.level - 2) * (1 + greatest(new.overall - 45, 0) / 18.0) * (1 + new.popularity / 120.0)) end;
  else
    new.market_value := round(power(greatest(new.overall - 30, 1), 2.6) * 180 * case when new.age <= 23 then 1.4 when new.age >= 31 then 0.6 else 1 end);
  end if;
  return new;
end $$;
drop trigger if exists players_before_write on players;
create trigger players_before_write before insert or update of attrs, position, age, level, popularity, career on players
  for each row execute function players_before_write();
update players set level = level where user_id is not null;

-- ------------------------------------------------------------ CT COM NÍVEIS
create table if not exists club_facilities (
  club_id uuid not null references clubs(id) on delete cascade,
  area text not null check (area in ('academia','ala_medica','vestiario','diretoria','imprensa')),
  level int not null default 1 check (level between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (club_id, area)
);

create or replace function start_facility_level(p_division uuid) returns int language sql stable as $$
  select coalesce((select case tier when 1 then 5 when 2 then 3 when 3 then 2 else 1 end from divisions where id = p_division), 1)
$$;

insert into club_facilities (club_id, area, level)
select c.id, a, start_facility_level(c.division_id) from clubs c cross join unnest(array['academia','ala_medica','vestiario','diretoria','imprensa']) a
on conflict do nothing;

create or replace function clubs_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into club_facilities (club_id, area, level)
  select new.id, a, start_facility_level(new.division_id) from unnest(array['academia','ala_medica','vestiario','diretoria','imprensa']) a
  on conflict do nothing;
  if new.kind = 'usuario' and new.season_goal is null then
    update clubs set season_goal = jsonb_build_object('season', (select number from seasons where id = (select current_season_id from worlds where id = new.world_id)),
                                                      'pos', 8, 'label', 'Ficar entre os 8') where id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists clubs_after_insert on clubs;
create trigger clubs_after_insert after insert on clubs for each row execute function clubs_after_insert();

create or replace function facility_level(p_club uuid, p_area text) returns int language sql stable as $$
  select coalesce((select level from club_facilities where club_id = p_club and area = p_area), 1)
$$;

create or replace function facility_cost(p_next int) returns bigint language sql immutable as $$
  select (100000 * p_next * p_next)::bigint
$$;

create or replace function upgrade_facility(p_area text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; c clubs; lvl int; cost bigint; nomes jsonb := '{"academia":"Academia","ala_medica":"Ala médica","vestiario":"Vestiário","diretoria":"Diretoria","imprensa":"Sala de imprensa"}';
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null then raise exception 'Você não está em um clube'; end if;
  if not has_club_role(me.club_id, array['presidente','diretor']) then raise exception 'Só o presidente ou o diretor melhoram o CT'; end if;
  if not nomes ? p_area then raise exception 'Área inválida'; end if;
  select * into c from clubs where id = me.club_id for update;
  lvl := facility_level(c.id, p_area);
  if lvl >= 5 then raise exception 'Essa área já está no nível máximo'; end if;
  cost := facility_cost(lvl + 1);
  if c.budget < cost then raise exception 'Caixa insuficiente: a obra custa %', brl(cost); end if;
  update clubs set budget = budget - cost where id = c.id;
  insert into club_facilities (club_id, area, level) values (c.id, p_area, lvl + 1)
  on conflict (club_id, area) do update set level = lvl + 1, updated_at = now();
  insert into finance_ledger (club_id, season_id, amount, kind, description)
  values (c.id, (select current_season_id from worlds where id = c.world_id), -cost, 'obra', (nomes->>p_area) || ' nível ' || (lvl + 1));
  insert into locker_messages (club_id, kind, body)
  values (c.id, 'diretoria', 'Obra entregue: ' || (nomes->>p_area) || ' agora é nível ' || (lvl + 1) || '!');
  perform log_history(c.id, me.id, 'obra', (nomes->>p_area) || ' subiu para o nível ' || (lvl + 1), jsonb_build_object('area', p_area, 'cost', cost));
  return jsonb_build_object('area', p_area, 'level', lvl + 1, 'budget', c.budget - cost);
end $$;

-- ------------------------------------------------------------ SALÁRIOS (decididos pelo treinador)
create or replace function club_payroll(p_club uuid) returns bigint language sql stable as $$
  select coalesce(sum(k.salary), 0)::bigint from contracts k join players p on p.id = k.player_id
   where k.club_id = p_club and k.status = 'ativo' and p.club_id = p_club
$$;

-- teto da folha mensal: o caixa precisa pagar 2 meses (a diretoria mais forte negocia melhor). Cada rodada paga 1/10 do salário mensal.
create or replace function payroll_cap(p_club uuid) returns bigint language sql stable as $$
  select greatest(
    round(greatest(c.budget, 0) / 2.0 * (1 + 0.08 * (facility_level(c.id, 'diretoria') - 1))),
    case coalesce((select code from divisions where id = c.division_id), 'D') when 'A' then 1500000 when 'B' then 450000 when 'C' then 160000 else 70000 end
  )::bigint from clubs c where c.id = p_club
$$;

create or replace function set_salary(p_player uuid, p_salary bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; p players; k contracts; cap bigint; pay bigint;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador decide os salários'; end if;
  select * into p from players where id = p_player and club_id = me.club_id;
  if p.id is null then raise exception 'Jogador não é do clube'; end if;
  if p_salary < 500 or p_salary > 5000000 then raise exception 'Salário entre R$ 500 e R$ 5 milhões'; end if;
  select * into k from contracts where player_id = p.id and status = 'ativo' and club_id = me.club_id;
  if k.id is null then
    insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
    values (p.id, me.club_id, 0, 300000, 1, 2) returning * into k;
  end if;
  cap := payroll_cap(me.club_id);
  pay := club_payroll(me.club_id) - k.salary + p_salary;
  if p_salary > k.salary and pay > cap then
    raise exception 'A folha passaria do teto de % por mês. Hoje ela é %.', brl(cap), brl(club_payroll(me.club_id));
  end if;
  update contracts set salary = p_salary where id = k.id;
  if p.id <> me.id then
    if p_salary >= k.salary * 1.2 then perform rel_add(p.id, 'tecnico', 6, 'Ganhou aumento');
    elsif p_salary < k.salary then perform rel_add(p.id, 'tecnico', -8, 'Teve o salário cortado'); end if;
  end if;
  insert into locker_messages (club_id, kind, body)
  values (me.club_id, 'treinador', 'Salário de ' || p.nickname || ' agora é ' || brl(p_salary) || ' por mês.');
  return jsonb_build_object('salary', p_salary, 'payroll', pay, 'cap', cap);
end $$;

-- ------------------------------------------------------------ CARGOS DE JOGO (treinador)
-- craque +5 de overall, capitão +2; batedores de falta, pênalti e escanteio; função de cada um
create or replace function role_bonus(p_player uuid) returns int language sql stable as $$
  select coalesce((select case when c.match_roles->>'craque' = p_player::text then 5 else 0 end
                     + case when exists (select 1 from club_roles r where r.club_id = c.id and r.role = 'capitao' and r.ended_at is null and r.player_id = p_player) then 2 else 0 end
                     from players p join clubs c on c.id = p.club_id where p.id = p_player), 0)
$$;

-- cargos que valem (os do treinador ou, sem escolha, os automáticos da IA)
create or replace function club_match_roles(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; ids uuid[];
begin
  select coalesce(match_roles, '{}') into r from clubs where id = p_club;
  select array_agg(id) into ids from players where club_id = p_club and career = 'jogador' and (injured_until is null or injured_until <= current_date);
  if ids is null then return r; end if;
  if not (r ? 'craque') or not ((r->>'craque')::uuid = any(ids)) then
    r := r || jsonb_build_object('craque', (select id from players where id = any(ids) order by overall desc limit 1));
  end if;
  if not (r ? 'falta') or not ((r->>'falta')::uuid = any(ids)) then
    r := r || jsonb_build_object('falta', (select id from players where id = any(ids) and position <> 'GOL'
                                             order by ((attrs->>'precisao')::int + (attrs->>'chute')::int) desc limit 1));
  end if;
  if not (r ? 'penalti') or not ((r->>'penalti')::uuid = any(ids)) then
    r := r || jsonb_build_object('penalti', (select id from players where id = any(ids) and position <> 'GOL'
                                               order by ((attrs->>'precisao')::int + (attrs->>'concentracao')::int) desc limit 1));
  end if;
  if not (r ? 'escanteio') or not ((r->>'escanteio')::uuid = any(ids)) then
    r := r || jsonb_build_object('escanteio', (select id from players where id = any(ids) and position <> 'GOL'
                                                 order by ((attrs->>'passe_longo')::int + (attrs->>'visao')::int) desc limit 1));
  end if;
  if not (r ? 'funcoes') then r := r || '{"funcoes":{}}'; end if;
  return r;
end $$;

create or replace function set_match_roles(p_roles jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; k text; v text; old jsonb; f jsonb := '{}';
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador define as funções do time'; end if;
  select coalesce(match_roles, '{}') into old from clubs where id = me.club_id;
  foreach k in array array['craque','falta','penalti','escanteio'] loop
    if p_roles ? k and nullif(p_roles->>k, '') is not null then
      if not exists (select 1 from players where id = (p_roles->>k)::uuid and club_id = me.club_id and career = 'jogador') then
        raise exception 'Jogador inválido para %', k;
      end if;
    end if;
  end loop;
  for k, v in select key, value from jsonb_each_text(coalesce(p_roles->'funcoes', '{}')) loop
    if v not in ('livre','finalizador','armador','ponta','marcador','muralha') then raise exception 'Função inválida: %', v; end if;
    if exists (select 1 from players where id = k::uuid and club_id = me.club_id) then f := f || jsonb_build_object(k, v); end if;
  end loop;
  update clubs set match_roles = jsonb_strip_nulls(jsonb_build_object(
      'craque', nullif(p_roles->>'craque', ''), 'falta', nullif(p_roles->>'falta', ''),
      'penalti', nullif(p_roles->>'penalti', ''), 'escanteio', nullif(p_roles->>'escanteio', ''), 'funcoes', f))
   where id = me.club_id;
  if nullif(p_roles->>'craque', '') is not null and p_roles->>'craque' is distinct from old->>'craque' then
    perform rel_add((p_roles->>'craque')::uuid, 'tecnico', 6, 'Virou o craque do time');
    insert into locker_messages (club_id, kind, body)
    select me.club_id, 'treinador', nickname || ' é o craque do time (+5 de overall nos jogos).' from players where id = (p_roles->>'craque')::uuid;
    if old ? 'craque' then perform rel_add((old->>'craque')::uuid, 'tecnico', -5, 'Perdeu o posto de craque'); end if;
  end if;
  return club_match_roles(me.club_id);
end $$;

-- ------------------------------------------------------------ META DA DIRETORIA
create or replace function set_season_goals(p_season uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select c.id, d.code, s.number,
           rank() over (partition by c.division_id order by c.reputation desc, c.fans desc) rk
      from clubs c join divisions d on d.id = c.division_id join seasons s on s.id = p_season
     where c.status = 'ativo'
  loop
    update clubs set season_goal = jsonb_build_object('season', r.number,
      'pos', case when r.rk <= 1 then 1 when r.rk <= 4 then 3 when r.rk <= 9 then 8 else 12 end,
      'label', case when r.rk <= 1 then case when r.code = 'A' then 'Ser campeão' else 'Ser campeão e subir' end
                    when r.rk <= 4 then case when r.code = 'A' then 'Ficar no G-3' else 'Subir de série (G-3)' end
                    when r.rk <= 9 then 'Ficar entre os 8'
                    else 'Não cair (até o 12º)' end)
     where id = r.id;
  end loop;
end $$;
select set_season_goals(current_season_id) from worlds;

-- ------------------------------------------------------------ COMPRAS E GUARDA-ROUPA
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
 {"id":"fone","kind":"luxo","name":"Fone de jogador","price":2500,"morale":2,"pop":1}
]'::jsonb $$;

create or replace function shop_item(p_id text) returns jsonb language sql immutable as $$
  select x from jsonb_array_elements(shop_catalog()) x where x->>'id' = p_id
$$;

create table if not exists player_items (
  player_id uuid not null references players(id) on delete cascade,
  item_id text not null,
  price bigint not null default 0,
  created_at timestamptz not null default now(),
  primary key (player_id, item_id)
);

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
    perform channel_post('cazetv', me.id, 'compra', me.nickname || ' comprou ' || lower(it->>'name') || '! A vida de boleiro tá diferente.');
  end if;
  return jsonb_build_object('money', me.money - price, 'item', it);
end $$;

create or replace function set_outfit(p_occasion text, p_item text) returns void
language plpgsql security definer set search_path = public as $$
declare me players; it jsonb;
begin
  select * into me from players where id = my_player_id();
  it := shop_item(p_item);
  if it is null or it->>'kind' <> 'roupa' or it->>'occasion' <> p_occasion then raise exception 'Roupa inválida'; end if;
  if (it->>'price')::int > 0 and not exists (select 1 from player_items where player_id = me.id and item_id = p_item) then
    raise exception 'Compre essa roupa primeiro';
  end if;
  update players set wardrobe = wardrobe || jsonb_build_object(p_occasion, p_item) where id = me.id;
end $$;

-- melhor casa (nível) do jogador: dorme melhor e recupera mais rápido
create or replace function house_tier(p_player uuid) returns int language sql stable as $$
  select coalesce(max((shop_item(item_id)->>'tier')::int), 0) from player_items where player_id = p_player and shop_item(item_id)->>'kind' = 'casa'
$$;

-- ------------------------------------------------------------ REDE SOCIAL (Resenha)
create table if not exists social_posts (
  id bigserial primary key,
  world_id uuid not null references worlds(id) on delete cascade,
  player_id uuid references players(id) on delete cascade,        -- autor humano (ou o citado, quando é da emissora)
  channel text check (channel in ('cazetv','donos','ge','espn')),  -- perfil da emissora
  tag text,                                                        -- balada, cassino, futevolei, partida, compra…
  caption text check (char_length(caption) <= 1000),
  media_path text,
  media_type text check (media_type in ('image','video')),
  created_at timestamptz not null default now()
);
create index if not exists social_posts_feed on social_posts (world_id, id desc);
create index if not exists social_posts_player on social_posts (player_id, id desc);

create table if not exists social_likes (
  post_id bigint not null references social_posts(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, player_id)
);

create table if not exists social_comments (
  id bigserial primary key,
  post_id bigint not null references social_posts(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create or replace function channel_post(p_channel text, p_player uuid, p_tag text, p_caption text) returns void
language sql security definer set search_path = public as $$
  insert into social_posts (world_id, player_id, channel, tag, caption) values (current_world_id(), p_player, p_channel, p_tag, p_caption)
$$;

create or replace function social_post(p_caption text, p_media_path text, p_media_type text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := my_player_id(); pid bigint;
begin
  if me is null then raise exception 'Crie seu personagem primeiro'; end if;
  if coalesce(trim(p_caption), '') = '' and p_media_path is null then raise exception 'Escreva algo ou envie uma foto/vídeo'; end if;
  if p_media_path is not null and split_part(p_media_path, '/', 1) <> me::text then raise exception 'Arquivo inválido'; end if;
  if (select count(*) from social_posts where player_id = me and channel is null and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'Calma! Espere um pouco antes de postar de novo';
  end if;
  insert into social_posts (world_id, player_id, caption, media_path, media_type)
  values (current_world_id(), me, nullif(trim(p_caption), ''), p_media_path, case when p_media_path is null then null else p_media_type end)
  returning id into pid;
  update players set popularity = least(100, popularity + 1)
   where id = me and (select count(*) from social_posts where player_id = me and channel is null and created_at > sp_today()) <= 2;
  return pid;
end $$;

create or replace function social_like(p_post bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := my_player_id();
begin
  if me is null then raise exception 'Crie seu personagem primeiro'; end if;
  if exists (select 1 from social_likes where post_id = p_post and player_id = me) then
    delete from social_likes where post_id = p_post and player_id = me; return false;
  end if;
  insert into social_likes (post_id, player_id) values (p_post, me); return true;
end $$;

create or replace function social_comment(p_post bigint, p_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := my_player_id(); cid bigint;
begin
  if me is null then raise exception 'Crie seu personagem primeiro'; end if;
  insert into social_comments (post_id, player_id, body) values (p_post, me, trim(p_body)) returning id into cid;
  return cid;
end $$;

create or replace function social_delete(p_post bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from social_posts where id = p_post and player_id = my_player_id() and channel is null;
end $$;

-- ------------------------------------------------------------ IMPRENSA DO PRESIDENTE: CAMPANHAS E PATROCÍNIO
create table if not exists club_actions (
  id bigserial primary key,
  club_id uuid not null references clubs(id) on delete cascade,
  kind text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists club_actions_club on club_actions (club_id, created_at desc);

create or replace function campaign_catalog() returns jsonb language sql immutable as $$ select '[
 {"id":"socio","name":"Sócio-torcedor","desc":"Programa de sócios: mais torcedores para sempre.","cost":60000,"level":1},
 {"id":"ingresso","name":"Ingresso a preço popular","desc":"Estádio cheio no próximo jogo em casa (bilheteria pela metade).","cost":0,"level":1},
 {"id":"redes","name":"Campanha nas redes","desc":"Vídeos do elenco nas redes: jogadores mais populares.","cost":30000,"level":2},
 {"id":"camisa","name":"Lançamento de camisa","desc":"Nova camisa nas lojas: vende bem se o time estiver em alta.","cost":50000,"level":3},
 {"id":"festa","name":"Festa da torcida","desc":"Festa antes do jogo: torcida pegando fogo no próximo jogo em casa.","cost":150000,"level":4},
 {"id":"tv","name":"Acordo de TV","desc":"Jogos do clube na TV aberta: dinheiro na hora.","cost":0,"level":5}
]'::jsonb $$;

create or replace function run_campaign(p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; c clubs; cp jsonb; lvl int; cost bigint; gain bigint := 0; txt text; v_won int; v_played int;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['presidente','diretor']) then raise exception 'Só o presidente ou o diretor fazem campanhas'; end if;
  select * into c from clubs where id = me.club_id for update;
  select x into cp from jsonb_array_elements(campaign_catalog()) x where x->>'id' = p_kind;
  if cp is null then raise exception 'Campanha inválida'; end if;
  lvl := facility_level(c.id, 'imprensa');
  if lvl < (cp->>'level')::int then raise exception 'Precisa da sala de imprensa nível %', cp->>'level'; end if;
  if exists (select 1 from club_actions where club_id = c.id and kind = 'campanha' and created_at > now() - interval '20 hours') then
    raise exception 'Uma campanha por dia. A próxima libera amanhã.';
  end if;
  cost := (cp->>'cost')::bigint;
  if c.budget < cost then raise exception 'Caixa insuficiente: custa %', brl(cost); end if;
  select coalesce(sum(e.won), 0), coalesce(sum(e.played), 0) into v_won, v_played from competition_entries e
    join competitions k on k.id = e.competition_id where e.club_id = c.id and k.season_id = (select current_season_id from worlds where id = c.world_id);
  case p_kind
    when 'socio' then update clubs set fans = round(fans * (1.06 + lvl * 0.01)) where id = c.id; txt := 'Programa de sócio-torcedor lançado: a torcida cresceu!';
    when 'ingresso' then update clubs set cheap_tickets = true, hype = least(40, hype + 12) where id = c.id; txt := 'Ingresso a preço popular: casa cheia no próximo jogo!';
    when 'redes' then update players set popularity = least(100, popularity + 3) where club_id = c.id; txt := 'Campanha nas redes no ar: o elenco está bombando!';
      perform rel_add(p.id, 'imprensa', 3, 'Campanha do clube nas redes') from players p where p.club_id = c.id and p.user_id is not null;
    when 'camisa' then gain := round((60000 + random() * 120000) * (0.6 + case when v_played > 0 then v_won::numeric / v_played else 0.4 end) * (1 + lvl * 0.15));
      txt := 'Camisa nova esgotando nas lojas: ' || brl(gain) || ' em vendas.';
    when 'festa' then update clubs set hype = least(40, hype + 25), morale = least(100, morale + 5) where id = c.id; txt := 'Festa da torcida marcada: o estádio vai pegar fogo!';
    when 'tv' then gain := round(250000 + random() * 250000); txt := 'Acordo de TV fechado: ' || brl(gain) || ' no caixa.';
  end case;
  update clubs set budget = budget - cost + gain where id = c.id;
  if cost > 0 then insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, (select current_season_id from worlds where id = c.world_id), -cost, 'campanha', cp->>'name'); end if;
  if gain > 0 then insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, (select current_season_id from worlds where id = c.world_id), gain, 'campanha', cp->>'name'); end if;
  insert into club_actions (club_id, kind, data) values (c.id, 'campanha', jsonb_build_object('id', p_kind, 'gain', gain, 'cost', cost));
  insert into locker_messages (club_id, kind, body) values (c.id, 'diretoria', txt);
  perform channel_post('ge', null, 'clube', c.name || ': ' || txt);
  return jsonb_build_object('text', txt, 'gain', gain, 'cost', cost);
end $$;

-- ofertas de patrocínio (fictícias), conforme a série e a sala de imprensa
create or replace function sponsor_offers(p_club uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (
    select cl.*, coalesce((select tier from divisions where id = cl.division_id), 4) tier, facility_level(cl.id, 'imprensa') lvl from clubs cl where cl.id = p_club
  ), base as (
    select * from (values
      ('Padaria Pão Quente', 4, 3000, '#c8742c'), ('Auto Peças Turbo', 4, 4200, '#d62828'), ('Açaí do Grau', 4, 3600, '#6a2c91'),
      ('Mercadinho Bom Preço', 4, 5000, '#2a9d52'), ('Ótica Visão de Jogo', 3, 9000, '#1d4ed8'), ('Construtora Alicerce', 3, 12000, '#f4a300'),
      ('Rede Farma+', 3, 14000, '#00a19a'), ('Banco Bola', 2, 40000, '#0a2a66'), ('Aérea Voa Alto', 2, 52000, '#e63946'),
      ('Telecom Sinal Cheio', 2, 60000, '#7b2cbf'), ('Energia Raio', 1, 180000, '#ffb703'), ('Fintech Pix na Rede', 1, 220000, '#00b4d8'),
      ('Montadora Arrancada', 1, 260000, '#111111')
    ) v(name, tier, per_round, color)
  )
  select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'per_round', round(b.per_round * 2.5 * (1 + (c.lvl - 1) * 0.12) * (0.8 + c.reputation / 125.0)), 'color', b.color)
                   order by b.per_round), '[]')
    from base b, c
   where b.tier >= c.tier - case when c.lvl >= 4 then 1 else 0 end and b.tier <= c.tier + 1
$$;

create or replace function set_sponsor(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; c clubs; o jsonb; fee bigint := 0;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['presidente','diretor']) then raise exception 'Só o presidente ou o diretor fecham patrocínio'; end if;
  select * into c from clubs where id = me.club_id for update;
  select x into o from jsonb_array_elements(sponsor_offers(c.id)) x where x->>'name' = p_name;
  if o is null then raise exception 'Proposta não disponível'; end if;
  if c.sponsor is not null then
    if exists (select 1 from club_actions where club_id = c.id and kind = 'patrocinio' and created_at > now() - interval '3 days') then
      raise exception 'O contrato atual é novo: só dá para trocar daqui a 3 dias';
    end if;
    fee := coalesce((c.sponsor->>'per_round')::bigint, 0) * 2;   -- multa: 2 rodadas do contrato atual
  end if;
  update clubs set sponsor = o, budget = budget - fee where id = c.id;
  update club_kits set design = design || jsonb_build_object('sponsor', o->>'name') where club_id = c.id and kind <> 'goleiro';
  update club_kits set design = design || jsonb_build_object('sponsor', o->>'name') where club_id = c.id and kind = 'goleiro';
  if fee > 0 then insert into finance_ledger (club_id, amount, kind, description) values (c.id, -fee, 'patrocinio', 'Multa de rescisão'); end if;
  insert into club_actions (club_id, kind, data) values (c.id, 'patrocinio', o);
  insert into locker_messages (club_id, kind, body) values (c.id, 'diretoria', 'Novo patrocinador master: ' || (o->>'name') || ' (' || brl((o->>'per_round')::bigint) || ' por rodada).');
  perform channel_post('espn', null, 'clube', c.name || ' fecha com ' || (o->>'name') || ' como patrocinador master.');
  return o;
end $$;

-- ------------------------------------------------------------ VIDA FORA DE CAMPO
create table if not exists life_log (
  id bigserial primary key,
  player_id uuid not null references players(id) on delete cascade,
  day date not null default sp_today(),
  slot text not null check (slot in ('manha','noite','cassino','medico')),
  action text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists life_log_player_day on life_log (player_id, day);

create table if not exists casino_hands (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  game text not null check (game in ('blackjack','poker')),
  bet bigint not null,
  state jsonb not null,
  status text not null default 'aberta' check (status in ('aberta','fechada')),
  payout bigint not null default 0,
  created_at timestamptz not null default now()
);

-- tem jogo do clube nas próximas 24 h?
create or replace function match_soon(p_club uuid) returns boolean language sql stable as $$
  select p_club is not null and exists (select 1 from matches where status in ('agendada','ao_vivo')
    and (home_club_id = p_club or away_club_id = p_club) and scheduled_at < now() + interval '24 hours')
$$;

-- chance de alguém descobrir (fama aumenta, imprensa do clube abafa)
create or replace function exposure_chance(p players, p_base numeric) returns numeric language sql stable as $$
  select clampn(p_base + p.popularity / 250.0 - (facility_level(p.club_id, 'imprensa') - 1) * 0.03, 0.05, 0.85)
$$;

create or replace function life_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; d date := sp_today();
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  return jsonb_build_object(
    'day', d,
    'manha', (select jsonb_build_object('action', action, 'data', data) from life_log where player_id = me.id and day = d and slot = 'manha' limit 1),
    'noite', (select jsonb_build_object('action', action, 'data', data) from life_log where player_id = me.id and day = d and slot = 'noite' limit 1),
    'medico', exists (select 1 from life_log where player_id = me.id and day = d and slot = 'medico'),
    'poker', (select count(*) from life_log where player_id = me.id and day = d and slot = 'cassino' and action = 'poker'),
    'blackjack', (select count(*) from life_log where player_id = me.id and day = d and slot = 'cassino' and action = 'blackjack'),
    'slots', (select count(*) from life_log where player_id = me.id and day = d and slot = 'cassino' and action = 'slots'),
    'open_hand', (select jsonb_build_object('id', id, 'game', game) from casino_hands where player_id = me.id and status = 'aberta' order by created_at desc limit 1),
    'money', me.money, 'condition', me.condition, 'morale', me.morale, 'popularity', me.popularity,
    'match_soon', match_soon(me.club_id),
    'relations', (select coalesce(jsonb_object_agg(kind, value), '{}') from player_relations where player_id = me.id),
    'log', (select coalesce(jsonb_agg(x order by x.id desc), '[]') from (select id, kind, delta, reason, created_at from relation_log where player_id = me.id order by id desc limit 12) x)
  );
end $$;

-- descoberto: notícia, post da emissora e relações
create or replace function got_caught(p players, p_tag text, p_title text, p_caption text, p_tec int, p_dir int, p_torc int) returns void
language plpgsql security definer set search_path = public as $$
declare ch text := case when random() < 0.5 then 'donos' else 'cazetv' end;
begin
  perform channel_post(ch, p.id, p_tag, p_caption);
  insert into news (world_id, club_id, player_id, kind, title, body) values (p.world_id, p.club_id, p.id, 'rumor', p_title, p_caption);
  perform rel_add(p.id, 'tecnico', p_tec, p_title);
  perform rel_add(p.id, 'diretoria', p_dir, p_title);
  perform rel_add(p.id, 'torcida', p_torc, p_title);
  perform rel_add(p.id, 'imprensa', 2, 'Virou assunto na imprensa');
  if p.club_id is not null then
    insert into locker_messages (club_id, kind, body) values (p.club_id, 'sistema', 'Saiu na imprensa: ' || p_title);
  end if;
end $$;

-- MANHÃ: futevôlei na praia (com Romário e Renato Gaúcho) ou chegar mais cedo no treino
create or replace function life_morning(p_action text, p_points int default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; d date := sp_today(); out jsonb := '{}'; pts int := greatest(0, least(3, coalesce(p_points, 0)));
        seen boolean; premium boolean; msgs text[] := '{}';
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  if exists (select 1 from life_log where player_id = me.id and day = d and slot = 'manha') then raise exception 'Sua manhã de hoje já foi usada'; end if;
  if p_action = 'futevolei' then
    premium := coalesce(me.wardrobe->>'praia', 'regata') <> 'regata';
    update players set condition = greatest(0, condition - 6), morale = least(100, morale + 3 + pts + case when premium then 1 else 0 end),
           popularity = least(100, popularity + 1 + pts / 2) where id = me.id;
    msgs := msgs || array['Moral +' || (3 + pts + case when premium then 1 else 0 end), 'Condição -6'];
    if random() < 0.65 then
      perform channel_post(case when random() < 0.5 then 'ge' else 'cazetv' end, me.id, 'futevolei',
        me.nickname || ' foi visto no futevôlei com Romário e Renato Gaúcho' ||
        case pts when 3 then ' e ganhou todas! O Baixinho aprovou.' when 2 then ' e mandou bem na areia.' when 1 then '. Tomou umas, fez umas.' else '. Levou um passeio do Renato.' end);
      perform rel_add(me.id, 'torcida', 2 + pts, 'Visto no futevôlei com os ídolos');
      perform rel_add(me.id, 'imprensa', 2, 'Rendeu post bom');
      msgs := msgs || 'Saiu nas redes!'::text;
    end if;
    out := jsonb_build_object('points', pts);
  elsif p_action = 'treino_cedo' then
    seen := random() < 0.55 + rel_get(me.id, 'tecnico') / 400.0;
    update players set condition = greatest(0, condition - 5) where id = me.id;
    perform grant_xp(me.id, 8, 'chegou_cedo');
    msgs := msgs || array['Condição -5', '+8 XP'];
    if seen then
      perform rel_add(me.id, 'tecnico', 4, 'Chegou cedo e o técnico viu');
      perform rel_add(me.id, 'elenco', 2, 'Exemplo pros companheiros');
      perform rel_add(me.id, 'diretoria', 1, 'Profissionalismo');
      msgs := msgs || 'O técnico viu!'::text;
    else
      msgs := msgs || 'Ninguém viu dessa vez'::text;
    end if;
    out := jsonb_build_object('seen', seen);
  else
    raise exception 'Atividade inválida';
  end if;
  insert into life_log (player_id, day, slot, action, data) values (me.id, d, 'manha', p_action, out || jsonb_build_object('msgs', to_jsonb(msgs)));
  return out || jsonb_build_object('msgs', to_jsonb(msgs));
end $$;

-- NOITE: festa ou cassino
create or replace function life_night(p_action text, p_place text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; d date := sp_today(); soon boolean; base numeric; caught boolean; premium boolean; mor int; cond int;
        msgs text[] := '{}'; place_name text; out jsonb;
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  if exists (select 1 from life_log where player_id = me.id and day = d and slot = 'noite') then raise exception 'Sua noite de hoje já foi usada'; end if;
  soon := match_soon(me.club_id);
  if p_action = 'festa' then
    place_name := case p_place when 'pagode' then 'no pagode' when 'balada' then 'na balada' when 'churrasco' then 'num churrasco' when 'vip' then 'numa festa VIP' else null end;
    if place_name is null then raise exception 'Escolha a festa'; end if;
    base := case p_place when 'pagode' then 0.22 when 'balada' then 0.32 when 'churrasco' then 0.1 else 0.42 end + case when soon then 0.12 else 0 end;
    premium := coalesce(me.wardrobe->>'festa', 'camiseta') <> 'camiseta';
    mor := case p_place when 'vip' then 10 when 'balada' then 8 when 'pagode' then 7 else 5 end + case when premium then 3 else 0 end;
    cond := case p_place when 'churrasco' then 6 else 12 end + case when soon then 6 else 0 end;
    update players set morale = least(100, morale + mor), condition = greatest(0, condition - cond),
           popularity = least(100, popularity + case when p_place = 'vip' then 2 else 0 end) where id = me.id;
    perform rel_add(me.id, 'elenco', case when p_place in ('churrasco','pagode') then 2 else 1 end, 'Resenha com a galera');
    msgs := msgs || array['Moral +' || mor, 'Condição -' || cond];
    caught := random() < exposure_chance(me, base);
    if caught then
      perform got_caught(me, 'balada', me.nickname || ' é flagrado ' || place_name || case when soon then ' na véspera do jogo' else '' end,
        'Olha quem estava ' || place_name || ' ontem: ' || me.nickname || '!' || case when soon then ' E com jogo chegando...' else '' end,
        case when soon then -12 else -6 end, case when soon then -10 else -5 end, case when soon then -6 else -2 end);
      msgs := msgs || 'FLAGRADO! Saiu na mídia'::text;
    end if;
    out := jsonb_build_object('place', p_place, 'caught', caught);
  elsif p_action = 'cassino' then
    caught := random() < exposure_chance(me, 0.25 + case when soon then 0.1 else 0 end);
    update players set morale = least(100, morale + 2), condition = greatest(0, condition - 5) where id = me.id;
    msgs := msgs || 'Condição -5'::text;
    if caught then
      perform got_caught(me, 'cassino', me.nickname || ' é visto em cassino', me.nickname || ' foi visto num cassino de madrugada. A diretoria não gostou nada.',
        -5, -9, -3);
      msgs := msgs || 'FLAGRADO no cassino!'::text;
    end if;
    out := jsonb_build_object('caught', caught);
  else
    raise exception 'Atividade inválida';
  end if;
  insert into life_log (player_id, day, slot, action, data) values (me.id, d, 'noite', p_action, out || jsonb_build_object('msgs', to_jsonb(msgs)));
  return out || jsonb_build_object('msgs', to_jsonb(msgs));
end $$;

-- ALA MÉDICA: tratamento 1x por dia (melhor quanto maior o nível)
create or replace function medical_treatment() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; lvl int; gain int; d date := sp_today();
begin
  select * into me from players where id = my_player_id() for update;
  if me.club_id is null then raise exception 'Só no CT do seu clube'; end if;
  if exists (select 1 from life_log where player_id = me.id and day = d and slot = 'medico') then raise exception 'Você já fez tratamento hoje'; end if;
  lvl := facility_level(me.club_id, 'ala_medica');
  gain := 6 + lvl * 5;
  update players set condition = least(100, condition + gain),
         injured_until = case when injured_until is not null and injured_until > current_date then injured_until - (lvl / 2 + 1) else injured_until end
   where id = me.id;
  insert into life_log (player_id, day, slot, action, data) values (me.id, d, 'medico', 'tratamento', jsonb_build_object('gain', gain));
  return jsonb_build_object('gain', gain, 'condition', least(100, me.condition + gain));
end $$;

-- ------------------------------------------------------------ CASSINO (o servidor sorteia; só aposta o que tem)
create or replace function casino_check(me players, p_game text, p_bet bigint) returns void
language plpgsql security definer set search_path = public as $$
declare d date := sp_today(); lim int := case p_game when 'slots' then 10 else 1 end;
begin
  if not exists (select 1 from life_log where player_id = me.id and day = d and slot = 'noite' and action = 'cassino') then
    raise exception 'Vá ao cassino primeiro (a noite de hoje)';
  end if;
  if (select count(*) from life_log where player_id = me.id and day = d and slot = 'cassino' and action = p_game) >= lim then
    raise exception 'Limite de hoje: % rodada(s) de %', lim, p_game;
  end if;
  if p_bet < 10 then raise exception 'Aposta mínima: R$ 10'; end if;
  if p_bet > me.money then raise exception 'Você só pode apostar o que tem (%)', brl(me.money); end if;
end $$;

-- caça-níquel: 3 rolos
create or replace function casino_slots(p_bet bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; syms text[] := array['bola','bola','bola','apito','apito','chuteira','chuteira','luva','luva','sete','trofeu'];
        r text[]; mult numeric := 0; win bigint;
begin
  select * into me from players where id = my_player_id() for update;
  perform casino_check(me, 'slots', p_bet);
  r := array[pick(syms), pick(syms), pick(syms)];
  if r[1] = r[2] and r[2] = r[3] then
    mult := case r[1] when 'trofeu' then 30 when 'sete' then 15 when 'luva' then 8 when 'chuteira' then 6 when 'apito' then 5 else 3 end;
  elsif r[1] = r[2] or r[2] = r[3] then mult := 1.2;
  elsif 'trofeu' = any(r) then mult := 0.5;
  end if;
  win := round(p_bet * mult);
  update players set money = money - p_bet + win where id = me.id;
  insert into life_log (player_id, slot, action, data) values (me.id, 'cassino', 'slots', jsonb_build_object('bet', p_bet, 'win', win, 'reels', to_jsonb(r)));
  return jsonb_build_object('reels', to_jsonb(r), 'win', win, 'bet', p_bet, 'money', me.money - p_bet + win);
end $$;

-- baralho: 0..51 (valor = c % 13: 0=2 … 8=10, 9=J, 10=Q, 11=K, 12=A; naipe = c / 13)
create or replace function deck_draw(p_used int[], p_n int) returns int[] language sql volatile as $$
  select coalesce(array_agg(c), '{}') from (select c from generate_series(0, 51) c where not (c = any(coalesce(p_used, '{}'))) order by random() limit p_n) x
$$;

create or replace function bj_value(p_cards int[]) returns int language plpgsql immutable as $$
declare t int := 0; aces int := 0; c int; r int;
begin
  foreach c in array p_cards loop
    r := c % 13;
    if r = 12 then aces := aces + 1; t := t + 11;
    elsif r >= 8 then t := t + 10;
    else t := t + r + 2; end if;
  end loop;
  while t > 21 and aces > 0 loop t := t - 10; aces := aces - 1; end loop;
  return t;
end $$;

create or replace function casino_blackjack(p_action text, p_bet bigint default 0) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; h casino_hands; st jsonb; pc int[]; dc int[]; used int[]; pv int; dv int; pay bigint := 0; res text;
begin
  select * into me from players where id = my_player_id() for update;
  if p_action = 'deal' then
    perform casino_check(me, 'blackjack', p_bet);
    if exists (select 1 from casino_hands where player_id = me.id and status = 'aberta') then raise exception 'Termine a mão aberta primeiro'; end if;
    used := deck_draw('{}', 4);
    pc := used[1:2]; dc := used[3:4];
    update players set money = money - p_bet where id = me.id;
    insert into casino_hands (player_id, game, bet, state) values (me.id, 'blackjack', p_bet, jsonb_build_object('p', to_jsonb(pc), 'd', to_jsonb(dc)))
    returning * into h;
    insert into life_log (player_id, slot, action, data) values (me.id, 'cassino', 'blackjack', jsonb_build_object('bet', p_bet, 'hand', h.id));
    if bj_value(pc) = 21 then p_action := 'stand'; end if;
  else
    select * into h from casino_hands where player_id = me.id and status = 'aberta' and game = 'blackjack' order by created_at desc limit 1 for update;
    if h.id is null then raise exception 'Nenhuma mão aberta'; end if;
  end if;
  select array_agg(x::int) into pc from jsonb_array_elements_text(h.state->'p') x;
  select array_agg(x::int) into dc from jsonb_array_elements_text(h.state->'d') x;
  if p_action = 'hit' then
    pc := pc || deck_draw(pc || dc, 1);
    if bj_value(pc) >= 21 then p_action := 'stand'; end if;
  end if;
  if p_action = 'stand' then
    pv := bj_value(pc);
    if pv <= 21 and not (array_length(pc, 1) = 2 and pv = 21) then
      while bj_value(dc) < 17 loop dc := dc || deck_draw(pc || dc, 1); end loop;
    end if;
    dv := bj_value(dc);
    if pv > 21 then res := 'estourou'; pay := 0;
    elsif array_length(pc, 1) = 2 and pv = 21 and not (array_length(dc, 1) = 2 and dv = 21) then res := 'blackjack'; pay := round(h.bet * 2.5);
    elsif dv > 21 or pv > dv then res := 'ganhou'; pay := h.bet * 2;
    elsif pv = dv then res := 'empate'; pay := h.bet;
    else res := 'perdeu'; pay := 0; end if;
    update players set money = money + pay where id = me.id;
    update casino_hands set state = jsonb_build_object('p', to_jsonb(pc), 'd', to_jsonb(dc), 'result', res), status = 'fechada', payout = pay where id = h.id;
    return jsonb_build_object('player', to_jsonb(pc), 'dealer', to_jsonb(dc), 'pv', pv, 'dv', dv, 'result', res, 'payout', pay, 'bet', h.bet,
                              'done', true, 'money', (select money from players where id = me.id));
  end if;
  update casino_hands set state = jsonb_build_object('p', to_jsonb(pc), 'd', to_jsonb(dc)) where id = h.id;
  return jsonb_build_object('player', to_jsonb(pc), 'dealer', to_jsonb(array[dc[1]]), 'pv', bj_value(pc), 'dv', bj_value(array[dc[1]]),
                            'done', false, 'bet', h.bet, 'money', (select money from players where id = me.id));
end $$;

-- pôquer (5 cartas, troca 1 vez): paga pela mão final
create or replace function poker_eval(p_cards int[]) returns jsonb language plpgsql immutable as $$
declare ranks int[]; cnt int[]; c int; flush boolean; straight boolean; mx int; pairs int := 0; trips int := 0; quads int := 0; hi_pair boolean := false; i int;
begin
  select array_agg(x % 13 order by x % 13) into ranks from unnest(p_cards) x;
  flush := (select count(distinct x / 13) from unnest(p_cards) x) = 1;
  straight := (select count(distinct r) from unnest(ranks) r) = 5 and (ranks[5] - ranks[1] = 4 or ranks = array[0,1,2,3,12]);
  for i in 0..12 loop
    c := (select count(*) from unnest(ranks) r where r = i);
    if c = 4 then quads := quads + 1; elsif c = 3 then trips := trips + 1; elsif c = 2 then pairs := pairs + 1; if i >= 9 then hi_pair := true; end if; end if;
  end loop;
  if straight and flush and ranks[1] = 8 then return '{"name":"Royal flush","mult":250}'; end if;
  if straight and flush then return '{"name":"Straight flush","mult":50}'; end if;
  if quads = 1 then return '{"name":"Quadra","mult":25}'; end if;
  if trips = 1 and pairs = 1 then return '{"name":"Full house","mult":9}'; end if;
  if flush then return '{"name":"Flush","mult":6}'; end if;
  if straight then return '{"name":"Sequência","mult":4}'; end if;
  if trips = 1 then return '{"name":"Trinca","mult":3}'; end if;
  if pairs = 2 then return '{"name":"Dois pares","mult":2}'; end if;
  if hi_pair then return '{"name":"Par de valetes ou mais","mult":1}'; end if;
  return '{"name":"Nada","mult":0}';
end $$;

create or replace function casino_poker(p_action text, p_bet bigint default 0, p_hold int[] default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; h casino_hands; cards int[]; used int[]; i int; ev jsonb; pay bigint;
begin
  select * into me from players where id = my_player_id() for update;
  if p_action = 'deal' then
    perform casino_check(me, 'poker', p_bet);
    if exists (select 1 from casino_hands where player_id = me.id and status = 'aberta') then raise exception 'Termine a mão aberta primeiro'; end if;
    cards := deck_draw('{}', 5);
    update players set money = money - p_bet where id = me.id;
    insert into casino_hands (player_id, game, bet, state) values (me.id, 'poker', p_bet, jsonb_build_object('c', to_jsonb(cards))) returning * into h;
    insert into life_log (player_id, slot, action, data) values (me.id, 'cassino', 'poker', jsonb_build_object('bet', p_bet, 'hand', h.id));
    return jsonb_build_object('cards', to_jsonb(cards), 'hint', poker_eval(cards), 'done', false, 'bet', p_bet, 'money', me.money - p_bet);
  end if;
  select * into h from casino_hands where player_id = me.id and status = 'aberta' and game = 'poker' order by created_at desc limit 1 for update;
  if h.id is null then raise exception 'Nenhuma mão aberta'; end if;
  select array_agg(x::int) into cards from jsonb_array_elements_text(h.state->'c') x;
  used := cards;
  for i in 1..5 loop
    if not (i = any(coalesce(p_hold, '{}'))) then
      cards[i] := (deck_draw(used, 1))[1];
      used := used || cards[i];
    end if;
  end loop;
  ev := poker_eval(cards);
  pay := h.bet * (ev->>'mult')::int;
  update players set money = money + pay where id = me.id;
  update casino_hands set state = jsonb_build_object('c', to_jsonb(cards), 'hand', ev), status = 'fechada', payout = pay where id = h.id;
  return jsonb_build_object('cards', to_jsonb(cards), 'hand', ev, 'payout', pay, 'bet', h.bet, 'done', true, 'money', (select money from players where id = me.id));
end $$;

-- ------------------------------------------------------------ JOGADOR OU TREINADOR NA CRIAÇÃO
-- treinador: 5 habilidades (tática, motivação, gestão, disciplina, leitura de jogo); não entra em campo
create or replace function create_player(
  p_first text, p_last text, p_nick text, p_age int, p_nationality text, p_number int, p_foot text,
  p_height int, p_weight int, p_position text, p_specialization text, p_personality text,
  p_appearance jsonb, p_bonus jsonb, p_career text, p_wardrobe jsonb default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare w uuid := current_world_id(); pid uuid; base jsonb; k text; v int; total int := 0;
begin
  if p_career = 'jogador' then
    pid := create_player(p_first, p_last, p_nick, p_age, p_nationality, p_number, p_foot, p_height, p_weight, p_position,
                         p_specialization, p_personality, p_appearance, p_bonus);
  elsif p_career = 'treinador' then
    if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
    if exists (select 1 from players where user_id = auth.uid() and world_id = w) then raise exception 'Você já tem um personagem neste mundo'; end if;
    if coalesce(trim(p_nick), '') = '' or char_length(p_nick) > 20 then raise exception 'Apelido inválido (até 20 letras)'; end if;
    if p_age not between 25 and 75 then raise exception 'Treinador: idade entre 25 e 75'; end if;
    base := '{"tatica":40,"motivacao":40,"gestao":40,"disciplina":40,"leitura":40}';
    for k, v in select key, value::int from jsonb_each_text(coalesce(p_bonus, '{}')) loop
      if not base ? k then raise exception 'Habilidade inválida: %', k; end if;
      if v < 0 or v > 10 then raise exception 'Máximo de 10 pontos por habilidade'; end if;
      total := total + v;
      base := base || jsonb_build_object(k, (base->>k)::int + v);
    end loop;
    if total > 30 then raise exception 'Você só tem 30 pontos para distribuir'; end if;
    insert into players (world_id, user_id, first_name, last_name, nickname, age, nationality, shirt_number, foot,
                         height_cm, weight_kg, position, specialization, personality, appearance, attrs,
                         popularity, respect, prestige, attr_points, career)
    values (w, auth.uid(), trim(p_first), trim(p_last), trim(p_nick), p_age, coalesce(nullif(trim(p_nationality), ''), 'Brasil'),
            null, 'D', greatest(150, least(210, coalesce(p_height, 178))), greatest(50, least(120, coalesce(p_weight, 80))),
            'MEI', null, coalesce(p_personality, 'estrategista'), coalesce(p_appearance, '{}'), base, 5, 20, 5, 30 - total, 'treinador')
    returning id into pid;
    insert into career_entries (world_id, player_id, club_name, role, note) values (w, pid, 'Sem clube', 'treinador', 'Início da carreira');
    perform log_history(null, pid, 'jogador_criado', trim(p_nick) || ' iniciou a carreira de treinador');
  else
    raise exception 'Escolha jogador ou treinador';
  end if;
  -- roupa inicial: uma por ocasião, de graça, entre as básicas (até R$ 1.500)
  insert into player_items (player_id, item_id, price)
  select pid, value, 0 from jsonb_each_text(coalesce(p_wardrobe, '{}'))
   where shop_item(value)->>'kind' = 'roupa' and shop_item(value)->>'occasion' = key and (shop_item(value)->>'price')::int between 1 and 1500
  on conflict do nothing;
  update players set money = 2000,
         wardrobe = (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each_text(coalesce(p_wardrobe, '{}'))
                      where shop_item(value)->>'kind' = 'roupa' and shop_item(value)->>'occasion' = key and (shop_item(value)->>'price')::int <= 1500)
   where id = pid;
  return pid;
end $$;

-- elenco: treinador não ocupa vaga de jogador
create or replace function fill_squad_with_npcs(p_club uuid, p_min int, p_max int) returns int
language plpgsql security definer set search_path = public as $$
declare
  c clubs; need jsonb := '{"GOL":2,"ZAG":2,"LAT":2,"VOL":2,"MEI":1,"PON":2,"ATA":1}';
  pos text; qty int; have int; i int; made int := 0; num int;
  nums jsonb := '{"GOL":[1,12],"ZAG":[3,4,13],"LAT":[2,6,16],"VOL":[5,8,15],"MEI":[10,18],"PON":[7,11,17],"ATA":[9,19]}';
begin
  select * into c from clubs where id = p_club;
  for pos, qty in select key, value::int from jsonb_each_text(need) loop
    select count(*) into have from players where club_id = p_club and position = pos and career = 'jogador';
    for i in 1..greatest(0, qty - have) loop
      select n::int into num from jsonb_array_elements_text(nums->pos) n
        where n::int not in (select shirt_number from players where club_id = p_club and shirt_number is not null) limit 1;
      if num is null then
        select min(s) into num from generate_series(20, 99) s
          where s not in (select shirt_number from players where club_id = p_club and shirt_number is not null);
      end if;
      perform gen_npc_player(c.world_id, p_club, pos, p_min, p_max, num);
      made := made + 1;
    end loop;
  end loop;
  return made;
end $$;

-- treinador humano assume o comando (usado ao fundar clube ou entrar como treinador)
create or replace function install_human_coach(p_player uuid, p_club uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p players; old coaches; cid uuid;
begin
  select * into p from players where id = p_player;
  select * into old from coaches where club_id = p_club and status = 'ativo';
  if old.id is not null and not old.is_ai then raise exception 'O clube já tem um treinador humano'; end if;
  if old.id is not null then
    update coaches set status = 'livre', club_id = null where id = old.id;
    update career_entries set ended_at = now() where coach_id = old.id and ended_at is null;
  end if;
  update club_roles set ended_at = now() where club_id = p_club and role = 'treinador' and ended_at is null;
  insert into coaches (world_id, club_id, is_ai, player_id, name, age, nationality, appearance, personality, philosophy,
                       preferred_formation, reputation, experience)
  values (p.world_id, p_club, false, p.id, p.first_name || ' ' || p.last_name, p.age, p.nationality, p.appearance,
          'equilibrado', null, (select formation from clubs where id = p_club), 20 + p.level, p.level)
  returning id into cid;
  insert into club_roles (club_id, role, player_id, coach_id) values (p_club, 'treinador', p.id, cid);
  update players set is_coach = true where id = p.id;
  insert into career_entries (world_id, coach_id, club_id, club_name, role) select p.world_id, cid, p_club, name, 'treinador' from clubs where id = p_club;
  insert into locker_messages (club_id, kind, body)
  values (p_club, 'diretoria', p.nickname || ' é o novo treinador' || case when old.id is not null then ' no lugar de ' || old.name else '' end || '.');
  perform log_history(p_club, p.id, 'treinador', p.nickname || ' assumiu o comando técnico');
  return cid;
end $$;

-- fundador treinador: vira presidente e treinador
create or replace function coach_take_my_club() returns uuid
language plpgsql security definer set search_path = public as $$
declare p players;
begin
  select * into p from players where id = my_player_id();
  if p.career <> 'treinador' or p.club_id is null then raise exception 'Só para treinadores com clube'; end if;
  if exists (select 1 from coaches where club_id = p.club_id and status = 'ativo' and player_id = p.id) then
    return (select id from coaches where club_id = p.club_id and status = 'ativo' and player_id = p.id);
  end if;
  if not has_club_role(p.club_id, array['presidente']) then raise exception 'Peça para entrar no clube como treinador'; end if;
  return install_human_coach(p.id, p.club_id);
end $$;

-- aceitar pedido: treinador vira o técnico; jogador ocupa vaga no elenco
create or replace function decide_join(p_request uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r club_join_requests; p players; c clubs; s seasons; npc uuid; maxsq int;
begin
  select * into r from club_join_requests where id = p_request and status = 'pendente' for update;
  if r.id is null then raise exception 'Pedido não encontrado'; end if;
  if not has_club_role(r.club_id, array['presidente','diretor','treinador']) then raise exception 'Sem permissão'; end if;
  select * into p from players where id = r.player_id;
  select * into c from clubs where id = r.club_id;
  if p_accept and p.career = 'treinador' and exists (select 1 from coaches where club_id = c.id and status = 'ativo' and not is_ai) then
    raise exception 'O clube já tem um treinador humano';
  end if;
  update club_join_requests set status = case when p_accept then 'aceito' else 'recusado' end,
         decided_by = my_player_id(), decided_at = now() where id = r.id;
  if not p_accept then return; end if;

  select * into s from seasons where id = (select current_season_id from worlds where id = c.world_id);
  select (settings->>'max_squad')::int into maxsq from worlds where id = c.world_id;

  if p.career = 'jogador' and (select count(*) from players where club_id = c.id and career = 'jogador') >= maxsq then
    select id into npc from players where club_id = c.id and user_id is null and position = p.position order by overall limit 1;
    if npc is null then select id into npc from players where club_id = c.id and user_id is null order by overall limit 1; end if;
    update players set club_id = null where id = npc;
    update contracts set status = 'rescindido' where player_id = npc and status = 'ativo';
  end if;

  delete from club_roles where player_id = p.id and ended_at is null and club_id <> c.id;
  update coaches set status = 'livre', club_id = null where player_id = p.id and status = 'ativo' and club_id <> c.id;
  update contracts set status = 'rescindido' where player_id = p.id and status = 'ativo';
  update players set club_id = c.id, is_coach = false,
         shirt_number = case when p.career = 'treinador' then null
                             when exists (select 1 from players where club_id = c.id and shirt_number = p.shirt_number) then null else p.shirt_number end
   where id = p.id;
  update career_entries set ended_at = now() where player_id = p.id and ended_at is null;
  insert into career_entries (world_id, player_id, club_id, club_name, role) values (c.world_id, p.id, c.id, c.name, p.career);
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  values (p.id, c.id, case when p.career = 'treinador' then 8000 else 5000 end, 300000, coalesce(s.number, 1), coalesce(s.number, 1) + 1);
  if p.career = 'treinador' then
    perform install_human_coach(p.id, c.id);
  else
    insert into locker_messages (club_id, kind, body) values (c.id, 'sistema', p.nickname || ' é o novo reforço do ' || c.name || '!');
  end if;
  perform log_history(c.id, p.id, 'entrou_clube', p.nickname || ' entrou no ' || c.name || ' como ' || p.career);
end $$;

-- jogador-treinador: só quem é jogador usa become_coach; treinador de carreira usa install_human_coach
create or replace function leave_coach(p_replace_with_ai boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare p players; c coaches;
begin
  select * into p from players where id = my_player_id();
  if p.career = 'treinador' then raise exception 'Você é treinador de carreira: para largar o cargo, saia do clube'; end if;
  select * into c from coaches where player_id = p.id and status = 'ativo';
  if c.id is null then raise exception 'Você não é treinador'; end if;
  update coaches set status = 'livre' where id = c.id;
  update club_roles set ended_at = now() where club_id = c.club_id and role = 'treinador' and ended_at is null;
  update career_entries set ended_at = now() where coach_id = c.id and ended_at is null;
  update players set is_coach = false where id = p.id;
  insert into locker_messages (club_id, kind, body) values (c.club_id, 'diretoria', p.nickname || ' deixou o comando técnico.');
  if p_replace_with_ai then perform gen_coach(p.world_id, c.club_id, (select reputation from clubs where id = c.club_id)); end if;
  perform log_history(c.club_id, p.id, 'treinador_saiu', p.nickname || ' deixou o cargo de treinador');
end $$;

-- ------------------------------------------------------------ TREINO (academia melhora XP e nº de treinos)
create or replace function trainings_limit(p_club uuid) returns int language sql stable as $$
  select 3 + case when facility_level(p_club, 'academia') >= 3 then 1 else 0 end + case when facility_level(p_club, 'academia') >= 5 then 1 else 0 end
$$;

create or replace function submit_training(p_kind text, p_attempts int, p_successes int, p_score int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me players; today int; lim int; xp int; res jsonb; lvl int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  if me.career = 'treinador' then raise exception 'Treinador não treina na academia: ele comanda o treino'; end if;
  if p_attempts <> 5 or p_successes not between 0 and 5 or p_score not between 0 and 500 then raise exception 'Treino inválido'; end if;
  lim := trainings_limit(me.club_id);
  lvl := facility_level(me.club_id, 'academia');
  select count(*) into today from training_sessions
   where player_id = me.id and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  if today >= lim then raise exception 'Você já treinou % vezes hoje. Volte amanhã!', lim; end if;
  xp := round((10 + p_successes * 6 + p_score / 50) * (1 + (lvl - 1) * 0.1));
  insert into training_sessions (player_id, kind, attempts, successes, score, xp) values (me.id, p_kind, p_attempts, p_successes, p_score, xp);
  update players set condition = greatest(0, condition - 4) where id = me.id;
  if p_successes >= 4 then perform rel_add(me.id, 'tecnico', 1, 'Treino caprichado'); end if;
  res := grant_xp(me.id, xp, 'treino_' || p_kind);
  return res || jsonb_build_object('xp_gained', xp, 'left_today', lim - today - 1);
end $$;

-- ------------------------------------------------------------ RLS E PERMISSÕES
alter table player_relations enable row level security;
alter table relation_log enable row level security;
alter table club_facilities enable row level security;
alter table player_items enable row level security;
alter table social_posts enable row level security;
alter table social_likes enable row level security;
alter table social_comments enable row level security;
alter table club_actions enable row level security;
alter table life_log enable row level security;
alter table casino_hands enable row level security;

drop policy if exists player_relations_read on player_relations;
create policy player_relations_read on player_relations for select to authenticated using (true);
drop policy if exists relation_log_read on relation_log;
create policy relation_log_read on relation_log for select to authenticated using (player_id = my_player_id());
drop policy if exists club_facilities_read on club_facilities;
create policy club_facilities_read on club_facilities for select to authenticated using (true);
drop policy if exists player_items_read on player_items;
create policy player_items_read on player_items for select to authenticated using (true);
drop policy if exists social_posts_read on social_posts;
create policy social_posts_read on social_posts for select to authenticated using (true);
drop policy if exists social_likes_read on social_likes;
create policy social_likes_read on social_likes for select to authenticated using (true);
drop policy if exists social_comments_read on social_comments;
create policy social_comments_read on social_comments for select to authenticated using (true);
drop policy if exists club_actions_read on club_actions;
create policy club_actions_read on club_actions for select to authenticated using (club_id = my_club_id());
drop policy if exists life_log_read on life_log;
create policy life_log_read on life_log for select to authenticated using (player_id = my_player_id());
-- casino_hands: sem leitura direta (carta do dealer é segredo); só pelas funções

grant select on player_relations, relation_log, club_facilities, player_items, social_posts, social_likes, social_comments, club_actions, life_log to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'rel_add(uuid,text,integer,text)','channel_post(text,uuid,text,text)','got_caught(players,text,text,text,integer,integer,integer)',
    'casino_check(players,text,bigint)','install_human_coach(uuid,uuid)','fill_squad_with_npcs(uuid,integer,integer)','set_season_goals(uuid)',
    'players_club_changed()','clubs_after_insert()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array[
    'upgrade_facility(text)','set_salary(uuid,bigint)','set_match_roles(jsonb)','buy_item(text)','set_outfit(text,text)',
    'social_post(text,text,text)','social_like(bigint)','social_comment(bigint,text)','social_delete(bigint)',
    'run_campaign(text)','sponsor_offers(uuid)','set_sponsor(text)','life_status()','life_morning(text,integer)','life_night(text,text)',
    'medical_treatment()','casino_slots(bigint)','casino_blackjack(text,bigint)','casino_poker(text,bigint,integer[])',
    'create_player(text,text,text,integer,text,integer,text,integer,integer,text,text,text,jsonb,jsonb,text,jsonb)',
    'coach_take_my_club()','decide_join(uuid,boolean)','leave_coach(boolean)','submit_training(text,integer,integer,integer)',
    'shop_catalog()','campaign_catalog()','club_payroll(uuid)','payroll_cap(uuid)','club_match_roles(uuid)','facility_level(uuid,text)',
    'facility_cost(integer)','trainings_limit(uuid)','role_bonus(uuid)','house_tier(uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- fotos e vídeos da Resenha
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('social', 'social', true, 31457280, array['image/png','image/jpeg','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do nothing;
drop policy if exists "social: todos leem" on storage.objects;
create policy "social: todos leem" on storage.objects for select to authenticated using (bucket_id = 'social');
drop policy if exists "social: dono envia" on storage.objects;
create policy "social: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'social' and (storage.foldername(name))[1] = my_player_id()::text);
drop policy if exists "social: dono apaga" on storage.objects;
create policy "social: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'social' and (storage.foldername(name))[1] = my_player_id()::text);

alter publication supabase_realtime add table social_posts;

commit;
