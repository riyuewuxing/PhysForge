# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
ans={'zip':digest}
native={"kinetic-md-300-maxwell":"da58a030541c1b8029ede428b2faef5449a96301b4eb2d94f44705a82037a71e","carnot-crossed-reservoirs":"9aacb827a3b14ec7411c5cf929763c363b6fc4799faaa923bef37091110bc4da","rect-pv-wide":"fd0c7fe0bda9fcef0acc8a8b5b96933429f02ae8d29dc8a797f0f816cda6b519","md-fast-sample":"5261c2a22f8ae05658ededd2207b8e2424ffcba4a9b123476d353c1809ffd3bc","rect-pv-thermo-cycle":"a39fb9eba560696e322b508236f08d3c5d687364dd19901bf6a56f0499c81412","md-400-pollen":"516460f03c7fc9b83ff04ef50f93df747a1a96640e63eefe474a39ae8ce2731d","carnot-ideal-cycle":"b2cf0f832b3dcc291ae6ce1583ad7b0b0a5f78d7b20f37961da47d11ec4ff477"}
if 'report.json'in names:
 doc=z.read('report.json');v=json.loads(doc);ids=v['id'];k=ids.split('/')[-1]
 P=v['native']['proposal']
 assert v['product']=='aa1aed1da134d3dbff4593e2ff74a89614293f93' and v['runner']=='c63245cea6abaf8defd246f888facd417102759d' and P['sha256']==native[k]
 assert len(v['pairs'])==len(v['cells'])==14 and len({(x['W'],x['pal'])for x in v['pairs']})==14
 Q=[q for q in v['cells']if q['variant']=='proposed'];assert len(Q)==len(set((q['W'],q['palette']) for q in Q))==14
 def check(t):
  if not t['valid']:
   assert k=='carnot-crossed-reservoirs' and t=={'valid':False,'Tc':450,'Th':400};return {'valid':False}
  R=t['n']*8.31446261815324;A=t['Tc'];B=t['hot'];W=t['W'];m=0;parts=t['segs'];assert len(parts)==4;P=V=0
  for i,s in enumerate(parts):
   a,b=s['v'];c,d=s['p'];p,q=parts[(i+1)%4]['v'][0],parts[(i+1)%4]['p'][0];ta=a*c/R;tb=b*d/R;assert min(a,b,c,d,ta,tb)>0
   I=1.5*R*(tb-ta)
   if k.startswith('carnot'):
    if i%2==0:
     w=R*ta*math.log(b/a);m=max(m,abs(ta-tb));assert abs(ta-(B if i==0 else A))<1e-7
    else:
     w=-I;m=max(m,abs(d*b**(5/3)/(c*a**(5/3))-1))
   else:
    if i%2==0:w=0;m=max(m,abs(a-b))
    else:w=c*(b-a);m=max(m,abs(c-d))
   m=max(m,abs(b-p),abs(d-q),abs(I-s['du']),abs(s['w']-w),abs(s['q']-w-I));P+=w;V+=max(0,w+I)
  if k.startswith('carnot'):Aq=R*(B-A)*math.log(2.5);eff=100*(1-A/B)
  else:
   g,x=(3,4) if k=='rect-pv-wide' else (2,2.2)
   Aq=R*A*(g-1)*(x-1);eff=100*(g-1)*(x-1)/(1.5*(g-1)+2.5*g*(x-1));m=max(m,abs(A*g*x-B))
  m=max(m,abs(P-Aq),abs(W-Aq),abs(t['read']-Aq),abs(t['efficiency']-eff),abs(100*P/V-eff));assert m<1e-7,(k,m)
  return {'n':t['n'],'eta':eff,'W':Aq,'maxAbs':m}
 s=[]
 for q in Q:
  assert not q['errors'] and q['status']=='VERIFIED_NATIVE_STATIC_DRAWING_SCIENCE_AND_SCOPED_INPUT'
  assert q['projector']['projected'] and q['projector']['sourceTime']==q['studio']['sourceTime']==0 and not q['studio']['projected']
  if q['W']>=900:assert q['projector']['bodyFont']>1.1*q['studio']['bodyFont'] and q['projector']['ppm']>=q['studio']['ppm']*(1-1e-5)
  for t in q['images']:
   a=z.read(t['file']);assert t['identical']==(t['before']==t['sha256']);assert H(a)==t['sha256'] and len(a)==t['bytes'] and Image.open(io.BytesIO(a)).size==(q['W'],q['H'])
  assert all(t['raw']['nonblank']==0 for t in q['clearance'] if t['visible'])
  u={'W':q['W'],'theme':q['palette'],'title':[q["studio"]["bodyFont"],q["projector"]["bodyFont"]],'start':check(q['orig']),'images':[t['sha256']for t in q['images']]}
  if q.get('direct'):
   t=q['direct'];u['target']=t['requested'];u['after']=check(t['after']);assert (t['after']['hot']if k.startswith('carnot') else t['after']['n'])==u['target']
  u['different']=[t['file']for t in q['images']if not t['identical']];s.append(u)
 assert len([r for r in s if 'target' in r])==8
 ans['static']=dict(id=ids,report=H(doc),native=P,source=v['runner'],rows=s,compared=sum(q['total']for q in v['pairs']),equal=sum(q['matched']for q in v['pairs']),stage=sum(len(q['clearance'])for q in Q))
 
assert ans['static']['stage']==36
assert ans['static']['equal']==sum(len(r['images'])-len(r['different'])for r in s)
print(json.dumps(ans))