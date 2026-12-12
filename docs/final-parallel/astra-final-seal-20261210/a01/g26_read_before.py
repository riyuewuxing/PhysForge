# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

f=next(n for n in names if n.endswith('report.json'));raw=z.read(f);v=json.loads(raw)
print(json.dumps(dict(zip=digest,report=H(raw),src=v['source'],product=v['product'],host=v['host'],width=v['W'],rows=[{k:r[k]for k in ['key','variant','cut','bodyCuts','hullCovers','textContact','owners','ppm','canvas','image']}for r in v['rows']])))
