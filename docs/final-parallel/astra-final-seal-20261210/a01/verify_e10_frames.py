from PIL import Image,ImageChops,ImageStat
from pathlib import Path
import hashlib,json
o=Path('evidence/profile')
r=json.loads((o/'profile.json').read_text())
b=r['stageBox']
x,y,w,h=[b[k] for k in ('x','y','width','height')]
rect=(int(x+.25*w),int(y+.23*h),int(x+.73*w),int(y+.78*h))
last=None; substantial=0; rows=[]
for f in r['compositor']:
 p=o/'frames'/f['name']
 assert hashlib.sha256(p.read_bytes()).hexdigest()==f['sha256']
 im=Image.open(p).convert('RGB')
 assert im.size==tuple(r['viewport'])
 a=im.crop(rect).resize((120,80),Image.Resampling.BOX)
 diff=0 if last is None else sum(ImageStat.Stat(ImageChops.difference(a,last)).mean)/3
 if diff>.08:substantial+=1
 rows.append({'name':f['name'],'timestamp':f['timestamp'],'stageRGB120x80Sha256':hashlib.sha256(a.tobytes()).hexdigest(),'meanAbsolute8BitChange':diff})
 last=a
res={'stageRect':rect,'note':'Compositor-capture arm only; JPEG/downsample differences audited. Not native presentation rate. Physical and draw timing use a separate arm.','distinctCropSHA':len({x['stageRGB120x80Sha256'] for x in rows}),'substantialTransitions':substantial,'frameCount':len(rows),'rows':rows}
(o/'compositor-proof.json').write_text(json.dumps(res,indent=2)+'\n')
print('Native stage crop:',len(rows),'Chrome frames;',substantial,'substantial changes.')
assert substantial>=2
