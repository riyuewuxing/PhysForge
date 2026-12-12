# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
assert v['source']=='6d391ebc2830a44b1157486a26542b16bf79871e' and v['product']=='trial:e0cba5ea3c678fff46b40deba79922c3d5355a62:b10b878944beb8bf7b0f7d949d2234439ed2bc87'and v['arm']=='after'and len(v['rows'])==12
assert v['manifest']=='3855be20ec64a866b323056cc9f5cab5d62bd945be535295e1776cba9fcb9064'==H(z.read(base+'manifest.txt'))
native={"uniform-equal-potential":"7dd362d689660e2886dbd7ff0e2557368727058cd1c65bc3b94baa5facd63951","uniform-reordered-potential":"c3d97dfe19cced2980df9c792e8fa7140a2aa1148ccb8347941cc14fe73004e6","uniform-three-point-trisection":"9e9253bdd93ea49246133bd5643e163f1b7910163bfbc7d583e23a2673160955"}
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
