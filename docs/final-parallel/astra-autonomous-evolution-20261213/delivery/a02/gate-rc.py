"""Read-only verification of the exact shipped products and original gate logs. Never execute HTML."""
import sys, json, zipfile, hashlib, gzip, io, re, pathlib
from pathlib import Path
sha=lambda x:hashlib.sha256(x).hexdigest()
folder=Path(sys.argv[1]);pin=json.loads(Path(sys.argv[2]).read_bytes())
root=pin['source'];product=pin['product'];out={'pins':pin,'inspected':{},'native':{},'web':{}}
def archive(name):
    i,size,digest=pin['archives'][name];p=folder/(str(i)+'.zip')
    assert p.stat().st_size==size and sha(p.read_bytes())==digest
    z=zipfile.ZipFile(p);names=z.namelist()
    assert len(names)==len(set(names)) and not z.testzip()
    assert all(not n.startswith('/') and '..' not in n.split('/') for n in names)
    assert z.read('premerge/source.txt').decode().splitlines()==[root,product]
    out['inspected'][name]=len(names)
    return z
def receipt(z,p):
    r=json.loads(z.read(p));assert r['product']==product and r['source']==root;return r
def read(b):return json.loads(b)
z=archive('web')
for host,base in [('root','/'),('pages','/PhysForge/')]:
    r=receipt(z,'products/'+host+'.json');assert r['base']==base
    assert r['entry'].startswith(base+'assets/index-')
    h=z.read('products/'+host+'.SHA256SUMS');assert sha(h)==r['manifestSha256']
    prefix='products/'+host+'-dist/'
    files={p[len(prefix):]:sha(z.read(p))for p in z.namelist() if p.startswith(prefix)}
    assert len(files)==r['count'] and ''.join(files[p]+'  ./'+p+'\n'for p in sorted(files)).encode()==h
    entry=r['entry'][len(base):];raw=z.read(prefix+entry)
    actual=len(gzip.compress(raw,compresslevel=6,mtime=0))
    assert actual<350000 and r['gzip']<350000
    assert all(k in files for k in ('manifest.webmanifest','sw.js','ai-vault.html','index.html'))
    out['web'][host]=dict(entry=r['entry'],nodeGzip=r['gzip'],pythonGzip=actual,files=len(files),manifest=sha(h),entrySha=sha(raw))
allowed=json.loads(Path(sys.argv[3]).read_bytes())
for tag in ('native-0','native-1','native-2','native-3','native-limit','native-fixed'):
    z=archive(tag);native=receipt(z,'products/native.json')['rows']
    exact=set(allowed['parts'][tag]);assert len(native)==len(exact)
    for rec in native:
        key=rec['model']+'/'+rec['preset']
        assert key in exact and rec['file']==key+'.html' and key not in out['native']
        scope=allowed['allow'][key];expected='fixed' if tag=='native-fixed' else 'limit' if tag=='native-limit' else 'whole'
        assert rec['authorization']==scope['scope']
        assert (scope['kind'] if scope['kind'] in {'whole','fixed'} else 'limit')==expected
        b=z.read('products/'+key+'.html')
        assert sha(b)==rec['sha256'] and 0<len(b)==rec['bytes']
        out['native'][key]=[tag,len(b),sha(b)]
assert len(out['native'])==225 and set(out['native'])==set(allowed['allow'])
rigid={k.split('/')[1]:v for k,v in out['native'].items()if k.startswith('builder-mechanics-lab/')}
assert len(rigid)==6 and max(v[1]for v in rigid.values())<2500000
out['B4']={'currentSix':rigid,'historicalTwo':{},'counterpartOnly':True}
old={'elastic-equal-mass':[2499920,'2bd2eca71eae0e88689429a0af13e15f7d7bc2b89d2ffbc6785f3ddf10a1e3c1'],
     'inelastic-collision':[2499921,'64f88b5b4f0f72a3546353d092d144de15557b2c86c68b6e32a5e98aaa0e97f9']}
for k,v in old.items():out['B4']['historicalTwo'][k]={'original':v,'delta':rigid[k][1]-v[0],'identical':rigid[k][2]==v[1]}
z=archive('types');tx=read(z.read('typecheck.json'))
assert tx['priorCanonicalExit']==1 and tx['priorDiagnostics']==3 and tx['protectedMixedTest']=='NOT_RUN'
assert not z.read('scripts.log').strip() and not z.read('scoped-simulations.log').strip()
assert b'apps/web typecheck: Done' in z.read('workspaces.log')
out['typeScope']=tx
allFiles=set()
for tag,book,raw in [('original','p03-closure-static/unit-discovery.json','p03-closure-static/vitest.json'),('current','targeted-index.json','targeted.json')]:
    z=archive(tag);rec=receipt(z,book);assert rec['exit']==0
    tests=read(z.read(raw));assert tests['success'] and tests['numFailedTests']==0
    total=0
    for test in rec['rows']:
        fn=test.get('file',test.get('test'));assert fn not in allFiles
        allFiles.add(fn)
        cases=[t for t in tests['testResults'] if t['name'].endswith('/'+fn) or t['name']==fn]
        assert len(cases)==1 and test.get('discovery',test.get('found'))==1 and test['status']=='passed'
        rows=cases[0]['assertionResults'];assert len(rows)==test['assertions']>0 and all(q['status']=='passed'for q in rows)
        total+=len(rows)
    assert total==tests['numPassedTests'] and len(rec['rows'])==len(tests['testResults'])
    out[tag]={'files':len(rec['rows']),'assertions':total,'index':sha(z.read(book)),'raw':sha(z.read(raw))}
z=archive('content');eng=receipt(z,'p03-engineering/report.json');assert not eng['formal']
for step in eng['commands']:
    log=z.read('p03-engineering/'+step['key']+'.log')
    assert sha(log)==step['sha']
    if step['key']=='canonical-vault-original-43':
        assert step['exit']==1 and b'Expected 43 simulation units, got catalog=42, registry=42.' in log
    else:assert step['exit']==0
v=eng['scopedVault'];assert v['merged']==v['restored']==len(v['assets'])==7 and v['inventory']==42
b=z.read('p03-engineering/authorized-seven-vault.zip');assert sha(b)==v['archiveSHA256'] and len(b)==v['archiveBytes']
vault=zipfile.ZipFile(io.BytesIO(b));assert not vault.testzip()
out['content']={'scenes':len(eng['scenes']),'packs':len(eng['packs']),'scopedVault':v,'members':len(vault.infolist()),'canonicalVault':'RED 43 required, both 42','formal':False}
print(json.dumps(out,ensure_ascii=False,sort_keys=True,indent=1))
