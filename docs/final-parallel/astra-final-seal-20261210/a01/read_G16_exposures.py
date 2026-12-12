# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
import math
def one(x):assert len(x)==1;return x[0]
src='ea16b457b25c82b8e98baf3074a2680450214f0f';previous='5adb39b537ffa53d6c87fdb82dae1dcdc4980467';baseBuild='c207bb7519453eafcab1db581be1882d5c1ea795';variant='trial:5adb39b537ffa53d6c87fdb82dae1dcdc4980467:c4773c1f1e6088f8dbd51bf9b408dda0c99a9e27';trialBuild='5c0682ec3bce3034eb94f5b2cde61d9c30252af7'
path=one([n for n in names if n.endswith('/real-size/report.json')]);text=z.read(path);v=json.loads(text)
assert v['source']==src and len(v['rows'])==9
before=v['arm']=='before';assert v['product']==(previous if before else variant)
assert v['runner']==(baseBuild if before else trialBuild)
assert v['base']['product']==v['product']and v['base']['source']==v['runner'] and v['base']['count']==648
base='root' if v['base']['base']=='/'else 'pages'
assert v['base']['manifestSha256']==H(z.read('evidence/bound-files.txt'))==({"root":"b246d017de438e41755880e512ba24c5e8f2d4608eeb54b7a838dd4807485ab9","pages":"e00f20ee9261a12773c900d143452297f15f67aaf2c43ed2609866ddef8b38a5"} if before else {"root":"8e827cb780ce5b8129c3587b79297efe8fc96205e8d7036c868e5c952f1de84d","pages":"1e8ad7b0a9272c853a3f8be0b2da30d4cb35d73ca4f77c8141f84f7e766c9ed5"})[base]
result=dict(zip=digest,manifest=v['base']['manifestSha256'],before=before,report=H(text),base=base,source=v['source'],product=v['product'],rows=[])
for row in v['rows']:
 assert not row.get('error')and not row.get('errors')and row['status']=='POSES_AND_INDEPENDENT_CURVE'
 p=row['image'];b=z.read(path[:-11]+p['name']);assert H(b)==p['sha256']and len(b)==p['bytes']
 v0=row['v'];w,h=Image.open(io.BytesIO(b)).size;assert [w,h]==[v0['w'],v0['h']]and 960<=w<=4096 and 560<=h<=4096
 assert 1e-7>row['maxError']>=0 and 1e-6>row['gap']>=0
 dots=row['dots'];track=row['physical'];assert len(dots)==len(track)==12
 assert all(math.isclose(t[0],.25+.75*i/11,abs_tol=2e-6)for i,t in enumerate(dots))
 assert all(b['t']>=a['t']-1e-7 for a,b in zip(track,track[1:]))
 m=row['frame'];s=m['ppm'];assert s>0
 for (alpha,x,y,rad),t in zip(dots,track):
  assert abs(x-m['x0']-s*t['x'])<1e-7 and abs(m['y0']-y-s*t['y'])<1e-7
  assert t['err']<1e-7 and (before or min(x,y,w-x,h-y)>=rad-1e-6)
 labels=v0['labels'];uniform=row['key'].startswith('uniform');depth=0;gaps={}
 if uniform:
  pts=[d[1:3]for d in v0['arc']if d[0]==1][:-1]
  anchors=dict(zip(('DABC' if len(pts)==4 else 'ABC'),pts))
  assert len(anchors)in (3,4)
  for tag,(x,y)in anchors.items():
   box=one([t for k,t in labels.items() if k.startswith(tag)])['box']
   dx=(box[0]+box[2])/2;dy=(box[1]+box[3])/2;distance=math.hypot(dx-x,dy-y)
   borrowed=min(math.hypot(dx-X,dy-Y)for k,(X,Y)in anchors.items()if k!=tag)
   gaps[tag]=dict(pixels=distance,metres=distance/s,correctNearest=distance<borrowed)
  depth=math.hypot(anchors['C'][0]-anchors['A'][0],anchors['C'][1]-anchors['A'][1])
 else:depth=2*s
 assert all(t['chars']>0 for t in labels.values())
 result['rows'].append(dict(key=row['key'],target=row['target'],when=[track[0]['t'],track[-1]['t']],maxError=row['maxError'],gap=row['gap'],image=p,dimensions=[w,h],ppm=s,referenceSpan=depth,labels={k:[t['box'],t['covered']]for k,t in labels.items()},anchors=gaps,overprints=sum(t['covered']for t in labels.values()),wrongNearest=[k for k,v in gaps.items()if not v['correctNearest']]))
if not before:
 
 
 import math
 md={'kinetic-md-300-maxwell':(300,1,1),'md-400-pollen':(400,1,1),'md-fast-sample':(200,0,2)}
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
  o['kind']='media';fn=next(t for t in names if t.endswith('/report.json')and 'exports-' in t);base=fn.removesuffix('report.json')
  o['report'],g=info(fn);o['extra'],u=info(base+'second-decode.json');o.update(base=g['base'],product=g['product'],runner=g['source'])
  assert u['nativeReport']==o['report'] and len(g['rows'])==3 and len(u['rows'])==3
  for a in g['rows']:
   k=a['key'];assert k in md and a['status']=='PASS' and not a['errors'];t=next(v for v in u['rows']if v['key']==k);src=a['sourceFrames']
   assert len(a['objects'])==len({b['format']for b in a['objects']})==6
   for b in a['objects']+src:valid(base,b)
   assert src[0]['sha256']!=src[-1]['sha256'] and t['inputClock'][1]>t['inputClock'][0] and t['decoded']==len(t['frameSha256']) and t['unique']==len(set(t['frameSha256']))>1
   f=a['actualPlayback']['frames'];assert not a['actualPlayback']['held'] and f[-1]['mediaTime']>f[0]['mediaTime'] and max(x['firstRGB']for x in f)>.1
   o['rows'].append(dict(key=k,frames=len(f),actual=[f[0]['mediaTime'],f[-1]['mediaTime']],decoded=t['decoded'],unique=t['unique'],clock=t['inputClock'],starts=src[0],ends=src[-1],objects=a['objects'],ffmpeg=t['command']))
 assert o.get('product')=='trial:5adb39b537ffa53d6c87fdb82dae1dcdc4980467:c4773c1f1e6088f8dbd51bf9b408dda0c99a9e27' and o['runner']=='ea16b457b25c82b8e98baf3074a2680450214f0f'
 assert H(z.read('evidence/bound-files.txt'))=={"root":"8e827cb780ce5b8129c3587b79297efe8fc96205e8d7036c868e5c952f1de84d","pages":"1e8ad7b0a9272c853a3f8be0b2da30d4cb35d73ca4f77c8141f84f7e766c9ed5"}[o['base']]
 
 
 result['controlGas']=o
print(json.dumps(result))
