# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
from collections import Counter
def lum(k):
 a=[x/255.0 for x in k];c=[v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4 for v in a];return sum(w*x for w,x in zip([0.2126,0.7152,0.0722],c))
def ratio(x,y):
 a,b=sorted([lum(x),lum(y)]);return (b+.05)/(a+.05)
data=json.loads(z.read('gas/report.json'));records=[]
out=Image.new('RGB',(2*309,7*64),'#171a23')
for i,r in enumerate(data['rows']):
 frame=next(x for x in r['images']if x['name'].endswith('-studio.png'))
 b=z.read("gas/"+frame['name']);assert H(b)==frame['sha256']
 im=Image.open(io.BytesIO(b)).convert('RGB')
 choice=next(x for x in r['panel']if x['id']=='param-mode')
 x,y,w,h=choice['rect'];x=round(x);y=round(y);w=round(w);h=round(h)
 c=im.crop((x,y,x+w,y+h));crop=c.crop((8,5,w-22,h-5));rgb=Counter(dict((c,p) for p,c in crop.getcolors(maxcolors=w*h)));bg=rgb.most_common(1)[0][0]
 levels=sorted((ratio(k,bg),n,k)for k,n in rgb.items())
 hits=0
 for contrast,n,ink in reversed(levels):
  hits+=n
  if hits>=20:break
 assert contrast>4.5,(data['width'],r['key'],r['theme'],bg,contrast)
 records.append(dict(width=data['width'],key=r['key'],theme=r['theme'],image=frame['name'],sha256=H(b),measuredBackground=bg,conservative20thStrongestPixel=ink,positiveContrastLowerOrder=contrast))
 c.thumbnail((306,62));out.paste(c,((i%2)*309,(i//2)*64))
assert len(records)==14
print(json.dumps(records))

