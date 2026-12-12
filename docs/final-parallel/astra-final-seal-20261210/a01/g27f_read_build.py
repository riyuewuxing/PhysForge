# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

P='a470090f35bae03489b31b2710eb833c3225fd22';S='37505f2e1e1f9764b7c2a70ed930f0c679bc1d94'
base='p03-closure-build/'
def read(n):return z.read(base+n)
def js(n):return json.loads(read(n+'.json'))
controls=js('separate-original-and-current-B4-gates')
assert controls['product']==P and controls['source']==S and controls['immutableHistoricalCanonical']['exit']==1 and b'pin changed' in read('canonical-B4-diagnostic.txt')
u=controls['currentCompanion'];assert len(u['sameTwo'])==2 and len(u['additionalFour'])==4
for f in u['sameTwo']+u['additionalFour']:
 b=z.read(f['file'].removeprefix('artifacts/'));assert H(b)==f['sha256']and len(b)==f['bytes']<2500000
manifests={m:js(m)for m in ['root','pages']};pins={"deflection-capacitor-tube":["f8ddf64069077d15722eb61acb3f418520433893d77a812db69155445c44f6da","1ac89fe3f934dc2ebb75635e95a488833b9eafec1441cebdcac66df497e4711f",2212881],"deflection-negative-charge":["a40752c762955aa9d4cb865653cdef090ae3f275eca92d13f78ed5b53632610d","239f59e21f7e96342c335d3765e80e46379478347a89f7619ffbd282b0d66020",2212882],"deflection-neutral":["1702daae8d327e189c69fb98e08a9bc9722e445ff056c8e63275a08d6216c1f6","0401b2404311af198c1ed7130d536e23588c1158c6ae96bc4fd0cc7a5451d2b9",2212874],"deflection-plate-contact":["98f45f5e60f3292ba6640f1b5959e0d14effd0c31e32c8cd7945370ea5365e82","d0d768bbbed55af55d97cba3480717a9f348226020366a4c22cd90ee013b2032",2212880],"dipole-opposite-charges":["4cc7ed2bbf8433cc8994c046c2e0ce6d391c4b308b01f4928469cdf42ee67fe3","a459350be4f6dd59b001333a0431cbbf588763c981cfc4a260da98a4f94dcea1",2212879],"equal-same-sign-charges":["11d2395e31705e28a90d20f3156312926b6e85a2b0c0f4733d5d05d0a1f38076","e62f861175f03a1e5ce31d36993b286d0e789f60d51a8a6f7c5456c3a8d78132",2212879],"uniform-reordered-potential":["901f72c44714a018f2291ebfff67ad6794f2bae03cae94a60cbf99a564e9207e","ab07a98fefeb5faa935d08428113e65cf183bea1e945590da6ac84056c5ace6b",2212883],"uniform-three-point-trisection":["ff59dfdefd5f2948006b98740b735f3905920b1954971f98ba6fec42420a88dd","c2c2b4ef5447f1041e317e1022b673b5a4f287c29e88adcf845488cfde49e258",2212886],"uniform-equal-potential":["ece71f7f68a713158e516a0b310c21c30160838047b15726f5162deb3425e764","901bd0c2fc5af21195b85215712a03b677e6ab9aa4ed96efcd3fe67beeb638fd",2212879]}
for m,v in manifests.items():
 assert v['product']==P and v['source']==S and v['count']==648 and v['gzip']<350000
 assert v['manifestSha256']==H(read(m+'.SHA256SUMS'))=={"root":"37a976cf26ddad55a6b6adeefc657fc9da1d2957bceca31e59b2e7f52f27c3ed","pages":"33cb858505063c0c9d2339054bf4d1f59cdb27a9471078b40e5229eb95fb0dbc"}[m]
native={}
for line in read('native.SHA256SUMS').decode().strip().splitlines():
 h,f=line.split('  ');k=f.split('--')[-1].removesuffix('.html');data=read('offline/'+f)
 assert H(data)==h==pins[k][1] and len(data)==pins[k][2]<2500000 and k not in native
 native[k]=h
assert len(native)==len(pins)==9
anchors=read('singlefiles.sha256').decode();assert anchors=="fca5fa629fa2b4529edde5414a2698f9960d1e5b40a48ac195c6eccf69c58336  b2-divider-candidate.html\na3c172f3618c67ea0324307b35898563456dd1c4da45c6d20aa2e3d8dccf210a  em-3d-magnetic-fields--finite-solenoid-3d.html\n"
for t in anchors.strip().splitlines():
 h,f=t.split('  ');assert H(read(f))==h and len(read(f))<2500000
e=js('electric');assert e['success']and len(e['testResults'])==6 and e['numPassedTests']==44
tests=[]
for f in e['testResults']:
 a=f['assertionResults'];assert a and all(y['status']=='passed'for y in a)
 tests.append([f['name'].split('/')[-1],len(a)])
assert sorted(tests)==sorted([["direct-manipulation.test.ts",5],["engine.test.ts",13],["live-equipotential.test.ts",5],["native-worksheet.test.ts",9],["oppositeDipolePresentation.test.ts",9],["potentialProfile.test.ts",3]])
diff=H(z.read(next(n for n in names if n.endswith('fixture-only-registry.diff'))));assert diff=='9a087dfa5904360f568b59eda66e0591e55b1d6a04f2210e27e7340cf0c1778f'
full={"simulations/builder-custom-ode-lab/controlGrid.test.ts":1,"simulations/builder-custom-ode-lab/direct-manipulation.test.ts":5,"simulations/builder-custom-ode-lab/engine.test.ts":13,"simulations/builder-custom-ode-lab/framing.test.ts":3,"simulations/builder-custom-ode-lab/q04-final-visual.test.ts":2,"simulations/comp-rigid-rolling-slip/direct-manipulation.test.ts":7,"simulations/comp-rigid-rolling-slip/engine.test.ts":22,"simulations/comp-rigid-rolling-slip/geometry.test.ts":5,"simulations/comp-chaos-normal-coriolis/direct-manipulation.test.ts":4,"simulations/comp-chaos-normal-coriolis/engine.test.ts":22,"simulations/comp-chaos-normal-coriolis/normalModesClassroomShelf.test.ts":3,"simulations/comp-chaos-normal-coriolis/q04-final-visual.test.ts":4,"simulations/em-electrostatic-field/direct-manipulation.test.ts":5,"simulations/em-electrostatic-field/engine.test.ts":13,"simulations/em-electrostatic-field/live-equipotential.test.ts":5,"simulations/em-electrostatic-field/native-worksheet.test.ts":9,"simulations/em-electrostatic-field/oppositeDipolePresentation.test.ts":9,"simulations/em-electrostatic-field/potentialProfile.test.ts":3,"simulations/thermo-cycles-kinetic-md/classroomLabels.test.ts":8,"simulations/thermo-cycles-kinetic-md/directManipulation.test.ts":4,"simulations/thermo-cycles-kinetic-md/engine.test.ts":18,"simulations/thermo-cycles-kinetic-md/native-grid.test.ts":3,"simulations/thermo-cycles-kinetic-md/q04-final-visual.test.ts":17}
owners=js('owners');assert owners['success'] and len(owners['testResults'])==17 and owners['numPassedTests']==141
ownerSet={}
for x in (e,owners):
 for f in x['testResults']:
  k=f['name'].split('/PhysForge/PhysForge/')[1];assert k not in ownerSet
  assert f['status']=='passed'and all(t['status']=='passed'for t in f['assertionResults'])
  ownerSet[k]=len(f['assertionResults'])
assert ownerSet==full and len(ownerSet)==23 and sum(ownerSet.values())==185
pinsB5="3c7368f71dd8f78d42e0dd4056e1fece92beb5eaa725e434ea2da3b792bbefd4  harmonic-undamped.html\ne49eaffbd45ec0ec03577f7ba2c2f43e777c58e437f3a805821bd6bed2d3b54e  kepler-elliptical-orbit.html\ne8a28f9ca66ae7fe59b4628fa664408a5e992264691045455d4f52e223d66479  lagrangian-driven-pendulum.html\n41048c0b37aabb6531352ce51bdafbbae0d3fb658c65fbf05e42909fdd735669  nonlinear-duffing-expr.html\n"
assert read('b5.SHA256SUMS').decode()==pinsB5
b5={}
for row in pinsB5.strip().splitlines():
 h,f=row.split('  ');b=read('native/'+f)
 assert H(b)==h and 1000<len(b)<2500000
 b5[f]=[h,len(b)]
assert len(b5)==4
school={}
pinsSchool="5eb62df001d13e2b131ae27c8bf010055d530c1a5432b5c9fa5b573d9e0ef75e  bohr-balmer-ensemble-vs-single.html\n92f426f0ee240fa25c880dc7f9c63a0a623cefacf24b4d2072caa6b45110b856  bohr-photon-vs-electron-excitation.html\ne825ab6275d0186e893b603226cf67d50e0a8a26a15aef6919e5b7ba8f2f82b9  crt-no-acceleration.html\n1049347c3e1d00aa2a0d8644a157ff8a5897feb780fe67d34c171817d744bbb3  crt-plate-contact.html\n1388a0909ad1e7a5cedb967a16dee573cb59f122630727cc0ebd6e60379ae35d  crt-screen-miss.html\ncd109edce7ac14d0d879d79f778b341ca9043f12e8c70c270d62fbd39a551dd2  flowmeter-open-circuit.html\n02478e24b258b88681883c578c1ff10e463a8ee4cd3e1781468a42bea851df1a  half-life-mc-ensemble.html\n95856b3deaf527281bfc6e6176996ae78b70880e678bd5366d6add2132f18cd7  hall-electron-vs-hole.html\n7f040819f25a73599372fa2f28e4180e5d4ba30ca2e877c83972ecae5cc2f33b  minkowski-lorentz-twins.html\ndff4fbf73339b554876472f2caf0e8e6ee7a9bed857385e4f7acb2ac485843d2  mirror-trapped-bounce.html\nb6aa16295b077479f2c87da36b7267717411cf5cf049f510ce1911866a9f7236  misconception-lorentz-work.html\n"
assert read('school.SHA256SUMS').decode()==pinsSchool
for line in pinsSchool.strip().splitlines():
 h,f=line.split('  ');b=read('school/'+f)
 assert H(b)==h and 1000<len(b)<2500000
 model={"bohr-balmer-ensemble-vs-single.html":"modern-rutherford-bohr","bohr-photon-vs-electron-excitation.html":"modern-rutherford-bohr","crt-no-acceleration.html":"em-ac-field-oscilloscope","crt-plate-contact.html":"em-ac-field-oscilloscope","crt-screen-miss.html":"em-ac-field-oscilloscope","flowmeter-open-circuit.html":"stse-em-devices-suite","half-life-mc-ensemble.html":"modern-nuclear-recoil-decay","hall-electron-vs-hole.html":"stse-em-devices-suite","minkowski-lorentz-twins.html":"comp-relativity-quantum-tunneling","mirror-trapped-bounce.html":"stse-tokamak-magnetic-mirror","misconception-lorentz-work.html":"builder-composite-em-field"}[f]
 school[model+'/'+f[:-5]]=dict(sha=h,bytes=len(b))
assert len(school)==11
print(json.dumps(dict(school=school,b5=b5,owners=ownerSet,native=native,controls=controls,anchors=anchors,manifests=manifests,tests=tests,diff=diff,zip=digest)))

