-- Cada marca pede coisas específicas (no lugar da nota de mercado). Vale pra assinar; contrato assinado continua.
begin;

drop function if exists patrocinio_nota(uuid);
drop function if exists patrocinio_marcas();
create function patrocinio_marcas() returns table (marca text, serie text, valor bigint, req jsonb, attrs jsonb, xp int, mes jsonb)
language sql immutable as $$
  select a, b, c::bigint, d::jsonb, e::jsonb, f, g::jsonb from (values
  ('Nike','A',300000,
     '{"gol":{"defesas":28,"popularidade":50},"def":{"jogos_sem_sofrer":10,"popularidade":50},"meia":{"participacoes":22,"popularidade":50},"ata":{"gols":22,"popularidade":50}}',
     '{"velocidade":4,"chute":3}', 0, '{"popularidade":4,"imprensa":3,"diretoria":-3,"elenco":-3}'),
  ('Adidas','A',200000,
     '{"gol":{"jogos_sem_sofrer":8,"nota":6.2},"def":{"desarmes":6,"nota":6.4},"meia":{"assistencias":6,"nota":7.0},"ata":{"assistencias":6,"nota":7.0}}',
     '{"passe_curto":3,"visao":3}', 10, '{"torcida":-2,"imprensa":-2}'),
  ('Puma','A',100000,
     '{"gol":{"reflexos":70,"defesas":22},"def":{"velocidade":68,"desarmes":5},"meia":{"velocidade":68,"participacoes":16},"ata":{"velocidade":70,"gols":18}}',
     '{"velocidade":4,"agilidade":3,"forca":-3}', 0, '{"tecnico":-2,"popularidade":2}'),
  ('On','A',50000,
     '{"gol":{"jogos":20,"forma":80},"def":{"jogos":20,"forma":80},"meia":{"jogos":20,"forma":80},"ata":{"jogos":20,"forma":80}}',
     '{"resistencia":4}', 5, '{"popularidade":-2}'),
  ('Umbro','B',10000,
     '{"gol":{"defesas":18,"tecnico":20},"def":{"desarmes":4,"tecnico":20},"meia":{"desarmes":2,"tecnico":20},"ata":{"participacoes":14,"tecnico":20}}',
     '{"desarme":3,"marcacao":3}', 0, '{"tecnico":2,"popularidade":-1}'),
  ('New Balance','B',5000,
     '{"gol":{"jogos":16,"nota":6.1},"def":{"passes_chave":6,"nota":6.3},"meia":{"passes_chave":16,"nota":6.8},"ata":{"passes_chave":8,"nota":6.8}}',
     '{"passe_longo":3,"visao":2,"chute":-2}', 0, '{"moral":2}'),
  ('Mizuno','B',3500,
     '{"gol":{"jogos":15,"cartoes_max":2},"def":{"jogos":15,"cartoes_max":4},"meia":{"jogos":15,"cartoes_max":2},"ata":{"jogos":15,"cartoes_max":2}}',
     '{"precisao":3,"velocidade":-2}', 5, '{}'),
  ('Topper','C',2000,
     '{"gol":{"defesas":12,"torcida":10},"def":{"desarmes":3,"torcida":10},"meia":{"participacoes":8,"torcida":10},"ata":{"gols":8,"torcida":10}}',
     '{"chute":2,"passe_longo":-2}', 0, '{"torcida":2}'),
  ('Joma','C',1500,
     '{"gol":{"jogos_sem_sofrer":3},"def":{"participacoes":3},"meia":{"participacoes":6},"ata":{"participacoes":8}}',
     '{"conducao":3,"agilidade":2,"forca":-2}', 0, '{}'),
  ('Kappa','C',1000,
     '{"gol":{"elenco":10,"moral":60,"jogos":5},"def":{"elenco":10,"moral":60,"jogos":5},"meia":{"elenco":10,"moral":60,"jogos":5},"ata":{"elenco":10,"moral":60,"jogos":5}}',
     '{}', -5, '{"moral":3,"elenco":2}'),
  ('Kelme','D',800,
     '{"gol":{"defesas":6},"def":{"desarmes":2},"meia":{"participacoes":3},"ata":{"gols":3}}',
     '{"forca":2,"cabeceio":2,"agilidade":-2}', 0, '{}'),
  ('Dalponte','D',500,
     '{"gol":{"jogos":4},"def":{"passes_chave":2},"meia":{"passes_chave":4},"ata":{"passes_chave":2}}',
     '{"passe_curto":3,"passe_longo":-2}', 0, '{"elenco":2}'),
  ('Lotto','D',300,
     '{"gol":{},"def":{},"meia":{},"ata":{}}',
     '{}', 3, '{"moral":-1,"popularidade":-1}')
  ) as t(a,b,c,d,e,f,g)
$$;

-- grupo da posição: cada um é cobrado pelo que faz em campo
create or replace function patrocinio_grupo(p_position text) returns text
language sql immutable as $$
  select case p_position when 'GOL' then 'gol' when 'MEI' then 'meia' when 'PON' then 'ata' when 'ATA' then 'ata' else 'def' end
$$;

-- os números que as marcas olham: só a temporada atual, nos jogos pelo clube da série em que o jogador está
create or replace function patrocinio_fatos(p_player uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('jogos', count(u.match_id), 'gols', coalesce(sum(u.goals), 0), 'assistencias', coalesce(sum(u.assists), 0),
      'participacoes', coalesce(sum(u.goals + u.assists), 0), 'passes_chave', coalesce(sum(u.key_passes), 0), 'desarmes', coalesce(sum(u.tackles), 0),
      'defesas', coalesce(sum(u.saves), 0), 'jogos_sem_sofrer', count(*) filter (where u.sofridos = 0),
      'nota', coalesce(round(avg(u.rating), 1), 0),
      'cartoes_max', coalesce(sum(u.yellow + u.red), 0))
    || (select jsonb_build_object('popularidade', p.popularity, 'moral', p.morale, 'forma', p.condition, 'velocidade', coalesce((p.attrs->>'velocidade')::int, 40), 'reflexos', coalesce((p.attrs->>'reflexos')::int, 40))
        from players p where p.id = p_player)
    || (select jsonb_object_agg(k, rel_get(p_player, k)) from unnest(array['tecnico','elenco','torcida']) k)
  from (select s.*, case when s.club_id = m.home_club_id then m.away_goals else m.home_goals end as sofridos
          from match_player_stats s join matches m on m.id = s.match_id
         where s.player_id = p_player and m.status = 'encerrada' and s.minutes > 0
           and m.season_id = (select w.current_season_id from worlds w where w.id = m.world_id)
           and exists (select 1 from competition_entries e
                         join competitions c on c.id = e.competition_id and c.kind = 'liga' and c.season_id = m.season_id
                         join divisions d on d.id = c.division_id
                        where e.club_id = s.club_id and d.code = patrocinio_serie(p_player))) u
$$;

-- cada exigência da marca com o quanto o jogador tem hoje ("_max" é teto: tem que ficar até aquele número)
create or replace function patrocinio_requisitos(p_req jsonb, p_fatos jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', key, 'alvo', value::numeric, 'atual', coalesce((p_fatos->>key)::numeric, 0),
      'ok', case when key like '%\_max' then coalesce((p_fatos->>key)::numeric, 0) <= value::numeric else coalesce((p_fatos->>key)::numeric, 0) >= value::numeric end) order by key), '[]'::jsonb)
  from jsonb_each_text(p_req)
$$;

create or replace function patrocinio_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; s text; f jsonb;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then raise exception 'Entre em um save'; end if;
  s := case when me.career = 'treinador' then null else patrocinio_serie(me.id) end;
  f := patrocinio_fatos(me.id);
  return jsonb_build_object('serie', s, 'posicao', me.position,
    'contrato', (select jsonb_build_object('marca', c.marca, 'valor', c.valor, 'prox', c.prox, 'total', c.total, 'assinatura', c.assinatura) from patrocinios c where c.player_id = me.id and c.marca is not null),
    'ofertas', coalesce((select jsonb_agg(jsonb_build_object('marca', m.marca, 'valor', m.valor, 'requisitos', patrocinio_requisitos(m.req->patrocinio_grupo(me.position), f), 'attrs', m.attrs, 'xp', m.xp, 'mes', m.mes) order by m.valor desc)
                         from patrocinio_marcas() m where m.serie = s), '[]'::jsonb));
end $$;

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
  if not found or exists (select 1 from jsonb_array_elements(patrocinio_requisitos(o.req->patrocinio_grupo(me.position), patrocinio_fatos(me.id))) x where not (x->>'ok')::boolean)
    then raise exception 'Essa marca não fez proposta pra você'; end if;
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

-- o contrato atravessa temporadas e mudanças de série: só acaba quando o jogador troca ou encerra
create or replace function patrocinio_pagar() returns trigger
language plpgsql security definer set search_path = public as $$
declare p patrocinios; d date;
begin
  for p in select * from patrocinios where world_id = new.id and marca is not null and prox <= new.game_date for update loop
    d := p.prox;
    while d <= new.game_date loop
      update players set money = money + p.valor where id = p.player_id;
      update patrocinios set total = total + p.valor where player_id = p.player_id;
      perform patrocinio_mes(p.player_id, p.marca);
      d := (d + interval '1 month')::date;
    end loop;
    update patrocinios set prox = d where player_id = p.player_id;
    insert into day_news (player_id, day, kind, title, body) values (p.player_id, new.game_date, 'patrocinio', 'Patrocínio da ' || p.marca || ' na conta', brl(p.valor) || ' caíram no seu ClubBank.');
  end loop;
  return null;
end $$;

revoke execute on function patrocinio_fatos(uuid) from public, anon, authenticated;

commit;
