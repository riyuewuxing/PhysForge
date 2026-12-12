# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
selected={"comp-chaos-normal-coriolis/coriolis-rotating-disk":"9574e1a73b4f3c4c2036418a76542ff73cdbb7415d6604871039b900e516031c","exp-electrical-error-lab/emf-voltmeter-across-source":"ff5723893cb87700243492da449545fd7449a5ff5939a04991bd536e168a1c19","exp-electrical-error-lab/half-bias-rg-bias":"6ccb171da7e8e26ac6ae2d8b2f99af3dbbee799766c85fce397a16d593e593b5","exp-electrical-error-lab/bulb-divider-vs-limit":"dfb5a515b2fdb00951c906993ed5b2b94804ac44d66792e668ae773a088b8afe","exp-electrical-error-lab/caliper-micrometer-drill":"b65204074f90c0f08b57baee20d475f50abbc944f2612f7dd0efc044cf3219df"}
R=json.loads(z.read('report.json'))
out={}
for r in R['cases']:
 k=r['id']
 if k not in selected:continue
 assert r['current']['sha256']==selected[k],r['current']
 assert r['status']=='VERIFIED_BOUND_NATIVE_BINARIES_AND_MEASURED_SCENE'
 s=r['native'];assert [i['mode']for i in s]==['old-studio','new-studio','new-projector']
 for d in s:
  assert d['status']=='PASS' and not d.get('errors')
  assert len(d['images'])>=2 and len(d['frames'])==len(s[0]['frames'])>=(1 if k.endswith('drill') else 2)
  for ii in d['images']:
   b=z.read(ii['file']);assert H(b)==ii['sha256']and len(b)==ii['bytes']and ii['repeats']>=2,ii
   Image.open(io.BytesIO(b)).load()
  assert [[i['clock'],i['scope'],i['source']]for i in d['frames']]==[[i['clock'],i['scope'],i['source']] for i in s[0]['frames']]
  if k.endswith('drill'):
   x=d['actualCaliper'];assert x['stationaryMicro']==5.73 and x['N']==50
   assert abs(x['end']-x['start']-2.5)<=.5/x['pixelPerMillimetre']+.06 and abs(x['readout']-round(x['end']*50)/50)<1e-9
 assert [i['sha256']for i in s[0]['images']]==[i['sha256']for i in s[1]['images']]
 out[k]=dict(current=r['current'],framesCompared=len(s[0]['frames']),roles=[dict(mode=d['mode'],images=d['images'],actualCaliper=d.get('actualCaliper'))for d in s])
print(json.dumps(dict(zip=digest,report=H(z.read('report.json')),source=R['runner'],product=R['product'],rows=out)))
