# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(t for t in names if t.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n))
assert v['source']=='fa0a78a27ee7361447229000dcaa0eff167ec7bd'and v['product']=='aa1aed1da134d3dbff4593e2ff74a89614293f93'and v['runner']=='d092a35f12cbf2c7c062b12096f8fef2305b4a40'
assert v['host']in('web','file') and v['kind'] in ('magnet','levels') and H(z.read('bound-files.txt'))==v['base']['manifestSha256']=='4f5364c32be6813f350e9b24d4c85ad83a44d53a9a82465393097e5554845971'
native={"uniform-parallel-only":"dd7016490dec9a5ab8cb63073491ceb084268923a67d7aaa41b54467a2f2f0b0","uniform-3d-helical-pitch":"157ebf5b85b1ec0d314682858dc25b76ccbec4c6f34fcc7072c0de7f409f9108","finite-wire-reverse":"e03edaf81303a755cb23b064e56d938295eaedb003adb51a9c786b24242d4616","uniform-negative-charge":"a3530e1915af22f04d4985e3500d56fbcef4bb4f20894e516cc0045b26fb8e05","bohr-balmer-ensemble-vs-single":"8736bec7e879fc61175e48851173abd144b31e833e02851b6117663d2e7fb711","helmholtz-uniform-core-3d":"c57ad0c9000c0db0ec60d470cd3c45c9342c97c9f8860d2cc50f71e216088a4e","uniform-negative-field":"d456ca4762111119f49928863a036dd84f5fb90980a7b36efa6d12d46be0638f","bohr-photon-vs-electron-excitation":"5f1ea9b5c9c90da3f5a5cf4c87bd2d9cb50466c9290b9fac9889e86bde4ab8ff","single-loop-biot-savart":"bf5e885297e83ae8c3f10b55a115d209e7fa555cf315631c17dea44dbadbf1ed","uniform-zero-field":"8b3a73c316390bc4e71cbec01c4ffd1290ee297b0176966c6dd0c24589c0d38a","finite-solenoid-3d":"a3c172f3618c67ea0324307b35898563456dd1c4da45c6d20aa2e3d8dccf210a"}
assert {k for k in native if (v['kind']=='levels')==k.startswith('bohr-')}==set(v['files'])=={r['key']for r in v['rows']}
assert len(v['rows'])==len(v['files']) and all(t['sha256']==native[k]for k,t in v['files'].items())
o={'source':v['source'],'product':v['product'],'host':v['host'],'kind':v['kind'],'report':H(z.read(n)),'zip':digest,'observed':[]}
for r in v['rows']:
 assert r['status']=='OBSERVED'and not r['errors'] and not r['http']
 line={'key':r['key'],'native':v['files'][r['key']],'shots':[]};o['observed'].append(line)
 assert len(r['steps'])==3+(v['kind']=='levels')
 for f in r['steps']:
  b=z.read(base+f['file']);assert H(b)==f['sha256']and len(b)==f['bytes'] and list(Image.open(io.BytesIO(b)).size)==f['view']
  line['shots'].append(dict(tag=f['tag'],file=f['file'],box=f['box'],sha=f['sha256'],view=f['view'],marks=len(f['marks']),flags=f['offscreen'],stateHash=H(json.dumps(f['state'],sort_keys=True).encode())))
print(json.dumps(o))
