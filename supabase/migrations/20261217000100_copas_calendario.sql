-- ============================================================
-- THE CLUB — CALENDÁRIO DE VERDADE + COPAS (17/12)
--  • Liga no fim de semana (sábado ou domingo, horários variados) com algumas rodadas no meio
--    de semana (quarta/quinta). Copas no meio de semana (terça, quarta ou quinta).
--  • Ninguém joga com menos de 3 dias de descanso: o dia de cada jogo de copa é escolhido
--    olhando os jogos dos dois clubes.
--  • Copa do Brasil (32 clubes: Série A inteira + 9 da B + 5 da C + 3 da D), mata-mata de ida e volta,
--    empate no agregado vai para os pênaltis.
--  • Libertadores (6 da Série A + 10 de fora) e Sul-Americana (7º ao 12º da A + 10 de fora):
--    4 grupos de 4 (ida e volta), quartas e semis de ida e volta, final única num sábado.
--  • Supercopa do Brasil (campeão da A x campeão da Copa) abre a temporada seguinte.
--  • 20 clubes de fora (Argentina, Uruguai, Chile, Colômbia, Paraguai, Equador, Peru) em cada save.
--  • Passar os dias: jogos só da IA nos dias do caminho são simulados sozinhos; o calendário só
--    para no dia em que tem jogo com gente de verdade.
--  • As temporadas em andamento são remarcadas a partir de hoje e ganham as copas.
--  • Save novo: o calendário começa em 1º de janeiro do ano da temporada.
-- ============================================================
begin;

alter table competitions add column if not exists format jsonb not null default '{}';
alter table competitions add column if not exists short text;
alter table competition_entries add column if not exists grp text;
alter table competition_entries add column if not exists out_at text;     -- fase em que caiu (null = segue vivo)
alter table matches add column if not exists stage text;                  -- null = liga; grupos, r32, r16, qf, sf, f
alter table matches add column if not exists leg int;                     -- 1 ida, 2 volta, null = jogo único
alter table matches add column if not exists tie int;                     -- nº do confronto na fase
alter table matches add column if not exists grp text;                    -- grupo (fase de grupos)
alter table matches add column if not exists pens_home int;
alter table matches add column if not exists pens_away int;
alter table clubs add column if not exists continental boolean not null default false;   -- clube de fora do Brasil
create index if not exists matches_home_day on matches (home_club_id, scheduled_at);
create index if not exists matches_away_day on matches (away_club_id, scheduled_at);
create index if not exists matches_comp_stage on matches (competition_id, stage, tie);

-- ------------------------------------------------------------ horários e descanso
-- hora do jogo: fim de semana 11h, 16h, 18h30 ou 20h30; meio de semana 19h ou 21h30
create or replace function kick_time(p_day date) returns timestamptz language sql volatile as $$
  select (p_day + case when extract(dow from p_day) in (0, 6)
                       then (array[time '11:00', time '16:00', time '16:00', time '18:30', time '20:30'])[1 + floor(random() * 5)::int]
                       else (array[time '19:00', time '21:30', time '21:30'])[1 + floor(random() * 3)::int] end) at time zone 'America/Sao_Paulo'
$$;

-- feriadão: sem jogo na véspera/dia de Natal e de Ano-Novo
create or replace function is_holiday(p_day date) returns boolean language sql immutable as $$
  select to_char(p_day, 'MM-DD') in ('12-24', '12-25', '12-31', '01-01')
$$;

-- escolhe, entre os dias possíveis, um em que os dois clubes tenham 3 dias de descanso (ou o mais folgado)
create or replace function pick_day(p_home uuid, p_away uuid, p_days date[], p_skip uuid default null) returns date
language plpgsql volatile security definer set search_path = public as $$
declare d date; g int; best date; bestg int := -1;
begin
  for d in select x from unnest(p_days) x order by is_holiday(x), random() loop
    if is_holiday(d) and best is not null then exit; end if;
    select coalesce(min(abs(match_day(scheduled_at) - d)), 99) into g from matches
     where scheduled_at is not null and status <> 'adiada' and id is distinct from p_skip
       and (home_club_id in (p_home, p_away) or away_club_id in (p_home, p_away))
       and scheduled_at between (d - 8)::timestamptz and (d + 9)::timestamptz;
    if g >= 3 then return d; end if;
    if g > bestg then bestg := g; best := d; end if;
  end loop;
  return best;
end $$;

-- ------------------------------------------------------------ o plano da temporada
-- Semana a semana (segunda a domingo): meio de semana para copas ou rodada extra da liga, fim de semana
-- para a liga. Devolve as datas: liga [{d: sábado ou quarta, mid}], cdb [quartas], cont [quartas], contf (sábado), super (domingo).
create or replace function season_plan(p_start date, p_rounds int, p_super boolean) returns jsonb
language plpgsql stable as $$
declare
  mon date := date_trunc('week', p_start)::date;
  mw int := round(greatest(p_rounds, 0) / 5.0)::int;
  nl int; wk int := 0; wkd int := 0; dmid int := 0; si int := 1; i int;
  seq text[] := array['cdb','cdb','cont','cont','cdb','cdb','cont','cont','cdb','cdb','cont','cont',
                      'cdb','cdb','cont','cont','cont','cont','cdb','cdb','contf'];
  midset int[] := '{}'; wed date; sat date; sup date;
  liga jsonb := '[]'; cdb jsonb := '[]'; cont jsonb := '[]'; contf date;
begin
  nl := greatest(p_rounds, 0) - mw;
  if p_super then
    sup := mon + 6;
    if sup < p_start then sup := sup + 7; end if;
    mon := sup + 1;                       -- a liga começa na semana seguinte à Supercopa
  elsif mon + 5 < p_start then
    mon := mon + 7;
  end if;
  -- rodadas da liga no meio de semana, espalhadas pela temporada (nunca na 1ª semana)
  for i in 1 .. mw loop midset := midset || greatest(1, round(i * nl::numeric / (mw + 1))::int); end loop;
  loop
    wed := mon + wk * 7 + 2; sat := wed + 3;
    if wed >= p_start and (sup is null or wed >= sup + 3) and not (is_holiday(wed - 1) and is_holiday(wed) and is_holiday(wed + 1))
       and not (to_char(wed, 'MM-DD') between '12-23' and '12-31' or to_char(wed, 'MM-DD') <= '01-02') then
      if wk = any(midset) and dmid < mw then
        liga := liga || jsonb_build_object('d', wed, 'mid', true); dmid := dmid + 1;
      elsif si <= array_length(seq, 1) and seq[si] = 'cdb' then cdb := cdb || to_jsonb(wed); si := si + 1;
      elsif si <= array_length(seq, 1) and seq[si] = 'cont' then cont := cont || to_jsonb(wed); si := si + 1;
      end if;
    end if;
    if wkd < nl then
      liga := liga || jsonb_build_object('d', sat, 'mid', false); wkd := wkd + 1;
    elsif si <= array_length(seq, 1) and seq[si] = 'contf' then
      contf := sat; si := si + 1;         -- final continental num sábado, depois que a liga acabou
    end if;
    exit when (wkd >= nl and dmid >= mw and si > array_length(seq, 1)) or wk > 80;
    wk := wk + 1;
  end loop;
  return jsonb_build_object('liga', liga, 'cdb', cdb, 'cont', cont, 'contf', contf, 'super', sup);
end $$;

-- coloca as rodadas da liga nas datas do plano (sábado/domingo; meio de semana quarta/quinta com descanso)
create or replace function schedule_league_rounds(p_season uuid, p_rounds int[], p_slots jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare i int; sl jsonb; d date; m matches; n int := least(coalesce(array_length(p_rounds, 1), 0), jsonb_array_length(p_slots));
begin
  update matches set scheduled_at = null where season_id = p_season and stage is null and status = 'agendada' and round = any(p_rounds);
  for i in 1 .. n loop
    sl := p_slots->(i - 1); d := (sl->>'d')::date;
    if not (sl->>'mid')::boolean then
      for m in select * from matches where season_id = p_season and stage is null and status = 'agendada' and round = p_rounds[i] loop
        update matches set scheduled_at = kick_time(case when is_holiday(d + 1) then d when is_holiday(d) then d + 1
                                                         when random() < 0.55 then d + 1 else d end) where id = m.id;
      end loop;
    end if;
  end loop;
  for i in 1 .. n loop
    sl := p_slots->(i - 1); d := (sl->>'d')::date;
    if (sl->>'mid')::boolean then
      for m in select * from matches where season_id = p_season and stage is null and status = 'agendada' and round = p_rounds[i] loop
        update matches set scheduled_at = kick_time(pick_day(m.home_club_id, m.away_club_id, array[d, d + 1], m.id)) where id = m.id;
      end loop;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------ clubes de fora
create or replace function ensure_continental_clubs(p_world uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record; p record; cid uuid; made int := 0; f text; l text;
  fn text[] := array['Matías','Facundo','Nicolás','Santiago','Agustín','Franco','Joaquín','Tomás','Lautaro','Gonzalo','Ezequiel',
    'Maximiliano','Federico','Rodrigo','Diego','Juan','Sebastián','Cristian','Brian','Kevin','Luciano','Emiliano','Ignacio','Germán',
    'Leandro','Alexis','Valentín','Mauricio','Jhon','Andrés','Camilo','Felipe','Esteban','Óscar','Washington','Gastón','Carlos','Luis','Darwin','Yeferson'];
  ln text[] := array['González','Rodríguez','Fernández','López','Martínez','Pérez','García','Sánchez','Romero','Sosa','Torres','Álvarez',
    'Ruiz','Ramírez','Flores','Acosta','Benítez','Medina','Herrera','Suárez','Aguirre','Giménez','Gutiérrez','Pereyra','Molina','Castro',
    'Ortiz','Núñez','Rojas','Cabrera','Ríos','Vargas','Morales','Cardozo','Valdez','Espinoza','Paredes','Villalba','Zapata','Arias'];
begin
  if (select count(*) from clubs where world_id = p_world and continental) >= 20 then return 0; end if;
  for r in select * from (values
    ('Club Atlético River Plate','River Plate','RIV','Argentina','Buenos Aires','Monumental','#ffffff','#e30613',84),
    ('Club Atlético Boca Juniors','Boca Juniors','BOC','Argentina','Buenos Aires','La Bombonera','#0033a0','#ffd100',84),
    ('Racing Club','Racing','RAC','Argentina','Avellaneda','El Cilindro','#6cace4','#ffffff',78),
    ('Estudiantes de La Plata','Estudiantes','EST','Argentina','La Plata','UNO','#e30613','#ffffff',77),
    ('Club Atlético Peñarol','Peñarol','PEN','Uruguai','Montevidéu','Campeón del Siglo','#ffd100','#000000',76),
    ('Club Nacional de Football','Nacional','NAC','Uruguai','Montevidéu','Gran Parque Central','#ffffff','#0033a0',76),
    ('Atlético Nacional','Atl. Nacional','ATN','Colômbia','Medellín','Atanasio Girardot','#00843d','#ffffff',76),
    ('Liga Deportiva Universitaria','LDU Quito','LDU','Equador','Quito','Rodrigo Paz Delgado','#ffffff','#0033a0',75),
    ('Independiente del Valle','Ind. del Valle','IDV','Equador','Sangolquí','Banco Guayaquil','#0a1f44','#e30613',77),
    ('Club Social y Deportivo Colo-Colo','Colo-Colo','COL','Chile','Santiago','Monumental David Arellano','#ffffff','#000000',75),
    ('Club Atlético Independiente','Independiente','IND','Argentina','Avellaneda','Libertadores de América','#e30613','#ffffff',74),
    ('Club Atlético San Lorenzo','San Lorenzo','SLO','Argentina','Buenos Aires','Nuevo Gasómetro','#002b7f','#e30613',73),
    ('Club Atlético Vélez Sarsfield','Vélez','VEL','Argentina','Buenos Aires','José Amalfitani','#ffffff','#0033a0',74),
    ('Club Atlético Talleres','Talleres','TAL','Argentina','Córdoba','Mario Kempes','#002b7f','#ffffff',73),
    ('Club Olimpia','Olimpia','OLI','Paraguai','Assunção','Defensores del Chaco','#ffffff','#000000',72),
    ('Club Cerro Porteño','Cerro Porteño','CCP','Paraguai','Assunção','La Nueva Olla','#0033a0','#e30613',72),
    ('Club Universidad de Chile','U. de Chile','UCH','Chile','Santiago','Nacional','#0033a0','#e30613',71),
    ('Millonarios FC','Millonarios','MIL','Colômbia','Bogotá','El Campín','#0033a0','#ffffff',71),
    ('Barcelona Sporting Club','Barcelona SC','BSC','Equador','Guayaquil','Monumental Isidro Romero','#ffd100','#000000',71),
    ('Club Alianza Lima','Alianza Lima','ALI','Peru','Lima','Alejandro Villanueva','#0033a0','#ffffff',69)
  ) v(name, short, tag, country, city, stadium, c1, c2, rep) loop
    if exists (select 1 from clubs where world_id = p_world and continental and short_name = r.short) then continue; end if;
    insert into clubs (world_id, division_id, status, kind, name, short_name, tag, city, country, stadium, colors, budget, fans, reputation, continental)
    values (p_world, null, 'ativo', 'real', r.name, r.short, r.tag, r.city, r.country, r.stadium,
            jsonb_build_object('primary', r.c1, 'secondary', r.c2, 'accent', r.c2), 15000000 + r.rep * 300000, r.rep * 9000, r.rep, true)
    returning id into cid;
    perform default_kits(cid);
    perform fill_squad_with_npcs(cid, r.rep - 18, r.rep - 2);
    for p in select id from players where club_id = cid loop
      f := pick(fn); l := pick(ln);
      update players set first_name = f, last_name = l, nationality = r.country,
             nickname = case when random() < .5 then f else f || ' ' || left(l, 1) || '.' end
       where id = p.id;
    end loop;
    perform gen_coach(p_world, cid, r.rep);
    made := made + 1;
  end loop;
  return made;
end $$;

-- ------------------------------------------------------------ quem se classifica
-- ordem dos clubes de uma série: posição na temporada anterior (quem caiu vem antes), depois reputação
create or replace function div_order(p_season uuid, p_div uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  with s as (select * from seasons where id = p_season),
  prev as (select ps.id from seasons ps, s where ps.world_id = s.world_id and ps.number = s.number - 1),
  pos as (
    select e.club_id, d.tier,
           row_number() over (partition by e.competition_id order by e.points desc, e.goals_for - e.goals_against desc, e.goals_for desc) pos
      from competition_entries e join competitions c on c.id = e.competition_id and c.kind = 'liga'
      join divisions d on d.id = c.division_id
     where c.season_id = (select id from prev))
  select array_agg(c.id order by pos.tier nulls last, pos.pos nulls last, c.reputation desc, c.id)
    from clubs c left join pos on pos.club_id = c.id
   where c.division_id = p_div and c.status = 'ativo'
$$;

create or replace function shuffled(p uuid[]) returns uuid[] language sql volatile as $$
  select coalesce(array_agg(x order by random()), '{}') from unnest(p) x
$$;

create or replace function stage_name(p_k text) returns text language sql immutable as $$
  select case p_k when 'grupos' then 'Fase de grupos' when 'r32' then '1ª fase' when 'r16' then 'Oitavas de final'
                  when 'qf' then 'Quartas de final' when 'sf' then 'Semifinal' when 'f' then 'Final' else p_k end
$$;

-- um confronto: ida na casa de p_a, volta (se tiver) na casa de p_b. p_d = quarta da semana (ter/qua/qui)
create or replace function cup_tie(p_comp uuid, p_round int, p_stage text, p_tie int, p_a uuid, p_b uuid,
                                   p_d1 date, p_d2 date, p_exact boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare c competitions; d date;
begin
  select * into c from competitions where id = p_comp;
  d := case when p_exact then p_d1 else pick_day(p_a, p_b, array[p_d1 - 1, p_d1, p_d1 + 1]) end;
  insert into matches (world_id, season_id, competition_id, round, stage, leg, tie, home_club_id, away_club_id, scheduled_at)
  values (c.world_id, c.season_id, c.id, p_round, p_stage, case when p_d2 is null then null else 1 end, p_tie, p_a, p_b, kick_time(d));
  if p_d2 is not null then
    d := pick_day(p_a, p_b, array[p_d2 - 1, p_d2, p_d2 + 1]);
    insert into matches (world_id, season_id, competition_id, round, stage, leg, tie, home_club_id, away_club_id, scheduled_at)
    values (c.world_id, c.season_id, c.id, p_round, p_stage, 2, p_tie, p_b, p_a, kick_time(d));
  end if;
end $$;

-- quem passou num confronto (null = ainda não acabou)
create or replace function cup_tie_winner(p_comp uuid, p_stage text, p_tie int) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare a uuid; b uuid; ag int := 0; bg int := 0; r matches; dec matches;
begin
  for r in select * from matches where competition_id = p_comp and stage = p_stage and tie = p_tie order by coalesce(leg, 1) loop
    if a is null then a := r.home_club_id; b := r.away_club_id; end if;
    if r.status <> 'encerrada' then return null; end if;
    ag := ag + case when r.home_club_id = a then r.home_goals else r.away_goals end;
    bg := bg + case when r.home_club_id = b then r.home_goals else r.away_goals end;
    dec := r;
  end loop;
  if a is null then return null; end if;
  if ag <> bg then return case when ag > bg then a else b end; end if;
  if dec.pens_home is null then return null; end if;
  return case when dec.pens_home > dec.pens_away then dec.home_club_id else dec.away_club_id end;
end $$;

-- Libertadores / Sul-Americana: 16 clubes, 4 grupos de 4 (países separados quando dá)
create or replace function cont_setup(p_season uuid, p_name text, p_short text, p_key text, p_parts uuid[], p_dates jsonb, p_final date) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s seasons; cid uuid; pots uuid[]; best uuid[]; try uuid[]; bc int := 999; cc int; t int; g int; i int; k int;
  grp text; mem uuid[]; dts date[]; fin date;
  pairs int[] := array[1,2, 3,4,  3,1, 2,4,  1,4, 2,3,  2,1, 4,3,  1,3, 4,2,  4,1, 3,2];
begin
  if coalesce(array_length(p_parts, 1), 0) < 16 or jsonb_array_length(p_dates) < 10 then return null; end if;
  select * into s from seasons where id = p_season;
  select array_agg(x::date order by o) into dts from jsonb_array_elements_text(p_dates) with ordinality j(x, o);
  fin := coalesce(p_final, dts[10] + 10);
  select array_agg(id order by reputation desc, random()) into pots from clubs where id = any(p_parts[1:16]);
  -- sorteio dos grupos por potes (4 potes de 4); fica o sorteio com menos clubes do mesmo país juntos
  for t in 1 .. 40 loop
    try := shuffled(pots[1:4]) || shuffled(pots[5:8]) || shuffled(pots[9:12]) || shuffled(pots[13:16]);
    select count(*) into cc from generate_series(0, 3) gg, generate_series(0, 3) a, generate_series(0, 3) b, clubs ca, clubs cb
     where a < b and ca.id = try[1 + a * 4 + gg] and cb.id = try[1 + b * 4 + gg] and ca.country = cb.country;
    if cc < bc then bc := cc; best := try; end if;
    exit when bc = 0;
  end loop;
  insert into competitions (world_id, season_id, kind, name, short, status, format)
  values (s.world_id, s.id, 'internacional', p_name, p_short, 'andamento', jsonb_build_object('type', 'continental', 'key', p_key, 'stages', jsonb_build_array(
    jsonb_build_object('k', 'grupos', 'n', 'Fase de grupos', 'legs', 2, 'd', to_jsonb(dts[1:6])),
    jsonb_build_object('k', 'qf', 'n', 'Quartas de final', 'legs', 2, 'd', to_jsonb(dts[7:8])),
    jsonb_build_object('k', 'sf', 'n', 'Semifinal', 'legs', 2, 'd', to_jsonb(dts[9:10])),
    jsonb_build_object('k', 'f', 'n', 'Final', 'legs', 1, 'd', jsonb_build_array(fin))))) returning id into cid;
  for g in 0 .. 3 loop
    grp := chr(65 + g);
    mem := array[best[1 + g], best[5 + g], best[9 + g], best[13 + g]];
    insert into competition_entries (competition_id, club_id, grp) select cid, x, grp from unnest(mem) x;
    for k in 0 .. 5 loop                -- 6 rodadas, 2 jogos por rodada
      for i in 0 .. 1 loop
        insert into matches (world_id, season_id, competition_id, round, stage, grp, home_club_id, away_club_id, scheduled_at)
        values (s.world_id, s.id, cid, k + 1, 'grupos', grp, mem[pairs[k * 4 + i * 2 + 1]], mem[pairs[k * 4 + i * 2 + 2]],
                kick_time(pick_day(mem[pairs[k * 4 + i * 2 + 1]], mem[pairs[k * 4 + i * 2 + 2]], array[dts[k + 1] - 1, dts[k + 1], dts[k + 1] + 1])));
      end loop;
    end loop;
  end loop;
  return cid;
end $$;

-- monta as copas da temporada
create or replace function setup_cups(p_season uuid, p_plan jsonb, p_super boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  s seasons; w uuid; yr int; d record; ids uuid[] := '{}'; n int; cid uuid; i int; keys text[]; stg jsonb := '[]';
  top uuid[]; low uuid[]; aord uuid[]; frg uuid[]; prev uuid; champ uuid; other uuid; sup date;
  cdbd jsonb := coalesce(p_plan->'cdb', '[]');
begin
  select * into s from seasons where id = p_season; w := s.world_id; yr := s.year;
  if exists (select 1 from competitions where season_id = s.id and kind in ('copa', 'internacional', 'supercopa')) then return; end if;
  perform ensure_continental_clubs(w);

  -- COPA DO BRASIL
  for d in select id, code from divisions where world_id = w order by tier loop
    ids := ids || coalesce((div_order(s.id, d.id))[1:case d.code when 'A' then 99 when 'B' then 9 when 'C' then 5 else 3 end], '{}');
  end loop;
  n := coalesce(array_length(ids, 1), 0);
  n := case when n >= 32 then 32 when n >= 16 then 16 else 0 end;
  if n > 0 and jsonb_array_length(cdbd) >= (case n when 32 then 10 else 8 end) then
    ids := ids[1:n];
    keys := case n when 32 then array['r32','r16','qf','sf','f'] else array['r16','qf','sf','f'] end;
    for i in 1 .. array_length(keys, 1) loop
      stg := stg || jsonb_build_object('k', keys[i], 'n', stage_name(keys[i]), 'legs', 2,
                                       'd', jsonb_build_array(cdbd->>((i - 1) * 2), cdbd->>((i - 1) * 2 + 1)));
    end loop;
    insert into competitions (world_id, season_id, kind, name, short, status, format)
    values (w, s.id, 'copa', 'Copa do Brasil ' || yr, 'Copa do Brasil', 'andamento', jsonb_build_object('type', 'copa', 'stages', stg))
    returning id into cid;
    insert into competition_entries (competition_id, club_id) select cid, x from unnest(ids) x;
    -- 1ª fase: os de cima contra os de baixo; o time menor joga a ida em casa
    top := shuffled(ids[1:n / 2]); low := shuffled(ids[n / 2 + 1:n]);
    for i in 1 .. n / 2 loop
      perform cup_tie(cid, 1, keys[1], i, low[i], top[i], (cdbd->>0)::date, (cdbd->>1)::date);
    end loop;
  end if;

  -- LIBERTADORES e SUL-AMERICANA
  select division_order into aord from (select div_order(s.id, dv.id) division_order from divisions dv where dv.world_id = w and dv.tier = 1) x;
  select array_agg(id order by reputation desc, random()) into frg from clubs where world_id = w and continental and status = 'ativo';
  if coalesce(array_length(aord, 1), 0) >= 12 and coalesce(array_length(frg, 1), 0) >= 20 then
    perform cont_setup(s.id, 'Libertadores ' || yr, 'Libertadores', 'liberta', aord[1:6] || frg[1:10], coalesce(p_plan->'cont', '[]'), (p_plan->>'contf')::date);
    perform cont_setup(s.id, 'Sul-Americana ' || yr, 'Sul-Americana', 'sula', aord[7:12] || frg[11:20], coalesce(p_plan->'cont', '[]'), (p_plan->>'contf')::date);
  end if;

  -- SUPERCOPA: campeão da Série A x campeão da Copa do Brasil da temporada passada
  sup := (p_plan->>'super')::date;
  if p_super and sup is not null then
    select id into prev from seasons where world_id = w and number = s.number - 1;
    select t.club_id into champ from trophies t join competitions c on c.id = t.competition_id join divisions dv on dv.id = c.division_id
     where t.season_id = prev and c.kind = 'liga' and dv.tier = 1 limit 1;
    select t.club_id into other from trophies t join competitions c on c.id = t.competition_id where t.season_id = prev and c.kind = 'copa' limit 1;
    if other is null or other = champ then
      select e.club_id into other from competition_entries e join competitions c on c.id = e.competition_id join divisions dv on dv.id = c.division_id
       where c.season_id = prev and c.kind = 'liga' and dv.tier = 1 and e.club_id <> champ
       order by e.points desc, e.goals_for - e.goals_against desc, e.goals_for desc limit 1;
    end if;
    if champ is not null and other is not null then
      insert into competitions (world_id, season_id, kind, name, short, status, format)
      values (w, s.id, 'supercopa', 'Supercopa do Brasil ' || yr, 'Supercopa', 'andamento',
              jsonb_build_object('type', 'super', 'stages', jsonb_build_array(jsonb_build_object('k', 'f', 'n', 'Final', 'legs', 1, 'd', jsonb_build_array(sup)))))
      returning id into cid;
      insert into competition_entries (competition_id, club_id) values (cid, champ), (cid, other);
      perform cup_tie(cid, 1, 'f', 1, champ, other, sup, null, true);
    end if;
  end if;
end $$;

-- ------------------------------------------------------------ depois de cada jogo de copa
create or replace function cup_progress(p_match uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m matches; c competitions; stg jsonb; si int; nst jsonb; g text; i int; j int; t int; n int; legs int;
  a uuid; b uuid; ag int := 0; bg int := 0; r matches; win uuid; lose uuid; wins uuid[]; tmp uuid[];
  firsts uuid[] := '{}'; seconds uuid[] := '{}'; p numeric; wp int; lp int; mins int; order4 int[] := array[1, 3, 2, 4];
  hn text; an text; d1 date; d2 date;
begin
  select * into m from matches where id = p_match;
  if m.stage is null or m.competition_id is null then return; end if;
  select * into c from competitions where id = m.competition_id for update;
  stg := c.format->'stages';
  select (o - 1)::int into si from jsonb_array_elements(stg) with ordinality x(v, o) where v->>'k' = m.stage;
  if si is null then return; end if;
  select coalesce((settings->>'match_minutes')::int, 40) into mins from worlds where id = m.world_id;

  -- fase de grupos: quando o último jogo acaba, 1º e 2º de cada grupo vão para as quartas
  if m.stage = 'grupos' then
    if exists (select 1 from matches where competition_id = c.id and stage = 'grupos' and status <> 'encerrada')
       or exists (select 1 from matches where competition_id = c.id and stage <> 'grupos') then return; end if;
    for g in select distinct e.grp from competition_entries e where e.competition_id = c.id and e.grp is not null order by 1 loop
      select array_agg(club_id order by points desc, goals_for - goals_against desc, goals_for desc, random()) into tmp
        from competition_entries where competition_id = c.id and grp = g;
      firsts := firsts || tmp[1]; seconds := seconds || tmp[2];
      update competition_entries set out_at = 'grupos' where competition_id = c.id and club_id = any(tmp[3:4]);
    end loop;
    nst := stg->(si + 1);
    -- A1 x B2, C1 x D2, B1 x A2, D1 x C2 (o 1º do grupo decide em casa); semis: 1x2 e 3x4
    for j in 1 .. least(4, coalesce(array_length(firsts, 1), 0)) loop
      i := order4[j];
      perform cup_tie(c.id, si + 2, nst->>'k', j, seconds[case when i % 2 = 1 then i + 1 else i - 1 end], firsts[i],
                      (nst->'d'->>0)::date, (nst->'d'->>1)::date);
    end loop;
    insert into news (world_id, kind, title, body)
    values (c.world_id, 'noticia', c.short || ': definidos os classificados',
            'Acabou a fase de grupos. Os 8 classificados já conhecem os adversários das quartas de final.');
    return;
  end if;

  if m.leg = 1 then return; end if;     -- confronto só se decide na volta
  for r in select * from matches where competition_id = c.id and stage = m.stage and tie = m.tie order by coalesce(leg, 1) loop
    if a is null then a := r.home_club_id; b := r.away_club_id; end if;
    ag := ag + case when r.home_club_id = a then r.home_goals else r.away_goals end;
    bg := bg + case when r.home_club_id = b then r.home_goals else r.away_goals end;
  end loop;
  select short_name into hn from clubs where id = m.home_club_id;
  select short_name into an from clubs where id = m.away_club_id;
  if ag = bg and m.pens_home is null then
    -- pênaltis: o mais forte tem um pouco mais de chance
    select 0.5 + (ca.reputation - cb.reputation) / 250.0 into p from clubs ca, clubs cb where ca.id = m.home_club_id and cb.id = m.away_club_id;
    p := least(0.7, greatest(0.3, coalesce(p, 0.5)));
    wp := 4 + (random() < 0.4)::int; lp := wp - 1 - (random() < 0.35)::int;
    if random() < p then update matches set pens_home = wp, pens_away = lp where id = m.id;
    else update matches set pens_home = lp, pens_away = wp where id = m.id; end if;
    select * into m from matches where id = m.id;
    perform lance_event(m.id, mins, 'apito', null, null, null,
      'Pênaltis: ' || hn || ' ' || m.pens_home || ' x ' || m.pens_away || ' ' || an || '. ' ||
      case when m.pens_home > m.pens_away then hn else an end || ' passa!');
  end if;
  win := cup_tie_winner(c.id, m.stage, m.tie);
  if win is null then return; end if;
  lose := case when win = a then b else a end;
  update competition_entries set out_at = m.stage where competition_id = c.id and club_id = lose;
  insert into news (world_id, club_id, kind, title, body)
  select c.world_id, x.id, 'noticia',
         case when x.id = win then x.short_name || ' avança na ' || c.short else x.short_name || ' está fora da ' || c.short end,
         stage_name(m.stage) || ' da ' || c.name || case when m.leg = 2 then ' (placar somado ' || greatest(ag, bg) || ' x ' || least(ag, bg) || ')' else '' end || '.'
    from clubs x where x.id in (win, lose) and x.kind = 'usuario';

  -- a fase acabou?
  if exists (select 1 from matches where competition_id = c.id and stage = m.stage and status <> 'encerrada') then return; end if;
  select max(tie) into n from matches where competition_id = c.id and stage = m.stage;
  wins := array(select cup_tie_winner(c.id, m.stage, gs.k) from generate_series(1, n) gs(k) order by gs.k);
  if array_position(wins, null) is not null then return; end if;
  nst := stg->(si + 1);
  if nst is null then
    -- final: campeão!
    insert into trophies (world_id, season_id, competition_id, club_id, title) values (c.world_id, c.season_id, c.id, win, c.name);
    insert into news (world_id, club_id, kind, title, body)
    select c.world_id, win, 'premio', name || ' é campeão da ' || c.short || '!', 'Título da ' || c.name || '.' from clubs where id = win;
    perform log_history(win, null, 'titulo', (select name from clubs where id = win) || ' conquistou a ' || c.name);
    update competitions set status = 'encerrada' where id = c.id;
    return;
  end if;
  if exists (select 1 from matches where competition_id = c.id and stage = nst->>'k') then return; end if;
  if c.format->>'type' = 'copa' then wins := shuffled(wins); end if;   -- Copa do Brasil: sorteio a cada fase
  legs := coalesce((nst->>'legs')::int, 2);
  d1 := (nst->'d'->>0)::date; d2 := case when legs = 2 then (nst->'d'->>1)::date end;
  for i in 1 .. array_length(wins, 1) / 2 loop
    a := wins[2 * i - 1]; b := wins[2 * i];
    -- o de mais reputação decide em casa (na final única, joga em casa)
    if (select reputation from clubs where id = a) > (select reputation from clubs where id = b) then
      if legs = 2 then tmp := array[a]; a := b; b := tmp[1]; end if;
    elsif legs = 1 then tmp := array[a]; a := b; b := tmp[1];
    end if;
    perform cup_tie(c.id, si + 2, nst->>'k', i, a, b, d1, d2, legs = 1);
  end loop;
end $$;
-- ------------------------------------------------------------ partida: copas no clima certo e na tabela certa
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
    if ck = 'liga' then
      select max(round) into maxr from matches where competition_id = m.competition_id;
      if m.round = maxr then atmo := 'final'; end if;    -- última rodada da liga: clima de decisão
    elsif m.stage = 'f' and m.leg is null then imp := 'final'; atmo := 'final'; trophy := true;   -- final única
    elsif m.stage in ('f', 'sf') then atmo := 'final';  -- decisão de ida e volta: estádio de final
    end if;
  end if;
  if derby and atmo = 'liga' then atmo := 'final'; end if;  -- clássico dos amigos: estádio de decisão
  -- horário: jogo de quarta é à noite, de domingo à tarde (ou a hora marcada, se fugir disso)
  hr := extract(hour from coalesce(m.scheduled_at, now()) at time zone 'America/Sao_Paulo');
  dow := extract(dow from coalesce(m.scheduled_at, now()) at time zone 'America/Sao_Paulo');
  tod := case when hr >= 18 then 'noite' when hr < 13 then 'dia' when dow = 3 then 'noite' else 'tarde' end;
  -- emissora: jogo grande na Cazé TV, Série A/B no ge, o resto na ESPN
  tv := case when imp <> 'liga' or atmo = 'final' or ck in ('copa', 'internacional', 'supercopa') then 'cazetv' when serie in ('A', 'B') then 'ge' else 'espn' end;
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

  -- tabela: liga e fase de grupos (mata-mata não soma pontos)
  if m.competition_id is not null and coalesce(m.stage, 'grupos') = 'grupos' then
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

  perform cup_progress(m.id);   -- copa: pênaltis, quem passa, próxima fase, campeão

  select count(*) into left_n from matches where season_id = m.season_id and status <> 'encerrada';
  if left_n = 0 and m.season_id is not null then perform end_season(m.season_id); end if;
end $$;
-- ------------------------------------------------------------ calendário: passar os dias
-- tem jogo pendente com gente de verdade até esse dia?
create or replace function human_match_due(p_world uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from matches m where m.season_id = (select current_season_id from worlds where id = p_world)
                   and m.status = 'agendada' and match_day(m.scheduled_at) <= p_day and match_has_humans(m))
$$;

-- jogos só da IA até esse dia: simula na hora
create or replace function sim_day_ai(p_world uuid, p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare m matches; n int := 0;
begin
  for m in select * from matches where season_id = (select current_season_id from worlds where id = p_world)
              and status = 'agendada' and match_day(scheduled_at) <= p_day order by scheduled_at for update skip locked loop
    if not match_has_humans(m) then perform sim_match_full(m.id); n := n + 1; end if;
  end loop;
  return n;
end $$;

create or replace function game_calendar() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w worlds; me players; nx matches; today int; live int; s seasons; co jsonb; cp competitions;
begin
  select * into w from worlds where id = current_world_id();
  select * into s from seasons where id = w.current_season_id;
  select * into me from players where id = my_player_id();
  select count(*) into today from matches where season_id = w.current_season_id and status = 'agendada' and match_day(scheduled_at) <= w.game_date;
  select count(*) into live from matches where world_id = w.id and status = 'ao_vivo';
  if me.club_id is not null then
    select * into nx from matches where season_id = w.current_season_id and status in ('agendada','ao_vivo')
       and (home_club_id = me.club_id or away_club_id = me.club_id) order by scheduled_at limit 1;
    select * into cp from competitions where id = nx.competition_id;
  end if;
  co := world_coaches(w.id);
  return jsonb_build_object(
    'date', w.game_date, 'dow', extract(dow from w.game_date)::int,
    'season_status', s.status, 'season_year', s.year,
    'round_today', today, 'live', live,
    'my_live', (select id from matches where world_id = w.id and status = 'ao_vivo' and me.club_id in (home_club_id, away_club_id) limit 1),
    'my_lobby', exists (select 1 from matches where world_id = w.id and status = 'ao_vivo' and lobby_at is not null and me.club_id in (home_club_id, away_club_id)),
    'can_run', can_run_calendar(),
    'coaches', (select coalesce(jsonb_agg(x->>'name'), '[]') from jsonb_array_elements(co) x),
    'next', case when nx.id is null then null else jsonb_build_object('id', nx.id, 'round', nx.round, 'date', match_day(nx.scheduled_at),
             'days', match_day(nx.scheduled_at) - w.game_date, 'home', nx.home_club_id, 'away', nx.away_club_id, 'status', nx.status,
             'at', nx.scheduled_at, 'stage', nx.stage, 'leg', nx.leg, 'comp', coalesce(cp.short, cp.name), 'kind', cp.kind,
             'opp', case when nx.home_club_id = me.club_id then nx.away_club_id else nx.home_club_id end,
             'is_home', nx.home_club_id = me.club_id) end,
    'next_round_date', (select min(match_day(scheduled_at)) from matches where season_id = w.current_season_id and status = 'agendada')
  );
end $$;

create or replace function advance_days(p_days int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w worlds; n int := 0; i int; sims int := 0;
begin
  if my_player_id() is null then raise exception 'Crie seu personagem primeiro'; end if;
  if not can_run_calendar() then raise exception 'Só o técnico passa os dias.'; end if;
  select * into w from worlds where id = current_world_id() for update;
  if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
    raise exception 'Tem jogo rolando agora. Espere a rodada terminar.';
  end if;
  for i in 1 .. greatest(1, least(coalesce(p_days, 1), 14)) loop
    -- dia de jogo com amigos: para aqui; os jogos só da IA do dia acontecem sozinhos
    if human_match_due(w.id, w.game_date) then exit; end if;
    sims := sims + sim_day_ai(w.id, w.game_date);
    w.game_date := w.game_date + 1; n := n + 1;
    update worlds set game_date = w.game_date where id = w.id;
    insert into day_news (player_id, day, kind, title, body)
      select id, w.game_date, 'lesao', 'Liberado pelo departamento médico', 'Você está recuperado e pode voltar a jogar.'
        from players where world_id = w.id and user_id is not null and injured_until is not null and injured_until - 1 <= current_date;
    perform daily_tick(w.id);
    perform reveal_nights(w.id, w.game_date);
  end loop;
  if n = 0 then raise exception 'Hoje é dia de jogo: comece a rodada primeiro.'; end if;
  -- chegou num dia só com jogos dos outros: eles já acontecem
  if not human_match_due(w.id, w.game_date) then sims := sims + sim_day_ai(w.id, w.game_date); end if;
  return game_calendar() || jsonb_build_object('passed', n, 'simulated', sims);
end $$;

-- ------------------------------------------------------------ nova temporada: tabela + copas no calendário
create or replace function start_season() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  w worlds; s seasons; comp record; ids uuid[]; n int; rounds int; maxrounds int := 0; r int; i int; a uuid; b uuid; tmp uuid[];
  total int := 0; plan jsonb; first date;
begin
  if not is_admin() then raise exception 'Só o administrador do mundo inicia a temporada'; end if;
  select * into w from worlds where id = current_world_id();
  select * into s from seasons where id = w.current_season_id for update;
  if s.status <> 'pre' then raise exception 'A temporada já começou'; end if;

  for comp in select c.* from competitions c where c.season_id = s.id and c.kind = 'liga' loop
    select array_agg(e.club_id order by random()) into ids
      from competition_entries e join clubs cl on cl.id = e.club_id where e.competition_id = comp.id and cl.status = 'ativo';
    n := coalesce(array_length(ids, 1), 0);
    if n < 2 then continue; end if;
    if n % 2 = 1 then ids := ids || null::uuid; n := n + 1; end if;   -- folga
    rounds := n - 1;
    maxrounds := greatest(maxrounds, rounds * 2);
    for r in 0 .. rounds - 1 loop
      for i in 0 .. n / 2 - 1 loop
        a := ids[1 + i]; b := ids[n - i];
        if a is not null and b is not null then
          if (r + i) % 2 = 1 then tmp := array[a]; a := b; b := tmp[1]; end if;
          insert into matches (world_id, season_id, competition_id, round, home_club_id, away_club_id)
          values (w.id, s.id, comp.id, r + 1, a, b), (w.id, s.id, comp.id, r + 1 + rounds, b, a);
          total := total + 2;
        end if;
      end loop;
      ids := array[ids[1]] || ids[n] || ids[2:n - 1];   -- método do círculo (o 1º fica fixo)
    end loop;
    perform rebalance_home(comp.id);
    update competitions set status = 'andamento' where id = comp.id;
  end loop;

  plan := season_plan(sp_today() + 1, maxrounds, true);
  perform schedule_league_rounds(s.id, array(select generate_series(1, maxrounds)), plan->'liga');
  perform setup_cups(s.id, plan, true);
  select min(match_day(scheduled_at)) into first from matches where season_id = s.id;
  total := (select count(*) from matches where season_id = s.id);

  update seasons set status = 'andamento', starts_at = first where id = s.id;
  insert into news (world_id, kind, title, body)
  values (w.id, 'noticia', 'A bola vai rolar! Temporada ' || s.year || ' começa',
          'A tabela foi sorteada: ' || total || ' jogos entre séries, Copa do Brasil, Libertadores, Sul-Americana e Supercopa. '
          || 'O primeiro jogo é ' || to_char(first, 'DD/MM') || '.');
  perform log_history(null, null, 'temporada_inicio', 'Começou a temporada ' || s.year, jsonb_build_object('jogos', total));
  perform set_season_goals(s.id);
  return jsonb_build_object('matches', total, 'first', first);
end $$;


-- ------------------------------------------------------------ save novo: temporada começa em janeiro
create or replace function create_save(p_name text, p_year int default 2027) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w uuid; n int; nm text := nullif(trim(p_name), '');
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select count(*) into n from (select world_id from players where user_id = auth.uid() union select id from worlds where owner_id = auth.uid()
                               and not exists (select 1 from players p where p.world_id = worlds.id and p.user_id is not null and p.user_id <> auth.uid())) x;
  if n >= 5 then raise exception 'Você já tem 5 saves. Apague um para começar outro.'; end if;
  if exists (select 1 from worlds where owner_id = auth.uid() and created_at > now() - interval '30 seconds') then raise exception 'Espere um pouco antes de criar outro save'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if char_length(coalesce(nm, '')) > 40 then raise exception 'Nome até 40 letras'; end if;
  w := seed_world(coalesce(nm, 'Save ' || (n + 1)), p_year, auth.uid());
  -- todo save novo começa em 1º de janeiro do ano da temporada (a tabela é montada a partir daí)
  update worlds set invite_code = save_code(), game_date = make_date(p_year, 1, 1) where id = w;
  insert into account_state (user_id, active_world) values (auth.uid(), w)
  on conflict (user_id) do update set active_world = excluded.active_world, updated_at = now();
  insert into save_visits (user_id, world_id) values (auth.uid(), w) on conflict do nothing;
  perform start_season();
  return jsonb_build_object('world', w, 'code', (select invite_code from worlds where id = w));
end $$;

-- ------------------------------------------------------------ temporadas em andamento: remarca o que falta e põe as copas
do $$
declare w worlds; s seasons; rr int[]; plan jsonb;
begin
  for w in select * from worlds where current_season_id is not null loop
    select * into s from seasons where id = w.current_season_id;
    if s.status <> 'andamento' then continue; end if;
    if exists (select 1 from matches where season_id = s.id and status = 'ao_vivo') then continue; end if;
    select array_agg(distinct round order by round) into rr from matches where season_id = s.id and stage is null and status = 'agendada';
    if rr is null then continue; end if;
    plan := season_plan(w.game_date + 1, array_length(rr, 1), false);
    perform schedule_league_rounds(s.id, rr, plan->'liga');
    perform setup_cups(s.id, plan, false);
    insert into news (world_id, kind, title, body)
    values (w.id, 'noticia', 'Calendário novo: começam as copas!',
            'A CBF refez o calendário: a Série joga no fim de semana e as copas no meio de semana. '
            || 'Copa do Brasil, Libertadores e Sul-Americana já têm jogos marcados.');
  end loop;
end $$;

do $$
declare f text;
begin
  foreach f in array array['kick_time(date)','is_holiday(date)','pick_day(uuid,uuid,date[],uuid)','season_plan(date,integer,boolean)',
    'schedule_league_rounds(uuid,integer[],jsonb)','ensure_continental_clubs(uuid)','div_order(uuid,uuid)','shuffled(uuid[])',
    'cup_tie(uuid,integer,text,integer,uuid,uuid,date,date,boolean)','cup_tie_winner(uuid,text,integer)',
    'cont_setup(uuid,text,text,text,uuid[],jsonb,date)','setup_cups(uuid,jsonb,boolean)','cup_progress(uuid)',
    'human_match_due(uuid,date)','sim_day_ai(uuid,date)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['game_calendar()','advance_days(integer)','start_season()','create_save(text,integer)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
