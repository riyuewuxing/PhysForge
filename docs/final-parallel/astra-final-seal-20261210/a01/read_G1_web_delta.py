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
 thermal={'assets/plugin-D-RKiOkb.js':'assets/plugin-BUHR9slv.js','assets/plugin-p33E3sqf.js':'assets/plugin-DawNTLPI.js'}
 if root=='root-dist/':thermal['assets/plugin-CFiWVrRZ.js']='assets/plugin-C0ug7oyh.js'
 else:thermal['assets/plugin-D6EOFJOP.js']='assets/plugin-D-uk5j0I.js'
 pairs.update(thermal)
 assert len(pairs)==len(set(pairs.values()))
 namesmap={k.split('/')[-1].encode():v.split('/')[-1].encode() for k,v in pairs.items() if k!=v}
 relex=re.compile(b'|'.join(re.escape(k) for k in sorted(namesmap,key=len,reverse=True)))
 changed=[];verified=[];delta=[]
 oldMD=hashlib.md5(original.read(root+"index.html")).hexdigest().encode();newMD=hashlib.md5(z.read(root+"index.html")).hexdigest().encode()
 for old,new in pairs.items():
  s=original.read(root+old);t=z.read(root+new)
  norm=relex.sub(lambda x:namesmap[x.group(0)],s)
  if norm==t:
   verified.append([old,new,a[old],b[new],len(relex.findall(s))]);continue
  if old in thermal:
   assert norm.count(b'position:{x:-2.18,y:.98}')==1 and norm.count(b'id:"md-speed-scale",label:"')==1
   norm=norm.replace(b'position:{x:-2.18,y:.98}',b'position:{x:-1.24,y:.98}')
   norm=norm.replace('id:"md-speed-scale",label:"初始速率倍率 "'.encode(),'id:"md-speed-scale",label:"初速倍率 "'.encode())
   norm=norm.replace(br'id:"md-speed-scale",label:"\u521D\u59CB\u901F\u7387\u500D\u7387 "',br'id:"md-speed-scale",label:"\u521D\u901F\u500D\u7387 "')
   assert norm==t,(old,len(norm),len(t))
   x={'kind':'F02 two literal edits only'}
  elif old=='sw.js':
   assert norm.count(oldMD)==1
   fixed=norm.replace(oldMD,newMD)
   items=rb'\{url:"[^"\n]+",revision:(?:null|"[0-9a-f]{32}")\}'
   before=re.findall(items,fixed);after=re.findall(items,t)
   if root=='pages-dist/':
    assert fixed.count(b'o=a=>e(a,r),n={module:{uri:r},exports:f,require:o}')==fixed.count(b'i.map(a=>n[a]||o(a))')==1
    fixed=fixed.replace(b'o=a=>e(a,r),n={module:{uri:r},exports:f,require:o}',b'o=a=>e(a,r),c={module:{uri:r},exports:f,require:o}').replace(b'i.map(a=>n[a]||o(a))',b'i.map(a=>c[a]||o(a))')
   assert len(before)==607 and len(set(before))==606 and sorted(before)==sorted(after) and re.sub(items,b'#',fixed)==re.sub(items,b'#',t),(len(before),len(after),len(set(before)))
   swOrdering={'members':len(before),'unique':len(set(before)),'duplicatesInBoth':[s.decode()for s,n in collections.Counter(before).items() if n>1],'reordered':sum(a0!=b0 for a0,b0 in zip(before,after)),'memberList':H(b'\n'.join(sorted(before))),'invariantBody':H(re.sub(items,b'#',t))}
   x={'kind':'SW index digest and original member list',**swOrdering}
  else:
   assert old.startswith(('assets/AiCopilotDrawer-','assets/AnalysisLabDrawer-')),old
   assert len(t)==len(norm)
   split=rb'[$a-zA-Z_][$0-9a-zA-Z_]*|[0-9]+|[^$0-9a-zA-Z_]+'
   bs,as_=re.findall(split,norm),re.findall(split,t)
   assert len(bs)==len(as_)
   moved=collections.Counter((x.decode(),y.decode())for x,y in zip(bs,as_) if x!=y)
   assert all(re.fullmatch('[$a-zA-Z_][$0-9a-zA-Z_]*',a)and re.fullmatch('[$a-zA-Z_][$0-9a-zA-Z_]*',b)and len(a)==len(b) for a,b in moved)
   x={'kind':'minified letter differences; not runtime equivalence by itself', 'tokenCount':len(bs),'changes':[list(k)+[v]for k,v in sorted(moved.items())]}
  delta.append(dict(prior=old,current=new,old=a[old],new=b[new],sizes=[len(s),len(t)],**x))
 assert not set(changesA)-set(pairs) and not set(changesB)-set(pairs.values()) and len(delta)==6
 output[root]=dict(manifest=H(''.join(b[k]+'  ./'+k+'\n' for k in sorted(b)).encode()),priorManifest=H(''.join(a[k]+'  ./'+k+'\n' for k in sorted(a)).encode()),entryShared=sum(a[k]==b.get(k) for k in a),normalized=verified,unresolvedA=sorted(set(changesA)-set(pairs.keys())),unresolvedB=sorted(set(changesB)-set(pairs.values())),exceptions=delta)
print(json.dumps(output))
