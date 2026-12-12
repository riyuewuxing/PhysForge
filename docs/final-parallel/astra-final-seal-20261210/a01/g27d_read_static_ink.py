# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

f=next(s for s in names if s.endswith('/report.json')and s.startswith('stationary-ink-'))
q=json.loads(z.read(f));d=f.rsplit('/',1)[0]+'/'
assert q['product']=='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b' and q['runner']=='86706040c8914df3bd3f3d65a3946dae18e4d691'
assert q['host']in ('web','file') and len(q['rows'])==(5 if q['host']=='web'else 6)
for r in q['rows']:
 assert not r['errors'] and r['reads'][0]['observation']['t']==0
 for x in r['images']:
  b=z.read(d+x['file']);assert x['sha256']==H(b)and x['bytes']==len(b)
  a=Image.open(io.BytesIO(b));a.load();assert list(a.size)==q['viewport']
 assert len(r['ink']['marks'])>=2 and all(not v['rotation'] for v in r['ink']['marks'])
 assert bool(r['ink']['cuts']or r['ink']['mutual'])==bool(r.get('failure'))
print(json.dumps(dict(zip=digest,report=H(z.read(f)),view=q)))
