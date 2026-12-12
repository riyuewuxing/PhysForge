# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
r=json.loads(z.read('bindings.json'))
assert r['runner']=='6dee1762626cb81cb6a0ece5fb7e8d843a29b4e9'and r['product']=='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b' and r['previous']=='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d'
assert len(r['indexes'])==2
for g in r['indexes'].values():
 assert g['unchanged']==388 and g['importsOnly']==251 and len(g['receipt'])==2
 u=g['worker'];assert u['after']==u['before'] and u['testedURLs']==607 and u['actualMD5']==295 and u['entriesWithMD5']==296 and u['twice']=='icon.svg'
 for k in g['receipt']:
  p=k['proof'];assert p['identifiersCompared']>p['substitutions']==len(p['links'])
  assert sum(t[3]for t in p['renames'])==p['substitutions']
  assert len(p['links'])==(153 if 'AiCopilotDrawer'in k['file']else 139)
print(json.dumps(dict(zip=digest,bindings=H(z.read('bindings.json')),record=r)))
