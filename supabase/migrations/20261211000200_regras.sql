-- THE CLUB — regras do jogo (funções) + segurança (RLS)

-- ============================================================ OVERALL (mesmos pesos de src/lib/game/attributes.ts)
create or replace function position_weights(p_pos text) returns jsonb
language sql immutable as $$
  select case p_pos
    when 'GOL' then '{"reflexos":0.25,"elasticidade":0.20,"saida_gol":0.10,"posicionamento":0.15,"concentracao":0.10,"decisao":0.05,"passe_curto":0.05,"passe_longo":0.05,"forca":0.05}'
    when 'ZAG' then '{"marcacao":0.20,"desarme":0.20,"posicionamento":0.15,"forca":0.12,"cabeceio":0.10,"velocidade":0.06,"concentracao":0.07,"passe_curto":0.05,"decisao":0.05}'
    when 'LAT' then '{"velocidade":0.15,"resistencia":0.10,"marcacao":0.12,"desarme":0.10,"passe_curto":0.10,"conducao":0.10,"posicionamento":0.10,"passe_longo":0.08,"agilidade":0.05,"decisao":0.05,"concentracao":0.05}'
    when 'VOL' then '{"desarme":0.15,"marcacao":0.13,"posicionamento":0.12,"passe_curto":0.13,"passe_longo":0.08,"visao":0.07,"resistencia":0.10,"forca":0.07,"decisao":0.10,"concentracao":0.05}'
    when 'MEI' then '{"passe_curto":0.15,"visao":0.17,"passe_longo":0.10,"controle":0.12,"decisao":0.10,"conducao":0.08,"agilidade":0.06,"chute":0.08,"precisao":0.06,"resistencia":0.04,"concentracao":0.04}'
    when 'PON' then '{"velocidade":0.18,"agilidade":0.13,"conducao":0.15,"controle":0.12,"chute":0.08,"precisao":0.10,"passe_curto":0.08,"decisao":0.06,"visao":0.05,"resistencia":0.05}'
    else            '{"chute":0.18,"precisao":0.20,"cabeceio":0.10,"controle":0.10,"posicionamento":0.10,"velocidade":0.08,"forca":0.07,"decisao":0.07,"agilidade":0.05,"concentracao":0.05}'
  end::jsonb
$$;

create or replace function calc_overall(p_pos text, p_attrs jsonb) returns int
language sql immutable as $$
  select greatest(1, least(99, round(sum((p_attrs->>w.key)::numeric * w.value::numeric))))::int
  from jsonb_each_text(position_weights(p_pos)) w
$$;

create or replace function players_before_write() returns trigger
language plpgsql as $$
begin
  new.overall := calc_overall(new.position, new.attrs);
  new.market_value := round(power(greatest(new.overall - 30, 1), 2.6) * 180 * case when new.age <= 23 then 1.4 when new.age >= 31 then 0.6 else 1 end);
  return new;
end $$;
create trigger players_before_write before insert or update of attrs, position, age on players
  for each row execute function players_before_write();

-- ============================================================ AJUDANTES
create or replace function current_world_id() returns uuid
language sql stable as $$ select id from worlds order by created_at limit 1 $$;

create or replace function my_player_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from players where user_id = auth.uid() and world_id = current_world_id()
$$;

create or replace function my_club_id() returns uuid
language sql stable security definer set search_path = public as $$
  select club_id from players where user_id = auth.uid() and world_id = current_world_id()
$$;

create or replace function has_club_role(p_club uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from club_roles r
    where r.club_id = p_club and r.ended_at is null and r.role = any(p_roles)
      and r.player_id = my_player_id()
  ) or exists (select 1 from profiles where id = auth.uid() and is_admin)
$$;

create or replace function log_history(p_club uuid, p_player uuid, p_kind text, p_summary text, p_payload jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into history_log (world_id, club_id, player_id, actor_user, kind, summary, payload)
  values (current_world_id(), p_club, p_player, auth.uid(), p_kind, p_summary, coalesce(p_payload, '{}'));
$$;

create or replace function rnd(p_min int, p_max int) returns int
language sql volatile as $$ select p_min + floor(random() * (p_max - p_min + 1))::int $$;

create or replace function pick(p_arr text[]) returns text
language sql volatile as $$ select p_arr[1 + floor(random() * array_length(p_arr, 1))::int] $$;

-- ============================================================ GERADORES (NPCs, treinadores, uniformes)
create or replace function gen_attrs(p_pos text, p_target int) returns jsonb
language plpgsql volatile as $$
declare
  k text; w jsonb := position_weights(p_pos); res jsonb := '{}'; v int;
  keys text[] := array['velocidade','forca','resistencia','chute','precisao','cabeceio','passe_curto','passe_longo','visao',
    'controle','agilidade','conducao','marcacao','desarme','posicionamento','decisao','concentracao','lideranca',
    'reflexos','elasticidade','saida_gol'];
begin
  foreach k in array keys loop
    if w ? k then v := p_target + rnd(-5, 6);
    elsif k in ('reflexos','elasticidade','saida_gol') then v := rnd(10, 28);
    elsif k = 'lideranca' then v := p_target + rnd(-20, 8);
    else v := p_target - rnd(4, 22);
    end if;
    res := res || jsonb_build_object(k, greatest(15, least(97, v)));
  end loop;
  return res;
end $$;

create or replace function gen_appearance() returns jsonb
language sql volatile as $$
  select jsonb_build_object(
    'skin', rnd(0, 5),
    'hair', pick(array['curto','espetado','raspado','afro','cacheado','moicano','longo','topete']),
    'hairColor', rnd(0, 5),
    'beard', pick(array['nenhuma','nenhuma','nenhuma','cavanhaque','cheia','bigode','rala']),
    'accessory', pick(array['nenhum','nenhum','nenhum','nenhum','faixa','munhequeira']),
    'boots', pick(array['#111111','#ffffff','#ff3b30','#ffcc00','#00c2ff','#39d353','#ff6ad5'])
  )
$$;

create or replace function gen_npc_player(p_world uuid, p_club uuid, p_pos text, p_min int, p_max int, p_number int)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare
  firsts text[] := array['Lucas','Gabriel','Matheus','Pedro','Gustavo','Rafael','Felipe','Bruno','Vinícius','Thiago','Diego','Caio',
    'Eduardo','Leonardo','Rodrigo','Igor','Renan','Danilo','Marcos','André','Luan','Wesley','Kauã','Murilo','Enzo','Davi','João',
    'Samuel','Henrique','Arthur','Yuri','Alisson','Everton','Jefferson','Ramon','Wellington','Cauê','Ruan','Erick','Nathan',
    'Patrick','Jonathan','Douglas','Fábio','Otávio','Hugo','Ítalo','Juninho','Marlon','Paulo'];
  lasts text[] := array['Silva','Santos','Oliveira','Souza','Rodrigues','Ferreira','Alves','Pereira','Lima','Gomes','Costa','Ribeiro',
    'Martins','Carvalho','Almeida','Lopes','Soares','Fernandes','Vieira','Barbosa','Rocha','Dias','Nascimento','Andrade','Moreira',
    'Nunes','Marques','Machado','Mendes','Freitas','Cardoso','Ramos','Teixeira','Moura','Batista','Cunha','Pinto','Campos','Araújo','Reis'];
  f text := pick(firsts); l text := pick(lasts); t int := rnd(p_min, p_max); a int := rnd(18, 34);
  pid uuid;
begin
  insert into players (world_id, club_id, first_name, last_name, nickname, age, shirt_number, foot, height_cm, weight_kg,
                       position, personality, appearance, attrs, morale, popularity, respect, prestige)
  values (p_world, p_club, f, l, case when random() < .5 then f else f || ' ' || left(l, 1) || '.' end, a, p_number,
          case when random() < .72 then 'D' when random() < .9 then 'E' else 'A' end,
          case p_pos when 'GOL' then rnd(184, 196) when 'ZAG' then rnd(181, 194) when 'PON' then rnd(166, 180) else rnd(170, 186) end,
          rnd(64, 86), p_pos,
          pick(array['lider','marrento','resenha','profissional','ambicioso','polemico','fiel','disciplinado','individualista','humilde']),
          gen_appearance(), gen_attrs(p_pos, t), rnd(50, 75), greatest(1, t - 45), rnd(20, 60), greatest(1, t - 40))
  returning id into pid;
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  select pid, p_club, round(power(greatest(t - 30, 1), 2.2) * 40), round(power(greatest(t - 30, 1), 2.6) * 180 * 2), 1, rnd(1, 3);
  return pid;
end $$;

create or replace function gen_coach(p_world uuid, p_club uuid, p_rep int) returns uuid
language plpgsql volatile security definer set search_path = public as $$
declare
  firsts text[] := array['Carlos','Roberto','Marcelo','Luiz','Paulo','Jorge','Antônio','Fernando','Renato','Sérgio','Abel','Cuca',
    'Dorival','Tite','Mano','Vanderlei','Zé','Ricardo','Guto','Léo','Hélio','Márcio','Alexandre','Claudinei','Rogério'];
  lasts text[] := array['Andrade','Moraes','Toledo','Sampaio','Barros','Medeiros','Peixoto','Fonseca','Bastos','Rezende','Brandão',
    'Coutinho','Prates','Sales','Duarte','Ventura','Quintana','Lacerda','Guimarães','Paiva'];
  pers text := pick(array['ofensivo','defensivo','equilibrado','disciplinador','motivador','autoritario','estrategista']);
  cid uuid;
begin
  insert into coaches (world_id, club_id, is_ai, name, age, appearance, personality, philosophy, preferred_formation, reputation, experience)
  values (p_world, p_club, true, pick(firsts) || ' ' || pick(lasts), rnd(38, 68),
          gen_appearance() || jsonb_build_object('hair', pick(array['curto','raspado','topete','careca']), 'hairColor', rnd(0, 6)),
          pers,
          case pers
            when 'ofensivo' then 'Time pra frente, posse e muita gente na área.'
            when 'defensivo' then 'Primeiro não tomar. Bloco baixo e contra-ataque.'
            when 'disciplinador' then 'Quem treina bem, joga. Sem exceção.'
            when 'motivador' then 'Grupo fechado vence qualquer adversário.'
            when 'autoritario' then 'Aqui quem manda é o treinador.'
            when 'estrategista' then 'Cada jogo tem um plano diferente.'
            else 'Equilíbrio entre defender bem e atacar com qualidade.' end,
          pick(array['2-3-1','3-2-1','2-2-2','3-1-2','1-3-2']),
          greatest(1, least(100, p_rep + rnd(-10, 8))), rnd(1, 25))
  returning id into cid;
  insert into club_roles (club_id, role, coach_id) values (p_club, 'treinador', cid);
  insert into career_entries (world_id, coach_id, club_id, club_name, role)
  select p_world, cid, p_club, name, 'treinador' from clubs where id = p_club;
  return cid;
end $$;

create or replace function default_kits(p_club uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c clubs; pr text; se text; ac text; pat text;
begin
  select * into c from clubs where id = p_club;
  pr := c.colors->>'primary'; se := c.colors->>'secondary'; ac := coalesce(c.colors->>'accent', se);
  pat := coalesce(c.colors->>'pattern', 'liso');
  insert into club_kits (club_id, kind, design) values
    (p_club, 'titular',  jsonb_build_object('primary', pr, 'secondary', se, 'accent', ac, 'pattern', pat, 'collar', 'redonda', 'sleeves', 'curta', 'sleeveColor', pr, 'trim', se, 'shorts', coalesce(c.colors->>'shorts', se), 'socks', coalesce(c.colors->>'socks', pr), 'number', se, 'sponsor', '', 'side', false)),
    (p_club, 'reserva',  jsonb_build_object('primary', se, 'secondary', pr, 'accent', ac, 'pattern', 'liso', 'collar', 'v', 'sleeves', 'curta', 'sleeveColor', se, 'trim', pr, 'shorts', se, 'socks', se, 'number', pr, 'sponsor', '', 'side', true)),
    (p_club, 'terceiro', jsonb_build_object('primary', '#1b1f2a', 'secondary', pr, 'accent', se, 'pattern', 'faixa_diagonal', 'collar', 'polo', 'sleeves', 'curta', 'sleeveColor', '#1b1f2a', 'trim', pr, 'shorts', '#1b1f2a', 'socks', '#1b1f2a', 'number', pr, 'sponsor', '', 'side', false)),
    (p_club, 'goleiro',  jsonb_build_object('primary', '#ffcc33', 'secondary', '#111111', 'accent', '#111111', 'pattern', 'liso', 'collar', 'redonda', 'sleeves', 'longa', 'sleeveColor', '#ffcc33', 'trim', '#111111', 'shorts', '#111111', 'socks', '#ffcc33', 'number', '#111111', 'sponsor', '', 'side', false))
  on conflict (club_id, kind) do nothing;
end $$;

-- Completa o elenco de um clube com NPCs (Fut7: 2 GOL, 2 ZAG, 2 LAT, 2 VOL, 1 MEI, 2 PON, 1 ATA)
create or replace function fill_squad_with_npcs(p_club uuid, p_min int, p_max int) returns int
language plpgsql security definer set search_path = public as $$
declare
  c clubs; need jsonb := '{"GOL":2,"ZAG":2,"LAT":2,"VOL":2,"MEI":1,"PON":2,"ATA":1}';
  pos text; qty int; have int; i int; made int := 0; num int;
  nums jsonb := '{"GOL":[1,12],"ZAG":[3,4,13],"LAT":[2,6,16],"VOL":[5,8,15],"MEI":[10,18],"PON":[7,11,17],"ATA":[9,19]}';
begin
  select * into c from clubs where id = p_club;
  for pos, qty in select key, value::int from jsonb_each_text(need) loop
    select count(*) into have from players where club_id = p_club and position = pos;
    for i in 1..greatest(0, qty - have) loop
      select n::int into num from jsonb_array_elements_text(nums->pos) n
        where n::int not in (select shirt_number from players where club_id = p_club and shirt_number is not null) limit 1;
      if num is null then
        select min(s) into num from generate_series(20, 99) s
          where s not in (select shirt_number from players where club_id = p_club and shirt_number is not null);
      end if;
      perform gen_npc_player(c.world_id, p_club, pos, p_min, p_max, num);
      made := made + 1;
    end loop;
  end loop;
  return made;
end $$;

-- ============================================================ XP E NÍVEL
create or replace function xp_to_next(p_level int) returns int
language sql immutable as $$ select 100 + (p_level - 1) * 50 $$;

create or replace function grant_xp(p_player uuid, p_amount int, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p players; ups int := 0;
begin
  select * into p from players where id = p_player for update;
  p.xp := p.xp + p_amount;
  while p.xp >= xp_to_next(p.level) loop
    p.xp := p.xp - xp_to_next(p.level);
    p.level := p.level + 1;
    ups := ups + 1;
  end loop;
  update players set xp = p.xp, level = p.level, attr_points = attr_points + ups * 3 where id = p_player;
  insert into xp_log (player_id, amount, reason) values (p_player, p_amount, p_reason);
  if ups > 0 then
    perform log_history(p.club_id, p_player, 'nivel', p.nickname || ' chegou ao nível ' || p.level, jsonb_build_object('level', p.level));
  end if;
  return jsonb_build_object('level', p.level, 'xp', p.xp, 'next', xp_to_next(p.level), 'level_ups', ups);
end $$;

-- ============================================================ RPC: JOGADOR
create or replace function create_player(
  p_first text, p_last text, p_nick text, p_age int, p_nationality text, p_number int, p_foot text,
  p_height int, p_weight int, p_position text, p_specialization text, p_personality text,
  p_appearance jsonb, p_bonus jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  w uuid := current_world_id(); pid uuid; base jsonb; k text; v int; total int := 0;
  spec_bonus jsonb := case p_specialization
    when 'ponta_velocista' then '{"velocidade":5,"agilidade":4,"conducao":3}'
    when 'centroavante' then '{"chute":4,"precisao":5,"cabeceio":3}'
    when 'armador' then '{"visao":5,"passe_curto":4,"passe_longo":3}'
    when 'volante_marcador' then '{"desarme":5,"marcacao":4,"resistencia":3}'
    when 'zagueiro_construtor' then '{"passe_curto":4,"passe_longo":3,"marcacao":5}'
    when 'lateral_apoiador' then '{"velocidade":4,"resistencia":4,"passe_longo":4}'
    when 'goleiro_especialista' then '{"reflexos":5,"elasticidade":4,"saida_gol":3}'
    else '{}' end::jsonb;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  if exists (select 1 from players where user_id = auth.uid() and world_id = w) then
    raise exception 'Você já tem um jogador neste mundo';
  end if;
  if p_position not in ('GOL','ZAG','LAT','VOL','MEI','PON','ATA') then raise exception 'Posição inválida'; end if;
  if coalesce(trim(p_nick), '') = '' or char_length(p_nick) > 20 then raise exception 'Apelido inválido (até 20 letras)'; end if;
  if p_age not between 16 and 40 then raise exception 'Idade entre 16 e 40'; end if;

  -- base: 45 nos atributos da posição, 32 no resto (goleiro tem os de linha mais baixos)
  base := gen_attrs(p_position, 45);
  for k in select jsonb_object_keys(base) loop
    v := case when position_weights(p_position) ? k then 45
              when k in ('reflexos','elasticidade','saida_gol') and p_position <> 'GOL' then 15
              else 32 end;
    base := base || jsonb_build_object(k, v);
  end loop;
  -- bônus da especialização
  for k, v in select key, value::int from jsonb_each_text(spec_bonus) loop
    base := base || jsonb_build_object(k, (base->>k)::int + v);
  end loop;
  -- 30 pontos livres escolhidos pelo jogador, máx. 10 por atributo e teto 65
  for k, v in select key, value::int from jsonb_each_text(coalesce(p_bonus, '{}')) loop
    if not base ? k then raise exception 'Atributo inválido: %', k; end if;
    if v < 0 or v > 10 then raise exception 'Máximo de 10 pontos por atributo'; end if;
    total := total + v;
    base := base || jsonb_build_object(k, least(65, (base->>k)::int + v));
  end loop;
  if total > 30 then raise exception 'Você só tem 30 pontos para distribuir'; end if;

  insert into players (world_id, user_id, first_name, last_name, nickname, age, nationality, shirt_number, foot,
                       height_cm, weight_kg, position, specialization, personality, appearance, attrs,
                       popularity, respect, prestige, attr_points)
  values (w, auth.uid(), trim(p_first), trim(p_last), trim(p_nick), p_age, coalesce(nullif(trim(p_nationality), ''), 'Brasil'),
          p_number, p_foot, p_height, p_weight, p_position, p_specialization, p_personality,
          coalesce(p_appearance, '{}'), base, 5, 20, 5, 30 - total)
  returning id into pid;

  insert into career_entries (world_id, player_id, club_name, role, note) values (w, pid, 'Sem clube', 'jogador', 'Início da carreira');
  perform log_history(null, pid, 'jogador_criado', trim(p_nick) || ' iniciou a carreira como ' || p_position);
  return pid;
end $$;

create or replace function update_player_look(p_appearance jsonb, p_number int, p_nickname text)
returns void language plpgsql security definer set search_path = public as $$
declare pid uuid := my_player_id(); cl uuid;
begin
  if pid is null then raise exception 'Crie seu jogador primeiro'; end if;
  select club_id into cl from players where id = pid;
  if p_number is not null and cl is not null and exists
     (select 1 from players where club_id = cl and shirt_number = p_number and id <> pid) then
    raise exception 'A camisa % já tem dono no clube', p_number;
  end if;
  update players set appearance = coalesce(p_appearance, appearance),
                     shirt_number = coalesce(p_number, shirt_number),
                     nickname = coalesce(nullif(trim(p_nickname), ''), nickname)
   where id = pid;
end $$;

create or replace function spend_attr_points(p_points jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p players; k text; v int; total int := 0; a jsonb;
begin
  select * into p from players where id = my_player_id() for update;
  if p.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  a := p.attrs;
  for k, v in select key, value::int from jsonb_each_text(p_points) loop
    if not a ? k then raise exception 'Atributo inválido'; end if;
    if v < 0 then raise exception 'Valor inválido'; end if;
    total := total + v;
    a := a || jsonb_build_object(k, least(99, (a->>k)::int + v));
  end loop;
  if total > p.attr_points then raise exception 'Pontos insuficientes'; end if;
  update players set attrs = a, attr_points = attr_points - total where id = p.id;
  return (select jsonb_build_object('overall', overall, 'attr_points', attr_points) from players where id = p.id);
end $$;

-- Treino: 5 tentativas na barrinha; XP pelo desempenho; limite diário
create or replace function submit_training(p_kind text, p_attempts int, p_successes int, p_score int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare pid uuid := my_player_id(); today int; lim int; xp int; res jsonb;
begin
  if pid is null then raise exception 'Crie seu jogador primeiro'; end if;
  if p_attempts <> 5 or p_successes not between 0 and 5 or p_score not between 0 and 500 then
    raise exception 'Treino inválido';
  end if;
  lim := coalesce((select (settings->>'trainings_per_day')::int from worlds where id = current_world_id()), 3);
  select count(*) into today from training_sessions
   where player_id = pid and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  if today >= lim then raise exception 'Você já treinou % vezes hoje. Volte amanhã!', lim; end if;
  xp := 10 + p_successes * 6 + p_score / 50;
  insert into training_sessions (player_id, kind, attempts, successes, score, xp) values (pid, p_kind, p_attempts, p_successes, p_score, xp);
  update players set condition = greatest(0, condition - 4) where id = pid;
  res := grant_xp(pid, xp, 'treino_' || p_kind);
  return res || jsonb_build_object('xp_gained', xp, 'left_today', lim - today - 1);
end $$;

-- ============================================================ RPC: CLUBE
-- Vagas: cada série tem N clubes ativos. Um clube criado ocupa a vaga do clube não-usuário
-- de menor reputação daquela série (que sai das séries e vira "fora"). Com temporada em andamento,
-- o clube fica "aguardando" e entra na virada da temporada.
create or replace function division_slots() returns table (code text, name text, total int, user_clubs int, free int)
language sql stable security definer set search_path = public as $$
  select d.code, d.name,
         (select (settings->>'clubs_per_division')::int from worlds where id = d.world_id),
         (select count(*)::int from clubs c where c.division_id = d.id and c.kind = 'usuario' and c.status <> 'fora'),
         (select count(*)::int from clubs c where c.division_id = d.id and c.kind = 'real' and c.status = 'ativo')
  from divisions d where d.world_id = current_world_id() order by d.tier
$$;

create or replace function create_club(
  p_name text, p_short text, p_tag text, p_city text, p_state text, p_country text, p_founded int,
  p_stadium text, p_nickname text, p_colors jsonb, p_history text, p_philosophy text, p_division text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  w uuid := current_world_id(); pid uuid := my_player_id(); me players; d divisions; s seasons;
  cid uuid; victim clubs; st text := 'ativo';
begin
  if pid is null then raise exception 'Crie seu jogador antes de fundar um clube'; end if;
  select * into me from players where id = pid;
  if me.club_id is not null and exists (select 1 from clubs where id = me.club_id and kind = 'usuario') then
    raise exception 'Você já faz parte de um clube. Saia dele antes de fundar outro.';
  end if;
  if char_length(trim(p_name)) < 3 then raise exception 'Nome do clube muito curto'; end if;
  select * into d from divisions where world_id = w and code = upper(p_division);
  if d.id is null then raise exception 'Série inválida'; end if;
  select * into s from seasons where id = (select current_season_id from worlds where id = w);

  -- vaga: pega o clube "real" mais fraco da série
  select * into victim from clubs where division_id = d.id and kind = 'real' and status = 'ativo'
   order by reputation asc, random() limit 1;
  if victim.id is null then raise exception 'A Série % não tem vaga livre', d.code; end if;

  if s.status = 'andamento' then st := 'aguardando'; end if;

  insert into clubs (world_id, division_id, status, kind, name, short_name, tag, city, state, country, founded_year, stadium,
                     nickname, colors, history, philosophy, budget, fans, reputation, created_by)
  values (w, d.id, st, 'usuario', trim(p_name), trim(p_short), upper(trim(p_tag)), p_city, p_state, coalesce(p_country, 'Brasil'),
          coalesce(p_founded, extract(year from now())::int), p_stadium, p_nickname,
          coalesce(p_colors, '{"primary":"#1f8f4a","secondary":"#ffffff"}'), p_history, p_philosophy,
          d.base_budget, case d.code when 'A' then 25000 when 'B' then 9000 when 'C' then 3500 else 1200 end,
          case d.code when 'A' then 62 when 'B' then 48 when 'C' then 36 else 25 end, auth.uid())
  returning id into cid;

  if st = 'ativo' then
    update clubs set status = 'fora', division_id = null where id = victim.id;
    update competition_entries set club_id = cid
     where club_id = victim.id and competition_id in (select id from competitions where season_id = s.id and kind = 'liga');
  end if;

  -- fundador entra no clube e vira presidente
  update contracts set status = 'rescindido' where player_id = pid and status = 'ativo';
  update players set club_id = cid where id = pid;
  update career_entries set ended_at = now() where player_id = pid and ended_at is null;
  insert into career_entries (world_id, player_id, club_id, club_name, role, note) values (w, pid, cid, trim(p_name), 'jogador', 'Fundador');
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  values (pid, cid, 5000, 500000, coalesce(s.number, 1), coalesce(s.number, 1) + 2);
  insert into club_roles (club_id, role, player_id) values (cid, 'presidente', pid);

  perform default_kits(cid);
  perform fill_squad_with_npcs(cid, d.npc_min, d.npc_max);
  perform gen_coach(w, cid, case d.code when 'A' then 70 when 'B' then 55 when 'C' then 42 else 30 end);

  insert into locker_messages (club_id, kind, body)
  values (cid, 'sistema', 'Bem-vindos ao ' || trim(p_name) || '! O clube foi fundado por ' || me.nickname || '.');
  insert into news (world_id, club_id, player_id, kind, title, body)
  values (w, cid, pid, 'noticia', 'Nasce o ' || trim(p_name),
          me.nickname || ' funda o ' || trim(p_name) || ' e o clube vai disputar a ' || d.name ||
          case when st = 'ativo' then ', no lugar do ' || victim.name || '.' else ' a partir da próxima temporada.' end);
  perform log_history(cid, pid, 'clube_fundado', me.nickname || ' fundou o ' || trim(p_name) || ' na ' || d.name,
                      jsonb_build_object('division', d.code, 'replaced', victim.name, 'status', st));
  return cid;
end $$;

create or replace function update_club(p_club uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_club_role(p_club, array['presidente','diretor']) then raise exception 'Só presidente ou diretor podem editar o clube'; end if;
  update clubs set
    name = coalesce(nullif(trim(p_data->>'name'), ''), name),
    short_name = coalesce(nullif(trim(p_data->>'short_name'), ''), short_name),
    tag = coalesce(nullif(upper(trim(p_data->>'tag')), ''), tag),
    city = coalesce(p_data->>'city', city),
    state = coalesce(p_data->>'state', state),
    country = coalesce(p_data->>'country', country),
    founded_year = coalesce((p_data->>'founded_year')::int, founded_year),
    stadium = coalesce(p_data->>'stadium', stadium),
    nickname = coalesce(p_data->>'nickname', nickname),
    colors = coalesce(p_data->'colors', colors),
    history = coalesce(p_data->>'history', history),
    philosophy = coalesce(p_data->>'philosophy', philosophy),
    crest_design = coalesce(p_data->'crest_design', crest_design)
  where id = p_club and kind = 'usuario';
  perform log_history(p_club, my_player_id(), 'clube_editado', 'Dados do clube atualizados', p_data - 'history');
end $$;

create or replace function set_club_crest(p_club uuid, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_club_role(p_club, array['presidente','diretor']) then raise exception 'Sem permissão'; end if;
  update clubs set crest_path = p_path, crest_version = crest_version + 1 where id = p_club;
  perform log_history(p_club, my_player_id(), 'escudo', case when p_path is null then 'Escudo do editor em uso' else 'Novo escudo enviado' end);
end $$;

create or replace function save_kit(p_club uuid, p_kind text, p_design jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not has_club_role(p_club, array['presidente','diretor']) then raise exception 'Só presidente ou diretor mudam uniformes'; end if;
  insert into club_kits (club_id, kind, design, updated_at) values (p_club, p_kind, p_design, now())
  on conflict (club_id, kind) do update set design = excluded.design, updated_at = now();
  perform log_history(p_club, my_player_id(), 'uniforme', 'Uniforme ' || p_kind || ' atualizado');
end $$;

-- ============================================================ RPC: ENTRAR/SAIR DE CLUBE
create or replace function request_join(p_club uuid, p_message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid := my_player_id(); rid uuid; c clubs;
begin
  if pid is null then raise exception 'Crie seu jogador primeiro'; end if;
  select * into c from clubs where id = p_club;
  if c.kind <> 'usuario' then raise exception 'Clubes profissionais só contratam pelo mercado'; end if;
  if (select club_id from players where id = pid) = p_club then raise exception 'Você já é deste clube'; end if;
  insert into club_join_requests (club_id, player_id, message) values (p_club, pid, p_message) returning id into rid;
  insert into locker_messages (club_id, kind, body)
  select p_club, 'sistema', nickname || ' (' || position || ', ' || overall || ') pediu para entrar no clube.' from players where id = pid;
  return rid;
end $$;

create or replace function decide_join(p_request uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r club_join_requests; p players; c clubs; s seasons; npc uuid; maxsq int;
begin
  select * into r from club_join_requests where id = p_request and status = 'pendente' for update;
  if r.id is null then raise exception 'Pedido não encontrado'; end if;
  if not has_club_role(r.club_id, array['presidente','diretor','treinador']) then raise exception 'Sem permissão'; end if;
  update club_join_requests set status = case when p_accept then 'aceito' else 'recusado' end,
         decided_by = my_player_id(), decided_at = now() where id = r.id;
  if not p_accept then return; end if;

  select * into p from players where id = r.player_id;
  select * into c from clubs where id = r.club_id;
  select * into s from seasons where id = (select current_season_id from worlds where id = c.world_id);
  select (settings->>'max_squad')::int into maxsq from worlds where id = c.world_id;

  -- humano entra: libera o NPC mais fraco da mesma posição se o elenco estiver cheio
  if (select count(*) from players where club_id = c.id) >= maxsq then
    select id into npc from players where club_id = c.id and user_id is null and position = p.position order by overall limit 1;
    if npc is null then select id into npc from players where club_id = c.id and user_id is null order by overall limit 1; end if;
    update players set club_id = null where id = npc;
    update contracts set status = 'rescindido' where player_id = npc and status = 'ativo';
  end if;

  delete from club_roles where player_id = p.id and ended_at is null and club_id <> c.id;
  update contracts set status = 'rescindido' where player_id = p.id and status = 'ativo';
  update players set club_id = c.id,
         shirt_number = case when exists (select 1 from players where club_id = c.id and shirt_number = p.shirt_number) then null else p.shirt_number end
   where id = p.id;
  update career_entries set ended_at = now() where player_id = p.id and ended_at is null;
  insert into career_entries (world_id, player_id, club_id, club_name, role) values (c.world_id, p.id, c.id, c.name, 'jogador');
  insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
  values (p.id, c.id, 3000, 300000, coalesce(s.number, 1), coalesce(s.number, 1) + 1);
  insert into locker_messages (club_id, kind, body) values (c.id, 'sistema', p.nickname || ' é o novo reforço do ' || c.name || '!');
  perform log_history(c.id, p.id, 'entrou_clube', p.nickname || ' entrou no ' || c.name);
end $$;

create or replace function leave_club() returns void
language plpgsql security definer set search_path = public as $$
declare p players; c clubs; d divisions;
begin
  select * into p from players where id = my_player_id();
  if p.club_id is null then raise exception 'Você está sem clube'; end if;
  select * into c from clubs where id = p.club_id;
  update club_roles set ended_at = now() where player_id = p.id and ended_at is null;
  update coaches set status = 'livre', club_id = null where player_id = p.id and status = 'ativo';
  update players set club_id = null, is_coach = false where id = p.id;
  update contracts set status = 'rescindido' where player_id = p.id and status = 'ativo';
  update career_entries set ended_at = now() where player_id = p.id and ended_at is null;
  insert into career_entries (world_id, player_id, club_name, role) values (p.world_id, p.id, 'Sem clube', 'jogador');
  insert into locker_messages (club_id, kind, body) values (c.id, 'sistema', p.nickname || ' deixou o clube.');
  -- clube sem treinador vira IA; elenco é completado por NPCs
  if not exists (select 1 from coaches where club_id = c.id and status = 'ativo') then
    perform gen_coach(c.world_id, c.id, c.reputation);
  end if;
  select * into d from divisions where id = c.division_id;
  if d.id is not null then perform fill_squad_with_npcs(c.id, d.npc_min, d.npc_max); end if;
  perform log_history(c.id, p.id, 'saiu_clube', p.nickname || ' deixou o ' || c.name);
end $$;

-- ============================================================ RPC: CARGOS E TREINADOR
create or replace function assign_role(p_club uuid, p_role text, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who players;
begin
  if p_role not in ('diretor','capitao','vice_capitao','comissao') then raise exception 'Cargo inválido'; end if;
  if p_role in ('capitao','vice_capitao') then
    if not has_club_role(p_club, array['presidente','treinador']) and
       not exists (select 1 from coaches where club_id = p_club and status = 'ativo' and player_id = my_player_id()) then
      raise exception 'Só o treinador ou o presidente escolhem o capitão';
    end if;
  elsif not has_club_role(p_club, array['presidente']) then
    raise exception 'Só o presidente nomeia a diretoria';
  end if;
  select * into who from players where id = p_player and club_id = p_club;
  if who.id is null then raise exception 'Jogador não é do clube'; end if;
  -- ninguém acumula presidente + diretor
  if p_role = 'diretor' and exists (select 1 from club_roles where club_id = p_club and player_id = p_player and role = 'presidente' and ended_at is null) then
    raise exception 'O presidente não pode ser também diretor de futebol';
  end if;
  update club_roles set ended_at = now() where club_id = p_club and role = p_role and ended_at is null and p_role <> 'comissao';
  insert into club_roles (club_id, role, player_id) values (p_club, p_role, p_player);
  insert into locker_messages (club_id, kind, body)
  values (p_club, 'diretoria', who.nickname || ' agora é ' || replace(p_role, '_', '-') || ' do clube.');
  perform log_history(p_club, p_player, 'cargo', who.nickname || ' assumiu como ' || p_role);
end $$;

-- Jogador humano assume o comando técnico (o treinador IA deixa o cargo)
create or replace function become_coach(p_club uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare p players; old coaches; cid uuid;
begin
  select * into p from players where id = my_player_id();
  if p.club_id is distinct from p_club then raise exception 'Você não é deste clube'; end if;
  if (select kind from clubs where id = p_club) <> 'usuario' then raise exception 'Só em clubes dos jogadores'; end if;
  if exists (select 1 from club_roles where club_id = p_club and role = 'presidente' and player_id = p.id and ended_at is null)
     and exists (select 1 from players where club_id = p_club and user_id is not null and id <> p.id) then
    raise exception 'O presidente não pode ser treinador quando há outros jogadores humanos no clube';
  end if;
  select * into old from coaches where club_id = p_club and status = 'ativo';
  if old.id is not null and not old.is_ai then raise exception 'O clube já tem um treinador humano'; end if;
  if old.id is not null then
    update coaches set status = 'livre', club_id = null where id = old.id;
    update career_entries set ended_at = now() where coach_id = old.id and ended_at is null;
  end if;
  update club_roles set ended_at = now() where club_id = p_club and role = 'treinador' and ended_at is null;
  insert into coaches (world_id, club_id, is_ai, player_id, name, age, nationality, appearance, personality, philosophy,
                       preferred_formation, reputation, experience)
  values (p.world_id, p_club, false, p.id, p.first_name || ' ' || p.last_name, p.age, p.nationality, p.appearance,
          'equilibrado', null, (select formation from clubs where id = p_club), 20, 0)
  returning id into cid;
  insert into club_roles (club_id, role, player_id, coach_id) values (p_club, 'treinador', p.id, cid);
  update players set is_coach = true where id = p.id;
  insert into career_entries (world_id, coach_id, club_id, club_name, role) select p.world_id, cid, p_club, name, 'treinador' from clubs where id = p_club;
  insert into locker_messages (club_id, kind, body)
  values (p_club, 'diretoria', p.nickname || ' é o novo treinador-jogador' ||
          case when old.id is not null then ' no lugar de ' || old.name else '' end || '.');
  perform log_history(p_club, p.id, 'treinador', p.nickname || ' assumiu o comando técnico');
  return cid;
end $$;

create or replace function leave_coach(p_replace_with_ai boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare p players; c coaches;
begin
  select * into p from players where id = my_player_id();
  select * into c from coaches where player_id = p.id and status = 'ativo';
  if c.id is null then raise exception 'Você não é treinador'; end if;
  update coaches set status = 'livre' where id = c.id;
  update club_roles set ended_at = now() where club_id = c.club_id and role = 'treinador' and ended_at is null;
  update career_entries set ended_at = now() where coach_id = c.id and ended_at is null;
  update players set is_coach = false where id = p.id;
  insert into locker_messages (club_id, kind, body) values (c.club_id, 'diretoria', p.nickname || ' deixou o comando técnico.');
  if p_replace_with_ai then perform gen_coach(p.world_id, c.club_id, (select reputation from clubs where id = c.club_id)); end if;
  perform log_history(c.club_id, p.id, 'treinador_saiu', p.nickname || ' deixou o cargo de treinador');
end $$;

-- ============================================================ RLS
do $$
declare t text;
begin
  foreach t in array array['worlds','divisions','seasons','profiles','clubs','club_kits','players','coaches','career_entries',
    'club_roles','club_join_requests','votes','vote_ballots','contracts','transfer_offers','finance_ledger','competitions',
    'competition_entries','matches','lineups','match_events','match_decisions','match_player_stats','training_sessions','xp_log',
    'injuries','relationships','locker_messages','locker_events','news','awards','trophies','history_log']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- leitura pública do universo para quem está logado
do $$
declare t text;
begin
  foreach t in array array['worlds','divisions','seasons','profiles','clubs','club_kits','players','coaches','career_entries',
    'club_roles','contracts','transfer_offers','competitions','competition_entries','matches','lineups','match_events',
    'match_player_stats','injuries','news','awards','trophies','history_log','votes']
  loop
    execute format('create policy %I on %I for select to authenticated using (true)', t || '_read', t);
  end loop;
end $$;

-- privado do clube
create policy locker_read on locker_messages for select to authenticated using (club_id = my_club_id());
create policy locker_write on locker_messages for insert to authenticated
  with check (club_id = my_club_id() and author_player_id = my_player_id() and kind in ('mensagem','treinador','diretoria')
              and (kind = 'mensagem' or has_club_role(club_id, array['presidente','diretor','treinador'])));
create policy locker_events_read on locker_events for select to authenticated using (club_id = my_club_id());
create policy finance_read on finance_ledger for select to authenticated using (club_id = my_club_id());
create policy join_req_read on club_join_requests for select to authenticated
  using (player_id = my_player_id() or club_id = my_club_id());
create policy ballots_read on vote_ballots for select to authenticated
  using (vote_id in (select id from votes where club_id = my_club_id()));
create policy relationships_read on relationships for select to authenticated using (true);
-- o próprio jogador
create policy decisions_read on match_decisions for select to authenticated using (true);
create policy training_read on training_sessions for select to authenticated using (player_id = my_player_id());
create policy xp_read on xp_log for select to authenticated using (player_id = my_player_id());
create policy profiles_update on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid() and is_admin = false);

-- funções internas não podem ser chamadas pela API
revoke execute on function gen_npc_player(uuid, uuid, text, int, int, int) from public, anon, authenticated;
revoke execute on function gen_coach(uuid, uuid, int) from public, anon, authenticated;
revoke execute on function default_kits(uuid) from public, anon, authenticated;
revoke execute on function fill_squad_with_npcs(uuid, int, int) from public, anon, authenticated;
revoke execute on function grant_xp(uuid, int, text) from public, anon, authenticated;
revoke execute on function log_history(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function gen_attrs(text, int) from public, anon;
revoke execute on function gen_appearance() from public, anon;
revoke execute on function handle_new_user() from public, anon, authenticated;
-- RPCs do jogo: só logado
do $$
declare f text;
begin
  foreach f in array array['create_player(text,text,text,int,text,int,text,int,int,text,text,text,jsonb,jsonb)',
    'update_player_look(jsonb,int,text)','spend_attr_points(jsonb)','submit_training(text,int,int,int)',
    'division_slots()','create_club(text,text,text,text,text,text,int,text,text,jsonb,text,text,text)',
    'update_club(uuid,jsonb)','set_club_crest(uuid,text)','save_kit(uuid,text,jsonb)','request_join(uuid,text)',
    'decide_join(uuid,boolean)','leave_club()','assign_role(uuid,text,uuid)','become_coach(uuid)','leave_coach(boolean)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ============================================================ STORAGE (escudos PNG)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crests', 'crests', true, 1048576, array['image/png'])
on conflict (id) do nothing;

create policy "escudo: diretoria envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'crests' and has_club_role(((storage.foldername(name))[1])::uuid, array['presidente','diretor']));
create policy "escudo: diretoria troca" on storage.objects for update to authenticated
  using (bucket_id = 'crests' and has_club_role(((storage.foldername(name))[1])::uuid, array['presidente','diretor']));
create policy "escudo: diretoria apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'crests' and has_club_role(((storage.foldername(name))[1])::uuid, array['presidente','diretor']));

-- ============================================================ REALTIME (chat do vestiário)
alter publication supabase_realtime add table locker_messages;
