-- Escudos oficiais (Wikimedia Commons) dos 19 clubes estrangeiros e do Anápolis. O Colo-Colo fica com o desenho genérico:
-- lá só tem os escudos antigos (1925 e 1947).
create or replace function escudo_estrangeiro(p_tag text) returns text
language sql immutable set search_path = public as $$
  select case p_tag
    when 'RIV' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Club_Atl%C3%A9tico_River_Plate_logo.svg/330px-Club_Atl%C3%A9tico_River_Plate_logo.svg.png'   -- River Plate
    when 'BOC' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Boca_Juniors_logo18.svg/330px-Boca_Juniors_logo18.svg.png'   -- Boca Juniors
    when 'RAC' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/56/Escudo_de_Racing_Club_%282014%29.svg/330px-Escudo_de_Racing_Club_%282014%29.svg.png'   -- Racing
    when 'EST' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b2/Estudiantes_de_la_Plata_crest_%282025%29.svg/330px-Estudiantes_de_la_Plata_crest_%282025%29.svg.png'   -- Estudiantes
    when 'PEN' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Escudo_del_Club_Atl%C3%A9tico_Pe%C3%B1arol.svg/330px-Escudo_del_Club_Atl%C3%A9tico_Pe%C3%B1arol.svg.png'   -- Peñarol
    when 'NAC' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Club_Nacional_de_Football_logo.svg/330px-Club_Nacional_de_Football_logo.svg.png'   -- Nacional
    when 'ATN' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Atletico_Nacional_Logo.svg/330px-Atletico_Nacional_Logo.svg.png'   -- Atl. Nacional
    when 'LDU' then 'https://upload.wikimedia.org/wikipedia/commons/e/e0/Liga_Deportiva_Universitaria_de_Quito.png'   -- LDU Quito
    when 'IDV' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Club_de_Alto_Rendimiento_Especializado_Independiente_del_Valle_logo.svg/330px-Club_de_Alto_Rendimiento_Especializado_Independiente_del_Valle_logo.svg.png'   -- Ind. del Valle
    when 'IND' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Escudo_del_Club_Atl%C3%A9tico_Independiente_de_Avellaneda.svg/330px-Escudo_del_Club_Atl%C3%A9tico_Independiente_de_Avellaneda.svg.png'   -- Independiente
    when 'SLO' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d7/Escudo_San_Lorenzo_2026.svg/330px-Escudo_San_Lorenzo_2026.svg.png'   -- San Lorenzo
    when 'VEL' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/Escudo_del_Club_Atl%C3%A9tico_V%C3%A9lez_Sarsfield.svg/330px-Escudo_del_Club_Atl%C3%A9tico_V%C3%A9lez_Sarsfield.svg.png'   -- Vélez
    when 'TAL' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Escudo_Talleres_2015.svg/330px-Escudo_Talleres_2015.svg.png'   -- Talleres
    when 'OLI' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Club_Olimpia_logo_%28official%29.svg/330px-Club_Olimpia_logo_%28official%29.svg.png'   -- Olimpia
    when 'CCP' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Escudo_del_Club_Cerro_Porte%C3%B1o.svg/330px-Escudo_del_Club_Cerro_Porte%C3%B1o.svg.png'   -- Cerro Porteño
    when 'UCH' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Emblema_del_Club_Universidad_de_Chile.png/330px-Emblema_del_Club_Universidad_de_Chile.png'   -- U. de Chile
    when 'MIL' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Millonarios_F%C3%BAtbol_Club_logo.svg/330px-Millonarios_F%C3%BAtbol_Club_logo.svg.png'   -- Millonarios
    when 'BSC' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/Barcelona_Sporting_Club_%28Guayaquil%2C_Ecuador%29_logo.svg/330px-Barcelona_Sporting_Club_%28Guayaquil%2C_Ecuador%29_logo.svg.png'   -- Barcelona SC
    when 'ALI' then 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Escudo_Alianza_Lima.svg/330px-Escudo_Alianza_Lima.svg.png'   -- Alianza Lima
  end
$$;

-- saves novos já nascem com eles
create or replace function clube_com_escudo() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.kind = 'real' and new.crest_url is null then
    if new.continental then new.crest_url := escudo_estrangeiro(new.tag);
    elsif new.division_id is not null then
      new.crest_url := coalesce(escudo_oficial(new.tag), case when new.tag = 'ANA' then 'https://upload.wikimedia.org/wikipedia/commons/7/78/An%C3%A1polis_FC_escudo.png' end);
    end if;
  end if;
  return new;
end $$;

-- saves que já existem: só preenche quem está sem imagem
update clubs set crest_url = escudo_estrangeiro(tag)
 where kind = 'real' and continental and crest_url is null and crest_path is null and escudo_estrangeiro(tag) is not null;
update clubs set crest_url = 'https://upload.wikimedia.org/wikipedia/commons/7/78/An%C3%A1polis_FC_escudo.png'
 where kind = 'real' and not continental and tag = 'ANA' and short_name = 'Anápolis' and crest_url is null and crest_path is null;
