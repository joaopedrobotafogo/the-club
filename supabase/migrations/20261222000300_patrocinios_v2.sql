-- Patrocínios v2: cada marca tem prós e contras, as propostas dependem de como o jogador joga e o contrato é assinado à mão.
begin;

alter table patrocinios add column if not exists aplicado jsonb not null default '{}';   -- o que de fato mudou nos atributos (pra desfazer)
alter table patrocinios add column if not exists assinatura text;                         -- desenho da assinatura (PNG em data:)
alter table players add column if not exists patro_xp int not null default 0;            -- % a mais (ou a menos) de XP
update patrocinios set marca = null where marca is not null;                             -- contratos sem assinatura: assinar de novo

drop function if exists patrocinio_marcas();
create function patrocinio_marcas() returns table (marca text, serie text, valor bigint, minimo int, attrs jsonb, xp int, mes jsonb)
language sql immutable as $$
  select a, b, c::bigint, d, e::jsonb, f, g::jsonb from (values
  ('Nike','A',300000,75,       '{"velocidade":4,"chute":3}', 0,  '{"popularidade":4,"imprensa":3,"diretoria":-3,"elenco":-3}'),
  ('Adidas','A',200000,68,     '{"passe_curto":3,"visao":3}', 10, '{"torcida":-2,"imprensa":-2}'),
  ('Puma','A',100000,60,       '{"velocidade":4,"agilidade":3,"forca":-3}', 0, '{"tecnico":-2,"popularidade":2}'),
  ('On','A',50000,52,          '{"resistencia":4}', 5, '{"popularidade":-2}'),
  ('Umbro','B',10000,50,       '{"desarme":3,"marcacao":3}', 0, '{"tecnico":2,"popularidade":-1}'),
  ('New Balance','B',5000,44,  '{"passe_longo":3,"visao":2,"chute":-2}', 0, '{"moral":2}'),
  ('Mizuno','B',3500,38,       '{"precisao":3,"velocidade":-2}', 5, '{}'),
  ('Topper','C',2000,38,       '{"chute":2,"passe_longo":-2}', 0, '{"torcida":2}'),
  ('Joma','C',1500,32,         '{"conducao":3,"agilidade":2,"forca":-2}', 0, '{}'),
  ('Kappa','C',1000,26,        '{}', -5, '{"moral":3,"elenco":2}'),
  ('Kelme','D',800,32,         '{"forca":2,"cabeceio":2,"agilidade":-2}', 0, '{}'),
  ('Dalponte','D',500,22,      '{"passe_curto":3,"passe_longo":-2}', 0, '{"elenco":2}'),
  ('Lotto','D',300,0,          '{}', 3, '{"moral":-1,"popularidade":-1}')
  ) as t(a,b,c,d,e,f,g)
$$;

-- nota de mercado (0 a 100): como o jogador está em tudo
create or replace function patrocinio_nota(p_player uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me players; jogos int; media numeric; ga numeric; cartoes numeric; q numeric; c numeric; r numeric; l numeric; d numeric;
begin
  select * into me from players where id = p_player;
  select count(*), avg(u.rating), avg(u.goals + u.assists), avg(u.yellow + 3 * u.red) into jogos, media, ga, cartoes
    from (select s.* from match_player_stats s join matches m on m.id = s.match_id where s.player_id = p_player order by m.scheduled_at desc nulls last limit 15) u;
  q := greatest(0, least(100, (me.overall - 35) * 2.0));
  c := case when coalesce(jogos, 0) = 0 then 35 else greatest(0, least(100, (media - 5) / 3.0 * 80 + ga * 25)) end;
  r := (me.popularity + me.respect + me.prestige) / 3.0;
  select coalesce(sum(value), 0) / 5.0 / 2 + 50 into l from player_relations where player_id = p_player;
  d := greatest(0, least(100, me.condition - coalesce(cartoes, 0) * 60));
  return jsonb_build_object('nota', round(.35 * q + .25 * c + .15 * r + .15 * l + .10 * d),
    'partes', jsonb_build_object('Qualidade (overall)', round(q), 'Atuações em campo', round(c), 'Fama e respeito', round(r), 'Relações', round(l), 'Forma e disciplina', round(d)));
end $$;

-- soma (ou desfaz) pontos nos atributos, devolvendo o que mudou de verdade (respeita 1 a 99)
create or replace function patrocinio_attrs(p_player uuid, p_delta jsonb, p_sinal int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a jsonb; k text; v text; antes int; depois int; feito jsonb := '{}';
begin
  select attrs into a from players where id = p_player for update;
  for k, v in select * from jsonb_each_text(coalesce(p_delta, '{}')) loop
    antes := coalesce((a->>k)::numeric, 40)::int;
    depois := greatest(1, least(99, antes + p_sinal * v::int));
    a := jsonb_set(a, array[k], to_jsonb(depois));
    feito := feito || jsonb_build_object(k, depois - antes);
  end loop;
  update players set attrs = a where id = p_player;
  return feito;
end $$;

create or replace function patrocinio_tirar(p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c patrocinios;
begin
  select * into c from patrocinios where player_id = p_player and marca is not null for update;
  if not found then return; end if;
  perform patrocinio_attrs(p_player, c.aplicado, -1);
  update players set patro_xp = 0 where id = p_player;
  update patrocinios set marca = null, aplicado = '{}' where player_id = p_player;
end $$;

-- o que a marca faz a cada mês pago (fama, moral e relações)
create or replace function patrocinio_mes(p_player uuid, p_marca text) returns void
language plpgsql security definer set search_path = public as $$
declare m jsonb; k text;
begin
  select mes into m from patrocinio_marcas() x where x.marca = p_marca;
  update players set popularity = greatest(0, least(100, popularity + coalesce((m->>'popularidade')::int, 0))),
                     morale = greatest(0, least(100, morale + coalesce((m->>'moral')::int, 0))) where id = p_player;
  foreach k in array array['tecnico','diretoria','elenco','torcida','imprensa'] loop
    perform rel_add(p_player, k, coalesce((m->>k)::int, 0), 'Patrocínio ' || p_marca);
  end loop;
end $$;

create or replace function patrocinio_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; s text; n jsonb;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Entre em um save'; end if;
  s := case when me.career = 'treinador' then null else patrocinio_serie(me.id) end;
  n := patrocinio_nota(me.id);
  return n || jsonb_build_object('serie', s,
    'contrato', (select jsonb_build_object('marca', c.marca, 'valor', c.valor, 'prox', c.prox, 'total', c.total, 'assinatura', c.assinatura) from patrocinios c where c.player_id = me.id and c.marca is not null),
    'ofertas', coalesce((select jsonb_agg(jsonb_build_object('marca', m.marca, 'valor', m.valor, 'minimo', m.minimo, 'liberada', (n->>'nota')::int >= m.minimo, 'attrs', m.attrs, 'xp', m.xp, 'mes', m.mes) order by m.valor desc)
                         from patrocinio_marcas() m where m.serie = s), '[]'::jsonb));
end $$;

drop function if exists patrocinio_assinar(text);
create or replace function patrocinio_assinar(p_marca text, p_assinatura text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; s text; o record; atual patrocinios; hoje date; prox_dia date; pago bigint := 0; feito jsonb;
begin
  select * into me from players where id = my_player_id() for update;
  if me.id is null then raise exception 'Entre em um save'; end if;
  if me.career = 'treinador' then raise exception 'Patrocínio de chuteira é pra quem joga'; end if;
  if p_assinatura is null or p_assinatura not like 'data:image/png;base64,%' or length(p_assinatura) > 120000 then raise exception 'Assine o contrato'; end if;
  s := patrocinio_serie(me.id);
  select * into o from patrocinio_marcas() m where m.marca = p_marca and m.serie = s;
  if not found or (patrocinio_nota(me.id)->>'nota')::int < o.minimo then raise exception 'Essa marca não fez proposta pra você'; end if;
  select game_date into hoje from worlds where id = me.world_id;
  select * into atual from patrocinios where player_id = me.id for update;
  if atual.marca = o.marca then raise exception 'Você já tem contrato com essa marca'; end if;
  perform patrocinio_tirar(me.id);
  feito := patrocinio_attrs(me.id, o.attrs, 1);
  update players set patro_xp = o.xp where id = me.id;
  if atual.player_id is not null and atual.prox > hoje then
    prox_dia := atual.prox;
  else
    pago := o.valor; prox_dia := (hoje + interval '1 month')::date;
    update players set money = money + pago where id = me.id;
    perform patrocinio_mes(me.id, o.marca);
  end if;
  insert into patrocinios (player_id, world_id, marca, serie, valor, prox, total, aplicado, assinatura)
  values (me.id, me.world_id, o.marca, s, o.valor, prox_dia, pago, feito, p_assinatura)
  on conflict (player_id) do update set marca = excluded.marca, serie = excluded.serie, valor = excluded.valor, prox = excluded.prox,
    total = patrocinios.total + excluded.total, aplicado = excluded.aplicado, assinatura = excluded.assinatura;
  return jsonb_build_object('pago', pago, 'prox', prox_dia);
end $$;

create or replace function patrocinio_encerrar() returns void
language sql security definer set search_path = public as $$
  select patrocinio_tirar(my_player_id())
$$;

create or replace function patrocinio_pagar() returns trigger
language plpgsql security definer set search_path = public as $$
declare p patrocinios; d date;
begin
  for p in select * from patrocinios where world_id = new.id and marca is not null and prox <= new.game_date for update loop
    if patrocinio_serie(p.player_id) is distinct from p.serie then
      perform patrocinio_tirar(p.player_id);
      insert into day_news (player_id, day, kind, title, body) values (p.player_id, new.game_date, 'patrocinio', 'Contrato com a ' || p.marca || ' encerrado',
        'Você mudou de divisão. Veja as novas propostas em Meu jogador.');
    else
      d := p.prox;
      while d <= new.game_date loop
        update players set money = money + p.valor where id = p.player_id;
        update patrocinios set total = total + p.valor where player_id = p.player_id;
        perform patrocinio_mes(p.player_id, p.marca);
        d := (d + interval '1 month')::date;
      end loop;
      update patrocinios set prox = d where player_id = p.player_id;
      insert into day_news (player_id, day, kind, title, body) values (p.player_id, new.game_date, 'patrocinio', 'Patrocínio da ' || p.marca || ' na conta', brl(p.valor) || ' caíram no seu ClubBank.');
    end if;
  end loop;
  return null;
end $$;

-- o XP ganho em treino e jogo leva o bônus (ou a perda) da marca
create or replace function grant_xp(p_player uuid, p_amount int, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p players; ups int := 0;
begin
  select * into p from players where id = p_player for update;
  if p_amount > 0 then p_amount := round(p_amount * (100 + p.patro_xp) / 100.0); end if;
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

revoke execute on function patrocinio_nota(uuid), patrocinio_attrs(uuid, jsonb, int), patrocinio_tirar(uuid), patrocinio_mes(uuid, text), patrocinio_pagar() from public, anon, authenticated;
revoke execute on function patrocinio_status(), patrocinio_assinar(text, text), patrocinio_encerrar() from public, anon;
grant execute on function patrocinio_status(), patrocinio_assinar(text, text), patrocinio_encerrar() to authenticated;

commit;
