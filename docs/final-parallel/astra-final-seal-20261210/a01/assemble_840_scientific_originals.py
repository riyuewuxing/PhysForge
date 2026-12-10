import sys,json,os,io,pathlib,hashlib,collections,csv
from PIL import Image,ImageDraw,ImageFont
root=pathlib.Path('download');out=pathlib.Path('evidence/atlas');out.mkdir(parents=True,exist_ok=True)
cases=json.loads((pathlib.Path(os.environ['A01'])/'unsigned_classroom_21.json').read_text());allowed={(q['model'],q['key']) for q in cases};assert len(allowed)==21
driver=os.environ['GITHUB_SHA'];product=os.environ['PF_PRODUCT'];runs=json.loads(pathlib.Path('evidence/sources.json').read_text());catalog={}
for row in runs:
 for a in row['artifacts']:
  catalog[a['name']]={'id':a['id'],'zip':a['digest'],'run':row['id'],'driver':row['driver'],'origin':'https://github.com/riyuewuxing/PhysForge/actions/runs/'+str(row['id'])+'/artifacts/'+str(a['id'])}
H=lambda b:hashlib.sha256(b).hexdigest()
rows={};kept_negative=[];counts=collections.Counter();negative_count=0;hashes={};pindex={}
for ardir in root.iterdir():
 if not ardir.is_dir():continue
 ar=catalog[ardir.name]
 for path in ardir.rglob('report.json'):
  report=json.loads(path.read_text());assert report['source']==ar['driver'] and report['product']==product, path
  W,HH=report['viewport'];host,theme=report['host'],report['theme'];hh=H(path.read_bytes())
  assert host in ('file','web') and theme in ('chalkboard','projector') and (W,HH) in {(1024,571),(1280,720),(1920,1080),(2560,1440),(3840,2160)} and report['dpr']==1
  if host=='file':assert report['networkCalibration']['online']==200 and 'ERR_INTERNET_DISCONNECTED' in report['networkCalibration']['offline'] and not report['networkCalibration']['routeHandlers']
  for r in report['rows']:
   model,key=r['model'],r['key'];assert (model,key) in allowed
   if r['status']!='PASS_SCOPED_TRUE_STUDIO_AND_STAGE':
    negative_count+=1;kept_negative.append({'model':model,'key':key,'host':host,'theme':theme,'width':W,'source':ar,'error':r.get('failure'),'originals':[{'name':o['name'],'sha256':o['sha256']} for o in r.get('images',[])]});continue
   assert not r['errors'] and set(v['role'] for v in r['images'])=={'studio','presentation'}
   for im in r['images']:
    p=path.parent/im['name'];raw=p.read_bytes();assert H(raw)==im['sha256'] and len(raw)==im['bytes'];pic=Image.open(io.BytesIO(raw));assert pic.format=='PNG' and pic.size==(W,HH);pic.verify()
    ident=(model,key,W,theme,host,im['role']);assert ident not in rows,ident
    rows[ident]={'stock':key,'model':model,'role':im['role'],'W':W,'H':HH,'theme':theme,'host':host,'driver':ar['driver'],'product':product,'archive':ar['origin'],'archiveSHA256':ar['zip'],'file':str(p.relative_to(ardir)),'reportSHA256':hh,'imageSHA256':im['sha256'],'bytes':len(raw),'initialNamedHTML':r.get('individualHTML'),'pose':r['studio'] if im['role']=='studio' else r['stage'],'heading':r.get('heading'),'nativeBrowserFullscreenRequestedByProduct':r.get('nativeFullscreenTriggeredByProduct')};pindex[ident]=p;counts[ar['run']]+=1
expected={(m,k,w,t,h,role) for m,k in allowed for w in [1024,1280,1920,2560,3840] for t in ['chalkboard','projector'] for h in ['file','web'] for role in ['studio','presentation']}
missing=sorted(expected-set(rows));assert not(set(rows)-expected)
base={'driver':driver,'product':product,'originalPNGs':len(rows),'required':len(expected),'missing':missing,'sourceCellCounts':counts,'oldGuardFailuresNotRebranded':kept_negative,'humanReview':'NOT_ASSERTED_BY_THIS_INDEX: contacts require real inspection','originals':[rows[k] for k in sorted(rows)]};(out/'840-named-original-index.json').write_text(json.dumps(base,indent=2,ensure_ascii=False)+'\n')
assert not missing and len(rows)==840,(len(rows),len(missing),missing[:6])
with (out/'840-originals.tsv').open('w') as f:
 w=csv.writer(f,delimiter='\t');w.writerow(['model','key','W','H','theme','host','role','source','original','archive','sha256']);w.writerows([r['model'],r['stock'],r['W'],r['H'],r['theme'],r['host'],r['role'],r['driver'],r['file'],r['archive'],r['imageSHA256']] for r in base['originals'])
black=(26,33,40);back=(239,242,245)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18)
for model,key in sorted(allowed):
 for role in ['studio','presentation']:
  board=Image.new('RGB',(2000,1600),back);dr=ImageDraw.Draw(board);dr.text((12,4),key+' | '+role+' | Web chalk / Web projector / file chalk / file projector | exact native pixels in index',font=font,fill=black)
  for i,w in enumerate([1024,1280,1920,2560,3840]):
   for j,(host,theme) in enumerate([('web','chalkboard'),('web','projector'),('file','chalkboard'),('file','projector')]):
    ident=(model,key,w,theme,host,role);p=pindex[ident];im=Image.open(p).convert('RGB');im.thumbnail((490,270),Image.Resampling.LANCZOS);x=j*500+5;y=35+i*311;board.paste(im,(x,y));dr.text((x,y+270),str(w)+' | '+host+' | '+theme,font=font,fill=black)
  board.save(out/(key+'--'+role+'.jpg'),quality=88,optimize=True)
print(json.dumps({'currentNamedPNGs':len(rows),'contactSheets':len(list(out.glob('*.jpg'))),'archivedOldPartialHolds':negative_count,'miss':missing,'nativeImageHashesVerified':len(rows),'scope':'Provenance, rendered geometry and confirmed classroom state; visual acceptance still needs a real look, no formal or hardware signoff.'}))
