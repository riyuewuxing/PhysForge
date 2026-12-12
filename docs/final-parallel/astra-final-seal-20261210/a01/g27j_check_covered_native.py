# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='trial:a470090f35bae03489b31b2710eb833c3225fd22:a82c8234fa6c7d02f6a9787ccd2d016dd15de9ec';S='54cc07a8027e4659b1901e353d999bf64e0a51ad';rows=["minkowski-lorentz-twins","hall-electron-vs-hole","flowmeter-open-circuit","bohr-balmer-ensemble-vs-single","bohr-photon-vs-electron-excitation","half-life-mc-ensemble"]
hm={"minkowski-lorentz-twins":"ed07810424333470a94a0769d7341152eb1d530ee68dee48d290a1b6804dc6ce","hall-electron-vs-hole":"b4e634c72462cd63e0da9dece44dd1e4721f128fc4ca0f776a9c8c267dc71588","flowmeter-open-circuit":"b6a53381acad64dd68e798b536e35bbfaaf76f90ad4cad3269fe869ada44ed2f","bohr-balmer-ensemble-vs-single":"db57699087ef2e06d89dedfee78c3a1faff1f8aedd75f96c44d34b5cd024d9e8","bohr-photon-vs-electron-excitation":"b386cbac2e3f717d8a8a9b7612d13ded2a40dfb0422f6725ccc5844301519313","half-life-mc-ensemble":"aef4700ac42feb34de09952b4e01eb134a16f807d225e5c00727320f121f19b0"}
assert H(z.read('bound-files.txt'))=='2d08dd8e0672d04a5ef559e401742acfb3de2381e38cc9371bcb456da62865c4'
out=[]
for f in sorted(n for n in names if n.startswith('classroom-')and n.endswith('/report.json')):
 u=json.loads(z.read(f));d=f[:-11]
 assert u['source']==S and u['product']==P and u['inventorySha256']=='ae747c2edb178870d115f6e7f8effebde3889bf18be46361f4f1287060b2ed1d'
 a=[]
 for r in u['rows']:
  key=r['key'];inp=u['host']=='file'
  if inp:
   assert u['networkCalibration']['online']==200 and 'DISCONNECTED'in u['networkCalibration']['offline']
   assert hm[key]==r['individualHTML']['sha256']
  if False:continue
  assert r['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE'and not r['errors']and r['initial']['t']==0 and r['growth']>1 and r['restoredError']==0
  assert all(r['studio'][i]==r['restored'][i]for i in ['x','y','w','h','width','height'])
  detail=[]
  for p in ['studio','presentation']:
   if p+'Detail'not in r:continue
   v=r[p+'Detail'];before=v['before'];opened=v.get('opened')
   assert len(before['ink'])>=5 and not any(before[h]for h in ['chipHits','inkHits','edge'])and not before.get('ins')
   assert before['chip'] and opened and opened['popup']and not opened['popupHits']and not opened['chipHits']
   short=before['w']==684 and before['h']==220
   clearance=None
   if short and 'symbols'in before:
    if key==rows[-1]:
     grid=before['symbols']['grid'];assert grid['n']==1600
     clearance=next(t['l']for t in before['ink']if t['s']=='0.5')-grid['r'];assert clearance>=5
    else:
     circles=before['symbols']['circles'];assert len(circles)>=12
     clearance=min((max(t['l']-c['x'],0,c['x']-t['r'])**2+max(t['t']-c['y'],0,c['y']-t['b'])**2)**.5-c['r']for t in before['ink']if t['s']in ['电子漂移','v','E_H','F洛']for c in circles);assert clearance>=2
   detail.append([p,len(before['ink']),before['chip'],opened['popup'],clearance])
  assert (len(detail)==2) == (key in [rows[1],rows[2],rows[5]])
  for pic in r['images']:
   b=z.read(d+pic['name']);assert len(b)==pic['bytes']and H(b)==pic['sha256'];im=Image.open(io.BytesIO(b));im.load();assert list(im.size)==u['viewport']
  a.append([key,round(r['growth'],8),len(r['images']),detail])
 assert len(a)==3
 out.append(dict(file=f,sha=H(z.read(f)),host=u['host'],rows=a))
assert len(out)==2
print(json.dumps(dict(zip=digest,obs=out)))
