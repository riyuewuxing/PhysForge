# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

bo=open(sys.argv[3],'rb').read();assert 'sha256:'+H(bo)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(bo))
from PIL import ImageChops
out=[]
for n in sorted(u for u in names if u.endswith('-presentation.png')and '/deflection-' in u and 'web-'in u):
 old=zo.read(n);now=z.read(n);a=Image.open(io.BytesIO(old)).convert('RGB');b=Image.open(io.BytesIO(now)).convert('RGB');d=ImageChops.difference(a,b);e=d.getbbox()
 out.append(dict(path=n,old=H(old),now=H(now),changedRect=e,extrema=d.getextrema(),changedPixels=(a.width*a.height-d.convert('L').histogram()[0])))
print(json.dumps(out))
