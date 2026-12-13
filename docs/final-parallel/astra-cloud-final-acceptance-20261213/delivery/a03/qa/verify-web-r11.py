from zipfile import ZipFile
from hashlib import sha256, md5
from collections import defaultdict,Counter
from pathlib import Path
import json,re,sys
def canon(f):
 return re.sub(r'-[A-Za-z0-9_-]{8}(?=\.(?:js|css)$)','-{hash}',f)
def versions(arch,h):
 z=ZipFile(arch);p='products/'+h;d=json.loads(z.read(p+'.json'))
 raw=z.read(p+'.SHA256SUMS')
 assert sha256(raw).hexdigest()==d['manifestSha256']
 b={k:z.read(p+'-dist/'+k) for k in (s.split('  ./',1)[1] for s in raw.decode().splitlines())}
 assert len(b)==d['count'] and all(sha256(b[k]).hexdigest()==s for s,k in (i.split('  ./',1) for i in raw.decode().splitlines()))
 return d,b
def normalize(src,aset):
 names={Path(i).name:canon(Path(i).name) for i in aset if i!=canon(i)}
 return re.sub(r'(?<![-A-Za-z0-9._])[-A-Za-z0-9._]+\.(?:js|css)',lambda m:names.get(m[0],m[0]),src)
def comp(a,b):
 ar,br=a[1],b[1]
 same={k for k in ar if ar.get(k)==br.get(k)}
 changedA={k:normalize(v.decode(),ar) for k,v in ar.items() if k not in same}
 changedB={k:normalize(v.decode(),br) for k,v in br.items() if k not in same}
 ta,tb=Counter((canon(k),v) for k,v in changedA.items()),Counter((canon(k),v) for k,v in changedB.items())
 assert len(same)==474 and len(ar)==len(br)==653 and len(ta&tb)==sum((ta&tb).values())==176
 assert all('꜀'.encode() not in v for k,v in br.items() if k.endswith('.js'))
 mapping={}; norm_b=defaultdict(list);delta={};magnetic=[]
 for name,v in changedB.items():norm_b[(canon(name),v)].append(name)
 for k,v in changedA.items():
  if k=='sw.js':continue
  hits=norm_b[canon(k),v]
  if len(hits)==0:
   assert canon(k) in ['assets/ThreeStage-{hash}.js','assets/index-{hash}.css']
   hits=[n for n in changedB if canon(k)==canon(n) and len(br[n])-len(ar[k])==(259 if n.endswith('.js') else -216)]
   magnetic.append(k)
  assert len(hits)==1 and Path(k).name not in mapping
  mapping[Path(k).name]=Path(hits[0]).name
 assert len(magnetic)==2 and len(mapping)==len(set(mapping.values()))==178
 def rename(t):
  return re.sub(r'(?<![-A-Za-z0-9._])[-A-Za-z0-9._]+\.(?:js|css)',lambda m:mapping.get(m[0],m[0]),t)
 for k,v in ar.items():
  if k=='sw.js' or k in same:continue
  before=rename(v.decode());after=br[rename(k)].decode()
  if before==after: continue
  assert k in magnetic
  if k.endswith('.js'):
   assert 'held-exterior' in after and 'held-exterior' in before and 'confirmFullPaint' in after
   assert 'layoutKey:' in after and 'e10-legend-stack' in after and len(after)==len(before)+259
  else:
   assert 'e10-compact-hero' in before and 'e10-compact-hero' in after and len(after)==len(before)-216
  delta[k]=[sha256(before.encode()).hexdigest(),sha256(after.encode()).hexdigest()]
 def worker(s):
  pat=r'\{url:"[^"]+",revision:(?:null|"[0-9a-f]{32}")\}'
  inventory=re.findall(pat,s)
  assert len(inventory)==612 and len(set(inventory))==611 and Counter(inventory).most_common(1)==[('{url:"icon.svg",revision:"d620fdfc5655c0fb8caa194c580cddd2"}',2)]
  return re.sub(pat,'@',s),sorted(inventory)
 w=rename(ar['sw.js'].decode())
 for k in ['index.html','ai-vault.html','registerSW.js','manifest.webmanifest']:
  if k in ar:w=w.replace(md5(ar[k]).hexdigest(),md5(br[k]).hexdigest())
 x,xx=worker(w);y,yy=worker(br['sw.js'].decode())
 assert len(x)==len(y) and xx==yy
 swdiff=[(j,x[j],y[j]) for j in range(len(x)) if x[j]!=y[j]]
 return dict(before=a[0],after=b[0],identical=len(same),namedReferences=176,changedEntry=magnetic,exactPrecacheMultiset=612,uniqueWorkerURLs=611,workerLocalDifferences=swdiff,rendererHashes=delta,details='The only two affected files are the ThreeStage chunk and the style sheet: E10 projection backdrop, bearing contrast and editor obstacle tracking. Source diff and actual browser checks are mandatory in addition to this packaging comparison.',exactOldToNew=sorted(mapping.items()))
out={}
for h in ['root','pages']:
 a,b=[versions(t,h) for t in sys.argv[1:]]
 out[h]=comp(a,b)
print(json.dumps(out,ensure_ascii=False))