# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='c01339fa6896f760f6f411cf439459022f59d140';S='f1a3477f5ec784dbd6dcf31d51ffe55f7fead66f';C='9ee9112f84bf332ce8927e5819e55265fc4e57a5'
def read(n):return json.loads(z.read(n))
out={'zip':digest}
if 'extra.json' in names:
 v=read('extra.json');r=read('extra-counts.json');assert v['success'] and r['product']==P and r['runner']==C
 assert len(r['rows'])==len(v['testResults'])==7 and v['numPassedTests']==40==sum(t[1]for t in r['rows'])
 for path,m in r['rows']:
  e=[t for t in v['testResults']if t['name'].endswith(path)]
  assert len(e)==1 and e[0]['status']=='passed' and len(e[0]['assertionResults'])==m>0 and all(a['status']=='passed'for a in e[0]['assertionResults'])
 out['extra']=r
elif 'p03-engineering/report.json'in names:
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
elif 'root-dist/index.html' in names:
 for base in ('root','pages'):
  prefix=base+'-dist/';a={n.removeprefix(prefix):H(z.read(n))for n in names if n.startswith(prefix)and not n.endswith('/')}
  assert len(a)==648;out[base]=H(''.join(a[n]+'  ./'+n+'\n'for n in sorted(a)).encode())
elif 'checked.json'in names:
 g=read('checked.json');assert g['product']==P and g['runner']==S and all(t['matches']for t in g['rows']);out['gates']=g
elif any(t.endswith('.html')for t in names):
 out['html']={k:[len(z.read(k)),H(z.read(k))]for k in names if k.endswith('.html')}
 if 'p03-closure-build/root.json'in names:
  path='p03-closure-build/'
  for s in ('root','pages'):
   g=read(path+s+'.json');assert g['product']==P and g['source']==S and g['count']==648 and g['gzip']<350000 and H(z.read(path+s+'.SHA256SUMS'))==g['manifestSha256'];out[s]=g
  t=read(path+'separate-original-and-current-B4-gates.json');assert t['immutableHistoricalCanonical']['exit']==1 and len(out['html'])==8
  b=read(path+'all-six-b4-size-native.json');assert len(b['rows'])==6
  for r in b['rows']:assert out['html'][r['file'].removeprefix('artifacts/')]==[r['bytes'],r['sha256']] and r['bytes']<2500000
else:raise ValueError('not an engineering or extra discovery receipt')
print(json.dumps(out))
