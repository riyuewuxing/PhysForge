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
 r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:aa1aed1da134d3dbff4593e2ff74a89614293f93:0111806e8abbadffc152a1301fa911a5bcf7edcb' and r['source']=='64c5b0b154175c2a6aeaad76ab5cd537543b48b6' and r['gzip']<350000 and r['count']==648
 m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==5 and rt['numPassedTests']==19 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
raw=z.read(p+'owners.json');v=json.loads(raw);assert v['success'] and len(v['testResults'])==5 and sum(len(t['assertionResults'])for t in v['testResults'])==v['numPassedTests']==50 and all(t['assertionResults'] and all(r['status']=='passed' for r in t['assertionResults']) for t in v['testResults'])
out['ownerTests']=H(raw)
out['physicalSuite']={t['name'].split('/')[-1]:len(t['assertionResults'])for t in v['testResults']}
assert out['physicalSuite']=={"classroomLabels.test.ts":8,"directManipulation.test.ts":4,"engine.test.ts":18,"native-grid.test.ts":3,"q04-final-visual.test.ts":17}
print(json.dumps(out))