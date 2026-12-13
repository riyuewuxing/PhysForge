#!/usr/bin/env python3
"""Rebuild permitted view axes and supersessions from original PNGs, not gallery counts."""
import json,sys,hashlib,zipfile,collections,math,struct
from pathlib import Path
assert __debug__
D=Path(sys.argv[1])
P=json.loads(Path(sys.argv[2]).read_bytes())
A=json.loads(Path(sys.argv[3]).read_bytes())
W={x['pins']['product']:x['web'] for x in [json.loads(Path(sys.argv[4]).read_bytes()),json.loads(Path(sys.argv[5]).read_bytes()),json.loads(Path(sys.argv[6]).read_bytes())]}
sha=lambda b:hashlib.sha256(b).hexdigest()
phases=['chalkboard-studio','chalkboard-show','projector-studio','projector-show']
passive=['chalkboard-still']
def slots(ids,view,modes=phases):
 w,h=view; return {(key,w,h,m) for key in ids for m in modes}
assert set(A['delta'])==set().union(*(set(v[2]) for v in A['old']['delta'].values() if v[0]))
sizes=set().union(*(slots(A['size'],d,phases[::2])|slots(A['rest'],d,passive) for d in A['dims']))
legacy=sizes|slots(A['active'][:191],A['small'])|slots(A['delta'],A['wide'])
expected=legacy|slots(A['active'],A['small'])|set().union(*(slots(A['size'],d) for d in A['dims']))
assert (len(sizes),len(legacy),len(expected))==(296,1224,1540)
out={};meta={};slotsBy={};broken=[];checks=collections.Counter();errors=collections.Counter();slab=[];future=collections.defaultdict(dict)
def masks(v):
 x,y=v['area'][:2]
 for name,(dx,dy,dw,dh,_) in v['decor'].items():
  if name not in ('right-control-panel','stage-tool-dock','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls'): continue
  for s,u,t,r,b,*_ in v['words']+v['chips']:
   area=max(0,min(dx+dw,r+x)-max(dx,u+x))*max(0,min(dy+dh,b+y)-max(dy,t+y))
   if area>0: yield (name,s,round(area,6))
def verify_slab(v):
 t=math.radians(50)
 for n,k in [(1.5,'base'),(1.51,'result')]:
  q=v[k]
  assert q['mode']=='parallel-slab' and q['incidentAngleDeg']==50 and q['t']==0
  r=math.asin(math.sin(t)/n);a=math.cos(t);b=math.cos(r)
  Rs=((a-n*b)/(a+n*b))**2;Rp=((n*a-b)/(n*a+b))**2
  for c,y in [('refractedAngleDeg',math.degrees(r)),('lateralShift',math.sin(t-r)/b),('slabDirectTransmittance',((1-Rs)**2+(1-Rp)**2)/2)]:
   assert abs(q[c]-y)<2e-13,(q,c,y)
 assert v['note']['fullscreen'] and v['note']['gap']>20
 return v['note']['gap']
def inspect(i,pins):
 group,run,runner,build,product,digest=pins;f=D/(i+'.zip')
 assert sha(f.read_bytes())==digest
 z=zipfile.ZipFile(f);assert z.testzip()==None
 b=z.read('views.json');p=json.loads(b);host=p['host'];w=W[product][host]
 assert (p['runner'],p['build'],p['product'])==(runner,build,product)
 assert p['files']==dict(count=w['files'],full=w['manifest'],entry=w['entry'],gzip=w['nodeGzip'])
 gallery=[];imgs=[];problems=[]
 for g in p['gallery']:
  assert sha(z.read(g['n']))==g['sha']
  gallery+=g['members']
 for q in p['rows']:
  key=q['id'];seq=q['seq'];wid=q['width'];hei=q['height'];limit=q['passive']
  if q['issues']:
   broken.append([int(i),seq,key,wid,q['issues']]);problems.append(seq)
  else:
   assert q['finished'] and set(q['images'])==set(passive if limit else phases)
  if group=='slabEnd':
   assert key=='builder-optics-ray/parallel-glass-slab'
   slab.append([int(i),wid,hei,verify_slab(q['slab'])])
  for phase,v in q['images'].items():
   label=(key,wid,hei,phase);show=phase.endswith('-show');n,sz,dg=v['image'];buf=z.read(n)
   assert n==seq+'-'+phase+'.png' and len(buf)==sz and sha(buf)==dg
   assert buf[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',buf[16:24])==(wid,hei)
   assert v['theme']==phase.split('-')[0] and v['fullscreen']==show and v['math']==0
   assert v['dpr']==1 and v['viewport']==[wid,hei] and v.get('overflow',[0,0])==[0,0]
   assert v['model']+'/'+v['preset']==key
   assert not limit or (not v['events'] and not show)
   if show and not q['spatial']:assert v['events']
   imgs.append(n);checks[group]+=1
   if not q['issues'] and group in ('fpEnd','slabEnd') and show:
    x1,y1,x2,y2,wi,he=v['editorChecked']
    assert 0<=x1<x2<=wi==wid and 0<=y1<y2<=he==hei
    checks['editorInFrame']+=1
   if group in ('fpEnd','slabEnd') and not q['issues']:
    assert not (v['hits'] or v['edge'] or v['chipHits'] or list(masks(v)) or v['badLayout'])
    future[group][host,label]=(dg,{k:v[k] for k in v if k!='image'})
   if host=='pages':
    if group=='atlasEnd':
     assert label in expected and label not in out
    elif group=='timefixEnd':
     assert (key.endswith('/boat-person-recoil') or limit) and v['clock']==0 and v['clockMarker']
    elif group=='fpEnd':
     if key.endswith('/parallel-glass-slab'):continue
     assert key.startswith('optics-wave-interference/') or key.endswith('/bohr-balmer-ensemble-vs-single')
    if label not in expected:continue
    out[label]=(int(i),seq,v,group,q['issues'])
 assert sorted(gallery)==sorted(imgs) and len(imgs)==len(set(imgs))
 meta[i]=[p['part'],host,sha(b),len(imgs),len(p['gallery']),problems]
for k in ('atlasEnd','timefixEnd','fpEnd','slabEnd'):
 for i,rec in sorted(P.items()):
  if rec[0]==k:inspect(i,rec)
assert set(out)==expected and [checks[k] for k in ('atlasEnd','timefixEnd','fpEnd','slabEnd')]==[1538,16,256,72]
assert len(broken)==17 and len(slab)==18 and sum(len(v[-1])>0 for v in meta.values())==7
allowedDocks=[];titles=[];byKey=collections.defaultdict(list);effective=collections.Counter();flags=[]
for label,(i,seq,v,group,issues) in sorted(out.items()):
 key,w,h,phase=label
 assert not issues and not(v['hits'] or v['edge'] or v['chipHits']),label
 if v['badLayout']:
  assert (i,seq)==(16670441719,'005') and v['badLayout']==[['fullscreen-title',187,198]]
  titles.append([i,seq,phase])
 for name,s,area in masks(v):
  assert name=='fullscreen-title' and ((key.startswith('exp-electrical-error-lab/') and w==1024 and s.startswith('direct-scalar-')) or (key.endswith('/lc-free-energy-exchange') and w in [2560,3840] and s=='自由 LC/RLC · 无阻尼'))
  allowedDocks.append([i,seq,phase,name,s,area])
 effective[group]+=1
 for f in ['words','chips','direct']:checks[f]+=len(v.get(f,[]))
 if v['fullscreen']:checks['actualFullscreen']+=1
 if phase.endswith('-still'):checks['passive']+=1
 byKey[key].append([w,h,phase,i,seq])
assert len(titles)==2 and len(allowedDocks)==12
assert len(byKey)==216
eq={}
for g,rows in future.items():
 Akeys={k for h,k in rows if h=='root'};Bkeys={k for h,k in rows if h=='pages'}
 assert Akeys==Bkeys
 assert all(rows['root',k][1]==rows['pages',k][1] and (not k[-1].endswith('-show') or rows['root',k][0]==rows['pages',k][0]) for k in Akeys)
 eq[g]=[sum(rows['root',k]==rows['pages',k] for k in Akeys),len(Akeys),sum(k[-1].endswith('-show') for k in Akeys)]
assert len(future['slabEnd'])==72
print(json.dumps(dict(subject='dced19b9e5da29dda8fda5b8b4cf30eb2d828784',raw=meta,recovered=broken,checks=checks,selection=effective,referenceAxes={'historical':len(legacy),'representative':len(sizes),'expanded':len(expected)},docksReviewed=allowedDocks,titleReviewed=titles,pairEqual=eq,afterEdits=slab,minimumGap=min(a[-1] for a in slab),columns=['w','h','phase','artifact','seq'],keys=byKey),ensure_ascii=False,sort_keys=True))