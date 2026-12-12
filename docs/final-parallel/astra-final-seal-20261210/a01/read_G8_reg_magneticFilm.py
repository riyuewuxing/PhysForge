# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

import math
md=["finite-solenoid-3d","uniform-parallel-only","uniform-3d-helical-pitch","finite-wire-reverse","uniform-negative-charge","helmholtz-uniform-core-3d","uniform-negative-field","single-loop-biot-savart","uniform-zero-field"]
def get(n):return json.loads(z.read(n))
def valid(d,b):
 a=z.read(d+b['file']);assert H(a)==b['sha256'] and len(a)==b.get('bytes',len(a))
def image(t):
 a=z.read('gas/'+t['name']);assert H(a)==t['sha256']and len(a)==t['bytes']
def near(a,b):return abs(a-b)<1e-8*max(1,abs(a),abs(b))
def info(q):
 s=z.read(q);return H(s),json.loads(s)
o={'zip':digest,'rows':[]}
if any(t.endswith('second-decode.json') for t in names):
 o['kind']='media';fn=next(t for t in names if t.endswith('/report.json'));base=fn.removesuffix('report.json')
 o['report'],g=info(fn);o['extra'],u=info(base+'second-decode.json');o.update(base=g['base'],product=g['product'],runner=g['source'])
 assert u['nativeReport']==o['report'] and len(g['rows'])==3 and len(u['rows'])==3
 for a in g['rows']:
  k=a['key'];assert k in md and a['status']=='PASS' and not a['errors'];t=next(v for v in u['rows']if v['key']==k);src=a['sourceFrames']
  assert len(a['objects'])==len({b['format']for b in a['objects']})==6
  for b in a['objects']+src:valid(base,b)
  assert src[0]['sha256']!=src[-1]['sha256'] and t['inputClock'][1]>t['inputClock'][0] and t['decoded']==len(t['frameSha256']) and t['unique']==len(set(t['frameSha256']))>1
  f=a['actualPlayback']['frames'];assert not a['actualPlayback']['held'] and f[-1]['mediaTime']>f[0]['mediaTime'] and max(x['firstRGB']for x in f)>0
  if k=='finite-solenoid-3d': assert a['initial3DBoundary']['noFalseRecording'] and a['initial3DBoundary']['noDownload']
  o['rows'].append(dict(key=k,frames=len(f),actual=[f[0]['mediaTime'],f[-1]['mediaTime']],decoded=t['decoded'],unique=t['unique'],clock=t['inputClock'],starts=src[0],ends=src[-1],objects=a['objects'],ffmpeg=t['command']))
assert o.get('product')=='4fc0a6ad00d323cabf0f1c0c4b66803eaccdcf14' and o['runner']=='e5c3828891ae22d991395b61ebf26d3e5cb032d4'
assert H(z.read('evidence/bound-files.txt'))=={"root":"b7caf404e71b06f83bd30b486e72ecbd71082a9e665472deb0d6392a4bae44a7","pages":"8bc1d5442168cc0573b00d5ea50a40d299fa30a68236ade837b134c1a2b171c7"}[o['base']]
print(json.dumps(o))
