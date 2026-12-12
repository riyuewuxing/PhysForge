# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

import numpy as np
root=next(t[:-11]for t in names if t.endswith('/report.json'));v=json.loads(z.read(root+'report.json'));out={}
for b in v['rows']:
 o=next(t for t in b['objects'] if t['format']=='strobe')
 raw=z.read(root+o['file']);assert H(raw)==o['sha256']
 pic=Image.open(io.BytesIO(raw));arr=np.asarray(pic.convert('RGBA'));out[b['key']]=[pic.mode,pic.size,arr[0,0,:].tolist(),np.unique(arr[:,:,3]).size,int(arr[:,:,3].min()),int((arr[:,:,3]==0).sum()),collections.Counter(map(tuple,arr.reshape(-1,4).tolist())).most_common(4)]
print(json.dumps(out))
