# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
v=json.loads(z.read("receipt.json"));assert v['product']=='aa1aed1da134d3dbff4593e2ff74a89614293f93'and v['source']=='2a3ef0c33d093b461635abdb14a918e38b35ad51'and v['rows']==[{"model":"thermo-cycles-kinetic-md","key":"kinetic-md-300-maxwell","file":"thermo-cycles-kinetic-md--kinetic-md-300-maxwell.html","sha256":"da58a030541c1b8029ede428b2faef5449a96301b4eb2d94f44705a82037a71e","bytes":2190121},{"model":"thermo-cycles-kinetic-md","key":"carnot-crossed-reservoirs","file":"thermo-cycles-kinetic-md--carnot-crossed-reservoirs.html","sha256":"9aacb827a3b14ec7411c5cf929763c363b6fc4799faaa923bef37091110bc4da","bytes":2190124},{"model":"thermo-cycles-kinetic-md","key":"rect-pv-wide","file":"thermo-cycles-kinetic-md--rect-pv-wide.html","sha256":"fd0c7fe0bda9fcef0acc8a8b5b96933429f02ae8d29dc8a797f0f816cda6b519","bytes":2190111},{"model":"thermo-cycles-kinetic-md","key":"md-fast-sample","file":"thermo-cycles-kinetic-md--md-fast-sample.html","sha256":"5261c2a22f8ae05658ededd2207b8e2424ffcba4a9b123476d353c1809ffd3bc","bytes":2190113},{"model":"thermo-cycles-kinetic-md","key":"rect-pv-thermo-cycle","file":"thermo-cycles-kinetic-md--rect-pv-thermo-cycle.html","sha256":"a39fb9eba560696e322b508236f08d3c5d687364dd19901bf6a56f0499c81412","bytes":2190119},{"model":"thermo-cycles-kinetic-md","key":"md-400-pollen","file":"thermo-cycles-kinetic-md--md-400-pollen.html","sha256":"516460f03c7fc9b83ff04ef50f93df747a1a96640e63eefe474a39ae8ce2731d","bytes":2190112},{"model":"thermo-cycles-kinetic-md","key":"carnot-ideal-cycle","file":"thermo-cycles-kinetic-md--carnot-ideal-cycle.html","sha256":"b2cf0f832b3dcc291ae6ce1583ad7b0b0a5f78d7b20f37961da47d11ec4ff477","bytes":2190117}]
assert len([t for t in names if t.endswith('.html')])==7
for t in v['rows']:
 b=z.read(t['file']);assert H(b)==t['sha256'] and len(b)==t['bytes']<2500000
v.update(zip=digest,receipt=H(z.read("receipt.json")))
print(json.dumps(v))
