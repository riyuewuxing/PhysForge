# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(t for t in names if t.endswith('/report.json'));r=json.loads(z.read(n));out=json.loads(z.read(next(t for t in names if t.endswith('observe.json'))));assert out['evidence']['report']==H(z.read(n)) and r['source']=='3d4fd23a5a6ad9448ba717d582c308aa19c54e8f' and r['product']=='fe44eb8ee3e2479220dafddb950ab4ca7adc1afc' and len(r['rows'])==4
for x in r['rows']:
 for o in x['objects']+x['sourceFrames']:
  b=z.read(n[:-11]+o['file']);assert H(b)==o['sha256'] and len(b)==o.get('bytes',len(b))
 b=next(q for q in out['evidence']['rows'] if q['key']==x['key'])
 assert b['media'] in x['objects'] and b['validSpan'] and b['browserSeconds']>.5 and len(b['pts'])==len(b['hashes'])==b['decoded']
 t=x['clock'];b.update(events=t['events'],slices=t['slices'],canvasCopies=t['copies'],realRAF=t['frames'],longTasks=t['longTasks'],visible=t['visible'],beforeClick=x['beforeClick'],afterDownload=x['afterDownload'])
print(json.dumps(out))
