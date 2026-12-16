import json,urllib.request,urllib.parse,time,sys,hashlib,os
UA={'User-Agent':'TheClubGame/0.1 (jogo privado entre amigos; contato pelo dono do projeto)'}
_last=[0.0]
def api(p,host='pt.wikipedia.org'):
  p={**p,'format':'json','formatversion':'2'}
  url=f'https://{host}/w/api.php?'+urllib.parse.urlencode(sorted(p.items()))
  f='cache/'+hashlib.md5(url.encode()).hexdigest()+'.json'
  if os.path.exists(f): return json.load(open(f))
  for i in range(10):
    wait=2.5-(time.time()-_last[0])
    if wait>0: time.sleep(wait)
    _last[0]=time.time()
    try:
      d=json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=40))
      json.dump(d,open(f,'w')); return d
    except urllib.error.HTTPError as e:
      ra=e.headers.get('Retry-After'); s=int(ra) if ra and ra.isdigit() else 15+i*15
      print('  429/erro',e.code,'aguardando',s,file=sys.stderr); time.sleep(s)
    except Exception as e:
      print('  erro',repr(e)[:100],file=sys.stderr); time.sleep(10)
  raise SystemExit('falhou '+url[:200])
def wikitext(title,host='pt.wikipedia.org'):
  d=api({'action':'query','prop':'revisions','rvprop':'content|timestamp','rvslots':'main','titles':title,'redirects':1},host)
  pg=d['query']['pages'][0]
  if 'revisions' not in pg: return None,None
  rv=pg['revisions'][0]; return rv['slots']['main']['content'],rv['timestamp']
