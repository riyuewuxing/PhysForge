# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='cff262d6ba498463ff69aa107bc732a9e197fd2e';S='c7f6e2beebe764ec81ecbbe5a3b78dfdfe30c2c9'
expected={"builder-custom-ode-lab/harmonic-undamped":"6178aedc6738f3786158e82f4e7763adc73c6dedfda3f922c16a4eee00f77d97","builder-custom-ode-lab/nonlinear-duffing-expr":"155fbc4ebe1dcd29c2bb3df2aace3a716bb2af2fbd20647296e4fe4ec49d5775","builder-custom-ode-lab/kepler-elliptical-orbit":"ce356314a52f116550ec8016931056b60b24dde7cad9d6bce93fbf93c51e0b72","builder-custom-ode-lab/lagrangian-driven-pendulum":"d882c93f8aaeeb2db971851e82514923a4c3088bfe6a98e4ea052000a493d84b","comp-chaos-normal-coriolis/chaos-double-pendulum":"a4554a04ddf448c2a9e3567b1ae698239c354f7160cbd97184f8fd4b7dcec470","comp-chaos-normal-coriolis/coupled-normal-modes-beat":"3be8380c016a8dc4d58727646b026323675b5d8783be0aabeed4d176b2edf846","comp-chaos-normal-coriolis/coriolis-rotating-disk":"9574e1a73b4f3c4c2036418a76542ff73cdbb7415d6604871039b900e516031c","comp-rigid-rolling-slip/solid-sphere-slip-to-roll":"16cfe1c836b1fc6c458b5e38362f160a8eea41e5b625a00f66ac876cc89e65bd","comp-rigid-rolling-slip/bowling-backspin-return":"b87bbce26cb9d74c3d888a10e8b2cf7bc3118c502dcb93d185c7afe47fc6b184","comp-rigid-rolling-slip/four-rigid-bodies-incline-race":"174da73e90e3cebda4661f07948355cfa4f2cb2d5600c6bc35db84d208b4a9d5","exp-electrical-error-lab/emf-voltmeter-across-source":"ff5723893cb87700243492da449545fd7449a5ff5939a04991bd536e168a1c19","exp-electrical-error-lab/half-bias-rg-bias":"6ccb171da7e8e26ac6ae2d8b2f99af3dbbee799766c85fce397a16d593e593b5","exp-electrical-error-lab/bulb-divider-vs-limit":"dfb5a515b2fdb00951c906993ed5b2b94804ac44d66792e668ae773a088b8afe","exp-electrical-error-lab/caliper-micrometer-drill":"b65204074f90c0f08b57baee20d475f50abbc944f2612f7dd0efc044cf3219df"}
pre='artifacts/premerge/'
M=z.read(pre+'pages.SHA256SUMS');assert H(M)=='998b083c300d3f26b52f93c33283883dbbbaed8c3d1bf6cf2605b40914f2f75d' and len(M.splitlines())==648
assert z.read('evidence/bound-files.txt')==M
d=json.loads(z.read(pre+'exact-two-host-binding.json'))
assert d['product']==P and {r['model']+'/'+r['key']:r['sha256'] for r in d['rows']}==expected and len(d['rows'])==14
release=json.loads(z.read(pre+'exact-selected-build.json'));assert release['source']==P
exitText=z.read(pre+'native-exits.txt').decode()if pre+'native-exits.txt'in names else ''
if exitText:assert all('web=0 file=0'in r for r in exitText.strip().splitlines())
reports={};raw={};png={};native={}
for n in names:
 if n.endswith('.html'):
  b=z.read(n);h=H(b);assert h in expected.values() and 1000<len(b)<2500000
  native[n]=[len(b),h]
 if n.endswith('.png'):
  b=z.read(n);m=Image.open(io.BytesIO(b));assert m.width>=160 and m.height>=90;m.load()
  png[n]=[m.width,m.height,H(b)]
 if not n.endswith('/report.json'):continue
 b=z.read(n);r=json.loads(b);raw[n]=r
 assert not r.get('holds')and not r.get('externalRequests'),n
 if r.get('errors'):
  assert r['source']['githubSha']==S and r['source']['buildSha']==P
  assert all(row['errors']==dict(page=[],console=[],external=[])for row in r['errors']),n
 if r.get('product'):assert r['product']==P,(n,r['product'])
 if r.get('validationSource'):assert r['validationSource']==S
 if r.get('source')and type(r['source'])is str:assert r['source']in (S,P),(n,r['source'])
 reports[n]=dict(sha256=H(b),bytes=len(b),status=r.get('status')or r.get('overallStatus'),keys=list(r),count=len(r.get('rows',[])))
assert reports and png
print(json.dumps(dict(zip=digest,manifest=H(M),named=H(z.read(pre+'exact-two-host-binding.json')),release=release,exitText=exitText,native=native,reports=reports,png=png,raw=raw),ensure_ascii=False,separators=(',',':')))
