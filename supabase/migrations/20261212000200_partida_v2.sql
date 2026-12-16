-- ============================================================
-- THE CLUB — PARTIDA V2 (12/12)
-- Juiz com temperamento, faltas, cartões, lesões, pênalti/falta/escanteio com batedores,
-- craque (+5) e capitão (+2), funções em campo, torcida do mandante (público e bilheteria),
-- conversa do intervalo, peso do lance (normal/importante/decisivo), estilo das decisões
-- mexendo nas relações, finanças por rodada (salários, patrocínio, bilheteria) e meta da diretoria.
-- ============================================================
begin;

alter table matches add column if not exists referee jsonb;
alter table matches add column if not exists crowd jsonb;
alter table match_decisions add column if not exists weight int not null default 1;

-- ------------------------------------------------------------ AJUDANTES
create or replace function match_bonus(p_match uuid, p_player uuid) returns int language sql stable as $$
  select coalesce((select sum(case when l.tactic->'roles'->>'craque' = p_player::text then 5 else 0 end
                         + case when l.tactic->'roles'->>'capitao' = p_player::text then 2 else 0 end)::int
                     from lineups l where l.match_id = p_match), 0)
$$;

create or replace function eff_attr(p_match uuid, p_player uuid, p_attr text) returns int language sql stable as $$
  select coalesce((p.attrs->>p_attr)::int, 40) + match_bonus(p_match, p.id) + (p.morale - 60) / 10
         - case when p.condition < 40 then 3 else 0 end
    from players p where p.id = p_player
$$;

create or replace function team_strength(p_ids uuid[]) returns numeric language sql stable as $$
  select coalesce(avg(overall * (0.75 + condition / 400.0)), 50) from players where id = any(p_ids)
$$;

create or replace function lineup_strength(p_match uuid, p_club uuid) returns numeric language sql stable as $$
  select coalesce(avg((p.overall + match_bonus(p_match, p.id)) * (0.75 + p.condition / 400.0)), 50)
    from lineups l join players p on p.id = any(l.starters) where l.match_id = p_match and l.club_id = p_club
$$;

-- estilo da decisão: ousada, segura, coletiva, fominha
create or replace function option_style(p_opt jsonb, p_cat text) returns text language sql immutable as $$
  select case when p_cat = 'passes' and (p_opt->>'diff')::int < 3 then 'coletiva'
              when (p_opt->>'diff')::int = 3 then 'ousada'
              when p_cat = 'dribles' then 'fominha'
              when (p_opt->>'diff')::int = 1 then 'segura'
              else 'normal' end
$$;

create or replace function style_opts(p_opts jsonb, p_cat text) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(o || jsonb_build_object('style', option_style(o, p_cat))), '[]') from jsonb_array_elements(p_opts) o
$$;

-- peso do lance: 1 normal, 2 importante, 3 decisivo
create or replace function lance_weight(m matches, p_kind text) returns int language plpgsql stable as $$
declare mins int; diff int := abs(m.home_goals - m.away_goals);
begin
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  if p_kind = 'penalti' or (m.minute >= mins - 6 and diff <= 1) then return 3; end if;
  if p_kind in ('falta','escanteio') or (m.minute >= mins / 2 and diff <= 1) then return 2; end if;
  return 1;
end $$;

-- escolha com peso pela função de cada um no time
create or replace function pick_player_f(p_ids uuid[], p_role text, p_funcs jsonb) returns uuid language plpgsql volatile as $$
declare ids uuid[]; ws numeric[]; tot numeric := 0; x numeric; acc numeric := 0; i int;
begin
  select array_agg(p.id), array_agg(
           (case p_role
              when 'atk' then case p.position when 'ATA' then 5 when 'PON' then 4 when 'MEI' then 3 when 'VOL' then 1.5 when 'LAT' then 1.3 when 'ZAG' then 0.5 else 0 end
              else case p.position when 'ZAG' then 4 when 'LAT' then 3 when 'VOL' then 3 when 'MEI' then 1 when 'PON' then 0.6 when 'ATA' then 0.3 else 0 end
            end)
           * case when p.user_id is not null then 3.2 else 1 end
           * case coalesce(p_funcs->>p.id::text, 'livre')
               when 'finalizador' then case when p_role = 'atk' then 1.8 else 0.5 end
               when 'ponta' then case when p_role = 'atk' then 1.4 else 0.7 end
               when 'armador' then case when p_role = 'atk' then 1.2 else 0.8 end
               when 'marcador' then case when p_role = 'atk' then 0.5 else 1.8 end
               when 'muralha' then case when p_role = 'atk' then 0.3 else 2.0 end
               else 1 end)
    into ids, ws from players p where p.id = any(p_ids);
  if ids is null then return null; end if;
  for i in 1 .. array_length(ws, 1) loop tot := tot + ws[i]; end loop;
  if tot <= 0 then return ids[1]; end if;
  x := random() * tot;
  for i in 1 .. array_length(ws, 1) loop
    acc := acc + ws[i];
    if acc >= x and ws[i] > 0 then return ids[i]; end if;
  end loop;
  return ids[array_length(ids, 1)];
end $$;

-- ------------------------------------------------------------ ESCALAÇÃO (treinador de carreira não joga; técnico IA pode barrar quem está brigado com ele)
create or replace function pick_lineup(p_club uuid)
returns table (formation text, starters uuid[], bench uuid[], source text, set_by uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  cl club_lineups; form text; ok boolean := false; ai_coach boolean;
  g uuid[] := '{}'; d uuid[] := '{}'; m uuid[] := '{}'; a uuid[] := '{}'; rest uuid[] := '{}';
  nd int; nm int; na int; r record; l text; placed boolean; x text;
begin
  select * into cl from club_lineups c where c.club_id = p_club;
  if found then
    select count(*) = 7 into ok from players p
     where p.id = any(cl.starters) and p.club_id = p_club and p.career = 'jogador' and (p.injured_until is null or p.injured_until <= current_date);
    ok := ok and array_length(cl.starters, 1) = 7;
  end if;
  if ok then
    return query select cl.formation, cl.starters,
      coalesce((select array_agg(b) from unnest(cl.bench) b join players p on p.id = b
                 where p.club_id = p_club and p.career = 'jogador' and (p.injured_until is null or p.injured_until <= current_date)), '{}'),
      'treinador'::text, cl.set_by;
    return;
  end if;

  select coalesce(co.is_ai, true) into ai_coach from coaches co where co.club_id = p_club and co.status = 'ativo';
  ai_coach := coalesce(ai_coach, true);
  select coalesce(co.preferred_formation, c.formation, '2-3-1') into form
    from clubs c left join coaches co on co.club_id = c.id and co.status = 'ativo' where c.id = p_club;
  if form !~ '^\d-\d-\d$' then form := '2-3-1'; end if;
  nd := split_part(form, '-', 1)::int; nm := split_part(form, '-', 2)::int; na := split_part(form, '-', 3)::int;
  for r in
    select p.id, p.position,
           (p.user_id is not null and (not ai_coach or rel_get(p.id, 'tecnico') > -40)) as human
      from players p
     where p.club_id = p_club and p.career = 'jogador' and (p.injured_until is null or p.injured_until <= current_date)
     order by (p.user_id is not null and (not ai_coach or rel_get(p.id, 'tecnico') > -40)) desc,
              (p.overall + case when p.user_id is not null then rel_get(p.id, 'tecnico') / 10 else 0 end) * (0.6 + p.condition / 250.0) desc
  loop
    l := line_of(r.position); placed := true;
    if l = 'GOL' and coalesce(array_length(g, 1), 0) < 1 then g := g || r.id;
    elsif l = 'DEF' and coalesce(array_length(d, 1), 0) < nd then d := d || r.id;
    elsif l = 'MID' and coalesce(array_length(m, 1), 0) < nm then m := m || r.id;
    elsif l = 'ATT' and coalesce(array_length(a, 1), 0) < na then a := a || r.id;
    elsif r.human and l <> 'GOL' then
      placed := false;
      foreach x in array array['MID','ATT','DEF'] loop
        if x = 'MID' and coalesce(array_length(m, 1), 0) < nm then m := m || r.id; placed := true; exit; end if;
        if x = 'ATT' and coalesce(array_length(a, 1), 0) < na then a := a || r.id; placed := true; exit; end if;
        if x = 'DEF' and coalesce(array_length(d, 1), 0) < nd then d := d || r.id; placed := true; exit; end if;
      end loop;
    else placed := false;
    end if;
    if not placed then rest := rest || r.id; end if;
  end loop;
  while coalesce(array_length(g, 1), 0) < 1 and coalesce(array_length(rest, 1), 0) > 0 loop g := g || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(d, 1), 0) < nd and coalesce(array_length(rest, 1), 0) > 0 loop d := d || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(m, 1), 0) < nm and coalesce(array_length(rest, 1), 0) > 0 loop m := m || rest[1]; rest := rest[2:]; end loop;
  while coalesce(array_length(a, 1), 0) < na and coalesce(array_length(rest, 1), 0) > 0 loop a := a || rest[1]; rest := rest[2:]; end loop;
  return query select form, g || d || m || a, rest[1:5], 'auto'::text, null::uuid;
end $$;

create or replace function set_club_lineup(p_formation text, p_starters uuid[], p_bench uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; n int; s int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null or me.club_id is null then raise exception 'Você não está em um clube'; end if;
  if not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador pode mudar a escalação'; end if;
  if p_formation !~ '^\d-\d-\d$' then raise exception 'Formação inválida'; end if;
  s := split_part(p_formation, '-', 1)::int + split_part(p_formation, '-', 2)::int + split_part(p_formation, '-', 3)::int;
  if s <> 6 then raise exception 'A formação precisa somar 6 jogadores de linha'; end if;
  if coalesce(array_length(p_starters, 1), 0) <> 7 then raise exception 'Escolha 7 titulares'; end if;
  if (select count(distinct x) from unnest(p_starters) x) <> 7 then raise exception 'Jogador repetido entre os titulares'; end if;
  select count(*) into n from players where id = any(p_starters) and club_id = me.club_id and career = 'jogador' and (injured_until is null or injured_until <= current_date);
  if n <> 7 then raise exception 'Algum titular não está disponível'; end if;
  p_bench := coalesce(p_bench, '{}');
  if array_length(p_bench, 1) > 5 then raise exception 'No máximo 5 reservas'; end if;
  if p_bench && p_starters then raise exception 'Reserva não pode ser titular'; end if;
  if (select count(*) from players where id = any(p_bench) and club_id = me.club_id and career = 'jogador') <> coalesce(array_length(p_bench, 1), 0) then
    raise exception 'Reserva inválido'; end if;
  insert into club_lineups (club_id, formation, starters, bench, set_by, updated_at)
  values (me.club_id, p_formation, p_starters, p_bench, me.id, now())
  on conflict (club_id) do update set formation = excluded.formation, starters = excluded.starters, bench = excluded.bench,
    set_by = excluded.set_by, updated_at = now();
  return lineup_view(me.club_id);
end $$;

-- escalação da partida guarda os cargos (craque, capitão, batedores, funções)
create or replace function auto_lineup(p_match uuid, p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pl record; roles jsonb; cap uuid;
begin
  if exists (select 1 from lineups where match_id = p_match and club_id = p_club) then return; end if;
  select * into pl from pick_lineup(p_club);
  roles := club_match_roles(p_club);
  select player_id into cap from club_roles where club_id = p_club and role = 'capitao' and ended_at is null and player_id = any(pl.starters) limit 1;
  if cap is null then
    select id into cap from players where id = any(pl.starters) order by (attrs->>'lideranca')::int desc nulls last limit 1;
  end if;
  roles := roles || jsonb_build_object('capitao', cap);
  insert into lineups (match_id, club_id, formation, starters, bench, captain_id, tactic, set_by)
  values (p_match, p_club, pl.formation, pl.starters, coalesce(pl.bench, '{}'), cap,
          jsonb_build_object('ordered', true, 'source', pl.source, 'roles', roles), pl.set_by);
end $$;

-- ------------------------------------------------------------ JUIZ
create or replace function gen_referee() returns jsonb language sql volatile as $$
  select jsonb_build_object(
    'name', pick(array['Wagner Apito','Cláudio Cartão','Rodrigo Bandeira','Marcelo Regra','Paulo Vê-Tudo','Edson Lei',
                       'Sandro Firme','Bruno Calmaria','Júlio Rocha','Fábio Lupa','Gilmar Trilo','Renan Prancheta']),
    'temper', t,
    'label', case t when 'rigoroso' then 'Rigoroso: apita tudo e dá cartão fácil'
                    when 'deixa_jogar' then 'Deixa o jogo correr: quase não apita'
                    when 'caseiro' then 'Caseiro: costuma ajudar o time da casa'
                    when 'confuso' then 'Confuso: marca coisa que ninguém viu'
                    else 'Equilibrado' end)
  from (select pick(array['rigoroso','deixa_jogar','caseiro','confuso','equilibrado','equilibrado']) t) x
$$;

-- ------------------------------------------------------------ INÍCIO: juiz, público, fator da torcida
create or replace function start_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; lh lineups; la lineups; pid uuid; hc clubs; ref jsonb; pub int; fac numeric; hs numeric; ast numeric; tkt int;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'agendada' then return; end if;
  perform auto_lineup(m.id, m.home_club_id);
  perform auto_lineup(m.id, m.away_club_id);
  select * into lh from lineups where match_id = m.id and club_id = m.home_club_id;
  select * into la from lineups where match_id = m.id and club_id = m.away_club_id;
  foreach pid in array lh.starters loop perform ensure_stats(m.id, pid, m.home_club_id); end loop;
  foreach pid in array la.starters loop perform ensure_stats(m.id, pid, m.away_club_id); end loop;
  select * into hc from clubs where id = m.home_club_id;
  ref := gen_referee();
  pub := least(hc.fans, round(hc.fans * least(0.98, 0.3 + hc.morale / 300.0 + hc.hype / 100.0 + case when hc.cheap_tickets then 0.25 else 0 end)))::int;
  fac := 0.015 + 0.04 * ln(greatest(pub, 50)) / ln(80000) + hc.hype / 500.0 + (hc.morale - 60) / 600.0
         + case when ref->>'temper' = 'caseiro' then 0.025 else 0 end;
  tkt := case coalesce((select code from divisions where id = hc.division_id), 'D') when 'A' then 80 when 'B' then 45 when 'C' then 25 else 12 end
         / case when hc.cheap_tickets then 2 else 1 end;
  hs := lineup_strength(m.id, m.home_club_id) * (1 + fac);
  ast := lineup_strength(m.id, m.away_club_id);
  update clubs set hype = 0, cheap_tickets = false where id = hc.id;
  update matches set status = 'ao_vivo', minute = 0, started_at = now(), last_tick = now() - interval '10 seconds',
         home_strength = hs, away_strength = ast, referee = ref,
         crowd = jsonb_build_object('publico', pub, 'fans', hc.fans, 'factor', round(fac * 100, 1), 'ticket', tkt, 'cheap', hc.cheap_tickets),
         live_state = jsonb_build_object('pending', null, 'poss_home', 0, 'poss_away', 0)
   where id = m.id;
  insert into match_events (match_id, minute, kind, data) values (m.id, 0, 'apito',
    jsonb_build_object('text', 'Rola a bola! Juiz: ' || (ref->>'name') || ' (' || lower(ref->>'label') || '). Público: ' ||
                       replace(to_char(pub, 'FM999G999'), ',', '.') || ' torcedores do ' || hc.short_name || '.'));
end $$;

-- ------------------------------------------------------------ DECISÃO (com bônus, peso e situação especial)
create or replace function roll_custom(p_cat text, p_sit text, p_opts text[]) returns jsonb language sql volatile as $$
  select jsonb_build_object('situation', p_sit, 'options',
         (select jsonb_agg(lance_pool()->p_cat->'pool'->o order by random())
            from (select o from unnest(p_opts) o order by random() limit 4) q))
$$;

create or replace function lance_decide(p_match uuid, p_pending jsonb, p_player uuid, p_cat text, p_live boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players; roll jsonb; opt jsonb; acc numeric; ok boolean; did uuid; secs int; m matches; w int; a int;
begin
  if p_pending ? 'res' and (p_pending->'res'->>'player')::uuid = p_player then return p_pending->'res'; end if;
  select * into pl from players where id = p_player;
  select * into m from matches where id = p_match;
  if p_pending ? 'sit' then
    roll := roll_custom(p_cat, p_pending->>'sit', array(select jsonb_array_elements_text(p_pending->'opts')));
  else
    roll := roll_options(p_cat);
  end if;
  roll := jsonb_set(roll, '{options}', style_opts(roll->'options', p_cat));
  w := lance_weight(m, p_pending->>'kind');
  if pl.user_id is not null and p_live then
    select coalesce((settings->>'decision_seconds')::int, 20) into secs from worlds where id = m.world_id;
    insert into match_decisions (match_id, player_id, minute, situation, options, expires_at, outcome, weight)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', now() + make_interval(secs => secs), p_cat, w)
    returning id into did;
    return jsonb_build_object('wait', true, 'decision', did);
  end if;
  opt := ai_pick(roll->'options', pl.personality);
  a := eff_attr(p_match, p_player, opt->>'attr');
  acc := ai_acc(a);
  ok := random() < lance_chance(a, (opt->>'diff')::int, acc);
  if pl.user_id is not null then
    insert into match_decisions (match_id, player_id, minute, situation, options, chosen_option, timing, outcome, auto, expires_at, resolved_at, weight)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', opt->>'id', round(acc, 3),
            case when ok then 'sucesso' else 'falha' end, true, now(), now(), w);
  end if;
  return jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', p_player);
end $$;

-- consequência social da decisão (só de humano que respondeu)
create or replace function decision_relations(p_player uuid, p_opt jsonb, p_ok boolean, p_w int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st text := coalesce(p_opt->>'style', 'normal'); out jsonb := '[]';
begin
  if st = 'ousada' then
    if p_ok then perform rel_add(p_player, 'torcida', 2 * p_w, 'Jogada ousada deu certo'); out := out || jsonb_build_object('who', 'Torcida', 'd', 2 * p_w);
    else perform rel_add(p_player, 'tecnico', -2 * p_w, 'Arriscou demais e perdeu'); out := out || jsonb_build_object('who', 'Técnico', 'd', -2 * p_w); end if;
  elsif st = 'coletiva' then
    if p_ok then perform rel_add(p_player, 'elenco', 2 * p_w, 'Jogou pro time'); out := out || jsonb_build_object('who', 'Elenco', 'd', 2 * p_w); end if;
  elsif st = 'fominha' then
    if p_ok then perform rel_add(p_player, 'torcida', p_w, 'Resolveu sozinho'); out := out || jsonb_build_object('who', 'Torcida', 'd', p_w);
    else perform rel_add(p_player, 'elenco', -2 * p_w, 'Prendeu a bola e perdeu'); out := out || jsonb_build_object('who', 'Elenco', 'd', -2 * p_w); end if;
  elsif st = 'segura' then
    if p_ok then perform rel_add(p_player, 'tecnico', p_w, 'Jogou com segurança'); out := out || jsonb_build_object('who', 'Técnico', 'd', p_w);
    else perform rel_add(p_player, 'torcida', -p_w, 'Errou o simples'); out := out || jsonb_build_object('who', 'Torcida', 'd', -p_w); end if;
  end if;
  return out;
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
           (live_state->'pending') || jsonb_build_object('res', jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', pl.id)))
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
           (live_state->'pending') || jsonb_build_object('res', jsonb_build_object('success', ok, 'option', opt, 'acc', acc, 'player', pl.id)))
   where id = p_match;
  perform lance_continue(p_match, p_live);
  return true;
end $$;

-- ------------------------------------------------------------ LANCE (com bola parada)
create or replace function lance_continue(p_match uuid, p_live boolean) returns text
language plpgsql security definer set search_path = public as $$
declare
  m matches; p jsonb; st text; team uuid; opp uuid; atk uuid; def uuid; gk uuid; shooter uuid; assist uuid;
  res jsonb; human_def boolean; ok boolean; txt text; mine uuid[]; q uuid; save numeric; gka int; sha int;
  is_home boolean; scat text; funcs jsonb;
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
      res := lance_decide(m.id, p, atk, p->>'cat', p_live);
      if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', atk); exit; end if;
      p := p - 'res' - 'decision' - 'waiting' - 'sit' - 'opts';
      if (res->>'success')::boolean then
        if p->>'cat' = 'passes' then
          select starters, tactic->'roles'->'funcoes' into mine, funcs from lineups where match_id = m.id and club_id = team;
          q := pick_player_f(array_remove(mine, atk), 'atk', coalesce(funcs, '{}'));
          perform add_stat(m.id, atk, 'key_passes');
          p := p || jsonb_build_object('shooter', coalesce(q, atk), 'assist', atk, 'stage', 'def');
          if p->>'kind' = 'escanteio' then
            p := p || jsonb_build_object('sit', 'Cruzamento na medida, você chega na área.', 'opts', '["cabeca","primeira","forte","colocado"]'::jsonb);
          end if;
        else
          p := p || jsonb_build_object('shooter', atk, 'stage', 'def');
        end if;
        perform lance_event(m.id, m.minute, 'jogada', team, atk, null, res->'option'->>'win' || ' (' || pname(atk) || ')');
      else
        perform lance_event(m.id, m.minute, 'perdeu', team, atk, null, res->'option'->>'lose' || ' (' || pname(atk) || ')');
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
          perform lance_event(m.id, m.minute, 'desarme', opp, def, null, coalesce(txt, 'Desarme!') || case when human_def then ' (' || pname(def) || ')' else '' end);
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
      if (res->>'success')::boolean then
        p := p || jsonb_build_object('stage', 'gk', 'shot_text', res->'option'->>'win', 'shot_attr', (res->'option'->>'attr'));
      else
        perform lance_event(m.id, m.minute, 'chance', team, shooter, null, res->'option'->>'lose' || ' (' || pname(shooter) || ')');
        p := null; exit;
      end if;

    elsif st = 'gk' then
      shooter := coalesce((p->>'shooter')::uuid, atk);
      assist := (p->>'assist')::uuid;
      if gk is not null and exists (select 1 from players where id = gk and user_id is not null) then
        res := lance_decide(m.id, p - 'kind', gk, 'goleiro', p_live);
        if res ? 'wait' then p := p || jsonb_build_object('decision', res->'decision', 'waiting', gk); exit; end if;
        p := p - 'res' - 'decision' - 'waiting';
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
        perform lance_event(m.id, m.minute, 'defesa', opp, gk, null, txt);
      else
        perform add_stat(m.id, shooter, 'goals');
        perform add_stat(m.id, assist, 'assists');
        if is_home then update matches set home_goals = home_goals + 1 where id = m.id;
        else update matches set away_goals = away_goals + 1 where id = m.id; end if;
        perform lance_event(m.id, m.minute, 'gol', team, shooter, assist,
          case p->>'kind' when 'penalti' then 'GOL DE PÊNALTI! ' when 'falta' then 'GOL DE FALTA! ' else '' end ||
          coalesce(p->>'shot_text', 'GOL!') || ' — ' || pname(shooter) || coalesce(', passe de ' || pname(assist), ''));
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

-- ------------------------------------------------------------ FALTAS, CARTÕES, LESÕES E BOLA PARADA
create or replace function match_foul(p_match uuid) returns text
language plpgsql security definer set search_path = public as $$
declare m matches; t text; victim_team uuid; foul_team uuid; vt uuid[]; ft uuid[]; fouler uuid; victim uuid; gk uuid;
        py numeric; card text := null; yellows int; roles jsonb; taker uuid; kind text; x numeric; human boolean; days int;
begin
  select * into m from matches where id = p_match;
  t := coalesce(m.referee->>'temper', 'equilibrado');
  -- quem sofre a falta é quem está atacando (o caseiro ajuda o mandante)
  if random() < (m.home_strength / (m.home_strength + m.away_strength) + (case when t = 'caseiro' then 0.12 else 0 end)) then
    victim_team := m.home_club_id; foul_team := m.away_club_id;
  else victim_team := m.away_club_id; foul_team := m.home_club_id; end if;
  select starters, tactic->'roles' into vt, roles from lineups where match_id = m.id and club_id = victim_team;
  select starters into ft from lineups where match_id = m.id and club_id = foul_team;
  victim := pick_player_f(vt, 'atk', '{}'); fouler := pick_player_f(ft, 'def', '{}');
  if victim is null or fouler is null then return 'livre'; end if;
  py := case t when 'rigoroso' then 0.55 when 'deixa_jogar' then 0.14 when 'confuso' then 0.4 else 0.28 end
        * case when t = 'caseiro' and foul_team = m.home_club_id then 0.5 when t = 'caseiro' then 1.4 else 1 end;
  human := exists (select 1 from players where id = fouler and user_id is not null);
  if random() < (case t when 'rigoroso' then 0.05 when 'confuso' then 0.04 else 0.02 end) then card := 'vermelho';
  elsif random() < py then
    perform ensure_stats(m.id, fouler, foul_team);
    select yellow into yellows from match_player_stats where match_id = m.id and player_id = fouler;
    card := case when coalesce(yellows, 0) >= 1 then 'vermelho' else 'amarelo' end;
  end if;
  if card = 'amarelo' then
    perform add_stat(m.id, fouler, 'yellow');
    perform lance_event(m.id, m.minute, 'cartao_amarelo', foul_team, fouler, null, 'Cartão amarelo para ' || pname(fouler) || ' (falta em ' || pname(victim) || ').');
    if human then perform rel_add(fouler, 'tecnico', -2, 'Levou amarelo'); end if;
  elsif card = 'vermelho' then
    perform add_stat(m.id, fouler, 'red');
    update lineups set starters = array_remove(starters, fouler) where match_id = m.id and club_id = foul_team;
    if foul_team = m.home_club_id then update matches set home_strength = home_strength * 0.88 where id = m.id;
    else update matches set away_strength = away_strength * 0.88 where id = m.id; end if;
    perform lance_event(m.id, m.minute, 'cartao_vermelho', foul_team, fouler, null, 'VERMELHO! ' || pname(fouler) || ' está expulso!');
    if human then perform rel_add(fouler, 'tecnico', -10, 'Foi expulso'); perform rel_add(fouler, 'torcida', -4, 'Deixou o time com um a menos'); end if;
  else
    perform lance_event(m.id, m.minute, 'falta', foul_team, fouler, null, 'Falta de ' || pname(fouler) || ' em ' || pname(victim) || '.');
  end if;
  -- lesão de quem sofreu (a ala médica do clube encurta)
  if random() < 0.05 then
    days := greatest(1, rnd(1, 7) - (facility_level(victim_team, 'ala_medica') - 1));
    update players set injured_until = current_date + days where id = victim;
    perform lance_event(m.id, m.minute, 'lesao', victim_team, victim, null, pname(victim) || ' sentiu a pancada e joga no sacrifício (' || days || ' dia(s) fora depois do jogo).');
  end if;
  -- bola parada perigosa
  x := random();
  if x < (case t when 'confuso' then 0.12 when 'caseiro' then (case when victim_team = m.home_club_id then 0.13 else 0.04 end) when 'deixa_jogar' then 0.04 else 0.07 end) then
    kind := 'penalti'; taker := nullif(roles->>'penalti', '')::uuid;
  elsif x < 0.4 then
    kind := 'falta'; taker := nullif(roles->>'falta', '')::uuid;
  else return 'livre'; end if;
  if taker is null or not (taker = any(vt)) then taker := pick_player_f(vt, 'atk', '{}'); end if;
  select id into gk from players where id = any(ft) and position = 'GOL' limit 1;
  perform lance_event(m.id, m.minute, case when kind = 'penalti' then 'penalti' else 'bola_parada' end, victim_team, taker, null,
    case when kind = 'penalti' then 'PÊNALTI! ' || (m.referee->>'name') || ' aponta a marca. ' || pname(taker) || ' vai bater.'
         else 'Falta perigosa na entrada da área. ' || pname(taker) || ' ajeita a bola.' end);
  update matches set live_state = jsonb_set(live_state, '{pending}', jsonb_build_object(
    'team', victim_team, 'atk', taker, 'def', null, 'gk', gk, 'cat', 'finalizacao', 'shooter', taker, 'kind', kind, 'stage', 'shot',
    'shot_cat', case when kind = 'penalti' then 'penaltis' else 'finalizacao' end,
    'sit', case when kind = 'penalti' then 'Pênalti! O estádio em silêncio…' else 'Falta perigosa na entrada da área!' end,
    'opts', case when kind = 'penalti' then '["alto_esq","rasteiro_dir","meio","paradinha","forte_meio","rasteiro_esq"]'::jsonb
                 else '["colocado","forte","trivela","rasteiro"]'::jsonb end)) where id = m.id;
  return lance_continue(m.id, true);
end $$;

-- ------------------------------------------------------------ INTERVALO: conversa no vestiário
create or replace function talk_pool() returns jsonb language sql immutable as $$ select '{
 "raca":{"label":"Cobrar raça","lines":["Quero ver sangue no olho! Cada dividida é a última!","Isso aqui é final, rapaziada! Raça!"],"eff":{"perdendo":6,"empatando":3,"ganhando":0}},
 "calma":{"label":"Pedir calma","lines":["Calma, toca a bola. O jogo é nosso se a gente tiver cabeça.","Respira. Sem afobação, que o gol sai."],"eff":{"perdendo":1,"empatando":3,"ganhando":4}},
 "elogio":{"label":"Elogiar o time","lines":["Que primeiro tempo! Continuem assim que tá lindo.","Orgulho de vocês. Mais vinte minutos disso!"],"eff":{"perdendo":-3,"empatando":2,"ganhando":5}},
 "bronca":{"label":"Dar uma bronca","lines":["Que vergonha! Vocês tão dormindo em campo!","Se continuar assim, metade vai pro banco no próximo jogo!"],"eff":{"perdendo":8,"empatando":2,"ganhando":-4}},
 "ataque":{"label":"Ir pra cima","lines":["Adianta a marcação e vai pra cima deles!","Todo mundo no ataque, eu quero gol!"],"eff":{"perdendo":7,"empatando":4,"ganhando":-2}},
 "fechar":{"label":"Fechar a casinha","lines":["Linha baixa, ninguém passa! Segura esse resultado.","Fecha tudo e sai no contra-ataque."],"eff":{"perdendo":-5,"empatando":0,"ganhando":6}}
}'::jsonb $$;

create or replace function human_coach_of(p_club uuid) returns uuid language sql stable as $$
  select co.player_id from coaches co join players p on p.id = co.player_id
   where co.club_id = p_club and co.status = 'ativo' and not co.is_ai and p.user_id is not null limit 1
$$;

create or replace function ai_talk(p_club uuid, p_diff int) returns text language sql volatile as $$
  select case when p_diff < 0 then pick(case when co.personality in ('autoritario','disciplinador') then array['bronca','bronca','raca','ataque']
                                            when co.personality = 'ofensivo' then array['ataque','ataque','raca'] else array['raca','ataque','calma'] end)
              when p_diff > 0 then pick(case when co.personality = 'defensivo' then array['fechar','fechar','calma']
                                            when co.personality = 'motivador' then array['elogio','elogio','calma'] else array['calma','elogio','fechar'] end)
              else pick(array['raca','calma','ataque']) end
    from coaches co where co.club_id = p_club and co.status = 'ativo'
  union all select 'calma' limit 1
$$;

create or replace function apply_halftime(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; ht jsonb; side text; club uuid; diff int; talk text; tp jsonb; eff numeric; skill numeric; hc uuid; line text; mult numeric;
begin
  select * into m from matches where id = p_match for update;
  ht := m.live_state->'halftime';
  if ht is null or (ht->>'done')::boolean then return; end if;
  foreach side in array array['home','away'] loop
    club := case when side = 'home' then m.home_club_id else m.away_club_id end;
    diff := case when side = 'home' then m.home_goals - m.away_goals else m.away_goals - m.home_goals end;
    talk := coalesce(ht->>side, ai_talk(club, diff));
    tp := talk_pool()->talk;
    eff := (tp->'eff'->>(case when diff < 0 then 'perdendo' when diff > 0 then 'ganhando' else 'empatando' end))::numeric;
    hc := human_coach_of(club);
    skill := case when hc is not null then coalesce((select ((attrs->>'motivacao')::int + coalesce((attrs->>'leitura')::int, (attrs->>'motivacao')::int)) / 2.0 from players where id = hc), 50)
                  else coalesce((select case personality when 'motivador' then 65 when 'disciplinador' then 60 when 'estrategista' then 58 else 50 end from coaches where club_id = club and status = 'ativo'), 50) end;
    mult := 1 + eff / 100.0 * (0.6 + skill / 100.0) * (1 + (facility_level(club, 'vestiario') - 1) * 0.06);
    if side = 'home' then update matches set home_strength = home_strength * mult where id = m.id;
    else update matches set away_strength = away_strength * mult where id = m.id; end if;
    if talk = 'ataque' then   -- jogo aberto: o rival também ganha espaço
      if side = 'home' then update matches set away_strength = away_strength * 1.03 where id = m.id;
      else update matches set home_strength = home_strength * 1.03 where id = m.id; end if;
    end if;
    line := tp->'lines'->>(floor(random() * 2))::int;
    perform lance_event(m.id, m.minute, 'vestiario', club, hc, null,
      'Vestiário: ' || (tp->>'label') || ' — "' || line || '"', jsonb_build_object('talk', talk, 'eff', round((mult - 1) * 100, 1)));
    -- os jogadores humanos sentem a conversa
    update players set morale = least(100, greatest(0, morale + case talk when 'elogio' then 3 when 'bronca' then -2 when 'raca' then 1 else 0 end))
     where club_id = club and user_id is not null and career = 'jogador';
    if talk in ('elogio','bronca') then
      perform rel_add(p.id, 'tecnico', case when talk = 'elogio' then 2 else -2 end,
                      case when talk = 'elogio' then 'Elogio no intervalo' else 'Bronca no intervalo' end)
         from players p where p.club_id = club and p.user_id is not null and p.career = 'jogador';
    end if;
    ht := ht || jsonb_build_object(side, talk);
  end loop;
  update matches set live_state = jsonb_set(live_state, '{halftime}', ht || '{"done":true}') where id = m.id;
end $$;

create or replace function halftime_talk(p_match uuid, p_talk text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := my_player_id(); side text; ht jsonb;
begin
  if not talk_pool() ? p_talk then raise exception 'Fala inválida'; end if;
  select * into m from matches where id = p_match for update;
  ht := m.live_state->'halftime';
  if ht is null or (ht->>'done')::boolean then raise exception 'Não é hora do intervalo'; end if;
  if human_coach_of(m.home_club_id) = me then side := 'home';
  elsif human_coach_of(m.away_club_id) = me then side := 'away';
  else raise exception 'Só o treinador fala no vestiário'; end if;
  ht := ht || jsonb_build_object(side, p_talk);
  update matches set live_state = jsonb_set(live_state, '{halftime}', ht) where id = m.id;
  if (ht ? 'home' or human_coach_of(m.home_club_id) is null) and (ht ? 'away' or human_coach_of(m.away_club_id) is null) then
    perform apply_halftime(m.id);
  end if;
  return jsonb_build_object('ok', true, 'talk', p_talk);
end $$;

-- ------------------------------------------------------------ UM MINUTO DE JOGO
create or replace function match_step(p_match uuid, p_live boolean) returns text
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; team uuid; opp uuid; mine uuid[]; theirs uuid[]; atk uuid; def uuid; gk uuid; cat text; x numeric;
        ht jsonb; funcs jsonb; ofuncs jsonb; f text; t text; roles jsonb; taker uuid;
begin
  select * into m from matches where id = p_match;
  if m.status <> 'ao_vivo' then return m.status; end if;
  if m.live_state->'pending' is not null and m.live_state->'pending' <> 'null'::jsonb then
    return lance_continue(m.id, p_live);
  end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  -- intervalo: espera o treinador humano falar (até 30 s); se não falar, a IA fala por ele
  ht := m.live_state->'halftime';
  if ht is not null and not coalesce((ht->>'done')::boolean, false) then
    if p_live and now() < (ht->>'until')::timestamptz
       and ((human_coach_of(m.home_club_id) is not null and not ht ? 'home') or (human_coach_of(m.away_club_id) is not null and not ht ? 'away')) then
      return 'intervalo';
    end if;
    perform apply_halftime(m.id);
    return 'livre';
  end if;
  if m.minute >= mins then perform finish_match(m.id); return 'encerrada'; end if;
  update matches set minute = minute + 1 where id = m.id returning * into m;
  if m.minute = mins / 2 then
    perform lance_event(m.id, m.minute, 'intervalo', null, null, null, 'Fim do 1º tempo: ' || m.home_goals || ' x ' || m.away_goals || '. Conversa no vestiário…');
    update matches set live_state = jsonb_set(live_state, '{halftime}', jsonb_build_object('until', now() + interval '30 seconds', 'done', false)) where id = m.id;
    return 'intervalo';
  end if;
  t := coalesce(m.referee->>'temper', 'equilibrado');
  -- falta (o juiz rigoroso apita mais)
  if random() < (case t when 'rigoroso' then 0.09 when 'deixa_jogar' then 0.035 when 'confuso' then 0.075 else 0.06 end) then
    return match_foul(m.id);
  end if;
  if random() < 0.37 then
    if random() < m.home_strength / (m.home_strength + m.away_strength) then team := m.home_club_id; opp := m.away_club_id;
    else team := m.away_club_id; opp := m.home_club_id; end if;
    select starters, tactic->'roles'->'funcoes', tactic->'roles' into mine, funcs, roles from lineups where match_id = m.id and club_id = team;
    select starters, tactic->'roles'->'funcoes' into theirs, ofuncs from lineups where match_id = m.id and club_id = opp;
    select id into gk from players where id = any(theirs) and position = 'GOL' limit 1;
    def := pick_player_f(theirs, 'def', coalesce(ofuncs, '{}'));
    -- escanteio com o batedor
    if random() < 0.12 then
      taker := nullif(roles->>'escanteio', '')::uuid;
      if taker is null or not (taker = any(mine)) then taker := pick_player_f(mine, 'atk', coalesce(funcs, '{}')); end if;
      perform lance_event(m.id, m.minute, 'bola_parada', team, taker, null, 'Escanteio! ' || pname(taker) || ' vai cobrar.');
      update matches set live_state = jsonb_set(live_state, '{pending}', jsonb_build_object(
        'team', team, 'atk', taker, 'def', def, 'gk', gk, 'cat', 'passes', 'shooter', taker, 'kind', 'escanteio', 'stage', 'build',
        'sit', 'Escanteio a favor! Como você cobra?', 'opts', '["cruzamento","curto","lancamento","inversao"]'::jsonb)) where id = m.id;
      return lance_continue(m.id, p_live);
    end if;
    atk := pick_player_f(mine, 'atk', coalesce(funcs, '{}'));
    f := coalesce(funcs->>atk::text, 'livre');
    x := random();
    cat := case f when 'armador' then case when x < 0.6 then 'passes' when x < 0.8 then 'dribles' else 'finalizacao' end
                  when 'ponta' then case when x < 0.6 then 'dribles' when x < 0.8 then 'passes' else 'finalizacao' end
                  when 'finalizador' then case when x < 0.6 then 'finalizacao' when x < 0.8 then 'dribles' else 'passes' end
                  else case when x < 0.38 then 'finalizacao' when x < 0.7 then 'dribles' else 'passes' end end;
    update matches set live_state = jsonb_set(live_state, '{pending}', jsonb_build_object(
      'team', team, 'atk', atk, 'def', def, 'gk', gk, 'cat', cat, 'shooter', atk,
      'stage', case when cat = 'finalizacao' then 'def' else 'build' end)) where id = m.id;
    return lance_continue(m.id, p_live);
  end if;
  return 'livre';
end $$;

-- simulação completa: o intervalo é resolvido pela IA
create or replace function sim_match_full(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i int := 0; st text;
begin
  perform start_match(p_match);
  update match_decisions set expires_at = now() - interval '1 second' where match_id = p_match and resolved_at is null;
  perform expire_decision(p_match, false);
  loop
    st := match_step(p_match, false);
    i := i + 1;
    exit when st = 'encerrada' or i > 500;
  end loop;
  update match_decisions set resolved_at = now(), auto = true, outcome = coalesce(nullif(outcome, ''), 'falha')
   where match_id = p_match and resolved_at is null;
end $$;

-- ------------------------------------------------------------ FIM DE JOGO (+ finanças, relações, XP do treinador)
create or replace function club_round_finance(m matches, p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c clubs; inc bigint := 0; spon bigint := 0; pay bigint; s uuid := m.season_id;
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
  pay := club_payroll(c.id) / 10;
  insert into finance_ledger (club_id, season_id, amount, kind, description) values (c.id, s, -pay, 'salario', 'Folha da rodada');
  update clubs set budget = budget + inc + spon - pay where id = c.id;
end $$;

create or replace function finish_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; r record; res int; xp int; hname text; aname text; human_clubs uuid[]; left_n int; mvp uuid; hc uuid; cl uuid;
begin
  select * into m from matches where id = p_match for update;
  if m.status = 'encerrada' then return; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  update matches set status = 'encerrada', finished_at = now(), minute = mins,
         live_state = jsonb_set(coalesce(live_state, '{}'), '{pending}', 'null') where id = m.id;
  perform lance_event(m.id, mins, 'apito', null, null, null, 'Fim de jogo: ' || m.home_goals || ' x ' || m.away_goals);

  for r in select s.*, (s.club_id = m.home_club_id) home, p.position, p.user_id from match_player_stats s join players p on p.id = s.player_id where s.match_id = m.id loop
    res := case when r.home then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
    update match_player_stats set minutes = mins,
      rating = clampn(6.0 + r.goals * 1.1 + r.assists * 0.7 + r.key_passes * 0.25 + r.tackles * 0.35 + r.saves * 0.45 + r.shots * 0.05
                      + res * 0.4 - r.yellow * 0.3 - r.red * 1.5
                      - case when r.position = 'GOL' then 0.35 * (case when r.home then m.away_goals else m.home_goals end) else 0 end
                      + (select coalesce(sum(case when outcome = 'sucesso' then 0.2 * weight else -0.1 * weight end), 0) from match_decisions
                          where match_id = m.id and player_id = r.player_id and resolved_at is not null)
                      + (random() - 0.5) * 0.6, 3, 10)
     where match_id = m.id and player_id = r.player_id;
  end loop;
  update matches set mvp_player_id = (select player_id from match_player_stats where match_id = m.id order by rating desc, goals desc limit 1) where id = m.id
  returning mvp_player_id into mvp;

  if m.competition_id is not null then
    update competition_entries set played = played + 1,
      won = won + (m.home_goals > m.away_goals)::int, drawn = drawn + (m.home_goals = m.away_goals)::int, lost = lost + (m.home_goals < m.away_goals)::int,
      goals_for = goals_for + m.home_goals, goals_against = goals_against + m.away_goals,
      points = points + case when m.home_goals > m.away_goals then 3 when m.home_goals = m.away_goals then 1 else 0 end
     where competition_id = m.competition_id and club_id = m.home_club_id;
    update competition_entries set played = played + 1,
      won = won + (m.away_goals > m.home_goals)::int, drawn = drawn + (m.home_goals = m.away_goals)::int, lost = lost + (m.away_goals < m.home_goals)::int,
      goals_for = goals_for + m.away_goals, goals_against = goals_against + m.home_goals,
      points = points + case when m.away_goals > m.home_goals then 3 when m.home_goals = m.away_goals then 1 else 0 end
     where competition_id = m.competition_id and club_id = m.away_club_id;
  end if;

  -- cansaço e moral (vestiário melhor = vitória rende mais moral)
  update players set condition = greatest(20, condition - 12)
   where id in (select player_id from match_player_stats where match_id = m.id);
  update players set morale = least(100, greatest(0, morale + case
      when (club_id = m.home_club_id and m.home_goals > m.away_goals) or (club_id = m.away_club_id and m.away_goals > m.home_goals)
        then 4 + facility_level(club_id, 'vestiario')
      when m.home_goals = m.away_goals then 0 else -4 end))
   where club_id in (m.home_club_id, m.away_club_id);

  -- humanos que jogaram: XP, fama, relações
  for r in select s.*, p.user_id, (s.club_id = m.home_club_id) home from match_player_stats s join players p on p.id = s.player_id
            where s.match_id = m.id and p.user_id is not null loop
    res := case when r.home then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
    xp := greatest(15, 30 + case res when 1 then 20 when 0 then 8 else 0 end + r.goals * 20 + r.assists * 12 + r.tackles * 4 + r.saves * 5
                       + round((r.rating - 6) * 10)::int + case when r.player_id = mvp then 25 else 0 end);
    update match_player_stats set xp_gained = xp where match_id = m.id and player_id = r.player_id;
    perform grant_xp(r.player_id, xp, 'partida');
    update players set popularity = least(100, popularity + r.goals * 2 + case when res = 1 then 1 else 0 end),
                       prestige = least(100, prestige + case when r.rating >= 8 then 2 when r.rating >= 7 then 1 else 0 end)
     where id = r.player_id;
    if r.rating >= 8 then perform rel_add(r.player_id, 'tecnico', 2, 'Grande atuação'); perform rel_add(r.player_id, 'torcida', 3, 'Nota ' || r.rating);
    elsif r.rating <= 5 then perform rel_add(r.player_id, 'tecnico', -2, 'Atuação fraca'); perform rel_add(r.player_id, 'torcida', -2, 'Nota ' || r.rating); end if;
    if r.player_id = mvp then perform rel_add(r.player_id, 'diretoria', 2, 'Craque do jogo'); end if;
  end loop;

  -- treinadores humanos: XP e relação com a diretoria pelo resultado
  foreach cl in array array[m.home_club_id, m.away_club_id] loop
    hc := human_coach_of(cl);
    if hc is not null then
      res := case when cl = m.home_club_id then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
      perform grant_xp(hc, case res when 1 then 45 when 0 then 25 else 12 end, 'partida_treinador');
      perform rel_add(hc, 'diretoria', case res when 1 then 3 when 0 then 0 else -3 end, case res when 1 then 'Vitória' when 0 then 'Empate' else 'Derrota' end);
      perform rel_add(hc, 'torcida', case res when 1 then 2 when 0 then 0 else -2 end, case res when 1 then 'Vitória' when 0 then 'Empate' else 'Derrota' end);
      if rel_get(hc, 'diretoria') <= -60 then
        insert into locker_messages (club_id, kind, body) values (cl, 'diretoria', 'A diretoria está muito insatisfeita com o treinador. O cargo está em risco.');
      end if;
    end if;
  end loop;

  -- dinheiro: salário da rodada (1/10 do mensal) para os humanos dos dois times; caixa dos clubes dos amigos
  update players p set money = money + coalesce((select k.salary / 10 from contracts k where k.player_id = p.id and k.status = 'ativo' and k.club_id = p.club_id limit 1), 0)
   where p.club_id in (m.home_club_id, m.away_club_id) and p.user_id is not null;
  perform club_round_finance(m, m.home_club_id);
  perform club_round_finance(m, m.away_club_id);

  select array_agg(id) into human_clubs from clubs where id in (m.home_club_id, m.away_club_id) and kind = 'usuario';
  if human_clubs is not null then
    select short_name into hname from clubs where id = m.home_club_id;
    select short_name into aname from clubs where id = m.away_club_id;
    insert into news (world_id, club_id, kind, title, body)
    values (m.world_id, human_clubs[1], 'analise', hname || ' ' || m.home_goals || ' x ' || m.away_goals || ' ' || aname,
            coalesce('Destaque: ' || pname(mvp) || '. ', '')
            || coalesce((select string_agg(pname(player_id) || ' (' || minute || '''' || ')', ', ' order by minute) from match_events where match_id = m.id and kind = 'gol'), 'Sem gols.'));
    insert into locker_messages (club_id, kind, body)
    select c, 'partida', 'Fim de jogo: ' || hname || ' ' || m.home_goals || ' x ' || m.away_goals || ' ' || aname from unnest(human_clubs) c;
    perform channel_post('ge', mvp, 'partida', hname || ' ' || m.home_goals || ' x ' || m.away_goals || ' ' || aname ||
                         coalesce('. Craque do jogo: ' || pname(mvp) || '.', '.'));
  end if;

  select count(*) into left_n from matches where season_id = m.season_id and status <> 'encerrada';
  if left_n = 0 and m.season_id is not null then perform end_season(m.season_id); end if;
end $$;

-- ------------------------------------------------------------ RELÓGIO (devolve intervalo, juiz, torcida e peso da decisão)
create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb;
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
                            'expires_at', d.expires_at, 'category', d.outcome, 'nickname', p.nickname, 'user_id', p.user_id, 'weight', d.weight)
    into dec from match_decisions d join players p on p.id = d.player_id
   where d.match_id = m.id and d.resolved_at is null order by d.expires_at limit 1;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  ht := m.live_state->'halftime';
  if ht is not null then
    ht := ht || jsonb_build_object('home_coach', (select user_id from players where id = human_coach_of(m.home_club_id)),
                                   'away_coach', (select user_id from players where id = human_coach_of(m.away_club_id)));
  end if;
  return jsonb_build_object('status', m.status, 'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals,
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', ht,
                            'referee', m.referee, 'crowd', m.crowd,
                            'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)));
end $$;

-- ------------------------------------------------------------ FIM DE TEMPORADA (+ meta da diretoria)
create or replace function end_season(p_season uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  s seasons; w uuid; ns uuid; d record; comp competitions; champ uuid; up uuid[]; r record; victim clubs; nc uuid;
  ups int; downs int; pos int; hc uuid; met boolean;
begin
  select * into s from seasons where id = p_season for update;
  if s.status = 'encerrada' then return; end if;
  w := s.world_id;
  select (settings->>'promoted')::int, (settings->>'relegated')::int into ups, downs from worlds where id = w;
  ups := coalesce(ups, 3); downs := coalesce(downs, 3);
  create temp table _moves (club_id uuid, from_tier int, to_tier int) on commit drop;

  for d in select * from divisions where world_id = w order by tier loop
    select * into comp from competitions where season_id = s.id and kind = 'liga' and division_id = d.id;
    if comp.id is null then continue; end if;
    select array_agg(club_id order by points desc, goals_for - goals_against desc, goals_for desc) into up
      from competition_entries where competition_id = comp.id;
    champ := up[1];
    insert into trophies (world_id, season_id, competition_id, club_id, title) values (w, s.id, comp.id, champ, comp.name);
    insert into news (world_id, club_id, kind, title, body)
    select w, champ, 'premio', name || ' é campeão da ' || d.name || '!', 'Título da ' || comp.name || '.' from clubs where id = champ;
    perform log_history(champ, null, 'titulo', (select name from clubs where id = champ) || ' conquistou a ' || comp.name);
    -- meta da diretoria: cumpriu ou não
    for r in select c.id, c.name, c.season_goal from clubs c where c.id = any(up) and c.kind = 'usuario' and c.season_goal is not null loop
      pos := array_position(up, r.id);
      met := pos <= (r.season_goal->>'pos')::int;
      hc := human_coach_of(r.id);
      if hc is not null then
        perform rel_add(hc, 'diretoria', case when met then 25 else -25 end,
          case when met then 'Meta cumprida: ' else 'Meta não cumprida: ' end || (r.season_goal->>'label') || ' (terminou em ' || pos || 'º)');
      end if;
      perform rel_add(p.id, 'diretoria', case when met then 5 else -5 end, case when met then 'Meta da temporada cumprida' else 'Meta da temporada não cumprida' end)
         from players p where p.club_id = r.id and p.user_id is not null and p.career = 'jogador';
      insert into locker_messages (club_id, kind, body) values (r.id, 'diretoria',
        case when met then 'Meta cumprida! A diretoria pediu "' || (r.season_goal->>'label') || '" e o time terminou em ' || pos || 'º.'
             else 'Meta não cumprida. A diretoria pediu "' || (r.season_goal->>'label') || '" e o time terminou em ' || pos || 'º.' end);
    end loop;
    if d.tier > 1 then insert into _moves select x, d.tier, d.tier - 1 from unnest(up[1:ups]) x; end if;
    if d.tier < (select max(tier) from divisions where world_id = w) then
      insert into _moves select x, d.tier, d.tier + 1 from unnest(up[array_length(up, 1) - downs + 1:array_length(up, 1)]) x;
    end if;
    update competitions set status = 'encerrada' where id = comp.id;
  end loop;

  for r in select mv.club_id, dv.id div_id, dv.name dname, mv.from_tier, mv.to_tier from _moves mv join divisions dv on dv.world_id = w and dv.tier = mv.to_tier loop
    update clubs set division_id = r.div_id where id = r.club_id;
    insert into news (world_id, club_id, kind, title)
    select w, r.club_id, 'noticia', name || case when r.to_tier < r.from_tier then ' sobe para a ' else ' cai para a ' end || r.dname
      from clubs where id = r.club_id;
    perform log_history(r.club_id, null, case when r.to_tier < r.from_tier then 'acesso' else 'rebaixamento' end,
      (select name from clubs where id = r.club_id) || case when r.to_tier < r.from_tier then ' subiu para a ' else ' caiu para a ' end || r.dname);
  end loop;

  for r in select * from clubs where world_id = w and status = 'aguardando' loop
    select * into victim from clubs where division_id = r.division_id and kind = 'real' and status = 'ativo' order by reputation asc, random() limit 1;
    if victim.id is not null then
      update clubs set status = 'fora', division_id = null where id = victim.id;
      update clubs set status = 'ativo' where id = r.id;
    end if;
  end loop;

  update seasons set status = 'encerrada', ends_at = current_date where id = s.id;
  insert into seasons (world_id, number, year, status) values (w, s.number + 1, s.year + 1, 'pre') returning id into ns;
  update worlds set current_season_id = ns where id = w;
  for d in select * from divisions where world_id = w loop
    insert into competitions (world_id, season_id, kind, division_id, name) values (w, ns, 'liga', d.id, d.name || ' ' || (s.year + 1)) returning id into nc;
    insert into competition_entries (competition_id, club_id) select nc, id from clubs where division_id = d.id and status = 'ativo';
  end loop;
  perform set_season_goals(ns);
  update players set condition = 100, injured_until = null where world_id = w;
  insert into news (world_id, kind, title, body) values (w, 'noticia', 'Fim da temporada ' || s.year,
    'Campeões coroados, acessos e rebaixamentos definidos. A pré-temporada ' || (s.year + 1) || ' está aberta.');
  perform log_history(null, null, 'temporada_fim', 'Terminou a temporada ' || s.year);
end $$;

-- início da temporada: agora também define a meta de cada clube
create or replace function start_season() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  w worlds; s seasons; comp record; ids uuid[]; n int; rounds int; r int; i int; a uuid; b uuid; tmp uuid[];
  first_kick timestamptz; total int := 0; hrs int; kh int;
begin
  if not is_admin() then raise exception 'Só o administrador do mundo inicia a temporada'; end if;
  select * into w from worlds where id = current_world_id();
  select * into s from seasons where id = w.current_season_id for update;
  if s.status <> 'pre' then raise exception 'A temporada já começou'; end if;
  hrs := coalesce((w.settings->>'round_interval_hours')::int, 24);
  kh := coalesce((w.settings->>'kickoff_hour')::int, 21);
  -- 1ª rodada: hoje no horário (ou amanhã, se já passou)
  first_kick := (date_trunc('day', now() at time zone 'America/Sao_Paulo') + make_interval(hours => kh)) at time zone 'America/Sao_Paulo';
  if first_kick < now() + interval '10 minutes' then first_kick := first_kick + interval '1 day'; end if;

  for comp in select c.* from competitions c where c.season_id = s.id and c.kind = 'liga' loop
    select array_agg(e.club_id order by random()) into ids
      from competition_entries e join clubs cl on cl.id = e.club_id where e.competition_id = comp.id and cl.status = 'ativo';
    n := coalesce(array_length(ids, 1), 0);
    if n < 2 then continue; end if;
    if n % 2 = 1 then ids := ids || null::uuid; n := n + 1; end if;   -- folga
    rounds := n - 1;
    for r in 0 .. rounds - 1 loop
      for i in 0 .. n / 2 - 1 loop
        a := ids[1 + i]; b := ids[n - i];
        if a is not null and b is not null then
          if (r + i) % 2 = 1 then tmp := array[a]; a := b; b := tmp[1]; end if;
          insert into matches (world_id, season_id, competition_id, round, home_club_id, away_club_id, scheduled_at)
          values (w.id, s.id, comp.id, r + 1, a, b, first_kick + make_interval(hours => hrs * r));
          insert into matches (world_id, season_id, competition_id, round, home_club_id, away_club_id, scheduled_at)
          values (w.id, s.id, comp.id, r + 1 + rounds, b, a, first_kick + make_interval(hours => hrs * (r + rounds)));
          total := total + 2;
        end if;
      end loop;
      -- rotação do método do círculo (o 1º fica fixo)
      ids := array[ids[1]] || ids[n] || ids[2:n - 1];
    end loop;
    update competitions set status = 'andamento' where id = comp.id;
  end loop;
  update seasons set status = 'andamento', starts_at = (first_kick at time zone 'America/Sao_Paulo')::date where id = s.id;
  insert into news (world_id, kind, title, body)
  values (w.id, 'noticia', 'A bola vai rolar! Temporada ' || s.year || ' começa',
          'A tabela foi sorteada: ' || total || ' jogos em 4 séries. A 1ª rodada é ' ||
          to_char(first_kick at time zone 'America/Sao_Paulo', 'DD/MM "às" HH24"h"') || '.');
  perform log_history(null, null, 'temporada_inicio', 'Começou a temporada ' || s.year, jsonb_build_object('jogos', total));
  perform set_season_goals(s.id);   -- meta da diretoria para cada clube
  return jsonb_build_object('matches', total, 'first', first_kick);
end $$;

-- recuperação: ala médica e casa boa ajudam
create or replace function recover_condition() returns void language plpgsql security definer set search_path = public as $$
declare w worlds; hrs int;
begin
  select * into w from worlds where id = current_world_id() for update;
  hrs := floor(extract(epoch from now() - coalesce((w.settings->>'last_recover')::timestamptz, now() - interval '1 hour')) / 3600);
  if hrs < 1 then return; end if;
  update players p set condition = least(100, condition + least(hrs, 30) *
           (2 + facility_level(p.club_id, 'ala_medica') + case when p.user_id is not null and house_tier(p.id) >= 2 then 1 else 0 end))
   where world_id = w.id and condition < 100;
  update worlds set settings = settings || jsonb_build_object('last_recover', now()) where id = w.id;
end $$;

-- ------------------------------------------------------------ PERMISSÕES
do $$
declare f text;
begin
  foreach f in array array[
    'match_bonus(uuid,uuid)','eff_attr(uuid,uuid,text)','lineup_strength(uuid,uuid)','pick_player_f(uuid[],text,jsonb)',
    'decision_relations(uuid,jsonb,boolean,integer)','match_foul(uuid)','apply_halftime(uuid)','club_round_finance(matches,uuid)',
    'auto_lineup(uuid,uuid)','start_match(uuid)','lance_decide(uuid,jsonb,uuid,text,boolean)','lance_continue(uuid,boolean)',
    'match_step(uuid,boolean)','expire_decision(uuid,boolean)','sim_match_full(uuid)','finish_match(uuid)','end_season(uuid)',
    'recover_condition()','pick_lineup(uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['halftime_talk(uuid,text)','talk_pool()','match_tick(uuid)','answer_decision(uuid,text,numeric)',
    'set_club_lineup(text,uuid[],uuid[])'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
