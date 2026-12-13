"""Compute speed directly from public Chrome evidence; input = directory with <artifact id>.zip."""
import zipfile,hashlib,json,math,statistics,sys
from pathlib import Path
refs=[[16678388488,49120276503,"ff868521b31a1fe6c35d6b9b61ce724a68cf3209","f4d24114a9a1500d5ba00ef560a56412f97375caaf9199b69fef8b12e58ca643"],[16677754989,49120276503,"ff868521b31a1fe6c35d6b9b61ce724a68cf3209","d3887857b4f5079946112c9db9cd3d042edac2582d5ae1bc8f549353404a431e"],[16679190876,49120580148,"74001a4b74d3040b57422ca94facb2cafc912d78","72e9268a7aa07316c3e660db0fd460793eb704a630e6ab33f84b4d85d620bd28"],[16679091685,49120580148,"74001a4b74d3040b57422ca94facb2cafc912d78","4e482f6855076d6f3607f8de74d474bdca9b8f3cc33171ed9ce03357fd454ff9"],[16679335011,49120569391,"837c22baedc90847f800315c7f6fe073ba49cf03","76331c6c4e86e5c6052b3b6837fbd3700edaf658efc6b208abed62b70f92bdd0"],[16679170994,49120569391,"837c22baedc90847f800315c7f6fe073ba49cf03","5de383fe4e13544d364a6c63733ff72de0e2cd5275b5f6865b7fd0397d05f9ad"]]
product='66d31cc9cb2e833b44f31e1c6bdb775050236443'
out={'product':product,'inputs':refs,'E10':[],'E04':[],'parity':[],'policy':'No 60 Hz or display-hardware certification. Display is Chrome trace, NOT physical scanout. GL cadence, trace and screencast are distinct counters.'}
for key,run,source,sha in refs:
 path=Path(sys.argv[2] if run==49120569391 else sys.argv[1])/(str(key)+'.zip')
 assert hashlib.sha256(path.read_bytes()).hexdigest()==sha
 z=zipfile.ZipFile(path);assert z.testzip() is None
 read=lambda k: json.loads(z.read(k))
 if run==49120569391:
  d=read('motion.json')
  assert d['product']==product and d['runner']==source and not d['errors'] and not d['external']
  assert [v['factor'] for v in d['trials']]==[1,2,2,1]
  for v in d['trials']:
   r=v['data']['rows'];assert len(r)==v['entire']['n']>100
   e=[0.,0.,0.]
   for w,t,x,b,c in r:
    for j,delta in enumerate([x-(1+4*t-16*(1-math.exp(-t/4))),b-4*(1-math.exp(-t/4)),c-3*math.exp(-t/4)]):
     e[j]=max(e[j],abs(delta))
   assert max(e)<1e-10
   for label,t0 in [('entire',0),('after1500',1500)]:
    u=[a for a in r if a[0]>=t0];b=v[label];delta=u[-1][0]-u[0][0]
    assert b['n']==len(u) and abs(b['hz']-1000*(len(u)-1)/delta)<1e-8 and abs(b['speed']-1000*(u[-1][1]-u[0][1])/delta)<1e-8
   out['E04'].append(dict(zip=key,host=d['host'],factor=v['factor'],total=v['entire'],warm=v['after1500'],maxErrorXVI=e))
  continue
 files=z.namelist();md,=[k for k in files if k.startswith('display-')];mc,=[k for k in files if k.startswith('p03-cadence-')]
 d=read(md);u=read(mc);v=u['rows'][0];r=v['data']
 expected='1e8c49a7a355ff654ff0aa7e49bb8d407aadd27a' if run==49120276503 else product
 assert d['product']==u['product']==expected and d['source']==source
 assert not d['errors'] and not d['network'] and not v['errors'] and not v['external']
 assert not d['traceStatus']['dataLossOccurred'] and r['distinctSubmittedPhysicalFrames']==180 and r['mode']=='3D'
 assert d['renderer']['samples']==4 and d['renderer']['dpr']==1 and d['renderer']['lines']=='33' and d['renderer']['turns']=='10'
 events=d['trace']['Display::FrameDisplayed:I'];n=len(events);hz=(n-1)*1e6/(events[-1][0]-events[0][0])
 assert n==d['signals']['Display::FrameDisplayed:I'] and n>3
 states=r['submitted'];intervals=r['rawIntervalsMs']
 assert len(states)==181 and all(m[0]>n[0] and m[1]>n[1] for m,n in zip(states[1:],states)) and abs(sum(intervals)-r['span'])<1e-7
 early=[(b[0]-a[0],dt) for a,b,dt in zip(states,states[1:],intervals) if a[0]>=1 and b[0]<=8]
 later=[(b[0]-a[0],dt) for a,b,dt in zip(states,states[1:],intervals) if a[0]>=11]
 def window(x):
  if not x:return None
  wall=sum(q[1] for q in x)
  return dict(n=len(x),hz=1000*len(x)/wall,speed=1000*sum(q[0] for q in x)/wall)
 out['E10'].append(dict(product=expected,whole=(states[-1][0]-states[0][0])*1000/r['span'],early=window(early),t11plus=window(later),meanScissor=r['meanArea'],p99=r['p99'],telemetry=v['rendererTelemetry'],zip=key,source=source,width=d['width'],height=d['height'],renderer=d['renderer'],chrome=d['browser'],distinctGL=r['distinctSubmittedPhysicalFrames'],openLoopHz=r['hz'],glP95=r['p95'],triangles=r['submittedTriangles'],calls=r['drawCalls'],traceDisplayEvents=n,traceHz=hz,traceMotion=d['glMotion'],distinctCaptures=d['distinctCaptures'],lost=d['traceStatus']['dataLossOccurred']))
 for k in files:
  if k.startswith('p03-e10-'):
   p=read(k);assert p['product']==expected and len(p['dual'])==9 and all(c['color']==c['full'] and c['match'] for c in p['dual'])
   assert all(not a['external'] and not a['errors'] for a in p['runs'])
   out['parity'].append(dict(zip=key,width=p['width'],pairs=len(p['dual']),times=[t['t'] for t in p['dual']]))
assert len(out['E10'])==4 and len(out['E04'])==8 and len(out['parity'])==4
out['medians']={q:{k:statistics.median(t[k] for t in out['E10'] if t['width']==q) for k in ['openLoopHz','traceHz','glP95']} for q in (1280,1920)}
out['E04samples']=sum(v['total']['n'] for v in out['E04'])
out['E04max']=[max(v['maxErrorXVI'][j] for v in out['E04']) for j in range(3)]
print(json.dumps(out,indent=2))
