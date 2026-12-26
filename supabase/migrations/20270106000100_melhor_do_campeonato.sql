-- Melhor jogador do campeonato: quando uma liga termina, o banco escolhe 3 indicados e o vencedor (prêmio = a letra da série, em ouro).
-- Pontos do ano, só com jogos daquela liga: gol 3, assistência 2, craque do jogo 3 e (nota - 6) por partida.
-- Goleiro não concorre. Precisa ter jogado pelo menos 1/3 das partidas do campeonato.
alter table awards add column if not exists competition_id uuid references competitions(id) on delete cascade;
alter table awards add column if not exists place int;                          -- 1 = vencedor, 2 e 3 = indicados
alter table awards add column if not exists dados jsonb not null default '{}';  -- letra, ano, nome e números do ano
create unique index if not exists awards_melhor_liga on awards (competition_id, place) where kind = 'melhor_liga';
create index if not exists awards_jogador on awards (player_id);

create or replace function eleger_melhor(p_comp uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c record; v record;
begin
  select co.id, co.world_id, co.season_id, d.code, d.name dname, s.year into c
    from competitions co join divisions d on d.id = co.division_id join seasons s on s.id = co.season_id
   where co.id = p_comp and co.kind = 'liga';
  if c.id is null or exists (select 1 from awards where competition_id = p_comp and kind = 'melhor_liga') then return; end if;

  insert into awards (world_id, season_id, competition_id, kind, player_id, club_id, place, value, dados)
  with jogos as (
    select st.player_id, st.club_id, st.goals, st.assists, st.rating, (m.mvp_player_id is not distinct from st.player_id) mvp
      from match_player_stats st join matches m on m.id = st.match_id
     where m.competition_id = p_comp and m.status = 'encerrada'
  ), ano as (
    select player_id, mode() within group (order by club_id) club_id, count(*) jogos, sum(goals) gols, sum(assists) assistencias,
           avg(rating) nota, count(*) filter (where mvp) craque,
           sum(goals) * 3 + sum(assists) * 2 + count(*) filter (where mvp) * 3 + sum(coalesce(rating, 6) - 6) pontos
      from jogos group by player_id
  ), ordem as (
    select a.*, p.nickname, row_number() over (order by a.pontos desc, a.nota desc nulls last, a.gols desc, a.player_id) pos
      from ano a join players p on p.id = a.player_id
     where p.position <> 'GOL' and a.jogos * 3 >= (select max(jogos) from ano)
  )
  select c.world_id, c.season_id, p_comp, 'melhor_liga', player_id, club_id, pos, round(pontos, 1),
         jsonb_build_object('letra', c.code, 'serie', c.dname, 'ano', c.year, 'nome', nickname, 'jogos', jogos, 'gols', gols,
                            'assistencias', assistencias, 'nota', round(nota, 1), 'craque', craque)
    from ordem where pos <= 3;

  select a.player_id, a.club_id, a.dados into v from awards a where a.competition_id = p_comp and a.kind = 'melhor_liga' and a.place = 1;
  if v.player_id is null then return; end if;
  insert into news (world_id, club_id, kind, title, body)
  values (c.world_id, v.club_id, 'premio', (v.dados->>'nome') || ' é o melhor jogador da ' || c.dname || '!',
          'Levou o ' || c.code || ' de ouro de ' || c.year || ': ' || (v.dados->>'gols') || ' gols, ' || (v.dados->>'assistencias')
          || ' assistências e nota média ' || replace(v.dados->>'nota', '.', ',') || '.');
end $$;
revoke execute on function eleger_melhor(uuid) from public, anon, authenticated;

-- a liga encerrou (end_season): escolhe o melhor. Um erro aqui nunca pode travar o fim da temporada.
create or replace function liga_encerrada_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform eleger_melhor(new.id);
  exception when others then raise warning 'melhor do campeonato %: %', new.id, sqlerrm;
  end;
  return null;
end $$;
revoke execute on function liga_encerrada_trg() from public, anon, authenticated;
drop trigger if exists liga_encerrada on competitions;
create trigger liga_encerrada after update of status on competitions for each row
  when (new.kind = 'liga' and new.status = 'encerrada' and old.status is distinct from new.status)
  execute function liga_encerrada_trg();

-- sala de troféus da casa: o que o meu jogador ganhou com os clubes (estava no clube no título, ou jogou aquela campanha) e sozinho
create or replace function sala_de_trofeus() returns jsonb
language sql stable security definer set search_path = public as $$
  with eu as (select my_player_id() id)
  select jsonb_build_object(
    'coletivos', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'titulo', t.title, 'ano', s.year, 'clube', c.short_name) order by s.year, t.created_at)
        from trophies t join seasons s on s.id = t.season_id left join clubs c on c.id = t.club_id, eu
       where t.world_id = (select world_id from players where id = eu.id)
         and (exists (select 1 from career_entries e where e.player_id = eu.id and e.club_id = t.club_id
                         and e.started_at <= t.created_at and (e.ended_at is null or e.ended_at >= t.created_at))
           or exists (select 1 from match_player_stats st join matches m on m.id = st.match_id
                       where st.player_id = eu.id and st.club_id = t.club_id and m.competition_id = t.competition_id))), '[]'),
    'individuais', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'letra', a.dados->>'letra', 'serie', a.dados->>'serie', 'ano', (a.dados->>'ano')::int,
                                          'clube', c.short_name, 'gols', a.dados->'gols', 'assistencias', a.dados->'assistencias', 'nota', a.dados->'nota')
                       order by a.created_at)
        from awards a left join clubs c on c.id = a.club_id, eu
       where a.player_id = eu.id and a.kind = 'melhor_liga' and a.place = 1), '[]'))
$$;
revoke execute on function sala_de_trofeus() from public, anon;
grant execute on function sala_de_trofeus() to authenticated;
