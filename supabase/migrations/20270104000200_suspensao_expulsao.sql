-- Suspensão por expulsão: vermelho (direto ou 2º amarelo) tira o jogador da próxima partida do clube.
-- Antes só o 3º amarelo suspendia. Cartões agora só contam para clubes com jogador humano:
-- os clubes 100% da máquina não gravam mais amarelo acumulado, suspensão nem notícia (alivia o banco).
create or replace function cards_after_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status <> 'encerrada' or old.status = 'encerrada' then return new; end if;
  -- 1) quem estava suspenso cumpriu nesta partida do clube (vale pra todos: libera quem já estava suspenso)
  update players set suspended_games = suspended_games - 1
   where club_id in (new.home_club_id, new.away_club_id) and suspended_games > 0;
  -- 2) cartões deste jogo, só dos clubes com humano
  for r in
    select s.player_id, s.club_id, p.nickname, p.yellow_acc, p.world_id, coalesce(s.red, 0) > 0 as expulso
      from match_player_stats s join players p on p.id = s.player_id
     where s.match_id = new.id and (s.yellow > 0 or s.red > 0)
       and exists (select 1 from players h where h.club_id = s.club_id and h.user_id is not null)
  loop
    if r.expulso then   -- o amarelo que virou vermelho não entra na conta dos três
      update players set suspended_games = suspended_games + 1 where id = r.player_id;
      insert into news (world_id, club_id, player_id, kind, title, body)
      values (r.world_id, r.club_id, r.player_id, 'noticia', r.nickname || ' está suspenso',
              'Expulso de campo: ' || r.nickname || ' cumpre suspensão e fica fora da próxima partida.');
    elsif r.yellow_acc + 1 >= 3 then
      update players set yellow_acc = 0, suspended_games = suspended_games + 1 where id = r.player_id;
      insert into news (world_id, club_id, player_id, kind, title, body)
      values (r.world_id, r.club_id, r.player_id, 'noticia', r.nickname || ' está suspenso',
              'Terceiro cartão amarelo: ' || r.nickname || ' cumpre suspensão e fica fora da próxima partida.');
    else
      update players set yellow_acc = yellow_acc + 1 where id = r.player_id;
    end if;
  end loop;
  return new;
end $$;
