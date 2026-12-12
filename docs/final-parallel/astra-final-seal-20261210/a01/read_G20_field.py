# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
assert v['source']=='11d07865cc1fec393d9430268fb10ccfeb159411' and v['product']=='trial:e0cba5ea3c678fff46b40deba79922c3d5355a62:bd7e66e4f0eb59df6b74fcf72b5d1a31f2d96635'and v['arm']=='after'and len(v['rows'])==12
assert v['manifest']=='1f14a6cbd7150420116e013610d7df9f62c5afc501641abe1413c2eee91b1b6b'==H(z.read(base+'manifest.txt'))
native={"uniform-equal-potential":"b3a4e9f43c4941991feda2832e1f5d1b7d5ec8a9eece0aad9841b5b081e77431","uniform-reordered-potential":"1208fbc264642c74061ec55c2ef8d0a45da7d2e536a5444120e4ee4f9d462513","uniform-three-point-trisection":"05920ccc72d97ddb89f82662df144525cbd8d4ec6ed4cab88b896a29086ff67e"}
o={'zip':digest,'report':H(z.read(p)),'source':v['source'],'product':v['product'],'W':v['W'],'H':v['H'],'rows':[]}
assert len({(r['key'],r['theme'],r['host']) for r in v['rows']})==12
for r in v['rows']:
 assert r['key'] in native and r['host'] in ['web','file'] and r['theme'] in ['projector','chalkboard']
 if r['host']=='file':assert r['html']==native[r['key']]
 assert not r.get('errors')and not r.get('error')and r['state']=='PASS'and len(r['samples'])==len(r['images'])==3
 for i,(a,img) in enumerate(zip(r['samples'],r['images'])):
  bs=z.read(base+img['name']);assert H(bs)==img['sha256']and img['bytes']==len(bs)
  assert Image.open(io.BytesIO(bs)).size==(v['W'],v['H']) and (a['t']==0 if i!=2 else a['t']>.3)
  assert a['layout']==('studio' if not i else 'large')and a['active']==(i==2)
  assert all(k in a['ink'] for k in ['A(','B(','C(','E = '])
  glyphs={k:[m['label'],m['covered'],m['covers'],m['bounds'],m['cv'],m['box'],m['chars']] for k,m in a['ink'].items() if i!=2 or k!='v₀ '}
  assert all(m[6]>0 and 0<=m[1]<=m[6]for m in glyphs.values())
  o['rows'].append(dict(preset=r['key'],theme=r['theme'],host=r['host'],stage=i,image=img,glyphs=glyphs,t=a['t'],viewport=a['viewport'],physical=a['actual']))
assert len(o['rows'])==36
print(json.dumps(o))
