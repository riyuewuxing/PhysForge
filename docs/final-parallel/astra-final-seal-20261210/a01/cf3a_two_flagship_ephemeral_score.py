from PIL import Image
from pathlib import Path
import json,hashlib
g=Path('evidence/gold');old=Path('baseline/gold');o={}
for m in ['E04','B3']:
 reference=old/(m+'-reference.png'); candidate=g/(m+'-matched.png');previous=old/(m+'-matched.png');rs={}
 for name,source in [('reference',reference),('baseline',previous),('trial',candidate)]:
  im=Image.open(source).convert('RGB');assert im.size==(1024,571);p=im.load()
  if m=='E04':
   yy=[y for y in range(85,391) if sum(1 for x in range(176,277) if min(p[x,y])>96 and max(p[x,y])-min(p[x,y])<50)>65];groups=[]
   for y in yy:
    if not groups or y>groups[-1][-1]+4:groups.append([])
    groups[-1].append(y)
   assert len(groups)==2,(name,groups)
   cy=[(min(z)+max(z))/2 for z in groups];xscore=[sum(1 for y in range(191,286) if p[x,y][2]>130 and p[x,y][1]>135 and p[x,y][0]+35<p[x,y][1]) for x in range(335,640)];mx=max(xscore);xs=[x+335 for x,v in enumerate(xscore) if v>=mx*.9];rs[name]={'railCenters':cy,'railSeparation':cy[1]-cy[0],'rodCenter':(min(xs)+max(xs))/2,'inkSHA':hashlib.sha256(source.read_bytes()).hexdigest()}
  else:
   xs=[x for x in range(195,800) if sum(1 for y in [202,216,229,242,258] if p[x,y][2]-p[x,y][0]>=22 and p[x,y][2]>61)>=3];groups=[]
   for x in xs:
    if not groups or x>groups[-1][-1]+1:groups.append([])
    groups[-1].append(x)
   wide=[b for b in groups if len(b)>20];rs[name]={'tintLeft':min(x[0] for x in wide),'tintRight':max(x[-1] for x in wide),'inkSHA':hashlib.sha256(source.read_bytes()).hexdigest()}
 rs['measure']='Point comparisons are technical evidence, not image equality or formal approval';o[m]=rs
 a=Image.open(reference).convert('RGB');b=Image.open(previous).convert('RGB');c=Image.open(candidate).convert('RGB');trip=Image.new('RGB',(1024*3,571));trip.paste(a,(0,0));trip.paste(b,(1024,0));trip.paste(c,(2048,0));trip.save(g/(m+'-reference-before-after.png'))
(g/'geometry-score.json').write_text(json.dumps(o,indent=2))
oldS=json.loads((old/'result.json').read_text());newS=json.loads((g/'result.json').read_text());
for s in newS['rows']:
 a=next(r for r in oldS['rows'] if r['id']==s['id']);assert s['rendered'] and s['clock']['nativeSteps']==a['clock']['nativeSteps'] and s['clock']['measured']==a['clock']['measured'];field='physics' if s['id']=='B3' else 'actualReadings';assert a[field]==s[field],(s['id'],a[field],s[field])
print(json.dumps(o,indent=2))
