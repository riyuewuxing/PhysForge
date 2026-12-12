# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
expectedP='a470090f35bae03489b31b2710eb833c3225fd22'; expectedS='6bf8e3ebce27afa010de62e7ebc88926e105d259';inv=json.loads("{\"runner\":\"37505f2e1e1f9764b7c2a70ed930f0c679bc1d94\",\"product\":\"a470090f35bae03489b31b2710eb833c3225fd22\",\"run\":49005932536,\"rows\":[{\"id\":\"builder-composite-em-field/misconception-lorentz-work\",\"model\":\"builder-composite-em-field\",\"key\":\"misconception-lorentz-work\",\"authorization\":\"PASSIVE_OR_PREVIOUSLY_APPROVED_STATIONARY_CLASSROOM_ONLY\",\"kind\":\"initialOnly\",\"prior\":[\"48331258904\",\"48331258904\"],\"file\":\"misconception-lorentz-work.html\",\"exit\":0,\"bytes\":2196900,\"sha256\":\"b6aa16295b077479f2c87da36b7267717411cf5cf049f510ce1911866a9f7236\"},{\"id\":\"em-ac-field-oscilloscope/crt-plate-contact\",\"model\":\"em-ac-field-oscilloscope\",\"key\":\"crt-plate-contact\",\"authorization\":\"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT\",\"kind\":\"initialOnly\",\"prior\":[\"48331258904\",\"48331258904\"],\"file\":\"crt-plate-contact.html\",\"exit\":0,\"bytes\":2188837,\"sha256\":\"1049347c3e1d00aa2a0d8644a157ff8a5897feb780fe67d34c171817d744bbb3\"},{\"id\":\"em-ac-field-oscilloscope/crt-screen-miss\",\"model\":\"em-ac-field-oscilloscope\",\"key\":\"crt-screen-miss\",\"authorization\":\"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT\",\"kind\":\"initialOnly\",\"prior\":[\"48331258904\",\"48331258904\"],\"file\":\"crt-screen-miss.html\",\"exit\":0,\"bytes\":2188835,\"sha256\":\"1388a0909ad1e7a5cedb967a16dee573cb59f122630727cc0ebd6e60379ae35d\"},{\"id\":\"em-ac-field-oscilloscope/crt-no-acceleration\",\"model\":\"em-ac-field-oscilloscope\",\"key\":\"crt-no-acceleration\",\"authorization\":\"STATIC_FIXED_SCREEN_ONLY__NO_INPUT_OR_LATER_EVENT\",\"kind\":\"initialOnly\",\"prior\":[\"48331258904\",\"48331258904\"],\"file\":\"crt-no-acceleration.html\",\"exit\":0,\"bytes\":2188839,\"sha256\":\"e825ab6275d0186e893b603226cf67d50e0a8a26a15aef6919e5b7ba8f2f82b9\"},{\"id\":\"stse-tokamak-magnetic-mirror/mirror-trapped-bounce\",\"model\":\"stse-tokamak-magnetic-mirror\",\"key\":\"mirror-trapped-bounce\",\"authorization\":\"PASSIVE_APPROVED_STATIC_INITIAL_ONLY\",\"kind\":\"initialOnly\",\"prior\":[\"48332297667\",\"48331258904\"],\"file\":\"mirror-trapped-bounce.html\",\"exit\":0,\"bytes\":2186604,\"sha256\":\"dff4fbf73339b554876472f2caf0e8e6ee7a9bed857385e4f7acb2ac485843d2\"},{\"id\":\"comp-relativity-quantum-tunneling/minkowski-lorentz-twins\",\"model\":\"comp-relativity-quantum-tunneling\",\"key\":\"minkowski-lorentz-twins\",\"authorization\":\"AUTHORIZED_STATIC_EVENT_ONLY\",\"kind\":\"staticEvent\",\"prior\":[\"48024875442\",\"48024875442\"],\"file\":\"minkowski-lorentz-twins.html\",\"exit\":0,\"bytes\":2182931,\"sha256\":\"7f040819f25a73599372fa2f28e4180e5d4ba30ca2e877c83972ecae5cc2f33b\"},{\"id\":\"stse-em-devices-suite/hall-electron-vs-hole\",\"model\":\"stse-em-devices-suite\",\"key\":\"hall-electron-vs-hole\",\"authorization\":\"APPROVED_CLASSROOM_HALL_FLOW_ONLY\",\"kind\":\"staticHallOrFlow\",\"prior\":[\"48331258904\",\"48331258904\"],\"file\":\"hall-electron-vs-hole.html\",\"exit\":0,\"bytes\":2217647,\"sha256\":\"95856b3deaf527281bfc6e6176996ae78b70880e678bd5366d6add2132f18cd7\"},{\"id\":\"stse-em-devices-suite/flowmeter-open-circuit\",\"model\":\"stse-em-devices-suite\",\"key\":\"flowmeter-open-circuit\",\"authorization\":\"APPROVED_CLASSROOM_HALL_FLOW_ONLY\",\"kind\":\"staticHallOrFlow\",\"prior\":[\"48331258904\",\"48331258904\"],\"file\":\"flowmeter-open-circuit.html\",\"exit\":0,\"bytes\":2217648,\"sha256\":\"cd109edce7ac14d0d879d79f778b341ca9043f12e8c70c270d62fbd39a551dd2\"},{\"id\":\"modern-rutherford-bohr/bohr-balmer-ensemble-vs-single\",\"model\":\"modern-rutherford-bohr\",\"key\":\"bohr-balmer-ensemble-vs-single\",\"authorization\":\"AUTHORIZED_BOHR_CLASSROOM_ONLY\",\"kind\":\"atomicLightOnly\",\"prior\":[\"48024551338\",\"48024551338\"],\"file\":\"bohr-balmer-ensemble-vs-single.html\",\"exit\":0,\"bytes\":2190970,\"sha256\":\"5eb62df001d13e2b131ae27c8bf010055d530c1a5432b5c9fa5b573d9e0ef75e\"},{\"id\":\"modern-rutherford-bohr/bohr-photon-vs-electron-excitation\",\"model\":\"modern-rutherford-bohr\",\"key\":\"bohr-photon-vs-electron-excitation\",\"authorization\":\"AUTHORIZED_BOHR_CLASSROOM_ONLY\",\"kind\":\"atomicLightOnly\",\"prior\":[\"48037274307,48038041342;48196805334\",\"48037274307,48038041342;48196805334\"],\"file\":\"bohr-photon-vs-electron-excitation.html\",\"exit\":0,\"bytes\":2190974,\"sha256\":\"92f426f0ee240fa25c880dc7f9c63a0a623cefacf24b4d2072caa6b45110b856\"},{\"id\":\"modern-nuclear-recoil-decay/half-life-mc-ensemble\",\"model\":\"modern-nuclear-recoil-decay\",\"key\":\"half-life-mc-ensemble\",\"authorization\":\"AUTHORIZED_SYNTHETIC_HALF_LIFE_ONLY\",\"kind\":\"syntheticHalfLifeOnly\",\"prior\":[\"48025399524\",\"48025399524\"],\"file\":\"half-life-mc-ensemble.html\",\"exit\":0,\"bytes\":2186706,\"sha256\":\"02478e24b258b88681883c578c1ff10e463a8ee4cd3e1781468a42bea851df1a\"}]}\n")['rows'];rmap={r['id']:r for r in inv};rows=[r['id']for r in inv]
out={'zip':digest,'entries':[]}
assert H(z.read('bound-files.txt'))=='33cb858505063c0c9d2339054bf4d1f59cdb27a9471078b40e5229eb95fb0dbc'
for f in sorted(s for s in names if s.endswith('/report.json')):
 d=f[:-11];u=json.loads(z.read(f));host=u['host'];assert u['product']==expectedP and (u.get('runner')or u.get('source'))==expectedS
 if f.startswith('classroom-'):
  assert u['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE'
  assert [t['model']+'/'+t['key'] for t in u['rows']]==rows[5:]
  assert u['inventorySha256']=='50b0cd3b3097cb1bdf4d288e624aadebe61bf762f1f325316451b41f56e28169'
  if host=='file':assert u['networkCalibration']['online']==200 and 'ERR_INTERNET_DISCONNECTED'in u['networkCalibration']['offline']
 if f.startswith('fixed-'):
  assert [t['id']for t in u['rows']]==rows[4:6]
  if host=='file':
   o=u['rows'][0]['permittedStaticLayer'];assert [x['checked']for x in o]==[True,False,True]and o[0]['sha256']==o[2]['sha256']!=o[1]['sha256']
  cs=u['rows'][1]['authorizedStaticInputs'];assert [x['beta'] for x in cs]==[.4,.6]
  for i in cs:
   t=i['actual'];assert t['t']==0 and t['x']==3 and t['ct']==5 and abs(t['s2']-16)<1e-7 and abs(t['roundTrip'])<1e-7
   assert abs(t['ctPrime']-(5-3*t['beta'])/math.sqrt(1-t['beta']**2))<1e-7
 if f.startswith('scoped-'):
  assert u['exactTeacherAndHTMLBuild']==49005932536 and [t['id']for t in u['rows']]=={'classroom':rows[6:8],'optical':rows[8:10],'counts':rows[10:]}[u['family']]
 for t in u['rows']:
  k=t.get('id')or t['model']+'/'+t['key'];r=rmap[k];assert not t['errors']and not t.get('failure')
  if host=='file':
   h=t.get('individualHTML')or t['html'];assert h['bytes']==r['bytes']and h['sha256']==r['sha256']
  if f.startswith('classroom-'):
   assert t['initial']['t']==0 and len(t['images'])==2 and all(t[g]['colors']>8 and t[g]['opaque']>0 for g in ['studio','stage','restored'])
   t['returnBoxDelta']=max(abs(t['studio'][x]-t['restored'][x])for x in ('w','h','width','height','x','y'))
   t['ratio']=(t['stage']['w']*t['stage']['h'])/(t['studio']['w']*t['studio']['h'])
  if f.startswith('fixed-'):
   assert len(t['reads'])==2 and t['reads'][0]['observation']==t['reads'][1]['observation']and t['reads'][0]['observation']['t']==0
  if f.startswith('scoped-'):
   assert t['status']=='VERIFIED_NARROW_NATIVE_SCIENCE_AND_UI'
   if t.get('raw'):
    s=z.read(d+t['raw']['file']);assert H(s)==t['raw']['sha256']
    v=json.loads(s);assert len(v)==602 and t['raw']['samples']==602
    assert [k[1:] for k in v if k[0]=='replay']==[k[1:]for k in v[1:121]]
    assert [v[i][3]for i in (0,120,240,360,480)]==[1600,786,408,204,100]
  for x in t['images']:
   filename=x.get('file')or x['name'];b=z.read(d+filename);assert H(b)==x['sha256'] and len(b)==x['bytes']
   a=Image.open(io.BytesIO(b));a.load()
   if not filename.endswith('canvas.png'):assert list(a.size)==u.get('viewport',[1729,863]),(a.size,filename)
 u.pop('images',None)
 out['entries'].append({'file':f,'sha256':H(z.read(f)),'q':u})
print(json.dumps(out))
