# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

bo=open(sys.argv[3],'rb').read();assert 'sha256:'+H(bo)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(bo))
original=zo
def hm(q,b):
 return {n[len(b):]:H(q.read(n)) for n in q.namelist() if n.startswith(b) and not n.endswith('/')}
output={}
for root in ['root-dist/','pages-dist/']:
 a,b=hm(original,root),hm(z,root);assert len(a)==len(b)==648
 changesA=[k for k in a if b.get(k)!=a[k]];changesB=[k for k in b if a.get(k)!=b[k]]
 def mask(t):return re.sub(rb'-[\w\-]{8}[.](js|css)\b',rb'-HASHTAG.\1',t)
 normA={k:H(mask(original.read(root+k)))for k in changesA};normB={k:H(mask(z.read(root+k)))for k in changesB}
 pairs={}
 for k in changesA:
  candidates=[v for v in changesB if mask(k.encode())==mask(v.encode())]
  if len(candidates)>1:
   candidates=[v for v in candidates if normB[v]==normA[k]]
  if len(candidates)==1:pairs[k]=candidates[0]
 oldmissing=set(changesA)-set(pairs.keys());newmissing=set(changesB)-set(pairs.values())
 for k in sorted(oldmissing):
  candidates=[v for v in newmissing if mask(k.encode())==mask(v.encode())]
  if len(candidates)==1:pairs[k]=candidates[0]
 assert len(pairs)==len(set(pairs.values()))
 entry=re.search(rb'/(assets/index-[\w\-]{8}\.js)"',original.read(root+'index.html'))[1].decode()
 def ids(content):
  return list(dict.fromkeys(p.decode()for p in re.findall(rb'(?:assets/|\./)(plugin-[\w\-]{8}\.js)',content)))
 i1=ids(original.read(root+entry));i2=ids(z.read(root+pairs[entry]))
 matches=[[x,y] for x,y in zip(i1,i2)if pairs.get('assets/'+x,'assets/'+x)=='assets/'+y]
 missing=[('assets/'+x,'assets/'+y) for x,y in zip(i1,i2) if 'assets/'+x in oldmissing and 'assets/'+y in newmissing]
 for x,y in missing:pairs[x]=y
 keys=('kinetic-md-300-maxwell','dipole-opposite-charges','finite-solenoid-3d','standing-wave-nodes','bohr-balmer-ensemble-vs-single')
 def group(byts):return tuple(k for k in keys if k.encode() in byts)
 old=set(changesA)-set(pairs.keys());new=set(changesB)-set(pairs.values())
 for signature in keys:
  l=sorted((k for k in old if signature in group(original.read(root+k))),key=lambda k:len(original.read(root+k)))
  r=sorted((k for k in new if signature in group(z.read(root+k))),key=lambda k:len(z.read(root+k)))
  assert len(l)==len(r),(signature,l,r)
  for f,g in zip(l,r):pairs[f]=g
 assert set(changesA)==set(pairs)and set(changesB)==set(pairs.values())
 namesmap={k.split('/')[-1].encode():v.split('/')[-1].encode() for k,v in pairs.items() if k!=v}
 relex=re.compile(b'|'.join(re.escape(k) for k in sorted(namesmap,key=len,reverse=True)))
 def before(k):return relex.sub(lambda x:namesmap[x.group(0)],original.read(root+k))
 entry=re.search(rb'src="[^" ]*?/(assets/index-[\w\-]{8}\.js)"',original.read(root+'index.html'))[1].decode()
 xx=before(entry);yy=z.read(root+pairs[entry])

 res={'same':sum(1 for k in a if b.get(k)==a[k]),'renamed':[],'changed':[],'others':[]}
 for k,v in pairs.items():
  old=before(k);new=z.read(root+v)
  if old==new:res['renamed'].append([k,v,a[k],b[v]]);continue
  res['changed'].append([k,v,a[k],b[v]])
  def inspect(a,b):
   assert len(a)==len(b)
   diff=[i for i,(u,v)in enumerate(zip(a,b))if u!=v]
   consecutive=[]
   for i in diff:
    if not consecutive or i>consecutive[-1][1]+6:consecutive.append([i,i])
    else:consecutive[-1][1]=i
   return [len(diff),len(consecutive),[[i,a[max(0,i-26):j+28].decode(errors='replace'),b[max(0,i-26):j+28].decode(errors='replace')]for i,j in consecutive]]
  if 'AiCopilotDrawer' in k:
   res['lazyChanges']=inspect(old,new)
   changed=[(u,v)for u,v in zip(old,new)if u!=v]
   res['lazyAlphabet']={str((chr(l),chr(r))):s for(l,r),s in collections.Counter(changed).items()}
   assert len(changed)==24 and set(changed)=={(88,90),(90,88)}
  if k!='sw.js':
   res.setdefault('material',[]).append([k,v,len(old),len(new),group(old),group(new)])
   continue
  assert k=='sw.js'
  def swcheck(bundle):
   seen={}
   def check(m):
    path=m[1].decode().removeprefix('/PhysForge/').lstrip('/')
    md5=m[2].decode()
    assert hashlib.md5(bundle.read(root+path)).hexdigest()==md5,path
    seen[path]=md5
    return m[0].replace(m[2],b'REVISION')
   c=re.sub(rb'url:"([^"]+)",revision:"([a-f0-9]{32})"',check,bundle.read(root+'sw.js'))
   assert 'index.html'in seen
   return c,seen
  so,ro=swcheck(original);sn,rn=swcheck(z)
  def swpairs(body):
   pat=rb'\{url:"([^"]+)",revision:(?:"REVISION"|null)\}'
   p=re.findall(pat,body);assert len(p)>600
   return p,re.sub(pat,b'{URL}',body)
  a1,shell1=swpairs(relex.sub(lambda x:namesmap[x.group(0)],so))
  a2,shell2=swpairs(sn)
  i=next((i for i,(x,y) in enumerate(zip(shell1,shell2))if x!=y),len(shell1))
  res['swChanges']=inspect(shell1,shell2)
  # Keep the byte-level mismatch on the Pages service worker. Require the
  # *exact* local binding change, not arbitrary identifier normalization.
  assert sorted(a1)==sorted(a2)
  if root=='pages-dist/':
   assert len(shell1)==len(shell2)==4439
   assert [i for i,(a0,b0) in enumerate(zip(shell1,shell2)) if a0!=b0]==[472,537]
   assert shell1.count(b',n={module:{uri:r},exports:f,')==shell1.count(b'i.map(a=>n[a]||o(a))')==1
   assert shell1.replace(b',n={module:{uri:r},exports:f,',b',c={module:{uri:r},exports:f,').replace(b'i.map(a=>n[a]||o(a))',b'i.map(a=>c[a]||o(a))')==shell2
   res['localWorkerBinding']=[shell1[370:610].decode(),shell2[370:610].decode()]
  else:assert shell1==shell2
  res['precache']={'entries':len(a2),'unique':len(set(a2)),'changedPositions':sum(k!=v for k,v in zip(a1,a2)),'md5VerifiedOld':len(ro),'md5VerifiedNew':len(rn),'samePostUrlMultiset':True,'sameWorkerShell':shell1==shell2,'preciseAliasCheck':True}
  res["inspect"]=[sorted(a1)==sorted(a2),shell1==shell2,str(collections.Counter(a1)-collections.Counter(a2)),str(collections.Counter(a2)-collections.Counter(a1)),shell1[i-88:i+95].decode(errors='replace'),shell2[i-88:i+95].decode(errors='replace'),len(shell1),len(shell2)]

  res['verifiedSW']={k:[ro.get(k),rn.get(k)]for k in sorted(set(ro)|set(rn)) if ro.get(k)!=rn.get(k)}
  i=next((idx for idx,(t,s) in enumerate(zip(old,new)) if t!=s),min(len(old),len(new)))
  res['others'].append([k,v,len(old),len(new),i,old[max(0,i-20):i+30].decode(errors='replace'),new[max(0,i-20):i+30].decode(errors='replace')])
 assert res['same']==474 and len(res['renamed'])==172 and len(res['changed'])==2
 assert len(res['material'])==1 and res['material'][0][0].startswith('assets/ExportStudioDrawer-')
 assert res['material'][0][2:4]==[35028,38669]
 assert (res['precache']['entries'],res['precache']['unique'])==(607,606)
 assert res['precache']['md5VerifiedOld']==res['precache']['md5VerifiedNew']==295
 output[root]=res
print(json.dumps(output))

