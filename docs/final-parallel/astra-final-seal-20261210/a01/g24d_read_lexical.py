# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
r=json.loads(z.read('bindings.json'))
assert r['runner']=='eb3d38502e210b61323ee463ddbced5713cd2b27'and r['product']=='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d' and r['previous']=='cff262d6ba498463ff69aa107bc732a9e197fd2e'
assert len(r['indexes'])==2
for g in r['indexes'].values():
 assert g['unchanged']==388 and g['importsOnly']==254 and len(g['receipt'])==2
 for k in g['receipt']:
  p=k['proof'];assert p['identifiersCompared']>p['substitutions']==len(p['links'])
  assert sum(t[3]for t in p['renames'])==p['substitutions']
  assert len(p['links'])==(93 if 'AiCopilotDrawer'in k['file']else 139)
print(json.dumps(dict(zip=digest,bindings=H(z.read('bindings.json')),record=r)))
