# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
expected={"builder-custom-ode-lab/harmonic-undamped":{"sha":"3c7368f71dd8f78d42e0dd4056e1fece92beb5eaa725e434ea2da3b792bbefd4","bytes":2191055},"builder-custom-ode-lab/nonlinear-duffing-expr":{"sha":"41048c0b37aabb6531352ce51bdafbbae0d3fb658c65fbf05e42909fdd735669","bytes":2191060},"builder-custom-ode-lab/kepler-elliptical-orbit":{"sha":"e49eaffbd45ec0ec03577f7ba2c2f43e777c58e437f3a805821bd6bed2d3b54e","bytes":2191061},"builder-custom-ode-lab/lagrangian-driven-pendulum":{"sha":"e8a28f9ca66ae7fe59b4628fa664408a5e992264691045455d4f52e223d66479","bytes":2191064}}
bound=H(z.read('bound-files.txt'));assert bound=='f92f4eacb400afebf1ac1d2865de22756065adb224329ce39a577f81104747e9'and len(z.read('bound-files.txt').splitlines())==648
res=[]
files=[k for k in names if k.endswith('/report.json')]
assert len(files)==2 and len([k for k in names if k.endswith('.png')])==16
for f in files:
 p=json.loads(z.read(f));W,Ht=p['viewport'];host=p['host'];theme=p['theme']
 assert f=='classroom-%s-%d-%s/report.json'%(host,W,theme)
 assert Ht=={1024:571,1280:720,1920:1080,2560:1440,3840:2160}[W] and p['dpr']==1
 assert p['product']=='trial:cff262d6ba498463ff69aa107bc732a9e197fd2e:dbaac094349610d2492a68827285f7623a107aa1' and p['source']=='82a4edd2a937a20c655e9555d7348b641c556799' and len(p['direct'])==0
 assert p['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE'
 if host=='file':assert p['networkCalibration']['online']==200 and 'ERR_INTERNET_DISCONNECTED' in p['networkCalibration']['offline'] and not p['networkCalibration']['routeHandlers']
 rows={}
 for r in p['rows']:
  key=r['model']+'/'+r['key'];o=expected[key]
  assert key not in rows and not r['errors'] and r['status']==p['status']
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
