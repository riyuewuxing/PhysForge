# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
d='p03-closure-build/'
read=lambda k:json.loads(z.read(d+k+'.json'))
v=read("exact-tests");assert v['success']and v['numPassedTests']==15
m={k:read(k) for k in ['root','pages']}
for k,r in m.items():
 assert r['count']==648 and r['gzip']<350000 and H(z.read(d+k+'.SHA256SUMS'))==r['manifestSha256']
 assert r['source']=='ee2bcf297aa34eb413cd7e00635d0e8edb137a33'and r['product']=='trial:a4ba13aa0e565b46b6ed5fdc942627d85a3de003:4ce9924da25acdd485bc97186ce0d19c80d76366'
assert H(z.read('premerge/fixture-only-registry.diff'))=='9a087dfa5904360f568b59eda66e0591e55b1d6a04f2210e27e7340cf0c1778f'
print(json.dumps(dict(manifest=m,tests=[[t['name'].split('/')[-1],len(t['assertionResults'])]for t in v['testResults']],hash=H(z.read(d+'exact-tests.json')),diff=H(z.read('premerge/local-quad.diff')),archive=digest)))
