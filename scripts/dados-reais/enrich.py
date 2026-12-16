import sys,json; sys.path.insert(0,'.')
from wiki import api
S=json.load(open('squads_en.json'))
titles=sorted({p['title'] for c in S.values() for p in c['players'] if p['title']})
print('títulos',len(titles),file=sys.stderr)
qid={}; thumb={}
for k in range(0,len(titles),50):
  ch=titles[k:k+50]
  d=api({'action':'query','prop':'pageprops|pageimages','ppprop':'wikibase_item','piprop':'thumbnail','pithumbsize':'300','redirects':1,'titles':'|'.join(ch)},'en.wikipedia.org')
  q=d['query']; m={}
  for n in q.get('normalized',[]): m[n['from']]=n['to']
  for r in q.get('redirects',[]): m[r['from']]=r['to']
  pages={p['title']:p for p in q['pages']}
  for t in ch:
    tt=m.get(t,t); tt=m.get(tt,tt); p=pages.get(tt,{})
    if p.get('pageprops',{}).get('wikibase_item'): qid[t]=p['pageprops']['wikibase_item']
    if p.get('thumbnail'): thumb[t]=p['thumbnail']['source']
print('qids',len(qid),'fotos wiki',len(thumb),file=sys.stderr)
ids=sorted(set(qid.values())); ent={}
for k in range(0,len(ids),50):
  d=api({'action':'wbgetentities','ids':'|'.join(ids[k:k+50]),'props':'claims|sitelinks|labels','languages':'pt|en'},'www.wikidata.org')
  for i,e in d.get('entities',{}).items():
    c=e.get('claims',{})
    def vals(p): return [x['mainsnak'].get('datavalue',{}).get('value') for x in c.get(p,[]) if x['mainsnak'].get('datavalue')]
    dob=[v['time'] for v in vals('P569') if isinstance(v,dict) and 'time' in v]
    ent[i]={'dob':dob[0] if dob else None,'pos':[v['id'] for v in vals('P413') if isinstance(v,dict)],
            'nat':[v['id'] for v in vals('P1532') if isinstance(v,dict)] or [v['id'] for v in vals('P27') if isinstance(v,dict)],
            'img':(vals('P18') or [None])[0],'links':len(e.get('sitelinks',{})),
            'height':[v.get('amount') for v in vals('P2048') if isinstance(v,dict)][:1],
            'foot':[v['id'] for v in vals('P552') if isinstance(v,dict)][:1],
            'label':e.get('labels',{}).get('pt',e.get('labels',{}).get('en',{})).get('value')}
print('entidades',len(ent),file=sys.stderr)
# rótulos das posições/nacionalidades/pé
need=sorted({x for e in ent.values() for x in e['pos']+e['nat'][:1]+e['foot']})
lab={}
for k in range(0,len(need),50):
  d=api({'action':'wbgetentities','ids':'|'.join(need[k:k+50]),'props':'labels','languages':'pt|en'},'www.wikidata.org')
  for i,e in d.get('entities',{}).items():
    L=e.get('labels',{}); lab[i]={'pt':L.get('pt',{}).get('value'),'en':L.get('en',{}).get('value')}
json.dump({'qid':qid,'thumb':thumb,'ent':ent,'lab':lab},open('enrich.json','w'),ensure_ascii=False)
