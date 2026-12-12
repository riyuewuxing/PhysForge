# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
out=[]
for f in sorted(v for v in names if v.endswith("/report.json")and v.startswith("stationary-ink-")):
 q=json.loads(z.read(f));d=f.rsplit('/',1)[0]+'/'
 assert q['product']=='trial:6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b:53de48f8dc213bc8226affd132aabe1ae13d9d70' and q['runner']=='a179c13704cc1720a9fb37666558a19e8a10d9d4'
 assert q['host']in ('web','file') and len(q['rows'])==(5 if q['host']=='web'else 6)
 for r in q['rows']:
  assert not r['errors'] and r['reads'][0]['observation']['t']==0
  for x in r['images']:
   b=z.read(d+x['file']);assert x['sha256']==H(b)and x['bytes']==len(b)
   a=Image.open(io.BytesIO(b));a.load();assert list(a.size)==q['viewport']
  assert len(r['ink']['marks'])>=2 and all(not v['rotation'] for v in r['ink']['marks'])
  assert bool(r['ink']['cuts']or r['ink']['mutual'] or r['ink'].get('glyphCut',[])or any(v<3 for v in r['ink'].get('clearance',[])))==bool(r.get('failure'))
 
 out.append(dict(zip=digest,report=H(z.read(f)),view=q))
print(json.dumps(out))
