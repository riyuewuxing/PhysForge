# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
n=next(n for n in names if n.endswith('/report.json'));base=n[:-11];v=json.loads(z.read(n));out=[]
assert H(z.read(n))=='a0b4cc2148fb1175622a13e7d35e6ce64aa581222817ef7b235a8b3030891d06' and v['source']=='c2f42f169a112bdb5df1cb37a7ff4fc7eac1303f' and v['product']=='fe44eb8ee3e2479220dafddb950ab4ca7adc1afc'
for r in v['rows']:
 assert len(set(t['format']for t in r['objects']))==6 and r['recordedClock']==[0,0] and not r['errors']
 for t in r['objects']+r['sourceFrames']:
  b=z.read(base+t['file']);assert H(b)==t['sha256'] and len(b)==t.get('bytes',len(b))
 assert r['actualPlayback']['held'] and r['actualPlayback']['actualNativePlayback'] and r['sourceFrames'][0]['sha256']==r['sourceFrames'][1]['sha256']
 ff=r['actualPlayback']['frames'];assert len(ff)>1 and max(t['firstRGB'] for t in ff)<2 and max(t['sourceRGB'] for t in ff)<10
 dt=ff[-1]['mediaTime']-ff[0]['mediaTime']
 expected='HOLD'if r['key']=='rect-pv-wide'else'PASS'
 assert expected==r['status']==('PASS' if dt>.5 else 'HOLD')
 out.append(dict(key=r['key'],status=expected,issue=r.get('error'),dt=dt,nativeFrames=len(ff),objects=r['objects'],sourceFrames=r['sourceFrames']))
assert len(out)==4
print(json.dumps(dict(report=H(z.read(n)),zip=digest,rows=out)))
