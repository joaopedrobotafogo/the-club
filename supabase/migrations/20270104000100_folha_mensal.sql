-- Salário como na vida real: 40% no dia 20 (adiantamento) e 60% no dia 5 do mês seguinte (saldo), no calendário do jogo.
-- Quem paga é o PRESIDENTE, na Diretoria > Pagamentos. Não pagou: ninguém recebe, a moral cai e o elenco reclama.
-- Clube sem presidente humano paga sozinho no dia (se tiver caixa). Humano em clube da IA recebe sozinho no dia.
-- A partida deixa de pagar 1/10 do salário.

create table if not exists salary_bills (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  part text not null check (part in ('adiantamento','saldo')),
  ref_month date not null,          -- 1º dia do mês trabalhado
  due_on date not null,             -- dia do jogo em que vence
  paid_on date,                     -- dia do jogo em que foi paga
  paid_by uuid references players(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (club_id, due_on)
);
create index if not exists salary_bills_open on salary_bills (club_id) where paid_on is null;
create table if not exists salary_items (
  bill_id uuid not null references salary_bills(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  amount bigint not null check (amount >= 0),
  primary key (bill_id, player_id)
);
create index if not exists salary_items_player on salary_items (player_id);
create table if not exists salary_claims (   -- cobrança do jogador ao presidente: uma por dia do jogo
  player_id uuid not null references players(id) on delete cascade,
  day date not null,
  primary key (player_id, day)
);
alter table salary_bills enable row level security;    -- só pelas funções abaixo
alter table salary_items enable row level security;
alter table salary_claims enable row level security;
revoke all on salary_bills, salary_items, salary_claims from anon, authenticated;
select live_attach('salary_bills', 'clube', 'club');

-- 60% é o resto, pra soma dos dois dar o salário certinho
create or replace function salary_part(p_salary bigint, p_part text) returns bigint language sql immutable as $$
  select case p_part when 'adiantamento' then p_salary * 40 / 100 else p_salary - p_salary * 40 / 100 end
$$;

create or replace function human_president(p_club uuid) returns uuid language sql stable security definer set search_path = public as $$
  select r.player_id from club_roles r join players p on p.id = r.player_id
   where r.club_id = p_club and r.role = 'presidente' and r.ended_at is null and p.user_id is not null limit 1
$$;

-- paga uma folha inteira (uso interno)
create or replace function settle_salary_bill(p_bill uuid, p_by uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare b salary_bills; c clubs; tot bigint; gd date; late int; nome text;
begin
  select * into b from salary_bills where id = p_bill;
  if b.id is null then raise exception 'Folha não encontrada'; end if;
  select * into c from clubs where id = b.club_id for update;
  select * into b from salary_bills where id = p_bill for update;
  if b.paid_on is not null then raise exception 'Essa folha já foi paga'; end if;
  select coalesce(sum(amount), 0) into tot from salary_items where bill_id = b.id;
  if c.budget < tot then raise exception 'O caixa do clube não cobre a folha: faltam %', brl(tot - c.budget); end if;
  select game_date into gd from worlds where id = c.world_id;
  late := greatest(0, gd - b.due_on);
  nome := case b.part when 'adiantamento' then 'Adiantamento (40%)' else 'Saldo do salário (60%)' end;
  update salary_bills set paid_on = gd, paid_by = p_by where id = b.id;
  update clubs set budget = budget - tot where id = c.id;
  insert into finance_ledger (club_id, season_id, amount, kind, description)
  values (c.id, (select current_season_id from worlds where id = c.world_id), -tot, 'salario', nome || ' de ' || to_char(b.ref_month, 'MM/YYYY'));
  update players p set money = p.money + i.amount from salary_items i where i.bill_id = b.id and i.player_id = p.id and p.user_id is not null;
  if late > 0 then
    update players p set morale = least(100, p.morale + 5) from salary_items i where i.bill_id = b.id and i.player_id = p.id;
  end if;
  insert into day_news (player_id, day, kind, title, body)
  select p.id, gd, 'salario', 'Caiu na conta: ' || brl(i.amount), nome || ' de ' || to_char(b.ref_month, 'MM/YYYY') || case when late > 0 then ', com ' || late || ' dia(s) de atraso.' else '.' end
    from salary_items i join players p on p.id = i.player_id where i.bill_id = b.id and p.user_id is not null;
  insert into locker_messages (club_id, kind, body)
  values (c.id, 'sistema', 'Salário pago: ' || lower(nome) || ' de ' || to_char(b.ref_month, 'MM/YYYY') || case when late > 0 then ', com ' || late || ' dia(s) de atraso.' else '.' end);
  return tot;
end $$;

-- roda a cada dia do jogo
create or replace function salary_tick(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gd date; d date; parte text; ref date; c record; b record; bid uuid; late int; npc uuid;
begin
  select game_date into gd from worlds where id = p_world;
  -- a folha abre 3 dias antes de vencer, pra dar tempo do presidente pagar em dia
  for d in select x::date from generate_series(gd, gd + 3, interval '1 day') x where extract(day from x) in (5, 20) loop
    parte := case when extract(day from d) = 20 then 'adiantamento' else 'saldo' end;
    ref := case when parte = 'adiantamento' then date_trunc('month', d)::date else (date_trunc('month', d) - interval '1 month')::date end;
    for c in select id from clubs where world_id = p_world and kind = 'usuario' and status <> 'fora' loop
      bid := null;
      insert into salary_bills (club_id, part, ref_month, due_on) values (c.id, parte, ref, d) on conflict (club_id, due_on) do nothing returning id into bid;
      if bid is null then continue; end if;
      insert into salary_items (bill_id, player_id, amount)
      select bid, p.id, salary_part(max(k.salary), parte) from contracts k join players p on p.id = k.player_id
       where k.club_id = c.id and k.status = 'ativo' and p.club_id = c.id group by p.id;
      insert into day_news (player_id, day, kind, title, body)
      select human_president(c.id), gd, 'salario', 'Folha para pagar até ' || to_char(d, 'DD/MM'),
             'São ' || brl((select coalesce(sum(amount), 0)::bigint from salary_items where bill_id = bid)) || '. Pague em Diretoria > Pagamentos.'
       where human_president(c.id) is not null;
    end loop;
  end loop;

  -- humano em clube da IA: cai sozinho no dia
  if extract(day from gd) in (5, 20) then
    parte := case when extract(day from gd) = 20 then 'adiantamento' else 'saldo' end;
    for b in select p.id, salary_part(max(k.salary), parte) v from players p join clubs cl on cl.id = p.club_id and cl.kind <> 'usuario'
               join contracts k on k.player_id = p.id and k.club_id = p.club_id and k.status = 'ativo'
              where p.world_id = p_world and p.user_id is not null group by p.id loop
      update players set money = money + b.v where id = b.id;
      insert into day_news (player_id, day, kind, title, body)
      values (b.id, gd, 'salario', 'Caiu na conta: ' || brl(b.v), case parte when 'adiantamento' then 'Adiantamento (40%).' else 'Saldo do salário (60%).' end);
    end loop;
  end if;

  for b in select s.*, cl.budget, (select coalesce(sum(amount), 0) from salary_items where bill_id = s.id) tot
             from salary_bills s join clubs cl on cl.id = s.club_id
            where cl.world_id = p_world and s.paid_on is null and s.due_on <= gd order by s.due_on loop
    -- sem presidente humano, a diretoria paga sozinha se o caixa der (relê o caixa: pode ter pago outra folha agora)
    if human_president(b.club_id) is null and (select budget from clubs where id = b.club_id) >= b.tot then
      perform settle_salary_bill(b.id, null); continue;
    end if;
    late := gd - b.due_on;
    if late <= 0 then continue; end if;
    -- atrasou: a moral de quem não recebeu cai 2 por dia (o atraso sozinho não derruba abaixo de 20)
    update players p set morale = greatest(20, p.morale - 2) from salary_items i
     where i.bill_id = b.id and i.player_id = p.id and p.club_id = b.club_id and p.morale > 20;
    if late = 1 then
      insert into day_news (player_id, day, kind, title, body)
      select p.id, gd, 'salario', 'Seu salário atrasou', 'O presidente não pagou ' || brl(i.amount) || ' que venceu dia ' || to_char(b.due_on, 'DD/MM') || '. Você pode cobrar em Diretoria > Pagamentos.'
        from salary_items i join players p on p.id = i.player_id
       where i.bill_id = b.id and p.user_id is not null and p.club_id = b.club_id and p.id is distinct from human_president(b.club_id);
    end if;
    -- companheiros da IA reclamam no vestiário no 1º dia e depois de 3 em 3
    if late % 3 = 1 then
      select p.id into npc from salary_items i join players p on p.id = i.player_id
       where i.bill_id = b.id and p.user_id is null and p.club_id = b.club_id and p.career = 'jogador' order by random() limit 1;
      if npc is not null then
        insert into locker_messages (club_id, author_player_id, kind, body) values (b.club_id, npc, 'mensagem',
          pick(case when late < 7 then array['Presidente, o salário não caiu. O que houve?', 'Alguém aí recebeu? Aqui não caiu nada.', 'Tenho conta pra pagar, presidente. Cadê o salário?']
                    else array['Já são ' || late || ' dias sem salário. Assim não dá!', late || ' dias de atraso. O grupo está perdendo a paciência.', 'Jogar sem receber é complicado. São ' || late || ' dias, presidente!'] end));
      end if;
    end if;
    if late in (3, 10, 20) then
      perform rel_add(human_president(b.club_id), 'elenco', -5, 'Salários atrasados há ' || late || ' dias');
    end if;
    if late = 10 then
      insert into news (world_id, club_id, kind, title, body)
      select p_world, id, 'noticia', name || ' está com salários atrasados', 'O elenco espera há 10 dias pelo pagamento.' from clubs where id = b.club_id;
    end if;
  end loop;
end $$;

-- botão "Pagar" (só o presidente)
create or replace function pay_salary(p_bill uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := my_player_id(); cl uuid; tot bigint;
begin
  select club_id into cl from salary_bills where id = p_bill;
  if cl is null then raise exception 'Folha não encontrada'; end if;
  if me is null or human_president(cl) is distinct from me then raise exception 'Só o presidente paga os salários'; end if;
  tot := settle_salary_bill(p_bill, me);
  return jsonb_build_object('paid', tot);
end $$;

-- botão "Cobrar o presidente" (quem está com salário atrasado, uma vez por dia do jogo)
create or replace function claim_salary() returns void
language plpgsql security definer set search_path = public as $$
declare me players; gd date; v bigint; dias int; pres uuid;
begin
  select * into me from players where id = my_player_id();
  if me.id is null or me.club_id is null then raise exception 'Você não está em um clube'; end if;
  select game_date into gd from worlds where id = me.world_id;
  select sum(i.amount), max(gd - b.due_on) into v, dias from salary_items i join salary_bills b on b.id = i.bill_id
   where i.player_id = me.id and b.club_id = me.club_id and b.paid_on is null and b.due_on < gd;
  if v is null then raise exception 'Seu salário está em dia'; end if;
  pres := human_president(me.club_id);
  if pres = me.id then raise exception 'O presidente é você: pague a folha'; end if;
  insert into salary_claims (player_id, day) values (me.id, gd) on conflict do nothing;
  if not found then raise exception 'Você já cobrou hoje. Tente de novo amanhã.'; end if;
  insert into locker_messages (club_id, author_player_id, kind, body)
  values (me.club_id, me.id, 'mensagem', 'Presidente, meu salário está atrasado há ' || dias || ' dia(s): ' || brl(v) || '. Quando sai?');
  if pres is not null then
    insert into day_news (player_id, day, kind, title, body)
    values (pres, gd, 'salario', me.nickname || ' cobrou o salário', 'São ' || brl(v) || ' com ' || dias || ' dia(s) de atraso.');
  end if;
end $$;

-- tela Pagamentos e ClubBank
create or replace function salary_view() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me players; gd date; pres uuid;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu personagem primeiro'; end if;
  select game_date into gd from worlds where id = me.world_id;
  pres := human_president(me.club_id);
  return jsonb_build_object(
    'today', gd, 'is_president', coalesce(pres = me.id, false), 'president', (select nickname from players where id = pres),
    'budget', (select budget from clubs where id = me.club_id), 'payroll', club_payroll(me.club_id),
    'claimed', exists (select 1 from salary_claims where player_id = me.id and day = gd),
    'my_late', (select coalesce(sum(i.amount), 0) from salary_items i join salary_bills b on b.id = i.bill_id
                 where i.player_id = me.id and b.club_id = me.club_id and b.paid_on is null and b.due_on < gd),
    'bills', (select coalesce(jsonb_agg(to_jsonb(x) order by x.due_on desc), '[]') from (
       select b.id, b.part, b.ref_month, b.due_on, b.paid_on,
              (select coalesce(sum(amount), 0) from salary_items where bill_id = b.id) total,
              (select count(*) from salary_items where bill_id = b.id) people,
              (select amount from salary_items where bill_id = b.id and player_id = me.id) mine,
              (select jsonb_agg(jsonb_build_object('name', p.nickname, 'human', p.user_id is not null, 'amount', i.amount) order by p.user_id is null, i.amount desc)
                 from salary_items i join players p on p.id = i.player_id where i.bill_id = b.id) items
         from salary_bills b where b.club_id = me.club_id
          and (b.paid_on is null or b.id in (select id from salary_bills where club_id = me.club_id and paid_on is not null order by due_on desc limit 8))) x));
end $$;

-- ---------- a partida não paga mais salário ----------
CREATE OR REPLACE FUNCTION public.club_round_finance(m matches, p_club uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare c clubs; inc bigint := 0; spon bigint := 0; s uuid := m.season_id;
begin
  select * into c from clubs where id = p_club for update;
  if c.kind <> 'usuario' then return; end if;
  if p_club = m.home_club_id and m.crowd is not null then
    inc := coalesce((m.crowd->>'publico')::bigint, 0) * coalesce((m.crowd->>'ticket')::bigint, 10);
    insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, s, inc, 'bilheteria', 'Público de ' || (m.crowd->>'publico'));
  end if;
  if c.sponsor is not null then
    spon := coalesce((c.sponsor->>'per_round')::bigint, 0);
    insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, s, spon, 'patrocinio', c.sponsor->>'name');
  end if;
  update clubs set budget = budget + inc + spon where id = c.id;
end $function$;

do $do$
declare def text; nw text;
begin
  select pg_get_functiondef(oid) into def from pg_proc where proname = 'finish_match' and pronamespace = 'public'::regnamespace;
  nw := regexp_replace(def, 'update players p set money = money \+ coalesce\(\(select k\.salary / 10[^;]*;', '-- salário: dias 20 e 5, pago pelo presidente (salary_tick)' || chr(10));
  if nw = def then raise exception 'finish_match mudou'; end if;
  execute nw;
  select pg_get_functiondef(oid) into def from pg_proc where proname = 'daily_tick' and pronamespace = 'public'::regnamespace;
  if position('salary_tick' in def) = 0 then
    nw := replace(def, 'perform market_tick(p_world);', 'perform salary_tick(p_world);' || chr(10) || '  perform market_tick(p_world);');
    if nw = def then raise exception 'daily_tick mudou'; end if;
    execute nw;
  end if;
end $do$;

revoke execute on function human_president(uuid), settle_salary_bill(uuid, uuid), salary_tick(uuid), pay_salary(uuid), claim_salary(), salary_view() from public, anon, authenticated;
grant execute on function pay_salary(uuid), claim_salary(), salary_view() to authenticated;
