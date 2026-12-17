-- Criar save estourava o limite de 8 s do banco ("canceling statement due to statement timeout").
-- 1) Uns 5 s eram dos gatilhos de tempo real (live_*): montar o mundo faz milhares de updates um a um e cada
--    um disparava um aviso. Durante a criação ninguém está olhando aquele mundo, então os avisos ficam
--    desligados só dentro da criação (variável local da transação).
-- 2) Mesmo assim sobrava pouca folga (~7 s), então a criação foi dividida em duas chamadas:
--    create_save (mundo + elencos reais) e finish_save (SoFIFA, calibração e sorteio da tabela).
--    O site chama as duas em seguida; se a segunda falhar, ela roda de novo quando o dono entra no save.

alter table worlds add column if not exists pronto boolean not null default true;

create or replace function live_pulse_trg()
returns trigger language plpgsql security definer set search_path = public as $$
declare t text := tg_argv[0]; how text := tg_argv[1]; r record; expr text; cexpr text := 'null::uuid';
begin
  if current_setting('theclub.sem_live', true) = '1' then return null; end if;   -- carga em massa (criar save)
  expr := case how
    when 'world'  then 'x.world_id'
    when 'self'   then 'x.id'
    when 'club'   then '(select c.world_id from clubs c where c.id = x.club_id)'
    when 'clubw'  then '(select c.world_id from clubs c where c.id = x.club_id)'
    when 'player' then '(select p.world_id from players p where p.id = x.player_id)'
    when 'match'  then '(select m.world_id from matches m where m.id = x.match_id)'
  end;
  if how in ('club') then cexpr := 'x.club_id'; end if;
  for r in execute format('select distinct %s as w, %s as c from nt x limit 50', expr, cexpr) loop
    perform live_emit(r.w, t, r.c);
  end loop;
  return null;
end $$;

-- 1ª parte: mundo, clubes e elencos reais
create or replace function create_save(p_name text, p_year integer default 2027)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w uuid; n int; nm text := nullif(trim(p_name), '');
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select count(*) into n from (select world_id from players where user_id = auth.uid() union select id from worlds where owner_id = auth.uid()
                               and not exists (select 1 from players p where p.world_id = worlds.id and p.user_id is not null and p.user_id <> auth.uid())) x;
  if n >= 5 then raise exception 'Você já tem 5 saves. Apague um para começar outro.'; end if;
  if exists (select 1 from worlds where owner_id = auth.uid() and created_at > now() - interval '30 seconds') then raise exception 'Espere um pouco antes de criar outro save'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if char_length(coalesce(nm, '')) > 40 then raise exception 'Nome até 40 letras'; end if;
  perform set_config('theclub.sem_live', '1', true);   -- sem avisos de tempo real enquanto o mundo é montado
  w := seed_world(coalesce(nm, 'Save ' || (n + 1)), p_year, auth.uid());
  -- todo save novo começa em 1º de janeiro do ano da temporada (a tabela é montada a partir daí)
  update worlds set invite_code = save_code(), game_date = make_date(p_year, 1, 1), pronto = false where id = w;
  insert into account_state (user_id, active_world) values (auth.uid(), w)
  on conflict (user_id) do update set active_world = excluded.active_world, updated_at = now();
  insert into save_visits (user_id, world_id) values (auth.uid(), w) on conflict do nothing;
  perform apply_real_squads(w);
  return jsonb_build_object('world', w, 'code', (select invite_code from worlds where id = w), 'pronto', false);
end $$;

-- 2ª parte: notas do SoFIFA, calibração por série e sorteio da temporada. Só o dono, e só uma vez.
create or replace function finish_save(p_world uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w worlds;
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select * into w from worlds where id = p_world for update;
  if w.id is null then raise exception 'Save não encontrado'; end if;
  if w.pronto then return jsonb_build_object('world', w.id, 'pronto', true); end if;
  if w.owner_id <> auth.uid() then raise exception 'Só quem criou o save termina de montar'; end if;
  perform set_config('theclub.sem_live', '1', true);
  insert into account_state (user_id, active_world) values (auth.uid(), w.id)
  on conflict (user_id) do update set active_world = excluded.active_world, updated_at = now();
  perform apply_sofifa(w.id); perform apply_calibracao(w.id);
  if (select s.status from seasons s where s.id = w.current_season_id) = 'pre' then perform start_season(); end if;
  update worlds set pronto = true where id = w.id;
  perform set_config('theclub.sem_live', '0', true);
  perform live_emit(w.id, 'mundo', null);
  return jsonb_build_object('world', w.id, 'pronto', true);
end $$;
revoke execute on function finish_save(uuid) from public, anon;
grant execute on function finish_save(uuid) to authenticated;
