# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()


read=lambda n:json.loads(z.read(n))
fn=next(t for t in names if t.endswith('/report.json'));base=fn[:-11];v=read(fn);report=H(z.read(fn));second=base+'second-decode.json';u=read(second);zipsha=digest
assert v['product']==u['product']=='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d' and v['source']==u['source']=='b2f0fbb858a2bc2c7ccb7f8edcbb5386ecbe5dfb' and u['nativeReport']==report
pack=v['pack'];origin=v['base'];assert u['pack']==pack and u['base']==origin
allow={"x02a":["emf-voltmeter-across-source","half-bias-rg-bias","bulb-divider-vs-limit","caliper-micrometer-drill"],"b5":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],"c01":["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"],"c02":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"]};expected=allow[pack];assert len(v['rows'])==len(u['rows'])==len(expected) and set(d['key']for d in v['rows'])==set(expected)
files=z.read('evidence/bound-files.txt');assert len(files.splitlines())==648 and H(files)=={"root":"ebaddedb694fb5a460e95398f4234fd93d81861e3d910c929863636c17354675","pages":"f92f4eacb400afebf1ac1d2865de22756065adb224329ce39a577f81104747e9"}[origin]
rows=[]
for real,oracle in zip(v['rows'],u['rows']):
 k=real['key'];assert k==oracle['key'] and real['status']=='PASS' and not real['errors']
 assert len(real['objects'])==6 and {t['format']for t in real['objects']}=={'scene','svg','print6x','strobe','tikz','webm'}
 for t in real['objects']+real['sourceFrames']:
  b=z.read(base+t['file']);assert H(b)==t['sha256'] and len(b)==t.get('bytes',len(b))
  if t['file'].endswith('.png'):
   a=Image.open(io.BytesIO(b));assert a.width>96 and a.height>56 and any(hi>lo for lo,hi in a.convert('RGB').getextrema())
 m=real['actualPlayback'];fs=m['frames'];clock=real['recordedClock'];t=fs[-1]['mediaTime']-fs[0]['mediaTime'];assert m['actualNativePlayback'] and len(fs)>=2 and t>0
 assert oracle['inputClock']==clock and oracle['held']==m['held']==(pack=='x02a') and oracle['decoded']==len(oracle['frameSha256'])>=2
 assert oracle['unique']==len(set(oracle['frameSha256'])) and oracle['rawWebM']==next(r for r in real['objects'] if r['format']=='webm')
 if m['held']:assert clock==[0,0] and real['initialObservedClock']==0 and max(y['sourceRGB']for y in fs)<10 and max(y['firstRGB']for y in fs)<2 and t>.5 and oracle['maxMeanDiff']<2
 else:assert clock[1]>clock[0] and oracle['unique']>1 and oracle['maxMeanDiff']>0 and real['sourceFrames'][0]['sha256']!=real['sourceFrames'][-1]['sha256']
 rows.append(dict(key=k,id=real['model']+'/'+k,params=real['params'],mode=real['mode'],times=clock,held=m['held'],objects=real['objects'],sources=real['sourceFrames'],presented=len(fs),duration=t,decoded=oracle['decoded'],unique=oracle['unique'],delta=oracle['maxMeanDiff'],command=oracle['command'],strobe=real['strobePixels'],print6x=real['printPixels']))
print(json.dumps(dict(product=v['product'],source=v['source'],pack=pack,origin=origin,zip=zipsha,report=report,extra=H(z.read(second)),manifest=H(files),rows=rows)))


