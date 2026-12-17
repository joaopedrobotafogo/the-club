-- ============================================================
-- THE CLUB — CALIBRAÇÃO PELA PLANILHA DO BRASILEIRÃO 2026 (16/12)
-- * real_sheet: titulares Série A (overall, valor em euro, salário em reais/mês). Série B entra depois com o mesmo formato.
-- * curvas de valor e salário ajustadas na planilha (valor sobe ~24% por ponto de overall, idade pesa)
-- * apply_calibracao(mundo): aplica a planilha, reescala os reais sem dado numa faixa por série, recalcula valor/salário/caixa
-- * humano: mais pontos por nível (6/5/4/3) pra chegar a ~75 (titular de Série A) por volta do nível 50-60
-- ============================================================
begin;

create or replace function norm_txt(t text) returns text language sql immutable as $$
  select lower(translate(coalesce(t,''), 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn')) $$;

create or replace function age_factor(a int) returns numeric language sql immutable as $$
  select case when a <= 23 then 1.7 when a <= 27 then 1.35 when a <= 30 then 1.0 when a <= 33 then 0.8 else 0.4 end $$;

-- valor de mercado (euro): ovr 70 aos 28 anos = € 1,5 mi; ovr 80 = € 13 mi; ovr 50 = € 30 mil
create or replace function npc_value(p_ovr int, p_age int) returns bigint language sql immutable as $$
  select greatest(5000, least(150000000, round(1500000 * exp(case when p_ovr >= 70 then 0.215 else 0.19 end * (p_ovr - 70)) * age_factor(p_age) / 1000) * 1000))::bigint $$;

-- salário (reais por mês): ovr 50 = R$ 5 mil; 70 = R$ 280 mil; 75 = R$ 760 mil; 83 = R$ 2 mi
create or replace function npc_salary(p_ovr int) returns bigint language sql immutable as $$
  select greatest(1500, least(3000000, round(case when p_ovr <= 75 then 280000 * exp(0.2 * (p_ovr - 70)) else 760000 * exp(0.12 * (p_ovr - 75)) end / 100) * 100))::bigint $$;

-- pontos de atributo por nível: 6 até o 25, 5 até o 50, 4 até o 80, 3 depois
create or replace function pts_for_level(l int) returns int language sql immutable as $$
  select case when l <= 25 then 6 when l <= 50 then 5 when l <= 80 then 4 else 3 end $$;

-- gatilho: humano pela curva (nível 1 = 0); jogador do jogo mantém o valor e só escala quando o overall/idade mudam
create or replace function players_before_write() returns trigger language plpgsql as $$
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
      else greatest(2000, round(npc_value(new.overall, new.age) * (1 + new.popularity / 200.0) / 1000) * 1000) end;
  elsif tg_op = 'UPDATE' and old.market_value > 0 and old.user_id is null then
    new.market_value := greatest(5000, least(150000000, round(old.market_value * npc_value(new.overall, new.age)::numeric
                        / greatest(npc_value(old.overall, old.age), 1) / 1000) * 1000));
  else
    new.market_value := npc_value(new.overall, new.age);
  end if;
  return new;
end $$;

create table if not exists real_sheet (club text, pos text, name text, age int, ovr int, value_eur bigint, salary_brl bigint);
alter table real_sheet enable row level security;
revoke all on real_sheet from anon, authenticated;

create or replace function set_ovr(p_id uuid, p_pos text, p_ovr int) returns void language plpgsql as $$
declare a jsonb; i int;
begin
  a := gen_attrs(p_pos, p_ovr);
  for i in 1..4 loop
    exit when calc_overall(p_pos, a) = p_ovr;
    select a || jsonb_object_agg(k.key, greatest(1, least(99, (a->>k.key)::int + p_ovr - calc_overall(p_pos, a))))
      into a from jsonb_each_text(position_weights(p_pos)) k;
  end loop;
  update players set attrs = a where id = p_id;
end $$;

create or replace function apply_calibracao(p_world uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r record; n_sheet int := 0; n_band int := 0; n_clubs int;
begin
  drop table if exists pm; drop table if exists po;
  -- 1) jogadores da planilha: overall, idade, valor e salário exatamente os dela
  create temp table pm on commit drop as
  select distinct on (pl.id) pl.id as pid, pl.position as pos, s.age, s.ovr, s.value_eur, s.salary_brl
    from real_sheet s
    join clubs c on c.world_id = p_world and c.kind = 'real'
     and (norm_txt(c.name) like '%' || norm_txt(split_part(s.club, '-', 1)) || '%' or norm_txt(s.club) like '%' || norm_txt(c.name) || '%')
    join players pl on pl.club_id = c.id and pl.is_real and pl.user_id is null
     and (norm_txt(pl.nickname) = norm_txt(s.name) or norm_txt(pl.wiki_title) = norm_txt(s.name) or norm_txt(pl.first_name || ' ' || pl.last_name) = norm_txt(s.name))
   order by pl.id;
  for r in select * from pm loop
    perform set_ovr(r.pid, r.pos, r.ovr);
    update players set age = r.age where id = r.pid;
    n_sheet := n_sheet + 1;
  end loop;
  update players p set market_value = pm.value_eur from pm where p.id = pm.pid;
  update contracts k set salary = pm.salary_brl, release_clause = pm.value_eur * 2 from pm where k.player_id = pm.pid and k.status = 'ativo';

  -- 2) reais sem planilha e sem SoFIFA: reescala o overall numa faixa por série (pelo ranking dentro da série)
  create temp table po on commit drop as
  select p.id as pid, p.position as pos, d.code,
         percent_rank() over (partition by d.code order by p.overall, p.id) as pr
    from players p
    join clubs c on c.id = p.club_id and c.world_id = p_world and c.kind = 'real'
    join divisions d on d.id = c.division_id
   where p.is_real and p.user_id is null and p.career = 'jogador'
     and p.id not in (select pid from pm)
     and not exists (select 1 from real_sofifa s where s.tag = c.tag and s.wiki = p.wiki_title);
  for r in select * from po loop
    perform set_ovr(r.pid, r.pos, round(case r.code when 'A' then 60 + 12 * r.pr when 'B' then 53 + 14 * r.pr when 'C' then 46 + 13 * r.pr else 40 + 14 * r.pr end)::int);
    n_band := n_band + 1;
  end loop;

  -- 3) valor e salário pela curva em todo jogador do jogo sem planilha e sem SoFIFA (inclui os gerados)
  update players p set market_value = npc_value(p.overall, p.age)
   where p.world_id = p_world and p.user_id is null and p.career = 'jogador' and p.id not in (select pid from pm)
     and not exists (select 1 from clubs c join real_sofifa s on s.tag = c.tag and s.wiki = p.wiki_title where c.id = p.club_id);
  update contracts k set salary = npc_salary(p.overall), release_clause = greatest(p.market_value * 2, 50000)
    from players p, clubs c
   where k.player_id = p.id and k.status = 'ativo' and p.world_id = p_world and p.user_id is null and p.career = 'jogador'
     and p.id not in (select pid from pm) and c.id = p.club_id
     and not exists (select 1 from real_sofifa s where s.tag = c.tag and s.wiki = p.wiki_title);

  -- 4) caixa dos clubes (inclusive o do humano) = meses de folha por série; vira o orçamento base da série
  update clubs c set budget = greatest(
      case d.code when 'A' then 30000000 when 'B' then 10000000 when 'C' then 3000000 else 1200000 end,
      round(12 * coalesce((select sum(k.salary) from contracts k where k.club_id = c.id and k.status = 'ativo'), 0)
            * case d.code when 'A' then 1.0 when 'B' then 1.3 when 'C' then 1.8 else 3.0 end / 100000) * 100000)
    from divisions d where d.id = c.division_id and c.world_id = p_world;
  update divisions d set base_budget = (select round(avg(c.budget) / 100000) * 100000 from clubs c where c.division_id = d.id) where d.world_id = p_world;
  get diagnostics n_clubs = row_count;
  return 'planilha=' || n_sheet || ' faixa=' || n_band || ' series=' || n_clubs;
end $$;
revoke execute on function apply_calibracao(uuid) from public, anon, authenticated;

-- humanos: valor pela curva nova e pontos de atributo atrasados (quem já subiu de nível ganha a diferença)
update players set level = level where user_id is not null;
update players set attr_points = attr_points + coalesce((select sum(pts_for_level(g) - 3) from generate_series(2, players.level) g), 0) where user_id is not null and level > 1;

do $mig$
declare def text; nw text;
begin
  -- grant_xp: pontos por nível pela escala nova
  select pg_get_functiondef(p.oid) into def from pg_proc p where p.proname = 'grant_xp' and p.pronamespace = 'public'::regnamespace;
  if position('attr_points = attr_points + ups * 3' in def) = 0 then raise exception 'grant_xp mudou'; end if;
  nw := replace(def, 'attr_points = attr_points + ups * 3', 'attr_points = attr_points + (select coalesce(sum(pts_for_level(g)), 0) from generate_series(p.level - ups + 1, p.level) g)');
  execute nw;
  -- create_save: todo save novo já nasce calibrado
  select pg_get_functiondef(p.oid) into def from pg_proc p where p.proname = 'create_save' and p.pronamespace = 'public'::regnamespace;
  if position('perform apply_sofifa(w);' in def) = 0 then raise exception 'create_save mudou'; end if;
  nw := replace(def, 'perform apply_sofifa(w);', 'perform apply_sofifa(w); perform apply_calibracao(w);');
  execute nw;
end $mig$;
commit;

-- depois: select apply_calibracao(id) from worlds;  (um mundo por vez)

-- ---------------------------------------------------------------- 2º passo por nome parcial (aplicado depois no banco)
create or replace function sheet_fuzzy(p_world uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into pm
  select distinct on (pl.id) pl.id, pl.position, s.age, s.ovr, s.value_eur, s.salary_brl
    from real_sheet s
    join clubs c on c.world_id = p_world and c.kind = 'real'
     and (norm_txt(c.name) like '%' || norm_txt(split_part(s.club, '-', 1)) || '%' or norm_txt(s.club) like '%' || norm_txt(c.name) || '%')
    join players pl on pl.club_id = c.id and pl.is_real and pl.user_id is null and abs(pl.age - s.age) <= 1
     and (norm_txt(regexp_replace(pl.nickname, '\s*\(.*\)', '')) ~ ('(^| )' || norm_txt(s.name) || '( |$)')
       or norm_txt(regexp_replace(coalesce(pl.wiki_title, ''), '\s*\(.*\)', '')) ~ ('(^| )' || norm_txt(s.name) || '( |$)')
       or (norm_txt(s.name) = 'gabigol' and norm_txt(pl.nickname) = 'gabriel barbosa'))
   where not exists (select 1 from pm x where x.pid = pl.id)
   order by pl.id;
end $$;
-- apply_calibracao passou a chamar "perform sheet_fuzzy(p_world);" logo antes do laço "for r in select * from pm loop"
