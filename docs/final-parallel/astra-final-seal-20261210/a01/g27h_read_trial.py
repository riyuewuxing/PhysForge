# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
d='p03-closure-build/'
assert z.read(d+'web-ts.log') is not None
out={'zip':digest,'trialDiff':H(z.read('premerge/exact-trial.diff')),'runner':'14256572920c5743588773511a8e4ebee5b4aef8','product':'trial:a470090f35bae03489b31b2710eb833c3225fd22:fba77e0d330cd007957c35fd93eb0f5d2acdda7b','hosts':{},'rows':[]}
for key,base in [('root','/'),('pages','/PhysForge/')]:
 r=json.loads(z.read(d+key+'.json')); byte=z.read(d+key+'.SHA256SUMS'); assert r['product']==out['product']and r['source']==out['runner'] and r['base']==base and r['gzip']<350000 and len(byte.splitlines())==r['count']==648 and H(byte)==r['manifestSha256']
 out['hosts'][key]=r
for q in [{"id":"comp-relativity-quantum-tunneling/minkowski-lorentz-twins","model":"comp-relativity-quantum-tunneling","key":"minkowski-lorentz-twins","kind":"staticEvent","authorization":"AUTHORIZED_STATIC_EVENT_ONLY","measurement":"relativityQuantumRendered","mode":"minkowski-relativity"},{"id":"stse-em-devices-suite/hall-electron-vs-hole","model":"stse-em-devices-suite","key":"hall-electron-vs-hole","kind":"staticHallOrFlow","authorization":"APPROVED_CLASSROOM_HALL_FLOW_ONLY","measurement":"deviceRendered","mode":"hall-sensor"},{"id":"stse-em-devices-suite/flowmeter-open-circuit","model":"stse-em-devices-suite","key":"flowmeter-open-circuit","kind":"staticHallOrFlow","authorization":"APPROVED_CLASSROOM_HALL_FLOW_ONLY","measurement":"deviceRendered","mode":"em-flowmeter"},{"id":"modern-rutherford-bohr/bohr-balmer-ensemble-vs-single","model":"modern-rutherford-bohr","key":"bohr-balmer-ensemble-vs-single","kind":"atomicLightOnly","authorization":"AUTHORIZED_BOHR_CLASSROOM_ONLY","measurement":"atomicRendered","mode":"bohr"},{"id":"modern-rutherford-bohr/bohr-photon-vs-electron-excitation","model":"modern-rutherford-bohr","key":"bohr-photon-vs-electron-excitation","kind":"atomicLightOnly","authorization":"AUTHORIZED_BOHR_CLASSROOM_ONLY","measurement":"atomicRendered","mode":"bohr"},{"id":"modern-nuclear-recoil-decay/half-life-mc-ensemble","model":"modern-nuclear-recoil-decay","key":"half-life-mc-ensemble","kind":"syntheticHalfLifeOnly","authorization":"AUTHORIZED_SYNTHETIC_HALF_LIFE_ONLY","measurement":"nuclearRendered","mode":"half-life-mc"}]:
 name=q['key']+'.html'; b=z.read(d+'native/'+name);assert len(b)<2500000 and (H(b)+'  '+name).encode() in z.read(d+'native.SHA256SUMS')
 assert b'data-licensed-pupil-projection'in b
 out['rows'].append({**q,'file':name,'bytes':len(b),'sha256':H(b)})
print(json.dumps(out))
