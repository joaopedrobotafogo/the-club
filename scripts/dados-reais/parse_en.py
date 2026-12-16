import sys,json,re; sys.path.insert(0,'.')
from wiki import wikitext
EN=json.load(open('titles_en.json'))
def tpl_args(s):
  # divide args de um template simples respeitando [[ ]] e {{ }}
  out={}; depth=0; cur=''; parts=[]
  i=0
  while i<len(s):
    c2=s[i:i+2]
    if c2 in ('[[','{{'): depth+=1; cur+=c2; i+=2; continue
    if c2 in (']]','}}'): depth-=1; cur+=c2; i+=2; continue
    if s[i]=='|' and depth==0: parts.append(cur); cur=''; i+=1; continue
    cur+=s[i]; i+=1
  parts.append(cur)
  for p in parts[1:]:
    if '=' in p: k,v=p.split('=',1); out[k.strip()]=v.strip()
  return out
def find_templates(w,name_re):
  res=[]
  for m in re.finditer(r'\{\{\s*('+name_re+r')',w):
    i=m.start(); depth=0; j=i
    while j<len(w):
      if w.startswith('{{',j): depth+=1; j+=2; continue
      if w.startswith('}}',j):
        depth-=1; j+=2
        if depth==0: break
        continue
      j+=1
    res.append((i,w[i+2:j-2]))
  return res
out={}
for tag,t in EN.items():
  w,ts=wikitext(t,'en.wikipedia.org')
  if not w: continue
  heads=[(m.start(),len(m.group(1)),m.group(2).strip()) for m in re.finditer(r'^(=+)\s*(.*?)\s*=+\s*$',w,re.M)]
  # seção do elenco principal
  start=None;lvl=None
  for pos,l,h in heads:
    if re.search(r'^(current squad|first[- ]team squad|first team|squad|current first team squad|players)$',h,re.I):
      start=pos;lvl=l;break
  if start is None:
    for pos,l,h in heads:
      if re.search(r'squad|players',h,re.I) and not re.search(r'loan|reserve|youth|under|notable|former|retired|B team|women',h,re.I): start=pos;lvl=l;break
  players=[]
  if start is not None:
    end=len(w)
    for pos,l,h in heads:
      if pos>start and (l<=lvl or re.search(r'loan|reserve|youth|under|B team|staff|management|notable|former',h,re.I)):
        end=pos;break
    sec=w[start:end]
    for _,body in find_templates(sec,r'[Ff]s player'):
      a=tpl_args(body)
      nm=a.get('name','')
      m=re.search(r'\[\[([^\]|]+)(?:\|([^\]]+))?\]\]',nm)
      title=m.group(1).strip() if m else None
      disp=(m.group(2) or m.group(1)).strip() if m else re.sub(r'<[^>]+>|\{\{.*?\}\}','',nm).strip()
      players.append({'no':a.get('no','').strip(),'pos':a.get('pos','').strip().upper(),'nat':a.get('nat','').strip(),'title':title,'name':disp,'other':a.get('other','')})
  # técnico pela infobox
  mgr=None
  mm=re.search(r'\|\s*(?:manager|coach|head coach)\s*=\s*([^\n]+)',w)
  if mm:
    m2=re.search(r'\[\[([^\]|]+)(?:\|([^\]]+))?\]\]',mm.group(1))
    mgr=(m2.group(2) or m2.group(1)).strip() if m2 else re.sub(r'<.*|\{\{.*?\}\}','',mm.group(1)).strip()
  out[tag]={'en':t,'updated':ts,'manager':mgr,'players':players}
  print(tag,len(players),'| técnico:',mgr, file=sys.stderr)
json.dump(out,open('squads_en.json','w'),ensure_ascii=False,indent=1)
