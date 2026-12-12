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
  for f in row['steps']:
   assert H(z.read(base+f['file']))==f['sha256'] and not f['offscreen'] and not f['collisions']
   assert f['axis'][1]-f['zero'][2]>=1 and f['axis'][2]-f['label'][3]>=2
   o['summary'].append(dict(preset=row['key'],tag=f['tag'],axisGap=f['axis'][1]-f['zero'][2],headingGap=f['axis'][2]-f['label'][3],marks=len(f['marks']),file=f['file'],sha=f['sha256']))
 else:
  f=row['output'];assert H(z.read(base+f['file']))==f['hash'];assert not row['issues']and row['positionText']==1 and len(row['history'])==11
  a=row['draw']['pens'];assert all(t[-1]==1 for t in a)
  for t in row['stock']:
   assert H(z.read(base+t['file']))==t['hash'] and t['horizontal']>=6 and t['above']>=20 and t['below']>=18
  o['summary'].append(dict(preset=row['key'],clock=[row['initial']['t'],row['end']['t']],history=row['history'],labels=[p[0]for p in a],stock=row['stock'],output=row['output']))
assert v['source']=='7b9b64fc3185d6ccaf2991af3db2188c7cc15a3c'and v['runner']=='ef47c447eace30eff9cd7827658b1f7a5957adc1'and v['product']=='trial:4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14:0d6ce9b316d322fbf491820d135969b8b3c9b91b'
print(json.dumps(o))
