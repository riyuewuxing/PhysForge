# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
# Third and fourth arguments: previous authorized ZIP and corresponding digest.
a=open(sys.argv[3],'rb').read()
assert 'sha256:'+H(a)==sys.argv[4]
original=zipfile.ZipFile(io.BytesIO(a))
def hm(q,b):
 return {n[len(b):]:H(q.read(n)) for n in q.namelist() if n.startswith(b) and not n.endswith('/')}
output={}
for root in ['root-dist/','pages-dist/']:
 a,b=hm(original,root),hm(z,root);assert len(a)==len(b)==648
 changesA=[k for k in a if b.get(k)!=a[k]];changesB=[k for k in b if a.get(k)!=b[k]]
 def mask(t):return re.sub(rb'-[\w\-]{8}[.](js|css)\b',rb'-HASHTAG.\1',t)
 pairs={}
 for k in changesA:
  candidates=[v for v in changesB if mask(k.encode())==mask(v.encode())]
  if len(candidates)>1:
   candidates=[v for v in candidates if H(mask(z.read(root+v)))==H(mask(original.read(root+k)))]
  if len(candidates)==1:pairs[k]=candidates[0]
 oldmissing=set(changesA)-set(pairs.keys());newmissing=set(changesB)-set(pairs.values())
 for k in sorted(oldmissing):
  candidates=[v for v in newmissing if mask(k.encode())==mask(v.encode())]
  if len(candidates)==1:pairs[k]=candidates[0]
 remainingOld=set(changesA)-set(pairs);remainingNew=set(changesB)-set(pairs.values())
 assert len(remainingOld)==len(remainingNew)==6
 for old in remainingOld:
  left=original.read(root+old);m=re.search(rb" as (emCapacitorMillikanPlugin|thermoCyclesKineticMdPlugin)};",left);assert m
  right=[k for k in remainingNew if m[1] in z.read(root+k) and len(z.read(root+k))-len(left)==(2823 if m[1]==b'emCapacitorMillikanPlugin' else -21)]
  assert len(right)==1; pairs[old]=right[0]
 assert len(pairs)==len(set(pairs.values()))
 namesmap={k.split('/')[-1].encode():v.split('/')[-1].encode() for k,v in pairs.items() if k!=v}
 relex=re.compile(b'|'.join(re.escape(k) for k in sorted(namesmap,key=len,reverse=True)))
 changed=[];verified=[]
 for old,new in pairs.items():
  s=original.read(root+old);t=z.read(root+new)
  norm=relex.sub(lambda x:namesmap[x.group(0)],s)
  if old=='sw.js':
   # Revision replacement only for identical shebang/paths lists; leave other deltas explicit.
   pass
  if norm==t:
   verified.append([old,new,a[old],b[new],len(relex.findall(s))]);continue
  cc=next((i for i,(f,g) in enumerate(zip(norm,t)) if f!=g),len(norm))
  changed.append(dict(prior=old,current=new,old=a[old],new=b[new],sizes=[len(s),len(t)],delta=[u[max(cc-30,0):cc+100].decode(errors='ignore')for u in [norm,t]]))
 output[root]=dict(manifest=H(''.join(b[k]+'  ./'+k+'\n' for k in sorted(b)).encode()),priorManifest=H(''.join(a[k]+'  ./'+k+'\n' for k in sorted(a)).encode()),entryShared=sum(a[k]==b.get(k) for k in a),normalized=verified,unresolvedA=sorted(set(changesA)-set(pairs.keys())),unresolvedB=sorted(set(changesB)-set(pairs.values())),stillDifferent=changed)
print(json.dumps(output))
