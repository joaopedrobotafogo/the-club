-- ============================================================
-- THE CLUB — VALOR DE MERCADO EM EURO, SALÁRIO EM REAL (16/12)
-- * valor de mercado, transferência (fee) e multa rescisória passam a ser em EURO (como no SoFIFA)
-- * salário continua em REAL por mês; o do SoFIFA (euro) é convertido a R$ 6 por euro
-- * caixa dos clubes continua em REAL: pagar transferência debita fee x eur_brl()
-- * curva nova: valor sobe exponencial com o overall (craque vale muito mais que reserva) e o
--   salário acompanha numa escala brasileira (Série D ~R$ 1,5 a 10 mil; Série A até milhões)
-- ============================================================
begin;

create or replace function eur_brl() returns numeric language sql immutable as $$ select 6.0::numeric $$;

create or replace function eur(p bigint) returns text language sql immutable as $$
  select '€ ' || replace(to_char(p, 'FM999G999G999G990'), ',', '.')
$$;

-- valor de mercado (euro) de um jogador gerado pelo jogo
create or replace function npc_value(p_ovr int, p_age int) returns bigint language sql immutable as $$
  select greatest(5000, least(150000000, round(3000000 * exp(0.19 * (p_ovr - 70)) *
         case when p_age <= 23 then 1.4 when p_age >= 34 then 0.3 when p_age >= 31 then 0.6 else 1 end / 1000) * 1000))::bigint
$$;

-- salário (reais por mês) de um jogador gerado pelo jogo
create or replace function npc_salary(p_ovr int) returns bigint language sql immutable as $$
  select greatest(1500, least(3000000, round(2000 * exp(0.15 * (p_ovr - 45)) / 100) * 100))::bigint
$$;

-- ------------------------------------------------------------ gatilho do valor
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
    new.market_value := npc_value(new.overall, new.age);
  end if;
  return new;
end $$;

-- ------------------------------------------------------------ funções reescritas em cima da definição ao vivo
do $mig$
declare def text; nw text; n int;
  -- (função, trecho antigo, trecho novo) — cada troca tem que acontecer, senão a migration para
  edits text[][] := array[
    -- gerados pelo jogo: salário e multa pela curva nova
    ['gen_npc_player', 'round(power(greatest(t - 30, 1), 2.2) * 40), round(power(greatest(t - 30, 1), 2.6) * 180 * 2)', 'npc_salary(t), npc_value(t, a) * 2'],
    ['apply_real_squads', 'round(power(greatest(r.ovr - 30, 1), 2.2) * 40), round(power(greatest(r.ovr - 30, 1), 2.6) * 360)', 'npc_salary(r.ovr), npc_value(r.ovr, r.age) * 2'],
    ['apply_real_squads', 'salary = round(power(greatest(p.overall - 30, 1), 2.2) * 40), release_clause = round(power(greatest(p.overall - 30, 1), 2.6) * 360)', 'salary = npc_salary(p.overall), release_clause = npc_value(p.overall, p.age) * 2'],
    -- SoFIFA: salário vem em euro -> reais
    ['apply_sofifa', 'case when r.salary > 0 then r.salary else round(power(greatest(r.ovr - 30, 1), 2.2) * 40) end', 'case when r.salary > 0 then round(r.salary * eur_brl() / 100) * 100 else npc_salary(r.ovr) end'],
    -- transferência: fee em euro, caixa em reais
    ['complete_transfer', 'if b.budget < o.fee then', 'if b.budget < o.fee * eur_brl() then'],
    ['complete_transfer', 'update clubs set budget = budget - o.fee where id = b.id;', 'update clubs set budget = budget - o.fee * eur_brl() where id = b.id;'],
    ['complete_transfer', '(b.id, se.id, -o.fee, ''transferencia''', '(b.id, se.id, -o.fee * eur_brl(), ''transferencia'''],
    ['complete_transfer', 'update clubs set budget = budget + o.fee where id = s.id;', 'update clubs set budget = budget + o.fee * eur_brl() where id = s.id;'],
    ['complete_transfer', '(s.id, se.id, o.fee, ''transferencia''', '(s.id, se.id, o.fee * eur_brl(), ''transferencia'''],
    ['complete_transfer', '''Negócio de '' || brl(o.fee)', '''Negócio de '' || eur(o.fee)'],
    ['complete_transfer', 'brl(nullif(o.fee, 0))', 'eur(nullif(o.fee, 0))'],
    ['complete_transfer', 'greatest(o.fee * 2, p.market_value * 2, 200000)', 'greatest(o.fee * 2, p.market_value * 2, 50000)'],
    ['make_offer', 'if fee > b.budget then raise exception ''O caixa do clube tem % e a proposta é de %'', brl(b.budget), brl(fee); end if;',
                   'if fee * eur_brl() > b.budget then raise exception ''O caixa do clube tem % e a proposta é de % (%)'', brl(b.budget), eur(fee), brl((fee * eur_brl())::bigint); end if;'],
    ['make_offer', 'brl(fee)', 'eur(fee)'],
    ['respond_offer', 'raise exception ''A contraproposta tem que ser maior que a oferta (%)'', brl(o.fee)', 'raise exception ''A contraproposta tem que ser maior que a oferta (%)'', eur(o.fee)'],
    ['respond_offer', '''O clube pede '' || brl(p_value)', '''O clube pede '' || eur(p_value)'],
    ['respond_offer', 'budget from clubs where id = o.buyer_club_id) < o.counter_fee then raise exception ''Sem caixa para pagar %'', brl(o.counter_fee)',
                      'budget from clubs where id = o.buyer_club_id) < o.counter_fee * eur_brl() then raise exception ''Sem caixa para pagar %'', eur(o.counter_fee)'],
    ['ai_seller_respond', '''Por menos de '' || brl(ask)', '''Por menos de '' || eur(ask)'],
    ['asking_price', 'greatest(20000, round(greatest(p.market_value, 30000)', 'greatest(5000, round(greatest(p.market_value, 10000)'],
    ['market_tick', 'greatest(r.market_value, 30000)', 'greatest(r.market_value, 10000)'],
    ['market_tick', 'c.budget >= fee * 1.5', 'c.budget >= fee * eur_brl() * 1.5'],
    ['market_tick', 'brl(fee)', 'eur(fee)']
  ];
  i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = edits[i][1];
    if def is null then raise exception 'Função % não existe', edits[i][1]; end if;
    if position(edits[i][2] in def) = 0 then raise exception 'Trecho não achado em %: %', edits[i][1], edits[i][2]; end if;
    nw := replace(def, edits[i][2], edits[i][3]);
    execute nw;
  end loop;
end $mig$;

-- ------------------------------------------------------------ corrige os dados existentes
-- ofertas abertas foram feitas na escala antiga: cancela
update transfer_offers set status = 'cancelada', reply = 'Valores de mercado agora são em euro. Faça uma nova proposta.', responded_at = now()
 where status in ('pendente','aceita_clube','contraproposta');

-- valor dos NPCs pela curva nova (o gatilho recalcula)
update players set attrs = attrs where user_id is null;

-- jogadores reais com valor do SoFIFA (euro): volta o valor deles
update players p set market_value = s.value
  from (select distinct on (p2.id) p2.id, s2.value
          from players p2
          join clubs c on c.world_id = p2.world_id and c.kind = 'real'
          join real_sofifa s2 on s2.tag = c.tag and s2.wiki = p2.wiki_title
         where p2.is_real and p2.user_id is null and s2.value > 0
         order by p2.id) s
 where p.id = s.id;

-- contratos dos NPCs: salário em reais pela curva (SoFIFA x 6), multa = 2x o valor em euro
update contracts k set
  salary = coalesce((select round(max(s.salary) * eur_brl() / 100) * 100
                       from clubs c join real_sofifa s on s.tag = c.tag and s.wiki = p.wiki_title
                      where c.world_id = p.world_id and c.kind = 'real' and s.salary > 0), npc_salary(p.overall)),
  release_clause = greatest(p.market_value * 2, 50000)
  from players p
 where k.player_id = p.id and k.status = 'ativo' and p.user_id is null and p.career = 'jogador';

commit;
