-- ============================================================
-- THE CLUB — FUT7 INTEGRADO À CARREIRA (15/12)
-- A partida jogada passa a usar o The Club de verdade:
--  • horário do jogo (dia/tarde/noite), peso do jogo (amistoso/campeonato/decisão/final) e a emissora
--    (Cazé TV, ge, ESPN) saem do calendário e da competição; o post do fim de jogo sai na mesma emissora;
--  • estilo do time vem das instruções do técnico (Arrisque → ofensivo, Jogue simples → defensivo);
--  • o vestiário do intervalo do The Club vale dentro do FUT7; trocas do jogo e do painel do técnico são as mesmas;
--  • no fim: nota do FUT7, passes certos, mapa de calor e o fôlego gasto (vira o cansaço do jogador);
--  • racha: jogar o FUT7 com o seu time contra outro do mundo vale um pouco de XP e entrosamento (2 por dia).
-- ============================================================
begin;

alter table match_player_stats add column if not exists fut_rating numeric(3,1);
alter table match_player_stats add column if not exists passes int;
alter table match_player_stats add column if not exists passes_ok int;
alter table match_player_stats add column if not exists heat text;
alter table match_player_stats add column if not exists fatigue int;

-- estilo do time: instruções dos titulares (ou a personalidade do técnico da IA)
create or replace function side_style(p_match uuid, p_club uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case when x.o - x.s >= 2 then 'of' when x.s - x.o >= 2 then 'def' end
       from (select count(*) filter (where e.value = 'ousada') o, count(*) filter (where e.value = 'segura') s
               from lineups l, jsonb_each_text(coalesce(l.tactic->'instr', '{}'::jsonb)) e
              where l.match_id = p_match and l.club_id = p_club and e.key in (select unnest(l.starters)::text)) x),
    (select case personality when 'ofensivo' then 'of' when 'defensivo' then 'def' end
       from coaches where club_id = p_club and status = 'ativo' and is_ai limit 1),
    'eq')
$$;

-- o que o FUT7 precisa saber do jogo: horário, peso, emissora, estilo e quem tem técnico de verdade
create or replace function match_fut(m matches) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare ck text; cn text; maxr int; imp text := 'liga'; atmo text := 'liga'; trophy boolean := false; tv text;
        hr int; dow int; tod text; serie text; derby boolean;
begin
  select kind, name into ck, cn from competitions where id = m.competition_id;
  serie := upper(substring(coalesce(cn, '') from '(?i)s[ée]rie\s+([a-d])'));
  select count(*) = 2 into derby from clubs where id in (m.home_club_id, m.away_club_id) and kind = 'usuario';
  if ck is null or ck = 'amistoso' then imp := 'amistoso'; atmo := 'amistoso';
  else
    select max(round) into maxr from matches where competition_id = m.competition_id;
    if ck = 'supercopa' or (ck <> 'liga' and m.round = maxr) then imp := 'final'; atmo := 'final'; trophy := true;
    elsif m.round = maxr then atmo := 'final';           -- última rodada da liga: clima de decisão
    end if;
  end if;
  if derby and atmo = 'liga' then atmo := 'final'; end if;  -- clássico dos amigos: estádio de decisão
  -- horário: jogo de quarta é à noite, de domingo à tarde (ou a hora marcada, se fugir disso)
  hr := extract(hour from coalesce(m.scheduled_at, now()) at time zone 'America/Sao_Paulo');
  dow := extract(dow from coalesce(m.scheduled_at, now()) at time zone 'America/Sao_Paulo');
  tod := case when hr >= 18 then 'noite' when hr < 13 then 'dia' when dow = 3 then 'noite' else 'tarde' end;
  -- emissora: jogo grande na Cazé TV, Série A/B no ge, o resto na ESPN
  tv := case when imp <> 'liga' or atmo = 'final' then 'cazetv' when serie in ('A', 'B') then 'ge' else 'espn' end;
  return jsonb_build_object('tod', tod, 'imp', imp, 'atmo', atmo, 'trophy', trophy, 'tv', tv, 'serie', coalesce(serie, 'A'),
    'style', jsonb_build_object('home', side_style(m.id, m.home_club_id), 'away', side_style(m.id, m.away_club_id)),
    'coach', jsonb_build_object('home', human_coach_of(m.home_club_id) is not null, 'away', human_coach_of(m.away_club_id) is not null));
end $$;

create or replace function finish_match(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; r record; res int; base numeric; xp int; hname text; aname text; human_clubs uuid[]; left_n int; mvp uuid; hc uuid; cl uuid;
begin
  select * into m from matches where id = p_match for update;
  if m.status = 'encerrada' then return; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  update matches set status = 'encerrada', finished_at = now(), minute = mins,
         live_state = jsonb_set(coalesce(live_state, '{}'), '{pending}', 'null') where id = m.id;
  perform lance_event(m.id, mins, 'apito', null, null, null, 'Fim de jogo: ' || m.home_goals || ' x ' || m.away_goals);

  for r in select s.*, (s.club_id = m.home_club_id) home, p.position, p.user_id from match_player_stats s join players p on p.id = s.player_id where s.match_id = m.id loop
    res := case when r.home then sign(m.home_goals - m.away_goals) else sign(m.away_goals - m.home_goals) end;
    base := clampn(6.0 + r.goals * 1.1 + r.assists * 0.7 + r.key_passes * 0.25 + r.tackles * 0.35 + r.saves * 0.45 + r.shots * 0.05
                      + res * 0.4 - r.yellow * 0.3 - r.red * 1.5
                      - case when r.position = 'GOL' then 0.35 * (case when r.home then m.away_goals else m.home_goals end) else 0 end
                      + (select coalesce(sum(case when outcome = 'sucesso' then 0.2 * weight else -0.1 * weight end), 0) from match_decisions
                          where match_id = m.id and player_id = r.player_id and resolved_at is not null)
                      + (random() - 0.5) * 0.6, 3, 10);
    -- partida jogada no FUT7: vale a nota do jogo (com um pouco das decisões e do resultado)
    update match_player_stats set minutes = mins,
      rating = case when r.fut_rating is not null then clampn(round(r.fut_rating * 0.75 + base * 0.25, 1), 3, 10) else base end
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
  -- (na partida jogada, o cansaço é o fôlego que cada um gastou no FUT7)
  update players p set condition = greatest(20, p.condition - coalesce(s.fatigue, 12))
    from match_player_stats s where s.match_id = m.id and s.player_id = p.id;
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
    perform channel_post(coalesce(match_fut(m)->>'tv', 'ge'), mvp, 'partida', hname || ' ' || m.home_goals || ' x ' || m.away_goals || ' ' || aname ||
                         coalesce('. Craque do jogo: ' || pname(mvp) || '.', '.'));
  end if;

  select count(*) into left_n from matches where season_id = m.season_id and status <> 'encerrada';
  if left_n = 0 and m.season_id is not null then perform end_season(m.season_id); end if;
end $$;

create or replace function match_tick(p_match uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ms int; dec jsonb; mins int; locked boolean := true; ht jsonb; ck text; cn text;
begin
  select * into m from matches where id = p_match for update skip locked;
  if m.id is null then select * into m from matches where id = p_match; locked := false; end if;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if not locked then null;
  elsif m.status = 'agendada' and m.scheduled_at <= now() then perform start_match(m.id); select * into m from matches where id = p_match; end if;
  -- modo jogado: o servidor só confere se o anfitrião está vivo
  if locked and m.status = 'ao_vivo' and m.mode = 'acao' then
    if (m.host_seen is null and now() - m.started_at > interval '40 seconds') or m.host_seen < now() - interval '25 seconds' then
      perform acao_to_sim(m.id);
      select * into m from matches where id = p_match;
    end if;
  end if;
  if locked and m.status = 'ao_vivo' and m.mode = 'sim' then
    select coalesce((settings->>'tick_ms')::int, 1800) into ms from worlds where id = m.world_id;
    if exists (select 1 from match_decisions where match_id = m.id and resolved_at is null) then
      perform expire_decision(m.id);
    elsif m.last_tick is null or now() - m.last_tick >= make_interval(secs => ms / 1000.0 / greatest(coalesce(m.speed, 1), 1)) then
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
   where d.match_id = m.id and d.resolved_at is null and m.mode = 'sim' order by d.expires_at limit 1;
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
                            'speed', coalesce(m.speed, 1), 'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)),
                            'mode', m.mode, 'host_sid', m.host_sid, 'fut', case when m.mode = 'acao' then match_fut(m) end,
                            'host_alive', m.host_seen is not null and m.host_seen > now() - interval '15 seconds');
end $$;
-- intervalo da partida jogada: o anfitrião abre o vestiário e pergunta até a conversa sair
-- (o treinador humano fala pela tela de sempre; quem não falar em 25 s, a IA fala por ele)
create or replace function acao_intervalo(p_match uuid, p_sid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; ht jsonb;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'ao_vivo' or m.mode <> 'acao' or m.host_sid is distinct from p_sid or m.host_user is distinct from auth.uid() then return null; end if;
  ht := m.live_state->'halftime';
  if ht is null then
    perform lance_event(m.id, m.minute, 'intervalo', null, null, null, 'Fim do 1º tempo: ' || m.home_goals || ' x ' || m.away_goals || '. Conversa no vestiário…');
    update matches set live_state = jsonb_set(coalesce(live_state, '{}'::jsonb), '{halftime}', jsonb_build_object('until', now() + interval '25 seconds', 'done', false))
     where id = m.id;
    if human_coach_of(m.home_club_id) is null and human_coach_of(m.away_club_id) is null then perform apply_halftime(m.id); end if;
  elsif not coalesce((ht->>'done')::boolean, false) and now() >= (ht->>'until')::timestamptz then
    perform apply_halftime(m.id);
  end if;
  update matches set host_seen = now() where id = m.id returning live_state->'halftime' into ht;
  return ht || jsonb_build_object(
    'home_eff', (select (data->>'eff')::numeric from match_events where match_id = m.id and kind = 'vestiario' and club_id = m.home_club_id order by id desc limit 1),
    'away_eff', (select (data->>'eff')::numeric from match_events where match_id = m.id and kind = 'vestiario' and club_id = m.away_club_id order by id desc limit 1));
end $$;

-- troca feita no FUT7 pelo técnico da IA: vale na escalação do The Club
create or replace function acao_sub(p_match uuid, p_sid text, p_club uuid, p_out uuid, p_in uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match;
  if m.status <> 'ao_vivo' or m.mode <> 'acao' or m.host_sid is distinct from p_sid or m.host_user is distinct from auth.uid() then return false; end if;
  if p_club not in (m.home_club_id, m.away_club_id) or human_coach_of(p_club) is not null then return false; end if;
  begin
    perform do_sub(p_match, p_club, p_out, p_in, null);
  exception when others then return false;
  end;
  return true;
end $$;

-- fim da partida jogada: estatísticas do anfitrião (agora com nota, passes, mapa de calor e fôlego)
-- p_stats: [{pid, club, shots, tackles, saves, key_passes, rating, passes, passes_ok, heat, e0, e1}]
create or replace function acao_fim(p_match uuid, p_sid text, p_home int, p_away int, p_stats jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare m matches; s jsonb; pid uuid; cl uuid; e0 numeric; e1 numeric;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'ao_vivo' or m.mode <> 'acao' or m.host_sid is distinct from p_sid or m.host_user is distinct from auth.uid() then return false; end if;
  for s in select * from jsonb_array_elements(coalesce(p_stats, '[]')) loop
    pid := (s->>'pid')::uuid; cl := (s->>'club')::uuid;
    if pid is null or cl not in (m.home_club_id, m.away_club_id) then continue; end if;
    perform ensure_stats(m.id, pid, cl);
    e0 := least(greatest(coalesce((s->>'e0')::numeric, 1), 0), 1);
    e1 := least(greatest(coalesce((s->>'e1')::numeric, e0), 0), 1);
    update match_player_stats set
      shots = shots + least(greatest(coalesce((s->>'shots')::int, 0), 0), 40),
      tackles = tackles + least(greatest(coalesce((s->>'tackles')::int, 0), 0), 40),
      saves = saves + least(greatest(coalesce((s->>'saves')::int, 0), 0), 40),
      key_passes = key_passes + least(greatest(coalesce((s->>'key_passes')::int, 0), 0), 20),
      fut_rating = case when s ? 'rating' then clampn(coalesce((s->>'rating')::numeric, 6), 3, 10) else fut_rating end,
      passes = coalesce(passes, 0) + least(greatest(coalesce((s->>'passes')::int, 0), 0), 200),
      passes_ok = coalesce(passes_ok, 0) + least(greatest(coalesce((s->>'passes_ok')::int, 0), 0), 200),
      heat = case when coalesce(s->>'heat', '') ~ '^[0-9]{160}$' then s->>'heat' else heat end,
      fatigue = case when s ? 'e1' then least(greatest(round((e0 - e1) / 0.42 * 12)::int, 2), 20) else fatigue end
     where match_id = m.id and player_id = pid;
  end loop;
  update matches set home_goals = greatest(0, p_home), away_goals = greatest(0, p_away) where id = m.id;
  perform finish_match(m.id);
  return true;
end $$;

-- ------------------------------------------------------------ RACHA (FUT7 com o seu time, fora do calendário)
create table if not exists racha_sessions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  world_id uuid not null references worlds(id) on delete cascade,
  rival_id uuid references clubs(id) on delete set null,
  team uuid[] not null default '{}',
  day date not null default sp_today(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  my_goals int, their_goals int, xp int
);
create index if not exists racha_sessions_player_day on racha_sessions (player_id, day);
alter table racha_sessions enable row level security;

create or replace function racha_comecar() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; lim int := 2; done int; ses racha_sessions; rival uuid; mine record; theirs record; st uuid[]; bn uuid[]; i int; k int;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  if me.career = 'treinador' then raise exception 'O racha é para quem joga: o treinador assiste da beira do campo'; end if;
  if me.club_id is null then raise exception 'Entre em um clube para chamar o racha'; end if;
  if me.injured_until is not null and me.injured_until > current_date then raise exception 'Você está lesionado. Recupere antes de jogar.'; end if;
  select count(*) into done from racha_sessions where player_id = me.id and day = sp_today() and finished_at is not null;
  if done >= lim then raise exception 'Você já jogou % rachas hoje. Passe o dia para jogar de novo.', lim; end if;
  select * into ses from racha_sessions where player_id = me.id and day = sp_today() and finished_at is null and rival_id is not null order by started_at desc limit 1;
  if ses.id is null then
    select c.id into rival from clubs c
     where c.world_id = me.world_id and c.id <> me.club_id and c.status = 'ativo'
       and (select count(*) from players p where p.club_id = c.id and p.career = 'jogador') >= 7
     order by random() limit 1;
    if rival is null then raise exception 'Nenhum time disponível para o racha agora'; end if;
    insert into racha_sessions (player_id, world_id, rival_id) values (me.id, me.world_id, rival) returning * into ses;
  else
    update racha_sessions set started_at = now() where id = ses.id returning * into ses;
  end if;
  select * into mine from pick_lineup(me.club_id);
  select * into theirs from pick_lineup(ses.rival_id);
  st := mine.starters; bn := coalesce(mine.bench, '{}');
  -- você sempre joga: entra no lugar de alguém da sua posição (ou do último de linha)
  if not (me.id = any(st)) then
    bn := array_remove(bn, me.id);
    for k in 1 .. coalesce(array_length(st, 1), 0) loop
      if i is null and (select position from players where id = st[k]) = me.position then i := k; end if;
    end loop;
    if i is null then
      for k in reverse coalesce(array_length(st, 1), 0) .. 1 loop
        if i is null and (select position from players where id = st[k]) <> 'GOL' then i := k; end if;
      end loop;
    end if;
    if i is null then raise exception 'Seu time não tem 7 para o racha'; end if;
    st[i] := me.id;
  end if;
  update racha_sessions set team = st where id = ses.id;
  return jsonb_build_object('session', ses.id, 'left', lim - done,
    'home', jsonb_build_object('club', me.club_id, 'formation', mine.formation, 'starters', st, 'bench', bn),
    'away', jsonb_build_object('club', ses.rival_id, 'formation', theirs.formation, 'starters', theirs.starters, 'bench', coalesce(theirs.bench, '{}')));
end $$;

-- p_me: {goals, assists, rating}
create or replace function racha_fim(p_session uuid, p_my int, p_their int, p_me jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; ses racha_sessions; g int; a int; rt numeric; res int; v_xp int; n int := 0; f uuid; r_out jsonb;
begin
  select * into me from players where id = my_player_id();
  select * into ses from racha_sessions where id = p_session and player_id = me.id for update;
  if ses.id is null or ses.finished_at is not null then raise exception 'Esse racha já foi contado'; end if;
  if now() - ses.started_at < interval '90 seconds' then raise exception 'O racha ainda não acabou'; end if;
  g := least(greatest(coalesce((p_me->>'goals')::int, 0), 0), 10);
  a := least(greatest(coalesce((p_me->>'assists')::int, 0), 0), 10);
  rt := clampn(coalesce((p_me->>'rating')::numeric, 6), 3, 10);
  res := sign(coalesce(p_my, 0) - coalesce(p_their, 0));
  v_xp := least(35, greatest(5, round(8 + g * 4 + a * 3 + (rt - 6) * 4 + case res when 1 then 6 when 0 then 2 else 0 end)::int));
  update racha_sessions set finished_at = now(), my_goals = greatest(0, p_my), their_goals = greatest(0, p_their), xp = v_xp where id = ses.id;
  update players set condition = greatest(0, condition - 3) where id = me.id;
  -- entrosamento com os amigos que jogaram junto
  foreach f in array ses.team loop
    if f <> me.id and (select user_id from players where id = f) is not null then perform pair_add(me.id, f, 1); n := n + 1; end if;
  end loop;
  r_out := grant_xp(me.id, v_xp, 'racha');
  return r_out || jsonb_build_object('xp_gained', v_xp, 'chem', n, 'result', res,
    'left_today', 2 - (select count(*) from racha_sessions where player_id = me.id and day = sp_today() and finished_at is not null));
end $$;

do $$
declare f text;
begin
  foreach f in array array['side_style(uuid,uuid)','match_fut(matches)','finish_match(uuid)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['acao_intervalo(uuid,text)','acao_sub(uuid,text,uuid,uuid,uuid)','acao_fim(uuid,text,integer,integer,jsonb)',
    'match_tick(uuid)','racha_comecar()','racha_fim(uuid,integer,integer,jsonb)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
