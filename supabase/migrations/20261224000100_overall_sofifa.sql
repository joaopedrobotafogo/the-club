begin;
-- Overall, valor, salário (semana x 4 = mês), altura, peso e pé do SoFIFA (FC27; FC26 para quem veio de fora depois),
-- só dos jogadores conferidos pela data de nascimento. Quem não está no SoFIFA fica como estava.
create table if not exists real_sofifa (tag text, wiki text, ovr int, value bigint, salary bigint, h int, w int, foot text, primary key (tag, wiki));
alter table real_sofifa enable row level security;
revoke all on real_sofifa from anon, authenticated;
truncate real_sofifa;
insert into real_sofifa values
('FLA','Guillermo Varela',77,0,0,173,70,'D'),
('FLA','Pedro (footballer, born 1997)',80,0,0,185,78,'D'),
('FLA','Giorgian de Arrascaeta',82,0,0,172,67,'D'),
('FLA','Samuel Lino',82,0,0,170,69,'D'),
('FLA','Nicolás de la Cruz',74,0,0,167,65,'D'),
('PAL','Agustín Giay',71,0,0,180,73,'D'),
('PAL','Jhon Arias (footballer)',79,0,0,172,66,'D'),
('PAL','Gustavo Gómez',79,0,0,185,83,'D'),
('PAL','Maurício (footballer, born 2001)',76,0,0,175,77,'E'),
('PAL','Ramón Sosa',74,0,0,178,75,'D'),
('PAL','Joaquín Piquerez',78,0,0,182,81,'E'),
('PAL','Emiliano Martínez (footballer, born 1999)',74,0,0,184,64,'D'),
('PAL','José Manuel López (footballer)',79,0,0,188,81,'E'),
('BOT','Vitinho (footballer, born July 1999)',76,7500000,136000,174,66,'D'),
('BOT','Arthur Chaves',75,5500000,120000,188,80,'D'),
('BOT','Mateo Ponte',69,1500000,60000,183,74,'D'),
('BOT','Nahuel Ferraresi',71,1700000,88000,190,81,'D'),
('BOT','Cristian Medina',75,6500000,116000,179,74,'D'),
('BOT','Júnior Santos (footballer, born 1994)',70,1300000,92000,185,85,'D'),
('BOT','Danilo (footballer, born 2001)',79,19500000,168000,176,69,'E'),
('BOT','Tiquinho Soares',71,800000,80000,187,82,'D'),
('BOT','Álvaro Montoro',75,6000000,124000,170,66,'D'),
('BOT','Matheus Martins',70,1900000,72000,179,77,'D'),
('BOT','Gabriel Batista',73,2200000,72000,191,81,'D'),
('BOT','Alex Telles',76,3900000,140000,181,69,'E'),
('BOT','Jordan Barrera',64,650000,28000,180,75,'D'),
('BOT','Warleson',70,1100000,52000,190,87,'D'),
('BOT','Arthur Cabral',74,4300000,140000,186,86,'D'),
('BOT','Hakim Ziyech',78,9000000,168000,181,65,'E'),
('BOT','Allan (footballer, born 1991)',72,650000,76000,175,67,'D'),
('BOT','Anthony Wesley Ciriano Oliveira',62,400000,20000,192,81,'E'),
('BOT','Paulinho (footballer, born 1995)',68,875000,64000,178,71,'E'),
('BOT','Kaio Pantaleão',72,1900000,104000,186,78,'D'),
('BOT','Lucas Monzón (Uruguayan footballer)',68,1200000,56000,184,79,'E'),
('BOT','Gabriel Pereira Justino',69,1400000,52000,184,73,'D'),
('BOT','Kauan Toledo',66,975000,36000,177,65,'D'),
('BOT','Lucas Villalba (footballer, born 2001)',71,2100000,96000,183,74,'D'),
('BOT','Edenilson',72,750000,80000,175,75,'D'),
('BOT','Danilo (footballer, born 1999)',71,2000000,100000,174,69,'D'),
('COR','Hugo Souza',78,0,0,199,95,'D'),
('COR','André Carrillo',77,0,0,182,78,'D'),
('COR','André Luiz (footballer, born 2006)',73,0,0,183,75,'D'),
('SAO','Damián Bobadilla',72,0,0,180,76,'D'),
('FLU','Jefferson Savarino',77,0,0,170,68,'D'),
('FLU','Agustín Canobbio',76,0,0,176,72,'D'),
('GRE','Erick Noriega',70,0,0,182,77,'D'),
('GRE','Mathías Villasanti',71,0,0,178,71,'D'),
('INT','Sergio Rochet',76,0,0,189,85,'D'),
('INT','Guillermo Maripán',76,0,0,190,84,'D'),
('SAN','Gabriel Bontempo',75,0,0,181,74,'D'),
('SAN','Gustavo Caballero',67,0,0,186,74,'D'),
('BAH','Ronaldo (footballer, born August 1996)',74,2900000,56000,194,90,'D'),
('BAH','Kanu (footballer, born 1997)',70,1300000,56000,186,80,'D'),
('BAH','Nicolás Acevedo',75,5500000,84000,178,75,'D'),
('BAH','Jean Lucas (footballer, born 1998)',76,7500000,96000,182,79,'D'),
('BAH','Ademir (footballer, born 1995)',72,1900000,76000,173,57,'E'),
('BAH','Caio Alexandre',72,2200000,64000,174,71,'D'),
('BAH','Alejo Véliz (footballer)',73,3600000,72000,186,77,'D'),
('BAH','Éverton Ribeiro',74,1300000,64000,171,68,'E'),
('BAH','Rodrigo Nestor',73,3400000,72000,175,67,'E'),
('BAH','Willian José',74,2100000,92000,186,90,'D'),
('BAH','Erick (footballer, born November 1997)',73,2700000,76000,176,70,'D'),
('BAH','Michel Araújo',70,1600000,60000,178,79,'E'),
('BAH','Guido Herrera',74,725000,56000,187,84,'E'),
('BAH','Léo (footballer, born 1990)',71,210000,24000,193,77,'D'),
('BAH','Mateo Sanabria',68,1400000,40000,178,72,'D'),
('BAH','Everaldo (footballer, born 1991)',72,1100000,76000,181,80,'D'),
('BAH','Román Gómez (footballer)',70,1700000,40000,181,73,'D'),
('BAH','David Duarte',74,2900000,84000,192,89,'D'),
('BAH','Luiz Gustavo (footballer, born April 2006)',64,575000,16000,190,94,'E'),
('BAH','Marcos Victor',68,1200000,36000,184,82,'D'),
('BAH','Kauê Furquim',64,575000,16000,177,72,'E'),
('BAH','José Guilherme',65,775000,20000,181,79,'E'),
('BAH','Ruan Pablo',63,475000,12000,183,76,'D'),
('BAH','Cristian Olivera',74,4900000,76000,175,77,'D'),
('BAH','Erick Pulga',76,0,0,0,0,'-'),
('BAH','Luciano Juba',78,0,0,0,0,'-'),
('CAP','Arthur Dias',75,0,0,188,80,'E'),
('CFC','Pedro Morisco',76,0,0,191,83,'D'),
('CEA','Saulo Mineiro',63,475000,24000,184,85,'D'),
('FLA','Lucas Paquetá',80,22500000,300000,180,72,'E'),
('FLA','Anthony Valencia',67,2300000,32000,174,64,'E'),
('FLA','Andrew (footballer)',75,7000000,24000,189,76,'D'),
('COR','Gabriel Paulista',77,3400000,148000,185,72,'D'),
('COR','Memphis Depay',81,0,0,178,78,'D'),
('COR','Pedro Milans',70,2400000,56000,171,69,'D'),
('COR','Kaio César',73,7000000,88000,167,66,'E'),
('COR','Zakaria Labyad',71,1500000,32000,175,65,'D'),
('COR','Jesse Lingard',74,3300000,36000,175,65,'D'),
('SAO','Aurélio Buta',73,2800000,92000,172,66,'D'),
('SAO','Domingos Duarte',74,3500000,108000,190,80,'D'),
('SAO','Carlos Coronel',72,2200000,20000,192,88,'D'),
('SAO','Pedro Lima (footballer, born 2006)',68,2700000,68000,178,57,'D'),
('CAM','Léo Duarte',75,5500000,72000,183,79,'D'),
('CAM','Renan Lodi',78,15000000,160000,173,68,'E'),
('CAM','Fred (footballer, born 1993)',80,16500000,240000,169,62,'E'),
('CAM','Kevin Castaño',77,14500000,72000,177,73,'D'),
('CAM','Ángelo Preciado',75,6000000,88000,173,74,'D'),
('CAM','Tomás Pérez (footballer)',65,1600000,8000,182,70,'D'),
('CAM','Alan Minda',70,3600000,32000,171,67,'D'),
('FLU','Rodrigo Castillo (footballer, born 1999)',72,3100000,56000,187,78,'D'),
('FLU','Julián Millán',73,3200000,84000,184,72,'E'),
('GRE','Juan Nardoni',75,8500000,64000,180,80,'D'),
('GRE','Filip Krovinović',70,1600000,60000,177,70,'D'),
('GRE','Tetê',77,14000000,96000,175,70,'E'),
('GRE','Matheus Nascimento (footballer, born 2004)',63,1200000,8000,185,78,'D'),
('GRE','Jovane Cabral',70,1700000,24000,174,81,'D'),
('INT','Niclas Eliasson',76,7500000,112000,177,71,'E'),
('INT','Antonio Sanabria',76,7500000,60000,180,70,'D'),
('INT','Calebe',69,2000000,56000,173,67,'E'),
('CRU','Wesley (footballer, born 2005)',71,4100000,76000,180,70,'D'),
('CRU','Gabriel Rojas (footballer, born 1997)',74,4200000,72000,173,73,'E'),
('CRU','João Costa (footballer, born 28 March 2005)',71,4500000,56000,178,69,'E'),
('CRU','Luciano Rodríguez',74,10500000,64000,179,71,'D'),
('VAS','Alan Saldivia',72,3400000,72000,180,80,'D'),
('VAS','Santiago Sosa',76,8500000,72000,182,81,'D'),
('VAS','Facundo Colidio',76,10000000,80000,180,76,'D'),
('VAS','Marino Hinestroza',72,5500000,68000,170,68,'D'),
('VAS','Brenner (footballer, born 2000)',71,2500000,52000,175,70,'D'),
('VAS','Alan Lescano',73,6500000,40000,182,67,'E'),
('VAS','Loide Augusto',67,1300000,24000,183,70,'D'),
('VAS','Gabriel Pereira (footballer, born 2000)',74,5500000,76000,188,82,'D'),
('SAN','Rodinei',79,9000000,148000,177,70,'D'),
('SAN','Christian Oliva',72,2000000,80000,178,75,'D'),
('CAP','Alejandro García (footballer, born 2001)',68,1900000,36000,185,65,'D'),
('CAP','Kerwin Vargas',68,2700000,16000,180,70,'D'),
('CAP','Juan Portilla',73,3600000,44000,185,80,'D'),
('RBB','Ignacio Sosa',70,3200000,52000,175,70,'D'),
('FOR','Tomás Cardona',73,2800000,44000,185,77,'E'),
('FOR','Juan Miritello',68,1600000,32000,182,78,'D'),
('VIT','Diego Tarzia',64,1300000,16000,174,68,'E'),
('VIT','Lucas Rodrigues (footballer, born 1999)',66,1000000,12000,180,82,'D'),
('CFC','Fabricio Bustos',76,6500000,76000,167,70,'D'),
('CFC','Brian Ocampo',70,1900000,24000,175,74,'D'),
('SPO','Patrick de Paula',71,2500000,32000,182,78,'E'),
('CEA','Wendel Silva',69,2100000,20000,180,76,'D'),
('CEA','Lenny Lobato',68,1900000,28000,174,71,'E'),
('REM','Leonel Picco',69,1700000,28000,188,79,'D'),
('CHA','Franco Andrés Rossi Donazar',62,900000,12000,179,76,'D'),
('CHA','Dylan Borrero',64,1300000,24000,179,67,'D'),
('CHA','Miguel Carvalho (footballer, born 2005)',48,110000,8000,183,71,'E'),
('JUV','Luis Amarilla',69,1400000,56000,182,77,'D'),
('AME','Luca Sosa',70,1100000,36000,179,77,'E'),
('CUI','Pedro Henrique (footballer, born 1996)',70,1600000,28000,190,82,'D'),
('ACG','David Terans',72,2300000,92000,171,71,'E'),
('CRI','Eduardo (footballer, born 1997)',65,725000,8000,176,74,'D'),
('CRI','Yuri (footballer, born 1998)',67,1200000,16000,185,78,'D'),
('CRI','Rómulo Otero',72,1900000,84000,166,64,'D'),
('AVA','Léo Chú',66,1100000,8000,178,78,'E'),
('AVA','Daniel Penha',70,2100000,28000,170,68,'E'),
('AVA','Wenderson Oliveira do Nascimento',65,925000,8000,174,75,'D'),
('NOV','Jhilmar Lora',69,2000000,48000,176,72,'D'),
('NAU','Ryan (footballer, born 2002)',64,825000,8000,172,69,'E'),
('ATH','Yarlen',63,1100000,8000,178,70,'D');

create schema if not exists backup;
create table if not exists backup.players_antes_sofifa as select * from public.players;
create table if not exists backup.contracts_antes_sofifa as select * from public.contracts;

create or replace function apply_sofifa(p_world uuid) returns int
language plpgsql security definer set search_path = public as $$
declare r record; a jsonb; n int := 0;
begin
  for r in select p.id, p.position, s.* from players p
             join clubs c on c.world_id = p.world_id and c.kind = 'real'
             join real_sofifa s on s.tag = c.tag and s.wiki = p.wiki_title
            where p.world_id = p_world and p.is_real and p.user_id is null loop
    a := gen_attrs(r.position, r.ovr);
    -- acerta os atributos da posição pra o overall sair exatamente o do SoFIFA
    for i in 1..4 loop
      exit when calc_overall(r.position, a) = r.ovr;
      select a || jsonb_object_agg(k.key, greatest(1, least(99, (a->>k.key)::int + r.ovr - calc_overall(r.position, a))))
        into a from jsonb_each_text(position_weights(r.position)) k;
    end loop;
    update players set attrs = a, height_cm = case when r.h > 0 then greatest(150, least(210, r.h)) else height_cm end,
           weight_kg = case when r.w > 0 then greatest(50, least(120, r.w)) else weight_kg end, foot = case when r.foot in ('D','E') then r.foot else foot end
     where id = r.id;
    -- em separado: o gatilho dos atributos recalcula o valor
    if r.value > 0 then
      update players set market_value = r.value where id = r.id;
      update contracts set release_clause = r.value * 2 where player_id = r.id and status = 'ativo';
    end if;
    update contracts set salary = case when r.salary > 0 then r.salary else round(power(greatest(r.ovr - 30, 1), 2.2) * 40) end
     where player_id = r.id and status = 'ativo';
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function apply_sofifa(uuid) from public, anon, authenticated;

create or replace function create_save(p_name text, p_year int default 2027) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w uuid; n int; nm text := nullif(trim(p_name), '');
begin
  if auth.uid() is null then raise exception 'Faça login primeiro'; end if;
  select count(*) into n from (select world_id from players where user_id = auth.uid() union select id from worlds where owner_id = auth.uid()
                               and not exists (select 1 from players p where p.world_id = worlds.id and p.user_id is not null and p.user_id <> auth.uid())) x;
  if n >= 5 then raise exception 'Você já tem 5 saves. Apague um para começar outro.'; end if;
  if exists (select 1 from worlds where owner_id = auth.uid() and created_at > now() - interval '30 seconds') then raise exception 'Espere um pouco antes de criar outro save'; end if;
  if p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  if char_length(coalesce(nm, '')) > 40 then raise exception 'Nome até 40 letras'; end if;
  w := seed_world(coalesce(nm, 'Save ' || (n + 1)), p_year, auth.uid());
  -- todo save novo começa em 1º de janeiro do ano da temporada (a tabela é montada a partir daí)
  update worlds set invite_code = save_code(), game_date = make_date(p_year, 1, 1) where id = w;
  insert into account_state (user_id, active_world) values (auth.uid(), w)
  on conflict (user_id) do update set active_world = excluded.active_world, updated_at = now();
  insert into save_visits (user_id, world_id) values (auth.uid(), w) on conflict do nothing;
  perform apply_real_squads(w);
  perform apply_sofifa(w);
  perform start_season();
  return jsonb_build_object('world', w, 'code', (select invite_code from worlds where id = w));
end $$;

do $$
declare w uuid;
begin
  for w in select id from worlds loop perform apply_sofifa(w); end loop;
end $$;
commit;
