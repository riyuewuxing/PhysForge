# Public evidence reader. Use only a downloaded GitHub ZIP and the digest in the accompanying per-ID receipt.
import sys,json,zipfile,hashlib,io
from PIL import Image
H=lambda b:hashlib.sha256(b).hexdigest()
a=open(sys.argv[1],'rb').read()
assert 'sha256:'+H(a)==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(a));names=z.namelist()
import math
doc=z.read('report.json');v=json.loads(doc);ids=v['id'];k=ids.split('/')[-1]
P=v['native']['proposal']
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
  a=z.read(t['file']);assert H(a)==t['sha256'] and len(a)==t['bytes'] and Image.open(io.BytesIO(a)).size==(q['W'],q['H'])
 assert all(t['raw']['nonblank']==0 for t in q['clearance'] if t['visible'])
 u={'W':q['W'],'theme':q['palette'],'title':[q["studio"]["bodyFont"],q["projector"]["bodyFont"]],'start':check(q['orig']),'images':[t['sha256']for t in q['images']]}
 if q.get('direct'):
  t=q['direct'];u['target']=t['requested'];u['after']=check(t['after']);assert (t['after']['hot']if k.startswith('carnot') else t['after']['n'])==u['target']
 s.append(u)
assert len([r for r in s if 'target' in r])==8
print(json.dumps(dict(id=ids,report=H(doc),native=P,source=v['runner'],rows=s)))
