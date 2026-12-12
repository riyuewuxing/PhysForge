# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p=next(n for n in names if n.endswith('/report.json'));v=json.loads(z.read(p));base=p[:-11]
assert v['source']=='aacae9d08e8c7fffc359efbe4ddb73b9b70b3871' and v['product']=='5adb39b537ffa53d6c87fdb82dae1dcdc4980467'and v['arm']=='before'and len(v['rows'])==12
assert v['manifest']=='e00f20ee9261a12773c900d143452297f15f67aaf2c43ed2609866ddef8b38a5'==H(z.read(base+'manifest.txt'))
native={"uniform-equal-potential":"ece71f7f68a713158e516a0b310c21c30160838047b15726f5162deb3425e764","uniform-reordered-potential":"901f72c44714a018f2291ebfff67ad6794f2bae03cae94a60cbf99a564e9207e","uniform-three-point-trisection":"ff59dfdefd5f2948006b98740b735f3905920b1954971f98ba6fec42420a88dd"}
o={'zip':digest,'report':H(z.read(p)),'source':v['source'],'product':v['product'],'W':v['W'],'H':v['H'],'rows':[]}
assert len({(r['key'],r['theme'],r['host']) for r in v['rows']})==12
for r in v['rows']:
 assert r['key'] in native and r['host'] in ['web','file'] and r['theme'] in ['projector','chalkboard']
 if r['host']=='file':assert r['html']==native[r['key']]
 assert not r.get('errors')and not r.get('error')and r['state']=='OBSERVED_BEFORE'and len(r['samples'])==len(r['images'])==3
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
