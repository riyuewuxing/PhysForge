#!/usr/bin/env python3
"""Read two original GitHub Actions ZIPs, verify their SHA and compare only
positive ordinary classroom entry/plugin/one-level static/CSS runtime bytes.
No repository checkout or protected content import; no build, app execution or
assertion of untested dynamic routes. Usage: python3 ... old.zip new.zip
"""
import os,sys,hashlib,zipfile,io,json,collections,re,pathlib
assert len(sys.argv)==4

def bound_zip(path,want):
 b=pathlib.Path(path).read_bytes(); assert hashlib.sha256(b).hexdigest()==want; return zipfile.ZipFile(io.BytesIO(b))
z1=bound_zip(sys.argv[1],"66b34e65a28aa35d612efb553068d9c8fa366a3a6e71c6fcba6fa87376927083");z2=bound_zip(sys.argv[2],"82486df0a8ed8fd4403c0cf7ba7d4c7a0667081407a22931451d9f3d48c3d4d6")

def check(stem):
 names1={m.filename[len(stem):] for m in z1.infolist() if m.filename.startswith(stem)}
 names2={m.filename[len(stem):] for m in z2.infolist() if m.filename.startswith(stem)}
 get=lambda z,p:z.read(stem+p)
 def entry(z):return re.search(rb'(?:/PhysForge/|/)(assets/index-[\w-]+\.js)',get(z,'index.html'))[1].decode()
 e1,e2=entry(z1),entry(z2); j1,j2=get(z1,e1),get(z2,e2)
 def vl(j):return json.loads(b'['+re.search(rb'__vite__mapDeps.{0,200}?\[([^\]]+)\]',j)[1]+b']')
 def key(k):return re.sub(r'-[A-Za-z\d_-]{8}(?=\.(?:js|css|woff2|svg|wasm)$)','-#',k)
 ga,gb=collections.defaultdict(list),collections.defaultdict(list)
 for k in names1:ga[key(k)].append(k)
 for k in names2:gb[key(k)].append(k)
 mapping={k:k for k in names1&names2}
 for k,ls in ga.items():
  if len(ls)==1 and len(gb[k])==1:mapping[ls[0]]=gb[k][0]
 va,vb=vl(j1),vl(j2);assert len(va)==len(vb)
 pairs={}
 for x,y in zip(va,vb):
  assert key(x)==key(y);assert pairs.setdefault(x,y)==y
 mapping.update(pairs)
 assert e1 in names1 and e2 in names2;mapping[e1]=e2
 def refs(buf):return [bytes(x).decode().removeprefix('./') for x in re.findall(rb'\b(?:import\(["\x27]|from\s*["\x27]|import\s*["\x27])(\./[^"\x27]+\.(?:js|css))["\x27]',buf)]
 r1,r2=refs(j1),refs(j2);assert len(r1)==len(r2)
 for x,y in zip(r1,r2):
  a,b='assets/'+x,'assets/'+y;assert key(a)==key(b);assert mapping.get(a,b)==b;mapping[a]=b
 bm={pathlib.PurePosixPath(x).name.encode():pathlib.PurePosixPath(y).name.encode() for x,y in mapping.items() if x!=y}
 pat=re.compile(b'|'.join(re.escape(k) for k in sorted(bm,key=len,reverse=True)))
 counts=collections.Counter()
 def change(blob):
  def cb(m):counts[m[0].decode()]+=1;return bm[m[0]]
  return pat.sub(cb,blob)
 loc=pathlib.Path(sys.argv[3]);loc.mkdir(exist_ok=True);(loc/'normalized-old.js').write_bytes(change(j1));(loc/'real-new.js').write_bytes(j2);(loc/'source-map.json').write_text(json.dumps({'old':e1,'new':e2,'oldRaw':hashlib.sha256(j1).hexdigest(),'oldNormalized':hashlib.sha256(change(j1)).hexdigest(),'newRaw':hashlib.sha256(j2).hexdigest(),'oldProduct':'cf3a613aa2cf696c00306b7315b6c5a35aca7839','currentProduct':'0839bd4dad8f81c87f80f1b4cb5bbb381e12b718','base':stem},indent=2));return
check(os.environ['PF_BASE']+'-dist/')
