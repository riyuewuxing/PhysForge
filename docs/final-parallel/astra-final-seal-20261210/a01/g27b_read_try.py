# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

base="p03-closure-build/"
files={f.rsplit('/',1)[1]:dict(sha256=H(z.read(f)),bytes=len(z.read(f)))for f in names if f.startswith(base+'native/')and f.endswith('.html')}
assert len(files)==2
origins={}
for t in ['root','pages']:
 s=json.loads(z.read(base+t+'.json'));l=z.read(base+t+'.SHA256SUMS')
 assert s['manifestSha256']==H(l)and s['count']==len(l.splitlines())==648 and s['gzip']<350000
 origins[t]=s
diff=z.read("premerge/exact-trial.diff")
assert diff.count(b'diff --git ')==1 and b'modern-rutherford-bohr/plugin.ts' in diff
print(json.dumps(dict(zip=digest,files=files,bases=origins,sourceDiff=H(diff),ev=H(z.read(base+"bohr-context.json")))))
