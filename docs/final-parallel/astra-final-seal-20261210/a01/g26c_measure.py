"""Additional remeasurement; never a replacement for per-record camera and engineering gates."""
from pathlib import Path
from collections import Counter
import json,itertools,math
base=Path(__file__).resolve().parent
load=lambda name:json.loads((base/name).read_bytes())
p='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b'
x,a,m,v,d,g,t=map(load,['G26C_TEN_TECHNICAL.json','G26C_BOUND_BUNDLES.json','G26C_TEN_DOWNLOADS_BOTH_BASES.json','G26C_CURRENT_VIEW_AND_MOTION.json','G26C_DESKTOP_VISIBLE.json','G26C_CONFIRMED_WORKER_AND_ROUTES.json','G25B_VISIBLE_INK_AND_RESPONSE.json'])
for b in (x,a,m,v,d,g):assert b['product']==p
assert g['previous']==a['previous']==x['previous']
for f in x['evidence']:assert (base/f).is_file()
for r,n in [(a['build'],3),(a['hosting'],7),(a['independentBinding'],1),(d['desktop'],3),(v['matrix'],10),(m['teacher'],6)]:
 assert r['conclusion']=='success' and len(r['jobs'])==n and all(i[-1]=='success'for i in r['jobs'])
 assert len({q['id']for q in r['archives']})==len(r['archives'])
for r,s in [(a['hosting'],a['host']),(v['matrix'],v['observations']),(m['teacher'],m['observed']),(d['desktop'],d['observations'])]:
 assert sorted(z['zip']for z in r['archives'])==sorted(z['zip']for z in s)
assert a['binds']['zip']==a['independentBinding']['archives'][0]['zip']
B=a['actual'];s=a['static']['static']
assert (s['exit'],s['files'],s['found'],s['passes'])==(0,209,209,1224)
assert len(B['owners'])==23 and sum(B['owners'].values())==185
assert len(B['native'])==9 and len(B['b5'])==4
R={r['id']:r for r in x['rows']};K={t['key']for t in R.values()}
assert len(x['rows'])==len(R)==len(K)==10 and set(B['school'])==set(R)
for n in ['root','pages']:
 name=n+'-dist/';b=B['manifests'][n];gg=g['graph'][name];j=a['binds']['record']['indexes'][name]
 assert b['product']==p and b['count']==648 and b['gzip']<350000
 assert b['manifestSha256']==g['newManifest'][name]==j['after'] and j['before']==g['oldManifest'][name]
 assert (gg['same'],len(gg['renamed']),len(gg['changed']))==(388,251,9)
 sw=gg['precache'];assert sw['samePostUrlMultiset'] and sw['preciseAliasCheck'] and sw['sameWorkerShell']
 assert(sw['entries'],sw['unique'],sw['md5VerifiedOld'],sw['md5VerifiedNew'])==(607,606,295,295)
 assert sorted(q['proof']['identifiersCompared']for q in j['receipt'])==[3688,10348]
 assert set(k[0]for k in gg['changed'])==set([v['file']for v in j['receipt']]+['sw.js']+[w[0]for w in gg['material']if w[4]])
 assert Counter(k for w in gg['material'] if w[4]==w[5] for k in w[4])==Counter({k:3 for k in K})
assert d['fileTransfer']['receipt']==t['pairedObservation']
f=[q for q in t['items']if q['artifact']in d['fileTransfer']['archives']]
assert len(f)==3 and all(y['host']=='file'and y['width']>=1920 for q in f for y in q['sets'])
for q in f:assert any(a['id']==q['artifact']and a['zip']==q['zip']for a in t['pairedObservation']['archives'])
M=v['observations'];D=d['observations'];allsets=M+D+f
def archive(i,g):
 return next(r['id']for u in g for r in u['archives']if r['zip']==i['zip'])
def vv(i):return archive(i,[v['matrix'],d['desktop'],t['pairedObservation']])
def mm(i):return archive(i,[m['teacher']])
def near(a,b,eps=1e-8):assert abs(a-b)<=eps,(a,b)
def verifybody(key,q,changed=False):
 b=q['impactParamB'];J=q.get('normalImpulse',0)
 for t0 in ['momentumResidual','cmResidual']:near(q[t0],0)
 if key.startswith('boat-'):
  near(q['px'],0);near(q['py'],0);near(q['xCm'],-1.35*1.4/4.4)
  if key=='boat-zero-speed':
   near(q['x2'],0);near(q['relativePosition'],-1.35);assert not q['walkProgress']and not q.get('walkDuration')
  else:
   near(q['x2'],-1.4*2.7/4.4);near(q['walkDuration'],2.7);near(q['walkProgress'],1);near(q['relativePosition'],1.35)
  for h in ['vx1','vx2','vy1','vy2']:near(q[h],0)
  return
 linear=key.startswith('elastic-');u=3 if linear else 4;m1,m2=(4,1)if linear else (2,2);e=.5 if changed else 1
 near(q['px'],u*m1);near(q['py'],0);near(q['ek']+q['heatLostJ'],m1*u**2/2)
 near(q['energyResidual'],0)
 if key in ('oblique-grazing','oblique-miss'):
  near(b,.6 if key.endswith('grazing')else .66);near(q['vx1'],4);near(q['vx2'],0);near(J,0);near(q['heatLostJ'],0)
  assert not q['collided']
 else:
  near(b,0 if linear else .36);nx=math.sqrt(.6**2-b**2)/.6;ny=-b/.6
  near(q['impactTime'],(2.6-.6*nx)/u);near(J,(1+e)*nx*u/(1/m1+1/m2))
  near(q['vx1'],u-J*nx/m1);near(q['vy1'],-J*ny/m1)
  near(q['vx2'],J*nx/m2);near(q['vy2'],J*ny/m2)
  near(q['heatLostJ'],(1-e*e)*(u*nx)**2/(2*(1/m1+1/m2)))
  if not linear and not changed:near(q['vDotProduct'],0)
def light(k,q):
 below=k.endswith('cutoff')
 nm=650 if below else 405;wf=4.31 if below else 2.36;hc=6.62607015e-34*299792458*1e9/1.602176634e-19
 near(q['wavelengthNm'],nm);near(q['workFunctionEv'],wf);near(q['photonEnergyEv'],hc/nm);near(q['cutoffWavelengthNm'],hc/wf)
 active=hc/nm>wf and q['intensityRel']>0
 assert bool(q['thresholdPassed'])==(not below)
 assert bool(q['emissionActive'])==bool(q['stoppingDefined'])==active
 if active:
  assert q['currentMa']>0
  near(q['stoppingVoltageV'],hc/nm-wf);near(q['maxKineticEv'],hc/nm-wf)
 else:
  near(q['currentMa'],0);assert q.get('stoppingVoltageV')is None
  if not below:near(q['maxKineticEv'],hc/nm-wf)
for id,r in R.items():
 key=r['key'];L=key.startswith('photoelectric-');boat=key.startswith('boat-')
 assert r['product']==p and set(r['gateEvidence'])==set('ABCDEFG') and all(r['gateEvidence'].values())
 assert B['school'][id]=={'bytes':r['byteCount'],'sha':r['sha256']} and r['byteCount']<2500000
 assert r['nativeArchive']==next(y['id']for y in a['build']['archives']if y['zip']==B['zip'])
 if L:assert B['school'][id]==t['native'][key]
 used=[y for y in allsets if any(id in q['rows']for q in y['sets'])]
 assert set(r['visualArchives'])==set(map(vv,used)) and len(used)==10
 pairs=[q for u in used for q in u['sets']if id in q['rows']]
 assert len(pairs)==20 and {(q['host'],q['width'],q['theme'])for q in pairs}==set(itertools.product(['web','file'],[1024,1280,1920,2560,3840],['chalkboard','projector']))
 for q in pairs:
  x0=q['rows'][id];assert len(x0['images'])==2 and all(len(y)==64 for y in x0['images'])and x0['exitDelta']==0
  if q['host']=='file':
   z=q['network'];assert z['online']==200 and 'ERR_INTERNET_DISCONNECTED'in z['offline']and not z['routeHandlers']
  if L and (q['host']=='web'or q['width']<=1280):
   assert len(x0['events'])==2 and all(o['point']['hit']for o in x0['events'])
 obs=[(vv(o),q['row'])for o in M for q in o['visible'if L else 'dynamics']if q['row'].get('key',q['row'].get('preset'))==key]
 assert {i for i,q in obs}==set(r['directArchives']) and sorted(q['host']for i,q in obs)==['file','web']
 for i,q in obs:
  assert not q['errors']
  if L:
   assert any(e['type']=='input'and e['trusted']for e in q['events'])and any(e['key']=='Enter'and e['trusted']for e in q['events'])
   c1,c2=q['before'],q['after'];light(key,c1);light(key,c2)
   assert c1['intensityRel']!=c2['intensityRel']
   if c1['emissionActive']:near(c1['currentMa']*c2['intensityRel'],c2['currentMa']*c1['intensityRel'])
   if key.endswith('closed'):assert not c1['emissionActive']and c2['emissionActive']
  else:
   w=q['witness'];assert w['frames']==w['onFixedGrid']>=8 and w['maxObservedFrameGap']<.05
   assert w['post']>0 and(w['pre']>0 or key=='boat-zero-speed')
   if key.startswith('elastic-'):assert w['firstAfterTick']==160
   if boat:assert any(y[0]=='input'and y[2]for y in q['trusted']) and any(y[1]=='Enter'and y[2]for y in q['trusted'])
   verifybody(key,q['last'])
 if not (L or boat):
  edited=[u['row']for y in M for u in y['rail']if u['row']['preset']==key]
  assert sorted(e['host']for e in edited)==['file','web']
  for q in edited:
   assert {'pointerdown','gotpointercapture','pointermove','pointerup','lostpointercapture'}<={e['type']for e in q['events']if e['trusted']}
   verifybody(key,q['after'],True)
 pairs=[(s['origin'],mm(s),q)for s in m['observed']for q in s['rows']if q['id']==id]
 assert set(r['mediaArchives'])=={j for _,j,q in pairs} and sorted(b for b,j,q in pairs)==['pages','root']
 for b,j,q in pairs:
  assert len(q['objects'])==6 and {w['format']for w in q['objects']}=={'scene','svg','webm','strobe','print6x','tikz'}
  assert all(len(w['sha256'])==64 and w['bytes']>0 for w in q['objects'])
  assert q['decoded']>0 and q['duration']>0
  assert q['held']==(L or key=='boat-zero-speed')
  if q['held']:assert q['times']==[0,0]
  else:assert q['times'][1]>q['times'][0] and q['unique']>1
 print(key,20,'pairs',len(pairs)*6,'exports',r['sha256'])
assert sum(u['row']['witness']['frames']for o in M for u in o['dynamics'])==813
assert sum(q['decoded']for o in m['observed']for q in o['rows'])==851
assert len([i for o in M+D for i in o['ink']if not i['cuts']])==56
assert sum(len(o['highInk'])for o in M)==72
print('10 technical rows, 200 pairs (176 current + 24 byte-matched native); 813 observed ticks, 8 direct rail and 8 actual intensity edits; 120 files + 851 decoded frames; no formal acceptance')
