from pathlib import Path
import os,json,hashlib,zipfile,io,subprocess,shutil,math
from PIL import Image,ImageDraw,ImageFont
a01=Path(os.environ['A01']);out=Path('review');out.mkdir();tmp=Path(os.environ['RUNNER_TEMP'])/'only-wave-classroom-bundles';tmp.mkdir();P='cf3a613aa2cf696c00306b7315b6c5a35aca7839';rows=json.loads((a01/'cf3a_19_wave_stocks.json').read_text());K={r['key']:r['model'] for r in rows};assert len(K)==19 and set(K.values())=={'wave-vibration-coupling','wave-2d-ripple-fdtd'};groups=json.loads((a01/'cf3a_wave_40_original_archive_pins.json').read_text());h=lambda b:hashlib.sha256(b).hexdigest()
def bound(q):
 p=tmp/(str(q['id'])+'.zip')
 with p.open('wb') as f:subprocess.run(['gh','api','repos/riyuewuxing/PhysForge/actions/artifacts/'+str(q['id'])+'/zip'],stdout=f,check=True)
 assert h(p.read_bytes())==q['digest'];return zipfile.ZipFile(p)
W={1024:571,1280:720,1920:1080,2560:1440,3840:2160}
cells={k:[] for k in K}; thumbs=tmp/'thumb';thumbs.mkdir();fonts=ImageFont.load_default()
for grp,lanes in groups.items():
 host,w,theme=grp.split('-');w=int(w);height=W[w]
 for typename,pin in lanes.items():
  with bound(pin) as z:
   rn=next(n for n in z.namelist() if n.endswith('/report.json'));rb=z.read(rn);rep=json.loads(rb);assert rep['product']==P and rep['source']==pin['source'] and rep['viewport']==[w,height] and rep['dpr']==1 and rep['host']==host and rep['theme']==theme
   if host=='file':assert rep['networkCalibration']['online']==200 and 'ERR_INTERNET_DISCONNECTED' in rep['networkCalibration']['offline'] and not rep['networkCalibration']['routeHandlers']
   target=[q for q in rep['rows'] if (q['key']=='fdtd-overlap-invalid')==(typename=='refusal')];assert len(target)==(1 if typename=='refusal' else 18)
   for q in target:
    k=q['key'];assert K[k]==q['model'] and not q['errors'] and q['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE';nst=0 if typename=='refusal' else 97 if q['model']=='wave-vibration-coupling' else 150
    assert q['nativeSteps']==nst and abs(q['initial']['t']-nst/60)<1e-8 and q['origin']['t']==0 and len(q['images'])==2
    if typename=='refusal':assert q['initial']['solverSteps']==q['initial']['physicalField']==0 and q['stage']['marked']>=50 and q['studio']['marked']>=50
    for img in q['images']:
     role=img['role'];pose=q['studio' if role=='studio' else 'stage'];assert role in {'studio','presentation'} and pose['viewport']==[w,height] and pose['dpr']==1
     n=rn.rsplit('/',1)[0]+'/'+img['name'];b=z.read(n);im=Image.open(io.BytesIO(b)).convert('RGB');assert im.size==(w,height) and h(b)==img['sha256'] and len(b)==img['bytes']
     # Review copies are labelled and downsampled. Original source remains separate, unmodified, hash-checked full-resolution PNG.
     im.thumbnail((530,300),Image.Resampling.LANCZOS);fn=grp+'__'+k+'__'+role+'.jpg';im.save(thumbs/fn,quality=94,subsampling=0)
     cells[k].append(dict(archive=pin['archive'],zipSHA=pin['digest'],source=pin['source'],report=rn,reportSHA=h(rb),file=n,sha256=h(b),bytes=len(b),host=host,theme=theme,W=w,H=height,role=role,time=q['initial'],surface=pose,thumb=fn))
for k,cs in cells.items():
 assert len(cs)==40 and len({(q['host'],q['theme'],q['W'],q['role']) for q in cs})==40
 for host in ['web','file']:
  for theme in ['chalkboard','projector']:
   o=Image.new('RGB',(1080,5*330+35),'#101620');dr=ImageDraw.Draw(o);dr.text((10,9),k+'  '+host+'  '+theme+' : authentic same time / native first-party captures | L studio, R presentation',fill='white',font=fonts)
   for idx,width in enumerate(W):
    for j,role in enumerate(['studio','presentation']):
     q=next(q for q in cs if (q['host'],q['theme'],q['W'],q['role'])==(host,theme,width,role));im=Image.open(thumbs/q['thumb']);y=35+330*idx;dr.text((8+j*540,y),str(width)+'x'+str(q['H'])+'; '+role+'; physical t='+format(q['time']['t'],'.6f'),fill='white',font=fonts);o.paste(im,(4+j*540,y+21))
   o.save(out/(k+'__'+host+'__'+theme+'.jpg'),quality=93,subsampling=0)
 for c in cs:del c['thumb']
(out/'index.json').write_text(json.dumps({'product':P,'source':os.environ['GITHUB_SHA'],'collection':'All 760 raw images checked by SHA. Montage generation is NOT visual acceptance. All 19 model assignments remain separate.','nativePositiveRun':48751744715,'negativeRun':48753380747,'rows':cells},indent=2)+'\n');print('Exact raw post-capture controls and 76 review panels compiled:',sum(map(len,cells.values())))
