begin;
-- Alívio do banco (21/12): passar o dia e começar a rodada ficavam perto do limite de 8 s quando o servidor apertava.
-- 1) Jogo só da IA: cada update do jogo disparava os gatilhos de tempo real (live_*). Agora eles ficam desligados
--    durante a simulação (igual à criação de save) e sai um aviso por assunto no fim do jogo.
create or replace function sim_match_full(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare i int := 0; st text; antes text := coalesce(current_setting('theclub.sem_live', true), ''); w uuid; tp text;
begin
  perform set_config('theclub.sem_live', '1', true);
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
  perform set_config('theclub.sem_live', antes, true);
  if antes <> '1' then
    select world_id into w from matches where id = p_match;
    foreach tp in array array['jogos','tabela','jogadores','clubes','noticias'] loop perform live_emit(w, tp, null); end loop;
  end if;
end $$;

-- 2) Orçamento de tempo: o banco cancela (e desfaz tudo) o que passa de 8 s. Depois de 4 s a chamada para,
--    guarda o que já fez e o próximo clique continua de onde parou.
create or replace function sem_tempo() returns boolean language sql volatile set search_path = public as $$
  select clock_timestamp() - statement_timestamp() > interval '4 seconds'
$$;

create or replace function sim_day_ai(p_world uuid, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare m matches; n int := 0;
begin
  for m in select * from matches where season_id = (select current_season_id from worlds where id = p_world)
              and status = 'agendada' and match_day(scheduled_at) <= p_day order by scheduled_at for update skip locked loop
    if not match_has_humans(m) then
      if sem_tempo() then exit; end if;
      perform sim_match_full(m.id); n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function avancar_dias(p_world uuid, p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; n int := 0; i int; sims int := 0; parcial boolean := false;
begin
  select * into w from worlds where id = p_world for update;
  if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
    raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
  end if;
  for i in 1 .. greatest(1, least(coalesce(p_days, 1), 14)) loop
    -- dia de jogo com amigos: para aqui; os jogos só da IA do dia acontecem sozinhos
    if human_match_due(w.id, w.game_date) then exit; end if;
    if n > 0 and sem_tempo() then parcial := true; exit; end if;
    sims := sims + sim_day_ai(w.id, w.game_date);
    -- sobrou jogo de hoje por falta de tempo: o dia só vira quando todos acabarem
    if exists (select 1 from matches m where m.season_id = w.current_season_id and m.status = 'agendada'
                 and match_day(m.scheduled_at) <= w.game_date) then parcial := true; exit; end if;
    w.game_date := w.game_date + 1; n := n + 1;
    update worlds set game_date = w.game_date where id = w.id;
    insert into day_news (player_id, day, kind, title, body)
      select id, w.game_date, 'lesao', 'Liberado pelo departamento médico', 'Você está recuperado e pode voltar a jogar.'
        from players where world_id = w.id and user_id is not null and injured_until is not null and injured_until - 1 <= current_date;
    perform daily_tick(w.id);
    perform reveal_nights(w.id, w.game_date);
  end loop;
  if n = 0 and not parcial then raise exception 'Hoje é dia de jogo: comece a rodada primeiro.'; end if;
  -- chegou num dia só com jogos dos outros: eles já acontecem (os que não couberem ficam pra próxima passagem)
  if not parcial and not human_match_due(w.id, w.game_date) then sims := sims + sim_day_ai(w.id, w.game_date); end if;
  return jsonb_build_object('passed', n, 'simulated', sims, 'parcial', parcial);
end $$;

-- começar a rodada: os jogos com gente sempre começam; os só da IA que não couberem acontecem quando o dia passar
do $$
declare d text := pg_get_functiondef('iniciar_rodada(uuid)'::regprocedure); a text := 'else perform sim_match_full(m.id); simulated := simulated + 1; end if;';
begin
  if position(a in d) = 0 then raise exception 'iniciar_rodada mudou: conferir antes de aplicar'; end if;
  execute replace(d, a, 'elsif not sem_tempo() then perform sim_match_full(m.id); simulated := simulated + 1; end if;');
end $$;

-- a votação avisa quando parou no meio
do $$
declare d text := pg_get_functiondef('dia_votacao(integer)'::regprocedure); a text := 'passou := (r->>''passed'')::int;';
begin
  if position(a in d) = 0 then raise exception 'dia_votacao mudou: conferir antes de aplicar'; end if;
  execute replace(d, a, a || ' if (r->>''parcial'')::boolean then aviso := ''Muitos jogos no caminho: parte já foi. Votem de novo pra continuar.''; end if;');
end $$;

-- 3) folha salarial do clube lia todos os contratos
create index if not exists contracts_club_ativo on contracts (club_id) where status = 'ativo';

revoke execute on function sem_tempo(), sim_day_ai(uuid, date), avancar_dias(uuid, int), iniciar_rodada(uuid), sim_match_full(uuid) from public, anon, authenticated;
commit;
