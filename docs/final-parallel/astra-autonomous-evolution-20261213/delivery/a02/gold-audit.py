#!/usr/bin/env python3
"""Independently reconstruct numerical claims from classroom, drawing and pacing witnesses."""
import collections,json,math,statistics,struct,sys,zipfile,hashlib
from pathlib import Path
assert __debug__
D=Path(sys.argv[1]);P=json.loads(Path(sys.argv[2]).read_bytes())
rc=json.loads(Path(sys.argv[3]).read_bytes());fp=json.loads(Path(sys.argv[4]).read_bytes())
web={s['pins']['product']:s['web'] for s in [rc,fp]}
H=lambda b:hashlib.sha256(b).hexdigest()
C=collections.Counter(); G={}; M={}; Q={}; metrics={}; sides={}; lows=[]; armRows=[]; residual=[0,0,0]
def cmp(a,b,tol=1e-9):
 assert math.isfinite(a) and abs(a-b)<=tol*max(1,abs(b)),(a,b)
def rod(t,v,i,x):
 V=-4*math.expm1(-t/4);X=1+4*t-4*V;I=3-.75*V
 for j,(u,w) in enumerate(zip((v,i,x),(V,I,X))):cmp(u,w,2e-9);residual[j]=max(residual[j],abs(u-w))
 C['rodStates']+=1
def lum(a):
 y=list(map(lambda k:k/255,a));return sum(c*(t/12.92 if t<=.04045 else ((t+.055)/1.055)**2.4) for t,c in zip(y,[.2126,.7152,.0722]))
def art(q,base=''):
 raw=z.read('evidence/'+base+q['file'])
 assert len(raw)==q.get('bytes',len(raw)) and H(raw)==q['sha256']
 C['boundFiles']+=1
 return raw
def measured(seq):
 m=[(v['ms'],v['t']) for v in seq]
 ds=[b[0]-a[0] for a,b in zip(m,m[1:])]
 assert min(ds)>0 and all(b[1]>a[1] for a,b in zip(m,m[1:]))
 return (1000*len(ds)/(m[-1][0]-m[0][0]),1000*(m[-1][1]-m[0][1])/(m[-1][0]-m[0][0]),sorted(ds)[math.ceil(.95*len(ds))-1])
def pacing(r):
 assert r['geometry']==[1296,685,1]
 f=r['frames'];s=[v for v in f if v['ms']>=1500]
 for v in f:rod(v['t'],v['v1'],v['current'],v['x1'])
 a=measured(f); b=measured(s)
 for n,stats in [('all',a),('steady',b)]:
  cmp(stats[0],r[n]['hz']);cmp(stats[1],r[n]['speed'])
  assert r[n]['count']==len(f if n=='all' else s)
 if r['arm']=='B': assert r['path']==web[product][host]['entry']
 armRows.append([i,r['arm'],r['speed'],len(f),*a,*b])
def lens(r):
 q=r['points'];assert len(q)==9 and q[0]==r['first'] and q[-1]==r['last'] and q[2]==r['positioned']
 dt=q[-1]['t']-q[0]['t'];dy=q[-1]['y']-q[0]['y']
 assert all(w['t']>v['t'] for v,w in zip(q,q[1:]));cmp(q[2]['t'],2/60)
 integral=sum((w['t']-v['t'])*(v['y']+w['y'])/2 for v,w in zip(q,q[1:]))
 for a,b in zip(r['metrics'],[dt,dy,dy/dt,integral],strict=True):cmp(a,b,1e-11)
 if r['tag'] in ('measure-0','measure-11','offline-reload'):
  assert r['layout']['content']<=r['layout']['w']+1;C['measuredLayouts']+=1
 assert metrics.setdefault(r['id'],q)==q
 if r.get('replay'):
  x=r['replay'];cmp(x['t'],q[2]['t']);cmp(x['v1'],q[2]['y']);rod(x['t'],x['v1'],x['current'],x['x1']);C['fullStateReplays']+=1
 C['twoPoint']+=1
def bearing(b):
 s=b['state'];vectors=[list(s[k].values()) for k in ['velocity','a','B']];v,a,B=vectors
 def dot(v,w):return sum(i*j for i,j in zip(v,w))
 true=math.degrees(math.acos(dot(v,B)/math.sqrt(dot(v,v)*dot(B,B))))
 assert b['angle']==f'{true:.1f}°'
 for k in range(3):
  cmp(a[k],s['qOverM']*1e6*(v[k-2]*B[k-1]-v[k-1]*B[k-2]))
 theta=[]
 for vec,(name,length,rot,visibility) in zip(vectors,b['shown'],strict=True):
  xx,yy,_=zip(*b['axes']);phi=math.degrees(math.atan2(-dot(vec,yy),dot(vec,xx)))
  seen=float(rot[7:-1]);assert abs(phi-seen)<.06 and visibility=='visible' and length>=20;theta.append([name,phi,seen])
 return [true,theta]
def flags(r,j):
 wide=r['wide'];small=r['layout']
 for l,a,b in [(small,1024,571),(wide,1729,863)]:
  assert (l['dpr'],l['innerWidth'],l['innerHeight'],l['scrollWidth'])==(1,a,b,a)
  if j==23:assert l['stage-canvas-box']['w']==a and l['stage-canvas-box']['h']==b
 if j<23:
  assert [wide[n]['w'] for n in ['left-catalog-rail','right-control-panel']]==[87.796875,337.6875]
  assert [wide['stage-tool-dock'][k] for k in ['w','h']]==([297.171875,102.765625] if j!=22 else [481.5625,140.828125])
 if j==20:
  x=r['rendered'];t=x['t'];cmp(t,85/60);rod(t,x['v1'],x['current'],x['x1']);u=math.exp(-t/4)
  E=2.25*x['v1']**2;W=72*(1-u);Qh=36*(1-u*u);cmp(W,E+Qh);phys=[x,E,Qh,W]
 elif j==21:
  t=math.radians(35);u=math.asin(1.5*math.sin(t));a,b=math.cos(t),math.cos(u)
  T=1-.5*(((1.5*a-b)/(1.5*a+b))**2+((a-1.5*b)/(a+1.5*b))**2)
  assert r['interface']['value']==f'{100*T:.1f}%' and r['interface']['tail']>25
  phys=[math.degrees(u),math.degrees(math.asin(1/1.5)),T,r['interface']]
 elif j==22:
  lo,hi=0.,12.
  def amps(u):return .25*u**.65
  for _ in range(70):
   u=(lo+hi)/2
   if u+(u/10.6+amps(u))*(1.5+9.4)>12:hi=u
   else:lo=u
  expected=[12-1.5*(u/10.6+amps(u)),u,amps(u),amps(u)*u]
  assert r['divider'][0][-1]==1.5 and r['divider'][1][-1]==10.6 and r['bottomInset']>0
  for expectedOne,(_,reported,shown) in zip(expected,r['divider'][2:],strict=True):
   cmp(expectedOne,reported,1e-6);assert f'{expectedOne:.3f}'==f'{shown:.3f}'
  phys=[expected,r['divider'],r['bottomInset']]
 else:phys=bearing(r['bearings'])
 v=[r['id'],r['reference'],r['images'],phys,small,wide];assert G.setdefault(r['tag'],v)==v
def read(name):
 b=z.read('evidence/'+name);Q[i+'/'+name]=H(b);p=json.loads(b)
 assert p['product']==product and p['runner']==runner and (p.get('source') or p['build'])==source and p['host']==host
 return p
for i,(g,run,runner,source,product,digest) in sorted(P.items()):
 f=D/(i+'.zip');assert H(f.read_bytes())==digest
 z=zipfile.ZipFile(f);assert z.testzip()==None
 m=json.loads(z.read('evidence/mount.json'));assert m['source']==source and m['product']==product
 if 'base' in m:
  host={'/':'root','/PhysForge/':'pages'}[m['base']]
  assert m['manifestSha256']==web[product][host]['manifest']
 else:
  host='native'
  for x in m['rows']:assert rc['native'][x['file'][:-5]][-1]==x['sha256']
 if g in ('late-fast','late-slow'):
  pc=read('clock.json');assert pc['prior']['product']=='a4ba13aa0e565b46b6ed5fdc942627d85a3de003' and not pc['errors'] and not pc['external']
  assert ''.join(r['arm'] for r in pc['rows'])=='ABBABAAB'
  for r in pc['rows']:pacing(r)
  continue
 pp=read('report.json');rows=pp['rows'];assert pp['phase']=='complete' and len(rows)==(24 if host=='root' else 20)
 for j,r in enumerate(rows):
  assert r['ok'] and not r['outside'] and not r['errors'] and r['entryPreset']==r['id'].split('/')[1]
  for q in r['images']:art(q)
  if j<12 or j==17:
   if j==17:assert r['offlineReload'] and r['offline']
   lens(r)
  elif j<=15:assert r['before']==r['after'] and r['before']
  elif j==16:
   for v in r['frames']:rod(v['t'],v['v'],v['I'],v['x'])
   M[i]=[len(r['frames']),r['actualRatio']]
  elif j in (18,19):
   full=j==18;expected=['button','platform','key'] if full else ['button','key']
   assert [q['way'] for q in r['rounds']]==expected
   for q in r['rounds']:assert q['mode']==('fullscreen' if full else 'window') and q['actual']==q['full']==full and q['restored']
   C['restores']+=len(expected)
  else:flags(r,j)
 if host=='native':
  for s in read('side.json')['rows']:
   assert s['status']=='PASS' and not s['events'] and rc['native'][s['file'][:-5]][-1]==s['sha256']
   assert len(s['changes'])==3 and s['next']['t']>0
   for q in s['changes']:
    cmp(q['wanted'],q['panel'],1e-14);assert q['old']!=q['panel']==q['state'][q['key']]
   for q in s['images']:art(q)
   sides[s['key']]=len(s['changes'])
 else:
  for r in read('catalog.json')['runs']:
   assert r['offline'] and not r['errors'] and not r['lowContrast'] and not r['wide'] and r['count']==42 and r['filtered']==1
   assert all(x['cached'] for x in r['mods']) and len(r['readings'])==6
   for x in r['readings']:cmp(x['after']-x['before'],1/60)
   for c in r['palette']+r['darkPalette']:
    a,b=sorted([lum(c['fg']),lum(c['bg'])]);ratio=(b+.05)/(a+.05);cmp(ratio,c['ratio']);lows.append(ratio);assert ratio>=4.5
   for q in r['photos']:art(q)
   C['catalogOffline']+=1
  for r in read('rail/report.json')['rows']:
   q=r['actual'];step=r['step']; assert not r['errors'] and r['status']=='PASS' and len(r['geometry']['balls'])==4
   cmp(q['t'],step/60);cmp(q['mechanicalEnergyJ'],q['kineticEnergy']+q['potentialEnergy'])
   assert abs(q['mechanicalEnergyJ']-13.908)<.005*13.908
   assert q['rapierActive']==1 and (q['railClearanceM']>0)==(step==180)
   if step==180:assert q['lastBallVy']<-11 and '-11.07' in r['geometry']['lines'][1]['label']
   for x in [r['live']]+r['objects']:art(x,'rail/'+str(step)+'/')
   C['rail']+=1
assert (len(G),len(armRows),len(sides),len(metrics),C['restores'],C['twoPoint'],C['catalogOffline'],C['rail'])==(4,32,9,12,25,65,8,8)
P2=json.loads(Path(sys.argv[5]).read_bytes())
def fps(rows):
 edges=list(zip(rows,rows[1:]))
 active=[(x,y) for x,y in edges if y[0]>x[0] and y[1]>x[1] and y[2]>x[2] and y[3]>x[3]]
 dt=sorted(y[0]-x[0] for x,y in active);sec=(rows[-1][0]-rows[0][0])/1000
 return dict(records=len(rows),steps=len(active),sec=sec,ratio=(rows[-1][1]-rows[0][1])/sec,
             hz=len(active)/sec,p50=statistics.median(dt),p95=dt[math.ceil(.95*len(dt))-1],max=max(dt),
             calls=rows[-1][2]-rows[0][2],sumDrawCountArgs=rows[-1][3]-rows[0][3],visibleIntervals=sum(1 for x,y in active if y[5]))
gl={}
for i,digest in P2['browsers']:
 if i not in [16670721397,16670577233]:continue
 f=D/(str(i)+'.zip');assert H(f.read_bytes())==digest
 p=json.loads(zipfile.ZipFile(f).read('views.json'));assert p['runner']==P2['runner'] and p['product']==rc['pins']['product']
 h=p['host'];assert p['files']['full']==rc['web'][h]['manifest']
 for r in p['rows']:
  k=r['id'];row=gl.setdefault(k,{});row[h]=fps(r['motion'])
  if 'longTrace' in r:
   assert r['images']['tail']['stage']==[0,0,1920,1080,1920,1080]
   row[h+'Full']=fps(r['longTrace'])
   assert row[h+'Full']['steps']==len(r['longTrace'])-1
assert len(gl)==9
print(json.dumps(dict(e10Samples=gl,reports=Q,flags=G,stableLensKeys=sorted(metrics),side=sides,stats=C,contrastMin=min(lows),contrastSamples=len(lows),measuredMotion=M,maxAbsoluteRodErrors=residual,armColumns=['id','arm','speed','states','allHz','allSpeed','allP95NearestRank','steadyHz','steadySpeed','steadyP95NearestRank'],arms=armRows),sort_keys=True,ensure_ascii=False))