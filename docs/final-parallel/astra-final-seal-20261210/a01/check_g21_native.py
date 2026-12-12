# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
bo=open(sys.argv[3],'rb').read();assert 'sha256:'+H(bo)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(bo))
base='p03-closure-build/offline/em-electrostatic-field--'
files={n:zo.read(n) for n in zo.namelist() if n.startswith(base)}
pair={n:z.read(n) for n in names if n.startswith(base)}

assert len(files)==9 and len(pair)==3
d=next(n for n in pair if 'trisection' in n)
key=lambda path:path[len(base):-5].encode()
import re
def predict(data,p,q):
 id=key(p);target=key(q)
 # locate generated selected preset literal by shape rather than replacing references to its model definition
 matches=list(re.finditer(rb'\.presets\.find\(\w+=>\w+\.id==="'+id+rb'"\)',data));assert len(matches)==1
 n=matches[0].start()+matches[0].group().index(id)
 return data[:n]+target+data[n+len(id):]
o={}
for n,raw in files.items():
 assert predict(files[d],d,n)==raw
 trial=predict(pair[d],d,n)
 if n in pair:assert pair[n]==trial
 o[key(n).decode()]=[H(raw),H(trial),len(trial)]
print(json.dumps(o))
