-- ============================================================
-- THE CLUB — PARTIDA V3 (14/12)
-- Passes e cruzamentos com o NOME do companheiro em cada opção; no escanteio o batedor escolhe
-- em quem cruza (1º pau, marca do pênalti, 2º pau ou curto) e, se a bola chegar, quem recebe
-- decide a finalização. Todo lance grava a "cena" (tipo, quem, resultado, opção e quem decidiu)
-- para todo mundo assistir igual, e a decisão em andamento mostra as opções para todos.
-- ============================================================
begin;

alter table match_decisions add column if not exists kind text;

-- cada opção de passe vai para um companheiro diferente (atacantes primeiro)
create or replace function pass_targets(p_match uuid, p_team uuid, p_atk uuid, p_opts jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare mates uuid[]; out jsonb := '[]'; o jsonb; i int := 0; q uuid; n int;
begin
  select array(select p.id from lineups l join players p on p.id = any(l.starters)
                where l.match_id = p_match and l.club_id = p_team and p.id <> p_atk and p.position <> 'GOL'
                order by case p.position when 'ATA' then 0 when 'PON' then 1 when 'MEI' then 2 else 3 end, random()) into mates;
  n := coalesce(array_length(mates, 1), 0);
  if n = 0 then return p_opts; end if;
  for o in select * from jsonb_array_elements(p_opts) loop
    q := mates[(i % n) + 1]; i := i + 1;
    out := out || jsonb_build_array(o || jsonb_build_object('to', q, 'to_name', pname(q), 'label', (o->>'label') || ' → ' || pname(q)));
  end loop;
  return out;
end $$;

-- escanteio: o batedor escolhe o companheiro (e a zona); o cabeceio de cada um aparece na opção
create or replace function corner_opts(p_match uuid, p_team uuid, p_taker uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare r record; out jsonb := '[]'; i int := 0; zone text; d int; attr text; lbl text;
begin
  for r in select p.id, p.nickname, coalesce((p.attrs->>'cabeceio')::int, 40) cab
             from lineups l join players p on p.id = any(l.starters)
            where l.match_id = p_match and l.club_id = p_team and p.id <> p_taker and p.position <> 'GOL'
            order by coalesce((p.attrs->>'cabeceio')::int, 40) + random() * 15 desc limit 4 loop
    zone := (array['no 1º pau', 'na marca do pênalti', 'no 2º pau', 'curto'])[i + 1];
    d := (array[1, 2, 3, 1])[i + 1];
    attr := case when i = 3 then 'passe_curto' else 'passe_longo' end;
    lbl := case when i = 3 then 'Cobrar curto com ' || r.nickname else 'Cruzar ' || zone || ': ' || r.nickname end;
    out := out || jsonb_build_array(jsonb_build_object('id', 'esc_' || i, 'label', lbl, 'attr', attr, 'diff', d,
      'win', case when i = 3 then 'Tocou curto, ' || r.nickname || ' arruma pro chute!' else 'Cruzou na cabeça de ' || r.nickname || '!' end,
      'lose', case when i = 3 then 'A marcação chegou junto e travou.' else 'A zaga subiu mais e afastou.' end,
      'to', r.id, 'to_name', r.nickname, 'zone', zone, 'hint', 'Cabeceio ' || r.cab));
    i := i + 1;
  end loop;
  return out;
end $$;

-- cena de um lance (o que todo mundo assiste)
create or replace function scene_of(p_type text, p_result text, p_actor uuid, p_target uuid, p_gk uuid, p_def uuid, p_res jsonb, p_extra jsonb default '{}')
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('scene', jsonb_strip_nulls(jsonb_build_object('type', p_type, 'result', p_result, 'actor', p_actor, 'target', p_target,
           'gk', p_gk, 'def', p_def, 'option', p_res->'option'->>'id', 'label', p_res->'option'->>'label',
           'decided_by', case when coalesce((p_res->>'human')::boolean, false) then pname((p_res->>'player')::uuid) end) || p_extra))
$$;

create or replace function lance_decide(p_match uuid, p_pending jsonb, p_player uuid, p_cat text, p_live boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players; roll jsonb; opt jsonb; acc numeric; ok boolean; did uuid; secs int; m matches; w int; a int; corner boolean;
begin
  if p_pending ? 'res' and (p_pending->'res'->>'player')::uuid = p_player then return p_pending->'res'; end if;
  select * into pl from players where id = p_player;
  select * into m from matches where id = p_match;
  corner := p_pending->>'kind' = 'escanteio' and p_pending->>'stage' = 'build';
  if corner then
    roll := jsonb_build_object('situation', 'Escanteio a favor! Em quem você cruza?', 'options', corner_opts(p_match, (p_pending->>'team')::uuid, p_player));
    if jsonb_array_length(roll->'options') = 0 then roll := roll_options(p_cat); corner := false; end if;
  elsif p_pending ? 'sit' then
    roll := roll_custom(p_cat, p_pending->>'sit', array(select jsonb_array_elements_text(p_pending->'opts')));
  else
    roll := roll_options(p_cat);
  end if;
  roll := jsonb_set(roll, '{options}', style_opts(roll->'options', p_cat));
  if p_cat = 'passes' and not corner and p_pending ? 'team' then
    roll := jsonb_set(roll, '{options}', pass_targets(p_match, (p_pending->>'team')::uuid, p_player, roll->'options'));
  end if;
  w := lance_weight(m, p_pending->>'kind');
  if pl.user_id is not null and p_live then
    select coalesce((settings->>'decision_seconds')::int, 20) into secs from worlds where id = m.world_id;
    insert into match_decisions (match_id, player_id, minute, situation, options, expires_at, outcome, weight, kind)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', now() + make_interval(secs => secs), p_cat, w,
            coalesce(p_pending->>'kind', case p_cat when 'finalizacao' then 'chute' when 'passes' then 'passe' when 'dribles' then 'drible' else p_cat end))
    returning id into did;
    return jsonb_build_object('wait', true, 'decision', did);
  end if;
  opt := ai_pick(roll->'options', pl.personality);
  a := eff_attr(p_match, p_player, opt->>'attr');
  acc := ai_acc(a);
  ok := random() < lance_chance(a, (opt->>'diff')::int, acc);
  if pl.user_id is not null then
    insert into match_decisions (match_id, player_id, minute, situation, options, chosen_option, timing, outcome, auto, expires_at, resolved_at, weight, kind)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', opt->>'id', round(acc, 3),
            case when ok then 'sucesso' else 'falha' end, true, now(), now(), w, p_pending->>'kind');
  end if;
  return jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', p_player, 'human', false);
end $$;

create or replace function answer_decision(p_decision uuid, p_option text, p_timing numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d match_decisions; pl players; opt jsonb; ok boolean; acc numeric; m matches; a int; rels jsonb;
begin
  select * into d from match_decisions where id = p_decision for update;
  if d.id is null then raise exception 'Decisão não encontrada'; end if;
  select * into pl from players where id = d.player_id;
  if pl.user_id is distinct from auth.uid() then raise exception 'Essa decisão não é sua'; end if;
  if d.resolved_at is not null then raise exception 'Tempo esgotado: a decisão já foi tomada'; end if;
  if now() > d.expires_at + interval '4 seconds' then raise exception 'Tempo esgotado'; end if;
  select o into opt from jsonb_array_elements(d.options) o where o->>'id' = p_option;
  if opt is null then raise exception 'Opção inválida'; end if;
  acc := clampn(coalesce(p_timing, 0), 0, 1);
  a := eff_attr(d.match_id, pl.id, opt->>'attr');
  ok := random() < lance_chance(a, (opt->>'diff')::int, acc);
  update match_decisions set chosen_option = p_option, timing = round(acc, 3), outcome = case when ok then 'sucesso' else 'falha' end,
         resolved_at = now() where id = d.id;
  rels := decision_relations(pl.id, opt, ok, d.weight);
  select * into m from matches where id = d.match_id for update;
  update matches set live_state = jsonb_set(live_state, '{pending}',
           (live_state->'pending') || jsonb_build_object('res', jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', pl.id, 'human', true)))
   where id = m.id;
  perform lance_continue(m.id, true);
  update matches set last_tick = now() where id = m.id;
  return jsonb_build_object('success', ok, 'text', case when ok then opt->>'win' else opt->>'lose' end, 'acc', acc,
                            'chance', lance_chance(a, (opt->>'diff')::int, acc), 'relations', rels, 'weight', d.weight);
end $$;

create or replace function expire_decision(p_match uuid, p_live boolean default true) returns boolean
language plpgsql security definer set search_path = public as $$
declare d match_decisions; pl players; opt jsonb; acc numeric; ok boolean; a int;
begin
  select * into d from match_decisions where match_id = p_match and resolved_at is null and expires_at < now() order by expires_at limit 1 for update;
  if d.id is null then return false; end if;
  select * into pl from players where id = d.player_id;
  opt := ai_pick(d.options, pl.personality);
  a := eff_attr(p_match, pl.id, opt->>'attr');
  acc := ai_acc(a) * 0.8;
  ok := random() < lance_chance(a, (opt->>'diff')::int, acc);
  update match_decisions set chosen_option = opt->>'id', timing = round(acc, 3), outcome = case when ok then 'sucesso' else 'falha' end,
         auto = true, resolved_at = now() where id = d.id;
  update matches set live_state = jsonb_set(live_state, '{pending}',
           (live_state->'pending') || jsonb_build_object('res', jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', pl.id, 'human', false)))
   where id = p_match;
  perform lance_continue(p_match, p_live);
  return true;
end $$;

-- ------------------------------------------------------------ LANCE (agora com cenas)
create or replace function lance_continue(p_match uuid, p_live boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  m matches; p jsonb; st text; team uuid; opp uuid; atk uuid; def uuid; gk uuid; shooter uuid; assist uuid;
  res jsonb; human_def boolean; ok boolean; txt text; mine uuid[]; q uuid; save numeric; gka int; sha int;
  is_home boolean; scat text; funcs jsonb; stype text; gres jsonb; corner boolean;
begin
  select * into m from matches where id = p_match;
  p := m.live_state->'pending';
  if p is null or p = 'null'::jsonb then return 'livre'; end if;
  team := (p->>'team')::uuid; is_home := team = m.home_club_id;
  opp := case when is_home then m.away_club_id else m.home_club_id end;
  atk := (p->>'atk')::uuid; def := (p->>'def')::uuid; gk := (p->>'gk')::uuid;

  loop
    st := p->>'stage';
    if st = 'build' then
      corner := p->>'kind' = 'escanteio';
      res := lance_decide(m.id, p, atk, p->>'cat', p_live);
      if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', atk); exit; end if;
      p := p - 'res' - 'decision' - 'waiting' - 'sit' - 'opts';
      q := nullif(res->'option'->>'to', '')::uuid;
      if (res->>'success')::boolean then
        if p->>'cat' = 'passes' then
          if q is null then
            select starters, tactic->'roles'->'funcoes' into mine, funcs from lineups where match_id = m.id and club_id = team;
            q := pick_player_f(array_remove(mine, atk), 'atk', coalesce(funcs, '{}'));
          end if;
          perform add_stat(m.id, atk, 'key_passes');
          p := p || jsonb_build_object('shooter', coalesce(q, atk), 'assist', atk, 'stage', 'def');
          if corner then
            p := p || case when res->'option'->>'zone' = 'curto'
                        then jsonb_build_object('sit', 'Recebeu curto na entrada da área!', 'opts', '["colocado","forte","trivela","rasteiro"]'::jsonb)
                        else jsonb_build_object('sit', 'O cruzamento chega em você na área!', 'opts', '["cabeca","primeira","forte","colocado"]'::jsonb, 'header', true) end;
          end if;
          perform lance_event(m.id, m.minute, 'jogada', team, atk, q, res->'option'->>'win' || ' (' || pname(atk) || ')',
            scene_of(case when corner then 'escanteio' else 'passe' end, 'certo', atk, coalesce(q, atk), gk, def, res));
        else
          p := p || jsonb_build_object('shooter', atk, 'stage', 'def');
          perform lance_event(m.id, m.minute, 'jogada', team, atk, null, res->'option'->>'win' || ' (' || pname(atk) || ')',
            scene_of('drible', 'certo', atk, null, gk, def, res));
        end if;
      else
        perform lance_event(m.id, m.minute, 'perdeu', team, atk, null, res->'option'->>'lose' || ' (' || pname(atk) || ')',
          scene_of(case when corner then 'escanteio' when p->>'cat' = 'passes' then 'passe' else 'drible' end, 'errado', atk, q, gk, def, res));
        p := null; exit;
      end if;

    elsif st = 'def' then
      human_def := exists (select 1 from players where id = def and user_id is not null);
      if human_def or random() < 0.5 then
        if human_def then
          res := lance_decide(m.id, p - 'sit' - 'opts' - 'kind', def, 'defesa', p_live);
          if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', def); exit; end if;
          p := p - 'res' - 'decision' - 'waiting';
          ok := (res->>'success')::boolean;
          txt := case when ok then res->'option'->>'win' else res->'option'->>'lose' end;
        else
          ok := random() < clampn(0.2 + ((select overall from players where id = def) - (select overall from players where id = (p->>'shooter')::uuid)) / 200.0, 0.08, 0.4);
          txt := case when ok then 'Desarme de ' || pname(def) || '!' else null end;
        end if;
        if ok then
          perform add_stat(m.id, def, 'tackles');
          perform lance_event(m.id, m.minute, 'desarme', opp, def, null, coalesce(txt, 'Desarme!') || case when human_def then ' (' || pname(def) || ')' else '' end,
            scene_of('drible', 'errado', coalesce((p->>'shooter')::uuid, atk), null, gk, def, coalesce(res, '{}')));
          p := null; exit;
        elsif human_def then
          perform lance_event(m.id, m.minute, 'jogada', opp, def, null, txt || ' (' || pname(def) || ')');
        end if;
      end if;
      p := p || jsonb_build_object('stage', 'shot');

    elsif st = 'shot' then
      shooter := coalesce((p->>'shooter')::uuid, atk);
      scat := coalesce(p->>'shot_cat', 'finalizacao');
      res := lance_decide(m.id, p, shooter, scat, p_live);
      if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', shooter); exit; end if;
      p := p - 'res' - 'decision' - 'waiting' - 'sit' - 'opts';
      perform add_stat(m.id, shooter, 'shots');
      stype := case p->>'kind' when 'penalti' then 'penalti' when 'falta' then 'falta' else 'chute' end;
      if (res->>'success')::boolean then
        p := p || jsonb_build_object('stage', 'gk', 'shot_text', res->'option'->>'win', 'shot_attr', (res->'option'->>'attr'), 'shot_res', res);
      else
        perform lance_event(m.id, m.minute, 'chance', team, shooter, null, res->'option'->>'lose' || ' (' || pname(shooter) || ')',
          scene_of(stype, 'fora', shooter, null, gk, def, res, jsonb_build_object('header', res->'option'->>'id' = 'cabeca')));
        p := null; exit;
      end if;

    elsif st = 'gk' then
      shooter := coalesce((p->>'shooter')::uuid, atk);
      assist := (p->>'assist')::uuid;
      stype := case p->>'kind' when 'penalti' then 'penalti' when 'falta' then 'falta' else 'chute' end;
      gres := null;
      if gk is not null and exists (select 1 from players where id = gk and user_id is not null) then
        res := lance_decide(m.id, p - 'kind', gk, 'goleiro', p_live);
        if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', gk); exit; end if;
        p := p - 'res' - 'decision' - 'waiting';
        gres := res;
        ok := (res->>'success')::boolean;
        if p->>'kind' = 'penalti' and ok then ok := random() < 0.55; end if;   -- pênalti é difícil até pra quem acerta o canto
        txt := case when ok then res->'option'->>'win' || ' (' || pname(gk) || ')' else null end;
      else
        select coalesce(((attrs->>'reflexos')::int + (attrs->>'elasticidade')::int + (attrs->>'posicionamento')::int) / 3, 40) into gka from players where id = gk;
        sha := coalesce(eff_attr(m.id, shooter, coalesce(p->>'shot_attr', 'chute')), 50);
        save := clampn(0.3 + (coalesce(gka, 35) + match_bonus(m.id, gk) - sha) / 140.0, 0.1, 0.62);
        if p->>'kind' = 'penalti' then save := save * 0.45; end if;
        ok := gk is not null and random() < save;
        txt := case when ok then 'Defesaça de ' || pname(gk) || '!' else null end;
      end if;
      if ok then
        perform add_stat(m.id, gk, 'saves');
        perform lance_event(m.id, m.minute, 'defesa', opp, gk, null, txt,
          scene_of(stype, 'defesa', shooter, null, gk, def, coalesce(p->'shot_res', '{}'),
                   jsonb_build_object('header', p->'shot_res'->'option'->>'id' = 'cabeca', 'gk_choice', gres->'option'->>'id',
                                      'gk_by', case when coalesce((gres->>'human')::boolean, false) then pname(gk) end)));
      else
        perform add_stat(m.id, shooter, 'goals');
        perform add_stat(m.id, assist, 'assists');
        if is_home then update matches set home_goals = home_goals + 1 where id = m.id;
        else update matches set away_goals = away_goals + 1 where id = m.id; end if;
        select * into m from matches where id = m.id;
        perform lance_event(m.id, m.minute, 'gol', team, shooter, assist,
          case p->>'kind' when 'penalti' then 'GOL DE PÊNALTI! ' when 'falta' then 'GOL DE FALTA! ' else '' end ||
          coalesce(p->>'shot_text', 'GOL!') || ' — ' || pname(shooter) || coalesce(', passe de ' || pname(assist), ''),
          scene_of(stype, 'gol', shooter, assist, gk, def, coalesce(p->'shot_res', '{}'),
                   jsonb_build_object('header', p->'shot_res'->'option'->>'id' = 'cabeca', 'gk_choice', gres->'option'->>'id',
                                      'score', jsonb_build_array(m.home_goals, m.away_goals))));
        perform rel_add(shooter, 'torcida', case when (p->>'kind') in ('penalti','falta') then 3 else 2 end, 'Fez gol');
      end if;
      p := null; exit;
    else
      p := null; exit;
    end if;
  end loop;

  update matches set live_state = jsonb_set(coalesce(live_state, '{}'), '{pending}', coalesce(p, 'null'::jsonb)) where id = m.id;
  return case when p is null then 'livre' else 'decisao' end;
end $$;

-- ------------------------------------------------------------ TICK: decisão em andamento visível para todos
create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb; ck text; cn text;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if not locked then null;
  elsif m.status = 'agendada' and m.scheduled_at <= now() then perform start_match(m.id); select * into m from matches where id = p_match; end if;
  if locked and m.status = 'ao_vivo' then
    select coalesce((settings->>'tick_ms')::int, 1800) into ms from worlds where id = m.world_id;
    if exists (select 1 from match_decisions where match_id = m.id and resolved_at is null) then
      perform expire_decision(m.id);
    elsif m.last_tick is null or now() - m.last_tick >= make_interval(secs => ms / 1000.0) then
      perform match_step(m.id, true);
      update matches set last_tick = now() where id = m.id;
    end if;
    select * into m from matches where id = p_match;
  end if;
  select jsonb_build_object('id', d.id, 'player_id', d.player_id, 'situation', d.situation, 'options', d.options,
                            'expires_at', d.expires_at, 'category', d.outcome, 'nickname', p.nickname, 'user_id', p.user_id,
                            'weight', d.weight, 'kind', d.kind, 'club_id', (select club_id from lineups where match_id = m.id and d.player_id = any(starters) limit 1))
    into dec from match_decisions d join players p on p.id = d.player_id
   where d.match_id = m.id and d.resolved_at is null order by d.expires_at limit 1;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  select kind, name into ck, cn from competitions where id = m.competition_id;
  ht := m.live_state->'halftime';
  if ht is not null then
    ht := ht || jsonb_build_object('home_coach', (select user_id from players where id = human_coach_of(m.home_club_id)),
                                   'away_coach', (select user_id from players where id = human_coach_of(m.away_club_id)));
  end if;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', ht,
                            'referee', m.referee, 'crowd', m.crowd, 'competition', jsonb_build_object('kind', ck, 'name', cn),
                            'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)));
end $$;

revoke execute on function pass_targets(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function corner_opts(uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function scene_of(text, text, uuid, uuid, uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function lance_decide(uuid, jsonb, uuid, text, boolean) from public, anon, authenticated;
revoke execute on function lance_continue(uuid, boolean) from public, anon, authenticated;
revoke execute on function expire_decision(uuid, boolean) from public, anon, authenticated;
grant execute on function answer_decision(uuid, text, numeric) to authenticated;
grant execute on function match_tick(uuid) to authenticated;

commit;
