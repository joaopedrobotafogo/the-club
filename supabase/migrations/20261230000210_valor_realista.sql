-- Valor de mercado realista p/ jogadores sem dado do SoFIFA (Gabigol valia € 110 mi).
-- Curva mais suave (x1,19/ponto) e overall acima de 78 conta pela metade; SoFIFA continua mandando nos que têm.
begin;
create or replace function npc_value(p_ovr int, p_age int) returns bigint language sql immutable as $$
  select greatest(5000, least(150000000, round(1200000 * exp(0.17 * (case when p_ovr > 78 then 78 + (p_ovr - 78) * 0.5 else p_ovr end - 70)) *
         case when p_age <= 23 then 1.4 when p_age >= 34 then 0.3 when p_age >= 31 then 0.6 else 1 end / 1000) * 1000))::bigint
$$;
update players set attrs = attrs where user_id is null;
update players p set market_value = s.value
  from (select distinct on (p2.id) p2.id, s2.value from players p2
          join clubs c on c.world_id = p2.world_id and c.kind = 'real'
          join real_sofifa s2 on s2.tag = c.tag and s2.wiki = p2.wiki_title
         where p2.is_real and p2.user_id is null and s2.value > 0 order by p2.id) s
 where p.id = s.id;
update contracts k set release_clause = greatest(p.market_value * 2, 50000)
  from players p where k.player_id = p.id and k.status = 'ativo' and p.user_id is null and p.career = 'jogador';
commit;
