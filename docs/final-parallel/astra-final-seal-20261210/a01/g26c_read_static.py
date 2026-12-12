# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()


P='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b';S='6fd24efae6eb697090b086b26d646001cc75fb1a'
def read(n):return json.loads(z.read(n))
out={'zip':digest}
if 'p03-engineering/report.json'in names:
 g=read('p03-engineering/report.json');v=g['scopedVault'];assert g['product']==P and len(g['scenes'])==7 and len(g['packs'])==5
 assert v['inventory']==42 and v['merged']==v['restored']==7;assert H(z.read('p03-engineering/authorized-seven-vault.zip'))==v['archiveSHA256']
 assert [c['exit']for c in g['commands']]==[0]*8+[1] and g['commands'][-1]['key']=='canonical-vault-original-43'
 out['contracts']=g
elif 'p03-closure-static/unit-discovery.json'in names:
 g=read('p03-closure-static/unit-discovery.json');raw=z.read('p03-closure-static/vitest.json');assert H(raw)==g['rawSha256']
 rows=g['rows'];v=json.loads(raw);assert g['product']==P and g['source']==S and g['exit']==0
 assert len({x['file']for x in rows})==len(rows)==len(v['testResults'])==209==g['found'] and v['numPassedTests']==1224==g['passes']
 for r in rows:
  f=[t for t in v['testResults']if t['name'].endswith(r['file'])]
  assert r['discovery']==len(f)==1 and r['assertions']==r['passing']==len(f[0]['assertionResults'])>0 and all(a['status']=='passed'for a in f[0]['assertionResults'])
 assert read('p03-closure-static/allowed-status.json')['allowedTypecheck']=='PASS'
 q=read('p03-closure-static/canonical-status.json');assert q['priorExit']==1 and q['priorDiagnostics']==3
 out.update(static=g,canonical=q)
else:raise ValueError('expected G14 static or physics contracts')
print(json.dumps(out))


