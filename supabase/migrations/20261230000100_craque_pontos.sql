-- Craque do time: em vez de +5 de overall "virtual" nos jogos, o escolhido ganha pontos de atributo
-- suficientes para subir 5 de overall (gastando nos atributos que mais pesam na posição dele).
-- Os pontos e tudo o que ele melhorou com eles ficam marcados; se deixar de ser o craque
-- (o treinador troca/tira, ou ele sai do clube), perde os pontos que sobraram e o que upou com eles.

alter table players add column if not exists craque_points int not null default 0;          -- parte de attr_points que veio do posto de craque
alter table players add column if not exists craque_attrs jsonb not null default '{}'::jsonb; -- quanto cada atributo subiu com esses pontos

-- onde vão os pontos do craque: +1 de cada vez nos 3 atributos que mais pesam na posição (pulando os que já
-- estão em 99) até somar +5 de overall. O total é quanto o jogador humano recebe pra distribuir como quiser.
create or replace function craque_distribuicao(p_pos text, p_attrs jsonb)
returns jsonb language plpgsql immutable as $$
declare ks text[]; ps numeric[]; att int[]; falta numeric := 5; n int; i int; r jsonb := '{}';
begin
  select array_agg(key order by value::numeric desc), array_agg(value::numeric order by value::numeric desc),
         array_agg(coalesce((p_attrs->>key)::int, 40) order by value::numeric desc)
    into ks, ps, att from jsonb_each_text(position_weights(p_pos));
  loop
    exit when falta <= 0; n := 0;
    for i in 1 .. array_length(ks, 1) loop
      exit when n >= 3 or falta <= 0;
      if att[i] < 99 then
        att[i] := att[i] + 1; falta := falta - ps[i]; n := n + 1;
        r := r || jsonb_build_object(ks[i], coalesce((r->>ks[i])::int, 0) + 1);
      end if;
    end loop;
    exit when n = 0;
  end loop;
  return r;
end $$;

create or replace function craque_pontos_necessarios(p_pos text, p_attrs jsonb)
returns int language sql immutable as $$
  select coalesce(sum(value::int), 0)::int from jsonb_each_text(craque_distribuicao(p_pos, p_attrs))
$$;

create or replace function craque_dar(p_player uuid)
returns int language plpgsql security definer set search_path = public as $$
declare p players; pts int; d jsonb; a jsonb; k text; v int;
begin
  select * into p from players where id = p_player for update;
  if p.id is null or p.craque_points > 0 or p.craque_attrs <> '{}'::jsonb then return 0; end if;
  if p.user_id is null then   -- bot: já aplica nos melhores atributos
    d := craque_distribuicao(p.position, p.attrs); a := p.attrs;
    for k, v in select key, value::int from jsonb_each_text(d) loop a := a || jsonb_build_object(k, (a->>k)::int + v); end loop;
    update players set attrs = a, craque_attrs = d where id = p.id;
    return (select coalesce(sum(value::int), 0) from jsonb_each_text(d));
  end if;
  pts := craque_pontos_necessarios(p.position, p.attrs);
  update players set attr_points = attr_points + pts, craque_points = pts where id = p.id;
  return pts;
end $$;

create or replace function craque_tirar(p_player uuid)
returns void language plpgsql security definer set search_path = public as $$
declare p players; a jsonb; k text; v int;
begin
  select * into p from players where id = p_player for update;
  if p.id is null or (p.craque_points = 0 and p.craque_attrs = '{}'::jsonb) then return; end if;
  a := p.attrs;
  for k, v in select key, value::int from jsonb_each_text(p.craque_attrs) loop
    if a ? k then a := a || jsonb_build_object(k, greatest(1, (a->>k)::int - v)); end if;
  end loop;
  update players set attrs = a, attr_points = greatest(0, attr_points - craque_points), craque_points = 0, craque_attrs = '{}'::jsonb
   where id = p.id;
end $$;

-- gastar pontos: primeiro saem os do craque, e o que eles subiram fica anotado
create or replace function spend_attr_points(p_points jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p players; k text; v int; total int := 0; a jsonb; ca jsonb; cr int; real int; usa int;
begin
  select * into p from players where id = my_player_id() for update;
  if p.id is null then raise exception 'Crie seu jogador primeiro'; end if;
  a := p.attrs; ca := p.craque_attrs; cr := p.craque_points;
  for k, v in select key, value::int from jsonb_each_text(p_points) loop
    if not a ? k then raise exception 'Atributo inválido'; end if;
    if v < 0 then raise exception 'Valor inválido'; end if;
    total := total + v;
    real := least(99, (a->>k)::int + v) - (a->>k)::int;
    a := a || jsonb_build_object(k, (a->>k)::int + real);
    usa := least(cr, v); cr := cr - usa;
    if least(usa, real) > 0 then ca := ca || jsonb_build_object(k, coalesce((ca->>k)::int, 0) + least(usa, real)); end if;
  end loop;
  if total > p.attr_points then raise exception 'Pontos insuficientes'; end if;
  update players set attrs = a, attr_points = attr_points - total, craque_points = cr, craque_attrs = ca where id = p.id;
  return (select jsonb_build_object('overall', overall, 'attr_points', attr_points, 'craque_points', craque_points) from players where id = p.id);
end $$;

-- trocou o craque do clube: o antigo perde, o novo ganha
create or replace function clubs_craque_changed()
returns trigger language plpgsql security definer set search_path = public as $$
declare o text := old.match_roles->>'craque'; n text := new.match_roles->>'craque';
begin
  if o is not distinct from n then return new; end if;
  if o is not null then perform craque_tirar(o::uuid); end if;
  if n is not null and exists (select 1 from players where id = n::uuid and club_id = new.id) then perform craque_dar(n::uuid); end if;
  return new;
end $$;
drop trigger if exists clubs_craque_changed on clubs;
create trigger clubs_craque_changed after update of match_roles on clubs for each row execute function clubs_craque_changed();

-- o craque saiu do clube: deixa de ser craque lá e perde o que ganhou
create or replace function players_craque_saiu()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.club_id is not distinct from new.club_id then return new; end if;
  if old.club_id is not null then
    update clubs set match_roles = match_roles - 'craque' where id = old.club_id and match_roles->>'craque' = new.id::text;
  end if;
  perform craque_tirar(new.id);
  return new;
end $$;
drop trigger if exists players_craque_saiu on players;
create trigger players_craque_saiu after update of club_id on players for each row execute function players_craque_saiu();

-- o +5 virtual some (agora é de verdade); o capitão continua com +2
create or replace function match_bonus(p_match uuid, p_player uuid)
returns int language sql stable as $$
  select coalesce((select sum(case when l.tactic->'roles'->>'capitao' = p_player::text then 2 else 0 end)::int
                     from lineups l where l.match_id = p_match), 0)
$$;
create or replace function role_bonus(p_player uuid)
returns int language sql stable as $$
  select coalesce((select case when exists (select 1 from club_roles r where r.club_id = c.id and r.role = 'capitao' and r.ended_at is null and r.player_id = p_player) then 2 else 0 end
                     from players p join clubs c on c.id = p.club_id where p.id = p_player), 0)
$$;

-- mensagem do vestiário fala dos pontos
create or replace function set_match_roles(p_roles jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me players; k text; v text; old jsonb; f jsonb := '{}';
begin
  select * into me from players where id = my_player_id();
  if me.club_id is null or not has_club_role(me.club_id, array['treinador']) then raise exception 'Só o treinador define as funções do time'; end if;
  select coalesce(match_roles, '{}') into old from clubs where id = me.club_id;
  foreach k in array array['craque','falta','penalti','escanteio'] loop
    if p_roles ? k and nullif(p_roles->>k, '') is not null then
      if not exists (select 1 from players where id = (p_roles->>k)::uuid and club_id = me.club_id and career = 'jogador') then
        raise exception 'Jogador inválido para %', k;
      end if;
    end if;
  end loop;
  for k, v in select key, value from jsonb_each_text(coalesce(p_roles->'funcoes', '{}')) loop
    if v not in ('livre','finalizador','armador','ponta','marcador','muralha') then raise exception 'Função inválida: %', v; end if;
    if exists (select 1 from players where id = k::uuid and club_id = me.club_id) then f := f || jsonb_build_object(k, v); end if;
  end loop;
  update clubs set match_roles = jsonb_strip_nulls(jsonb_build_object(
      'craque', nullif(p_roles->>'craque', ''), 'falta', nullif(p_roles->>'falta', ''),
      'penalti', nullif(p_roles->>'penalti', ''), 'escanteio', nullif(p_roles->>'escanteio', ''), 'funcoes', f))
   where id = me.club_id;   -- o gatilho clubs_craque_changed dá/tira os pontos
  if nullif(p_roles->>'craque', '') is not null and p_roles->>'craque' is distinct from old->>'craque' then
    perform rel_add((p_roles->>'craque')::uuid, 'tecnico', 6, 'Virou o craque do time');
    insert into locker_messages (club_id, kind, body)
    select me.club_id, 'treinador', nickname || ' é o craque do time: ganhou ' ||
           case when user_id is null then 'reforço de +5 de overall.' else craque_points || ' pontos de atributo (+5 de overall).' end
      from players where id = (p_roles->>'craque')::uuid;
  end if;
  if old ? 'craque' and old->>'craque' is distinct from nullif(p_roles->>'craque', '') then
    perform rel_add((old->>'craque')::uuid, 'tecnico', -5, 'Perdeu o posto de craque');
    insert into locker_messages (club_id, kind, body)
    select me.club_id, 'treinador', nickname || ' deixou de ser o craque e perdeu o que ganhou com o posto.' from players where id = (old->>'craque')::uuid;
  end if;
  return club_match_roles(me.club_id);
end $$;

-- quem já é craque hoje passa a ter o reforço de verdade (antes era só o +5 virtual)
do $$ declare c record; begin
  for c in select id, match_roles->>'craque' pid from clubs where match_roles ? 'craque' loop
    if exists (select 1 from players where id = c.pid::uuid and club_id = c.id) then perform craque_dar(c.pid::uuid); end if;
  end loop;
end $$;

-- só o banco usa essas (gatilhos e set_match_roles); ninguém chama de fora
revoke execute on function craque_dar(uuid), craque_tirar(uuid), clubs_craque_changed(), players_craque_saiu() from public, anon, authenticated;
