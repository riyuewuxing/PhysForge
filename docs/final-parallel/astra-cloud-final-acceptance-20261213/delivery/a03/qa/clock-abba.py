"""Compute post-11s debt from untrimmed ABBA intervals. Input: summary artifact ZIP path."""
import json,sys,zipfile,hashlib,statistics
from pathlib import Path
p=Path(sys.argv[1])
assert hashlib.sha256(p.read_bytes()).hexdigest()=='055c0fe4465f66182cef6cb43a7d1b401b2a1964810c4d5e1ad53737a2a4fb50'
out={'run':49118304673,'summary':16677557980,'order':{}}
with zipfile.ZipFile(p) as z:
 assert z.testzip() is None
 for k in z.namelist():
  if not k.endswith('.json'): continue
  d=json.loads(z.read(k)); tag=k.split('-1920')[0][-1];r,=d['rows']
  assert not r['errors'] and not r['external'] and r['width']==1920
  assert d['product']==('a1e75ec14eeaf81ff472e0ce04358ca958241666' if tag in 'AD' else 'f2b4cba5f4c0ab7a2e8864e10fd691ef110d0eed')
  data=r['data'];st=data['submitted'];dt=data['rawIntervalsMs'];assert len(st)==1+len(dt) and len(dt)>=180
  def window(start):
   v=[(b[0]-a[0],wall) for a,b,wall in zip(st,st[1:],dt) if a[0]>=start]
   assert all(w>0 and t>0 for t,w in v)
   time=sum(w for t,w in v)/1000
   return {'n':len(v),'elapsed':time,'simulated':sum(t for t,w in v),'ratio':sum(t for t,w in v)/time,'submittedHz':len(v)/time,'p95':sorted(w for t,w in v)[max(0,int(.95*len(v))-1)]}
  out['order'][tag]={'sha':d['product'],'scene':r['id'],'start':st[0][0],'last':st[-1][0],'all':window(0),'t11plus':window(11)}
assert set(out['order'])==set('ABCD')
print(json.dumps(out))