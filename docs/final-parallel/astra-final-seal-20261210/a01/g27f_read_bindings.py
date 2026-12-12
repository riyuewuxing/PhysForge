# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
r=json.loads(z.read('bindings.json'))
assert r['runner']=='d0615fb607c0266bc848d625a9a5428c63cebeec'and r['product']=='a470090f35bae03489b31b2710eb833c3225fd22' and r['previous']=='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b'
assert len(r['indexes'])==2
for g in r['indexes'].values():
 assert g['unchanged']==388 and g['importsOnly']==243 and len(g['receipt'])==1
 u=g['worker'];assert u['after']==u['before'] and u['testedURLs']==607 and u['actualMD5']==295 and u['entriesWithMD5']==296 and u['twice']=='icon.svg'
 for k in g['receipt']:
  p=k['proof'];assert p['identifiersCompared']>p['substitutions']==len(p['links'])
  assert sum(t[3]for t in p['renames'])==p['substitutions']
  assert len(p['links'])==42 and 'AiCopilotDrawer'in k['file'] and p['identifiersCompared']==3688
print(json.dumps(dict(zip=digest,bindings=H(z.read('bindings.json')),record=r)))
