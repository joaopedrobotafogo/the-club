-- ============================================================
-- THE CLUB — PARTIDA JOGADA (FUT7 em tempo real) (15/12)
-- Jogo com time de amigo começa na hora da rodada no modo 'acao': cada amigo online controla
-- o próprio jogador no FUT7 e o navegador de um deles ("anfitrião") roda a partida.
-- O anfitrião manda pulso a cada poucos segundos (minuto e placar), registra gols e cartões
-- e, no fim, as estatísticas; o fechamento é o mesmo de sempre (finish_match).
-- Sem ninguém em campo (ou o anfitrião sumiu), a partida volta a ser simulada (modo 'sim',
-- com as decisões da barrinha) do minuto em que estava; se alguém entrar, volta a ser jogada.
-- ============================================================
begin;

alter table matches add column if not exists mode text not null default 'sim';
alter table matches add column if not exists host_user uuid;
alter table matches add column if not exists host_sid text;
alter table matches add column if not exists host_seen timestamptz;
alter table matches drop constraint if exists matches_mode_check;
alter table matches add constraint matches_mode_check check (mode in ('sim', 'acao'));

-- rodada: jogo com humano começa no modo jogado
create or replace function start_round() returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; m matches; started int := 0; simulated int := 0;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if not exists (select 1 from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date) then
    raise exception 'Hoje não tem rodada. Passe os dias até o dia do jogo.';
  end if;
  for m in select * from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date
            order by scheduled_at for update skip locked loop
    if match_has_humans(m) then
      perform start_match(m.id);
      update matches set mode = 'acao', host_user = null, host_sid = null, host_seen = null where id = m.id;
      started := started + 1;
    else perform sim_match_full(m.id); simulated := simulated + 1; end if;
  end loop;
  return jsonb_build_object('started', started, 'simulated', simulated) || game_calendar();
end $$;

-- anfitrião sumiu (ou ninguém entrou): a partida segue simulada
create or replace function acao_to_sim(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update matches set mode = 'sim', host_user = null, host_sid = null, host_seen = null, last_tick = now()
   where id = p_match and mode = 'acao' and status = 'ao_vivo';
  if found then
    perform lance_event(p_match, (select minute from matches where id = p_match), 'apito', null, null, null,
      'Ninguém em campo agora: a partida segue simulada até alguém entrar.');
  end if;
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
                            'mvp', m.mvp_player_id, 'decision', dec, 'server_now', now(), 'halftime', case when m.mode = 'sim' then ht end,
                            'referee', m.referee, 'crowd', m.crowd, 'competition', jsonb_build_object('kind', ck, 'name', cn),
                            'speed', coalesce(m.speed, 1), 'strength', jsonb_build_object('home', round(m.home_strength, 1), 'away', round(m.away_strength, 1)),
                            'mode', m.mode, 'host_sid', m.host_sid,
                            'host_alive', m.host_seen is not null and m.host_seen > now() - interval '15 seconds');
end $$;

-- entrar na partida jogada: vira anfitrião se não houver um vivo (p_sid = id da aba)
create or replace function acao_entrar(p_match uuid, p_sid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; mins int; was text;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta'; end if;
  select * into m from matches where id = p_match for update;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if m.world_id <> current_world_id() then raise exception 'Essa partida é de outro save'; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  if m.status = 'ao_vivo' and match_has_humans(m)
     and (m.mode = 'sim' or m.host_sid = p_sid or m.host_seen is null or m.host_seen < now() - interval '12 seconds') then
    was := m.mode;
    update matches set mode = 'acao', host_user = auth.uid(), host_sid = p_sid, host_seen = now() where id = m.id
    returning * into m;
    if was = 'sim' then
      update match_decisions set resolved_at = now() where match_id = m.id and resolved_at is null;
      perform lance_event(m.id, m.minute, 'apito', null, null, null, 'Os jogadores entraram em campo: a partida volta a ser jogada.');
    end if;
  end if;
  return jsonb_build_object('status', m.status, 'mode', m.mode, 'host', m.host_sid = p_sid, 'host_sid', m.host_sid,
                            'minute', m.minute, 'minutes', mins, 'home_goals', m.home_goals, 'away_goals', m.away_goals);
end $$;

-- pulso do anfitrião: minuto e placar (guarda o ponto para retomar)
create or replace function acao_pulso(p_match uuid, p_sid text, p_minute int, p_home int, p_away int) returns boolean
language plpgsql security definer set search_path = public as $$
declare mins int;
begin
  select coalesce((w.settings->>'match_minutes')::int, 40) into mins from matches m join worlds w on w.id = m.world_id where m.id = p_match;
  update matches set host_seen = now(), minute = least(greatest(0, p_minute), mins - 1),
         home_goals = greatest(0, p_home), away_goals = greatest(0, p_away)
   where id = p_match and status = 'ao_vivo' and mode = 'acao' and host_sid = p_sid and host_user = auth.uid();
  return found;
end $$;

-- sair (aba escondida/fechada): libera o lugar de anfitrião na hora
create or replace function acao_sair(p_match uuid, p_sid text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update matches set host_seen = now() - interval '1 hour'
   where id = p_match and host_sid = p_sid and host_user = auth.uid() and status = 'ao_vivo';
end $$;

-- lance da partida jogada: gol, cartão, substituição (conta na estatística na hora)
create or replace function acao_evento(p_match uuid, p_sid text, p_kind text, p_minute int, p_club uuid,
                                       p_player uuid, p_assist uuid, p_text text) returns boolean
language plpgsql security definer set search_path = public as $$
declare m matches; mins int;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'ao_vivo' or m.mode <> 'acao' or m.host_sid is distinct from p_sid or m.host_user is distinct from auth.uid() then return false; end if;
  if p_kind not in ('gol', 'cartao_amarelo', 'cartao_vermelho', 'substituicao', 'defesa', 'penalti', 'falta', 'apito') then return false; end if;
  if p_club is not null and p_club not in (m.home_club_id, m.away_club_id) then return false; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;
  if p_player is not null then perform ensure_stats(m.id, p_player, p_club); end if;
  if p_assist is not null then perform ensure_stats(m.id, p_assist, p_club); end if;
  perform lance_event(m.id, least(greatest(0, p_minute), mins), p_kind, p_club, p_player, p_assist, left(coalesce(p_text, ''), 200));
  if p_kind = 'gol' then
    if p_club = m.home_club_id then update matches set home_goals = home_goals + 1 where id = m.id;
    else update matches set away_goals = away_goals + 1 where id = m.id; end if;
    perform add_stat(m.id, p_player, 'goals');
    perform add_stat(m.id, p_assist, 'assists');
  elsif p_kind = 'cartao_amarelo' then perform add_stat(m.id, p_player, 'yellow');
  elsif p_kind = 'cartao_vermelho' then perform add_stat(m.id, p_player, 'red');
  end if;
  update matches set host_seen = now(), minute = greatest(minute, least(p_minute, mins - 1)) where id = m.id;
  return true;
end $$;

-- fim da partida jogada: estatísticas do anfitrião e o fechamento de sempre
-- p_stats: [{pid, club, shots, tackles, saves, key_passes}]
create or replace function acao_fim(p_match uuid, p_sid text, p_home int, p_away int, p_stats jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare m matches; s jsonb; pid uuid; cl uuid;
begin
  select * into m from matches where id = p_match for update;
  if m.status <> 'ao_vivo' or m.mode <> 'acao' or m.host_sid is distinct from p_sid or m.host_user is distinct from auth.uid() then return false; end if;
  for s in select * from jsonb_array_elements(coalesce(p_stats, '[]')) loop
    pid := (s->>'pid')::uuid; cl := (s->>'club')::uuid;
    if pid is null or cl not in (m.home_club_id, m.away_club_id) then continue; end if;
    perform ensure_stats(m.id, pid, cl);
    update match_player_stats set
      shots = shots + least(greatest(coalesce((s->>'shots')::int, 0), 0), 40),
      tackles = tackles + least(greatest(coalesce((s->>'tackles')::int, 0), 0), 40),
      saves = saves + least(greatest(coalesce((s->>'saves')::int, 0), 0), 40),
      key_passes = key_passes + least(greatest(coalesce((s->>'key_passes')::int, 0), 0), 20)
     where match_id = m.id and player_id = pid;
  end loop;
  update matches set home_goals = greatest(0, p_home), away_goals = greatest(0, p_away) where id = m.id;
  perform finish_match(m.id);
  return true;
end $$;

revoke execute on function acao_to_sim(uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['acao_entrar(uuid,text)','acao_pulso(uuid,text,integer,integer,integer)','acao_sair(uuid,text)',
    'acao_evento(uuid,text,text,integer,uuid,uuid,uuid,text)','acao_fim(uuid,text,integer,integer,jsonb)','match_tick(uuid)','start_round()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
