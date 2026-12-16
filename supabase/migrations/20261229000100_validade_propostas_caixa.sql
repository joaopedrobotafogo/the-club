-- ============================================================
-- THE CLUB — VALIDADE DAS PROPOSTAS + CAIXA DOS CLUBES x6 (16/12)
-- * toda proposta tem validade (data do calendário do jogo): quem propõe escolhe de 1 a 15 dias
--   (padrão 5); as propostas da IA vêm com 5 dias. Passou da data, expira no tick do dia.
-- * caixa dos clubes e base das divisões x6 (as transferências agora são em euro, 1 € = R$ 6)
-- ============================================================
begin;

alter table transfer_offers add column if not exists valid_until date;

do $mig$
declare def text; nw text; i int;
  edits text[][] := array[
    -- make_offer ganha p_valid_days e grava a validade
    ['make_offer', 'p_release boolean DEFAULT false)', 'p_release boolean DEFAULT false, p_valid_days int DEFAULT 5)'],
    ['make_offer', 'game_day, release)', 'game_day, release, valid_until)'],
    ['make_offer', 'w.game_date, coalesce(p_release, false))', 'w.game_date, coalesce(p_release, false), w.game_date + least(greatest(coalesce(p_valid_days, 5), 1), 15))'],
    -- mercado da IA: oferta vale 5 dias e vence pela data
    ['market_tick', 'game_day is not null and w.game_date - game_day >= 5', 'game_day is not null and w.game_date > coalesce(valid_until, game_day + 5)'],
    ['market_tick', '(prazo de 5 dias acabou)', '(a proposta venceu)'],
    ['market_tick', 'status, game_day, message)', 'status, game_day, valid_until, message)'],
    ['market_tick', 'st, w.game_date,', 'st, w.game_date, w.game_date + 5,'],
    -- a validade vai para a tela
    ['offer_json', '''day'', o.game_day,', '''day'', o.game_day, ''valid_until'', coalesce(o.valid_until, o.game_day + 5),']
  ];
begin
  for i in 1 .. array_length(edits, 1) loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = edits[i][1];
    if def is null then raise exception 'Função % não existe', edits[i][1]; end if;
    if position(edits[i][2] in def) = 0 then raise exception 'Trecho não achado em %: %', edits[i][1], edits[i][2]; end if;
    def := replace(def, edits[i][2], edits[i][3]);
    -- make_offer: a troca da assinatura cria uma função nova (as seguintes editam a nova)
    execute def;
    if edits[i][1] = 'make_offer' and i = 1 then
      drop function make_offer(uuid, bigint, bigint, int, text, boolean);
    end if;
  end loop;
end $mig$;

grant execute on function make_offer(uuid, bigint, bigint, int, text, boolean, int) to authenticated;

-- caixa dos clubes e base das divisões x6
update clubs set budget = budget * 6;
update divisions set base_budget = base_budget * 6;

commit;
