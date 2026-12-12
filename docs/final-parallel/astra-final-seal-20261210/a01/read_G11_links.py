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
 def exports(v):
  head,tail=v.rsplit(b'export{',1)
  decl=tail.split(b'}',1)[0].decode().split(',')
  out={k.split(' as ')[0]:k.split(' as ')[-1] for k in decl}
  assert len(out)==len(decl) and len(set(out.values()))==len(decl)
  return head,tail.split(b'}',1)[1],out
 q1,q2,r=exports(xx);q3,q4,s=exports(yy)

 def adjust(d):
  for old,new in [[");o(-1.3,3.34,\"氢原子能级 · Eₙ = −13.6/n² eV\"),o(-1.3,2.94,\"能级高度按能量线性标尺\"),c(b-.13,v,b-.13,M),o(b-.13,M+.05,\"E/eV\",\"ink\",\"end\");for(const ue of[-13.6,-10,-5,0])c(b-.17,E(ue),b-.13,E(ue)),ue!==0&&o(b-.19,E(ue),String(ue),\"ink\",\"end\");c(b,M,g,M,\"grid\",!0),o(b-.24,M+.39,\"E=0 连续态\",\"ink\",\"end\");fo",");o(.28,3.34,\"氢原子能级 · Eₙ = −13.6/n² eV\"),o(1.29,2.86,\"线性能标 · 连续态 E≥0\"),c(b-.13,v,b-.13,M),o(b-.24,M,\"0 eV\",\"ink\",\"end\");for(const ue of[-13.6,-10,-5,0])c(b-.17,E(ue),b-.13,E(ue)),ue!==0&&o(b-.19,E(ue),String(ue),\"ink\",\"end\");c(b,M,g,M,\"grid\",!0);fo"],[");r(-1.3,3.34,\"氢原子能级 · Eₙ = −13.6/n² eV\"),r(-1.3,2.94,\"能级高度按能量线性标尺\"),a(d-.13,M,d-.13,b),r(d-.13,b+.05,\"E/eV\",\"ink\",\"end\");for(const o of[-13.6,-10,-5,0])a(d-.17,P(o),d-.13,P(o)),o!==0&&r(d-.19,P(o),String(o),\"ink\",\"end\");a(d,b,L,b,\"grid\",!0),r(d-.24,b+.39,\"E=0 连续态\",\"ink\",\"end\");fo",");r(.28,3.34,\"氢原子能级 · Eₙ = −13.6/n² eV\"),r(1.29,2.86,\"线性能标 · 连续态 E≥0\"),a(d-.13,M,d-.13,b),r(d-.24,b,\"0 eV\",\"ink\",\"end\");for(const o of[-13.6,-10,-5,0])a(d-.17,P(o),d-.13,P(o)),o!==0&&r(d-.19,P(o),String(o),\"ink\",\"end\");a(d,b,L,b,\"grid\",!0);fo"]]:
   if old.encode() in d:
    assert d.count(old.encode())==1
    return d.replace(old.encode(),new.encode())
  return d
 prefix=adjust(q1)
 assert prefix==q3 and q2==q4 and r==s
 delta=next((i for i,(c,v)in enumerate(zip(prefix,q3)) if c!=v),len(q3))
 alias={r[k]:s[k] for k in r if k in s and r[k]!=s[k]}
 out={'entry':entry,'new':pairs[entry],'entryMatch':prefix==q3,'tailMatch':q2==q4,'offset':delta,'head':H(q3),'counts':[len(r),len(s)],'added':[t for t in s if t not in r],'lost':[t for t in r if t not in s],'alias':alias,'verified':[],'other':[],'rawEqual':sum(a[k]==b.get(k)for k in a),'normal':[]}
 def resolve(m):
  names=m.group(1).decode().split(',')
  def sub(k):
   a=k.split(' as ')[0]
   if a not in alias:return k
   if ' as ' in k:return alias[a]+' as '+k.split(' as ')[-1]
   return alias[a]+' as '+a
  return m.group(0).replace(m.group(1),','.join(sub(k) for k in names).encode())
 for old,new in pairs.items():
  if old==entry:continue
  s0=before(old);s1=z.read(root+new)
  if s0==s1:out['normal'].append([old,new,a[old],b[new]]);continue
  norm=re.sub(rb'import\{([^{}]+)\}from"\.\/'+re.escape(pairs[entry].split('/')[-1].encode())+b'"',resolve,s0)
  if norm==s1:out['verified'].append([new,H(norm)]);continue

  if adjust(norm)==s1 and 'bohr-balmer-ensemble-vs-single' in group(s0):
   out['verified'].append([old,new,H(s1),'Bohr label expressions only']);continue
  if 'AiCopilotDrawer' in old:
   changes={b'V':b'L',b'L':b'V',b'Ve':b'Le',b'Le':b'Ve',b'W':b'_',b'_':b'W',b'_e':b'We',b'We':b'_e'}
   if re.sub(rb'(?<![\w$."\x27])(?:V|L|W|_)e?(?![\w$"\x27])',lambda m:changes[m[0]],norm)==s1:
    out['verified'].append([old,new,H(s1),'local identifier permutations only']);continue
  out['other'].append([old,new,a[old],b[new],list(group(s0)) if 'plugin-' in old else []])
 output[root]=out
print(json.dumps(output))
