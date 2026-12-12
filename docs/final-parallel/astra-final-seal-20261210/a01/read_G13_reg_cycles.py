# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

root=next(t[:-11]for t in names if t.endswith('/report.json'));h=H(z.read(root+'report.json'));v=json.loads(z.read(root+'report.json'));out=json.loads(z.read(root+'second-decode.json'));assert v['product']==out['product']=='412a4f596e7de8aaadaca2d46271432be7308037' and v['source']==out['source']=='596eabf2d467c82c4d4fe322bac372adf1d0f3a0' and out['nativeReport']==h
assert len(v['rows'])==len(out['rows'])==4 and all(t['held'] and t['decoded']>=2 and t['maxMeanDiff']<2 for t in out['rows'])
out['dSha']=H(z.read(root+'second-decode.json'));assert len(v['rows'])==len(out['rows'])==4
out['bound']=H(z.read('evidence/bound-files.txt'));assert out['bound']=={'pages':'db81a5460be331a664e9243722bf86ae0349521fc407acdba6106069d7a3dded','root':'d5ec9b856af93e6561bc79c7673a98e58fbf48b74b2d7fa4f8b47073d6e77737'}[v['base']]
for b,t in zip(v['rows'],out['rows']):
 assert t['key']==b['key'] and b['status']=='PASS' and not b['errors'] and b['recordedClock']==[0,0] and b['initialObservedClock']==0
 assert set(o['format']for o in b['objects'])=={'scene','svg','print6x','strobe','tikz','webm'}
 for o in b['objects']+b['sourceFrames']: assert H(z.read(root+o['file']))==o['sha256']
 a=b['actualPlayback'];assert a['actualNativePlayback'] and a['held'];f=a['frames'];dt=f[-1]['mediaTime']-f[0]['mediaTime'];assert dt>.5 and max(r['sourceRGB']for r in f)<10 and max(r['firstRGB']for r in f)<2
 t.update(downloads=b['objects'],sourceFrames=b['sourceFrames'],presentationSeconds=dt,nativePresented=len(f),sourceDelta=max(r['sourceRGB']for r in f),firstDelta=max(r['firstRGB']for r in f),printPixels=b['printPixels'],strobePixels=b['strobePixels'])
out['basePath']=root;print(json.dumps(out))
