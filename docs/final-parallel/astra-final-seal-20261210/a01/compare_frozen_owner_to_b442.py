#!/usr/bin/env python3
"""Read two original GitHub Actions ZIPs, verify their SHA and compare only
positive ordinary classroom entry/plugin/one-level static/CSS runtime bytes.
No repository checkout or protected content import; no build, app execution or
assertion of untested dynamic routes. Usage: python3 ... old.zip new.zip
"""
import os,types,sys,hashlib,zipfile,io,json,collections,re,pathlib
assert len(sys.argv)==4

def bound_zip(path,want):
 b=pathlib.Path(path).read_bytes(); assert hashlib.sha256(b).hexdigest()==want; return zipfile.ZipFile(io.BytesIO(b))
stem=os.environ['PF_BASE']+'-dist/'
orig=bound_zip(sys.argv[1],{'root':'93fdebca375ed16af43ab8b078d71a4c19855e8476e86de3e906e00246fb3439','pages':'64b49097aed08653e381950b9407ce6156b59b58ba4a72c9b2cebcbc53fc1cb1'}[os.environ['PF_BASE']]); z2=bound_zip(sys.argv[2],'164a95e205158ce0fb91f728f8cd9ce6ac99fa68efef80e2190f6429b72cfccc')
class PrefixOriginal:
 def infolist(self):return [types.SimpleNamespace(filename=stem+x.filename) for x in orig.infolist()]
 def read(self,k):
  assert k.startswith(stem),k
  return orig.read(k[len(stem):])
z1=PrefixOriginal()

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
 def ref(j,k):
  for pos in re.finditer(rb'["\x27]'+k.encode()+rb'["\x27]\s*:',j):
   q=re.search(rb'import\(["\x27](\./[^"\x27]+\.js)["\x27]\)',j[pos.end():pos.end()+310])
   if q:return 'assets/'+q[1].decode()[2:]
  raise ValueError(k)
 todo=[e1];tagged={}
 # Only the positive, ordinary classroom lanes whose earlier actual fixtures exist.
 for keyName in ["builder-circuit-mna","builder-custom-ode-lab","builder-mechanics-lab","builder-optics-ray","comp-chaos-normal-coriolis","comp-rigid-rolling-slip","em-ac-generator-rms","em-capacitor-millikan","em-electrostatic-field","em-induction-double-rod","em-lc-rlc-oscillation","em-transformer-grid","em-wireframe-rotation","exp-electrical-error-lab","exp-mechanics-error-lab","mech-block-conveyor","mech-conical-turntable","mech-constrained-velocity","mech-dynamic-equilibrium","mech-kinematics-chase","mech-shm-resonance","mech-spring-separation","mech-vertical-circular","optics-wave-interference","thermo-cycles-kinetic-md","thermo-piston-gas-laws","wave-2d-ripple-fdtd","wave-vibration-coupling"]:
  a,b=ref(j1,keyName),ref(j2,keyName);assert mapping.get(a)==b;tagged[keyName]=[a,b];todo.append(a)
 statics=set()
 for x in list(todo):
  for m in re.finditer(rb'(?:\bfrom\s*|\bimport\s*)["\x27](\./[^"\x27]+\.(?:js|css))["\x27]',get(z1,x)):
   path='assets/'+m[1].decode()[2:];statics.add(path)
 selected=sorted(set(todo)|statics|{v for v in names1 if v.endswith('.css')}|{'index.html'})
 sr=[]
 for p in selected:
  if p not in mapping:sr.append({'path':p,'error':'unmapped'});continue
  q=mapping[p];a,b=get(z1,p),get(z2,q);ch=change(a);ok=ch==b
  sr.append(dict(old=p,new=q,actualSHA1=hashlib.sha256(a).hexdigest(),actualSHA2=hashlib.sha256(b).hexdigest(),newIfOnlyMappedNames=hashlib.sha256(ch).hexdigest(),equal=ok,exact=a==b,len1=len(a),len2=len(b)))
 js=json.loads(pathlib.Path(sys.argv[3]).read_text());modelNet=[]
 if (stem=='pages-dist/') == (js['prefix']=='/PhysForge/'):
  assert not js['errors']; models=sorted(set(r['model'] for r in js['records']))
  for model in models:
   old,new=[next(r for r in js['records'] if r['variant']==v and r['model']==model) for v in ('old','new')]
   assert old['case']==new['case']=='PASS_OBSERVED_ONLY'
   assert [r['id'] for r in old['keys']]==[r['id'] for r in new['keys']]
   for l,r in zip(old['keys'],new['keys']):
    seenA=set(l['requested']); seenB=set(r['requested']);mismatch=[];hashes=[]
    for path in sorted(seenA):
     q=mapping.get(path)
     if q not in seenB:mismatch.append([path,q,'missing observed counterpart']);continue
     a,b=get(z1,path),get(z2,q)
     # Only genuine text MIME types have mapped output dependency names. Other objects must byte-match exactly.
     translated=change(a) if path.endswith(('.js','.css','.html','.json')) else a
     ok=translated==b;hashes.append([path,q,hashlib.sha256(a).hexdigest(),hashlib.sha256(b).hexdigest(),a==b,ok])
     if not ok:mismatch.append([path,q,'different bytes beyond filename rebasing'])
    for extra in sorted(seenB-set(mapping.get(q) for q in seenA)):mismatch.append([None,extra,'new observed request'])
    modelNet.append({'model':model,'preset':r['id'],'observed_old':len(seenA),'observed_new':len(seenB),'mismatches':mismatch,'hashes':hashes,'entry_html_equivalent':any(x.get('old')=='index.html' and x['equal'] for x in sr)})
 return dict(observed=modelNet,manifestCounts=[len(names1),len(names2)],namedMap=len(mapping),unmapped1=len(names1-mapping.keys()),entry=[e1,e2],preloadSlots=len(va),tagged=tagged,selection=sr)
out={stem:check(stem)};print(json.dumps(out))
