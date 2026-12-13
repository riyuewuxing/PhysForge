"""Lossless alternative for storage-capped destinations. Reads the verified candidate, no rebuild or edits."""
from pathlib import Path
import io,tarfile,zipfile,hashlib,sys,json
from datetime import datetime, timezone
def sha(b):return hashlib.sha256(b).hexdigest()
p=Path(sys.argv[1])
assert p.name=='PhysForge-V4-25cdf59d-classroom.zip' and len(sys.argv)==3 and sha(p.read_bytes())==sys.argv[2]
q=p.with_suffix('.tar.xz')
r=p.parent/'PhysForge-V4-465538eb-three-native-lessons.zip'
base=p.stem+'/'
keys=["em-3d-magnetic-fields/finite-solenoid-3d","em-transformer-grid/high-voltage-10x-vs-20x","thermo-cycles-kinetic-md/md-400-pollen"]
with zipfile.ZipFile(p) as z:
 assert z.testzip() is None and len(z.namelist())==1551
 assert sha(z.read('START.html'))=='d0a126e73fdcc4fdcfc3488b21f1d9af9c610be5518752575e0f3dbdac5e2445'
 assert json.loads(z.read('INDEX.json'))['product']=='25cdf59d34d96a1b3c184cc2164509fab17027c6'
 assert all(sha(z.read(path))==sig for sig,path in (s.split('  ',1) for s in z.read('SHA256SUMS').decode().splitlines()))
 with tarfile.open(q,mode='x:xz',preset=4,format=tarfile.GNU_FORMAT) as tar:
  for name in sorted(z.namelist()):
   raw=z.read(name);i=tarfile.TarInfo(base+name);i.size=len(raw);i.mode=0o644;i.mtime=1797120000;tar.addfile(i,io.BytesIO(raw))
 with tarfile.open(q,mode='r|xz') as tar:
  seen=set()
  for f in tar:
   name=f.name[len(base):];assert f.name.startswith(base) and f.isfile() and name not in seen
   seen.add(name);assert tar.extractfile(f).read()==z.read(name)
  assert seen==set(z.namelist())
 with zipfile.ZipFile(r,'x') as slim:
  for i,key in enumerate(keys):
   name='native/'+key+'.html';f=zipfile.ZipInfo(('0%d-'%(i+1))+Path(name).name,(2026,12,14,0,0,0))
   f.external_attr=0o100644<<16;slim.writestr(f,z.read(name),compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
  for name in ['LICENSE','THIRD_PARTY_NOTICES.md']:
   slim.writestr(zipfile.ZipInfo(name,(2026,12,14,0,0,0)),z.read(name))
 with zipfile.ZipFile(r) as slim:
  assert slim.testzip() is None
  for key,name in zip(keys,slim.namelist()):assert slim.read(name)==z.read('native/'+key+'.html')
 print(json.dumps([dict(name=loc.name,bytes=loc.stat().st_size,sha256=sha(loc.read_bytes())) for loc in (q,r)]))
