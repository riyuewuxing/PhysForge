# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
assert v['source']=='6b377938465aaf2413e698f9164cca00de04515a' and v['product']=='trial:412a4f596e7de8aaadaca2d46271432be7308037:004073036b384db2ad949c60ee5c11e9e1eb1ab5'and v['arm']=='after'and len(v['rows'])==8
assert v['manifest']=='e00f20ee9261a12773c900d143452297f15f67aaf2c43ed2609866ddef8b38a5'==H(z.read(base+'manifest.txt'))
native={"dipole-opposite-charges":"4cc7ed2bbf8433cc8994c046c2e0ce6d391c4b308b01f4928469cdf42ee67fe3","equal-same-sign-charges":"11d2395e31705e28a90d20f3156312926b6e85a2b0c0f4733d5d05d0a1f38076"}
o={'zip':digest,'report':H(z.read(p)),'source':v['source'],'product':v['product'],'W':v['W'],'H':v['H'],'rows':[]}
for r in v['rows']:
 if r['host']=='file':assert r['html']==native[r['key']]
 assert not r.get('errors')and not r.get('error')and r['state']=='PASS'and len(r['samples'])==len(r['images'])==3
 for i,(a,img) in enumerate(zip(r['samples'],r['images'])):
  bs=z.read(base+img['name']);assert H(bs)==img['sha256']and img['bytes']==len(bs)
  assert a['maxSampleError']<1e-8 and a['overlap']==0 and (r['host']=='file' or a['chrome']) and all(t[1]>=0 for t in a['chrome'])
  tags=a['ink'];assert len(tags)==(2 if i==2 else 3) and all(m['chars']>4 and m['covered']==0 for m in tags.values())
  if i<2:
   ed=a['editor'];assert not a['active'] and a['t']==0 and a['hit']and a['owner']and a['room']>=3 and ed['width']>70 and ed['height']>30 and min(ed['x'],ed['y'],v['W']-ed['x']-ed['width'],v['H']-ed['y']-ed['height'])>=-.5
  else:
   b=r['samples'][1];assert a['active']and a['t']>.16 and a['dataSHA']==b['dataSHA']and 'v₀ ' not in tags and max(abs(a['graph'][k]-b['graph'][k]) for k in 'xywh')<.6
  o['rows'].append({'key':r['key'],'host':r['host'],'theme':r['theme'],'layout':a['layout'],'t':a['t'],'file':img,'profileError':a['maxSampleError'],'ownerGap':a['room'],'ink':{k:{'box':m['box'],'covered':m['covered'],'pixels':m['chars']} for k,m in tags.items()},'trace':a['dataSHA']})
print(json.dumps(o))
