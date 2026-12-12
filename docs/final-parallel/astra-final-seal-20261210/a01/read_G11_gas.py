# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
v=json.loads(z.read("report.json"));assert v['product']=='4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14'and v['runner']=='4ae4810c1a7cb59262b8708aa26c50c978dc6875'and v['base']=='bbafcda47d7629e64985a1973f9416efb06a3a35b77118313d7f5ced997866d4'and len(v['rows'])==6
v['zip']=digest;v['receipt']=H(z.read('report.json'))
keys={"kinetic-md-300-maxwell":"da58a030541c1b8029ede428b2faef5449a96301b4eb2d94f44705a82037a71e","md-fast-sample":"5261c2a22f8ae05658ededd2207b8e2424ffcba4a9b123476d353c1809ffd3bc","md-400-pollen":"516460f03c7fc9b83ff04ef50f93df747a1a96640e63eefe474a39ae8ce2731d"}
assert {(t['key'],t['theme']) for t in v['rows']}=={(k,x)for k in keys for x in ['chalkboard','projector']}
for r in v['rows']:
 assert r['file']==keys[r['key']]and r['status']=='MEASURED' and r['cold']==True and r['host']=='file' and not r['errors']
 a,b=r['studio'],r['large'];d=r['drag'];N={'kinetic-md-300-maxwell':300,'md-400-pollen':400,'md-fast-sample':200}[r['key']]
 assert a['hit']and b['hit']and a['hash']==b['hash']and a['n']==b['n']==d['gas']==N and a['energy']==b['energy'] and a['speed']==b['speed']
 assert a['tracer']==b['tracer']==(N!=200)and abs(d['ratio']-(d['target']/a['speed'])**2)<1e-8
 assert [f['role']for f in r['images']]==['studio','projected','drag']
 for f in r['images']:
  b=z.read(f['name']);assert H(b)==f['sha256'] and len(b)==f['bytes'] and Image.open(io.BytesIO(b)).size==(v['width'],v['height'])
print(json.dumps(v))
