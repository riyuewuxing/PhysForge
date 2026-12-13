"""Lossless alternative for storage-capped destinations. Reads the verified candidate, no rebuild or edits."""
from pathlib import Path
import io,tarfile,zipfile,hashlib,sys,json
from datetime import datetime, timezone
def sha(b):return hashlib.sha256(b).hexdigest()
p=Path(sys.argv[1])
assert p.name=='PhysForge-V4-45516977-classroom.zip' and len(sys.argv)==3 and sha(p.read_bytes())==sys.argv[2]
q=p.with_suffix('.tar.xz')
r=p.parent/'PhysForge-V4-45516977-three-native-lessons.zip'
base=p.stem+'/'
keys=["thermo-cycles-kinetic-md/md-400-pollen","thermo-cycles-kinetic-md/carnot-ideal-cycle","thermo-cycles-kinetic-md/rect-pv-wide"]
with zipfile.ZipFile(p) as z:
 assert z.testzip() is None and len(z.namelist())==1551
 assert sha(z.read('START.html'))=='4f68e8e3a3ee2f621e2ab05800489d24dccf3c9320ce942459b4571e4eb0a594'
 assert json.loads(z.read('INDEX.json'))['product']=='45516977ec4119618ca80d38d509d0b55b942c45'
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
