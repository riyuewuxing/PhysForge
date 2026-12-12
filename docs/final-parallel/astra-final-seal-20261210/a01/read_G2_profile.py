# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

proof={};pinned={"native":{"dipole-opposite-charges":"5155c976efd911a50373c50911c8584ee607be0d13c864e9af0f80b1752706e6","equal-same-sign-charges":"50e6060c3e208180da2853edb9e7996552457c704eef674e2377ae5420987767"},"manifests":{"root":{"source":"28a94c3bf967ed654a26928864a7fcf38604ff69","product":"trial:7456c4ec552156ac704e38d996dffb6d082347da:cafbc9cffe60dfc8df63a8f6e168a30f0d7d7d3e","base":"/","entry":"/assets/index-h8lCa98Y.js","gzip":349956,"count":648,"manifestSha256":"6c19e19c2abf4a89bef27d75cfd5b3b0e5f651ede02cee6efe59eb5b7fd3105c"},"pages":{"source":"28a94c3bf967ed654a26928864a7fcf38604ff69","product":"trial:7456c4ec552156ac704e38d996dffb6d082347da:cafbc9cffe60dfc8df63a8f6e168a30f0d7d7d3e","base":"/PhysForge/","entry":"/PhysForge/assets/index-Dyheq5Xe.js","gzip":349959,"count":648,"manifestSha256":"2c44c8da49df76292b013d4b98a594b659aeb00392f0b0e3fac50c66f5e782c6"}},"tests":[["direct-manipulation.test.ts",5],["engine.test.ts",13],["live-equipotential.test.ts",5],["native-worksheet.test.ts",9],["oppositeDipolePresentation.test.ts",9],["potentialProfile.test.ts",3]],"diff":"5cf3367958385b93ccf6fdd752f10f65b22c9f439a9fac9f4fe95e9870f2fe61"}
for n in names:
 if not n.endswith('/report.json'):continue
 f=json.loads(z.read(n)); arm=f['arm']; y=arm=='after'
 assert f['source']=='30a356b731aed53b70a93db87c96fb0151654f27' and f['model']=='em-electrostatic-field'
 m=H(z.read(arm+'/manifest.txt'))
 assert f['manifest']==m
 if y: assert f['product']==pinned['manifests']['pages']['product'] and m==pinned['manifests']['pages']['manifestSha256']
 else: assert f['product']=='7456c4ec552156ac704e38d996dffb6d082347da'
 rows=[]
 for r in f['rows']:
  assert r['state']==('PASS' if y else 'OBSERVED_BEFORE') and not r['errors']
  if r['host']=='file':assert r['html']==pinned['native'][r['key']]
  assert len(r['samples'])==len(r['images'])==(3 if y else 2)
  for s,p in zip(r['samples'],r['images']):
   b=z.read(arm+'/'+p['name']);assert H(b)==p['sha256'] and len(b)==p['bytes']
   im=Image.open(io.BytesIO(b));assert im.size==(f['W'],f['H']);im.verify()
   a=s['graph'];x=s['owner']
   assert s['maxSampleError']<1e-8 and a['w']>50 and a['h']>28
   if s['active']:assert s['t']>.1 and s['dataSHA']==r['samples'][1]['dataSHA'] and all(abs(a[k]-r['samples'][1]['graph'][k])<.6 for k in ['x','y','w','h'])
   else:
    assert s['t']==0 and s['hit'] and x
    d=[a['x']-x['x']-x['w'],x['x']-a['x']-a['w'],a['y']-x['y']-x['h'],x['y']-a['y']-a['h']]
    assert abs(s['room']-max(d))<1e-6
    if y:assert max(d)>=3 and s['overlap']==0 and s['editor']['width']>70 and s['editor']['height']>30
   if y:assert all(e[1]>=0 for e in s['chrome'])
   rows.append([r['key'],r['host'],r['theme'],s['layout'],s['active'],s['t'],s['overlap'],s['room'],s['maxSampleError'],s['dataSHA'],p['sha256'],min([t[1] for t in s['chrome']]or[9999])])
 assert len(rows)==(24 if y else 8)
 proof[arm]={'manifest':m,'report':H(z.read(n)),'samples':rows}
assert 'after' in proof
print(json.dumps(proof))
