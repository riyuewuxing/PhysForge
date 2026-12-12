# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
out={}
if 'receipt.json' in names:
 x=json.loads(z.read('receipt.json'));assert len(x['rows'])==7
 for row in x['rows']:
  assert row['model']=='thermo-cycles-kinetic-md';b=z.read(row['file']);assert H(b)==row['sha256']and len(b)==row['bytes']
 out['rows']=x['rows']
else:
 n=next(k for k in names if k.endswith('/report.json'));x=json.loads(z.read(n));out.update(host=x['host'],report=H(z.read(n)),rows=[])
 for row in x['rows']:
  assert row['status']=='OBSERVED'and not row['http'] and not row['errors']
  pre={'id':row['key'],'captures':[]}
  for f in row['steps']:
   assert not f['offscreen'] and not f['collisions'] and f['label'] and all(m['epoch']==f['epoch'] and m['bitmap']==f['bitmap'] for m in f['marks'])
   assert H(z.read(n[:-11]+f['file']))==f['sha256']
   pre['captures'].append(dict(file=f['file'],sha=f['sha256'],epoch=f['epoch'],continuum=f['label'],labels=len(f['marks']),bitmap=f['bitmap'],css=f['box'],preceding=len(f['prior']),priorBacking=[list(t) for t in sorted(set(tuple(m['bitmap']) for m in f['prior']))],priorLanes=[m['s']for m in f['prior'][-11:]],changes=f['events'][:6]))
  out['rows'].append(pre)
assert x['product']=='4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14'and x['source']=='38d07d76c6db57b3ff23133bfb6ef361aa562081'
print(json.dumps(out))
