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
 r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:e0cba5ea3c678fff46b40deba79922c3d5355a62:7dc5ba17ecf50560baf50ab6fb542ebf4facfd34' and r['source']=='19bb4cb5d3d6da3f98505a7a303ce0db1ee4b763' and r['gzip']<350000 and r['count']==648
 m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==5 and rt['numPassedTests']==19 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
raw=z.read(p+'owners.json');v=json.loads(raw);assert v['success'] and len(v['testResults'])==6 and sum(len(t['assertionResults'])for t in v['testResults'])==v['numPassedTests']==44 and all(t['assertionResults'] and all(r['status']=='passed' for r in t['assertionResults']) for t in v['testResults'])
out['ownerTests']=H(raw)
out['physicalSuite']={t['name'].split('/')[-1]:len(t['assertionResults'])for t in v['testResults']}
assert out['physicalSuite']=={"direct-manipulation.test.ts":5,"engine.test.ts":13,"live-equipotential.test.ts":5,"native-worksheet.test.ts":9,"oppositeDipolePresentation.test.ts":9,"potentialProfile.test.ts":3}
for l in z.read(p+'native.SHA256SUMS').decode('utf8').splitlines():
 h,k=l.split();b=z.read(p+'offline/'+k);assert len(b)<2500000 and H(b)==h and k.split('--')[1][:-5].encode() in b;out['native'][k]=[len(b),h]
assert set(out['native'])=={'em-electrostatic-field--uniform-three-point-trisection.html','em-electrostatic-field--uniform-equal-potential.html','em-electrostatic-field--uniform-reordered-potential.html'}
print(json.dumps(out))
