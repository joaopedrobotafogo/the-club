-- THE CLUB — cria o mundo: 4 séries x 15 clubes reais, elencos NPC de Fut7, treinadores IA e temporada 1.
-- Pirâmide montada por força/tradição a partir das Séries A, B e C de 2026 (15 por série).
-- Cores/estádios podem ser corrigidos depois (tabela clubs).

do $$
declare
  w uuid; s uuid; d record; c jsonb; cid uuid; comp uuid;
  data jsonb := '{
  "A": [
    ["Flamengo","Flamengo","FLA","Rio de Janeiro","RJ","#c8102e","#111111","#111111","listras_h","Maracanã","Mengão",1895,95,"#ffffff","#111111"],
    ["Palmeiras","Palmeiras","PAL","São Paulo","SP","#006437","#ffffff","#ffffff","liso","Allianz Parque","Verdão",1914,94,"#ffffff","#006437"],
    ["Botafogo","Botafogo","BOT","Rio de Janeiro","RJ","#111111","#ffffff","#ffffff","listras_v","Nilton Santos","Glorioso",1904,90,"#111111","#111111"],
    ["Corinthians","Corinthians","COR","São Paulo","SP","#ffffff","#111111","#111111","liso","Neo Química Arena","Timão",1910,90,"#111111","#ffffff"],
    ["São Paulo","São Paulo","SAO","São Paulo","SP","#ffffff","#c8102e","#111111","faixa_peito","Morumbis","Tricolor",1930,89,"#ffffff","#ffffff"],
    ["Atlético Mineiro","Atlético-MG","CAM","Belo Horizonte","MG","#111111","#ffffff","#ffffff","listras_v","Arena MRV","Galo",1908,89,"#111111","#111111"],
    ["Fluminense","Fluminense","FLU","Rio de Janeiro","RJ","#7a1c34","#0b6e3d","#ffffff","tricolor_v","Maracanã","Tricolor",1902,88,"#ffffff","#ffffff"],
    ["Grêmio","Grêmio","GRE","Porto Alegre","RS","#0d80bf","#111111","#ffffff","tricolor_v","Arena do Grêmio","Imortal",1903,87,"#111111","#ffffff"],
    ["Internacional","Internacional","INT","Porto Alegre","RS","#c8102e","#ffffff","#ffffff","liso","Beira-Rio","Colorado",1909,87,"#ffffff","#c8102e"],
    ["Cruzeiro","Cruzeiro","CRU","Belo Horizonte","MG","#0033a0","#ffffff","#ffffff","liso","Mineirão","Raposa",1921,86,"#ffffff","#ffffff"],
    ["Vasco da Gama","Vasco","VAS","Rio de Janeiro","RJ","#ffffff","#111111","#c8102e","faixa_diagonal","São Januário","Gigante da Colina",1898,85,"#ffffff","#ffffff"],
    ["Santos","Santos","SAN","Santos","SP","#ffffff","#111111","#111111","liso","Vila Belmiro","Peixe",1912,84,"#ffffff","#ffffff"],
    ["Bahia","Bahia","BAH","Salvador","BA","#ffffff","#0033a0","#c8102e","faixa_peito","Arena Fonte Nova","Esquadrão",1931,84,"#0033a0","#ffffff"],
    ["Athletico Paranaense","Athletico-PR","CAP","Curitiba","PR","#c8102e","#111111","#111111","listras_h","Ligga Arena","Furacão",1924,84,"#111111","#111111"],
    ["Red Bull Bragantino","Bragantino","RBB","Bragança Paulista","SP","#ffffff","#c8102e","#0b2a5c","liso","Nabi Abi Chedid","Massa Bruta",1928,80,"#ffffff","#ffffff"]
  ],
  "B": [
    ["Fortaleza","Fortaleza","FOR","Fortaleza","CE","#c8102e","#0033a0","#ffffff","tricolor_h","Castelão","Leão do Pici",1918,78,"#0033a0","#ffffff"],
    ["Vitória","Vitória","VIT","Salvador","BA","#c8102e","#111111","#111111","listras_h","Barradão","Leão da Barra",1899,76,"#111111","#c8102e"],
    ["Coritiba","Coritiba","CFC","Curitiba","PR","#ffffff","#00693e","#111111","faixa_peito","Couto Pereira","Coxa",1909,76,"#111111","#ffffff"],
    ["Sport Recife","Sport","SPO","Recife","PE","#c8102e","#111111","#ffd100","listras_h","Ilha do Retiro","Leão da Ilha",1905,76,"#111111","#111111"],
    ["Ceará","Ceará","CEA","Fortaleza","CE","#111111","#ffffff","#ffffff","listras_v","Castelão","Vozão",1914,76,"#111111","#ffffff"],
    ["Mirassol","Mirassol","MIR","Mirassol","SP","#ffd100","#0a7d3b","#0a7d3b","liso","Maião","Leão",1925,74,"#0a7d3b","#ffd100"],
    ["Remo","Remo","REM","Belém","PA","#0b2a5c","#ffffff","#ffffff","liso","Baenão","Leão Azul",1905,73,"#ffffff","#0b2a5c"],
    ["Chapecoense","Chapecoense","CHA","Chapecó","SC","#00843d","#ffffff","#ffffff","liso","Arena Condá","Chape",1973,72,"#ffffff","#00843d"],
    ["Goiás","Goiás","GOI","Goiânia","GO","#00843d","#ffffff","#ffffff","liso","Serrinha","Verdão",1943,72,"#ffffff","#00843d"],
    ["Juventude","Juventude","JUV","Caxias do Sul","RS","#00843d","#ffffff","#ffffff","liso","Alfredo Jaconi","Ju",1913,70,"#ffffff","#ffffff"],
    ["América Mineiro","América-MG","AME","Belo Horizonte","MG","#00843d","#ffffff","#111111","liso","Independência","Coelho",1912,70,"#111111","#00843d"],
    ["Cuiabá","Cuiabá","CUI","Cuiabá","MT","#ffd100","#00843d","#00843d","liso","Arena Pantanal","Dourado",2001,69,"#00843d","#ffd100"],
    ["Atlético Goianiense","Atlético-GO","ACG","Goiânia","GO","#c8102e","#111111","#111111","listras_v","Antônio Accioly","Dragão",1937,69,"#111111","#c8102e"],
    ["Criciúma","Criciúma","CRI","Criciúma","SC","#ffd100","#111111","#ffffff","tricolor_v","Heriberto Hülse","Tigre",1947,68,"#111111","#ffffff"],
    ["Ponte Preta","Ponte Preta","PON","Campinas","SP","#ffffff","#111111","#111111","faixa_diagonal","Moisés Lucarelli","Macaca",1900,68,"#111111","#ffffff"]
  ],
  "C": [
    ["Avaí","Avaí","AVA","Florianópolis","SC","#0059a8","#ffffff","#ffffff","listras_v","Ressacada","Leão da Ilha",1923,64,"#ffffff","#0059a8"],
    ["Novorizontino","Novorizontino","NOV","Novo Horizonte","SP","#ffd100","#111111","#111111","liso","Jorge Ismael de Biasi","Tigre do Vale",2010,64,"#111111","#ffd100"],
    ["Paysandu","Paysandu","PAY","Belém","PA","#4fc3f7","#ffffff","#ffffff","listras_v","Curuzu","Papão",1914,62,"#0b2a5c","#ffffff"],
    ["CRB","CRB","CRB","Maceió","AL","#c8102e","#ffffff","#ffffff","listras_h","Rei Pelé","Galo da Pajuçara",1912,62,"#ffffff","#c8102e"],
    ["Náutico","Náutico","NAU","Recife","PE","#c8102e","#ffffff","#ffffff","listras_v","Aflitos","Timbu",1901,62,"#ffffff","#c8102e"],
    ["Vila Nova","Vila Nova","VIL","Goiânia","GO","#c8102e","#ffffff","#ffffff","liso","Onésio Brasileiro Alvarenga","Tigre",1943,62,"#ffffff","#c8102e"],
    ["Operário Ferroviário","Operário-PR","OPE","Ponta Grossa","PR","#111111","#ffffff","#ffffff","listras_v","Germano Krüger","Fantasma",1912,61,"#111111","#111111"],
    ["Guarani","Guarani","GUA","Campinas","SP","#00843d","#ffffff","#ffffff","liso","Brinco de Ouro","Bugre",1911,60,"#ffffff","#00843d"],
    ["Santa Cruz","Santa Cruz","SCZ","Recife","PE","#ffffff","#c8102e","#111111","faixa_peito","Arruda","Cobra Coral",1914,60,"#111111","#ffffff"],
    ["Londrina","Londrina","LEC","Londrina","PR","#0098d8","#ffffff","#ffffff","liso","Estádio do Café","Tubarão",1956,58,"#ffffff","#0098d8"],
    ["Botafogo-SP","Botafogo-SP","BFC","Ribeirão Preto","SP","#c8102e","#ffffff","#111111","tricolor_v","Santa Cruz","Pantera",1918,58,"#111111","#ffffff"],
    ["Figueirense","Figueirense","FIG","Florianópolis","SC","#111111","#ffffff","#ffffff","listras_v","Orlando Scarpelli","Furacão do Estreito",1921,58,"#111111","#111111"],
    ["São Bernardo","São Bernardo","SBE","São Bernardo do Campo","SP","#ffd100","#111111","#111111","liso","Primeiro de Maio","Tigre do ABC",2004,56,"#111111","#ffd100"],
    ["Athletic Club","Athletic","ATH","São João del-Rei","MG","#111111","#ffffff","#ffffff","liso","Joaquim Portugal","Esquadrão de Aço",1909,55,"#111111","#111111"],
    ["Ituano","Ituano","ITU","Itu","SP","#c8102e","#111111","#111111","listras_h","Novelli Júnior","Galo de Itu",1947,55,"#111111","#c8102e"]
  ],
  "D": [
    ["Ferroviária","Ferroviária","AFE","Araraquara","SP","#7a1c34","#ffffff","#ffffff","liso","Fonte Luminosa","Locomotiva",1950,54,"#ffffff","#7a1c34"],
    ["Inter de Limeira","Inter de Limeira","INL","Limeira","SP","#111111","#ffffff","#ffffff","listras_v","Limeirão","Leão da Paulista",1913,52,"#111111","#111111"],
    ["Amazonas","Amazonas","AMA","Manaus","AM","#ffd100","#111111","#111111","listras_v","Carlos Zamith","Onça-Pintada",2019,52,"#111111","#ffd100"],
    ["Volta Redonda","Volta Redonda","VRE","Volta Redonda","RJ","#ffd100","#111111","#ffffff","listras_v","Raulino de Oliveira","Voltaço",1976,52,"#111111","#ffd100"],
    ["Maringá","Maringá","MGA","Maringá","PR","#1f4fa0","#ffffff","#ffffff","liso",null,"Dogão",2010,52,"#ffffff","#1f4fa0"],
    ["Botafogo-PB","Botafogo-PB","BPB","João Pessoa","PB","#111111","#ffffff","#ffffff","listras_v","Almeidão","Belo",1931,50,"#111111","#111111"],
    ["Caxias","Caxias","CAX","Caxias do Sul","RS","#7a1c34","#ffffff","#ffffff","liso","Centenário","Grená",1935,50,"#ffffff","#7a1c34"],
    ["Ypiranga","Ypiranga","YPI","Erechim","RS","#ffd100","#00843d","#00843d","liso","Colosso da Lagoa","Canarinho",1924,49,"#00843d","#ffd100"],
    ["Confiança","Confiança","CON","Aracaju","SE","#0059a8","#ffffff","#ffffff","liso","Batistão","Dragão",1936,48,"#ffffff","#0059a8"],
    ["Brusque","Brusque","BRU","Brusque","SC","#ffd100","#00843d","#c8102e","liso","Augusto Bauer","Quadricolor",1987,48,"#00843d","#ffd100"],
    ["Floresta","Floresta","FLO","Fortaleza","CE","#00843d","#ffffff","#ffffff","liso",null,"Lobo da Vila",1954,46,"#ffffff","#00843d"],
    ["Maranhão","Maranhão","MAC","São Luís","MA","#0033a0","#c8102e","#ffffff","listras_v","Castelão (MA)","Bode Gregório",1932,46,"#ffffff","#0033a0"],
    ["Itabaiana","Itabaiana","ITB","Itabaiana","SE","#0033a0","#c8102e","#ffffff","liso","Etelvino Mendonça","Tremendão",1938,45,"#ffffff","#0033a0"],
    ["Barra","Barra","BAR","Balneário Camboriú","SC","#0f3d91","#ffffff","#ffffff","liso",null,"Barra",2013,44,"#ffffff","#0f3d91"],
    ["Anápolis","Anápolis","ANA","Anápolis","GO","#c8102e","#ffffff","#ffffff","liso","Jonas Duarte","Galo da Comarca",1946,44,"#ffffff","#c8102e"]
  ]}';
begin
  if exists (select 1 from worlds) then raise notice 'Mundo já existe'; return; end if;

  insert into worlds (name) values ('The Club — Mundo 1') returning id into w;
  insert into seasons (world_id, number, year, status) values (w, 1, 2027, 'pre') returning id into s;
  update worlds set current_season_id = s where id = w;

  insert into divisions (world_id, code, tier, name, base_budget, npc_min, npc_max) values
    (w, 'A', 1, 'Série A', 40000000, 66, 82),
    (w, 'B', 2, 'Série B', 12000000, 58, 72),
    (w, 'C', 3, 'Série C', 4000000, 50, 64),
    (w, 'D', 4, 'Série D', 1200000, 42, 56);

  for d in select * from divisions where world_id = w order by tier loop
    insert into competitions (world_id, season_id, kind, division_id, name)
    values (w, s, 'liga', d.id, d.name || ' 2027') returning id into comp;

    for c in select * from jsonb_array_elements(data->d.code) loop
      insert into clubs (world_id, division_id, kind, name, short_name, tag, city, state, founded_year, stadium, nickname,
                         colors, budget, fans, reputation)
      values (w, d.id, 'real', c->>0, c->>1, c->>2, c->>3, c->>4, (c->>11)::int, c->>9, c->>10,
              jsonb_build_object('primary', c->>5, 'secondary', c->>6, 'accent', c->>7, 'pattern', c->>8,
                                 'shorts', c->>13, 'socks', c->>14),
              round(d.base_budget * (0.6 + random() * 0.9)), ((c->>12)::int * (c->>12)::int * 12), (c->>12)::int)
      returning id into cid;
      perform default_kits(cid);
      perform fill_squad_with_npcs(cid, d.npc_min + greatest(0, ((c->>12)::int - 80) / 3), d.npc_max);
      perform gen_coach(w, cid, (c->>12)::int);
      insert into competition_entries (competition_id, club_id) values (comp, cid);
    end loop;
  end loop;

  insert into news (world_id, kind, title, body) values
    (w, 'noticia', 'Começa a era The Club', 'Sessenta clubes, quatro séries, três sobem e três caem. A pré-temporada 2027 está aberta: crie seu jogador, funde seu clube e escreva sua história.');
  insert into history_log (world_id, kind, summary) values (w, 'mundo_criado', 'O universo The Club foi criado com 60 clubes em 4 séries');
end $$;
