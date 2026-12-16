-- ============================================================
-- THE CLUB — SUBSTITUIÇÕES + IDEIAS DE SIMULAÇÃO (14/12)
-- * Treinador faz até 5 substituições ao vivo (o técnico da IA troca os cansados no 2º tempo).
-- * Instrução do técnico por jogador (jogar simples / tocar pro time / arriscar / livre):
--   seguir dá confiança; desobedecer e errar tira; desobedecer e acertar vira fama de "rebelde".
-- * Entrosamento de dupla (passe entre humanos): aumenta a faixa verde nos passes entre os dois.
-- * Confiança do técnico e clima do elenco viram bônus/punição nos atributos em campo.
-- * Fora do lance: comemoração do gol, reclamar com o juiz, entrevista pós-jogo.
-- * Treinos: intensidade (leve/normal/pesado com risco de lesão), foco da semana do técnico,
--   treino em dupla com um amigo e prêmio de assiduidade.
-- * Mercado: escudo dos clubes nas listas.
-- ============================================================
begin;

alter table clubs add column if not exists training_focus text;

create table if not exists player_moments (
  match_id uuid not null references matches(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  kind text not null,                 -- comemoracao, juiz, entrevista
  ref bigint not null default 0,
  choice text,
  created_at timestamptz not null default now(),
  primary key (match_id, player_id, kind, ref)
);
alter table player_moments enable row level security;
drop policy if exists player_moments_read on player_moments;
create policy player_moments_read on player_moments for select to authenticated using (true);

-- ------------------------------------------------------------ ENTROSAMENTO DE DUPLA
create or replace function pair_chem(a uuid, b uuid) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select trust from relationships where player_a = least(a, b) and player_b = greatest(a, b)), 0)
$$;
create or replace function pair_add(a uuid, b uuid, d int) returns void language plpgsql security definer set search_path = public as $$
begin
  if a is null or b is null or a = b or d = 0 then return; end if;
  if (select count(*) from players where id in (a, b) and user_id is not null) < 2 then return; end if;   -- só entre humanos
  insert into relationships (player_a, player_b, trust, friendship) values (least(a, b), greatest(a, b), greatest(-100, least(100, d)), greatest(-100, least(100, d / 2)))
  on conflict (player_a, player_b) do update set trust = greatest(-100, least(100, relationships.trust + d)),
    friendship = greatest(-100, least(100, relationships.friendship + d / 2)), updated_at = now();
end $$;

-- ------------------------------------------------------------ CONFIANÇA DO TÉCNICO + CLIMA DO ELENCO NOS ATRIBUTOS
create or replace function eff_attr(p_match uuid, p_player uuid, p_attr text) returns int language sql stable as $$
  select coalesce((p.attrs->>p_attr)::int, 40) + match_bonus(p_match, p.id) + (p.morale - 60) / 10
         - case when p.condition < 40 then 3 else 0 end
         + (rel_get(p.id, 'tecnico') + rel_get(p.id, 'elenco')) / 50
    from players p where p.id = p_player
$$;

-- passes: cada opção mostra o entrosamento com o companheiro (faixa verde maior)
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
    out := out || jsonb_build_array(o || jsonb_build_object('to', q, 'to_name', pname(q), 'label', (o->>'label') || ' → ' || pname(q),
                                                            'chem', pair_chem(p_atk, q)));
  end loop;
  return out;
end $$;

-- instrução do técnico marcada em cada opção
create or replace function instr_opts(p_match uuid, p_player uuid, p_opts jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ins text;
begin
  select l.tactic->'instr'->>p_player::text into ins from lineups l where l.match_id = p_match and p_player = any(l.starters) limit 1;
  if ins is null or ins = 'livre' then return p_opts; end if;
  -- jogar simples = opções fáceis/seguras; tocar pro time = coletivas; arriscar = ousadas ou individuais
  return coalesce((select jsonb_agg(o || jsonb_build_object('instr', ins, 'ordered',
            case ins when 'segura' then (o->>'style') = 'segura' or ((o->>'diff')::int <= 2 and (o->>'style') not in ('ousada','fominha'))
                     when 'coletiva' then (o->>'style') = 'coletiva'
                     else (o->>'style') in ('ousada','fominha') end)) from jsonb_array_elements(p_opts) o), p_opts);
end $$;

create or replace function lance_decide(p_match uuid, p_pending jsonb, p_player uuid, p_cat text, p_live boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare pl players; roll jsonb; opt jsonb; acc numeric; ok boolean; did uuid; secs int; m matches; w int; a int; corner boolean; ins text;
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
  roll := jsonb_set(roll, '{options}', instr_opts(p_match, p_player, roll->'options'));
  w := lance_weight(m, p_pending->>'kind');
  if pl.user_id is not null and p_live then
    select coalesce((settings->>'decision_seconds')::int, 20) into secs from worlds where id = m.world_id;
    insert into match_decisions (match_id, player_id, minute, situation, options, expires_at, outcome, weight, kind)
    values (p_match, p_player, m.minute, roll->>'situation', roll->'options', now() + make_interval(secs => secs), p_cat, w,
            coalesce(p_pending->>'kind', case p_cat when 'finalizacao' then 'chute' when 'passes' then 'passe' when 'dribles' then 'drible' else p_cat end))
    returning id into did;
    return jsonb_build_object('wait', true, 'decision', did);
  end if;
  -- a IA obedece o técnico quando tem instrução
  ins := (roll->'options'->0->>'instr');
  if ins is not null then
    select o into opt from jsonb_array_elements(roll->'options') o where (o->>'ordered')::boolean order by random() limit 1;
  end if;
  if opt is null then opt := ai_pick(roll->'options', pl.personality); end if;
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

-- consequências da escolha: estilo + instrução do técnico + entrosamento da dupla
create or replace function decision_relations(p_player uuid, p_opt jsonb, p_ok boolean, p_w int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st text := coalesce(p_opt->>'style', 'normal'); out jsonb := '[]'; ins text := p_opt->>'instr'; q uuid := nullif(p_opt->>'to', '')::uuid;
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
  -- instrução do técnico
  if ins is not null and ins <> 'livre' then
    if coalesce((p_opt->>'ordered')::boolean, false) then
      perform rel_add(p_player, 'tecnico', 2 * p_w, 'Seguiu a instrução do técnico'); out := out || jsonb_build_object('who', 'Técnico (instrução)', 'd', 2 * p_w);
    elsif not p_ok then
      perform rel_add(p_player, 'tecnico', -3 * p_w, 'Desobedeceu o técnico e errou'); out := out || jsonb_build_object('who', 'Técnico (desobedeceu)', 'd', -3 * p_w);
    else
      perform rel_add(p_player, 'tecnico', -1, 'Desobedeceu, mas acertou');
      perform rel_add(p_player, 'torcida', p_w, 'Rebelde que resolve');
      perform rel_add(p_player, 'imprensa', 2, 'Fama de rebelde');
      out := out || jsonb_build_object('who', 'Fama de rebelde', 'd', p_w);
    end if;
  end if;
  -- entrosamento com o companheiro do passe
  if q is not null and exists (select 1 from players where id = q and user_id is not null) and exists (select 1 from players where id = p_player and user_id is not null) then
    if p_ok then perform pair_add(p_player, q, 2 * p_w); out := out || jsonb_build_object('who', 'Entrosamento c/ ' || pname(q), 'd', 2 * p_w);
    else perform pair_add(p_player, q, -p_w); out := out || jsonb_build_object('who', pname(q) || ' não gostou', 'd', -p_w); end if;
  end if;
  return out;
end $$;

-- ------------------------------------------------------------ SUBSTITUIÇÕES
create or replace function do_sub(p_match uuid, p_club uuid, p_out uuid, p_in uuid, p_by uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; l lineups; olds numeric; news numeric; ns uuid[]; subs jsonb;
begin
  select * into m from matches where id = p_match for update;
  select * into l from lineups where match_id = p_match and club_id = p_club for update;
  subs := coalesce(l.tactic->'subs', '[]');
  if jsonb_array_length(subs) >= 5 then raise exception 'Já foram as 5 substituições'; end if;
  if not (p_out = any(l.starters)) then raise exception 'Esse jogador não está em campo'; end if;
  if not (p_in = any(l.bench)) then raise exception 'Esse jogador não está no banco'; end if;
  if exists (select 1 from players where id = p_in and injured_until is not null and injured_until > current_date) then raise exception 'Ele está lesionado'; end if;
  olds := team_strength(l.starters);
  ns := array_replace(l.starters, p_out, p_in);
  news := team_strength(ns);
  update lineups set starters = ns, bench = array_remove(bench, p_in),
         tactic = tactic || jsonb_build_object('subs', subs || jsonb_build_array(jsonb_build_object('out', p_out, 'in', p_in, 'minute', m.minute)),
                                               'out', coalesce(tactic->'out', '[]') || to_jsonb(p_out::text))
   where match_id = p_match and club_id = p_club;
  if p_club = m.home_club_id then update matches set home_strength = home_strength * news / greatest(olds, 1) where id = m.id;
  else update matches set away_strength = away_strength * news / greatest(olds, 1) where id = m.id; end if;
  insert into match_player_stats (match_id, player_id, club_id) values (p_match, p_in, p_club) on conflict do nothing;
  perform lance_event(m.id, m.minute, 'substituicao', p_club, p_in, p_out,
    'Substituição no ' || (select short_name from clubs where id = p_club) || ': sai ' || pname(p_out) || ', entra ' || pname(p_in) || '.',
    jsonb_build_object('out', p_out, 'in', p_in, 'by', p_by));
  if (select user_id from players where id = p_out) is not null then perform rel_add(p_out, 'tecnico', -1, 'Foi substituído'); end if;
  if (select user_id from players where id = p_in) is not null then perform rel_add(p_in, 'tecnico', 2, 'Entrou no jogo'); end if;
end $$;

create or replace function match_sub(p_match uuid, p_out uuid, p_in uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; me players; club uuid;
begin
  select * into m from matches where id = p_match;
  if m.status <> 'ao_vivo' then raise exception 'Só dá pra substituir com o jogo rolando'; end if;
  select * into me from players where id = my_player_id();
  club := case when me.club_id in (m.home_club_id, m.away_club_id) then me.club_id end;
  if club is null then raise exception 'Seu clube não está nesse jogo'; end if;
  if not (human_coach_of(club) = me.id or has_club_role(club, array['treinador'])) then raise exception 'Só o treinador faz substituições'; end if;
  perform do_sub(p_match, club, p_out, p_in, me.id);
  return jsonb_build_object('ok', true, 'left', 5 - jsonb_array_length((select tactic->'subs' from lineups where match_id = p_match and club_id = club)));
end $$;

-- técnico da IA: no 2º tempo troca até 2 cansados (ou o de pior nota) por alguém do banco
create or replace function ai_subs(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; cid uuid; l lineups; r record; inn uuid; n int;
begin
  select * into m from matches where id = p_match;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  if m.minute < round(mins * 0.6) then return; end if;
  foreach cid in array array[m.home_club_id, m.away_club_id] loop
    if human_coach_of(cid) is not null then continue; end if;
    select * into l from lineups where match_id = p_match and club_id = cid;
    if l.match_id is null or coalesce((l.tactic->>'ai_subbed')::boolean, false) then continue; end if;
    n := 0;
    for r in select p.id, p.position from players p where p.id = any(l.starters) and p.position <> 'GOL'
              order by p.condition + coalesce((select (s.goals * 15 + s.tackles * 5 + s.key_passes * 5) from match_player_stats s where s.match_id = p_match and s.player_id = p.id), 0) limit 2 loop
      select b.id into inn from players b where b.id = any(l.bench) and b.position <> 'GOL' and (b.injured_until is null or b.injured_until <= current_date)
       order by (b.position = r.position) desc, b.overall desc limit 1;
      if inn is null then exit; end if;
      perform do_sub(p_match, cid, r.id, inn, null);
      select * into l from lineups where match_id = p_match and club_id = cid;
      n := n + 1;
    end loop;
    update lineups set tactic = tactic || '{"ai_subbed":true}' where match_id = p_match and club_id = cid;
  end loop;
end $$;

-- instrução do técnico para um jogador (vale na partida ao vivo ou na próxima escalação)
create or replace function set_instruction(p_match uuid, p_player uuid, p_instr text) returns void
language plpgsql security definer set search_path = public as $$
declare me players; m matches; club uuid;
begin
  if p_instr not in ('livre','segura','coletiva','ousada') then raise exception 'Instrução inválida'; end if;
  select * into me from players where id = my_player_id();
  select * into m from matches where id = p_match;
  club := case when me.club_id in (m.home_club_id, m.away_club_id) then me.club_id end;
  if club is null or not (human_coach_of(club) = me.id or has_club_role(club, array['treinador'])) then raise exception 'Só o treinador dá instruções'; end if;
  update lineups set tactic = jsonb_set(tactic, '{instr}', coalesce(tactic->'instr', '{}') || jsonb_build_object(p_player::text, p_instr))
   where match_id = p_match and club_id = club;
  if (select user_id from players where id = p_player) is not null and p_instr <> 'livre' then
    insert into day_news (player_id, day, kind, title, body)
    values (p_player, (select game_date from worlds where id = m.world_id), 'elenco', 'Instrução do técnico',
            case p_instr when 'segura' then 'Jogue simples, sem inventar.' when 'coletiva' then 'Toque a bola, jogue pro time.' else 'Arrisque! Quero jogada individual.' end);
  end if;
end $$;

-- tick: técnico da IA faz as trocas (o resto igual à v3)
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
      perform ai_subs(m.id);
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

-- ------------------------------------------------------------ FORA DO LANCE
create or replace function goal_celebration(p_event bigint, p_kind text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e match_events; me players; txt text; out jsonb := '[]'; m matches;
begin
  select * into e from match_events where id = p_event;
  select * into me from players where id = my_player_id();
  if e.id is null or e.kind <> 'gol' or e.player_id <> me.id then raise exception 'Esse gol não é seu'; end if;
  if p_kind not in ('torcida','banco','provocar','danca') then raise exception 'Comemoração inválida'; end if;
  insert into player_moments (match_id, player_id, kind, ref, choice) values (e.match_id, me.id, 'comemoracao', e.id, p_kind);
  select * into m from matches where id = e.match_id;
  case p_kind
    when 'torcida' then perform rel_add(me.id, 'torcida', 4, 'Comemorou com a torcida'); out := jsonb_build_array(jsonb_build_object('who', 'Torcida', 'd', 4));
      txt := me.nickname || ' correu para a torcida! A arquibancada foi abaixo.';
    when 'banco' then perform rel_add(me.id, 'tecnico', 3, 'Comemorou com o banco'); perform rel_add(me.id, 'elenco', 2, 'Comemorou com o banco');
      out := jsonb_build_array(jsonb_build_object('who', 'Técnico', 'd', 3), jsonb_build_object('who', 'Elenco', 'd', 2));
      txt := me.nickname || ' foi abraçar o técnico e o banco!';
    when 'provocar' then perform rel_add(me.id, 'torcida', 3, 'Provocou o rival'); perform rel_add(me.id, 'imprensa', -3, 'Provocação');
      out := jsonb_build_array(jsonb_build_object('who', 'Torcida', 'd', 3), jsonb_build_object('who', 'Imprensa', 'd', -3));
      txt := me.nickname || ' provocou a torcida rival! Clima esquentou.';
      if random() < 0.25 and m.status = 'ao_vivo' then
        perform add_stat(m.id, me.id, 'yellow');
        perform lance_event(m.id, m.minute, 'cartao_amarelo', e.club_id, me.id, null, 'Amarelo para ' || me.nickname || ' pela provocação!');
        out := out || jsonb_build_object('who', 'Cartão amarelo', 'd', -1);
      end if;
    else perform rel_add(me.id, 'imprensa', 4, 'Dancinha viralizou'); perform rel_add(me.id, 'torcida', 1, 'Dancinha');
      out := jsonb_build_array(jsonb_build_object('who', 'Imprensa', 'd', 4), jsonb_build_object('who', 'Torcida', 'd', 1));
      txt := me.nickname || ' mandou a dancinha! Já está nas redes.';
  end case;
  if m.status = 'ao_vivo' then perform lance_event(m.id, m.minute, 'jogada', e.club_id, me.id, null, txt, jsonb_build_object('celebration', p_kind)); end if;
  return jsonb_build_object('text', txt, 'relations', out);
end $$;

create or replace function complain_referee(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; me players; club uuid; n int; t text; card boolean; txt text; out jsonb;
begin
  select * into m from matches where id = p_match;
  select * into me from players where id = my_player_id();
  if m.status <> 'ao_vivo' then raise exception 'O jogo não está rolando'; end if;
  select club_id into club from lineups where match_id = p_match and me.id = any(starters);
  if club is null then raise exception 'Só quem está em campo reclama com o juiz'; end if;
  select count(*) into n from player_moments where match_id = p_match and player_id = me.id and kind = 'juiz';
  if n >= 2 then raise exception 'O juiz já avisou: mais uma e é cartão'; end if;
  insert into player_moments (match_id, player_id, kind, ref) values (p_match, me.id, 'juiz', n + 1);
  t := coalesce(m.referee->>'temper', 'normal');
  card := random() < case t when 'rigoroso' then 0.5 when 'deixa_jogar' then 0.12 else 0.28 end + n * 0.2;
  if card then
    perform add_stat(m.id, me.id, 'yellow');
    perform lance_event(m.id, m.minute, 'cartao_amarelo', club, me.id, null, 'Amarelo para ' || me.nickname || ' por reclamação!');
    perform rel_add(me.id, 'tecnico', -2, 'Cartão por reclamação');
    txt := 'Cartão amarelo por reclamação!'; out := jsonb_build_array(jsonb_build_object('who', 'Técnico', 'd', -2));
  else
    perform rel_add(me.id, 'torcida', 1, 'Brigou com o juiz');
    perform lance_event(m.id, m.minute, 'jogada', club, me.id, null, me.nickname || ' foi pra cima do juiz reclamar! A torcida apoiou.');
    -- juiz confuso ou caseiro pode "compensar" o time que reclamou
    if t in ('confuso','caseiro') and random() < 0.3 then
      if club = m.home_club_id then update matches set home_strength = home_strength * 1.02 where id = m.id; else update matches set away_strength = away_strength * 1.02 where id = m.id; end if;
      txt := 'O juiz ficou pressionado e começou a apitar a seu favor.';
    else txt := 'O juiz ouviu e mandou seguir.'; end if;
    out := jsonb_build_array(jsonb_build_object('who', 'Torcida', 'd', 1));
  end if;
  return jsonb_build_object('card', card, 'text', txt, 'relations', out);
end $$;

create or replace function post_match_interview(p_match uuid, p_answer text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; me players; club uuid; res int; quote text; out jsonb; c clubs;
begin
  select * into m from matches where id = p_match;
  select * into me from players where id = my_player_id();
  if m.status <> 'encerrada' then raise exception 'A entrevista é depois do apito final'; end if;
  select club_id into club from lineups where match_id = p_match and (me.id = any(starters) or me.id = any(bench) or tactic->'out' ? me.id::text);
  if club is null then raise exception 'Você não jogou essa partida'; end if;
  if p_answer not in ('humilde','polemico','tecnico','cobrar') then raise exception 'Resposta inválida'; end if;
  insert into player_moments (match_id, player_id, kind, choice) values (p_match, me.id, 'entrevista', p_answer);
  select * into c from clubs where id = club;
  res := case when club = m.home_club_id then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
  case p_answer
    when 'humilde' then perform rel_add(me.id, 'elenco', 3, 'Entrevista humilde'); perform rel_add(me.id, 'imprensa', 1, 'Entrevista humilde');
      quote := case when res > 0 then 'Vitória do grupo. Ninguém ganha sozinho.' when res < 0 then 'A gente erra junto e acerta junto. Bola pra frente.' else 'Ponto importante, o grupo está fechado.' end;
      out := jsonb_build_array(jsonb_build_object('who', 'Elenco', 'd', 3), jsonb_build_object('who', 'Imprensa', 'd', 1));
    when 'polemico' then perform rel_add(me.id, 'imprensa', 5, 'Entrevista polêmica'); perform rel_add(me.id, 'tecnico', -2, 'Entrevista polêmica'); perform rel_add(me.id, 'torcida', 1, 'Entrevista polêmica');
      quote := case when res > 0 then 'Eu falei que ia resolver. Quem duvidou pode pedir desculpa.' when res < 0 then 'Teve juiz demais hoje. Não vou falar mais nada.' else 'Se me derem a bola mais vezes, eu ganho esse jogo.' end;
      out := jsonb_build_array(jsonb_build_object('who', 'Imprensa', 'd', 5), jsonb_build_object('who', 'Técnico', 'd', -2), jsonb_build_object('who', 'Torcida', 'd', 1));
    when 'tecnico' then perform rel_add(me.id, 'tecnico', 4, 'Elogiou o técnico');
      quote := 'O professor armou muito bem o time. Mérito dele.';
      out := jsonb_build_array(jsonb_build_object('who', 'Técnico', 'd', 4));
    else perform rel_add(me.id, 'torcida', 2, 'Cobrou o time'); perform rel_add(me.id, 'elenco', -3, 'Cobrou o time em público');
      quote := 'Tem gente que precisa correr mais. Essa camisa pesa.';
      out := jsonb_build_array(jsonb_build_object('who', 'Torcida', 'd', 2), jsonb_build_object('who', 'Elenco', 'd', -3));
  end case;
  insert into news (world_id, club_id, player_id, kind, title, body)
  values (m.world_id, club, me.id, 'entrevista', me.nickname || ': "' || quote || '"', 'Entrevista depois do jogo, pelo ' || c.short_name || '.');
  return jsonb_build_object('quote', quote, 'relations', out);
end $$;

-- o que mudou nas relações nessa partida (quadro do resumo)
create or replace function my_match_relations(p_match uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'log', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'delta', delta, 'reason', reason) order by l.created_at)
                       from relation_log l, matches m
                      where m.id = p_match and l.player_id = my_player_id()
                        and l.created_at between coalesce(m.started_at, m.scheduled_at) - interval '1 minute' and coalesce(m.finished_at, now()) + interval '30 minutes'), '[]'),
    'moments', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'ref', ref, 'choice', choice)) from player_moments where match_id = p_match and player_id = my_player_id()), '[]'))
$$;

-- ------------------------------------------------------------ TREINOS
create or replace function set_training_focus(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare me players;
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not (human_coach_of(me.club_id) = me.id or has_club_role(me.club_id, array['treinador','presidente'])) then raise exception 'Só o treinador escolhe o foco da semana'; end if;
  if p_kind is not null and p_kind not in ('finalizacao','dribles','passes','penaltis','defesa','goleiro') then raise exception 'Foco inválido'; end if;
  update clubs set training_focus = p_kind where id = me.club_id;
  if p_kind is not null then
    insert into locker_messages (club_id, kind, body) values (me.club_id, 'treinador', 'Foco da semana no treino: ' ||
      case p_kind when 'finalizacao' then 'finalização' when 'dribles' then 'dribles' when 'passes' then 'passes' when 'penaltis' then 'pênaltis' when 'defesa' then 'defesa' else 'goleiros' end || '. Quem treinar isso ganha mais.');
  end if;
end $$;

drop function if exists submit_training(text, int, int, int);
create or replace function submit_training(p_kind text, p_attempts int, p_successes int, p_score int, p_intensity text default 'normal', p_partner uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me players; today int; lim int; xp int; res jsonb; lvl int; mult numeric := 1; cost int := 4; hurt boolean := false; days int; focus text; partner players; extra jsonb := '[]';
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  if me.career = 'treinador' then raise exception 'Treinador não treina na academia: ele comanda o treino'; end if;
  if p_attempts <> 5 or p_successes not between 0 and 5 or p_score not between 0 and 500 then raise exception 'Treino inválido'; end if;
  if p_intensity not in ('leve','normal','pesado') then raise exception 'Intensidade inválida'; end if;
  if me.injured_until is not null and me.injured_until > current_date then raise exception 'Você está lesionado. Recupere na ala médica antes de treinar.'; end if;
  lim := trainings_limit(me.club_id);
  lvl := facility_level(me.club_id, 'academia');
  select count(*) into today from training_sessions where player_id = me.id and day = sp_today();
  if today >= lim then raise exception 'Você já treinou % vezes hoje. Passe o dia para treinar de novo.', lim; end if;
  if p_intensity = 'leve' then mult := 0.7; cost := 2;
  elsif p_intensity = 'pesado' then mult := 1.4; cost := 9; end if;
  if p_intensity = 'pesado' and me.condition - cost < 30 then raise exception 'Fôlego baixo demais para treino pesado (risco alto de lesão). Faça um leve.'; end if;
  -- foco da semana do técnico
  select training_focus into focus from clubs where id = me.club_id;
  if focus = p_kind then mult := mult * 1.25; perform rel_add(me.id, 'tecnico', 1, 'Treinou o foco da semana'); extra := extra || jsonb_build_object('who', 'Técnico (foco)', 'd', 1); end if;
  -- treino em dupla
  if p_partner is not null then
    select * into partner from players where id = p_partner and club_id = me.club_id and user_id is not null and id <> me.id;
    if partner.id is null then raise exception 'Escolha um amigo do seu clube para treinar junto'; end if;
    mult := mult * 1.1;
    perform pair_add(me.id, partner.id, 3);
    extra := extra || jsonb_build_object('who', 'Entrosamento c/ ' || partner.nickname, 'd', 3);
  end if;
  xp := round((10 + p_successes * 6 + p_score / 50) * (1 + (lvl - 1) * 0.1) * mult);
  insert into training_sessions (player_id, kind, attempts, successes, score, xp) values (me.id, p_kind, p_attempts, p_successes, p_score, xp);
  update players set condition = greatest(0, condition - cost) where id = me.id;
  if p_successes >= 4 then perform rel_add(me.id, 'tecnico', 1, 'Treino caprichado'); end if;
  -- risco de lesão no treino pesado (maior com pouco fôlego; ala médica ajuda)
  if p_intensity = 'pesado' and random() < (case when me.condition < 55 then 0.12 else 0.05 end) / (1 + (facility_level(me.club_id, 'ala_medica') - 1) * 0.2) then
    hurt := true;
    update players set injured_until = current_date + (1 + floor(random() * 3))::int where id = me.id;
    insert into day_news (player_id, day, kind, title, body)
    values (me.id, (select game_date from worlds where id = me.world_id), 'lesao', 'Lesão no treino', 'Forçou demais no treino pesado e sentiu a coxa. Alguns dias de molho.');
  end if;
  -- assiduidade: treinou em 3 dias diferentes nos últimos 4
  select count(distinct day) into days from training_sessions where player_id = me.id and day > sp_today() - 4;
  if days >= 3 and today = 0 then perform rel_add(me.id, 'tecnico', 1, 'Assíduo nos treinos'); extra := extra || jsonb_build_object('who', 'Técnico (assiduidade)', 'd', 1); end if;
  res := grant_xp(me.id, xp, 'treino_' || p_kind);
  return res || jsonb_build_object('xp_gained', xp, 'left_today', lim - today - 1, 'hurt', hurt, 'relations', extra, 'focus', focus = p_kind);
end $$;

-- ------------------------------------------------------------ MERCADO COM ESCUDOS
create or replace function crest_json(p_club uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', id, 'name', short_name, 'short_name', short_name, 'tag', tag, 'colors', colors, 'crest_path', crest_path,
                            'crest_url', crest_url, 'crest_version', crest_version, 'crest_design', crest_design) from clubs where id = p_club
$$;

create or replace function market_search(p_pos text default null, p_scope text default 'todos', p_max_value bigint default null,
                                         p_min_ovr int default 0, p_q text default null, p_limit int default 60)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'overall')::int desc), '[]') from (
    select jsonb_build_object('id', p.id, 'nickname', p.nickname, 'age', p.age, 'position', p.position, 'overall', p.overall,
             'market_value', p.market_value, 'appearance', p.appearance, 'photo_url', p.photo_url, 'human', p.user_id is not null,
             'listed', p.transfer_listed, 'club_id', p.club_id, 'club', c.short_name, 'club_tag', c.tag, 'division', d.code,
             'crest', case when c.id is null then null else crest_json(c.id) end,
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
    'buyer', crest_json(o.buyer_club_id),
    'seller', crest_json(o.seller_club_id))
$$;

revoke execute on function pair_add(uuid, uuid, int) from public, anon, authenticated;
revoke execute on function do_sub(uuid, uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke execute on function ai_subs(uuid) from public, anon, authenticated;
revoke execute on function instr_opts(uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function pass_targets(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
revoke execute on function lance_decide(uuid, jsonb, uuid, text, boolean) from public, anon, authenticated;
revoke execute on function decision_relations(uuid, jsonb, boolean, int) from public, anon, authenticated;
grant execute on function match_sub(uuid, uuid, uuid) to authenticated;
grant execute on function set_instruction(uuid, uuid, text) to authenticated;
grant execute on function match_tick(uuid) to authenticated;
grant execute on function goal_celebration(bigint, text) to authenticated;
grant execute on function complain_referee(uuid) to authenticated;
grant execute on function post_match_interview(uuid, text) to authenticated;
grant execute on function my_match_relations(uuid) to authenticated;
grant execute on function set_training_focus(text) to authenticated;
grant execute on function submit_training(text, int, int, int, text, uuid) to authenticated;
grant execute on function pair_chem(uuid, uuid) to authenticated;
grant execute on function market_search(text, text, bigint, int, text, int) to authenticated;

commit;
