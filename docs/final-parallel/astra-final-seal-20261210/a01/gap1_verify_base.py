# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
other=open(sys.argv[3],'rb').read();assert 'sha256:'+H(other)==sys.argv[4]
zo=zipfile.ZipFile(io.BytesIO(other))
prefix="p03-closure-build/"
def bind(s):
 r=json.loads(z.read(prefix+s+".json"))
 m=z.read(prefix+s+".SHA256SUMS");assert H(m)==r["manifestSha256"];assert r["gzip"]<350000
 ds={k[2:]:h for h,k in [u.split("  ")for u in m.decode().splitlines()]}
 assert len(ds)==648 and ds=={f.split("/",1)[1]:H(zo.read(f)) for f in zo.namelist() if f.startswith(s+"-dist/") and not f.endswith("/")}
 return r
v=json.loads(z.read(prefix+"thermal.json"));assert v["success"] and len(v["testResults"])==5 and v['numTotalTests']==v['numPassedTests']==50
ns={}
for s in z.read(prefix+'native.SHA256SUMS').decode().splitlines():
 h,f=s.split("  "); b=z.read(prefix+"offline/"+f)
 assert H(b)==h and len(b)<2500000
 ns[f.split("--")[1][:-5]]=h
assert len(ns)==3
print(json.dumps({"native":ns,"manifests":{s:bind(s) for s in ("root","pages")},"tests":[[v["name"].split("/")[-1],len(v["assertionResults"])]for v in v["testResults"]],"diff":H(z.read('premerge/exact-trial.diff'))}))
