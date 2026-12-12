# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()


root=next(t[:-11]for t in names if t.endswith('/report.json'));h=H(z.read(root+'report.json'));v=json.loads(z.read(root+'report.json'));out=json.loads(z.read(root+'second-decode.json'));assert v['product']==out['product']=='e0cba5ea3c678fff46b40deba79922c3d5355a62' and v['source']==out['source']=='66c6dbf5b98d6dee6399657effe4c04230db85e4' and out['nativeReport']==h
assert len(v['rows'])==len(out['rows'])==4 and all(t['held'] and t['decoded']>=2 and t['maxMeanDiff']<2 for t in out['rows'])
out['dSha']=H(z.read(root+'second-decode.json'));assert len(v['rows'])==len(out['rows'])==4
out['bound']=H(z.read('evidence/bound-files.txt'));assert out['bound']=={'pages':'159d779f7792bc8c852b8d0ac490815fdfd8230b461425ed52e67f281d3169ad','root':'caeebf9c239111a06774b863f9b23d37a3a5ebe8912dc6a5445fae81a134f4e8'}[v['base']]
for b,t in zip(v['rows'],out['rows']):
 assert t['key']==b['key'] and b['status']=='PASS' and not b['errors'] and b['recordedClock']==[0,0] and b['initialObservedClock']==0
 assert set(o['format']for o in b['objects'])=={'scene','svg','print6x','strobe','tikz','webm'}
 for o in b['objects']+b['sourceFrames']: assert H(z.read(root+o['file']))==o['sha256']
 a=b['actualPlayback'];assert a['actualNativePlayback'] and a['held'];f=a['frames'];dt=f[-1]['mediaTime']-f[0]['mediaTime'];assert dt>.5 and max(r['sourceRGB']for r in f)<10 and max(r['firstRGB']for r in f)<2
 t.update(downloads=b['objects'],sourceFrames=b['sourceFrames'],presentationSeconds=dt,nativePresented=len(f),sourceDelta=max(r['sourceRGB']for r in f),firstDelta=max(r['firstRGB']for r in f),printPixels=b['printPixels'],strobePixels=b['strobePixels'])
out['basePath']=root;print(json.dumps(out))

