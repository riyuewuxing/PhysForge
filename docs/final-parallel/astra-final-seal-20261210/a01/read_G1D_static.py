# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

p='thermal-seven-current-file/';r=json.loads(z.read(p+'report.json'));assert r['product']=='7456c4ec552156ac704e38d996dffb6d082347da' and r['source']=='b98a3819d9a0ea54ffa7b39cb3e4aa4e3d6813bb';proof={}
sha={"kinetic-md-300-maxwell":"da58a030541c1b8029ede428b2faef5449a96301b4eb2d94f44705a82037a71e","carnot-crossed-reservoirs":"9aacb827a3b14ec7411c5cf929763c363b6fc4799faaa923bef37091110bc4da","rect-pv-wide":"fd0c7fe0bda9fcef0acc8a8b5b96933429f02ae8d29dc8a797f0f816cda6b519","md-fast-sample":"5261c2a22f8ae05658ededd2207b8e2424ffcba4a9b123476d353c1809ffd3bc","rect-pv-thermo-cycle":"a39fb9eba560696e322b508236f08d3c5d687364dd19901bf6a56f0499c81412","md-400-pollen":"516460f03c7fc9b83ff04ef50f93df747a1a96640e63eefe474a39ae8ce2731d","carnot-ideal-cycle":"b2cf0f832b3dcc291ae6ce1583ad7b0b0a5f78d7b20f37961da47d11ec4ff477"}
for q in r['rows']:
 assert q['host']=='file' and q['status']=='PASS' and not q['errors']
 k=q['key']; assert q['html']['sha256']==sha[k]
 if q['kind']=='md':continue
 for b in q['images']:
  v=z.read(p+b['file']);assert H(v)==b['sha256'] and len(v)==b['bytes']
 assert 'disabled' in q['transport'] and 'unchanged'in q['transport']
 proof[k]=q
assert len(proof)==4
print(json.dumps(proof))
