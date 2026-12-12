# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()
P='c000322dac8fcc63cab42a9fd6049c3f890b8d66';S='8560e1b8c7ef5238a1a73a13c9b6349b3adc8e3f';out={'zip':digest,'reports':{},'summaries':{}}
def get(f):
 b=z.read(f);x=json.loads(b);out['reports'][f]=H(b)
 if 'product' in x: assert x['product']==P
 if 'source' in x: assert x['source']==S
 if 'runner' in x: assert x['runner']==S
 return x
for f in names:
 if f.endswith('unit-discovery.json'):
  g=get(f);l=g['rows'];assert len(l)==g['files']==g['found']==209 and len(set(r['file']for r in l))==209 and sum(r['passing']for r in l)==g['passes']==1224 and all(r['discovery']==1 and r['passing']==r['assertions']>0 and r['status']=='passed'for r in l);v=z.read('p03-closure-static/vitest.json');assert H(v)==g['rawSha256'] and json.loads(v)['numPassedTests']==1224 and json.loads(v)['success'];out['summaries']['static']={k:v for k,v in g.items()if k!='rows'};out['summaries']['historical']=get('p03-closure-static/canonical-status.json');out['summaries']['allowed']=get('p03-closure-static/allowed-status.json')
 elif f.endswith('separate-original-and-current-B4-gates.json'):
  g=get(f);b=g['currentCompanion'];A=b['sameTwo']+b['additionalFour'];assert len(A)==6 and g['immutableHistoricalCanonical']['exit']==1
  for t in A:
   data=z.read(t['file'].removeprefix('artifacts/'));assert len(data)==t['bytes']<2500000 and H(data)==t['sha256']
  out['summaries']['B4']=g
  for k in ['root','pages']:
   d=get('p03-closure-build/'+k+'.json');h=H(z.read('p03-closure-build/'+k+'.SHA256SUMS'));assert h==d['manifestSha256'] and d['gzip']<350000 and d['count']==648;out['summaries'][k]=d
 elif f=='gold/result.json':
  g=get(f);assert len(g['rows'])==4 and set(r['id']for r in g['rows'])=={'E04','E10','B2','B3'}
  out['summaries']['gold']=g;out['pictures']={k:H(z.read(k))for k in names if k.endswith('.png')}
 elif f=='report.json':
  g=get(f);assert len(g['images'])==28 and len(g['rows'])==14
  for t in g['images']:assert H(z.read(t['name']))==t['sha256']
  assert all(x['before']==x['returned'] and x['tested']['candidateClean'] and not x['tested']['anyHorizontalScroll'] and not x['errors']for x in g['rows'])
  out['summaries']['rail']={'W':g['W'],'images':g['images'],'base':g['base'],'rows':[dict(key=t['key'],theme=t['theme'],status=t['status'],tested=t['tested'])for t in g['rows']]}
 elif f.endswith('/report.json')or f.endswith('/vault-report.json')or f.endswith('/second-decode.json'):
  g=get(f)
  if f=='direct/report.json':
   assert g['base']=='776c8fd03ac4644f51f71c00d2f972cdb2202fc0ced766d42d1dafd467065807' and len(g['rows'])==8
   for x in g['rows']:
    assert not x.get('errors')and not x.get('failure')and x['afterReset']==x['revisions'][-1]['sol']
   for i in g['images']:assert H(z.read('direct/'+i['name']))==i['sha256']
   out['measured']=[dict(key=x['key'],theme=x['theme'],initial=x['oracle'],revisions=[t['sol']for t in x['revisions']],after=x['afterReset'])for x in g['rows']]
   out['photos']=g['images']
  if f.startswith(('pwa-vault/','p03-benign-presenter')):
   assert len(g['checks'])==(9 if f.startswith('pwa')else 8)and all(t['ok'] for t in g['checks']) and not g['errors']
   out['summaries'][f]={'checks':[t['label']for t in g['checks']]}
  elif f.startswith('recovery-'):
   assert len(g['rows'])==8;out['summaries'][f]=[t['test'] for t in g['rows']]
  elif f.startswith('p03-safe-export/'):
   assert g['status'].startswith('PASS');out['summaries'][f]={k:g[k] for k in ['status','basePrefix','perf','objects']}
  elif f.startswith('byok-audit/'):
   out['summaries'][f]=list(g['checks'])
  elif f.startswith('exports-'):
   assert len(g['rows'])==4
   out['summaries'][f]=[{k:x[k] for k in ['key','held','decoded','unique','status'] if k in x}for x in g['rows']]
   if f.endswith('second-decode.json'):assert all(t['held'] and t['decoded']>0 for t in g['rows'])
out['extras']={n:[len(z.read(n)),list(json.loads(z.read(n)))[:20]]for n in names if n.endswith('.json')and n not in out['reports']};out['n']=len(names)
if 'gas/report.json' in names:
 import math
 md={'kinetic-md-300-maxwell':(300,1,1),'md-400-pollen':(400,1,1),'md-fast-sample':(200,0,2)}
 def get(n):return json.loads(z.read(n))
 def valid(d,b):
  a=z.read(d+b['file']);assert H(a)==b['sha256'] and len(a)==b.get('bytes',len(a))
 def image(t):
  a=z.read('gas/'+t['name']);assert H(a)==t['sha256']and len(a)==t['bytes']
 def near(a,b):return abs(a-b)<1e-8*max(1,abs(a),abs(b))
 def info(q):
  s=z.read(q);return H(s),json.loads(s)
 o={'zip':digest,'rows':[]}
 if 'gas/report.json'in names:
  o['kind']='gesture';o['report'],g=info('gas/report.json');W=g['width'];o.update(width=W,base=g['base'],product=g['product'],runner=g['runner'])
  assert len(g['rows'])==14 and g['base']=='776c8fd03ac4644f51f71c00d2f972cdb2202fc0ced766d42d1dafd467065807'
  for b in g['rows']:
   assert b['status']=='MEASURED' and b.get('cold') and not b['errors']
   assert b['panel'] and any(a['hit'] for a in b['panel'])
   if b['theme']=='projector':assert all(a['ink']=='rgb(15, 23, 42)' and a['paper']=='rgb(241, 245, 249)' and a['ratio']>16.29 and a['opacity']=='1'for a in b['panel'])
   if b['key'] not in md:
    assert 'static'in b and len(b['images'])==1;image(b['images'][0]);o['rows'].append(b);continue
   N,c,v=md[b['key']];F=b['host']=='file';assert b['status']=='MEASURED' and b['cold'] and not b['errors']
   assert len(b['images'])==2+F and b['studio']['n']==b['drag']['gas']==N and b['studio']['tracer']==bool(c)
   if F:assert b['large']['hit'] and b['large']['hash']==b['studio']['hash'] and b['large']['ppm']>=b['studio']['ppm']*.99999
   for t in b['images']:image(t);assert Image.open(io.BytesIO(z.read('gas/'+t['name']))).size==(W,g['height'])
   assert b['studio']['hit'] and b['studio']['speed']==v and near(b['drag']['ratio'],(b['drag']['target']/v)**2)
   o['rows'].append(b)
 elif 'native-disconnect.json' in names:
  o['kind']='native';o['report'],g=info('direct-results/direct-t02-md-stock-gap-audit.json');o['network']=get('native-disconnect.json');o['authority']=get('source-authority.json')
  assert o['network']['routes']==0 and 'ERR_INTERNET_DISCONNECTED'in o['network']['reason'] and o['network']['online']==200
  for k,(N,c,v)in md.items():
   assert g['crossHostParity'][k]['status']=='PASS';v2=[]
   for h in ['web','offline']:
    r=g['environments'][h]['scenarios'][k];assert r['status']=='SCOPED_PASS' and r['selectedPreset']==k
    st=r['stock'];assert st['parameters']==r['actualPresetReset']['parameters'] and st['counts']['gas']==N and st['counts']['pollen']==c
    x=st['independent'];assert near(N*x['temperatureProxy'],x['gasKineticEnergy']) and near(2*x['temperatureProxy'],x['rmsSpeed']**2)
    for n in ['stock','objectLocalScalarEdit','nativeSpeedDrag']:
     a=r[n]['screenshot'];buf=z.read('direct-results/'+a['path'].split('/')[-1]);assert H(buf)==a['sha256'] and len(buf)==a['bytes']
    sl=r['objectLocalScalarEdit'];assert sl['status']=='SCOPED_PASS' and len(sl['edits'])>=1 and sl['physical']['parameters']!=st['parameters']
    y=r['nativeSpeedDrag']['physical'];assert near(y['actualEnergyRatio'],(y['parameters']['speedScale']/v)**2)
    v2.append({'host':h,'start':st,'step':sl['edits'],'drag':r['nativeSpeedDrag'],'screens':[r[n]['screenshot']['sha256']for n in ['stock','objectLocalScalarEdit','nativeSpeedDrag']]})
   o['rows'].append({'key':k,'hosts':v2})
 elif any(t.endswith('second-decode.json') for t in names):
  o['kind']='media';fn=next(t for t in names if t.endswith('/report.json'));base=fn.removesuffix('report.json')
  o['report'],g=info(fn);o['extra'],u=info(base+'second-decode.json');o.update(base=g['base'],product=g['product'],runner=g['source'])
  assert u['nativeReport']==o['report'] and len(g['rows'])==3 and len(u['rows'])==3
  for a in g['rows']:
   k=a['key'];assert k in md and a['status']=='PASS' and not a['errors'];t=next(v for v in u['rows']if v['key']==k);src=a['sourceFrames']
   assert len(a['objects'])==len({b['format']for b in a['objects']})==6
   for b in a['objects']+src:valid(base,b)
   assert src[0]['sha256']!=src[-1]['sha256'] and t['inputClock'][1]>t['inputClock'][0] and t['decoded']==len(t['frameSha256']) and t['unique']==len(set(t['frameSha256']))>1
   f=a['actualPlayback']['frames'];assert not a['actualPlayback']['held'] and f[-1]['mediaTime']>f[0]['mediaTime'] and max(x['firstRGB']for x in f)>.1
   o['rows'].append(dict(key=k,frames=len(f),actual=[f[0]['mediaTime'],f[-1]['mediaTime']],decoded=t['decoded'],unique=t['unique'],clock=t['inputClock'],starts=src[0],ends=src[-1],objects=a['objects'],ffmpeg=t['command']))
 else:
  fn=next(t for t in names if t.endswith('current-file/report.json')or t.endswith('ce05-web/report.json'))
  base=fn.removesuffix('report.json');o['report'],g=info(fn);o.update(kind=g['host'],product=g['product'],runner=g['source'])
  for a in g['rows']:
   k=a['key']
   if k not in md:continue
   N,c,v=md[k];assert a['status']=='PASS' and not a['pausedOwner']['visible']
   for t in a['images']:valid(base,t)
   raw,frames=info(base+a['raw']['name']);assert raw==a['raw']['sha256'] and len(frames)==a['frameCount']>=12
   e0=frames[0]['e'];assert frames[0]['t']==0 and frames[-1]['t']>=1.25 and all(a['t']<b['t']for a,b in zip(frames,frames[1:]))
   for f in frames:
    assert f['n']==N and f['pollen']==c and f['particles']==N+c and f['physicalSpeed']==v
    assert near(f['t'],f['outerTime']) and near(f['temperature']*N,f['gasE']) and abs(f['e']/e0-1)<1e-8
    if f['t']>0:assert abs(4*f['L']*f['t']*f['wall']-f['impulse'])<1e-7
    else:assert 'wall'not in f
   assert any(t['collisions']>0 for t in frames);o['rows'].append(a)
 out['gas']=o
 
print(json.dumps(out))
