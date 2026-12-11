#!/usr/bin/env python3
"""Collect verified originals, not synthetic renderings or automatic acceptance. Each stock has 40 distinct actual views."""
import pathlib,zipfile,json,io,hashlib,itertools,re,sys
from PIL import Image,ImageDraw
H=lambda b:hashlib.sha256(b).hexdigest();base=pathlib.Path(sys.argv[1]);out=pathlib.Path('evidence/visible-atlas');out.mkdir(parents=True,exist_ok=True)
spec=json.loads((pathlib.Path(__file__).parent/'fb55_visible_original_list.json').read_text());ids=[r['key'] for r in json.loads((pathlib.Path(__file__).parent/'visible_four_stocks.json').read_text())];assert len(ids)==4
index={'sourceRun':48719302682,'sourceProduct':'b1afd9124632da9e9bc72bf58760d3f3c3fbf927','output':'Raw original remains on its source artifact. Cells are for human review, not an automatic visual approval. Native central crops remain available in the source ZIP.','rows':{k:[] for k in ids}};images={}
for a in spec:
 zz=(base/(str(a['id'])+'.zip')).read_bytes();assert H(zz)==a['sha256'];z=zipfile.ZipFile(io.BytesIO(zz));rp=next(i for i in z.namelist() if i.endswith('/report.json'));raw=z.read(rp);r=json.loads(raw);assert r['product']=='b1afd9124632da9e9bc72bf58760d3f3c3fbf927' and r['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE' and len(r['rows'])==4 and r['dpr']==1
 root=rp.rsplit('/',1)[0];host=r['host'];theme=r['theme'];w,h=r['viewport'];cal=r['networkCalibration'];assert host!='file' or ('ERR_INTERNET_DISCONNECTED' in cal['offline'] and cal['online']==200 and cal['routeHandlers']==False)
 for q in r['rows']:
  k=q['key'];assert k in ids and len(q['images'])==2 and q['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE' and q['initial']['t']==0 and q['initial']['mode']=='photoelectric'
  for i in q['images']:
   name=root+'/'+i['name'];blob=z.read(name);assert H(blob)==i['sha256'] and len(blob)==i['bytes'];im=Image.open(io.BytesIO(blob));im.load();assert im.size==(w,h);pos=(k,host,theme,w,i['role']);assert pos not in images
   # retain only thumbnails in memory, not hundreds of 4K frames at full resolution
   thumb=im.convert('RGB');thumb.thumbnail((580,326),Image.Resampling.LANCZOS);images[pos]=thumb
   index['rows'][k].append({'host':host,'theme':theme,'viewport':[w,h],'role':i['role'],'requested':q['initial'],'image':name,'bytes':len(blob),'sha256':H(blob),'reportSHA':H(raw),'sourceArchiveSHA':a['sha256'],'artifact':a['id'],'studio':q['studio'],'stage':q['stage']})
for k,host in itertools.product(ids,['web','file']):
 sheet=Image.new('RGB',(2*590,10*356),'#dce3e9');draw=ImageDraw.Draw(sheet)
 for ri,(theme,w) in enumerate(itertools.product(['chalkboard','projector'],[1024,1280,1920,2560,3840])):
  for col,role in enumerate(['studio','presentation']):
   im=images[(k,host,theme,w,role)];xx=col*590+3;yy=ri*356+3;draw.text((xx,yy),f'{k} | {host} | {theme} | {w} | {role}',fill='black');sheet.paste(im,(xx,yy+18))
 sheet.save(out/(k+'--'+host+'.jpg'),quality=90,optimize=True)
assert len(images)==160
for k in ids:assert len(index['rows'][k])==40
(out/'index.json').write_text(json.dumps(index,indent=2)+'\n')
print(len(images),'non-fabricated originals,',len(ids),'exact lesson IDs, eight browseable sheets.')
