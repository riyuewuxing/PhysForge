# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

import math
current='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b'
html={r['id']:r for r in [{"id":"builder-composite-em-field/misconception-lorentz-work","model":"builder-composite-em-field","key":"misconception-lorentz-work","authorization":"PASSIVE_OR_PREVIOUSLY_APPROVED_STATIONARY_CLASSROOM_ONLY","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"misconception-lorentz-work.html","exit":0,"bytes":2196218,"sha256":"3815d5533f91d2386ccb13a23a2e775222eccdda9ae48dd2d242fbf3a044a8cf"},{"id":"em-ac-field-oscilloscope/crt-plate-contact","model":"em-ac-field-oscilloscope","key":"crt-plate-contact","authorization":"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"crt-plate-contact.html","exit":0,"bytes":2188792,"sha256":"7600cb1a659cb5004ee5f4dea8c1011e008452327d976a5d1d2c261d65aac5d7"},{"id":"em-ac-field-oscilloscope/crt-screen-miss","model":"em-ac-field-oscilloscope","key":"crt-screen-miss","authorization":"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"crt-screen-miss.html","exit":0,"bytes":2188790,"sha256":"945e0f9540f67b35ff1d80bfceb7560e04fd918af7d0992aab68e911bc83eb81"},{"id":"em-ac-field-oscilloscope/crt-no-acceleration","model":"em-ac-field-oscilloscope","key":"crt-no-acceleration","authorization":"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT","kind":"initialOnly","prior":["48331258904","48331258904"],"file":"crt-no-acceleration.html","exit":0,"bytes":2188794,"sha256":"fa93eb384b351afe44b1bede5a0576044db3a82b2a4705e77a822e21ac930639"},{"id":"stse-tokamak-magnetic-mirror/mirror-trapped-bounce","model":"stse-tokamak-magnetic-mirror","key":"mirror-trapped-bounce","authorization":"PASSIVE_APPROVED_STATIC_INITIAL_ONLY","kind":"initialOnly","prior":["48332297667","48331258904"],"file":"mirror-trapped-bounce.html","exit":0,"bytes":2186494,"sha256":"1f6a2248ccdd43c377c745f60f29c46dac917b804d3432ae972f2905bec5a5de"},{"id":"comp-relativity-quantum-tunneling/minkowski-lorentz-twins","model":"comp-relativity-quantum-tunneling","key":"minkowski-lorentz-twins","authorization":"AUTHORIZED_STATIC_EVENT_ONLY","kind":"staticEvent","prior":["48024875442","48024875442"],"file":"minkowski-lorentz-twins.html","exit":0,"bytes":2182803,"sha256":"c2e3b401578534f70e248c855a94c250d9090d286abef903ee9e4a74ba6358b6"},{"id":"stse-em-devices-suite/hall-electron-vs-hole","model":"stse-em-devices-suite","key":"hall-electron-vs-hole","authorization":"APPROVED_CLASSROOM_HALL_FLOW_ONLY","kind":"staticHallOrFlow","prior":["48331258904","48331258904"],"file":"hall-electron-vs-hole.html","exit":0,"bytes":2217647,"sha256":"95856b3deaf527281bfc6e6176996ae78b70880e678bd5366d6add2132f18cd7"},{"id":"stse-em-devices-suite/flowmeter-open-circuit","model":"stse-em-devices-suite","key":"flowmeter-open-circuit","authorization":"APPROVED_CLASSROOM_HALL_FLOW_ONLY","kind":"staticHallOrFlow","prior":["48331258904","48331258904"],"file":"flowmeter-open-circuit.html","exit":0,"bytes":2217648,"sha256":"cd109edce7ac14d0d879d79f778b341ca9043f12e8c70c270d62fbd39a551dd2"},{"id":"modern-rutherford-bohr/bohr-balmer-ensemble-vs-single","model":"modern-rutherford-bohr","key":"bohr-balmer-ensemble-vs-single","authorization":"AUTHORIZED_BOHR_CLASSROOM_ONLY","kind":"atomicLightOnly","prior":["48024551338","48024551338"],"file":"bohr-balmer-ensemble-vs-single.html","exit":0,"bytes":2190830,"sha256":"8736bec7e879fc61175e48851173abd144b31e833e02851b6117663d2e7fb711"},{"id":"modern-rutherford-bohr/bohr-photon-vs-electron-excitation","model":"modern-rutherford-bohr","key":"bohr-photon-vs-electron-excitation","authorization":"AUTHORIZED_BOHR_CLASSROOM_ONLY","kind":"atomicLightOnly","prior":["48037274307,48038041342;48196805334","48037274307,48038041342;48196805334"],"file":"bohr-photon-vs-electron-excitation.html","exit":0,"bytes":2190834,"sha256":"5f1ea9b5c9c90da3f5a5cf4c87bd2d9cb50466c9290b9fac9889e86bde4ab8ff"},{"id":"modern-nuclear-recoil-decay/half-life-mc-ensemble","model":"modern-nuclear-recoil-decay","key":"half-life-mc-ensemble","authorization":"AUTHORIZED_SYNTHETIC_HALF_LIFE_ONLY","kind":"syntheticHalfLifeOnly","prior":["48025399524","48025399524"],"file":"half-life-mc-ensemble.html","exit":0,"bytes":2186706,"sha256":"02478e24b258b88681883c578c1ff10e463a8ee4cd3e1781468a42bea851df1a"}]}
oldfiles={"sha256:9e6b7532990609572559ed1afad0338dfcde463547e1c3dc5c74cf48ee2430c2":"6eca168df06362bd52f9abdc88efeec19ec082e593fe32b3375c0bc783d05c87","sha256:172b2e1dcdce7f7d17afd5c2b80eb17973cccd76964d78e2c085dcc6db10b9a3":"8a9e97870fbba97e3bf51ee510a5a007e9a84da31a39dd419067440e7e85d759","sha256:28c12572e0c097f3cfcf6ce38cfde783d467a649fbf59e3e7341d808ac17dd70":"639bb563d34f977590eb2b524e798635609766cf6d5acf30464d09210a524463"}
result=dict(zip=digest)
def near(a,b):assert abs(a-b)<1e-7
for fn in names:
 if not fn.endswith('/report.json'):continue
 data=z.read(fn);s=json.loads(data);path=fn.rsplit('/',1)[0]+'/'
 if fn.startswith('fixed-'):
  if digest in oldfiles:
   assert H(data)==oldfiles[digest] and s['host']=='file' and s['product']=='469323f1592d3e9f49d907652f3f57d7c73f6792' and s['exactPupilSource']=='20b37f919166829e2908963c9e81713c5e3af83d'
  else:
   assert s['product']==s['exactPupilSource']==current and s['runner']=='bdd857546c376a430051e08aa86671c1ab679dda'
   assert H(z.read('bound-files.txt'))=='188b69b0b8b340859e8ee64a1923f5262a19e2abc2989b7431d22d0a75416668'
  assert len(s['rows'])==len({x['id']for x in s['rows']})==6
  for x in s['rows']:
   k=x['id'];m=html[k]
   assert x['status']=='VERIFIED_AUTHORIZED_INITIAL_OR_STATIC_EVENT_ONLY' and x['scope']==m['authorization'] and not x['errors']
   if s['host']=='file':assert x['html']==dict(sha256=m['sha256'],bytes=m['bytes'])
   assert len(x['reads'])==2 and [y['phase']for y in x['reads']]==['cold','reload']
   a,c=[y['observation'] for y in x['reads']]
   assert a==c and a['t']==0 and a['box'][2]>150 and a['box'][3]>100
   assert len(x['images'])>=2
   for img in x['images']:
    raw=z.read(path+img['file']);assert img['sha256']==H(raw) and img['bytes']==len(raw)
    t=Image.open(io.BytesIO(raw));t.load()
    if not img['file'].endswith('-canvas.png'):assert list(t.size)==s['viewport']
   if m['kind']=='staticEvent':
    assert [v['beta']for v in x['authorizedStaticInputs']]==[.4,.6]
    for v in [a]+[i['actual']for i in x['authorizedStaticInputs']]:
     b=v['beta'];g=1/math.sqrt(1-b*b);near(v['gamma'],g);near(v['xPrime'],g*(3-b*5));near(v['ctPrime'],g*(5-b*3));near(v['s2'],16);near(v['roundTrip'],0);assert v['t']==0
   elif 'mirror' in k and s['host']=='file':
    lay=x['permittedStaticLayer'];assert [t['checked']for t in lay]==[True,False,True] and all(u['observation']['t']==0 for u in lay)
    assert lay[0]['sha256']==lay[2]['sha256']!=lay[1]['sha256']
   elif 'crt-' in k:assert bool(a['lit'])==(m['key']=='crt-screen-miss')
  result['fixed']={'report':H(data),'observations':s}
 elif fn.startswith('bohr-epoch-'):
  assert s['kind']=='levels'and len(s['rows'])==2
  if s['host']=='file':
   assert digest=='sha256:fd7a28fef51e6d5e1bbd49709b39ea7036612b6d2ca1eb17beeb1615d2f6dc13' and s['source']=='397b4f79b5803a7d61b88de7775e9efd7dcfea90'
  else:assert s['host']=='web'and s['product']==current and s['source']=='bdd857546c376a430051e08aa86671c1ab679dda'
  steps={}
  for t in s['rows']:
   assert t['status']=='OBSERVED' and not t['http']and not t['errors'];key=t['key'];e=html['modern-rutherford-bohr/'+key];assert s['files'][key]['sha256']==e['sha256']
   steps[key]=[]
   for v in t['steps']:
    if digest=="sha256:d75519a51949f20a6177ec70240fb139f25726861f3ebbe69f35826a3683934a" and v['view']==[1024,571]:
     assert H(z.read(path+v['file']))!=v['sha256']
     assert any(t2['file']==v['file']and t2['view']==[1024,640]for t2 in t['steps'])
     continue
    raw=z.read(path+v['file']);assert v['sha256']==H(raw) and v['bytes']==len(raw)
    assert not v['overlap']and not v['offscreen']and not v['collisions']
    assert v['axis'][1]-v['zero'][2]>=1 and v['axis'][2]-v['label'][3]>=2
    assert all(m['bitmap']==v['bitmap'] for m in v['marks'])
    steps[key].append({q:v[q]for q in ['file','tag','view','axis','zero','label','sha256','epoch']})
  result['bohr']={'report':H(data),'host':s['host'],'steps':steps}
 else:raise ValueError(fn)
assert len(result)>1
print(json.dumps(result))
