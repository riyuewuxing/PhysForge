# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
old=open(sys.argv[3],'rb').read()
assert 'sha256:'+H(old)==sys.argv[4]
original=zipfile.ZipFile(io.BytesIO(old))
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
 namesmap={k.split('/')[-1].encode():v.split('/')[-1].encode() for k,v in pairs.items() if k!=v}
 relex=re.compile(b'|'.join(re.escape(k) for k in sorted(namesmap,key=len,reverse=True)))
 changed=[];verified=[]
 def pair(old):
  bef=original.read(root+old);aft=z.read(root+pairs[old])
  return relex.sub(lambda h:namesmap[h.group(0)],bef),aft
 entry=next(n for n in pairs if pairs[n] in ('assets/index-CMqX7VoM.js','assets/index-CU198bnZ.js'))
 oldIndex,newIndex=pair(entry)
 def exports(q):
  head,tail=q.rsplit(b'export{',1)
  body,trail=tail.split(b'}',1)
  fields=body.decode().split(',')
  out={}
  for item in fields:
   name,_,alias=item.partition(' as ')
   assert (alias or name) not in out
   out[alias or name]=name
  assert len(out)==len(set(out.values()))
  return head,trail,out
 pi,pt,pr=exports(oldIndex);ni,nt,nr=exports(newIndex)
 assert pi==ni and pt==nt and set(pr.values())<set(nr.values()) and len(pr)+1==len(nr),(len(pr),len(nr),len(pi),len(ni),len(pt),len(nt),H(pi)==H(ni),pt==nt,sorted(set(pr.values())-set(nr.values()))[:5],sorted(set(nr.values())-set(pr.values()))[:5],pt[:30],nt[:30])
 emitted={v:k for k,v in nr.items()}
 rename={k:emitted[v]for k,v in pr.items()if emitted[v]!=k}
 newBindings={k:v for k,v in nr.items()if v not in pr.values()}
 assert len(newBindings)==1
 aliasConsumers=[];seen=set()
 oldMD=hashlib.md5(original.read(root+'index.html')).hexdigest().encode()
 newMD=hashlib.md5(z.read(root+'index.html')).hexdigest().encode()
 for old,new in pairs.items():
  s=original.read(root+old);t=z.read(root+new)
  norm=relex.sub(lambda x:namesmap[x.group(0)],s)
  if norm==t:
   verified.append([old,new,a[old],b[new],len(relex.findall(s))]);continue
  if old=='sw.js':
   assert norm.count(oldMD)==1
   fixed=norm.replace(oldMD,newMD)
   items=rb'\{url:"[^"\n]+",revision:(?:null|"[0-9a-f]{32}")\}'
   before=re.findall(items,fixed);after=re.findall(items,t)
   if root=='pages-dist/':
    assert fixed.count(b'o=a=>e(a,r),c={module:{uri:r},exports:f,require:o}')==fixed.count(b'i.map(a=>c[a]||o(a))')==1
    fixed=fixed.replace(b'o=a=>e(a,r),c={module:{uri:r},exports:f,require:o}',b'o=a=>e(a,r),n={module:{uri:r},exports:f,require:o}').replace(b'i.map(a=>c[a]||o(a))',b'i.map(a=>n[a]||o(a))')
   assert len(before)==607 and len(set(before))==606 and sorted(before)==sorted(after) and re.sub(items,b'#',fixed)==re.sub(items,b'#',t),(len(before),len(after),len(set(before)))
   swOrdering={'members':len(before),'unique':len(set(before)),'duplicatesInBoth':[s.decode()for s,n in collections.Counter(before).items() if n>1],'reordered':sum(a0!=b0 for a0,b0 in zip(before,after)),'memberList':H(b'\n'.join(sorted(before))),'invariantBody':H(re.sub(items,b'#',t))}
  elif old==entry:pass
  elif old.startswith('assets/ExportStudioDrawer-'):
   assert b'btn-recording-oil-transport'in t and b'btn-recording-oil-transport'not in norm
   assert ('bf as 'in t.decode()) and set(newBindings)=={'bf'}
  else:
   used={}
   def rbind(m):
    arr=m[1].decode().split(',')
    for i,name in enumerate(arr):
     exported,sep,local=name.partition(' as ')
     if exported in rename:
      assert sep
      arr[i]=rename[exported]+sep+local
      used[exported]=[rename[exported],pr[exported],local]
    return b'import{'+','.join(arr).encode()+b'}from"'+m[2]+b'"'
   fixed=re.sub(rb'import\{([^{}]+)\}from"(\./index-[\w-]{8}[.]js)"',rbind,norm)
   locals={}
   if old.startswith('assets/CommandPalette-') and fixed!=t:
    diff=[i for i,(x,y) in enumerate(zip(fixed,t))if x!=y]
    # Do not treat the q=CBLv physics legend as a JS identifier. The guard below requires the whole normalized body to match.
    locals={'Je':'qe','qe':'Je','Jt':'qt','qt':'Jt','J':'q','q':'J'}
    fixed=re.sub(rb'(?<![$\w.])(Je|qe|Jt|qt|J|q)(?![$\w]|=CBLv)',lambda x:locals[x[0].decode()].encode(),fixed)
    if fixed!=t:
     d0=[i for i,(x,y) in enumerate(zip(fixed,t))if x!=y]
     raise AssertionError((len(diff),len(d0),[(fixed[i-6:i+6],t[i-6:i+6])for i in d0[:6]]))
   assert fixed==t and used,(old,len(fixed),len(t),str(used))
   aliasConsumers.append({'source':old,'actual':new,'renamed':used,'alphaSwap':locals,'bytesAfterLink':H(fixed)});seen|=set(used)
  cc=next((i for i,(f,g) in enumerate(zip(norm,t)) if f!=g),len(norm))
  changed.append(dict(prior=old,current=new,old=a[old],new=b[new],sizes=[len(s),len(t)],delta=[u[max(cc-30,0):cc+100].decode(errors='ignore')for u in [norm,t]]))
 output[root]=dict(entryBody=H(pi),entryTrail=H(pt),previousExportCount=len(pr),currentExportCount=len(nr),rename=rename,checked=aliasConsumers,onlyAdditionalPublicBinding=newBindings,retainedNonDrawer=sorted(seen),swOrdering=swOrdering,swMD5=[oldMD.decode(),newMD.decode()],manifest=H(''.join(b[k]+'  ./'+k+'\n' for k in sorted(b)).encode()),priorManifest=H(''.join(a[k]+'  ./'+k+'\n' for k in sorted(a)).encode()),entryShared=sum(a[k]==b.get(k) for k in a),normalized=verified,unresolvedA=sorted(set(changesA)-set(pairs.keys())),unresolvedB=sorted(set(changesB)-set(pairs.values())),stillDifferent=changed)
print(json.dumps(output))
