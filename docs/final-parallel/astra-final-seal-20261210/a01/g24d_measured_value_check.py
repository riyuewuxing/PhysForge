# Assertions are in addition to (not in place of) the original browser and build contracts.
import sys, json, math, hashlib
from pathlib import Path
h=Path(__file__).resolve().parent
load=lambda n:json.loads((h/n).read_bytes())
prod='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d'
a=load('G24D_AUTHORIZED_AND_ORIGINS.json')
s=load('G24D_NATIVE_SCIENCE.json')
e=load('G24D_OBSERVED_VISUAL_EXPORT.json')
t=load('G24D_FOUR_TECHNICAL.json')
g=load('G24D_DIMENSION_AND_WORKER_LINK.json')
trial=load('G24D_PHYSICAL_GRID_TRIAL.json')
for b in (a,s,e,t,g):assert b['product']==prod
assert trial['base']==a['parent']==g['previous']
assert list(trial['expected'])==['simulations/builder-custom-ode-lab/plugin.ts']
for r,n in [(a['gate'],3),(a['platform'],7),(a['lexical'],1),(s['receipt'],5),(e['lowRelease'],8),(e['highTrial'],4)]:
 assert r['conclusion']=='success' and len(r['jobs'])==n and all(j[-1]=='success'for j in r['jobs'])
 assert len({j['id']for j in r['archives']})==len(r['archives'])
for r,idx in [(a['platform'],a['host']),(s['receipt'],s['proof']),(e['lowRelease'],{**e['sets'],**e['exports']}),(e['highTrial'],e['sets'])]:
 for z in r['archives']:assert idx[str(z['id'])]['zip']==z['zip']
assert a['lexical']['archives'][0]['zip']==a['lexicalResult']['zip']
build=a['results']['16625821893']
assert len(build['native'])==9 and len(build['b5'])==4
assert len(build['owners'])==23 and sum(build['owners'].values())==185
assert sum(n for f,n in build['owners'].items()if '/builder-custom-ode-lab/'in f)==24
q=next(v['static']for v in a['results'].values()if 'static'in v)
assert(q['exit'],q['files'],q['found'],q['passes'])==(0,209,209,1224)
for name,route in [('root','root-dist/'),('pages','pages-dist/')]:
 b=build['manifests'][name];gg=g['graph'][route]
 assert b['product']==prod and b['count']==648 and b['gzip']<350000
 assert b['manifestSha256']==trial['build']['bases'][name]['manifestSha256']==g['newManifest'][route]
 assert (gg['same'],len(gg['renamed']),len(gg['changed']))==(388,254,6)
 assert gg['precache']['sameWorkerShell']and gg['precache']['samePostUrlMultiset'] and gg['precache']['md5VerifiedNew']==295
 assert sum('harmonic-undamped'in item[4]and item[4]==item[5]and item[3]-item[2]==946 for item in gg['material'])==3
 ast=a['lexicalResult']['record']['indexes'][route]
 assert ast['before']==g['oldManifest'][route]and ast['after']==g['newManifest'][route]
 assert sorted((v['proof']['identifiersCompared'],v['proof']['substitutions'])for v in ast['receipt'])==[(3688,93),(10348,139)]
 assert set(k[0]for k in gg['changed'])==set([v['file']for v in ast['receipt']]+['sw.js']+[w[0]for w in gg['material']if w[4]])
for item in e['highTrial']['archives']:
 k=str(item['id']);assert e['sets'][k]==trial['views'][k]
for p,v in build['b5'].items():
 assert v[0]+'  '+p in trial['native'].splitlines() and v[1]<2500000
S={}
for item in s['receipt']['archives']:
 k=item['name'].split('physical-')[1];b=s['proof'][str(item['id'])]
 S[k]=list(b['raw'].values())
 assert b['manifest']==g['newManifest']['pages-dist/']
 for filename,(length,digest) in b['native'].items():
  name=filename.split('/')[-1]
  if name=='coupled-normal-modes-beat.html':
   assert digest=='3be8380c016a8dc4d58727646b026323675b5d8783be0aabeed4d176b2edf846'and length==2193358
  else:assert [digest,length]==build['b5'][name]
 for d in S[k]:
  if 'status'in d:assert d['status'].upper().startswith('PASS')
  if isinstance(d.get('rows'),list):assert all(r['status'].startswith('PASS')and not r['errors']for r in d['rows'])
M={r['key']:r for r in t['rows']};assert len(M)==4 and set(M)==set(S['dynamics'][0]['rows'])
series=0;sec=0
for key,r in M.items():
 assert set(r['gateEvidence'])==set("ABCDEFG")and all(r['gateEvidence'].values())
 assert build['b5'][key+'.html']==[r['sha256'],r['byteCount']]
 assert {item['id']for item in s['receipt']['archives']if item['name'].endswith(('native','dynamics'))}.issubset(r['directArchives'])
 assert set(r['visualArchives'])==set(map(int,e['sets']))
 views=[(v,v['rows'][r['id']])for g0 in e['sets'].values()for v in g0['sets']]
 assert len(views)==20 and len({(v['theme'],v['host'],v['width'])for v,t0 in views})==20
 assert all(v0['exitDelta']==0 and len(v0['images'])==2 for _,v0 in views)
 r32=[w for w in S['native'][0]['rows']if w['preset']==key]
 assert {(w['host'],w['width'],w['height'])for w in r32}=={(h,w,t)for h in ['web','file']for w,t in [(1024,768),(1280,720),(1920,1080),(3840,2160)]}
 assert all(w['groups']for w in r32)
 assert len(r['mediaArchives'])==2
 for q in r['mediaArchives']:
  x=e['exports'][str(q)];row=next(row for row in x['rows'] if row['key']==key)
  assert len(row['objects'])==6 and not row['held']and row['times'][1]>row['times'][0]
  assert row['unique']>1 and row['presented']>1 and row['decoded']>1
  sec+=row['decoded']
 q=S['dynamics'][0]['rows'][key];trace=q['trace'];series+=len(trace);o=q['oracles']
 assert abs(q['singleStep']['state']['t']-1/60)<1e-12
 assert trace[0]['t']==0<q['returned']['state']['t']==trace[-1]['t']==q['fullscreen']['t']
 assert all(0<y['t']-x['t']<=.071 for x,y in zip(trace,trace[1:]))and all(x['solverValid']==1 for x in trace)
 if key=='harmonic-undamped':
  assert len(o['zeroCrossings'])==4
  for i,(lo,hi)in enumerate(o['zeroCrossings']):assert lo<math.pi*(2*i+1)/8<hi
  for x in trace:assert abs(x['x']-1.5*math.cos(4*x['t']))<1e-6 and abs(x['v']+6*math.sin(4*x['t']))<1e-6
 elif key=='kepler-elliptical-orbit':
  for x in trace:
   v=.5*(x['vx']**2+x['vy']**2)-6/math.hypot(x['x'],x['y']);ell=x['x']*x['vy']-x['y']*x['vx']
   assert not x['insideCore']and abs(ell-2.38)<1e-8 and abs(v-(.5*1.7**2-6/1.4))<1e-6
 else:
  assert o['referenceStepMaxS']<=1e-4 and max(o['max'].values())<1e-6
assert series==935 and sec==114
for r in S['kepler'][0]['rows']:
 assert r['edited']['vy']==1.6 and r['invariants']['energyMax']<4e-9 and r['invariants']['angularMax']<1e-11
 for a0 in r['samples']:
  assert abs(a0['x']*a0['vy']-a0['y']*a0['vx']-2.24)<1e-11
for r in S['nonlinear'][0]['rows']:
 assert max(r['maxError'].values())<3e-9
 f=r['final'];assert math.hypot(f.get('x',f.get('theta'))-r['originalDriveAtSameTime']['x'],f.get('v',f.get('omega'))-r['originalDriveAtSameTime']['v'])>.08
bad=S['dynamics'][0]['invalid'];assert bad['initialDomain']['afterStep']['state']['solverValid']==0
stop=bad['runtimeDomain']['terminal']['state'];assert stop['t']>0 and stop['solverValid']==0 and stop==bad['runtimeDomain']['afterRepeatedStep']['state']
assert bad['restored']['firstStep']['state']['solverValid']==1
count=0
for r in S['oscillators']:
 if 'host'in r:
  x=next(x for x in r['rows']if x['key']=='harmonic-undamped')
  assert x['edit']['from']==x['reset']['input']==1 and x['edit']['to']==2 and x['reset']['t']==0 and len(x['frames'])==12
  for f in x['frames']:assert abs(f['x']-1.5*math.cos(math.sqrt(8)*f['t']))<1e-7
 else:
  for x in r['rows']:
   if x['id']=='harmonic-undamped':count+=len(x['trace']);assert max(x['maxima'].values())<3e-8
assert count==188
print('G24d authorized: 4 B5 technical on both hosts; 935+188 states, 32 control views and 80 projection pairs, 48 downloads, 114 decoded movie frames; no formal admission')
