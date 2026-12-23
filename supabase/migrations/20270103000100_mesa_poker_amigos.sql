-- PÔQUER ENTRE AMIGOS: uma mesa de Texas Hold'em por save, até 6 humanos, com o dinheiro do jogo.
-- O banco embaralha, guarda as cartas e controla a vez: ninguém consegue ver a mão do outro.
-- O dinheiro só troca de mão entre os jogadores (a mesa não cria nem some com nada).
-- Só cria coisas novas; não mexe em dado de ninguém.
begin;
set local lock_timeout = '5s';

create table if not exists mesa_poker (
  world_id uuid primary key references worlds(id) on delete cascade,
  bb bigint not null default 20,               -- big blind (o small é a metade)
  fase text not null default 'espera' check (fase in ('espera','jogo','fim')),
  mao int not null default 0, turno int not null default 0, versao bigint not null default 0,
  dealer int not null default 0, vez int, rua int not null default 0,
  board int[] not null default '{}',           -- as 5 cartas já sorteadas; a tela só recebe as abertas
  cur bigint not null default 0, min_r bigint not null default 0,
  prazo timestamptz, res jsonb
);
create table if not exists mesa_poker_lugares (
  world_id uuid not null references mesa_poker(world_id) on delete cascade,
  lugar int not null check (lugar between 1 and 6),
  player_id uuid not null unique references players(id) on delete cascade,
  nome text not null,
  stack bigint not null default 0 check (stack >= 0),
  entrou bigint not null default 0, sacou bigint not null default 0,   -- quanto trouxe e quanto já levou
  na_mao boolean not null default false, correu boolean not null default false, agiu boolean not null default false,
  mostra boolean not null default false, saindo boolean not null default false,
  aposta bigint not null default 0, total bigint not null default 0,   -- nesta rua / nesta mão
  cartas int[] not null default '{}', fala text not null default '', faltas int not null default 0,
  visto timestamptz not null default clock_timestamp(),
  primary key (world_id, lugar)
);
-- sem nenhuma política: só as funções abaixo leem e gravam (as cartas são segredo)
alter table mesa_poker enable row level security;
alter table mesa_poker_lugares enable row level security;
revoke all on mesa_poker, mesa_poker_lugares from anon, authenticated;

-- avisa quem está na cidade que a mesa mudou (só o número da versão, nunca as cartas)
create or replace function mp_avisar(w uuid, p_aviso text default null, p_de uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  update mesa_poker set versao = versao + 1 where world_id = w returning versao into v;
  perform realtime.send(jsonb_build_object('v', v, 'aviso', p_aviso, 'de', p_de), 'poker', 'cidade-' || w, false);
end $$;

-- devolve as fichas pra conta
create or replace function mp_pagar(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s bigint;
begin
  select stack into s from mesa_poker_lugares where player_id = p_player for update;
  if coalesce(s, 0) = 0 then return; end if;
  update mesa_poker_lugares set stack = 0, sacou = sacou + s where player_id = p_player;
  update players set money = money + s where id = p_player;
end $$;

-- levanta da mesa: paga, anota no extrato e libera a cadeira
create or replace function mp_levantar(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l mesa_poker_lugares; d date;
begin
  perform mp_pagar(p_player);
  delete from mesa_poker_lugares where player_id = p_player returning * into l;
  if l.player_id is null then return; end if;
  select game_date into d from worlds where id = l.world_id;
  if l.sacou <> l.entrou then
    insert into life_log (player_id, day, slot, action, data)
    values (p_player, coalesce(d, sp_today()), 'cassino', 'poker com amigos', jsonb_build_object('delta', l.sacou - l.entrou));
  end if;
end $$;

-- fim da mão: reparte o pote (e os potes paralelos de quem foi all-in)
create or replace function mp_fim(w uuid, p_mostrar boolean, p_abriu int) returns void
language plpgsql security definer set search_path = public as $$
declare m mesa_poker; lv bigint; ant bigint := 0; amt bigint; pagantes int; el int[]; ult int[]; best bigint; n int; i int;
  ganho jsonb := '{}'; sc jsonb := '{}'; r record; parte bigint; resto bigint; v bigint;
begin
  select * into m from mesa_poker where world_id = w;
  if p_mostrar then
    for r in select lugar, cartas from mesa_poker_lugares where world_id = w and na_mao and not correu loop
      sc := sc || jsonb_build_object(r.lugar::text, poker_best(r.cartas || m.board));
    end loop;
    update mesa_poker_lugares set mostra = true where world_id = w and na_mao and not correu;
  end if;
  for lv in select distinct total from mesa_poker_lugares where world_id = w and na_mao and total > 0 order by 1 loop
    select sum(least(total, lv) - least(total, ant)), count(*) filter (where total >= lv) into amt, pagantes
      from mesa_poker_lugares where world_id = w and na_mao;
    select array_agg(lugar order by (lugar - m.dealer + 5) % 6) into el
      from mesa_poker_lugares where world_id = w and na_mao and not correu and total >= lv;
    if el is null then
      el := coalesce(ult, (select array_agg(lugar order by (lugar - m.dealer + 5) % 6) from mesa_poker_lugares where world_id = w and na_mao and not correu));
    end if;
    if p_mostrar then
      best := (select max((sc->>(x::text))::bigint) from unnest(el) x);
      select array_agg(x order by o) into el from unnest(el) with ordinality u(x, o) where (sc->>(x::text))::bigint = best;
    end if;
    ult := el; n := array_length(el, 1); parte := amt / n; resto := amt - parte * n;
    for i in 1 .. n loop
      v := parte + case when i = 1 then resto else 0 end;
      update mesa_poker_lugares set stack = stack + v where world_id = w and lugar = el[i];
      -- aposta que ninguém pagou só volta: não conta como prêmio
      if pagantes > 1 then ganho := ganho || jsonb_build_object(el[i]::text, coalesce((ganho->>(el[i]::text))::bigint, 0) + v); end if;
    end loop;
    ant := lv;
  end loop;
  update mesa_poker_lugares set aposta = 0, total = 0, agiu = false where world_id = w;
  update mesa_poker set fase = 'fim', vez = null, cur = 0, rua = case when p_mostrar then 3 else rua end,
         res = jsonb_build_object('ganho', ganho, 'mostrou', p_mostrar, 'de', p_abriu),
         prazo = clock_timestamp() + make_interval(secs => case when p_mostrar then 8 + (3 - p_abriu) * 1.4 else 5 end)
   where world_id = w;
end $$;

-- depois de cada jogada: passa a vez, abre a próxima rua ou termina a mão
create or replace function mp_andar(w uuid, p_de int) returns void
language plpgsql security definer set search_path = public as $$
declare m mesa_poker; de int := p_de; vivos int; livres int; prox int; abriu int;
begin
  loop
    select * into m from mesa_poker where world_id = w;
    select count(*), count(*) filter (where stack > 0) into vivos, livres
      from mesa_poker_lugares where world_id = w and na_mao and not correu;
    if vivos <= 1 then perform mp_fim(w, false, m.rua); return; end if;
    select lugar into prox from mesa_poker_lugares
     where world_id = w and na_mao and not correu and stack > 0 and (aposta < m.cur or (not agiu and livres > 1))
     order by (lugar - de + 5) % 6 limit 1;
    if prox is not null then
      update mesa_poker set vez = prox, turno = turno + 1, prazo = clock_timestamp() + interval '25 seconds' where world_id = w;
      return;
    end if;
    abriu := m.rua;
    if m.rua = 3 or livres <= 1 then perform mp_fim(w, true, abriu); return; end if;   -- todos all-in: abre tudo
    update mesa_poker_lugares set aposta = 0, agiu = false, fala = case when correu or stack = 0 then fala else '' end where world_id = w and na_mao;
    update mesa_poker set rua = rua + 1, cur = 0, min_r = bb where world_id = w;
    de := m.dealer;
  end loop;
end $$;

create or replace function mp_apostar(w uuid, p_lugar int, p_valor bigint) returns void
language sql security definer set search_path = public as $$
  update mesa_poker_lugares set stack = stack - least(stack, p_valor), aposta = aposta + least(stack, p_valor), total = total + least(stack, p_valor)
   where world_id = w and lugar = p_lugar
$$;

-- começa outra mão (ou espera, se não tem dois com fichas)
create or replace function mp_nova_mao(w uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m mesa_poker; r record; cs int[]; k int := 0; n int; d int; sb int; bbl int;
begin
  for r in select player_id from mesa_poker_lugares where world_id = w
            and (saindo or faltas >= 2 or visto < clock_timestamp() - interval '75 seconds') loop
    perform mp_levantar(r.player_id);
  end loop;
  update mesa_poker_lugares set na_mao = stack > 0, correu = false, agiu = false, mostra = false, aposta = 0, total = 0, cartas = '{}', fala = '' where world_id = w;
  select count(*) into n from mesa_poker_lugares where world_id = w and na_mao;
  if n < 2 then
    update mesa_poker_lugares set na_mao = false where world_id = w;
    update mesa_poker set fase = 'espera', vez = null, prazo = null, res = null, board = '{}', rua = 0, cur = 0 where world_id = w;
    return;
  end if;
  select * into m from mesa_poker where world_id = w;
  select array_agg(c) into cs from (select c from generate_series(0, 51) c order by gen_random_uuid() limit 17) x;
  for r in select lugar from mesa_poker_lugares where world_id = w and na_mao order by lugar loop
    update mesa_poker_lugares set cartas = cs[6 + k * 2 : 7 + k * 2] where world_id = w and lugar = r.lugar; k := k + 1;
  end loop;
  select lugar into d from mesa_poker_lugares where world_id = w and na_mao order by (lugar - m.dealer + 5) % 6 limit 1;
  if n = 2 then sb := d;   -- mano a mano: o dealer paga o small
  else select lugar into sb from mesa_poker_lugares where world_id = w and na_mao order by (lugar - d + 5) % 6 limit 1; end if;
  select lugar into bbl from mesa_poker_lugares where world_id = w and na_mao order by (lugar - sb + 5) % 6 limit 1;
  perform mp_apostar(w, sb, m.bb / 2); perform mp_apostar(w, bbl, m.bb);
  update mesa_poker_lugares set fala = case lugar when sb then 'Small blind' else 'Big blind' end where world_id = w and lugar in (sb, bbl);
  update mesa_poker set fase = 'jogo', mao = mao + 1, dealer = d, rua = 0, board = cs[1:5], cur = m.bb, min_r = m.bb, res = null where world_id = w;
  perform mp_andar(w, bbl);
end $$;

create or replace function mp_jogar(w uuid, p_lugar int, p_acao text, p_valor bigint) returns void
language plpgsql security definer set search_path = public as $$
declare m mesa_poker; l mesa_poker_lugares; pagar bigint; maxi bigint; alvo bigint; f text;
begin
  select * into m from mesa_poker where world_id = w;
  select * into l from mesa_poker_lugares where world_id = w and lugar = p_lugar;
  pagar := m.cur - l.aposta; maxi := l.aposta + l.stack;
  if p_acao = 'fold' then
    update mesa_poker_lugares set correu = true, agiu = true, fala = 'Desistiu' where world_id = w and lugar = p_lugar;
  elsif p_acao = 'call' then
    perform mp_apostar(w, p_lugar, greatest(0, pagar));
    update mesa_poker_lugares set agiu = true, fala = case when pagar <= 0 then 'Mesa' when stack = 0 then 'ALL-IN!' else 'Pagou' end where world_id = w and lugar = p_lugar;
  elsif p_acao = 'raise' then
    alvo := least(coalesce(p_valor, 0), maxi);
    if alvo <= m.cur then raise exception 'Aposta baixa demais'; end if;
    if alvo < maxi and alvo < m.cur + greatest(m.min_r, m.bb) then raise exception 'O mínimo é %', brl(m.cur + greatest(m.min_r, m.bb)); end if;
    if not exists (select 1 from mesa_poker_lugares where world_id = w and na_mao and not correu and stack > 0 and lugar <> p_lugar) then
      raise exception 'Todos já estão all-in: pague ou desista'; end if;
    perform mp_apostar(w, p_lugar, alvo - l.aposta);
    f := case when alvo = maxi then 'ALL-IN!' when m.cur = 0 then 'Apostou' else 'Aumentou' end;
    update mesa_poker_lugares set agiu = (lugar = p_lugar) where world_id = w and na_mao;
    update mesa_poker_lugares set fala = f where world_id = w and lugar = p_lugar;
    update mesa_poker set cur = alvo, min_r = greatest(min_r, alvo - m.cur) where world_id = w;
  else raise exception 'Jogada inválida'; end if;
  perform mp_andar(w, p_lugar);
end $$;

-- o relógio da mesa: quem demora passa ou desiste; quem sumiu levanta e recebe as fichas de volta
create or replace function mp_relogio(w uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare m mesa_poker; l mesa_poker_lugares; r record; mudou boolean := false; agora timestamptz := clock_timestamp();
begin
  select * into m from mesa_poker where world_id = w;
  if not exists (select 1 from mesa_poker_lugares where world_id = w) then return false; end if;
  -- todo mundo caiu no meio: a mão é cancelada e cada um recebe o que era seu
  if (select max(visto) from mesa_poker_lugares where world_id = w) < agora - interval '90 seconds' then
    update mesa_poker_lugares set stack = stack + total, total = 0, aposta = 0 where world_id = w;
    for r in select player_id from mesa_poker_lugares where world_id = w loop perform mp_levantar(r.player_id); end loop;
    update mesa_poker set fase = 'espera', vez = null, prazo = null, res = null, board = '{}', rua = 0, cur = 0 where world_id = w;
    return true;
  end if;
  if m.fase = 'jogo' and (m.prazo < agora - interval '1 second' or not exists (select 1 from mesa_poker_lugares where world_id = w and lugar = m.vez)) then
    select * into l from mesa_poker_lugares where world_id = w and lugar = m.vez;
    if l.player_id is null then perform mp_andar(w, coalesce(m.vez, m.dealer));
    else
      update mesa_poker_lugares set faltas = faltas + 1 where world_id = w and lugar = m.vez;
      perform mp_jogar(w, m.vez, case when l.aposta >= m.cur then 'call' else 'fold' end, 0);
    end if;
    return true;
  end if;
  if m.fase = 'fim' and m.prazo < agora then perform mp_nova_mao(w); return true; end if;
  if m.fase = 'espera' then
    for r in select player_id from mesa_poker_lugares where world_id = w and visto < agora - interval '75 seconds' loop
      perform mp_levantar(r.player_id); mudou := true;
    end loop;
    if (select count(*) from mesa_poker_lugares where world_id = w and stack > 0) < 2 then
      if m.prazo is not null then update mesa_poker set prazo = null where world_id = w; mudou := true; end if;
    elsif m.prazo is null then update mesa_poker set prazo = agora + interval '4 seconds' where world_id = w; mudou := true;
    elsif m.prazo < agora then perform mp_nova_mao(w); mudou := true; end if;
  end if;
  return mudou;
end $$;

-- o que cada um pode ver: as próprias cartas, e as dos outros só quando a mão é mostrada
create or replace function mp_estado(w uuid, eu uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('v', m.versao, 'bb', m.bb, 'fase', m.fase, 'mao', m.mao, 'turno', m.turno, 'dealer', m.dealer, 'vez', m.vez,
    'rua', m.rua, 'cur', m.cur, 'min_r', greatest(m.min_r, m.bb), 'res', m.res,
    'board', to_jsonb(m.board[1 : case m.rua when 0 then 0 when 1 then 3 when 2 then 4 else 5 end]),
    'resta', case when m.prazo is null then null else round(extract(epoch from m.prazo - clock_timestamp())::numeric, 2) end,
    'eu', (select lugar from mesa_poker_lugares where player_id = eu and world_id = w and not saindo),
    'saldo', (select money from players where id = eu),
    'noite', exists (select 1 from life_log where player_id = eu and day = sp_today() and slot = 'noite' and action = 'cassino'),
    'lugares', (select coalesce(jsonb_agg(jsonb_build_object('l', lugar, 'id', player_id, 'nome', nome, 'stack', stack, 'aposta', aposta, 'total', total,
        'na_mao', na_mao, 'correu', correu, 'fala', fala, 'saindo', saindo, 'trouxe', entrou,
        'cartas', case when na_mao and (player_id = eu or mostra) then to_jsonb(cartas) end) order by lugar), '[]')
      from mesa_poker_lugares where world_id = w))
  from mesa_poker m where m.world_id = w
$$;

-- p_acao: olhar (só espia), ver (estou na mesa), sentar (p_valor = fichas, p_nivel = big blind se a mesa está vazia),
--         recarregar, sair, fold, call (também é "mesa"), raise (p_valor = aposta total na rua)
create or replace function mesa_poker_jogar(p_acao text, p_valor bigint default 0, p_nivel int default 20, p_turno int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w uuid := current_world_id(); me players; m mesa_poker; l mesa_poker_lugares; livre int; mudou boolean; aviso text;
begin
  select * into me from players where id = my_player_id();
  if me.id is null or me.user_id is null then raise exception 'Crie seu personagem primeiro'; end if;
  insert into mesa_poker (world_id) values (w) on conflict do nothing;
  select * into m from mesa_poker where world_id = w for update;   -- um de cada vez na mesa
  if p_acao <> 'olhar' then update mesa_poker_lugares set visto = clock_timestamp() where player_id = me.id; end if;
  mudou := mp_relogio(w);
  select * into m from mesa_poker where world_id = w;
  select * into l from mesa_poker_lugares where player_id = me.id;

  if p_acao in ('olhar', 'ver') then null;
  elsif p_acao = 'sentar' then
    if l.player_id is not null then
      if l.saindo then raise exception 'Espere esta mão acabar para sentar de novo'; end if;
      raise exception 'Você já está na mesa';
    end if;
    if not exists (select 1 from life_log where player_id = me.id and day = sp_today() and slot = 'noite' and action = 'cassino') then
      raise exception 'O cassino é a sua noite: entre nele à noite primeiro'; end if;
    if not exists (select 1 from mesa_poker_lugares where world_id = w) then
      if p_nivel is null or p_nivel not in (20, 100, 500) then raise exception 'Escolha o valor da mesa'; end if;
      update mesa_poker set bb = p_nivel, fase = 'espera', prazo = null, res = null, board = '{}', vez = null, rua = 0, cur = 0 where world_id = w;
      m.bb := p_nivel;
      aviso := me.nickname || ' abriu a mesa de pôquer no cassino';
    else aviso := me.nickname || ' sentou na mesa de pôquer'; end if;
    if p_valor is null or p_valor < m.bb * 20 or p_valor > m.bb * 100 then raise exception 'Entrada de % a %', brl(m.bb * 20), brl(m.bb * 100); end if;
    select i into livre from generate_series(1, 6) i where not exists (select 1 from mesa_poker_lugares where world_id = w and lugar = i) order by i limit 1;
    if livre is null then raise exception 'A mesa está cheia'; end if;
    update players set money = money - p_valor where id = me.id and money >= p_valor;
    if not found then raise exception 'Dinheiro insuficiente'; end if;
    insert into mesa_poker_lugares (world_id, lugar, player_id, nome, stack, entrou) values (w, livre, me.id, me.nickname, p_valor, p_valor);
    perform mp_relogio(w); mudou := true;
  elsif p_acao = 'sair' then
    if l.player_id is not null and not l.saindo then
      mudou := true;
      if m.fase = 'jogo' and l.na_mao and l.total + l.stack > 0 then
        if not l.correu and l.stack > 0 then   -- desiste da mão; quem está all-in continua concorrendo ao pote
          if m.vez = l.lugar then perform mp_jogar(w, l.lugar, 'fold', 0);
          else
            update mesa_poker_lugares set correu = true, fala = 'Saiu' where player_id = me.id;
            if (select count(*) from mesa_poker_lugares where world_id = w and na_mao and not correu) <= 1 then perform mp_andar(w, l.lugar); end if;
          end if;
        end if;
        select fase into m.fase from mesa_poker where world_id = w;
      end if;
      -- com a mão rolando, as apostas dele ainda estão no pote: a cadeira só some no fim
      if m.fase = 'jogo' and l.na_mao then
        update mesa_poker_lugares set saindo = true where player_id = me.id; perform mp_pagar(me.id);
      else perform mp_levantar(me.id); end if;
      perform mp_relogio(w);
    end if;
  else
    if l.player_id is null or l.saindo then raise exception 'Você não está na mesa'; end if;
    if p_acao = 'recarregar' then
      if l.na_mao and m.fase = 'jogo' then raise exception 'Só entre uma mão e outra'; end if;
      if l.stack >= m.bb * 20 then raise exception 'Você ainda tem fichas'; end if;
      if p_valor is null or p_valor < m.bb * 20 or l.stack + p_valor > m.bb * 100 then raise exception 'Entrada de % a %', brl(m.bb * 20), brl(m.bb * 100); end if;
      update players set money = money - p_valor where id = me.id and money >= p_valor;
      if not found then raise exception 'Dinheiro insuficiente'; end if;
      update mesa_poker_lugares set stack = stack + p_valor, entrou = entrou + p_valor where player_id = me.id;
      perform mp_relogio(w); mudou := true;
    elsif p_acao in ('fold', 'call', 'raise') then
      if m.fase <> 'jogo' or m.vez is distinct from l.lugar or (p_turno is not null and p_turno <> m.turno) then raise exception 'Não é a sua vez'; end if;
      update mesa_poker_lugares set faltas = 0 where player_id = me.id;
      perform mp_jogar(w, l.lugar, p_acao, p_valor); mudou := true;
    else raise exception 'Jogada inválida'; end if;
  end if;
  if mudou then perform mp_avisar(w, aviso, case when aviso is not null then me.id end); end if;
  return mp_estado(w, me.id);
end $$;

revoke execute on function mp_avisar(uuid, text, uuid), mp_pagar(uuid), mp_levantar(uuid), mp_fim(uuid, boolean, int), mp_andar(uuid, int),
  mp_apostar(uuid, int, bigint), mp_nova_mao(uuid), mp_jogar(uuid, int, text, bigint), mp_relogio(uuid), mp_estado(uuid, uuid) from public, anon, authenticated;
revoke execute on function mesa_poker_jogar(text, bigint, int, int) from public, anon;
grant execute on function mesa_poker_jogar(text, bigint, int, int) to authenticated;

commit;
