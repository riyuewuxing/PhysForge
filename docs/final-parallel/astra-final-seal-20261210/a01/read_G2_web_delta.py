# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

p=open(sys.argv[3],'rb').read();assert 'sha256:'+H(p)==sys.argv[4];zo=zipfile.ZipFile(io.BytesIO(p))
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
 field={'assets/plugin-QZQRuSKp.js':'assets/plugin-DkbNzm_c.js','assets/plugin-CI3EilKy.js':'assets/plugin-H9NZPCZj.js'}
 if root=='root-dist/':field['assets/plugin-BuJ67NSF.js']='assets/plugin-zNj_rUuh.js'
 else:field['assets/plugin-Dy1sVmQM.js']='assets/plugin-Bq-qd8LH.js'
 pairs.update(field)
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
  if old in field:
   assert b'as emElectrostaticFieldPlugin,' in norm and b'as emElectrostaticFieldPlugin,' in t and b'"simulation-canvas"'in t and b'+131'in t and b'-131'in t
   assert len(t)-len(norm)==131
   x={'kind':'E01 plugin; source per Git lease and actual changed deployment is tested, not equivalent'}
  elif old=='sw.js':
   assert norm.count(oldMD)==1
   fixed=norm.replace(oldMD,newMD)
   items=rb'\{url:"[^"\n]+",revision:(?:null|"[0-9a-f]{32}")\}'
   before=re.findall(items,fixed);after=re.findall(items,t)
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
