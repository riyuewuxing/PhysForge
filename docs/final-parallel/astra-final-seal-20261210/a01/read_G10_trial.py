# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p='p03-closure-build/'
out={'bases':{},'proposal':H(z.read('premerge/exact-trial.diff')),'isolation':H(z.read('premerge/fixture-only-registry.diff')),'tests':H(z.read(p+'export.json')),'native':{}}
for key in ('root','pages'):
 r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14:9d1c1fee0ec7c7dad56ba1fc50a8bf01e61122a2' and r['source']=='9b033e2b5552f17effe174c27960ce6dfaa7b83b' and r['gzip']<350000 and r['count']==648
 m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==5 and rt['numPassedTests']==19 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
raw=z.read(p+'owners.json');v=json.loads(raw);assert v['success'] and len(v['testResults'])==8 and sum(len(t['assertionResults'])for t in v['testResults'])==v['numPassedTests']==45 and all(t['assertionResults'] and all(r['status']=='passed' for r in t['assertionResults']) for t in v['testResults'])
out['ownerTests']=H(raw)
for l in z.read(p+'bohr.SHA256SUMS').decode('utf8').splitlines():
 h,k=l.split();b=z.read(p+'named/'+k);assert len(b)<2500000 and H(b)==h and k[:-5].encode() in b;out['native'][k]=[len(b),h]
assert set(out['native'])=={'bohr-balmer-ensemble-vs-single.html','bohr-photon-vs-electron-excitation.html'}
print(json.dumps(out))
