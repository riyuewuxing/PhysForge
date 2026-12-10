import sys,json,pathlib,io,hashlib
from PIL import Image,ImageDraw
p=pathlib.Path(sys.argv[1]);r=json.loads((p/'report.json').read_text())
for model in sorted({q['model'] for q in r['rows']}):
 qs=[q for q in r['rows'] if q['model']==model]
 for role in ('studio','presentation'):
  canvas=Image.new('RGB',(1200,270*((len(qs)+2)//3)),(235,237,240));draw=ImageDraw.Draw(canvas)
  for i,q in enumerate(qs):
   meta=next((a for a in q['images'] if a['role']==role),None)
   if not meta:continue
   f=p/meta['name'];buf=f.read_bytes();assert hashlib.sha256(buf).hexdigest()==meta['sha256'];im=Image.open(io.BytesIO(buf));im.thumbnail((390,235));x=(i%3)*400;y=(i//3)*270;canvas.paste(im,(x,y));draw.text((x+2,y+236),q['key']+' '+role,fill='black')
  canvas.save(p/(model+'--'+role+'.jpg'),quality=86)
