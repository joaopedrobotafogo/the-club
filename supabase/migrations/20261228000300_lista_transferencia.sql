-- Lista de transferência do clube: o técnico (ou presidente/diretor) põe jogadores do elenco à venda.
-- Jogador na lista recebe proposta com mais frequência, e muitas vêm abaixo do valor de mercado.

create or replace function set_player_listed(p_player uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; p players;
begin
  select * into me from players where id = my_player_id();
  select * into p from players where id = p_player;
  if p.id is null or me.club_id is null or p.club_id is distinct from me.club_id then raise exception 'Esse jogador não é do seu clube'; end if;
  if not has_club_role(me.club_id, array['treinador','presidente','diretor']) then raise exception 'Só o técnico, o presidente ou o diretor mexem na lista de transferência'; end if;
  if p.career <> 'jogador' then raise exception 'Só jogador pode ir para a lista'; end if;
  update players set transfer_listed = coalesce(p_on, false) where id = p.id;
  if coalesce(p_on, false) and p.user_id is not null then
    insert into day_news (player_id, day, kind, title, body)
    select p.id, w.game_date, 'mercado', 'Você está na lista de transferência', 'O clube colocou você à venda. Vão chegar propostas.'
      from worlds w where w.id = p.world_id;
  end if;
  return jsonb_build_object('id', p.id, 'listed', coalesce(p_on, false));
end $$;

CREATE OR REPLACE FUNCTION public.my_market()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare me players; c clubs; neg boolean; can_list boolean;
begin
  select * into me from players where id = my_player_id();
  select * into c from clubs where id = me.club_id;
  neg := coalesce(can_negotiate(me.club_id), false);
  can_list := c.id is not null and coalesce(has_club_role(c.id, array['treinador','presidente','diretor']), false);
  return jsonb_build_object(
    'can_negotiate', neg, 'listed', me.transfer_listed, 'career', me.career, 'can_list', can_list,
    'club', case when c.id is null then null else jsonb_build_object('id', c.id, 'name', c.short_name, 'budget', c.budget,
              'payroll', club_payroll(c.id), 'cap', payroll_cap(c.id), 'squad', (select count(*) from players where club_id = c.id and career = 'jogador')) end,
    'squad_list', case when can_list then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nickname', nickname, 'position', position, 'overall', overall, 'age', age,
                     'market_value', market_value, 'listed', transfer_listed, 'human', user_id is not null, 'appearance', appearance, 'photo_url', photo_url)
                     order by transfer_listed desc, overall desc), '[]') from players where club_id = c.id and career = 'jogador') else '[]' end,
    'made', case when neg then (select coalesce(jsonb_agg(offer_json(o) order by o.created_at desc), '[]') from (select * from transfer_offers where buyer_club_id = c.id order by created_at desc limit 30) o) else '[]' end,
    'received', case when neg then (select coalesce(jsonb_agg(offer_json(o) order by o.created_at desc), '[]') from (select * from transfer_offers where seller_club_id = c.id order by created_at desc limit 30) o) else '[]' end,
    'for_me', (select coalesce(jsonb_agg(offer_json(o) order by o.created_at desc), '[]') from (select * from transfer_offers where player_id = me.id order by created_at desc limit 20) o),
    'recent', (select coalesce(jsonb_agg(offer_json(o) order by o.responded_at desc), '[]') from (select * from transfer_offers where world_id = me.world_id and status = 'aceita' order by responded_at desc limit 15) o)
  );
end $function$;

-- propostas da IA: quem está na lista recebe mais, e o preço costuma vir abaixo do valor
CREATE OR REPLACE FUNCTION public.market_tick(p_world uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w worlds; r record; buyer clubs; fee bigint; sal bigint; oid uuid; st text;
begin
  select * into w from worlds where id = p_world;
  -- prazo: 5 dias sem resposta
  update transfer_offers set status = 'expirada', reply = coalesce(reply || ' ', '') || '(prazo de 5 dias acabou)', responded_at = now()
   where world_id = p_world and status in ('pendente','aceita_clube','contraproposta') and game_day is not null and w.game_date - game_day >= 5;
  -- a IA vai atrás de jogadores humanos (mais ainda de quem está na lista) e dos NPCs dos clubes humanos
  for r in select p.* from players p
            where p.world_id = p_world and p.career = 'jogador' and not p.is_coach and p.club_id is not null
              and (p.user_id is not null or club_human_managed(p.club_id))
              and not exists (select 1 from club_roles x where x.player_id = p.id and x.ended_at is null and x.role in ('presidente','diretor','treinador'))
              and not exists (select 1 from transfer_offers t where t.player_id = p.id and t.status in ('pendente','aceita_clube','contraproposta'))
              and random() < case when p.user_id is not null then (case when p.transfer_listed then 0.35 else 0.07 end) else (case when p.transfer_listed then 0.3 else 0.012 end) end
  loop
    -- na lista: entre 55% e 105% do valor (quase sempre abaixo); fora dela: 85% a 130%
    fee := round(greatest(r.market_value, 30000) * (case when r.transfer_listed then 0.55 + random() * 0.5 else 0.85 + random() * 0.45 end) / 1000) * 1000;
    sal := round(greatest(current_salary(r.id), 2000) * (1.1 + random() * 0.5) / 100) * 100;
    select * into buyer from clubs c
     where c.world_id = p_world and c.id <> r.club_id and not club_human_managed(c.id) and c.budget >= fee * 1.5
       and club_payroll(c.id) + sal <= payroll_cap(c.id)
     order by abs(c.reputation - (select reputation from clubs where id = r.club_id)) + random() * 30 limit 1;
    if buyer.id is null then continue; end if;
    st := 'pendente';
    insert into transfer_offers (world_id, player_id, buyer_club_id, seller_club_id, kind, fee, salary, contract_seasons, status, game_day, message)
    values (p_world, r.id, buyer.id, r.club_id, 'transferencia', fee, sal, 1 + floor(random() * 3)::int, st, w.game_date,
            case when r.transfer_listed then 'O ' || buyer.name || ' viu ' || r.nickname || ' na lista de transferência e fez uma oferta.'
                 else 'O ' || buyer.name || ' gostou do futebol de ' || r.nickname || '.' end)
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
end $function$;
