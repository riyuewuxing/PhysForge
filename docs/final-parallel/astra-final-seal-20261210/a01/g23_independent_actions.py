# Receipts can be independently recreated with g23_read_actual.py before running this reader.
from pathlib import Path
import json,sys, math
P=Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent
load=lambda f:json.loads((P/f).read_text())
d=load('G23_CLASSROOM_DIRECT.json')
v=load('G23_FOURTEEN_PUPIL_AND_VISUAL.json')
m=load('G23_EXPORTS_AND_PLATFORM.json')
prod='cff262d6ba498463ff69aa107bc732a9e197fd2e'
assert prod==d['product']==m['product']==v['product']
J=d['run'];assert J['conclusion']=='success'and J['run']==48993871340 and len(J['archives'])==len(J['jobs'])==10
R={}
expected=0
for a in J['archives']:
 k=a['name'].split('a01-g23-real-ten-')[1];pack=d['proof'][str(a['id'])]
 assert pack['zip']==a['zip'] and pack['manifest']=='998b083c300d3f26b52f93c33283883dbbbaed8c3d1bf6cf2605b40914f2f75d'and pack['release']['source']==prod
 expected+=len(pack['png'])
 R[k]=list(pack['raw'].values())
 for t in R[k]:
  if t.get('status'):assert t['status'].startswith('PASS')
  for row in t.get('rows',[]):assert row['status'].startswith('PASS')or (k=='x02-final-gate'and row['status']=='REUSED_PRIOR_SCOPED_PASS')
for x in R['c01-qualified']:
 r=x['rows'][0];assert r['initial']['initialMechanics']['currentEnergyJ']==49
 assert r['initial']['initialMechanics']['accelerationMps2']==-2.45
 assert all(a['expected']==a['parameter']==a['rendered']for a in r['inputs']['geometry'])
 y=r['revolution'];assert y['turns']>1 and abs(y['thetaRad']-50*y['t'])<1e-8
 assert y['physics']['v']==y['physics']['omegaR']==6 and y['physics']['slipSpeed']==0 and r['reset']['afterT']==0
for t in R['c01-events']:
 q,f=[e['physics']for e in t['rows']]
 assert abs(q['comStopTimeS']-5/.35/9.8)<1e-9 and abs(q['transitionTimeExpectedS']-21/3/.35/9.8)<1e-9
 assert q['u0']==21 and q['comStopTimeS']<q['preLock']['t']<q['transitionTimeExpectedS']<q['postLock']['t']<q['returnToOriginExpectedS']<q['afterOrigin']['t']
 assert abs(q['postLock']['v']+2)<1e-9 and q['afterOrigin']['x']<0 and q['postLock']['u']==0
 assert f['editedInputs']['snappedInclineDeg']==30 and abs(f['selectedAccelerationMps2']-2.45)<1e-9
 for i,row in zip([.4,.5,2/3,1],f['paintedRows']['accelerationAndTraction'],strict=True):
  assert abs(4.9/(1+i)-float(row.split('=')[1].split(' ')[0]))<.005
for x in R['c02-physics']:
 if 'rows'not in x:
  assert x['status']=='PASS_SCOPED_SIGNED_VECTOR_PAINT' and 'Web' in x['host']
  continue
 r=x['rows'][0]
 if x['preset']=='chaos-double-pendulum':
  assert r['nativeLocalMassEdit']['invalid4Rejected'] and r['nativeLocalMassEdit']['after']==1.5
  assert abs(r['initialEnergy']['readoutJ']-r['initialEnergy']['independentJ'])<1e-10
  f=r['dynamicReadout'];assert 0<f['timeS'] and all(abs(f[f'theta{i}Rad']-f[f'theta{i}Rk4Rad'])<=.0005 for i in (1,2))
 else:
  assert r['modeLocalNativeInput']['after']==1.3 and r['modeLocalNativeInput']['invalid2p1Rejected']
  f=r['dynamicReadouts'];c=r['independentRotatingFrameOracle']
  assert max(abs(f['positionError']),abs(f['velocityError']))<1e-9
  assert abs(c['centrifugalAccel']-1.2**2*c['labRadius'])<1e-10 and abs(c['coriolisAccel']-2.4*math.hypot(c['rotVx'],c['rotVy']))<1e-10
  assert all(abs(c[k]-f[k])<=.0005 for k in ['coriolisAccel','centrifugalAccel','labRadius'])
O=next(t for t in R['oscillators']if 'product'in t)
s=0
for t in O['rows']:
 if t['id']!='coupled-normal-modes-beat':continue
 times=[r['t']for r in t['trace']]
 assert len(times)>80 and all(b>a for a,b in zip(times,times[1:]));s+=len(times)
 w=math.sqrt(45)
 for r in t['trace']:
  x=r['t']
  for i,sign in [(1,1),(2,-1)]:
   assert abs(r[f'x{i}']-.4*(math.cos(5*x)+sign*math.cos(w*x)))<1e-5
   assert abs(r[f'v{i}']+.4*(5*math.sin(5*x)+sign*w*math.sin(w*x)))<3e-5
  assert abs(r['E']/11.2-1)<3e-6
for t in R['oscillators']:
 if t is O:continue
 e=next(q for q in t['rows']if q['key']=='coupled-normal-modes-beat')
 assert e['edit']['from']==10 and e['edit']['to']==e['edit']['sharedState']==15 and len(e['frames'])==12
assert s==255
for r in R['x02-physics'][0]['rows']:
 assert not r['errors'] and r['heldClock'][-1]>r['heldClock'][0]
 obs=r['observations'][0]
 if 'measured'in obs:assert obs['true']==[3,1.5] and all(abs(y-x/1.01)<1e-9 for x,y in zip(obs['true'],obs['measured']))
 elif 'biasRelativeError'in obs:assert abs(obs['rgMeasuredOhm']-2880*120/3000)<1e-9 and abs(obs['biasRelativeError']-.04)<1e-10
 elif 'powerW'in obs:assert abs(obs['powerW']-obs['voltageV']*obs['currentA'])<1e-10 and obs['curveSamples']==11
 else:
  assert obs['tick']==[1173,573] and obs['readout']==[23.46,5.73] and len(r['nativeTransitions'])==6
for r in R['x02-native'][0]['rows']:
 assert r['cameraInvariant']
 if r.get('wiring'):assert abs(r['independentOracle']['kclResidualA'])<1e-9
for r in R['x02-precision-touch'][0]['rows']:
 assert r['cameraInvariant'] and (not r.get('role')or r['readoutChanged'])
for r in R['x02-remaining-scalars'][0]['rows']:
 for e in r.get('edits',[]):assert e['native']['native']['valid'] and e['native']['native']['value']==e['next']
ten={r['id']:r for r in load('G23_TEN_TECHNICAL.json')['rows']}
assert len(ten)==10 and sum(k.startswith('comp-')for k in ten)==6
for k,t in ten.items():
 assert sorted(t['gateEvidence'])==list("ABCDEFG")and all(t['gateEvidence'].values())and t['product']==prod
 assert all(d['proof'][str(a)]['reports'] for a in t['directArchives'])
 p=[a for a in v['identities'][str(t['nativeArchive'])]['identity']['rows']if a['id']==k]
 assert len(p)==1 and p[0]['sha256']==t['sha256']==p[0]['reference']['sha256']and p[0]['identical']
 if k.endswith('rotating-disk')or k.startswith('exp-electrical-'):
  c=[z['rows'][k]for z in d['historicalCalibrations']['proof'].values()if k in z['rows']]
  assert len(c)==1 and c[0]['current']['sha256']==t['sha256']
 combos=set()
 for a in t['visualArchives']:
  for u in v['proof'][str(a)]['sets']:
   f=u['rows'][k];assert len(f['images'])==2 and f['exitDelta']==0
   combos.add((u['host'],u['theme'],u['width']))
 assert combos=={(h,j,w)for h in ['file','web']for j in ['projector','chalkboard']for w in [1024,1280,1920,2560,3840]}
 origins=[]
 for a in t['mediaArchives']:
  b=m['Media']['entries'][str(a)];origins.append(b['origin'])
  q=next(r for r in b['rows']if r['id']==k)
  assert q['held']==k.startswith('exp-electrical-')and len(q['objects'])==6 and q['presented']>0 and q['decoded']>0
 assert set(origins)=={'root','pages'}
print('G23: 10 whole / 10 individually named binaries, 200 two-state pairs, 120 exports, 255 modal samples, direct original PNG',expected,'NO FORMAL SIGNOFF')
