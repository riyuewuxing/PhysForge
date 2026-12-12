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
for base,gzip in (('root',349931),('pages',349948)):
 o=r(base); manifest=z.read(p+base+'.SHA256SUMS')
 assert len(manifest.splitlines())==o['count']==648 and o['gzip']==gzip<350000 and H(manifest)==o['manifestSha256']
 assert o['source']=='36ad17b5f89e4e70fad7c9870bd201a225117279' and o['product']=='trial:cff262d6ba498463ff69aa107bc732a9e197fd2e:dbaac094349610d2492a68827285f7623a107aa1'
 bases[base]=o
for pack,files,n in (('owners',23,185),('export',5,19)):
 o=r(pack)
 tests[pack]={k['name'].split('/PhysForge/PhysForge/')[1]:len(k['assertionResults'])for k in o['testResults']}
 assert o['success'] and len(tests[pack])==len(o['testResults'])==files and sum(tests[pack].values())==o['numTotalTests']==o['numPassedTests']==n
 assert all(t['status']=='passed' and all(s['status']=='passed' for s in t['assertionResults']) for t in o['testResults'])
assert b'tsc --noEmit' in z.read(p+'web-ts.log')
print(json.dumps(dict(zip=digest,bases=bases,tests=tests,allSha256={n:H(z.read(n)) for n in names})))
