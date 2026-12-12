# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
manifest=H(z.read('evidence/bound-files.txt'));assert manifest=='f92f4eacb400afebf1ac1d2865de22756065adb224329ce39a577f81104747e9'
D=json.loads(z.read("artifacts/premerge/bound-five.json"));assert D['product']=='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d' and len(D['rows'])==5
sha={r['file']:r['sha256']for r in D['rows']}
assert sha=={"harmonic-undamped.html":"3c7368f71dd8f78d42e0dd4056e1fece92beb5eaa725e434ea2da3b792bbefd4","kepler-elliptical-orbit.html":"e49eaffbd45ec0ec03577f7ba2c2f43e777c58e437f3a805821bd6bed2d3b54e","lagrangian-driven-pendulum.html":"e8a28f9ca66ae7fe59b4628fa664408a5e992264691045455d4f52e223d66479","nonlinear-duffing-expr.html":"41048c0b37aabb6531352ce51bdafbbae0d3fb658c65fbf05e42909fdd735669","coupled-normal-modes-beat.html":"3be8380c016a8dc4d58727646b026323675b5d8783be0aabeed4d176b2edf846"}
assert json.loads(z.read("artifacts/premerge/exact-selected-build.json"))['source']==D['product']
reports={};raw={};png={};native={}
for n in names:
 if n.endswith('.html'):
  b=z.read(n);h=H(b);assert h==sha[n.split('/')[-1]] and 1000<len(b)<2500000
  native[n]=[len(b),h]
 if n.endswith('.png'):
  b=z.read(n);m=Image.open(io.BytesIO(b));m.load();assert m.width>=140 and m.height>=90
  png[n]=[m.width,m.height,H(b)]
 if not n.endswith('/report.json'):continue
 b=z.read(n);r=json.loads(b);raw[n]=r
 assert not r.get('errors')and not r.get('holds')and not r.get('failure'),n
 if r.get('product'):assert r['product']==D['product'],n
 if r.get('source')and type(r['source'])is str:assert r['source']=='60f424ab5d73354b5e06c6d1ed5e4b4636947305',(n,r['source'])
 reports[n]=dict(sha256=H(b),bytes=len(b),status=r.get('status')or r.get('overallStatus'),count=len(r.get('rows',[])))
assert reports and png
print(json.dumps(dict(zip=digest,manifest=manifest,product=D['product'],native=native,reports=reports,png=png,raw=raw),ensure_ascii=False,separators=(',',':')))
