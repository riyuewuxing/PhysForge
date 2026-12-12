# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

p=open(sys.argv[3],'rb').read();assert 'sha256:'+H(p)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(p))
import numpy as np
k=[]
for f in names:
 if f.startswith("evidence/e01-web-") and any(f.endswith("/"+t)for t in ["deflection-capacitor-tube-presentation.png","deflection-plate-contact-presentation.png","deflection-negative-charge-presentation.png","uniform-three-point-trisection-presentation.png"]):
  old=zo.read(f);cur=z.read(f);assert len(old)>0 and len(cur)>0
  a=np.asarray(Image.open(io.BytesIO(old)).convert("RGB")).astype(np.int16)
  b=np.asarray(Image.open(io.BytesIO(cur)).convert("RGB")).astype(np.int16)
  d=abs(a-b);ii,jj=np.where(d.max(axis=2)>0)
  k.append(dict(file=f,before=H(old),after=H(cur),box=list(map(int,[jj.min(),ii.min(),jj.max()+1,ii.max()+1])) if len(jj) else None,pixels=len(jj),peak=int(d.max()),mean=float(d.mean()),gt10=int((d.max(axis=2)>10).sum())))
assert len(k)==4
print(json.dumps(k))
