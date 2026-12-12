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
assert v['product']==u['product']=='cff262d6ba498463ff69aa107bc732a9e197fd2e' and v['source']==u['source']=='f699e8a3b7843fb73d3f541bae301fe87116bdeb' and u['nativeReport']==report
pack=v['pack'];origin=v['base'];assert u['pack']==pack and u['base']==origin
allow={"x02a":["emf-voltmeter-across-source","half-bias-rg-bias","bulb-divider-vs-limit","caliper-micrometer-drill"],"b5":["harmonic-undamped","nonlinear-duffing-expr","kepler-elliptical-orbit","lagrangian-driven-pendulum"],"c01":["solid-sphere-slip-to-roll","bowling-backspin-return","four-rigid-bodies-incline-race"],"c02":["chaos-double-pendulum","coupled-normal-modes-beat","coriolis-rotating-disk"]};expected=allow[pack];assert len(v['rows'])==len(u['rows'])==len(expected) and set(d['key']for d in v['rows'])==set(expected)
files=z.read('evidence/bound-files.txt');assert len(files.splitlines())==648 and H(files)=={"root":"32f1d651e876f3d688f291c22df109836a22838f6a4014695b2f4d712b72e6d9","pages":"998b083c300d3f26b52f93c33283883dbbbaed8c3d1bf6cf2605b40914f2f75d"}[origin]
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

