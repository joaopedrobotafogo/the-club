-- Melhor do campeonato vira evento no calendário: 2 dias depois do último jogo da temporada (contando as finais das copas).
-- Os indicados continuam escolhidos quando a liga encerra, mas o resultado (cena, notícia e sala de troféus) só sai no dia do evento.
alter table awards add column if not exists gala date;
create index if not exists awards_gala on awards (world_id, gala) where kind = 'melhor_liga';

-- último dia de jogo da temporada + 2. As finais entram pela data já reservada em competitions.format, antes de os finalistas existirem
create or replace function data_da_gala(p_season uuid) returns date
language sql stable security definer set search_path = public as $$
  select greatest(
    (select match_day(max(scheduled_at)) from matches where season_id = p_season),
    (select max(x.d::date) from competitions c, jsonb_array_elements(c.format->'stages') s, jsonb_array_elements_text(s->'d') x(d)
      where c.season_id = p_season and jsonb_typeof(c.format->'stages') = 'array' and jsonb_typeof(s->'d') = 'array')) + 2
$$;
revoke execute on function data_da_gala(uuid) from public, anon, authenticated;

-- o evento que aparece no calendário: o que já tem indicados e ainda não passou, ou a data prevista da temporada atual
create or replace function proxima_gala(p_world uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with w as (select id, game_date, current_season_id from worlds where id = p_world), g as (
    (select a.gala d, (a.dados->>'ano')::int ano, true pronta from awards a, w
      where a.world_id = w.id and a.kind = 'melhor_liga' and a.gala >= w.game_date order by a.gala limit 1)
    union all
    (select data_da_gala(s.id), s.year, false from w join seasons s on s.id = w.current_season_id where s.status = 'andamento')
  )
  select jsonb_build_object('date', g.d, 'days', g.d - w.game_date, 'ano', g.ano, 'pronta', g.pronta)
    from g, w where g.d >= w.game_date order by g.pronta desc limit 1
$$;
revoke execute on function proxima_gala(uuid) from public, anon, authenticated;

-- escolhe os 3 e marca o dia da cerimônia (a notícia saiu daqui: ver gala_do_dia)
create or replace function eleger_melhor(p_comp uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c record; dia date;
begin
  select co.id, co.world_id, co.season_id, d.code, d.name dname, s.year, w.game_date into c
    from competitions co join divisions d on d.id = co.division_id join seasons s on s.id = co.season_id join worlds w on w.id = co.world_id
   where co.id = p_comp and co.kind = 'liga';
  if c.id is null or exists (select 1 from awards where competition_id = p_comp and kind = 'melhor_liga') then return; end if;
  dia := greatest(data_da_gala(c.season_id), c.game_date + 1);

  insert into awards (world_id, season_id, competition_id, kind, player_id, club_id, place, value, gala, dados)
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
  select c.world_id, c.season_id, p_comp, 'melhor_liga', player_id, club_id, pos, round(pontos, 1), dia,
         jsonb_build_object('letra', c.code, 'serie', c.dname, 'ano', c.year, 'nome', nickname, 'jogos', jogos, 'gols', gols,
                            'assistencias', assistencias, 'nota', round(nota, 1), 'craque', craque)
    from ordem where pos <= 3;
end $$;
revoke execute on function eleger_melhor(uuid) from public, anon, authenticated;

-- chegou o dia da cerimônia: sai a notícia de cada série. Um erro aqui nunca pode travar a passagem do dia.
create or replace function gala_do_dia() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    insert into news (world_id, club_id, kind, title, body)
    select a.world_id, a.club_id, 'premio', (a.dados->>'nome') || ' é o melhor jogador da ' || (a.dados->>'serie') || '!',
           'Levou o ' || (a.dados->>'letra') || ' de ouro de ' || (a.dados->>'ano') || ': ' || (a.dados->>'gols') || ' gols, ' || (a.dados->>'assistencias')
           || ' assistências e nota média ' || replace(a.dados->>'nota', '.', ',') || '.'
      from awards a
     where a.world_id = new.id and a.kind = 'melhor_liga' and a.place = 1 and a.gala > old.game_date and a.gala <= new.game_date;
  exception when others then raise warning 'gala do mundo %: %', new.id, sqlerrm;
  end;
  return null;
end $$;
revoke execute on function gala_do_dia() from public, anon, authenticated;
drop trigger if exists gala_do_dia on worlds;
create trigger gala_do_dia after update of game_date on worlds for each row
  when (new.game_date > old.game_date) execute function gala_do_dia();

-- Mudanças pontuais em funções grandes, em cima da versão que está no banco. Se o trecho não for achado, para tudo.
do $mig$
declare x record; def text;
begin
  for x in select * from (values
    -- o calendário mostra o evento
    ('game_calendar()', $a$'next_round_date', (select$a$, $b$'gala', proxima_gala(w.id),
    'next_round_date', (select$b$),
    -- passar vários dias de uma vez para no dia da cerimônia
    ('avancar_dias(uuid,integer)', $a$perform reveal_nights(w.id, w.game_date);$a$, $b$perform reveal_nights(w.id, w.game_date);
    exit when exists (select 1 from awards where world_id = w.id and kind = 'melhor_liga' and gala = w.game_date);   -- dia da premiação$b$),
    -- sem jogo marcado, mas com cerimônia pela frente: a votação de pular os dias vale
    ('dia_votacao(integer)', $a$elsif dias = 14 and not exists ($a$, $b$elsif dias = 14 and not exists (select 1 from awards where world_id = w.id and kind = 'melhor_liga' and gala > w.game_date) and not exists ($b$),
    -- o troféu só entra na sala depois da cerimônia
    ('sala_de_trofeus()', $a$a.kind = 'melhor_liga' and a.place = 1$a$, $b$a.kind = 'melhor_liga' and a.place = 1
         and (a.gala is null or a.gala <= (select game_date from worlds where id = a.world_id))$b$)
  ) v(fn, de, para) loop
    def := pg_get_functiondef(x.fn::regprocedure);
    if position(x.para in def) > 0 then continue; end if;   -- já aplicado
    if (length(def) - length(replace(def, x.de, ''))) <> length(x.de) then raise exception 'trecho não encontrado (ou repetido) em %', x.fn; end if;
    execute replace(def, x.de, x.para);
  end loop;
end $mig$;
