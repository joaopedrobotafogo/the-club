-- Escudos oficiais em todos os saves: o save novo criava os clubes reais sem o escudo (aparecia um genérico).
-- Só mexe em clube real de série (division_id preenchido) que não tenha escudo enviado nem oficial.
create or replace function escudo_oficial(p_tag text) returns text language sql immutable set search_path = public as $$
  select url from (values
    ('FLA','https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Clube_de_Regatas_do_Flamengo_logo.svg/330px-Clube_de_Regatas_do_Flamengo_logo.svg.png'),
    ('PAL','https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Sociedade_Esportiva_Palmeiras_logo_%281_red_star%29.svg/330px-Sociedade_Esportiva_Palmeiras_logo_%281_red_star%29.svg.png'),
    ('BOT','https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Botafogo_de_Futebol_e_Regatas_logo.svg/330px-Botafogo_de_Futebol_e_Regatas_logo.svg.png'),
    ('COR','https://thumb.wikimedia.org/wikipedia/pt/thumb/b/b4/Corinthians_simbolo.png/330px-Corinthians_simbolo.png'),
    ('SAO','https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/S%C3%A3o_Paulo_Futebol_Clube_logo_%282022%29.svg/330px-S%C3%A3o_Paulo_Futebol_Clube_logo_%282022%29.svg.png'),
    ('CAM','https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Clube_Atl%C3%A9tico_Mineiro_logo.svg/330px-Clube_Atl%C3%A9tico_Mineiro_logo.svg.png'),
    ('FLU','https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Fluminense_Football_Club.svg/330px-Fluminense_Football_Club.svg.png'),
    ('GRE','https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Gremio_logo.svg/330px-Gremio_logo.svg.png'),
    ('INT','https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Sport_Club_Internacional_logo.svg/330px-Sport_Club_Internacional_logo.svg.png'),
    ('CRU','https://thumb.wikimedia.org/wikipedia/commons/thumb/9/90/Cruzeiro_Esporte_Clube_%28logo%29.svg/330px-Cruzeiro_Esporte_Clube_%28logo%29.svg.png'),
    ('VAS','https://thumb.wikimedia.org/wikipedia/pt/thumb/8/8b/EscudoDoVascoDaGama.svg/330px-EscudoDoVascoDaGama.svg.png'),
    ('SAN','https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Santos_Futebol_Clube_logo_%28with_stars_and_crown%29.png/330px-Santos_Futebol_Clube_logo_%28with_stars_and_crown%29.png'),
    ('BAH','https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/Esporte_Clube_Bahia_logo.svg/330px-Esporte_Clube_Bahia_logo.svg.png'),
    ('CAP','https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Athletico_Paranaense_%28Logo_2019%29.svg/330px-Athletico_Paranaense_%28Logo_2019%29.svg.png'),
    ('RBB','https://thumb.wikimedia.org/wikipedia/pt/thumb/9/9e/RedBullBragantino.png/330px-RedBullBragantino.png'),
    ('FOR','https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Fortaleza_Esporte_Clube_logo.svg/330px-Fortaleza_Esporte_Clube_logo.svg.png'),
    ('VIT','https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Esporte_Clube_Vit%C3%B3ria_%282024%29.svg/330px-Esporte_Clube_Vit%C3%B3ria_%282024%29.svg.png'),
    ('CFC','https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Coritiba_Foot_Ball_Club_logo.svg/330px-Coritiba_Foot_Ball_Club_logo.svg.png'),
    ('SPO','https://thumb.wikimedia.org/wikipedia/pt/thumb/1/1a/Sport-clube-recife.svg/330px-Sport-clube-recife.svg.png'),
    ('CEA','https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Cear%C3%A1_Sporting_Club_logo.svg/330px-Cear%C3%A1_Sporting_Club_logo.svg.png'),
    ('MIR','https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Mirassol_Futebol_Clube_logo_%283_stars%29.png/330px-Mirassol_Futebol_Clube_logo_%283_stars%29.png'),
    ('REM','https://thumb.wikimedia.org/wikipedia/commons/thumb/7/70/Clube_do_Remo.svg/330px-Clube_do_Remo.svg.png'),
    ('CHA','https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Logo_Associa%C3%A7%C3%A3o_Chapecoense_de_Futebol.svg/330px-Logo_Associa%C3%A7%C3%A3o_Chapecoense_de_Futebol.svg.png'),
    ('GOI','https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Goi%C3%A1s_Esporte_Clube_logo.svg/330px-Goi%C3%A1s_Esporte_Clube_logo.svg.png'),
    ('JUV','https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2d/Esporte_Clube_Juventude_logo.svg/330px-Esporte_Clube_Juventude_logo.svg.png'),
    ('AME','https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Am%C3%A9rica_Futebol_Clube_%28Belo_Horizonte%2C_Minas_Gerais%29_logo.svg/330px-Am%C3%A9rica_Futebol_Clube_%28Belo_Horizonte%2C_Minas_Gerais%29_logo.svg.png'),
    ('CUI','https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Cuiab%C3%A1_Esporte_Clube.svg/330px-Cuiab%C3%A1_Esporte_Clube.svg.png'),
    ('ACG','https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Atl%C3%A9tico_Goianiense_logo_%28sem_estrelas%29.png/330px-Atl%C3%A9tico_Goianiense_logo_%28sem_estrelas%29.png'),
    ('CRI','https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Crici%C3%BAma_EC_2025_crest.svg/330px-Crici%C3%BAma_EC_2025_crest.svg.png'),
    ('PON','https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Logo_AA_Ponte_Preta.svg/330px-Logo_AA_Ponte_Preta.svg.png'),
    ('AVA','https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Ava%C3%AD_Futebol_Clube_logo.svg/330px-Ava%C3%AD_Futebol_Clube_logo.svg.png'),
    ('NOV','https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Gr%C3%AAmio_Novorizontino.svg/330px-Gr%C3%AAmio_Novorizontino.svg.png'),
    ('PAY','https://thumb.wikimedia.org/wikipedia/pt/thumb/2/2f/PaysanduSC.png/330px-PaysanduSC.png'),
    ('CRB','https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fe/Clube_de_Regatas_Brasil_logo.svg/330px-Clube_de_Regatas_Brasil_logo.svg.png'),
    ('NAU','https://thumb.wikimedia.org/wikipedia/pt/thumb/d/de/Simbolo-escudo-nautico.png/330px-Simbolo-escudo-nautico.png'),
    ('VIL','https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Vila_Nova_Logo_Oficial.svg/330px-Vila_Nova_Logo_Oficial.svg.png'),
    ('OPE','https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f0/Oper%C3%A1rio_Ferrovi%C3%A1rio_Esporte_Clube_logo.svg/330px-Oper%C3%A1rio_Ferrovi%C3%A1rio_Esporte_Clube_logo.svg.png'),
    ('GUA','https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Guarani_Futebol_Clube_logo.svg/330px-Guarani_Futebol_Clube_logo.svg.png'),
    ('SCZ','https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Santa_Cruz_Futebol_Clube_logo.svg/330px-Santa_Cruz_Futebol_Clube_logo.svg.png'),
    ('LEC','https://thumb.wikimedia.org/wikipedia/pt/thumb/9/96/Londrina_EC.png/330px-Londrina_EC.png'),
    ('BFC','https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/Botafogo_Futebol_Clube.svg/330px-Botafogo_Futebol_Clube.svg.png'),
    ('FIG','https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Figueirense_Futebol_Clube.svg/330px-Figueirense_Futebol_Clube.svg.png'),
    ('SBE','https://thumb.wikimedia.org/wikipedia/commons/thumb/8/88/S%C3%A3o_Bernardo_FC_2020_crest.png/330px-S%C3%A3o_Bernardo_FC_2020_crest.png'),
    ('ATH','https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f8/Athletic_Club_%28Minas_Gerais%29.svg/330px-Athletic_Club_%28Minas_Gerais%29.svg.png'),
    ('ITU','https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Ituano_Futebol_Clube_logo.svg/330px-Ituano_Futebol_Clube_logo.svg.png'),
    ('AFE','https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Associa%C3%A7%C3%A3o_Ferrovi%C3%A1ria_de_Esportes_logo.svg/330px-Associa%C3%A7%C3%A3o_Ferrovi%C3%A1ria_de_Esportes_logo.svg.png'),
    ('INL','https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Inter_de_Limeira.svg/330px-Inter_de_Limeira.svg.png'),
    ('AMA','https://thumb.wikimedia.org/wikipedia/pt/thumb/7/74/AmazonasFC.png/330px-AmazonasFC.png'),
    ('VRE','https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Volta_Redonda_Futebol_Clube.svg/330px-Volta_Redonda_Futebol_Clube.svg.png'),
    ('MGA','https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Escudo_do_Maring%C3%A1_FC_2026.png/330px-Escudo_do_Maring%C3%A1_FC_2026.png'),
    ('BPB','https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/BotafogoPB_logo.png/330px-BotafogoPB_logo.png'),
    ('CAX','https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Escudo_Oficial_da_Sociedade_Esportiva_e_Recreativa_Caxias_do_Sul.svg/330px-Escudo_Oficial_da_Sociedade_Esportiva_e_Recreativa_Caxias_do_Sul.svg.png'),
    ('YPI','https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Ypiranga_Futebol_Clube.png/330px-Ypiranga_Futebol_Clube.png'),
    ('CON','https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Associa%C3%A7%C3%A3o_Desportiva_Confian%C3%A7a_logo.svg/330px-Associa%C3%A7%C3%A3o_Desportiva_Confian%C3%A7a_logo.svg.png'),
    ('BRU','https://thumb.wikimedia.org/wikipedia/commons/thumb/b/ba/Brusque_Futebol_Clube_logo.svg/330px-Brusque_Futebol_Clube_logo.svg.png'),
    ('FLO','https://thumb.wikimedia.org/wikipedia/pt/thumb/8/86/Floresta_Esporte_Clube.png/330px-Floresta_Esporte_Clube.png'),
    ('MAC','https://thumb.wikimedia.org/wikipedia/pt/thumb/6/6d/Maranh%C3%A3o_Atl%C3%A9tico_Clube.png/330px-Maranh%C3%A3o_Atl%C3%A9tico_Clube.png'),
    ('ITB','https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/Associa%C3%A7%C3%A3o_Ol%C3%ADmpica_de_Itabaiana_logo.png/330px-Associa%C3%A7%C3%A3o_Ol%C3%ADmpica_de_Itabaiana_logo.png'),
    ('BAR','https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Barra_FC_2021_crest.png/330px-Barra_FC_2021_crest.png')
  ) v(tag, url) where v.tag = p_tag
$$;

create or replace function clube_com_escudo() returns trigger language plpgsql set search_path = public as $$
begin
  if new.kind = 'real' and new.division_id is not null and new.crest_url is null then
    new.crest_url := escudo_oficial(new.tag);
  end if;
  return new;
end $$;

drop trigger if exists clubs_escudo_oficial on clubs;
create trigger clubs_escudo_oficial before insert on clubs for each row execute function clube_com_escudo();

update clubs set crest_url = escudo_oficial(tag)
 where kind = 'real' and division_id is not null and crest_url is null and escudo_oficial(tag) is not null;
