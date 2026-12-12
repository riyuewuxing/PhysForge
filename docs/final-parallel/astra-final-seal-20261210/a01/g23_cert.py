# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

p='p03-closure-build/'
r=lambda n:json.loads(z.read(p+n+'.json'))
bases={};tests={}
for base,gzip in (('root',349942),('pages',349961)):
 o=r(base); manifest=z.read(p+base+'.SHA256SUMS')
 assert len(manifest.splitlines())==o['count']==648 and o['gzip']==gzip<350000 and H(manifest)==o['manifestSha256']
 assert o['source']=='b8fd2b799e3b518789257ff542c136cb00cafdfe' and o['product']=='trial:fa992678e4b7dd9e23e225cff3238d38c9df6c24:96ab072fdb2322891ee6a4cb4a2abff468b2c002'
 bases[base]=o
for pack,files,n in (('owners',23,185),('export',5,19)):
 o=r(pack)
 tests[pack]={k['name'].split('/PhysForge/PhysForge/')[1]:len(k['assertionResults'])for k in o['testResults']}
 assert o['success'] and len(tests[pack])==len(o['testResults'])==files and sum(tests[pack].values())==o['numTotalTests']==o['numPassedTests']==n
 assert all(t['status']=='passed' and all(s['status']=='passed' for s in t['assertionResults']) for t in o['testResults'])
assert b'tsc --noEmit' in z.read(p+'web-ts.log')
print(json.dumps(dict(zip=digest,bases=bases,tests=tests,allSha256={n:H(z.read(n)) for n in names})))
