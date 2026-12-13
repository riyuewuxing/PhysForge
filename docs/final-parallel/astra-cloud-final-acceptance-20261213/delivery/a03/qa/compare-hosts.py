from zipfile import ZipFile
from hashlib import sha256,md5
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
 return re.sub(r'[-A-Za-z0-9._]+\.(?:js|css)',lambda m:names.get(m[0],m[0]),src)
def comp(a,b):
 ar,br=a[1],b[1]
 assert len(ar)==len(br)==653
 same={k for k in ar if ar.get(k)==br.get(k)}
 def members(ar):
  return {k:normalize(v.decode(),ar) for k,v in ar.items() if k not in same}
 old=members(ar);new=members(br)
 ta,tb=Counter((canon(k),v) for k,v in old.items()),Counter((canon(k),v) for k,v in new.items())
 assert sorted(k for k,v in (ta-tb).keys())==sorted(k for k,v in (tb-ta).keys())==['assets/index-{hash}.js','sw.js']
 # Require a bijection, not just equal file counts after stripping hashes.
 mapping={}; norm_b=defaultdict(list)
 for name,v in new.items():
  norm_b[(canon(name),v)].append(name)
 entry=lambda d:d['entry'][len(d['base']):]
 for k,v in old.items():
  if k=='sw.js' or k==entry(a[0]):continue
  hits=norm_b[canon(k),v]
  assert len(hits)==1 and Path(k).name not in mapping
  mapping[Path(k).name]=Path(hits[0]).name
 mapping[Path(entry(a[0])).name]=Path(entry(b[0])).name
 assert len(mapping)==len(set(mapping.values()))==177
 def rename(t):
  return re.sub(r'[-A-Za-z0-9._]+\.(?:js|css)',lambda m:mapping.get(m[0],m[0]),t)
 for k,v in ar.items():
  if k==entry(a[0]) or k=='sw.js' or k in same:continue
  assert rename(v.decode())==br[rename(k)].decode(),k
 ex=rename(ar[entry(a[0])].decode())
 def change(m):
  return 'label:T.jsxs(T.Fragment,{children:["'+m[1]+'",T.jsx("sub",{children:"C"})]})'
 ex,n=re.subn(r'label:"([^"]{2,10})꜀"',change,ex)
 v=br[entry(b[0])].decode()
 assert n==5 and len(ex)==len(v)
 renamePositions=[(i,ex[i],v[i]) for i in range(len(v)) if ex[i]!=v[i]]
 ren={'C':'E','T':'C','A':'T','E':'A'}
 singles=[(i,f,t) for i,f,t in renamePositions if not re.match('[A-Za-z0-9_$]',v[i-1]) and not re.match('[A-Za-z0-9_$]',v[i+1]) and ren.get(f)==t]
 if len(singles)!=len(renamePositions):
  print(len(renamePositions),len(singles));print([(ex[i-7:i+10],v[i-7:i+10]) for i,f,t in renamePositions if (i,f,t) not in singles][:6])
 assert len(singles)==len(renamePositions)
 lex=Counter(f+'>'+t for i,f,t in singles)
 w=rename(ar['sw.js'].decode())
 for k in ['index.html','ai-vault.html','registerSW.js','manifest.webmanifest']:
  if k in ar:
   w=w.replace(md5(ar[k]).hexdigest(),md5(br[k]).hexdigest())
 def worker(s):
  pat=r'\{url:"[^"]+",revision:(?:null|"[0-9a-f]{32}")\}'
  inventory=re.findall(pat,s)
  assert len(inventory)==612 and len(set(inventory))==611 and Counter(inventory).most_common(1)==[('{url:"icon.svg",revision:"d620fdfc5655c0fb8caa194c580cddd2"}',2)]
  return re.sub(pat,'@',s),sorted(inventory)
 x,xx=worker(w);y,yy=worker(br['sw.js'].decode())
 if a[0]['base']=='/PhysForge/':
  x=x.replace(',c={module:{uri:r},exports:f,require:o}',',n={module:{uri:r},exports:f,require:o}').replace('i.map(a=>c[a]||o(a))','i.map(a=>n[a]||o(a))')
 assert x==y and xx==yy
 return dict(before=a[0],after=b[0],identical=len(same),namedReferences=sum((ta&tb).values()),workerRevisions=1,workerLocalRename=('c>n' if a[0]['base']=='/PhysForge/' else None),exactPrecacheMultiset=612,uniqueWorkerURLs=611,main=1,capacitorLabels=n,singleIdentifierByteDifferences=dict(lex),exactOldToNew=sorted(mapping.items()))
out={}
for h in ['root','pages']:
 a,b=[versions(t,h) for t in sys.argv[1:]]
 out[h]=comp(a,b)
print(json.dumps(out,ensure_ascii=False))
