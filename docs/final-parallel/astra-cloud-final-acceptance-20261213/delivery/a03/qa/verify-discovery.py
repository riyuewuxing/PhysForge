from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
import json,sys
p=Path(sys.argv[1])
get=lambda aid:ZipFile(p/(str(aid)+'.zip'))
A,B,T,C=map(get,[16679169036,16679004077,16678764973,16679319606])
read=lambda z,n:json.loads(z.read(n))
a=read(A,'p03-closure-static/unit-discovery.json');b=read(B,'targeted-index.json');t=read(T,'typecheck.json');c=read(C,'p03-engineering/report.json')
prod='5f720045dc51382fac50f1a1a03026fb56bc3f5d';src='88f0487dd724b85ffcd8bb2c3ff70099b44d39c6'
assert all(d['product']==prod and d['source']==src for d in [a,b,c])
assert a['found']==a['files']==209 and a['exit']==0 and a['passes']==1224 and b['exit']==0
assert len(b['rows'])==16 and all(row['found']==1 and not row['errors'] and row['assertions']>0 for row in b['rows'])
g=[read(A,'p03-closure-static/vitest.json'),read(B,'targeted.json')]
for i,d in enumerate(g):
 assert d['numTotalTests']==d['numPassedTests']==[1224,193][i] and d['success'] and len(d['testResults'])==[209,16][i]
 assert d['numPendingTests']==d['numFailedTests']==d['numTodoTests']==0
names=[[v['name'].split('/PhysForge/PhysForge/')[-1] for v in d['testResults']] for d in g]
assert all(not v.startswith('/') for s in names for v in s)
bad=T.read('isolated-bad.log').decode()
assert not T.read('isolated-good.log') and bad.count('TS2322')==bad.count('error TS')==3
assert len(c['packs'])==5 and len(c['scenes'])==7 and c['formal']==False
assert all(v['exit']==0 for v in c['commands'] if v['key'].startswith('scene-'))
print(json.dumps({'product':prod,'runner':src,'unitCases':[1224,193],'unitFiles':[209,16],'overlaps':sorted(set(names[0])&set(names[1])),'selectedFiles':names,'unitExtension':b['rows'],'scope':t,'diagnosticControl':bad.splitlines(),'content':c},ensure_ascii=False))