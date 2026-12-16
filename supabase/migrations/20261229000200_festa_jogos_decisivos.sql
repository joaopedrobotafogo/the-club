-- Jogos importantes têm festa maior no FUT7.
-- match_fut passa a mandar:
--   festa: 0 normal, 1 decisivo (quartas, semi, final de ida, jogo que vale o acesso ou o título), 2 a FINAL
--   fase:  texto do placar da TV ("SEMIFINAL", "JOGO DO ACESSO"...), ou null

-- liga: com uma vitória, este clube garante o acesso (ou o título)? Só conta se ainda não estava garantido.
create or replace function league_clinch(p_match uuid, p_club uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare m matches; tier int; ups int; pts int; rival uuid; n_now int; n_win int; won_title boolean;
begin
  select * into m from matches where id = p_match;
  if m.competition_id is null or m.status = 'encerrada' then return null; end if;
  if (select kind from competitions where id = m.competition_id) <> 'liga' then return null; end if;
  select d.tier into tier from competitions c join divisions d on d.id = c.division_id where c.id = m.competition_id;
  select coalesce((settings->>'promoted')::int, 3) into ups from worlds where id = m.world_id;
  select points into pts from competition_entries where competition_id = m.competition_id and club_id = p_club;
  rival := case when p_club = m.home_club_id then m.away_club_id else m.home_club_id end;
  -- o máximo que cada outro clube ainda pode somar (o rival deste jogo perde esta partida se a gente vencer)
  with teto as (
    select e.club_id,
           e.points + 3 * (select count(*) from matches x where x.competition_id = m.competition_id and x.status <> 'encerrada' and e.club_id in (x.home_club_id, x.away_club_id)) now_max,
           e.points + 3 * (select count(*) from matches x where x.competition_id = m.competition_id and x.status <> 'encerrada' and e.club_id in (x.home_club_id, x.away_club_id)
                                                            and not (e.club_id = rival and x.id = m.id)) win_max
      from competition_entries e where e.competition_id = m.competition_id and e.club_id <> p_club)
  select count(*) filter (where now_max >= pts), count(*) filter (where win_max >= pts + 3) into n_now, n_win from teto;
  -- título: hoje alguém ainda alcança, mas com a vitória ninguém mais
  won_title := n_now >= 1 and n_win = 0;
  if won_title then return 'titulo'; end if;
  -- acesso: no máximo (vagas - 1) clubes ainda podem passar
  if tier > 1 and n_now >= ups and n_win < ups then return 'acesso'; end if;
  return null;
end $$;

CREATE OR REPLACE FUNCTION public.match_fut(m matches)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ck text; cn text; maxr int; imp text := 'liga'; atmo text := 'liga'; trophy boolean := false; tv text;
        hr int; tod text; serie text; derby boolean; festa int := 0; fase text; ch text;
begin
  select kind, name into ck, cn from competitions where id = m.competition_id;
  serie := upper(substring(coalesce(cn, '') from '(?i)s[ée]rie\s+([a-d])'));
  select count(*) = 2 into derby from clubs where id in (m.home_club_id, m.away_club_id) and kind = 'usuario';
  if ck is null or ck = 'amistoso' then imp := 'amistoso'; atmo := 'amistoso';
  else
    if ck = 'liga' then
      select max(round) into maxr from matches where competition_id = m.competition_id;
      if m.round = maxr then atmo := 'final'; end if;    -- última rodada da liga: clima de decisão
    elsif m.stage = 'f' and m.leg is null then imp := 'final'; atmo := 'final'; trophy := true;   -- final única
    elsif m.stage in ('f', 'sf') then atmo := 'final';  -- decisão de ida e volta: estádio de final
    end if;
    -- tamanho da festa e nome da fase
    if m.stage = 'f' then
      festa := case when m.leg is null or m.leg = 2 then 2 else 1 end; fase := case when m.leg = 1 then 'FINAL - IDA' else 'GRANDE FINAL' end;
    elsif m.stage = 'sf' then festa := 1; fase := 'SEMIFINAL';
    elsif m.stage = 'qf' then festa := 1; fase := 'QUARTAS DE FINAL';
    elsif ck = 'liga' and m.round >= maxr - 6 then   -- só nas últimas rodadas dá pra garantir alguma coisa
      ch := coalesce(league_clinch(m.id, m.home_club_id), league_clinch(m.id, m.away_club_id));
      if ch is not null then festa := 1; atmo := 'final'; fase := case when ch = 'titulo' then 'JOGO DO TITULO' else 'JOGO DO ACESSO' end; end if;
    end if;
  end if;
  if derby and atmo = 'liga' then atmo := 'final'; end if;  -- clássico dos amigos: estádio de decisão
  -- luz do jogo: vem só da hora marcada (a mesma que aparece no calendário)
  hr := extract(hour from coalesce(m.scheduled_at, now()) at time zone 'America/Sao_Paulo');
  tod := case when hr >= 18 or hr < 5 then 'noite' when hr < 15 then 'dia' else 'tarde' end;
  -- emissora: sorteada por jogo, com a mesma chance para as quatro (o mesmo jogo fica sempre na mesma)
  tv := (array['cazetv', 'donos', 'ge', 'espn'])[1 + mod(abs(hashtext('tv:' || m.id::text)::bigint), 4)::int];
  return jsonb_build_object('tod', tod, 'imp', imp, 'atmo', atmo, 'trophy', trophy, 'tv', tv, 'serie', coalesce(serie, 'A'),
    'festa', festa, 'fase', fase,
    'style', jsonb_build_object('home', side_style(m.id, m.home_club_id), 'away', side_style(m.id, m.away_club_id)),
    'coach', jsonb_build_object('home', human_coach_of(m.home_club_id) is not null, 'away', human_coach_of(m.away_club_id) is not null));
end $function$;
