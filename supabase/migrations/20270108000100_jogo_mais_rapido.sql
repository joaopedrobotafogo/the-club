begin;
-- Começar o jogo com um voto só: o voto 14 ("Jogar") leva até o dia do jogo E já abre a sala.
-- A sala começa sozinha em 30 s, sem precisar de "Pronto". Se todos os que estão online tocarem em "Jogar já", começa na hora.

-- 1) a sala já nasce com o relógio correndo
do $$
declare d text := pg_get_functiondef('iniciar_rodada(uuid)'::regprocedure); a text := 'lobby_at = now(), ready_users = ''{}''';
begin
  if position(a in d) = 0 then raise exception 'iniciar_rodada mudou: conferir antes de aplicar'; end if;
  execute replace(d, a, 'lobby_at = clock_timestamp(), countdown_at = clock_timestamp() + interval ''30 seconds'', ready_users = ''{}''');
end $$;

-- 2) "Jogar já": começa quando todos do jogo que estão online tocaram; o relógio não para mais
create or replace function acao_pronto(p_match uuid, p_on boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m matches; need uuid[]; faltam int; me uuid := auth.uid();
begin
  select * into m from matches where id = p_match for update;
  if m.id is null then raise exception 'Partida não encontrada'; end if;
  if m.status <> 'ao_vivo' or m.lobby_at is null then return jsonb_build_object('started', true); end if;
  select array_agg(distinct (x->>'user')::uuid) into need from jsonb_array_elements(match_humans(m.id)) x;
  if not coalesce(me = any(need), false) then raise exception 'Você não está nesse jogo'; end if;
  update matches set ready_users = case when p_on then array(select distinct u from unnest(ready_users || me) u)
                                         else array_remove(ready_users, me) end,
         countdown_at = coalesce(countdown_at, clock_timestamp() + interval '30 seconds')
   where id = m.id returning * into m;
  select count(*) into faltam from unnest(need) u
   where not (u = any(m.ready_users))
     and exists (select 1 from players p join cidade_presenca c on c.player_id = p.id
                  where p.user_id = u and p.world_id = m.world_id and c.world_id = m.world_id
                    and c.visto > clock_timestamp() - interval '40 seconds');
  if p_on and faltam = 0 then
    perform acao_kickoff(m.id, 'Todos prontos. Rola a bola!');
    return jsonb_build_object('started', true);
  end if;
  return jsonb_build_object('started', false, 'ready', m.ready_users);
end $$;

-- 3) o técnico pode pedir mais 30 s pra mexer no time (a sala dura no máximo 2 min e meio)
create or replace function acao_mais_tempo(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = p_match for update;
  if m.id is null or m.status <> 'ao_vivo' or m.lobby_at is null then return; end if;
  if my_coach_club(m) is null then raise exception 'Só o técnico pede mais tempo'; end if;
  if coalesce(m.countdown_at, clock_timestamp()) >= m.lobby_at + interval '150 seconds' then raise exception 'Já deu o tempo máximo de espera'; end if;
  update matches set countdown_at = least(greatest(coalesce(countdown_at, clock_timestamp()), clock_timestamp()) + interval '30 seconds', lobby_at + interval '150 seconds') where id = m.id;
end $$;

-- 4) votação: "Jogar" passa os dias e abre a sala de uma vez; a resposta diz qual é o meu jogo no ar
create or replace function dia_votacao(p_voto int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; humanos int; online int; votos int; dias int; aviso text; passou int := 0; r jsonb; hoje boolean; jg matches;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then return null; end if;
  select * into w from worlds where id = me.world_id;
  insert into cidade_presenca (player_id, world_id, visto) values (me.id, w.id, clock_timestamp())
  on conflict (player_id) do update set world_id = excluded.world_id, visto = excluded.visto;
  select count(*) into humanos from players where world_id = w.id and user_id is not null;
  if humanos >= 2 and p_voto in (1,3,14) then
    select * into w from worlds where id = w.id for update;
  end if;
  if p_voto in (1,3,14) then update cidade_presenca set voto = p_voto, voto_dia = w.game_date where player_id = me.id;
  elsif p_voto = 0 then update cidade_presenca set voto = null where player_id = me.id;
  end if;
  select count(*), count(*) filter (where voto is not null and voto_dia = w.game_date), min(voto) filter (where voto_dia = w.game_date)
    into online, votos, dias from cidade_presenca where world_id = w.id and visto > clock_timestamp() - interval '40 seconds';
  if humanos >= 2 and p_voto in (1,3,14) and online >= 2 and votos = online then
    if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
      aviso := 'Tem jogo rolando agora. Espere a rodada terminar.';
    elsif human_match_due(w.id, w.game_date) then
      perform iniciar_rodada(w.id);   -- hoje é dia de jogo: qualquer voto de todos abre a sala
    elsif dias = 14 and not exists (select 1 from matches m where m.season_id = w.current_season_id and m.status = 'agendada' and match_has_humans(m)) then
      aviso := 'Ainda não tem jogo marcado. Vote pra passar 1 dia.';
    else
      r := avancar_dias(w.id, dias);
      passou := (r->>'passed')::int;
      select * into w from worlds where id = w.id;
      if (r->>'parcial')::boolean then aviso := 'Muitos jogos no caminho: parte já foi. Votem de novo pra continuar.';
      elsif dias = 14 and human_match_due(w.id, w.game_date) then perform iniciar_rodada(w.id);
      end if;
    end if;
    update cidade_presenca set voto = null where world_id = w.id;
    votos := 0;
  end if;
  hoje := human_match_due(w.id, w.game_date);
  if me.club_id is not null then
    select * into jg from matches where world_id = w.id and status = 'ao_vivo' and me.club_id in (home_club_id, away_club_id) limit 1;
  end if;
  return jsonb_build_object('humanos', humanos, 'online', online, 'votos', votos, 'passou', passou, 'aviso', aviso,
    'hoje', hoje, 'jogo', jg.id, 'sala', jg.id is not null and jg.lobby_at is not null,
    'entrar', jg.id is not null and (jg.lobby_at is not null or jg.started_at > clock_timestamp() - interval '2 minutes'),
    'rodada_votos', votos, 'rodada_meu', false,
    'meu', (select voto from cidade_presenca where player_id = me.id and voto_dia = w.game_date),
    'nomes', (select coalesce(jsonb_agg(p.nickname order by p.nickname), '[]') from cidade_presenca c join players p on p.id = c.player_id
               where c.world_id = w.id and c.visto > clock_timestamp() - interval '40 seconds'));
end $$;

revoke execute on function dia_votacao(int), acao_pronto(uuid, boolean), acao_mais_tempo(uuid) from public, anon;
grant execute on function dia_votacao(int), acao_pronto(uuid, boolean), acao_mais_tempo(uuid) to authenticated;
commit;
