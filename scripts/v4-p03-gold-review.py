from PIL import Image,ImageOps,ImageDraw
import json,os,base64,io,hashlib
from pathlib import Path
src=next(Path('artifacts/p03-gold-input').rglob('ui-reference-t01-gold')); out=Path('artifacts/p03-gold-review'); out.mkdir(exist_ok=True)
r=json.loads((src/'report.json').read_text()); result=[]
for row in r['rows']:
    tag='fullscreen-body' if row['mode']=='fullscreen' else 'workbench-initial'
    asset=next((x for x in row['files'] if x['tag']==tag),row['files'][-1] if row['mode']=='fullscreen' else row['files'][0])
    for x in row['files']: assert hashlib.sha256((src/x['name']).read_bytes()).hexdigest()==x['sha256']
    ref=src/('reference-'+row['gold']); assert hashlib.sha256(ref.read_bytes()).hexdigest()==row['referenceSha256']
    a=Image.open(ref).convert('RGB'); b=Image.open(src/asset['name']).convert('RGB'); assert b.size==(1024,571)
    size=(1024,571); a=ImageOps.contain(a,size); comb=Image.new('RGB',(2048,571));comb.paste(a,(0,0));comb.paste(b,(1024,0));comb.save(out/(row['model']+'.webp'),quality=90)
    mini=comb.resize((1200,335),Image.Resampling.LANCZOS);buf=io.BytesIO();mini.save(buf,format='WEBP',quality=76);bb=buf.getvalue()
    result.append(dict(model=row['model'],capture=asset['name'],sha256=asset['sha256'],frame=asset['tag'],gold=ref.name,copySHA256=hashlib.sha256(bb).hexdigest()))
    encoded=base64.b64encode(bb).decode()
    for ix in range(0,len(encoded),6500): print('P03_GOLD_CHUNK',row['model'],ix,encoded[ix:ix+6500])
(out/'binding.json').write_text(json.dumps(result,indent=2))
