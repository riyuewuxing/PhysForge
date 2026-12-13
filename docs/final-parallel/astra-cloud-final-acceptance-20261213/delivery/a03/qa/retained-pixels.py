"""ABBA wall-time recovery; never count held surfaces as GL, visible poses or scanouts."""
from pathlib import Path
import sys,json,hashlib,zipfile,statistics
out={}
for aid,digest in [[16679175276,"995bc453d8eab885b3da6e1b5df23fc264d93d4212a645f06def306bf6c287af"],[16677839789,"c0bba702257947bddce5b346c1acdb6a9a4afdb53e2be84241bd3782e2267600"]]:
 path=Path(sys.argv[1])/(str(aid)+'.zip');assert hashlib.sha256(path.read_bytes()).hexdigest()==digest
 rows={}
 with zipfile.ZipFile(path) as z:
  assert not z.testzip()
  for k in z.namelist():
   tag=k.split('-')[2][-1];d=json.loads(z.read(k));r,=d['rows'];width=r['width']
   assert d['status']=='MEASURED' and d['product']==('b7c843ea10411a3474b7f87e457414d0b81beeae' if tag in 'AD' else '1e8c49a7a355ff654ff0aa7e49bb8d407aadd27a')
   assert d['src']=='62148cfa96174915db5b1aa16e6106919252bd78'
   assert r['location']['before']['render']==r['location']['after']['render']
   assert r['location']['after']['pt']['visible'] and not r['location']['before']['pt']['visible']
   assert r['surface']==r['nextSurface']!=r['locatedSurface'] and r['stepOutside']['after']>r['stepOutside']['before']
   u=r['data'];samples=u['submitted'];dt=u['rawIntervalsMs'];assert len(dt)>=180 and sum(dt)>=26000
   a=list(zip(samples,samples[1:],dt))
   def part(seq):
    wall=sum(x[2] for x in seq)/1000
    distinct=sum(v[0]>t[0] and v[1]>t[1] for t,v,w in seq)
    vis=sum(v[0]>t[0] and v[1]>t[1] and v[2] for t,v,w in seq)
    held=sum(v[9]=='held-exterior' for t,v,w in seq)
    assert all(not v[2] and v[4]==0 for t,v,w in seq if v[9]=='held-exterior')
    return dict(samples=len(seq),seconds=wall,ratio=sum(v[0]-t[0] for t,v,w in seq)/wall,
      visible=vis,real=distinct,realHz=distinct/wall,holds=held,draws=sum(v[1]-t[1] for t,v,w in seq),
      triangles=sum(v[6]-t[6] for t,v,w in seq),p95=sorted(w for t,v,w in seq)[int(.95*len(seq))])
   mo=part(a); assert mo['real']==u['distinctSubmittedPhysicalFrames']
   rows[tag]=dict(full=mo,onCamera=part([x for x in a if x[0][2] and x[1][2]]),late=part([x for x in a if x[0][0]>=14]),pixel=r['surface'],recenter=r['location']['after']['pt'],legacy170=r['historical170'],initial=r['stepOutside']['before'],single=r['stepOutside']['after'],script=r['countersAfter']['ScriptDuration']-r['countersBefore']['ScriptDuration'])
 assert set(rows)==set('ABCD') and len(set(v['pixel'] for v in rows.values()))==1
 out[width]={'zip':aid,'order':rows}
print(json.dumps(out))