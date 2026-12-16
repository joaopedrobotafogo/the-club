-- =========================================================
-- Flagra só no dia seguinte + resumo de notícias ao passar os dias.
-- Sair à noite não mostra na hora se a imprensa pegou: o flagra fica guardado (pending_exposures,
-- ninguém lê direto) e só sai quando o dia passa. Cada coisa que acontece enquanto os dias passam
-- vira uma notícia do jogador (day_news); a tela mostra o resumo do que ainda não foi visto.
-- =========================================================
create table if not exists pending_exposures (
  id bigserial primary key,
  player_id uuid not null references players(id) on delete cascade,
  day date not null,
  tag text not null, title text not null, caption text not null,
  tec int not null default 0, dir int not null default 0, torc int not null default 0,
  created_at timestamptz not null default now()
);
alter table pending_exposures enable row level security;
revoke all on pending_exposures from anon, authenticated;

create table if not exists day_news (
  id bigserial primary key,
  player_id uuid not null references players(id) on delete cascade,
  day date not null,
  kind text not null,                 -- flagra, elenco, lesao
  title text not null,
  body text,
  fx jsonb not null default '[]',
  seen boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists day_news_unseen on day_news (player_id) where not seen;
alter table day_news enable row level security;
revoke all on day_news from anon, authenticated;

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

-- solta os flagras das noites que já passaram (vira notícia, mexe nas relações e avisa o elenco)
create or replace function reveal_nights(p_world uuid, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare r pending_exposures; p players;
begin
  for r in select e.* from pending_exposures e join players pl on pl.id = e.player_id
            where pl.world_id = p_world and e.day < p_day order by e.id loop
    select * into p from players where id = r.player_id;
    perform got_caught(p, r.tag, r.title, r.caption, r.tec, r.dir, r.torc);
    insert into day_news (player_id, day, kind, title, body, fx) values (p.id, r.day + 1, 'flagra', r.title, r.caption,
      jsonb_build_array(jsonb_build_object('t', 'Técnico', 'v', r.tec), jsonb_build_object('t', 'Diretoria', 'v', r.dir),
                        jsonb_build_object('t', 'Torcida', 'v', r.torc), jsonb_build_object('t', 'Imprensa', 'v', 2)));
    if p.club_id is not null then
      insert into day_news (player_id, day, kind, title, body)
        select o.id, r.day + 1, 'elenco', r.title, 'Saiu na imprensa sobre um companheiro de time.'
          from players o where o.club_id = p.club_id and o.user_id is not null and o.id <> p.id;
    end if;
    update life_log set data = jsonb_set(data, '{caught}', 'true')
                             || jsonb_build_object('msgs', coalesce(data->'msgs', '[]'::jsonb) || to_jsonb('FLAGRADO! Saiu na mídia no dia seguinte'::text))
     where player_id = p.id and day = r.day and slot = 'noite';
    delete from pending_exposures where id = r.id;
  end loop;
end $$;
revoke execute on function reveal_nights(uuid, date) from anon, authenticated, public;

create or replace function advance_days(p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; n int := 0; i int;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
    raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
  end if;
  for i in 1 .. greatest(1, least(coalesce(p_days, 1), 7)) loop
    if exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
      exit;
    end if;
    w.game_date := w.game_date + 1; n := n + 1;
    insert into day_news (player_id, day, kind, title, body)
      select id, w.game_date, 'lesao', 'Liberado pelo departamento médico', 'Você está recuperado e pode voltar a jogar.'
        from players where world_id = w.id and user_id is not null and injured_until is not null and injured_until - 1 <= current_date;
    perform daily_tick(w.id);
    perform reveal_nights(w.id, w.game_date);
  end loop;
  if n = 0 then raise exception 'Hoje é dia de jogo: comece a rodada primeiro.'; end if;
  update worlds set game_date = w.game_date where id = w.id;
  return game_calendar() || jsonb_build_object('passed', n);
end $$;

-- notícias que o jogador ainda não viu (o resumo que aparece depois de passar os dias)
create or replace function my_day_news() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'day', day, 'kind', kind, 'title', title, 'body', body, 'fx', fx) order by day, id), '[]')
    from day_news where player_id = my_player_id() and not seen
$$;
create or replace function ack_day_news() returns void
language sql security definer set search_path = public as $$
  update day_news set seen = true where player_id = my_player_id() and not seen
$$;
grant execute on function my_day_news() to authenticated;
grant execute on function ack_day_news() to authenticated;
grant execute on function advance_days(int) to authenticated;
