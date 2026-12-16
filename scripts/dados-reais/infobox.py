import sys,json,re; sys.path.insert(0,'.')
from wiki import api
S=json.load(open('squads_en.json'))
titles=sorted({p['title'] for c in S.values() for p in c['players'] if p['title']})
res={}
for k in range(0,len(titles),50):
  ch=titles[k:k+50]
  d=api({'action':'query','prop':'revisions','rvprop':'content','rvslots':'main','redirects':1,'titles':'|'.join(ch)},'en.wikipedia.org')
  q=d['query']; m={}
  for n in q.get('normalized',[]): m[n['from']]=n['to']
  for r in q.get('redirects',[]): m[r['from']]=r['to']
  pages={p['title']:p for p in q['pages']}
  for t in ch:
    tt=m.get(t,t); tt=m.get(tt,tt); p=pages.get(tt,{})
    if 'revisions' not in p: continue
    w=p['revisions'][0]['slots']['main']['content']
    mm=re.search(r'\|\s*position\s*=\s*([^\n]+)',w)
    hm=re.search(r'\|\s*height\s*=\s*\{\{\s*height\s*\|\s*m\s*=\s*([\d.]+)',w)
    fm=re.search(r'\|\s*full_?name\s*=\s*([^\n|{<]+)',w)
    pos=None
    if mm:
      pos=re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]+)\]\]',r'\1',mm.group(1)); pos=re.sub(r'<[^>]*>|\{\{[^}]*\}\}','',pos).strip()
    res[t]={'pos':pos,'h':float(hm.group(1)) if hm else None,'full':fm.group(1).strip() if fm else None}
  print(k,len(res),file=sys.stderr)
json.dump(res,open('infobox.json','w'),ensure_ascii=False)
