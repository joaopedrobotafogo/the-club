-- O churrasco saiu do jogo (no lugar dele a cidade tem a concessionária AutoClub).
-- Só a função muda: as noites já registradas continuam no histórico.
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
    place_name := case p_place when 'pagode' then 'no pagode' when 'balada' then 'na balada' when 'vip' then 'numa festa VIP' else null end;
    if place_name is null then raise exception 'Escolha a festa'; end if;
    base := case p_place when 'pagode' then 0.22 when 'balada' then 0.32 else 0.42 end + case when soon then 0.12 else 0 end;
    premium := coalesce(me.wardrobe->>'festa', 'camiseta') <> 'camiseta';
    mor := case p_place when 'vip' then 10 when 'balada' then 8 else 7 end + case when premium then 3 else 0 end;
    cond := 12 + case when soon then 6 else 0 end;
    update players set morale = least(100, morale + mor), condition = greatest(0, condition - cond),
           popularity = least(100, popularity + case when p_place = 'vip' then 2 else 0 end) where id = me.id;
    perform rel_add(me.id, 'elenco', case when p_place = 'pagode' then 2 else 1 end, 'Resenha com a galera');
    msgs := msgs || array['Moral +' || mor, 'Condição -' || cond];
    caught := random() < exposure_chance(me, base);
    if caught then   -- só aparece no dia seguinte (reveal_nights), quando a notícia sai
      insert into pending_exposures (player_id, day, tag, title, caption, tec, dir, torc) values (me.id, d, 'balada',
        me.nickname || ' é flagrado ' || place_name || case when soon then ' na véspera do jogo' else '' end,
        'Olha quem estava ' || place_name || ' ontem: ' || me.nickname || '!' || case when soon then ' E com jogo chegando...' else '' end,
        case when soon then -12 else -6 end, case when soon then -10 else -5 end, case when soon then -6 else -2 end);
    end if;
    out := jsonb_build_object('place', p_place, 'caught', false);
  elsif p_action = 'cassino' then
    caught := random() < exposure_chance(me, 0.25 + case when soon then 0.1 else 0 end);
    update players set morale = least(100, morale + 2), condition = greatest(0, condition - 5) where id = me.id;
    msgs := msgs || 'Condição -5'::text;
    if caught then
      insert into pending_exposures (player_id, day, tag, title, caption, tec, dir, torc) values (me.id, d, 'cassino',
        me.nickname || ' é visto em cassino', me.nickname || ' foi visto num cassino de madrugada. A diretoria não gostou nada.', -5, -9, -3);
    end if;
    out := jsonb_build_object('caught', false);
  else
    raise exception 'Atividade inválida';
  end if;
  insert into life_log (player_id, day, slot, action, data) values (me.id, d, 'noite', p_action, out || jsonb_build_object('msgs', to_jsonb(msgs)));
  return out || jsonb_build_object('msgs', to_jsonb(msgs));
end $$;
