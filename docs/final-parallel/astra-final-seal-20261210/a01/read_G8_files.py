# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p='authorized-owners/'
v=json.loads(z.read(p+'receipt.json'));assert v['product']=='4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14' and v['source']=='759d8e0125e8a04e1f5526add75b266b209312ff'
assert [[t['model'],t['key']]for t in v['rows']]==[["wave-vibration-coupling","transverse-slope-rule"],["wave-vibration-coupling","standing-wave-nodes"],["wave-vibration-coupling","doppler-sonic-boundary"],["em-3d-magnetic-fields","uniform-parallel-only"],["wave-vibration-coupling","causal-wavefront-startup"],["wave-vibration-coupling","supersonic-mach-cone"],["wave-vibration-coupling","doppler-offaxis"],["em-3d-magnetic-fields","uniform-3d-helical-pitch"],["em-3d-magnetic-fields","finite-wire-reverse"],["wave-vibration-coupling","interference-in-phase"],["wave-vibration-coupling","causal-wavefront-left"],["wave-vibration-coupling","doppler-two-branches"],["em-3d-magnetic-fields","uniform-negative-charge"],["modern-rutherford-bohr","bohr-balmer-ensemble-vs-single"],["wave-vibration-coupling","interference-anti-phase-misconception"],["wave-vibration-coupling","standing-wave-node"],["em-3d-magnetic-fields","helmholtz-uniform-core-3d"],["em-3d-magnetic-fields","uniform-negative-field"],["modern-rutherford-bohr","bohr-photon-vs-electron-excitation"],["wave-vibration-coupling","doppler-moving-source"],["wave-vibration-coupling","interference-causal-two-arrivals"],["em-3d-magnetic-fields","single-loop-biot-savart"],["em-3d-magnetic-fields","uniform-zero-field"]] and len(v['rows'])==23
for r in v['rows']:
 assert r['file']==r['model']+'--'+r['key']+'.html'
 b=z.read(p+r['file']);assert H(b)==r['sha256'] and len(b)==r['bytes']<2500000;assert r['key'].encode() in b
assert len([n for n in names if n.endswith('.html')])==23
print(json.dumps(v))
