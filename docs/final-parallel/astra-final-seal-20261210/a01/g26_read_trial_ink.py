# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

f=next(n for n in names if n.endswith('report.json'));raw=z.read(f);v=json.loads(raw);d=f.rsplit('/',1)[0]+'/'
assert len(v['rows'])==12 and len({(r['key'],r['variant'])for r in v['rows']})==12
for r in v['rows']:
 i=r['image'];b=z.read(d+i['name']);assert H(b)==i['sha256']and len(b)==i['bytes']
 assert Image.open(io.BytesIO(b)).size==(v['W'],v['H'])
 assert not r['cut'] and not r['textContact'] and not r['bodyCuts'] and not any(r['hullCovers'])
 assert r['at']==0 and len(r['ink'])>=5
 if r['key'].startswith('boat-'):assert r['owners'][0]['text']=='人船初始条件'
print(json.dumps(dict(zip=digest,report=H(raw),src=v['source'],product=v['product'],host=v['host'],width=v['W'],rows=[{k:r[k]for k in ['key','variant','cut','bodyCuts','hullCovers','textContact','owners','ppm','canvas','image']}for r in v['rows']])))