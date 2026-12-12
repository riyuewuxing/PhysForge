# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
assert v['source']=='1eb4e34ba18f9bdf7c6875894acb7e1b45ac8fd9' and v['product']=='trial:e0cba5ea3c678fff46b40deba79922c3d5355a62:7dc5ba17ecf50560baf50ab6fb542ebf4facfd34'and v['arm']=='after'and len(v['rows'])==12
assert v['manifest']=='3b193526de761df2edb5c3027305d5594be62b1d3e194150b1aa94d296d1bbbc'==H(z.read(base+'manifest.txt'))
native={"uniform-equal-potential":"901bd0c2fc5af21195b85215712a03b677e6ab9aa4ed96efcd3fe67beeb638fd","uniform-reordered-potential":"ab07a98fefeb5faa935d08428113e65cf183bea1e945590da6ac84056c5ace6b","uniform-three-point-trisection":"c2c2b4ef5447f1041e317e1022b673b5a4f287c29e88adcf845488cfde49e258"}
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
