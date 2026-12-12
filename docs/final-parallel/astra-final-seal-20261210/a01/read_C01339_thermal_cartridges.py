# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
md={'kinetic-md-300-maxwell':(300,1,1),'md-400-pollen':(400,1,1),'md-fast-sample':(200,0,2)}
def get(n):return json.loads(z.read(n))
def valid(d,b):
 a=z.read(d+b['file']);assert H(a)==b['sha256'] and len(a)==b.get('bytes',len(a))
def image(t):
 a=z.read('collected/gas/'+t['name']);assert H(a)==t['sha256']and len(a)==t['bytes']
def near(a,b):return abs(a-b)<1e-8*max(1,abs(a),abs(b))
def info(q):
 s=z.read(q);return H(s),json.loads(s)
o={'zip':digest,'rows':[]}
ans={'zip':digest}
o['kind']='gesture';o['report'],g=info('collected/gas/report.json');W=g['width'];o.update(width=W,base=g['base'],product=g['product'],runner=g['runner'])
assert len(g['rows'])==6 and g['product']=='c01339fa6896f760f6f411cf439459022f59d140' and g['runner']=='795b624cd795037512f54ac1abd72e3ca4789829' and g['base']=='6c1d1e05cc9933a7f62d765fdb6fe0321900488f3cdb07d93909eb2fed746b16'
for b in g['rows']:
  N,c,v=md[b['key']]
  assert b['status']=='MEASURED' and b['cold'] and not b['errors']and b['host']=='file'
  assert len(b['images'])==3 and b['studio']['n']==b['drag']['gas']==N and b['studio']['tracer']==bool(c)
  assert b['large']['hit']and b['large']['hash']==b['studio']['hash']and b['large']['ppm']>=b['studio']['ppm']*.99999
  for t in b['images']:image(t);assert Image.open(io.BytesIO(z.read('collected/gas/'+t['name']))).size==(W,g['height'])
  assert b['studio']['hit']and b['studio']['speed']==v and near(b['drag']['ratio'],(b['drag']['target']/v)**2)
  o['rows'].append(b)
ans['gas']=o
if 'collected/paired/report.json'in names:
 doc=z.read('collected/paired/report.json');v=json.loads(doc);ids=v['id'];k=ids.split('/')[-1]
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
   a=z.read('collected/paired/'+t['file']);assert H(a)==t['sha256'] and len(a)==t['bytes'] and Image.open(io.BytesIO(a)).size==(q['W'],q['H'])
  assert all(t['raw']['nonblank']==0 for t in q['clearance'] if t['visible'])
  u={'W':q['W'],'theme':q['palette'],'title':[q["studio"]["bodyFont"],q["projector"]["bodyFont"]],'start':check(q['orig']),'images':[t['sha256']for t in q['images']]}
  if q.get('direct'):
   t=q['direct'];u['target']=t['requested'];u['after']=check(t['after']);assert (t['after']['hot']if k.startswith('carnot') else t['after']['n'])==u['target']
  s.append(u)
 assert len([r for r in s if 'target' in r])==8
 ans['static']=dict(id=ids,report=H(doc),native=P,source=v['runner'],rows=s,compared=sum(q['total']for q in v['pairs']),equal=sum(q['matched']for q in v['pairs']),stage=sum(len(q['clearance'])for q in Q))
 
if W==2560:
 o={'zip':digest,'rows':[]}

 fn=next(t for t in names if t.endswith('current-file/report.json')or t.endswith('ce05-web/report.json'))
 base=fn.removesuffix('report.json');o['report'],g=info(fn);o.update(kind=g['host'],product=g['product'],runner=g['source'])
 for a in g['rows']:
  k=a['key']
  if k not in md:continue
  N,c,v=md[k];assert a['status']=='PASS' and not a['pausedOwner']['visible']
  for t in a['images']:valid(base,t)
  raw,frames=info(base+a['raw']['name']);assert raw==a['raw']['sha256'] and len(frames)==a['frameCount']>=12
  e0=frames[0]['e'];assert frames[0]['t']==0 and frames[-1]['t']>=1.25 and all(a['t']<b['t']for a,b in zip(frames,frames[1:]))
  for f in frames:
   assert f['n']==N and f['pollen']==c and f['particles']==N+c and f['physicalSpeed']==v
   assert near(f['t'],f['outerTime']) and near(f['temperature']*N,f['gasE']) and abs(f['e']/e0-1)<1e-8
   if f['t']>0:assert abs(4*f['L']*f['t']*f['wall']-f['impulse'])<1e-7
   else:assert 'wall'not in f
  assert any(t['collisions']>0 for t in frames);o['rows'].append(a)

 assert len(o['rows'])==3;ans['live']=o
print(json.dumps(ans))
