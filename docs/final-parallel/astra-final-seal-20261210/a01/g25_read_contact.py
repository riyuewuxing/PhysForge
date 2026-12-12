# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

import math
fn=next(n for n in names if n.startswith('g25-integer-') and n.endswith('/report.json'));rr=next(n for n in names if n.startswith('g25-restoring-') and n.endswith('/report.json'))
b=z.read(fn);d=z.read(rr);v=json.loads(b);s=json.loads(d);assert v['product']==s['product']=='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d' and v['source']==s['source']=='c44de07ea16c3b6ba36df3035566dd6519c64ed1'
assert H(z.read('bound-files.txt'))=='f92f4eacb400afebf1ac1d2865de22756065adb224329ce39a577f81104747e9'
assert len(s['rows'])==4 and len(v['rows'])==1 and s['status']=='PASS_SCOPED'
for name,rep in [(fn,v),(rr,s)]:
 for r in rep['rows']:
  assert not r['errors'] and r['host']==v['host']
  for image in r['images']:
   im=z.read(name.rsplit('/',1)[0]+'/'+image['file']);assert H(im)==image['sha256'] and len(im)==image['bytes']
u=v['rows'][0];w=u['witness'];assert u['status']=='PASS_NATIVE_CLASSROOM' and w['firstAfter']==160
data=z.read(fn.rsplit('/',1)[0]+'/'+w['raw']['file']);assert H(data)==w['raw']['sha256']
pts=json.loads(data);assert len(pts)==w['frames']==w['onFixedGrid']>=8
def near(x,y):
 assert abs(x-y)<3e-8,(x,y)
a=[];p=[]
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
for r in s['rows']:
 assert r['status']=='PASS_SCOPED'
 down=next(x for x in r['events']if x['type']=='pointerdown'and x['trusted']);assert down['id']==('sf-canvas'if v['host']=='file'else 'simulation-canvas')
 for tp in ['pointermove','pointerup']:assert any(ev['type']==tp and ev['pointerId']==down['pointerId'] and ev['trusted'] for ev in r['events'])
 b0,b1=r['authored'],r['after']
 near(b1['px'],b0['px']);near(b1['py'],b0['py']);near(b1['ek']+b1['heatLostJ'],b0['ek'])
 if r['preset']=='elastic-1d-heavy-hits-light':near(b1['impactTime'],2/3);near(b1['vx1'],2.1);near(b1['vx2'],3.6)
 elif r['preset']=='oblique-equal-mass-elastic':
  near(b1['impactTime'],.53);near(b1['normalImpulse'],4.8);near(b1['heatLostJ'],3.84)
 else:
  assert r['preset']in['oblique-miss','oblique-grazing'];near(b1['heatLostJ'],0);near(b1['vx1'],4);near(b1['vx2'],0)
print(json.dumps(dict(zip=digest,host=v['host'],timeWitness=H(b),pointerWitness=H(d),tickBracket=[a[-1],p[0]],collinear=u,contacts=s['rows'])))
