# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()




P='6abab68e1ec1097c286ae7f3dc20a9ce1ddd444b';S='31ac7e7f8a5e93cd3d49ca5b1ba7fdd73fe69871';out={'zip':digest,'reports':{},'summaries':{}}
def get(f):
 b=z.read(f);x=json.loads(b);out['reports'][f]=H(b)
 if 'product' in x: assert x['product']==P
 if 'source' in x: assert x['source']==S
 if 'runner' in x: assert x['runner']==S
 return x
for f in names:
 if f.endswith('unit-discovery.json'):
  g=get(f);l=g['rows'];assert len(l)==g['files']==g['found']==209 and len(set(r['file']for r in l))==209 and sum(r['passing']for r in l)==g['passes']==1224 and all(r['discovery']==1 and r['passing']==r['assertions']>0 and r['status']=='passed'for r in l);v=z.read('p03-closure-static/vitest.json');assert H(v)==g['rawSha256'] and json.loads(v)['numPassedTests']==1224 and json.loads(v)['success'];out['summaries']['static']={k:v for k,v in g.items()if k!='rows'};out['summaries']['historical']=get('p03-closure-static/canonical-status.json');out['summaries']['allowed']=get('p03-closure-static/allowed-status.json')
 elif f.endswith('separate-original-and-current-B4-gates.json'):
  g=get(f);b=g['currentCompanion'];A=b['sameTwo']+b['additionalFour'];assert len(A)==6 and g['immutableHistoricalCanonical']['exit']==1
  for t in A:
   data=z.read(t['file'].removeprefix('artifacts/'));assert len(data)==t['bytes']<2500000 and H(data)==t['sha256']
  out['summaries']['B4']=g
  for k in ['root','pages']:
   d=get('p03-closure-build/'+k+'.json');h=H(z.read('p03-closure-build/'+k+'.SHA256SUMS'));assert h==d['manifestSha256'] and d['gzip']<350000 and d['count']==648;out['summaries'][k]=d
 elif f=='gold/result.json':
  g=get(f);assert len(g['rows'])==4 and set(r['id']for r in g['rows'])=={'E04','E10','B2','B3'}
  out['summaries']['gold']=g;out['pictures']={k:H(z.read(k))for k in names if k.endswith('.png')}
 elif f=='report.json':
  g=get(f);assert len(g['images'])==28 and len(g['rows'])==14
  for t in g['images']:assert H(z.read(t['name']))==t['sha256']
  assert all(x['before']==x['returned'] and x['tested']['candidateClean'] and not x['tested']['anyHorizontalScroll'] and not x['errors']for x in g['rows'])
  out['summaries']['rail']={'W':g['W'],'images':g['images'],'base':g['base'],'rows':[dict(key=t['key'],theme=t['theme'],status=t['status'],tested=t['tested'])for t in g['rows']]}
 elif f.endswith('/report.json')or f.endswith('/vault-report.json')or f.endswith('/second-decode.json'):
  g=get(f)
  if f=='direct/report.json':
   assert g['base']=='188b69b0b8b340859e8ee64a1923f5262a19e2abc2989b7431d22d0a75416668' and len(g['rows'])==8
   for x in g['rows']:
    assert not x.get('errors')and not x.get('failure')and x['afterReset']==x['revisions'][-1]['sol']
   for i in g['images']:assert H(z.read('direct/'+i['name']))==i['sha256']
   out['measured']=[dict(key=x['key'],theme=x['theme'],initial=x['oracle'],revisions=[t['sol']for t in x['revisions']],after=x['afterReset'])for x in g['rows']]
   out['photos']=g['images']
  if f.startswith(('pwa-vault/','p03-benign-presenter')):
   assert len(g['checks'])==(9 if f.startswith('pwa')else 8)and all(t['ok'] for t in g['checks']) and not g['errors']
   out['summaries'][f]={'checks':[t['label']for t in g['checks']]}
  elif f.startswith('recovery-'):
   assert len(g['rows'])==8;out['summaries'][f]=[t['test'] for t in g['rows']]
  elif f.startswith('p03-safe-export/'):
   assert g['status'].startswith('PASS');out['summaries'][f]={k:g[k] for k in ['status','basePrefix','perf','objects']}
  elif f.startswith('byok-audit/'):
   out['summaries'][f]=list(g['checks'])
  elif f.startswith('exports-'):
   assert len(g['rows'])==4
   out['summaries'][f]=[{k:x[k] for k in ['key','held','decoded','unique','status'] if k in x}for x in g['rows']]
   if f.endswith('second-decode.json'):assert all(t['held'] and t['decoded']>0 for t in g['rows'])
out['extras']={n:[len(z.read(n)),list(json.loads(z.read(n)))[:20]]for n in names if n.endswith('.json')and n not in out['reports']};out['n']=len(names)
for k in names:
 if k.endswith('bound-files.txt')or k.endswith('bound.SHA256SUMS'):
  assert H(z.read(k)) in ["1f709544db71d84607a31368cb5bcc7faaca22936f5bf1f7a15f9f0abf132e52","188b69b0b8b340859e8ee64a1923f5262a19e2abc2989b7431d22d0a75416668"]
  out['manifest']=H(z.read(k))
assert out.get('manifest')
print(json.dumps(out))



