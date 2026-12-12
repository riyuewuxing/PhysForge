# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
p='authorized-owners/'
v=json.loads(z.read(p+'receipt.json'));assert v['product']=='aa1aed1da134d3dbff4593e2ff74a89614293f93' and v['source']=='d092a35f12cbf2c7c062b12096f8fef2305b4a40'
assert [[t['model'],t['key']]for t in v['rows']]==[["em-3d-magnetic-fields","uniform-parallel-only"],["em-3d-magnetic-fields","uniform-3d-helical-pitch"],["em-3d-magnetic-fields","finite-wire-reverse"],["em-3d-magnetic-fields","uniform-negative-charge"],["modern-rutherford-bohr","bohr-balmer-ensemble-vs-single"],["em-3d-magnetic-fields","helmholtz-uniform-core-3d"],["em-3d-magnetic-fields","uniform-negative-field"],["modern-rutherford-bohr","bohr-photon-vs-electron-excitation"],["em-3d-magnetic-fields","single-loop-biot-savart"],["em-3d-magnetic-fields","uniform-zero-field"]] and len(v['rows'])==10
for r in v['rows']:
 assert r['file']==r['model']+'--'+r['key']+'.html'
 b=z.read(p+r['file']);assert H(b)==r['sha256'] and len(b)==r['bytes']<2500000;assert r['key'].encode() in b
assert len([n for n in names if n.endswith('.html')])==10
print(json.dumps(v))
