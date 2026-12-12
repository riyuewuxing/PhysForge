# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(t for t in names if t.endswith('/report.json'));v=json.loads(z.read(n));base=n[:-11];o={'zip':digest,'report':H(z.read(n)),'summary':[]}
for row in v['rows']:
 assert not row['errors']and not row['http']
 if 'steps' in row:
  assert row['status']=='OBSERVED' and all(not t['overlap']for t in row['steps'])
  for f in row['steps']:
   assert H(z.read(base+f['file']))==f['sha256'] and not f['offscreen'] and not f['collisions']
   assert f['axis'][1]-f['zero'][2]>=1 and f['axis'][2]-f['label'][3]>=2
   o['summary'].append(dict(preset=row['key'],tag=f['tag'],overlap=f['overlap'],controls=f['controls'],axisGap=f['axis'][1]-f['zero'][2],headingGap=f['axis'][2]-f['label'][3],marks=len(f['marks']),file=f['file'],sha=f['sha256']))
 else:
  f=row['output'];assert H(z.read(base+f['file']))==f['hash'];assert not row['issues']and row['positionText']==1 and len(row['history'])==11
  a=row['draw']['pens'];assert all(t[-1]==1 for t in a)
  for t in row['stock']:
   assert H(z.read(base+t['file']))==t['hash'] and t['horizontal']>=6 and t['above']>=20 and t['below']>=18
  o['summary'].append(dict(preset=row['key'],clock=[row['initial']['t'],row['end']['t']],history=row['history'],labels=[p[0]for p in a],stock=row['stock'],output=row['output']))
assert v['source']=='397b4f79b5803a7d61b88de7775e9efd7dcfea90'and v['runner']=='3f668fa3ec4ea9bc94eeab3bb33cd4d3de086583'and v['product']=='trial:4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14:e0ba4600fca9cda9618fd6063fd02d033d94bc08'
print(json.dumps(o))
