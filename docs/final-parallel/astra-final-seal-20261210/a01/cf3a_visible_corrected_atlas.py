import pathlib,zipfile,json,io,hashlib,itertools,sys
from PIL import Image,ImageDraw
H=lambda b:hashlib.sha256(b).hexdigest(); d=pathlib.Path(__file__).parent; root=pathlib.Path(sys.argv[1]); out=pathlib.Path('evidence/visible-atlas');out.mkdir(parents=True,exist_ok=True);cfg=json.loads((d/'cf3a_visible_atlas_inputs.json').read_text());keys=[x['key'] for x in json.loads((d/'visible_four_stocks.json').read_text())];assert len(keys)==4
report={'product':'cf3a613aa2cf696c00306b7315b6c5a35aca7839','prior':'b1afd9124632da9e9bc72bf58760d3f3c3fbf927','rows':{k:{'current':[],'priorLarge':[],'beforeInk':[]} for k in keys},'interpretation':'64 newly reconstructed short native frames and 64 actual opened cathode images. Larger poses are previous images, not new captures. Predicate below checks the actual recorded camera bounds for the only changed visible-light layout branch.'}; thumbs={};before={};after={}
for a in cfg:
 b=(root/(str(a['id'])+'.zip')).read_bytes();assert H(b)==a['sha256']; z=zipfile.ZipFile(io.BytesIO(b));
 if a['role']=='previous':
  raw=z.read('index.json');assert H(raw)=='63fdf32b5f527014493f30a58e61efc5cf848292370dda6d3efceca4458b8ba1';r=json.loads(raw)
  for k in keys:
   for q in r['rows'][k]:
    if q['viewport'][0]<1920:continue
    p=q['studio' if q['role']=='studio' else 'stage'];w=p['w'];h=p['h'];hit=640<=w<=1000 and 410<=h<=535;assert not hit,(k,w,h);report['rows'][k]['priorLarge'].append({**q,'shortRuleActive':hit,'sourceIndex':H(raw)})
  continue
 p=next(n for n in z.namelist() if n.endswith('report.json'));raw=z.read(p);r=json.loads(raw);pa=p.rsplit('/',1)[0]+'/'
 if a['role']=='beforeInk':
  assert r['product']=='fb5542558debd156d15a77881deb31f5420acde4'
  for q in r['rows']:
   k=q['key'];assert k in keys and q['cut'] and q['variant'] in ['studio','presentation'];im=q['image'];img=z.read(pa+im['name']);assert H(img)==im['sha256'];report['rows'][k]['beforeInk'].append({'artifact':a['id'],'report':H(raw),'scope':r['host'],'mode':q['variant'],'intersections':q['cut'],'image':im['sha256']})
   if q['variant']=='studio':before[(k,r['host'])]=Image.open(io.BytesIO(img)).convert('RGB')
  continue
 assert r['product']==report['product'] and r['dpr']==1 and r['status']=='PASS_SCOPED_TRUE_STUDIO_AND_STAGE' and len(r['rows'])==4;host=r['host'];theme=r['theme'];w,h=r['viewport'];assert w in [1024,1280]
 if host=='file':assert r['networkCalibration']['online']==200 and 'ERR_INTERNET_DISCONNECTED' in r['networkCalibration']['offline'] and not r['networkCalibration']['routeHandlers']
 for q in r['rows']:
  k=q['key'];assert k in keys and q['initial']['mode']=='photoelectric' and q['initial']['nm'] in [405,650] and q['initial']['t']==0 and len(q['images'])==len(q['editors'])==2
  for v in q['images']:
   role=v['role'];rb=z.read(pa+v['name']);assert H(rb)==v['sha256'] and len(rb)==v['bytes'];im=Image.open(io.BytesIO(rb)).convert('RGB');assert im.size==(w,h);ed=next(y for y in q['editors'] if y['role']==role);eb=z.read(pa+ed['file']);assert H(eb)==ed['sha256'] and len(eb)==ed['bytes'] and ed['point']['hit'];assert Image.open(io.BytesIO(eb)).size==(w,h)
   rp=report['rows'][k]['current'];rp.append({'artifact':a['id'],'archive':a['sha256'],'report':H(raw),'host':host,'theme':theme,'viewport':[w,h],'role':role,'state':q['initial'],'image':pa+v['name'],'sha256':v['sha256'],'editor':ed,'pose':q['studio' if role=='studio' else 'stage']});pos=(k,host,theme,w,role);assert pos not in thumbs
   if w==1024 and theme=='projector' and role=='studio':after[(k,host)]=im.copy()
   im.thumbnail((430,241),Image.Resampling.LANCZOS);thumbs[pos]=im
for k,host in itertools.product(keys,['web','file']):
 sh=Image.new('RGB',(880,4*262),'#edf0f0');dr=ImageDraw.Draw(sh)
 for i,(theme,w) in enumerate(itertools.product(['chalkboard','projector'],[1024,1280])):
  for j,role in enumerate(['studio','presentation']):
   t=thumbs[k,host,theme,w,role];x=j*440+2;y=i*262+2;dr.text((x,y),f'{k} | {host} | {w} | {theme} | {role}',fill='black');sh.paste(t,(x,y+17))
 sh.save(out/(k+'--'+host+'.jpg'),quality=87,optimize=True)
 box=(75,119,395,305) if host=='web' else (86,165,397,340);a=before[k,host].crop(box);b=after[k,host].crop(box);p=Image.new('RGB',(a.width*2+4,a.height+17),'white');dr=ImageDraw.Draw(p);dr.text((0,0),'BEFORE | '+k+' | '+host,fill='black');dr.text((a.width+4,0),'CURRENT | 1024 projector | original 1:1 crop',fill='black');p.paste(a,(0,17));p.paste(b,(a.width+4,17));p.save(out/(k+'--'+host+'--native-pair.jpg'),quality=94)
assert all(len(q['current'])==16 and len(q['priorLarge'])==24 and len(q['beforeInk'])==4 for q in report['rows'].values());(out/'index.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('64 new frame originals +64 actual owner-open images +96 bound prior large images +16 known before-ink failures')
