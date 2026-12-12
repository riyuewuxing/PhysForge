# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(t for t in names if t.endswith('/report.json'));r=json.loads(z.read(n));out=json.loads(z.read(next(t for t in names if t.endswith('observe.json'))));assert out['evidence']['report']==H(z.read(n)) and r['source']=='e5665fea4106af8a4b79451e48a2f7b36972b799' and r['product']=='trial:fe44eb8ee3e2479220dafddb950ab4ca7adc1afc:5fd3b0215c09d68707195203c3cc8e955ba51dee' and len(r['rows'])==4
for x in r['rows']:
 for o in x['objects']+x['sourceFrames']:
  b=z.read(n[:-11]+o['file']);assert H(b)==o['sha256'] and len(b)==o.get('bytes',len(b))
 b=next(q for q in out['evidence']['rows'] if q['key']==x['key'])
 assert b['media'] in x['objects'] and b['validSpan'] and b['browserSeconds']>.5 and len(b['pts'])==len(b['hashes'])==b['decoded']
 t=x['clock'];b.update(events=t['events'],slices=t['slices'],canvasCopies=t['copies'],realRAF=t['frames'],longTasks=t['longTasks'],visible=t['visible'],beforeClick=x['beforeClick'],afterDownload=x['afterDownload'])
 start=next(m for m in t['events'] if m[0]=='start');live=next(m for m in t['events'] if m[0]=='record-ui' and '停止' in m[2][0]);assert live[1]>=start[1] and not live[2][1]
 b['startToLive']=live[1]-start[1]
 if x['key']=='rect-pv-wide':
  b['close']=x['closeWhileRecording'];assert b['close']=={'clock':0,'extraDownload':False,'track':'ended'}
print(json.dumps(out))
