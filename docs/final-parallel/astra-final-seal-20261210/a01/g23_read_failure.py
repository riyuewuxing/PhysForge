# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

expected={"builder-custom-ode-lab/harmonic-undamped":{"sha":"6178aedc6738f3786158e82f4e7763adc73c6dedfda3f922c16a4eee00f77d97","bytes":2190097,"g":"b5","h":"c5a113dd8ac90c8c5f3778648bf028b2965941e7118ae94dd4d6ff87849c0740"},"builder-custom-ode-lab/nonlinear-duffing-expr":{"sha":"155fbc4ebe1dcd29c2bb3df2aace3a716bb2af2fbd20647296e4fe4ec49d5775","bytes":2190102,"g":"b5","h":"c5a113dd8ac90c8c5f3778648bf028b2965941e7118ae94dd4d6ff87849c0740"},"builder-custom-ode-lab/kepler-elliptical-orbit":{"sha":"ce356314a52f116550ec8016931056b60b24dde7cad9d6bce93fbf93c51e0b72","bytes":2190103,"g":"b5","h":"c5a113dd8ac90c8c5f3778648bf028b2965941e7118ae94dd4d6ff87849c0740"},"builder-custom-ode-lab/lagrangian-driven-pendulum":{"sha":"d882c93f8aaeeb2db971851e82514923a4c3088bfe6a98e4ea052000a493d84b","bytes":2190106,"g":"b5","h":"c5a113dd8ac90c8c5f3778648bf028b2965941e7118ae94dd4d6ff87849c0740"},"exp-electrical-error-lab/emf-voltmeter-across-source":{"sha":"ff5723893cb87700243492da449545fd7449a5ff5939a04991bd536e168a1c19","bytes":2196948,"g":"x02a","h":"231dffa2af9240b6d43e56a3a37d1229bdc671ca699737e8e5c35a37bca5be36"},"exp-electrical-error-lab/half-bias-rg-bias":{"sha":"6ccb171da7e8e26ac6ae2d8b2f99af3dbbee799766c85fce397a16d593e593b5","bytes":2196938,"g":"x02a","h":"231dffa2af9240b6d43e56a3a37d1229bdc671ca699737e8e5c35a37bca5be36"},"exp-electrical-error-lab/bulb-divider-vs-limit":{"sha":"dfb5a515b2fdb00951c906993ed5b2b94804ac44d66792e668ae773a088b8afe","bytes":2196942,"g":"x02a","h":"231dffa2af9240b6d43e56a3a37d1229bdc671ca699737e8e5c35a37bca5be36"},"exp-electrical-error-lab/caliper-micrometer-drill":{"sha":"b65204074f90c0f08b57baee20d475f50abbc944f2612f7dd0efc044cf3219df","bytes":2196945,"g":"x02a","h":"231dffa2af9240b6d43e56a3a37d1229bdc671ca699737e8e5c35a37bca5be36"},"comp-chaos-normal-coriolis/chaos-double-pendulum":{"sha":"a4554a04ddf448c2a9e3567b1ae698239c354f7160cbd97184f8fd4b7dcec470","bytes":2193354,"g":"c02","h":"024642a9ec521c4ff89b857859823ea95d5736c152c488291e6b11f73d4addcc"},"comp-chaos-normal-coriolis/coupled-normal-modes-beat":{"sha":"3be8380c016a8dc4d58727646b026323675b5d8783be0aabeed4d176b2edf846","bytes":2193358,"g":"c02","h":"024642a9ec521c4ff89b857859823ea95d5736c152c488291e6b11f73d4addcc"},"comp-chaos-normal-coriolis/coriolis-rotating-disk":{"sha":"9574e1a73b4f3c4c2036418a76542ff73cdbb7415d6604871039b900e516031c","bytes":2193355,"g":"c02","h":"024642a9ec521c4ff89b857859823ea95d5736c152c488291e6b11f73d4addcc"},"comp-rigid-rolling-slip/solid-sphere-slip-to-roll":{"sha":"16cfe1c836b1fc6c458b5e38362f160a8eea41e5b625a00f66ac876cc89e65bd","bytes":2186696,"g":"c01","h":"77db3c387910cfc65b958e1036b8355cb3f3846e4dfb0310743d0a4fc21054d7"},"comp-rigid-rolling-slip/bowling-backspin-return":{"sha":"b87bbce26cb9d74c3d888a10e8b2cf7bc3118c502dcb93d185c7afe47fc6b184","bytes":2186694,"g":"c01","h":"77db3c387910cfc65b958e1036b8355cb3f3846e4dfb0310743d0a4fc21054d7"},"comp-rigid-rolling-slip/four-rigid-bodies-incline-race":{"sha":"174da73e90e3cebda4661f07948355cfa4f2cb2d5600c6bc35db84d208b4a9d5","bytes":2186701,"g":"c01","h":"77db3c387910cfc65b958e1036b8355cb3f3846e4dfb0310743d0a4fc21054d7"}}
bound=H(z.read('bound-files.txt'));assert bound=='998b083c300d3f26b52f93c33283883dbbbaed8c3d1bf6cf2605b40914f2f75d'and len(z.read('bound-files.txt').splitlines())==648
res=[]
files=[k for k in names if k.endswith('/report.json')]
assert len(files)==2 and len([k for k in names if k.endswith('.png')])==54
for f in files:
 p=json.loads(z.read(f));W,Ht=p['viewport'];host=p['host'];theme=p['theme']
 assert f=='classroom-%s-%d-%s/report.json'%(host,W,theme)
 assert Ht=={1024:571,1280:720,1920:1080,2560:1440,3840:2160}[W] and p['dpr']==1
 assert p['product']=='cff262d6ba498463ff69aa107bc732a9e197fd2e' and p['source']=='363da32b1d8e64561300f1f7528012e90eedba9f' and len(p['direct'])==4
 for r in p['direct']:
  assert r['runner']=='6bf4701a847a9b77528c6f4e644eec85777011bd'and r['product']==p['product']
  assert r['digest']==next(v['h']for v in expected.values()if v['g']==r['group'])
 assert host=='web' and W==3840
 assert p['status']==('HOLD' if theme=='projector' else 'PASS_SCOPED_TRUE_STUDIO_AND_STAGE') and len(p['rows'])==14
 if host=='file':assert p['networkCalibration']['online']==200 and 'ERR_INTERNET_DISCONNECTED' in p['networkCalibration']['offline'] and not p['networkCalibration']['routeHandlers']
 rows={}
 for r in p['rows']:
  key=r['model']+'/'+r['key'];o=expected[key]
  assert key not in rows and not r['errors']
  if theme=='projector' and r['key'] in ('harmonic-undamped','nonlinear-duffing-expr'):
   assert r['status']=='HOLD' and 'actual native scene must contain independent drawn marks' in r['failure']
   assert len(r['images'])==1 and r['images'][0]['role']=='HOLD'
   i=r['images'][0];b=z.read(f.rsplit('/',1)[0]+'/'+i['name']);assert H(b)==i['sha256'] and len(b)==i['bytes']
   pic=Image.open(io.BytesIO(b));assert pic.size==(W,Ht);pic.load()
   rows[key]=dict(images=[i['sha256']],failure=r['failure'],reportKey=r['key'])
   continue
  assert r['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE'
  if host=='file':assert r['individualHTML']=={'bytes':o['bytes'],'sha256':o['sha']}
  else:
   hd=r['heading'];assert hd['text'] and hd['scroll']<=hd['client']+1 and hd['left']>=-1 and hd['right']<=W+1
  for part in ['studio','stage','restored']:
   v=r[part];assert v['viewport']==[W,Ht] and v['colors']>8 and v['opaque']>0 and v['w']>240 and v['h']>175 and v['x']>=-1 and v['y']>=-1 and v['x']+v['w']<=W+1 and v['y']+v['h']<=Ht+1
  assert len(r['images'])==2 and [i['role']for i in r['images']]==['studio','presentation']
  imgs=[]
  for i in r['images']:
   name=f.rsplit('/',1)[0]+'/'+i['name'];b=z.read(name)
   assert H(b)==i['sha256'] and len(b)==i['bytes']
   pic=Image.open(io.BytesIO(b));assert pic.size==(W,Ht);pic.load()
   imgs.append(i['sha256'])
  rect=lambda k:[r[k][t]for t in ('x','y','w','h')]
  if r['initial']:assert r['initial']['t']==0
  rows[key]=dict(images=imgs,studio=rect('studio'),stage=rect('stage'),native=r['nativeFullscreenTriggeredByProduct'],initial=r['initial'],exitDelta=max(abs(x-y)for x,y in zip(rect('studio'),rect('restored'))))
 assert set(rows)==set(expected)
 res.append(dict(file=f,report=H(z.read(f)),browser=p['browser'],theme=theme,host=host,width=W,network=p['networkCalibration'],rows=rows))
assert {r['theme']for r in res}=={'chalkboard','projector'}and len({(r['width'],r['host'])for r in res})==1
print(json.dumps(dict(zip=digest,manifest=bound,sets=res)))
