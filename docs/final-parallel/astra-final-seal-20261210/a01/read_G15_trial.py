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
 r=json.loads(z.read(p+key+'.json'));out['bases'][key]=r;assert r['product']=='trial:5adb39b537ffa53d6c87fdb82dae1dcdc4980467:62ea0e6661caaa2a299106b880629fbb9803c650' and r['source']=='5c8196e28ec35486e900b3dccde55d3e8c52bb96' and r['gzip']<350000 and r['count']==648
 m=z.read(p+key+'.SHA256SUMS');assert len(m.splitlines())==648 and H(m)==r['manifestSha256']
rt=json.loads(z.read(p+'export.json'));assert rt['success']and len(rt['testResults'])==5 and rt['numPassedTests']==19 and all(t['assertionResults'] and all(v['status']=='passed' for v in t['assertionResults'])for t in rt['testResults'])
raw=z.read(p+'owners.json');v=json.loads(raw);assert v['success'] and len(v['testResults'])==11 and sum(len(t['assertionResults'])for t in v['testResults'])==v['numPassedTests']==94 and all(t['assertionResults'] and all(r['status']=='passed' for r in t['assertionResults']) for t in v['testResults'])
out['ownerTests']=H(raw)
out['physicalSuite']={t['name'].split('simulations/')[-1]:len(t['assertionResults'])for t in v['testResults']}
assert out['physicalSuite']=={"em-electrostatic-field/direct-manipulation.test.ts":5,"em-electrostatic-field/engine.test.ts":13,"em-electrostatic-field/live-equipotential.test.ts":5,"em-electrostatic-field/native-worksheet.test.ts":9,"em-electrostatic-field/oppositeDipolePresentation.test.ts":9,"em-electrostatic-field/potentialProfile.test.ts":3,"thermo-cycles-kinetic-md/classroomLabels.test.ts":8,"thermo-cycles-kinetic-md/directManipulation.test.ts":4,"thermo-cycles-kinetic-md/engine.test.ts":18,"thermo-cycles-kinetic-md/native-grid.test.ts":3,"thermo-cycles-kinetic-md/q04-final-visual.test.ts":17}
print(json.dumps(out))
