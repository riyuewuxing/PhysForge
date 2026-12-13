#!/usr/bin/env python3
"""Read-only paired image provenance and quantitative diagnostics. Requires Pillow. No new images."""
import io,json,sys,subprocess,hashlib,zipfile,collections,statistics
from pathlib import Path
from PIL import Image
assert __debug__
ref='276e115444ce233d9ab921a6291164bb2697935c'
pins=json.loads(Path(sys.argv[2]).read_bytes())
root=Path(sys.argv[1]);repo=Path(sys.argv[3])
H=lambda b:hashlib.sha256(b).hexdigest()
def archive(i):
 p=root/(i+'.zip');assert H(p.read_bytes())==pins[i][-1];return zipfile.ZipFile(p)
z=archive('16669844088');late=archive('16670920660')
def picture(b,size):
 img=Image.open(io.BytesIO(b));assert img.size==size and img.mode in ('RGB','RGBA')
 return img
def compare(key):
 name='evidence/'+key;ab=z.read(name+'-actual.png');bb=z.read(name+'-paired.png')
 assert ab==late.read(name+'-actual.png') and bb==late.read(name+'-paired.png')
 s=osrc='docs/ui-benchmark/'+key+'.png'
 raw=subprocess.check_output(['git','-C',str(repo),'show',ref+':'+s])
 refOid=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
 dims=(1024,571);orig=picture(raw,dims);actual=picture(ab,dims);pair=picture(bb,(2048,571));is3=key.startswith('04_')
 def rgb(img,x,y):return img.getpixel((x,y))[:3]
 def profile(img):
  def stats(box,cut):
   a,b,c,d=box;xys=[(x,y) for x in range(a,c) for y in range(b,d) if min(rgb(img,x,y))>=cut]
   if not xys:return None
   xs,ys=zip(*xys);return [min(xs),min(ys),max(xs)+1-min(xs),max(ys)+1-min(ys),len(xs)]
  def med(box):
   a,b,c,d=box;px=[rgb(img,x,y) for y in range(b,d) for x in range(a,c)]
   return [int(statistics.median(v)) for v in zip(*px)]
  return dict(titleInk=stats((65,15,373,39),145),stageMedian=med((65,79,128,109)) if not is3 else med((24,342,84,380)),panelMedian=med((826,91,991,181)) if not is3 else med((851,28,988,186)),transportInk=stats((406,502,664,563) if is3 else (404,10,619,60),136))
 n=0;l=0;r=0;m=0
 for y in range(571):
  for x in range(1024):
   a,b=rgb(orig,x,y),rgb(actual,x,y)
   l+=rgb(pair,x,y)!=a;r+=rgb(pair,x+1024,y)!=b;n+=a!=b;m+=max(abs(i-j) for i,j in zip(a,b))
 assert not l and not r,(l,r)
 return dict(oid=refOid,reference=H(raw),actual=H(ab),pair=H(bb),leftMismatch=l,rightMismatch=r,changedPixels=n,meanMaxChannelError=m/(1024*571),original=profile(orig),shown=profile(actual))
print(json.dumps({k:compare(k) for k in ['01_workbench_em','02_optics_clean','03_circuit_mna','04_fullscreen_3d']},sort_keys=True))