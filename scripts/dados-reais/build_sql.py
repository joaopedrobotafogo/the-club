import json,re,math,random,datetime,unicodedata
random.seed(2026)
S=json.load(open('squads_en.json')); E=json.load(open('enrich.json')); IB=json.load(open('infobox.json'))
CR=json.load(open('crests.json'))
DIV={}  # tag -> série
src=open('/home/botafogo/Documentos/the-club/supabase/migrations/20261211000300_mundo_inicial.sql').read()
i=src.index("'{"); j=src.index("}'",i); data=json.loads(src[i+1:j+1])
for d,l in data.items():
  for c in l: DIV[c[2]]=d
RANGE={'A':(64,86),'B':(56,74),'C':(48,66),'D':(40,58)}
NAT={'BRA':'Brasil','ARG':'Argentina','URU':'Uruguai','COL':'Colômbia','CHI':'Chile','PAR':'Paraguai','ECU':'Equador','VEN':'Venezuela','PER':'Peru','BOL':'Bolívia',
 'POR':'Portugal','ESP':'Espanha','ITA':'Itália','FRA':'França','GER':'Alemanha','NED':'Holanda','BEL':'Bélgica','ENG':'Inglaterra','USA':'EUA','MEX':'México',
 'CRC':'Costa Rica','PAN':'Panamá','HON':'Honduras','JPN':'Japão','KOR':'Coreia do Sul','NGA':'Nigéria','GHA':'Gana','CMR':'Camarões','ANG':'Angola','MOZ':'Moçambique',
 'CPV':'Cabo Verde','SEN':'Senegal','CIV':'Costa do Marfim','SUR':'Suriname','HAI':'Haiti','CUB':'Cuba','SUI':'Suíça','CRO':'Croácia','SRB':'Sérvia','RUS':'Rússia','UKR':'Ucrânia','GNB':'Guiné-Bissau','DOM':'Rep. Dominicana','GUA':'Guatemala','JAM':'Jamaica','TUR':'Turquia','AUS':'Austrália','CAN':'Canadá','IRL':'Irlanda','SCO':'Escócia','WAL':'País de Gales','POL':'Polônia','CZE':'Tchéquia','GRE':'Grécia','EGY':'Egito','MAR':'Marrocos','TUN':'Tunísia','ALG':'Argélia','ISR':'Israel','CHN':'China','TLS':'Timor-Leste','GEO':'Geórgia','ARM':'Armênia','AZE':'Azerbaijão'}
NAT_EN={'Brazil':'Brasil','Argentina':'Argentina','Colombia':'Colômbia','Uruguay':'Uruguai','Ecuador':'Equador','Paraguay':'Paraguai','Venezuela':'Venezuela',
 'Angola':'Angola','Portugal':'Portugal','Chile':'Chile','Spain':'Espanha','Italy':'Itália','Morocco':'Marrocos','Panama':'Panamá','Guinea':'Guiné','Belgium':'Bélgica',
 'Bolivia':'Bolívia','Ghana':'Gana','Peru':'Peru'}
NAT.update({'DEN':'Dinamarca','SWE':'Suécia'})
def nat_pt(v):
  v=(v or '').strip()
  return NAT.get(v.upper()) or NAT_EN.get(v) or (v or 'Brasil')
def map_pos(txt,coarse):
  t=(txt or '').lower()
  first=re.split(r',|/|;|\band\b|<br',t)[0] if t else ''
  for s in [first,t]:
    if not s: continue
    if 'goalkeeper' in s: return 'GOL'
    if re.search(r'full[- ]?back|right[- ]back|left[- ]back|wing[- ]back|right back|left back|lateral',s): return 'LAT'
    if re.search(r'centre[- ]back|center[- ]back|central defender|stopper|sweeper',s): return 'ZAG'
    if re.search(r'defensive midfield|holding|volante',s): return 'VOL'
    if re.search(r'attacking midfield|playmaker|number 10',s): return 'MEI'
    if re.search(r'winger|wide midfield|wide forward|left wing|right wing',s): return 'PON'
    if re.search(r'striker|centre[- ]forward|center[- ]forward|forward',s): return 'ATA'
    if re.search(r'central midfield|midfielder',s): return 'MEI'
    if re.search(r'defender',s): return 'ZAG'
  return {'GK':'GOL','DF':'ZAG','MF':'MEI','FW':'ATA'}.get(coarse,'MEI')
def q(s): return "'"+s.replace("'","''")+"'" if s is not None else 'null'
def clean(s): return re.sub(r"\s+",' ',re.sub(r"\(.*?\)|''+|<.*?>",'',s or '')).strip()
today=datetime.date(2027,1,15)
rows=[]
for tag,c in S.items():
  if not c['players']: continue
  for p in c['players']:
    t=p['title']; ib=IB.get(t,{}) if t else {}
    qid=E['qid'].get(t) if t else None; e=E['ent'].get(qid,{}) if qid else {}
    pos=map_pos(ib.get('pos'),p['pos'])
    dob=e.get('dob'); age=None; bd=None
    if dob:
      m=re.match(r'\+(\d{4})-(\d\d)-(\d\d)',dob)
      if m and m.group(2)!='00':
        y,mo,d=map(int,m.groups()); d=max(d,1)
        try: bd=datetime.date(y,mo,d); age=today.year-y-((today.month,today.day)<(mo,d))
        except ValueError: pass
    if not age or not 15<=age<=45: age=random.randint(19,31); bd=None
    links=e.get('links',0)
    photo=E['thumb'].get(t) if t else None
    if not photo and e.get('img'):
      photo='https://commons.wikimedia.org/wiki/Special:FilePath/'+e['img'].replace(' ','_')+'?width=300'
    name=clean(p['name']) or 'Jogador'
    full=clean(ib.get('full') or (t.split(' (')[0] if t else name))
    parts=full.split(' ')
    first=parts[0]; last=' '.join(parts[1:]) or '-'
    no=int(p['no']) if p['no'].isdigit() and 1<=int(p['no'])<=99 else None
    h=ib.get('h'); h=int(round(h*100)) if h and 1.5<h<2.1 else None
    rows.append(dict(tag=tag,div=DIV[tag],name=name[:24],first=first[:40],last=last[:60],no=no,pos=pos,age=age,bd=bd,
      nat=nat_pt(p['nat']),links=links,photo=photo,wiki=t,h=h,coarse=p['pos']))
# rebalanceia defensores: clube sem 2 laterais converte zagueiros "genéricos"
from collections import defaultdict
byclub=defaultdict(list)
for r in rows: byclub[r['tag']].append(r)
for tag,l in byclub.items():
  for want,src_pos,coarse,need in [('LAT','ZAG','DF',3),('VOL','MEI','MF',3),('PON','ATA','FW',2)]:
    have=sum(1 for r in l if r['pos']==want)
    pool=[r for r in l if r['pos']==src_pos and r['coarse']==coarse and not IB.get(r['wiki'] or '',{}).get('pos')]
    while have<need and pool:
      pool.pop().update(pos=want); have+=1
  # números repetidos -> null
  seen=set()
  for r in l:
    if r['no'] in seen: r['no']=None
    seen.add(r['no'])
# overall: fama (nº de Wikipédias) dentro da série + idade
for d,(lo,hi) in RANGE.items():
  l=sorted([r for r in rows if r['div']==d],key=lambda r:r['links'])
  n=len(l)
  for k,r in enumerate(l):
    # empates de fama dividem o percentil
    same=[x for x in l if x['links']==r['links']]
    pct=(l.index(same[0])+len(same)/2)/n
    a=r['age']; adj=-4 if a<=19 else -2 if a<=21 else 2 if 26<=a<=30 else -2 if a>=34 else 0
    r['ovr']=max(35,min(90,round(lo+pct*(hi-lo)+adj+random.randint(-2,2))))
FIX_COLORS={'MGA':('#111111','#ffffff','#ffffff'),'ANA':('#ffffff','#111111','#c8102e')}
mgr={tag:c['manager'] for tag,c in S.items()}
out=[]
out.append("""begin;
-- Dados reais 2026: escudos (Wikimedia Commons), elencos e técnicos (Wikipédia em inglês, nov-dez/2026), idade e fotos (Wikidata/Commons)
alter table clubs add column if not exists crest_url text;
alter table clubs add column if not exists wiki_title text;
alter table players add column if not exists photo_url text;
alter table players add column if not exists wiki_title text;
alter table players add column if not exists birth_date date;
alter table players add column if not exists is_real boolean not null default false;
grant select on all tables in schema public to authenticated;

create temp table _real (tag text, nick text, first text, last text, num int, pos text, age int, bd date, nat text, ovr int, photo text, wiki text, h int) on commit drop;
insert into _real values
""")
vals=[]
for r in rows:
  vals.append(f"({q(r['tag'])},{q(r['name'])},{q(r['first'])},{q(r['last'])},{r['no'] if r['no'] else 'null'},{q(r['pos'])},{r['age']},{q(r['bd'].isoformat()) if r['bd'] else 'null'},{q(r['nat'])},{r['ovr']},{q(r['photo'])},{q(r['wiki'])},{r['h'] if r['h'] else 'null'})")
out.append(',\n'.join(vals)+';\n')
crest_vals=',\n'.join(f"({q(t)},{q(v['thumb'].split('?')[0] if v.get('thumb') else None)},{q(v['title'])})" for t,v in CR.items())
mgr_vals=',\n'.join(f"({q(t)},{q(m)})" for t,m in mgr.items() if m and 'vacant' not in m.lower())
color_sql='\n'.join(f"update clubs set colors = colors || jsonb_build_object('primary',{q(a)},'secondary',{q(b)},'accent',{q(c)}) where kind='real' and tag={q(t)};\nupdate club_kits k set design = design || jsonb_build_object('primary',{q(a)},'sleeveColor',{q(a)},'secondary',{q(b)},'trim',{q(b)},'number',{q(b)},'socks',{q(a)}) from clubs c where c.id=k.club_id and c.kind='real' and c.tag={q(t)} and k.kind='titular';" for t,(a,b,c) in FIX_COLORS.items())
out.append(f"""
-- escudos oficiais
update clubs c set crest_url = v.url, wiki_title = v.title
from (values
{crest_vals}
) as v(tag, url, title) where c.kind = 'real' and c.tag = v.tag;

-- cores conferidas pelo uniforme 2026
{color_sql}

-- troca os NPCs dos clubes reais pelos jogadores reais (humanos nunca são tocados)
delete from players p using clubs c
 where p.club_id = c.id and c.kind = 'real' and p.user_id is null
   and c.tag in (select distinct tag from _real);

insert into players (world_id, club_id, first_name, last_name, nickname, age, birth_date, nationality, shirt_number, foot, height_cm, weight_kg,
                     position, personality, appearance, attrs, morale, popularity, respect, prestige, photo_url, wiki_title, is_real)
select c.world_id, c.id, r.first, r.last, r.nick, r.age, r.bd, r.nat, r.num,
       case when random() < .72 then 'D' when random() < .9 then 'E' else 'A' end,
       coalesce(r.h, case r.pos when 'GOL' then rnd(184,196) when 'ZAG' then rnd(181,194) when 'PON' then rnd(166,180) else rnd(170,186) end),
       rnd(64,86), r.pos,
       pick(array['lider','marrento','resenha','profissional','ambicioso','polemico','fiel','disciplinado','individualista','humilde']),
       gen_appearance(), gen_attrs(r.pos, r.ovr), rnd(50,75), greatest(1, r.ovr - 40), rnd(25,65), greatest(1, r.ovr - 35),
       r.photo, r.wiki, true
from _real r join clubs c on c.kind = 'real' and c.tag = r.tag;

-- contratos dos jogadores reais
insert into contracts (player_id, club_id, salary, release_clause, starts_season, ends_season)
select p.id, p.club_id, round(power(greatest(p.overall - 30, 1), 2.2) * 40), round(power(greatest(p.overall - 30, 1), 2.6) * 360), 1, rnd(1, 3)
from players p join clubs c on c.id = p.club_id
where c.kind = 'real' and p.is_real and not exists (select 1 from contracts k where k.player_id = p.id);

-- clube com elenco curto (ex.: Figueirense) completa com NPCs
select fill_squad_with_npcs(c.id, d.npc_min, d.npc_max) from clubs c join divisions d on d.id = c.division_id where c.kind = 'real';

-- técnicos reais (onde o cargo não está vago)
update coaches co set name = v.name
from (values
{mgr_vals}
) as v(tag, name), clubs c
where co.club_id = c.id and c.kind = 'real' and c.tag = v.tag and co.is_ai and co.status = 'ativo';

insert into history_log (world_id, kind, summary)
select id, 'elencos_reais', 'Elencos reais 2026 importados: {len(rows)} jogadores em {len(byclub)} clubes' from worlds;
commit;
""")
open('/home/botafogo/Documentos/the-club/supabase/migrations/20261211000600_dados_reais_2026.sql','w').write(''.join(out))
from collections import Counter
print('jogadores',len(rows),'clubes',len(byclub),'com foto',sum(1 for r in rows if r['photo']))
print(Counter(r['pos'] for r in rows))
for d in 'ABCD':
  top=sorted([r for r in rows if r['div']==d],key=lambda r:-r['ovr'])[:6]
  print(d,[(r['name'],r['tag'],r['ovr'],r['pos'],r['age']) for r in top])
