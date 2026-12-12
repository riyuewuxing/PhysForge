# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

expected={"mech-collision-recoil/boat-person-recoil":{"sha":"8c4f805c62e70804734fa4831fab93f834215c8027c4e0ffe7d09dde610e9349","bytes":2201574},"mech-collision-recoil/boat-zero-speed":{"sha":"bbff476e2be1a761f1b5eb4f09d5c34319c38ea7164a094332308bc6ba23e294","bytes":2201571},"mech-collision-recoil/elastic-1d-heavy-hits-light":{"sha":"d6646a5091e810ce43cbd7af3aec42f32dbcad76354470cb4850236fe15041d8","bytes":2201583},"mech-collision-recoil/oblique-equal-mass-elastic":{"sha":"664a8de11b0f63e409576e84021c8f0e6a63edcea4ae533731e90913a1e3a0c8","bytes":2201582},"mech-collision-recoil/oblique-grazing":{"sha":"3e1beed5d5ce12416cf6a3ab6decf099cb766f0853d4c8013a34af6ac83cf35d","bytes":2201571},"mech-collision-recoil/oblique-miss":{"sha":"80b880ec3f1c0f40d2368240e2fcc3ccbcd97fa6346cc136214c36cfc0f4d0c4","bytes":2201568},"modern-photoelectric-compton/photoelectric-red-below-cutoff":{"sha":"110dec72f96f861f1369b16e97b04c9c21fcc710aa8be2ca8d27cb7c8d68b9cb","bytes":2190856},"modern-photoelectric-compton/photoelectric-same-frequency-bright":{"sha":"371fb01551744b8a63b56218f7a4a1521e9d0ef411ea26a530c52d5dd81df1c0","bytes":2190861},"modern-photoelectric-compton/photoelectric-shutter-closed":{"sha":"608a13e731fbaf8e2cc5ca1aa4d0466bd5ba3da1673218574833623e4b2203ea","bytes":2190854},"modern-photoelectric-compton/photoelectric-sodium-violet":{"sha":"b27a44e2e057cc10f66f90c61c338f00263a28654f6891c997150e84f15e2582","bytes":2190853}}
bound=H(z.read('bound-files.txt'));assert bound=='188b69b0b8b340859e8ee64a1923f5262a19e2abc2989b7431d22d0a75416668'and len(z.read('bound-files.txt').splitlines())==648
res=[]
files=[k for k in names if k.endswith('/report.json') and k.startswith(('spheres-','classroom-'))]
assert len(files)==(4 if '-1024-' in files[0] or '-1280-' in files[0] else 2)
for f in files:
 p=json.loads(z.read(f));W,Ht=p['viewport'];host=p['host'];theme=p['theme']
 kind=f.split('-')[0];assert f==kind+'-%s-%d-%s/report.json'%(host,W,theme)
 assert Ht=={1024:571,1280:720,1920:1080,2560:1440,3840:2160}[W] and p['dpr']==1
 assert p['product']=='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b' and p['source']=='1e0a42f07b6c18d3ddd7eca8b1564e4e2c8ec6f4'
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
ds=[];ics=[];vs=[];rr=[];bigs=[]
for f in [k for k in names if k.endswith('/report.json')and k not in files]:
 b=z.read(f);v=json.loads(b);d=f.rsplit('/',1)[0]+'/'
 assert v['source']==p['source'] and v['product']==p['product']
 for r in v['rows']:
  for m in r.get('images',[r.get('image')]):
   x=z.read(d+(m.get('file')or m['name']));assert H(x)==m['sha256'] and len(x)==m['bytes']
  if f.startswith('six-benign-'):
   if r['key']=='elastic-1d-heavy-hits-light':assert r['witness']['firstAfterTick']==160
   if r:
    assert not r['errors'] and r['status']=='PASS_NATIVE_CLASSROOM'
    w=r['witness'];a=w['raw'];by=z.read(d+a['file']);assert H(by)==a['sha256']
    pts=json.loads(by);assert len(pts)==w['frames']==w['onFixedGrid']>=8
    assert all(abs(t['t']*240-round(t['t']*240))<2e-7 for t in pts)
    if r['key'].startswith('boat-'):
     assert any(e[0]=='input'and e[2]for e in r['trusted']) and any(e[:2]==['keydown','Enter']and e[2]for e in r['trusted'])
    r['last']=pts[-1]
    if r['key']=='elastic-1d-heavy-hits-light':collinear=pts;collinearWitness=w
   ds.append(dict(report=H(b),row=r))
  elif f.startswith('current-glyphs-'):
   assert not r['textContact'] and len(r['owners'])>=2 and len(r['ink'])>=5
   assert not r['cut']
   ics.append(dict(report=H(b),key=r['key'],role=r['variant'],cuts=r['cut'],image=r['image'],canvas=r['canvas']))
  elif f.startswith('visible-light-physics'):
   assert v['status']==r['status']=='PASS_SCOPED'and not r['errors']
   vs.append(dict(report=H(b),row=r))
  elif f.startswith('g25-restoring-'):
   assert v['status']==r['status']=='PASS_SCOPED'and not r['errors']
   rr.append(dict(report=H(b),row=r))
  elif f.startswith('six-ink-'):
   assert not r['cut'] and not r['textContact'] and not r['bodyCuts'] and not any(r['hullCovers'])
   assert r['at']==0 and len(r['ink'])>=5
   if r['key'].startswith('boat-'):assert r['owners'][0]['text']=='人船初始条件'
   bigs.append(dict(key=r['key'],role=r['variant'],report=H(b),image=r['image'],owner=r['owners'],stage=r['canvas']))
  else:raise ValueError(f)
assert len(ds)==(6 if W==1280 else 0)
assert len(ics)==(8 if W<=1280 else 0)
assert len(vs)==(8 if host=='web'and W==1280 else 0)
assert len(rr)==(4 if W==1280 else 0) and len(bigs)==(12 if W>=1920 else 0)
def near(x,y):
 assert abs(x-y)<3e-8,(x,y)
if W==1280:
 a=[];p=[];pts=collinear;w=collinearWitness
 for pt in pts:
  t=pt['t'];i=round(t*240);near(t,i/240);arr=i>=160
  (p if arr else a).append(i)
  near(pt['px'],12);near(pt['py'],0);near(pt['ek'],18);near(pt['heatLostJ'],0)
  near(pt['vx1'],1.8 if arr else 3);near(pt['vx2'],4.8 if arr else 0)
  near(pt['x1'],-2.6+3*t-1.2*max(0,t-2/3));near(pt['x2'],4.8*max(0,t-2/3))
  assert pt['collided']==int(arr)
  if arr:near(pt['impactTime'],2/3);near(pt['normalImpulse'],4.8)
  else:assert 'impactTime'not in pt
 assert len(a)==w['pre']>=2 and len(p)==w['post']>=2 and max(a)<160<=min(p)
for t in rr:
 r=t['row']
 assert r['status']=='PASS_SCOPED'
 down=next(x for x in r['events']if x['type']=='pointerdown'and x['trusted']);assert down['id']==('sf-canvas'if host=='file'else 'simulation-canvas')
 for tp in ['pointermove','pointerup']:assert any(ev['type']==tp and ev['pointerId']==down['pointerId'] and ev['trusted'] for ev in r['events'])
 b0,b1=r['authored'],r['after']
 near(b1['px'],b0['px']);near(b1['py'],b0['py']);near(b1['ek']+b1['heatLostJ'],b0['ek'])
 if r['preset']=='elastic-1d-heavy-hits-light':near(b1['impactTime'],2/3);near(b1['vx1'],2.1);near(b1['vx2'],3.6)
 elif r['preset']=='oblique-equal-mass-elastic':
  near(b1['impactTime'],.53);near(b1['normalImpulse'],4.8);near(b1['heatLostJ'],3.84)
 else:
  assert r['preset']in['oblique-miss','oblique-grazing'];near(b1['heatLostJ'],0);near(b1['vx1'],4);near(b1['vx2'],0)

print(json.dumps(dict(zip=digest,manifest=bound,rail=rr,highInk=bigs,sets=res,dynamics=ds,ink=ics,visible=vs)))
