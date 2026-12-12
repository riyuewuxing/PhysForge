# Public evidence reader. Use only a downloaded GitHub ZIP and the digest in the accompanying per-ID receipt.
import sys,json,zipfile,hashlib,io
from PIL import Image
H=lambda b:hashlib.sha256(b).hexdigest()
a=open(sys.argv[1],'rb').read()
assert 'sha256:'+H(a)==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(a));names=z.namelist()
d={}
for k,target in [('root','759683c099d07cd92be45775867d3f042e4a15c731506b23674af5b84dc237e6'),('pages','490ab9cfdeba0f664c43f59bf8ab205461407ea1a663e19f376e45c1be850a42')]:
 root=k+'-dist/';f=[n for n in names if n.startswith(root)and not n.endswith('/')];m=''.join(H(z.read(n))+'  ./'+n[len(root):]+'\n'for n in sorted(f));assert len(f)==len(set(f))==648 and H(m.encode())==target
 d[k]={'count':len(f),'sha256':target,'total':sum(z.getinfo(n).file_size for n in f),'index':H(z.read(root+'index.html'))}
print(json.dumps(d))
