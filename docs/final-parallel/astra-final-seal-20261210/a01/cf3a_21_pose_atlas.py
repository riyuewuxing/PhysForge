import json,pathlib,zipfile,io,sys,hashlib,itertools
from PIL import Image,ImageDraw
root=pathlib.Path(sys.argv[1]);d=pathlib.Path(__file__).parent;out=pathlib.Path('evidence/review-atlas');out.mkdir(parents=True,exist_ok=True); h=lambda b:hashlib.sha256(b).hexdigest();keys={x['key']:x['model'] for x in json.loads((d/'unsigned_classroom_21.json').read_text())};assert len(keys)==21;rep={'product':'cf3a613aa2cf696c00306b7315b6c5a35aca7839','rows':{k:{'short':[],'b442Large':[]} for k in keys},'review':'Current compact rolling originals are taken on CF3A. Other 18 short originals were measured on FB55; presentation and both actual stock dependencies AND each full pupil HTML are identical on CF3A, independently indexed at run 48744116572. The 504 large poses predate this edit, not new captures. Only geometry outside each documented changed source predicate may be reused.'};thumbs={}
for a in json.loads((d/'cf3a_21_atlas_inputs.json').read_text()):
 bb=(root/(str(a['id'])+'.zip')).read_bytes();assert h(bb)==a['sha256'];z=zipfile.ZipFile(io.BytesIO(bb))
 if a['use']=='prior504':
  raw=z.read('atlas/840-named-original-index.json');assert h(raw)=='1c353a6af37121fc346ca85ad302b3a62b313b089b1fe01eb2ee77293a280574';j=json.loads(raw);assert j['originalPNGs']==840 and not j['missing']
  for q in j['originals']:
   if q['W']<1920:continue
   k=q['stock'];m=keys[k];p=q['pose'];w,hg=p['w'],p['h'];assert q['H']>800;hit=(m=='exp-electrical-error-lab' and w>=590 and hg>=300 and (hg<=520 or (w>=950 and hg<=675))) or (m=='comp-rigid-rolling-slip' and 900<=w<=1320 and 445<=hg<=675) or (m=='builder-custom-ode-lab' and k=='harmonic-undamped' and 900<=w<=1040 and 450<=hg<=550);assert not hit,(k,w,hg)
   rep['rows'][k]['b442Large'].append({i:q[i] for i in ['W','H','host','theme','role','archive','file','reportSHA256','imageSHA256','pose']})
  continue
 rp=next(n for n in z.namelist() if n.endswith('report.json'));raw=z.read(rp);j=json.loads(raw);assert j['product']==('fb5542558debd156d15a77881deb31f5420acde4' if a['use']=='unchanged18' else rep['product']);assert j['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE' and len(j['rows'])==(21 if a['use']=='unchanged18' else 3);pa=rp.rsplit('/',1)[0]+'/';host=j['host'];w,hg=j['viewport'];theme=j['theme'];assert j['dpr']==1 and w in (1024,1280)
 if host=='file':c=j['networkCalibration'];assert c['online']==200 and 'ERR_INTERNET_DISCONNECTED' in c['offline'] and not c['routeHandlers']
 for q in j['rows']:
  k=q['key'];assert keys[k]==q['model'] and q['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE' and not q['errors'] and len(q['images'])==2
  if a['use']=='unchanged18' and q['model']=='comp-rigid-rolling-slip':continue
  for i in q['images']:
   role=i['role'];f=pa+i['name'];b=z.read(f);assert len(b)==i['bytes'] and h(b)==i['sha256'];im=Image.open(io.BytesIO(b)).convert('RGB');assert im.size==(w,hg);loc=(k,host,w,theme,role);assert loc not in thumbs;im.thumbnail((406,228),Image.Resampling.LANCZOS);thumbs[loc]=im;rep['rows'][k]['short'].append({'host':host,'w':w,'theme':theme,'role':role,'measuredOn':j['product'],'artifact':a['id'],'archiveHash':a['sha256'],'report':h(raw),'file':f,'sha256':i['sha256'],'pose':q['studio' if role=='studio' else 'stage']})
for k in keys:
 sh=Image.new('RGB',(832,2016),'#f1f2f3');draw=ImageDraw.Draw(sh)
 for y,(host,theme,w) in enumerate(itertools.product(['web','file'],['chalkboard','projector'],[1024,1280])):
  for x,role in enumerate(['studio','presentation']):
   xx=x*416+2;yy=y*252+2;draw.text((xx,yy),f'{k} | {host} | {w} | {theme} | {role}',fill='black');sh.paste(thumbs[k,host,w,theme,role],(xx,yy+17))
 sh.save(out/(k+'.jpg'),quality=87,optimize=True);assert len(rep['rows'][k]['short'])==16 and len(rep['rows'][k]['b442Large'])==24
# Cross-stock subgroup sheets aid visual comparison; the single-key sheets and original native PNGs remain indexed.
for m in sorted(set(keys.values())):
 cohort=[k for k,v in keys.items() if v==m]
 for host,theme in itertools.product(['web','file'],['chalkboard','projector']):
  sh=Image.new('RGB',(4*254,len(cohort)*162),'#f1f2f3');draw=ImageDraw.Draw(sh)
  for y,k in enumerate(cohort):
   for x,(w,role) in enumerate(itertools.product([1024,1280],['studio','presentation'])):
    im=thumbs[k,host,w,theme,role].copy();im.thumbnail((250,140),Image.Resampling.LANCZOS);xx=x*254;yy=y*162;draw.text((xx,yy),f'{k[:25]} {w} {role[0]}',fill='black');sh.paste(im,(xx,yy+15))
  sh.save(out/(m+'--'+host+'--'+theme+'.jpg'),quality=87,optimize=True)
assert len(thumbs)==336;(out/'index.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2)+'\n');print('336 authenticated short and 504 separately identified outside-predicate historical pictures; no inferred whole-key success')
