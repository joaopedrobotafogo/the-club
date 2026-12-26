begin;
-- "Dia de Jogo" no lugar de "3 dias" na votação: o voto 14 passa os dias até o próximo jogo de alguém do save
-- (avancar_dias já para no dia do jogo). O voto 3 continua aceito por quem estiver com a página antiga aberta.
alter table cidade_presenca drop constraint if exists cidade_presenca_voto_check;
alter table cidade_presenca add constraint cidade_presenca_voto_check check (voto in (1,3,14));

create or replace function dia_votacao(p_voto int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me players; w worlds; humanos int; online int; votos int; dias int; aviso text; passou int := 0; r jsonb; rv int; rmeu boolean;
begin
  select * into me from players where id = my_player_id();
  if me.id is null then return null; end if;
  select * into w from worlds where id = me.world_id;
  insert into cidade_presenca (player_id, world_id, visto) values (me.id, w.id, clock_timestamp())
  on conflict (player_id) do update set world_id = excluded.world_id, visto = excluded.visto;
  if p_voto in (1,3,14) then update cidade_presenca set voto = p_voto, voto_dia = w.game_date where player_id = me.id;
  elsif p_voto = 0 then update cidade_presenca set voto = null where player_id = me.id;
  end if;
  select count(*) into humanos from players where world_id = w.id and user_id is not null;
  if humanos >= 2 and p_voto in (1,3,14) then
    select * into w from worlds where id = w.id for update;
  end if;
  select count(*), count(*) filter (where voto is not null and voto_dia = w.game_date), min(voto) filter (where voto_dia = w.game_date),
         count(*) filter (where voto_rodada = w.game_date)
    into online, votos, dias, rv from cidade_presenca where world_id = w.id and visto > clock_timestamp() - interval '40 seconds';
  if humanos >= 2 and p_voto in (1,3,14) and online >= 2 and votos = online then
    if exists (select 1 from matches where world_id = w.id and status = 'ao_vivo') then
      aviso := 'Tem jogo rolando agora. Espere a rodada terminar.';
    elsif human_match_due(w.id, w.game_date) then
      aviso := 'Hoje é dia de jogo: o técnico ou todos os online votando começam a rodada.';
    elsif dias = 14 and not exists (select 1 from matches m where m.season_id = w.current_season_id and m.status = 'agendada' and match_has_humans(m)) then
      aviso := 'Ainda não tem jogo marcado. Vote pra passar 1 dia.';
    else
      r := avancar_dias(w.id, dias);
      passou := (r->>'passed')::int; if (r->>'parcial')::boolean then aviso := 'Muitos jogos no caminho: parte já foi. Votem de novo pra continuar.'; end if;
    end if;
    update cidade_presenca set voto = null where world_id = w.id;
    votos := 0;
  end if;
  select (voto_rodada = w.game_date) into rmeu from cidade_presenca where player_id = me.id;
  return jsonb_build_object('humanos', humanos, 'online', online, 'votos', votos, 'passou', passou, 'aviso', aviso,
    'rodada_votos', rv, 'rodada_meu', coalesce(rmeu, false),
    'meu', (select voto from cidade_presenca where player_id = me.id and voto_dia = w.game_date),
    'nomes', (select coalesce(jsonb_agg(p.nickname order by p.nickname), '[]') from cidade_presenca c join players p on p.id = c.player_id
               where c.world_id = w.id and c.visto > clock_timestamp() - interval '40 seconds'));
end $$;

revoke execute on function dia_votacao(int) from public, anon;
grant execute on function dia_votacao(int) to authenticated;
commit;
