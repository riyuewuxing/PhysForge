# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

a={}
for n in names:
 if n.endswith('/sw.js'):
  m=re.findall(r'\{url:"([^"]+)",revision:(?:"([a-f0-9]{32})"|null)\}',z.read(n).decode());m2=[k for k,v in m if v];d={k:c for k,c in collections.Counter(m2).items() if c>1};a[n]=[len(m),len(set(k for k,v in m)),len(m2),len(set(m2)),d]
print(json.dumps(a))