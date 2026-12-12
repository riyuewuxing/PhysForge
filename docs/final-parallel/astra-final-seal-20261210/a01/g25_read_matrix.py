# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

expected={"modern-photoelectric-compton/photoelectric-sodium-violet":{"sha":"e22e084219d64a0e547c3aa39f4ae9bd837dc07e1e2fae669835b03127b3548d","bytes":2190867},"modern-photoelectric-compton/photoelectric-red-below-cutoff":{"sha":"8a99f01d09f072ec8dabed07f4fe1937c51af85294649f7f6abe9f765466147e","bytes":2190870},"modern-photoelectric-compton/photoelectric-shutter-closed":{"sha":"1f9dba51372f1b5a012dda00153d642b40866f47c5411dfba4bd69331e957340","bytes":2190868},"modern-photoelectric-compton/photoelectric-same-frequency-bright":{"sha":"2572c62024049c83d99773a51a3ecd9d941276c45111084b865b5419b399f646","bytes":2190875},"mech-collision-recoil/oblique-grazing":{"sha":"7eb7a320cc406c1fe304e78b033418e4a8ce73d72026a3da9dec3d7c5c406c46","bytes":2198427},"mech-collision-recoil/oblique-equal-mass-elastic":{"sha":"5fde41ad4d17b913d06f04464acc3b61ea3d9433b93a0614ef3d2cd52b1a54e3","bytes":2198438},"mech-collision-recoil/elastic-1d-heavy-hits-light":{"sha":"7d6ef823f305edfecf6de68f29fc9534d3b68c4a92307380e9f881bd2d5652a6","bytes":2198439},"mech-collision-recoil/oblique-miss":{"sha":"100376f4b78609600b8c604b3d2e27984fa1e66ad4233fe33fb32a242cf4beec","bytes":2198424},"mech-collision-recoil/boat-person-recoil":{"sha":"541b5d5c941761643586998c8dc71f527f31729d1755fb2aa27758355df8db42","bytes":2198430},"mech-collision-recoil/boat-zero-speed":{"sha":"b9fda40f59b7093154eadc7e5860d5a0b51030c50fc33aa79ca65d00b3556c9f","bytes":2198427}}
bound=H(z.read('bound-files.txt'));assert bound=='f92f4eacb400afebf1ac1d2865de22756065adb224329ce39a577f81104747e9'and len(z.read('bound-files.txt').splitlines())==648
res=[]
files=[k for k in names if k.endswith('/report.json') and k.startswith(('spheres-','classroom-'))]
assert len(files)==4
for f in files:
 p=json.loads(z.read(f));W,Ht=p['viewport'];host=p['host'];theme=p['theme']
 kind=f.split('-')[0];assert f==kind+'-%s-%d-%s/report.json'%(host,W,theme)
 assert Ht=={1024:571,1280:720,1920:1080,2560:1440,3840:2160}[W] and p['dpr']==1
 assert p['product']=='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d' and p['source']=='216c8ce0b52c0c013c8e66b99efe464e1ff0fff3'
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
  if f.startswith('six-benign-'):
   if r['key']=='elastic-1d-heavy-hits-light':
    assert r['status']=='HOLD' and 'v1x: 1.8000000000000003 != 3' in r['failure']
   else:
    assert not r['errors'] and r['status']=='PASS_NATIVE_CLASSROOM'
    w=r['witness'];a=w['raw'];by=z.read(d+a['file']);assert H(by)==a['sha256']
    pts=json.loads(by);assert len(pts)==w['frames']==w['onFixedGrid']>=8
    assert all(abs(t['t']*240-round(t['t']*240))<2e-7 for t in pts)
    if r['key'].startswith('boat-'):
     assert any(e[0]=='input'and e[2]for e in r['trusted']) and any(e[:2]==['keydown','Enter']and e[2]for e in r['trusted'])
    r['last']=pts[-1]
   ds.append(dict(report=H(b),row=r))
  elif f.startswith('current-glyphs-'):
   assert not r['textContact'] and len(r['owners'])>=2 and len(r['ink'])>=5
   if r['cut']:
    assert (host,W,r['variant'])==('file',1024,'presentation')and len(r['cut'])==1 and r['cut'][0][2]==288
   ics.append(dict(report=H(b),key=r['key'],role=r['variant'],cuts=r['cut'],image=r['image'],canvas=r['canvas']))
  elif f.startswith('visible-light-physics'):
   assert v['status']==r['status']=='PASS_SCOPED'and not r['errors']
   vs.append(dict(report=H(b),row=r))
  else:raise ValueError(f)
assert len(ds)==(6 if W==1280 else 0)
assert len(ics)==(8 if W<=1280 else 0)
assert len(vs)==(8 if host=='web'and W==1280 else 0)
print(json.dumps(dict(zip=digest,manifest=bound,sets=res,dynamics=ds,ink=ics,visible=vs)))

