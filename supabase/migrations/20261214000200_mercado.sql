-- ============================================================
-- THE CLUB — MERCADO DE TRANSFERÊNCIAS (14/12)
-- Quem manda no clube (presidente, diretor ou treinador) faz propostas por jogadores de outros clubes
-- ou sem clube. O clube vendedor aceita, recusa ou faz contraproposta (clube da IA responde na hora,
-- clube de humanos decide na tela). Depois o jogador aceita o contrato (NPC decide sozinho; humano
-- decide na tela, podendo pedir outro salário). Multa rescisória pula o clube vendedor.
-- Clubes da IA também fazem propostas pelos humanos e pelos NPCs dos clubes humanos.
-- Propostas sem resposta expiram em 5 dias do calendário do jogo.
-- ============================================================
begin;

alter table transfer_offers add column if not exists counter_fee bigint;
alter table transfer_offers add column if not exists counter_salary bigint;
alter table transfer_offers add column if not exists counter_by text check (counter_by in ('clube','jogador'));
alter table transfer_offers add column if not exists game_day date;
alter table transfer_offers add column if not exists release boolean not null default false;
alter table transfer_offers add column if not exists reply text;
alter table players add column if not exists transfer_listed boolean not null default false;
create index if not exists transfer_offers_player on transfer_offers (player_id, status);
create index if not exists transfer_offers_clubs on transfer_offers (buyer_club_id, seller_club_id, status);

-- clube com humano no comando (presidente, diretor ou treinador)
create or replace function club_human_managed(p_club uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from club_roles r join players p on p.id = r.player_id
                  where r.club_id = p_club and r.ended_at is null and r.role in ('presidente','diretor','treinador') and p.user_id is not null)
$$;
create or replace function can_negotiate(p_club uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p_club is not null and has_club_role(p_club, array['presidente','diretor','treinador'])
$$;
create or replace function current_salary(p_player uuid) returns bigint language sql stable security definer set search_path = public as $$
  select coalesce((select salary from contracts where player_id = p_player and status = 'ativo' limit 1), 0)
$$;
-- quanto o clube da IA pede: titular vale mais, reserva sai mais barato
create or replace function asking_price(p_player uuid) returns bigint language plpgsql stable security definer set search_path = public as $$
declare p players; rk int;
begin
  select * into p from players where id = p_player;
  if p.club_id is null then return 0; end if;
  select count(*) + 1 into rk from players where club_id = p.club_id and career = 'jogador' and overall > p.overall;
  return greatest(20000, round(greatest(p.market_value, 30000) * case when rk <= 7 then 1.3 when rk <= 11 then 1.05 else 0.85 end
                  * case when p.transfer_listed then 0.85 else 1 end / 1000) * 1000)::bigint;
end $$;

-- ------------------------------------------------------------ CONCLUIR A TRANSFERÊNCIA
create or replace function complete_transfer(p_offer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o transfer_offers; p players; b clubs; s clubs; se seasons; maxsq int; npc uuid; d divisions; old uuid;
begin
  select * into o from transfer_offers where id = p_offer for update;
  select * into p from players where id = o.player_id for update;
  select * into b from clubs where id = o.buyer_club_id for update;
  if o.seller_club_id is not null then select * into s from clubs where id = o.seller_club_id for update; end if;
  if p.club_id is distinct from o.seller_club_id then
    update transfer_offers set status = 'expirada', reply = 'O jogador já mudou de clube.', responded_at = now() where id = o.id; return;
  end if;
  if b.budget < o.fee then
    update transfer_offers set status = 'cancelada', reply = 'O comprador ficou sem caixa para pagar.', responded_at = now() where id = o.id; return;
  end if;
  select * into se from seasons where id = (select current_season_id from worlds where id = b.world_id);
  old := p.club_id;
  -- dinheiro
  if o.fee > 0 then
    update clubs set budget = budget - o.fee where id = b.id;
    insert into finance_ledger (club_id, season_id, amount, kind, description) values (b.id, se.id, -o.fee, 'transferencia', 'Compra de ' || p.nickname);
    if s.id is not null then
      update clubs set budget = budget + o.fee where id = s.id;
      insert into finance_ledger (club_id, season_id, amount, kind, description) values (s.id, se.id, o.fee, 'transferencia', 'Venda de ' || p.nickname);
    end if;
  end if;
  -- elenco cheio: sai o NPC mais fraco
  select (settings->>'max_squad')::int into maxsq from worlds where id = b.world_id;
  if (select count(*) from players where club_id = b.id and career = 'jogador') >= coalesce(maxsq, 18) then
    select id into npc from players where club_id = b.id and user_id is null and career = 'jogador' order by overall limit 1;
    if npc is not null then
      update players set club_id = null, transfer_listed = false where id = npc;
      update contracts set status = 'rescindido' where player_id = npc and status = 'ativo';
    end if;
  end if;
  -- contrato e clube novo
  update contracts set status = 'encerrado' where player_id = p.id and status = 'ativo';
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  values (p.id, b.id, o.salary, greatest(o.fee * 2, p.market_value * 2, 200000), coalesce(se.number, 1), coalesce(se.number, 1) + o.contract_seasons);
  update club_roles set ended_at = now() where player_id = p.id and ended_at is null and club_id is distinct from b.id;
  update players set club_id = b.id, transfer_listed = false,
         shirt_number = case when exists (select 1 from players x where x.club_id = b.id and x.shirt_number = p.shirt_number and x.id <> p.id) then null else p.shirt_number end
   where id = p.id;
  update career_entries set ended_at = now() where player_id = p.id and ended_at is null;
  insert into career_entries (world_id, player_id, club_id, club_name, role) values (b.world_id, p.id, b.id, b.name, 'jogador');
  update transfer_offers set status = 'aceita', responded_at = now() where id = o.id;
  update transfer_offers set status = 'expirada', reply = coalesce(reply, 'O jogador fechou com outro clube.'), responded_at = now()
   where player_id = p.id and id <> o.id and status in ('pendente','aceita_clube','contraproposta');
  -- avisos
  insert into news (world_id, club_id, player_id, kind, title, body)
  values (b.world_id, b.id, p.id, 'noticia', p.nickname || ' é o novo reforço do ' || b.name || '!',
          case when o.fee > 0 then 'Negócio de ' || brl(o.fee) || coalesce(' com o ' || s.name, '') || '.' else 'Chegou sem custo de transferência.' end);
  insert into locker_messages (club_id, kind, body) values (b.id, 'diretoria', p.nickname || ' assinou por ' || o.contract_seasons || ' temporada(s): ' || brl(o.salary) || ' por mês.');
  if s.id is not null then insert into locker_messages (club_id, kind, body) values (s.id, 'diretoria', p.nickname || ' foi vendido para o ' || b.name || coalesce(' por ' || brl(nullif(o.fee, 0)), '') || '.'); end if;
  perform log_history(b.id, p.id, 'contratacao', b.name || ' contratou ' || p.nickname, jsonb_build_object('fee', o.fee, 'from', s.name));
  if s.id is not null then perform log_history(s.id, p.id, 'venda', s.name || ' vendeu ' || p.nickname, jsonb_build_object('fee', o.fee, 'to', b.name)); end if;
  if p.user_id is not null then
    insert into day_news (player_id, day, kind, title, body)
    values (p.id, (select game_date from worlds where id = b.world_id), 'mercado', 'Você é do ' || b.name || '!', 'Contrato de ' || brl(o.salary) || ' por mês até a temporada ' || (coalesce(se.number, 1) + o.contract_seasons) || '.');
  end if;
  -- vendedor com elenco curto ganha NPCs
  if s.id is not null then
    select * into d from divisions where id = s.division_id;
    if d.id is not null then perform fill_squad_with_npcs(s.id, d.npc_min, d.npc_max); end if;
  end if;
end $$;

-- ------------------------------------------------------------ RESPOSTAS AUTOMÁTICAS (IA)
create or replace function ai_seller_respond(p_offer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o transfer_offers; ask bigint;
begin
  select * into o from transfer_offers where id = p_offer;
  ask := asking_price(o.player_id);
  if o.fee >= ask then
    update transfer_offers set status = 'aceita_clube', reply = 'O clube aceitou. Agora é com o jogador.' where id = o.id;
  elsif o.fee >= ask * 0.7 then
    update transfer_offers set status = 'contraproposta', counter_by = 'clube', counter_fee = ask, reply = 'Por menos de ' || brl(ask) || ' não sai.' where id = o.id;
  else
    update transfer_offers set status = 'recusada', reply = 'Proposta muito baixa. Nem respondemos.', responded_at = now() where id = o.id;
  end if;
end $$;

create or replace function npc_player_respond(p_offer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o transfer_offers; cur bigint; want bigint; br int; sr int;
begin
  select * into o from transfer_offers where id = p_offer;
  cur := greatest(current_salary(o.player_id), 1500);
  select reputation into br from clubs where id = o.buyer_club_id;
  select reputation into sr from clubs where id = o.seller_club_id;
  want := round(cur * case when coalesce(br, 50) > coalesce(sr, 0) + 10 then 1.0 else 1.12 end / 100) * 100;
  if o.salary >= want then perform complete_transfer(o.id);
  else
    update transfer_offers set status = 'contraproposta', counter_by = 'jogador', counter_salary = round(cur * 1.25 / 100) * 100,
           reply = 'O jogador quer ganhar ' || brl(round(cur * 1.25 / 100)::bigint * 100) || ' por mês.' where id = o.id;
  end if;
end $$;

-- avança a proposta depois que o clube vendedor topou (ou não tinha vendedor)
create or replace function offer_to_player(p_offer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o transfer_offers; p players; b clubs;
begin
  select * into o from transfer_offers where id = p_offer;
  select * into p from players where id = o.player_id;
  select * into b from clubs where id = o.buyer_club_id;
  if p.user_id is null then perform npc_player_respond(o.id); return; end if;
  insert into day_news (player_id, day, kind, title, body)
  values (p.id, (select game_date from worlds where id = b.world_id), 'mercado', 'Proposta do ' || b.name || '!',
          brl(o.salary) || ' por mês, ' || o.contract_seasons || ' temporada(s). Responda no Mercado.');
end $$;

-- ------------------------------------------------------------ FAZER PROPOSTA
create or replace function make_offer(p_player uuid, p_fee bigint, p_salary bigint, p_seasons int, p_message text default null, p_release boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me players; p players; b clubs; o transfer_offers; k contracts; w worlds; fee bigint; kind text; st text;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not can_negotiate(me.club_id) then raise exception 'Só presidente, diretor ou treinador negociam pelo clube'; end if;
  select * into b from clubs where id = me.club_id;
  select * into w from worlds where id = b.world_id;
  select * into p from players where id = p_player and world_id = b.world_id;
  if p.id is null then raise exception 'Jogador não encontrado'; end if;
  if p.club_id = b.id then raise exception 'Ele já é do seu clube'; end if;
  if p.career <> 'jogador' or p.is_coach then raise exception 'Só dá pra contratar jogadores'; end if;
  if p.user_id is not null and exists (select 1 from club_roles where player_id = p.id and ended_at is null and role in ('presidente','diretor','treinador')) then
    raise exception '% tem cargo de comando no clube dele e não pode ser negociado', p.nickname;
  end if;
  if exists (select 1 from transfer_offers where player_id = p.id and buyer_club_id = b.id and status in ('pendente','aceita_clube','contraproposta')) then
    raise exception 'Seu clube já tem uma negociação aberta por %', p.nickname;
  end if;
  if coalesce(p_seasons, 0) not between 1 and 4 then raise exception 'Contrato de 1 a 4 temporadas'; end if;
  if p_salary < 500 or p_salary > 5000000 then raise exception 'Salário entre R$ 500 e R$ 5 milhões'; end if;
  select * into k from contracts where player_id = p.id and status = 'ativo' limit 1;
  if p.club_id is null then fee := 0; kind := 'livre';
  elsif p_release then fee := greatest(k.release_clause, 1); kind := 'transferencia';
  else fee := greatest(0, coalesce(p_fee, 0)); kind := 'transferencia'; end if;
  if fee > b.budget then raise exception 'O caixa do clube tem % e a proposta é de %', brl(b.budget), brl(fee); end if;
  if club_payroll(b.id) + p_salary > payroll_cap(b.id) then
    raise exception 'A folha passaria do teto de % por mês (hoje: %)', brl(payroll_cap(b.id)), brl(club_payroll(b.id));
  end if;
  st := case when p.club_id is null or p_release then 'aceita_clube' else 'pendente' end;
  insert into transfer_offers (world_id, player_id, buyer_club_id, seller_club_id, kind, fee, salary, contract_seasons, status, message, created_by, game_day, release)
  values (b.world_id, p.id, b.id, p.club_id, kind, fee, p_salary, p_seasons, st, nullif(trim(coalesce(p_message, '')), ''), me.id, w.game_date, coalesce(p_release, false))
  returning * into o;
  if st = 'pendente' then
    if club_human_managed(p.club_id) then
      insert into locker_messages (club_id, kind, body)
      values (p.club_id, 'diretoria', 'Proposta do ' || b.name || ' por ' || p.nickname || ': ' || brl(fee) || '. Responda no Mercado.');
    else
      perform ai_seller_respond(o.id);
    end if;
  end if;
  select * into o from transfer_offers where id = o.id;
  if o.status = 'aceita_clube' then perform offer_to_player(o.id); end if;
  select * into o from transfer_offers where id = o.id;
  return jsonb_build_object('id', o.id, 'status', o.status, 'reply', o.reply, 'counter_fee', o.counter_fee, 'counter_salary', o.counter_salary, 'fee', o.fee);
end $$;

-- ------------------------------------------------------------ RESPONDER (vendedor, jogador ou comprador)
create or replace function respond_offer(p_offer uuid, p_action text, p_value bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o transfer_offers; me players; p players;
begin
  select * into o from transfer_offers where id = p_offer for update;
  if o.id is null then raise exception 'Proposta não encontrada'; end if;
  select * into me from players where id = my_player_id();
  select * into p from players where id = o.player_id;
  if p_action not in ('aceitar','recusar','contra','cancelar') then raise exception 'Ação inválida'; end if;

  if o.status = 'pendente' and o.seller_club_id is not null and can_negotiate(o.seller_club_id) and p_action <> 'cancelar' then
    if p_action = 'aceitar' then
      update transfer_offers set status = 'aceita_clube', reply = 'O clube aceitou. Agora é com o jogador.' where id = o.id;
      perform offer_to_player(o.id);
    elsif p_action = 'recusar' then
      update transfer_offers set status = 'recusada', reply = 'O clube recusou.', responded_at = now() where id = o.id;
    else
      if coalesce(p_value, 0) <= o.fee then raise exception 'A contraproposta tem que ser maior que a oferta (%)', brl(o.fee); end if;
      update transfer_offers set status = 'contraproposta', counter_by = 'clube', counter_fee = p_value, reply = 'O clube pede ' || brl(p_value) || '.' where id = o.id;
    end if;
  elsif o.status = 'aceita_clube' and p.user_id = auth.uid() and p_action <> 'cancelar' then
    if p_action = 'aceitar' then perform complete_transfer(o.id);
    elsif p_action = 'recusar' then
      update transfer_offers set status = 'recusada', reply = p.nickname || ' preferiu ficar.', responded_at = now() where id = o.id;
    else
      if coalesce(p_value, 0) <= o.salary then raise exception 'Peça um salário maior que o oferecido (%)', brl(o.salary); end if;
      update transfer_offers set status = 'contraproposta', counter_by = 'jogador', counter_salary = p_value, reply = p.nickname || ' quer ' || brl(p_value) || ' por mês.' where id = o.id;
    end if;
  elsif can_negotiate(o.buyer_club_id) and (o.status = 'contraproposta' or (p_action = 'cancelar' and o.status in ('pendente','aceita_clube'))) then
    if p_action in ('recusar','cancelar') then
      update transfer_offers set status = 'cancelada', reply = 'O comprador desistiu.', responded_at = now() where id = o.id;
    elsif p_action = 'aceitar' then
      if o.counter_by = 'clube' then
        if (select budget from clubs where id = o.buyer_club_id) < o.counter_fee then raise exception 'Sem caixa para pagar %', brl(o.counter_fee); end if;
        update transfer_offers set fee = o.counter_fee, status = 'aceita_clube', counter_by = null, reply = 'Acordo com o clube. Agora é com o jogador.' where id = o.id;
        perform offer_to_player(o.id);
      else
        if club_payroll(o.buyer_club_id) + o.counter_salary > payroll_cap(o.buyer_club_id) then raise exception 'A folha passaria do teto'; end if;
        update transfer_offers set salary = o.counter_salary where id = o.id;
        perform complete_transfer(o.id);
      end if;
    else raise exception 'Responda a contraproposta: aceitar ou desistir';
    end if;
  else
    raise exception 'Você não pode responder essa proposta agora';
  end if;
  select * into o from transfer_offers where id = o.id;
  return jsonb_build_object('id', o.id, 'status', o.status, 'reply', o.reply);
end $$;

create or replace function set_transfer_listed(p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set transfer_listed = coalesce(p_on, false) where id = my_player_id();
end $$;

-- ------------------------------------------------------------ BUSCA E PAINEL
create or replace function market_search(p_pos text default null, p_scope text default 'todos', p_max_value bigint default null,
                                         p_min_ovr int default 0, p_q text default null, p_limit int default 60)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'overall')::int desc), '[]') from (
    select jsonb_build_object('id', p.id, 'nickname', p.nickname, 'age', p.age, 'position', p.position, 'overall', p.overall,
             'market_value', p.market_value, 'appearance', p.appearance, 'photo_url', p.photo_url, 'human', p.user_id is not null,
             'listed', p.transfer_listed, 'club_id', p.club_id, 'club', c.short_name, 'club_tag', c.tag, 'division', d.code,
             'salary', k.salary, 'release', k.release_clause, 'ends', k.ends_season,
             'ask', case when p.club_id is null then 0 else asking_price(p.id) end,
             'open', exists (select 1 from transfer_offers t where t.player_id = p.id and t.buyer_club_id = me.club_id and t.status in ('pendente','aceita_clube','contraproposta'))) x
      from players p
      left join clubs c on c.id = p.club_id
      left join divisions d on d.id = c.division_id
      left join contracts k on k.player_id = p.id and k.status = 'ativo'
      cross join (select club_id from players where id = my_player_id()) me
     where p.world_id = current_world_id() and p.career = 'jogador' and not p.is_coach
       and p.club_id is distinct from me.club_id
       and (p_pos is null or p.position = p_pos)
       and (p_max_value is null or p.market_value <= p_max_value)
       and p.overall >= coalesce(p_min_ovr, 0)
       and (p_q is null or p.nickname ilike '%' || p_q || '%')
       and case coalesce(p_scope, 'todos') when 'livres' then p.club_id is null when 'listados' then p.transfer_listed
                                           when 'humanos' then p.user_id is not null else true end
     order by p.overall desc limit least(coalesce(p_limit, 60), 120)
  ) q
$$;

create or replace function offer_json(o transfer_offers) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'status', o.status, 'kind', o.kind, 'fee', o.fee, 'salary', o.salary, 'seasons', o.contract_seasons,
    'counter_fee', o.counter_fee, 'counter_salary', o.counter_salary, 'counter_by', o.counter_by, 'reply', o.reply, 'message', o.message,
    'release', o.release, 'day', o.game_day, 'created_at', o.created_at,
    'player', (select jsonb_build_object('id', id, 'nickname', nickname, 'position', position, 'overall', overall, 'age', age, 'appearance', appearance,
                       'photo_url', photo_url, 'human', user_id is not null, 'market_value', market_value) from players where id = o.player_id),
    'current_salary', current_salary(o.player_id),
    'buyer', (select jsonb_build_object('id', id, 'name', short_name, 'tag', tag) from clubs where id = o.buyer_club_id),
    'seller', (select jsonb_build_object('id', id, 'name', short_name, 'tag', tag) from clubs where id = o.seller_club_id))
$$;

create or replace function my_market() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me players; c clubs; neg boolean;
begin
  select * into me from players where id = my_player_id();
  select * into c from clubs where id = me.club_id;
  neg := coalesce(can_negotiate(me.club_id), false);
  return jsonb_build_object(
    'can_negotiate', neg, 'listed', me.transfer_listed, 'career', me.career,
    'club', case when c.id is null then null else jsonb_build_object('id', c.id, 'name', c.short_name, 'budget', c.budget,
              'payroll', club_payroll(c.id), 'cap', payroll_cap(c.id), 'squad', (select count(*) from players where club_id = c.id and career = 'jogador')) end,
    'made', case when neg then (select coalesce(jsonb_agg(offer_json(o) order by o.created_at desc), '[]') from (select * from transfer_offers where buyer_club_id = c.id order by created_at desc limit 30) o) else '[]' end,
    'received', case when neg then (select coalesce(jsonb_agg(offer_json(o) order by o.created_at desc), '[]') from (select * from transfer_offers where seller_club_id = c.id order by created_at desc limit 30) o) else '[]' end,
    'for_me', (select coalesce(jsonb_agg(offer_json(o) order by o.created_at desc), '[]') from (select * from transfer_offers where player_id = me.id order by created_at desc limit 20) o),
    'recent', (select coalesce(jsonb_agg(offer_json(o) order by o.responded_at desc), '[]') from (select * from transfer_offers where world_id = me.world_id and status = 'aceita' order by responded_at desc limit 15) o)
  );
end $$;

-- ------------------------------------------------------------ MERCADO DIÁRIO (IA + prazos)
create or replace function market_tick(p_world uuid) returns void
language plpgsql security definer set search_path = public as $$
declare w worlds; r record; buyer clubs; fee bigint; sal bigint; oid uuid; st text;
begin
  select * into w from worlds where id = p_world;
  -- prazo: 5 dias sem resposta
  update transfer_offers set status = 'expirada', reply = coalesce(reply || ' ', '') || '(prazo de 5 dias acabou)', responded_at = now()
   where world_id = p_world and status in ('pendente','aceita_clube','contraproposta') and game_day is not null and w.game_date - game_day >= 5;
  -- a IA vai atrás de jogadores humanos (mais ainda de quem pediu pra ser negociado) e dos NPCs dos clubes humanos
  for r in select p.* from players p
            where p.world_id = p_world and p.career = 'jogador' and not p.is_coach and p.club_id is not null
              and (p.user_id is not null or club_human_managed(p.club_id))
              and not exists (select 1 from club_roles x where x.player_id = p.id and x.ended_at is null and x.role in ('presidente','diretor','treinador'))
              and not exists (select 1 from transfer_offers t where t.player_id = p.id and t.status in ('pendente','aceita_clube','contraproposta'))
              and random() < case when p.user_id is not null then (case when p.transfer_listed then 0.3 else 0.07 end) else (case when p.transfer_listed then 0.12 else 0.012 end) end
  loop
    fee := round(greatest(r.market_value, 30000) * (0.85 + random() * 0.45) / 1000) * 1000;
    sal := round(greatest(current_salary(r.id), 2000) * (1.1 + random() * 0.5) / 100) * 100;
    select * into buyer from clubs c
     where c.world_id = p_world and c.id <> r.club_id and not club_human_managed(c.id) and c.budget >= fee * 1.5
       and club_payroll(c.id) + sal <= payroll_cap(c.id)
     order by abs(c.reputation - (select reputation from clubs where id = r.club_id)) + random() * 30 limit 1;
    if buyer.id is null then continue; end if;
    st := case when club_human_managed(r.club_id) then 'pendente' else 'pendente' end;
    insert into transfer_offers (world_id, player_id, buyer_club_id, seller_club_id, kind, fee, salary, contract_seasons, status, game_day, message)
    values (p_world, r.id, buyer.id, r.club_id, 'transferencia', fee, sal, 1 + floor(random() * 3)::int, st, w.game_date,
            'O ' || buyer.name || ' gostou do futebol de ' || r.nickname || '.')
    returning id into oid;
    if club_human_managed(r.club_id) then
      insert into locker_messages (club_id, kind, body) values (r.club_id, 'diretoria', 'O ' || buyer.name || ' quer ' || r.nickname || ' por ' || brl(fee) || '. Responda no Mercado.');
      if r.user_id is not null then
        insert into day_news (player_id, day, kind, title, body) values (r.id, w.game_date, 'mercado', 'O ' || buyer.name || ' quer você!', 'Oferta de ' || brl(fee) || ' ao seu clube. A diretoria vai decidir.');
      end if;
    else
      perform ai_seller_respond(oid);
      if (select status from transfer_offers where id = oid) = 'aceita_clube' then perform offer_to_player(oid); end if;
    end if;
  end loop;
end $$;

-- o dia do jogo agora também roda o mercado
create or replace function daily_tick(p_world uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update players p set condition = least(100, condition + 10 + 4 * facility_level(p.club_id, 'ala_medica')
                                   + case when p.user_id is not null and house_tier(p.id) >= 2 then 3 else 0 end)
   where world_id = p_world and condition < 100;
  update players set injured_until = case when injured_until - 1 <= current_date then null else injured_until - 1 end
   where world_id = p_world and injured_until is not null;
  perform market_tick(p_world);
end $$;

revoke execute on function complete_transfer(uuid) from public, anon, authenticated;
revoke execute on function ai_seller_respond(uuid) from public, anon, authenticated;
revoke execute on function npc_player_respond(uuid) from public, anon, authenticated;
revoke execute on function offer_to_player(uuid) from public, anon, authenticated;
revoke execute on function market_tick(uuid) from public, anon, authenticated;
revoke execute on function daily_tick(uuid) from public, anon, authenticated;
grant execute on function make_offer(uuid, bigint, bigint, int, text, boolean) to authenticated;
grant execute on function respond_offer(uuid, text, bigint) to authenticated;
grant execute on function set_transfer_listed(boolean) to authenticated;
grant execute on function market_search(text, text, bigint, int, text, int) to authenticated;
grant execute on function my_market() to authenticated;

commit;
