# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

expected={"modern-photoelectric-compton/photoelectric-red-below-cutoff":{"bytes":2190856,"sha":"110dec72f96f861f1369b16e97b04c9c21fcc710aa8be2ca8d27cb7c8d68b9cb"},"modern-photoelectric-compton/photoelectric-same-frequency-bright":{"bytes":2190861,"sha":"371fb01551744b8a63b56218f7a4a1521e9d0ef411ea26a530c52d5dd81df1c0"},"modern-photoelectric-compton/photoelectric-shutter-closed":{"bytes":2190854,"sha":"608a13e731fbaf8e2cc5ca1aa4d0466bd5ba3da1673218574833623e4b2203ea"},"modern-photoelectric-compton/photoelectric-sodium-violet":{"bytes":2190853,"sha":"b27a44e2e057cc10f66f90c61c338f00263a28654f6891c997150e84f15e2582"}}
bound=H(z.read('bound-files.txt'));assert bound=='e843a8d854683d47bda9894f92d118863ae25bc1f59004f085d1e41471135cd2'and len(z.read('bound-files.txt').splitlines())==648
res=[]
files=[k for k in names if k.endswith('/report.json') and k.startswith(('spheres-','classroom-'))]
assert len(files)==2
for f in files:
 p=json.loads(z.read(f));W,Ht=p['viewport'];host=p['host'];theme=p['theme']
 kind=f.split('-')[0];assert f==kind+'-%s-%d-%s/report.json'%(host,W,theme)
 assert Ht=={1024:571,1280:720,1920:1080,2560:1440,3840:2160}[W] and p['dpr']==1
 assert p['product']=='trial:88e8e8e4561ab45252dbb1faf61d5ae768a40c1d:77fa3fe8df64b4b4ae941782b44c96dce57a771a' and p['source']=='f2135fd3de3ad482e27b5bc1273678799ede5547'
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
  assert [r[k]['colors']>8 for k in ['studio','stage','restored']]==[True]*3
  ed=[]
  if kind=='classroom'and W<=1280:
   assert len(r['editors'])==2
   for e in r['editors']:
    b=z.read(f.rsplit('/',1)[0]+'/'+e['file']);assert H(b)==e['sha256'] and len(b)==e['bytes'] and e['point']['hit']
    assert Image.open(io.BytesIO(b)).size==(W,Ht)
    ed.append(e)
  rows[key]=dict(events=ed,images=imgs,studio=rect('studio'),stage=rect('stage'),native=r['nativeFullscreenTriggeredByProduct'],initial=r['initial'],exitDelta=max(abs(x-y)for x,y in zip(rect('studio'),rect('restored'))))
 assert set(rows)=={k for k in expected if k.startswith('modern-'if kind=='classroom'else'mech-')}
 res.append(dict(file=f,report=H(z.read(f)),browser=p['browser'],theme=theme,host=host,width=W,network=p['networkCalibration'],rows=rows))
assert {r['theme']for r in res}=={'chalkboard','projector'}and len({(r['width'],r['host'])for r in res})==1
ds=[];ics=[];vs=[]
for f in [k for k in names if k.endswith('/report.json')and k not in files]:
 b=z.read(f);v=json.loads(b);d=f.rsplit('/',1)[0]+'/'
 assert v['source']==p['source'] and v['product']==p['product']
 for r in v['rows']:
  for m in r.get('images',[r.get('image')]):
   x=z.read(d+(m.get('file')or m['name']));assert H(x)==m['sha256'] and len(x)==m['bytes']
  if f.startswith('current-glyphs-'):
   assert not r['textContact'] and len(r['owners'])>=2 and len(r['ink'])>=5
   assert not r['cut']
   ics.append(dict(report=H(b),key=r['key'],role=r['variant'],cuts=r['cut'],image=r['image'],canvas=r['canvas']))
  elif f.startswith('visible-light-physics'):
   assert v['status']==r['status']=='PASS_SCOPED'and not r['errors']
   vs.append(dict(report=H(b),row=r))
  else:raise ValueError(f)
assert not ds
assert len(ics)==(8 if W<=1280 else 0)
assert len(vs)==(8 if host=='web'and W==1280 else 0)
print(json.dumps(dict(zip=digest,manifest=bound,sets=res,dynamics=ds,ink=ics,visible=vs)))

