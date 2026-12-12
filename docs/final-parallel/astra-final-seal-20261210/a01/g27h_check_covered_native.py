# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='trial:a470090f35bae03489b31b2710eb833c3225fd22:fba77e0d330cd007957c35fd93eb0f5d2acdda7b';S='3903ae1eea2b85b84f4dbeb35365942558026b87';rows=["minkowski-lorentz-twins","hall-electron-vs-hole","flowmeter-open-circuit","bohr-balmer-ensemble-vs-single","bohr-photon-vs-electron-excitation","half-life-mc-ensemble"]
hm={"minkowski-lorentz-twins":"ed07810424333470a94a0769d7341152eb1d530ee68dee48d290a1b6804dc6ce","hall-electron-vs-hole":"016c1d70d8728954fcdeea1398a6d5a1d20451eeac3a736eca81eb4a72da1173","flowmeter-open-circuit":"18675085ee914bc344ca05223e499b1dcb971442e4af9a82d46f23c816e39c3d","bohr-balmer-ensemble-vs-single":"db57699087ef2e06d89dedfee78c3a1faff1f8aedd75f96c44d34b5cd024d9e8","bohr-photon-vs-electron-excitation":"b386cbac2e3f717d8a8a9b7612d13ded2a40dfb0422f6725ccc5844301519313","half-life-mc-ensemble":"55f36dbde4abe9b7db987a2d2163d357a163962c713c0a1f5c9b973ae56a6497"}
assert H(z.read('bound-files.txt'))=='930f9bd1f1ef7c807784c4c9a9d036e736f56274f41a515d1617f7a8df7706f5'
out=[]
for f in sorted(n for n in names if n.startswith('classroom-')and n.endswith('/report.json')):
 u=json.loads(z.read(f));d=f[:-11]
 assert u['source']==S and u['product']==P and u['inventorySha256']=='2aa731f29db2f6e45512e8112bcca974411e7700c314d30111692af0c15ddeed'
 a=[]
 for r in u['rows']:
  key=r['key'];inp=u['host']=='file'
  if inp:
   assert u['networkCalibration']['online']==200 and 'DISCONNECTED'in u['networkCalibration']['offline']
   assert hm[key]==r['individualHTML']['sha256']
  if key not in (rows[0],rows[3],rows[4]):continue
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
