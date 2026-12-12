# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(t for t in names if t.endswith('/report.json'));v=json.loads(z.read(n));base=n[:-11]
assert v['source']=='fa0a78a27ee7361447229000dcaa0eff167ec7bd' and v['product']=='aa1aed1da134d3dbff4593e2ff74a89614293f93' and H(z.read('bound-files.txt'))=='4f5364c32be6813f350e9b24d4c85ad83a44d53a9a82465393097e5554845971'
assert len(v['rows'])==9 and set(t['id'] for t in v['rows'])==set(["finite-solenoid-3d","uniform-parallel-only","uniform-3d-helical-pitch","finite-wire-reverse","uniform-negative-charge","helmholtz-uniform-core-3d","uniform-negative-field","single-loop-biot-savart","uniform-zero-field"])
if v['host']=='file':assert v['html']['sha256']=='a3c172f3618c67ea0324307b35898563456dd1c4da45c6d20aa2e3d8dccf210a'
result={'host':v['host'],'zip':digest,'report':H(z.read(n)),'html':v['html'],'entry':v['entry'],'actual':[]}
for t in v['rows']:
 assert t['phase']=='PASS_SCOPED_NATIVE' and not t['errors'] and not t['external']
 for img in t['pictures']:assert H(z.read(base+img['filename']))==img['sha256']
 checks=[t['authored']['initial'],t['running']['residuals'],t['directControl']['newPhysics']]+[s['residuals']for s in t['samples']]
 m={k:max(x[k] for x in checks) for k in ['be','ae','ke','work']}
 assert m['be']<2e-6 and m['ae']<2e-6 and m['ke']<1e-8 and m['work']<1e-10
 times=t['running']['distinctTimes'];assert len(set(times))>=6 and all(a<b for a,b in zip(times,times[1:]))
 u=t['directControl'];assert u['authored']!=u['actual'] and any(r['trusted'] and r['value']==u['actual'] for r in u['native'])
 result['actual'].append(dict(id=t['id'],sampled=len(t['samples']),observed=times,control=u,maximum=m,photos=t['pictures']))
print(json.dumps(result))
