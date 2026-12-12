# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
raw=z.read("proof/proof.json");B=json.loads(raw)
assert B['source']=='9ee9112f84bf332ce8927e5819e55265fc4e57a5'and B['product']=='c01339fa6896f760f6f411cf439459022f59d140' and B['web']=='17687891871ce8d1a59508b4ab31c8e77ed05e15961b910621fd18bd00a8ef15'
data=json.loads('{"open-switch-distance-invariant":{"switchMode":"open-const-q","groundMode":"bottom","sourceVoltageU0":200,"distanceMm":28,"refDistanceMm":20,"areaRatioS":1,"refAreaRatioS":1,"dielectricEr":1,"refDielectricEr":1,"probeFracP":0.4,"oilDropEnabled":false,"dropChargeSteps":2,"dropMassScale":1,"stokesDrag":4},"closed-switch-const-u":{"switchMode":"closed-const-u","groundMode":"bottom","sourceVoltageU0":200,"distanceMm":16,"refDistanceMm":20,"areaRatioS":0.85,"refAreaRatioS":1,"dielectricEr":2.5,"refDielectricEr":1,"probeFracP":0.5,"oilDropEnabled":false,"dropChargeSteps":2,"dropMassScale":1,"stokesDrag":4},"millikan-oil-drop-balance":{"switchMode":"closed-const-u","groundMode":"bottom","sourceVoltageU0":200,"distanceMm":20,"refDistanceMm":20,"areaRatioS":1,"refAreaRatioS":1,"dielectricEr":1,"refDielectricEr":1,"probeFracP":0.5,"oilDropEnabled":true,"dropChargeSteps":2,"dropMassScale":1,"stokesDrag":6},"top-plate-grounded-potential":{"switchMode":"open-const-q","groundMode":"top","sourceVoltageU0":200,"distanceMm":24,"refDistanceMm":20,"areaRatioS":1,"refAreaRatioS":1,"dielectricEr":1,"refDielectricEr":1,"probeFracP":0.3,"oilDropEnabled":false,"dropChargeSteps":2,"dropMassScale":1,"stokesDrag":4},"millikan-free-fall":{"switchMode":"closed-const-u","groundMode":"bottom","sourceVoltageU0":0,"distanceMm":20,"areaRatioS":1,"dielectricEr":1,"oilDropEnabled":true,"dropChargeSteps":2,"dropMassScale":1,"stokesDrag":0},"millikan-rise-contact":{"switchMode":"closed-const-u","groundMode":"bottom","sourceVoltageU0":400,"distanceMm":20,"areaRatioS":1,"dielectricEr":1,"oilDropEnabled":true,"dropChargeSteps":2,"dropMassScale":1,"stokesDrag":0},"capacitor-reversed-polarity":{"switchMode":"closed-const-u","groundMode":"bottom","sourceVoltageU0":-200,"distanceMm":20,"areaRatioS":0.3,"dielectricEr":2,"probeFracP":0.4,"oilDropEnabled":false},"capacitor-reference-double-gap":{"switchMode":"open-const-q","groundMode":"bottom","sourceVoltageU0":200,"refDistanceMm":20,"refAreaRatioS":1,"refDielectricEr":1,"distanceMm":40,"areaRatioS":1,"dielectricEr":1,"probeFracP":0.25,"oilDropEnabled":false}}');rows=B['rows'];moving=B['suite']=='motion'
assert len(rows)==(12 if moving else 32)and len(set((r['host'],r['id'],r['exercise'])for r in rows))==len(rows)
expected={(h,k,t) for h in ('web','file')for k in data if (not moving)or data[k]['oilDropEnabled']for t in (('movie','viscous')if moving else ('apply','spatial'))}
assert expected==set((r['host'],r['id'],r['exercise'])for r in rows)
ep=8.8541878128e-12;e=1.602176634e-19;g=9.8
def kin(t,a,b):
 # Integrate v'=a-bv and x'=v with RK4, h<0.1ms. No engine, plugin or exponential formula.
 x=v=0.;n=1+int(t*1e4);h=t/n
 for _ in range(n):
  a1=a-b*v;v2=v+h*a1*.5
  a2=a-b*v2;v3=v+h*a2*.5
  a3=a-b*v3;v4=v+h*a3
  a4=a-b*v4;x+=h*(v+2*(v2+v3)+v4)/6;v+=h*(a1+2*(a2+a3)+a4)/6
 return x,v
def verify(p,v):
 def eq(a,b,eps=1.e-9):assert math.isclose(a,b,rel_tol=1.e-9,abs_tol=eps),(a,b)
 d=p['distanceMm']*1.e-3;s=.04*p['areaRatioS'];c=s*ep*p['dielectricEr']/d;opened=p['switchMode']=='open-const-q'
 volt=ep*.04*200/(.02*c)if opened else p['sourceVoltageU0'];phi=0 if p['groundMode']=='bottom'else-volt
 for a,b in [(v['capacitancePF'],1.e12*c),(v['voltageV'],volt),(v['chargeNC'],1.e9*c*volt),(v['fieldEy'],-volt/d),(v['phiPV'],phi+volt*p['probeFracP']),(v['storedEnergyUJ'],.5*1.e6*c*volt*volt),(v['phiTopV'],phi+volt),(v['phiBottomV'],phi)]:eq(a,b)
 assert ('referenceChargeNC'in v)==opened
 if opened:eq(v['referenceChargeNC'],1.e9*ep*.04*200/.02)
 if not p['oilDropEnabled']:assert 'dropHeightMm'not in v;return
 q=-e*p['dropChargeSteps'];m=2*e*10000/g*p['dropMassScale'];a=-q*volt/d/m-g;b=p['stokesDrag'];t=v['t']
 y,vel=kin(t,a,b);y+=d*p['dropStartFrac'];dt=(v['dropHeightMm']/1000-y)/vel if abs(vel)>.001 else None
 for k,j in [('dropChargeC',q),('dropMassKg',m),('dropWeightN',g*m),('dropElectricForceN',-q*volt/d),('dropDragForceN',-m*b*vel)]:eq(v[k],j,1.e-24)
 eq(v['dropHeightMm'],y*1.e3,1.e-8);eq(v['dropVyMmS'],vel*1.e3,1.e-8);eq(v['dropAcceleration'],a-b*vel)
 if not b:eq(.5*vel*vel,a*(y-d*p['dropStartFrac']))
 if v['terminal']:
  assert dt!=None and abs(dt)<1.e-12 and v['dropContact']==(1 if a>0 else -1)
  assert v['dropHeightMm']==(p['distanceMm']if a>0 else 0)
  return abs(dt)
 else:assert 0<y<d
out=[]
for r in rows:
 key=r['id'];p=dict(probeFracP=.4,dropStartFrac=.5);p.update(data[key]);assert not r['errors']and r['status']=='observed'
 verify(p,r['initial'])
 for s in r['screens']:assert H(z.read('proof/'+s['hash']+'.png'))==s['hash']
 for a in r['actions']:
  assert a['key']not in ('switchMode','groundMode') and a['value']==a['sync'] and p[a['key']]!=a['value']
  if 'gesture'in a:
   assert (a['input'],a['hit'])==(('mouse','simulation-canvas')if r['host']=='web'else('touch','sf-canvas'))
  else:
   typ,lo,hi,step,label=a['spec'];assert typ=='number' and lo<=a['value']<=hi and abs(round((a['value']-lo)/step)-(a['value']-lo)/step)<1.e-8
  verify(p,a['before']);p[a['key']]=a['value'];verify(p,a['after'])
 for f in r['positions']:
  assert len(f['tex'])>=5 and 'Eᵧ' in f['readouts']and float(f['meter'])==f['state']['t']==float(f['plot']['lastSampleT'])
  assert int(f['plot']['sampleCount'])>=(2 if f['state']['t']else 1)
 x=dict(key=key,host=r['host'],mode=r['exercise'],commands=[[a['key'],a['value']]for a in r['actions']],readings=len(r['positions']),pictures=r['screens'])
 if moving:
  m=r['traces'][0];f=m['trace'];assert len(f)>=4 and m['speed']=='0.1'
  assert all(a['at']<b['at'] and a['state']['t']<b['state']['t']for a,b in zip(f,f[1:]))
  for item in f:
   v=item['state'];verify(p,v)
   if not v['terminal']:assert abs(round(v['t']*240)-v['t']*240)<1.e-7
  v=m['end'];dt=verify(p,v);assert len(f)>1 and m['end']['t']>=f[-1]['state']['t']>0
  if v['terminal']:assert 'cannotAdvance'in m
  else:assert key=='millikan-oil-drop-balance' and v['dropHeightMm']==10 and v['dropVyMmS']==0
  x.update(samples=len(f),seconds=v['t'],contact=v['dropContact'],contactTimeResidualSeconds=dt,physicalHeightMm=v['dropHeightMm'],physicalSpeedMmS=v['dropVyMmS'])
 out.append(x)
print(json.dumps(dict(zip=digest,report=H(raw),natives=B['natives'],rows=out)))
