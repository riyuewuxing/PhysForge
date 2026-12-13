#!/usr/bin/env python3
"""Only reads the exact approved observations in private evidence. No simulation, product imports or extra inputs."""
import json,zipfile,hashlib,math,re,sys,collections
from pathlib import Path
assert __debug__
P=json.loads(Path(sys.argv[2]).read_bytes());routes=json.loads(Path(sys.argv[3]).read_bytes())['allow']
H=lambda b:hashlib.sha256(b).hexdigest()
def read(i,sha,*names):
 p=Path(sys.argv[1])/(str(i)+'.zip');assert H(p.read_bytes())==sha
 z=zipfile.ZipFile(p);assert z.testzip() is None
 return [z.read(n) for n in names]
raw,w=read(*P['trace'],'time.json','laws.json')
D=json.loads(raw);L=json.loads(w)
assert D['candidate']==L['candidate']=='c9d3aa500c6ac9c95e9a0b72168bef781cc1781b' and D['source']==L['source'] and H(raw)==L['trace']
true={x['id']:x for x in D['rows']}
neg={k:(key,q,test) for k,key,q,test in L['tamper']}
S=collections.Counter();A={};B={};errs=[]
assert len(true)==len(neg)==len(L['rows'])==194 and {k for k,v in routes.items() if v['kind']=='whole'}==set(true)
for x in L['rows']:
 k=x['id'];t=true[k];bad=neg[k]
 assert not x['failures'] and x['verdict']=='OBSERVED_LAWS_ONLY' and bad[-1]=='MISMATCH'
 ratio,name=max((v[0],name)for name,v in x['worst'].items());worst=x['worst'][name]
 assert ratio<=1 and worst[4]>0 and k not in A and x['samples']==len(t['samples']) and x['checks']>=x['samples']>0
 assert (t['verdict']=='DIRECT_AND_BATCH_EQUAL')==t['canPlay']
 for field in ('quanta','emissions','archive','replacements'):S[field]+=t[field]
 S['samples']+=x['samples'];S['checks']+=x['checks'];S['rejected']+=1
 errs.append((ratio,k,name));A[k]=[x['samples'],x['checks'],name,worst,*bad[:2]]
assert list(S.values())==[168903,38534,38533,1,2894,19094,194]
def eq(x,y,d=1e-9):assert abs(x-y)<=d*max(1,abs(y)),(x,y)
J=dict(P['browsers']);hosts={}
for i in (16670646830,16670114401):
 w0=read(i,J[i],'views.json')[0];obj=json.loads(w0)
 assert obj['product']==L['candidate'] and obj['runner']==P['runner']
 hosts[obj['host']]={r['id']:r for r in obj['rows']}
for k,r in hosts['root'].items():
 kind=routes[k]['kind'];q=hosts['native'][k]
 if kind not in ('visible','bohr','event','half','hall','flow'):continue
 assert all(r.get(x)==q.get(x) for x in ('initial','phases','actions','reload'))
 seq=r['phases'];assert r['reload']==r['initial']
 def check(p):
  if kind=='half':
   assert len(p)==481
   for j,(t,n,u,recount) in enumerate(p):
    eq(t,j/60);eq(u,1600*2**(-t/2));assert n==recount and 0<=n<=(p[j-1][1] if j else 1600)
   return 'fixed synthetic counts; mean curve; no other mode'
  assert p[-1]==r['initial'] and all(v['t']==0 for v in p)
  if kind=='hall':
   a=[float(re.search(r'V上=([-0-9.]+) mV',v['readout']).group(1))for v in p]
   assert len(a)==5 and a[0]==a[2]==a[4]==-a[3]<0
   eq(a[0]*5,a[1]*6,.00001);assert all(('下− / 上+' if y<0 else '下+ / 上−')in v['readout']for v,y in zip(p,a))
   return 'sign and inverse thickness from HUD'
  if kind=='flow':
   assert len(p)==3
   for d,v in zip([.2,.25,.2],p,strict=True):
    s=' '.join(v['hud']);assert '开路' in s and '下+ / 上−' in s
    eq(float(re.search(r'V上=([0-9.]+) V',s).group(1)),100*d)
    assert abs(float(re.search(r'Q=([0-9.e+-]+)',s).group(1))-25*math.pi*d*d)<.00051
   return 'open U proportional to d and Q proportional to area'
  if kind=='event':
   assert len(p)==2
   for v in p:
    b=v['beta'];g=1/math.sqrt(1-b*b);x=v['x'];ct=v['ct'];eq(g,v['gamma'])
    eq(g*(x-b*ct),v['xPrime']);eq(g*(ct-b*x),v['ctPrime']);eq(v['ctPrime']**2-v['xPrime']**2,16);eq(v['s2'],16)
   return 'static interval only'
  if kind=='bohr':
   for v in p:
    n=v['excitedLevelN'];assert v['mode']=='bohr' and v['totalCombinationLines']==n*(n-1)//2
    assert v['maxSingleAtomLines']==n-1 and v['bohrLinesCount']==(n-1 if v['populationMode']=='single-atom' else n*(n-1)//2)
    eq(v['hAlphaNm'],1239.8419843320025/(13.6*(.25-1/9)),1e-5)
   return 'classroom spectral combinations and H-alpha only'
  assert kind=='visible'
  ratios=[]
  for v in p:
   assert v['mode']=='photoelectric' and 380<=v['wavelengthNm']<=780
   hu=1239.8419843320025/v['wavelengthNm'];eq(hu,v['photonEnergyEv']);K=hu-v['workFunctionEv']
   bright=K>0 and v['intensityRel']>0;assert v['emissionActive']==int(bright)
   if K>0:eq(v['maxKineticEv'],K)
   if bright:eq(v['stoppingVoltageV'],K);assert v['currentMa']>0;ratios.append(v['currentMa']/v['intensityRel'])
   else:assert v['currentMa']==0
  for val in ratios:eq(val,ratios[0])
  return 'fixed visible light; threshold, intensity dependence and stopping energy where emitting'
 method=check(seq)
 B[k]=[kind,len(seq),method,H(json.dumps(seq,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode())]
assert len(B)==10 and len(A)==194
print(json.dumps(dict(subject=L['candidate'],program=L['program'],source=L['source'],rawSha=H(raw),totals=S,largestRatio=max(errs),ledger=A,fields=['samples','checks','worstNormalizedField','[max ratio,t,observed,reference,bound]','perturbedReading','perturbedQuantum'],restricted=B),sort_keys=True))