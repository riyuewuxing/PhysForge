"""Join original Web UI, real dual-host, dual-window and scoped synthetic data boundaries."""
import sys,json,zipfile,hashlib
from pathlib import Path
prod='5f720045dc51382fac50f1a1a03026fb56bc3f5d'
refs=[[16679926907,49122998345,"e9b79b944f49a82ab408cbc9183132ce05e379ed","08051aa5e63ed6dd5640ece7a72a2b25e5b689e9a84e39f75a347dbe02fde8b3"],[16679923509,49122998345,"e9b79b944f49a82ab408cbc9183132ce05e379ed","cab798716b0ab5ad63d5c554282f6e4a5445abcdf65be54ba2e93a81567d9bb8"],[16679828885,49122998345,"e9b79b944f49a82ab408cbc9183132ce05e379ed","7937b2253acaf013f1726981880e97c5624f44191f08fc7430a9572885c42a7b"],[16679234219,49122998345,"e9b79b944f49a82ab408cbc9183132ce05e379ed","7f45d2066edd5235b28806544bc79166eec461af3773abaf35d9b2b59e1a4f0a"],[16680315340,49123003639,"437a6c44acc793ae8ad21f93223a49521fb74f19","184307d8440cc8e6b42cf2abbfefb8bd58d0f2540b2ea03c6337f2932b7989ac"],[16679259845,49123003639,"437a6c44acc793ae8ad21f93223a49521fb74f19","28a41380398fec370497555dc748d811e023a9dd027f59ed513ca48a3a5f424b"],[16679269708,49122919880,"52339162420de01db53a1e162c052f865b303ba7","9fd66463776db6197c75a706231a2243c4ae3dc68c26eaff7797b2c1a167e666"],[16678964700,49122919880,"52339162420de01db53a1e162c052f865b303ba7","4db76e1c2d9f82c77a27986b188a8becccab093d8865697124b7a0800d7b2aa8"]]
out={'product':prod,'ui':[],'platform':[],'gold':[],'catalog':{},'live':None,'inputs':refs}
for aid,run,src,dig in refs:
 p=Path(sys.argv[1 if run==49122998345 else 2])/(str(aid)+'.zip')
 assert hashlib.sha256(p.read_bytes()).hexdigest()==dig
 z=zipfile.ZipFile(p);assert not z.testzip();read=lambda k:json.loads(z.read(k))
 if run==49122998345:
  for k in z.namelist():
   if k.endswith('live.txt'):
    lines=z.read(k).decode().splitlines();out['live']=[lines[0],lines[1].split()[0]]+lines[2:]
   if not k.endswith('ui.json'):continue
   d=read(k);assert d['product']==prod and d['sha']==src
   assert all(v['ok'] and not v['outside'] and not v['errors'] and not v['problems'] for v in d['rows'])
   r=d['rows'];m=k.split('/')[0];extra=0
   if m=='focus':
    rounds=[v for q in r for v in q['facts']['rounds']]
    assert all(v['retained'] for v in rounds);extra=len(rounds)
   if m=='picker':
    assert all(len(v['facts']['entries'])==194 and not v['facts']['missing'] for v in r)
    extra=sum(len(v['facts']['entries']) for v in r)
   if m=='capacitor-final':extra=sum(len(v['facts']['rows']) for v in r)
   out['ui'].append([aid,d['host'],d['engine'],d['version'],m,len(r),extra,[[k.get('options'),k['tag']] for k in r]])
 if run==49123003639:
  route=read('artifacts/route/report.json');prefix='pages' if route['base']=='/PhysForge/' else 'root'
  speaker=read('artifacts/p03-benign-presenter-'+prefix+'/report.json')
  vault=read('artifacts/pwa-vault/report.json');exports=read('artifacts/p03-safe-export/report.json')
  for v in [speaker,vault,exports]:assert v['source']==src and v['product']==prod
  assert route['source']==src and len(route['rows'])==3 and route['oppositeIndexStatus']==404
  assert all(not r[k] for r in [route,vault,speaker] for k in ['external','errors']) and not vault['failedResponses']
  assert all(v['ok'] for v in speaker['checks']+vault['checks'])
  assert not exports['externalRequests'] and exports['webmCheck']['isEbml']
  assert all(m['intermediateMorph'] and m['roundTrip'] and m['flatCanvas'] for m in exports['morph'])
  byok=read('synthetic/byok-audit/report.json');asyncs=read('synthetic/p03-vault-async/report.json')
  assert byok['checks']['fixtureEndToEnd']=='PASS' and byok['mock']['unexpected']==0 and not asyncs['fail']
  out['platform'].append(dict(host=prefix,zip=aid,route=route['entry'],index=route['indexSha256'],speaker=[x['label'] for x in speaker['checks']],vault=[x['label'] for x in vault['checks']],cached=vault['checks'][0]['data']['entries'],hybrid=[m['model'] for m in exports['morph']],mock=byok['mock'],vaultConcurrency=asyncs['checks'],staff='NO_REAL_CREDENTIALS'))
 if run==49122919880:
  d=read('report.json');r=d['rows'];host=d['host']
  assert d['product']==prod and d['runner']==src and len(r)==(24 if host=='root' else 20)
  assert all(v['ok'] and not v['outside'] and not v['errors'] for v in r)
  for row in r:
   for entry in row['images']: assert hashlib.sha256(z.read(entry['file'])).hexdigest()==entry['sha256']
  cat=read('catalog.json');rail=read('rail/report.json')
  assert all(v['status']=='PASS' and not v['errors'] for v in rail['rows'])
  assert cat['product']==rail['product']==prod and cat['runner']==rail['runner']==src
  out['catalog'][host]={'zip':aid,'goldAndLessonRows':len(r),'units':[[v['tag'],v['id'],v['width'],v['height']] for v in r],'catalog':[[v['width'],v['height'],len(v['photos'])] for v in cat['runs']],'rail':[[v['id'],v['step'],len(v['objects'])] for v in rail['rows']]}
  for v in r:
   if 'reference' not in v:continue
   tag=v['tag'];fn=tag+'-paired.png'; b=z.read(fn)
   out['gold'].append(dict(zip=aid,row=tag,ref=v['reference'],pair=fn,sha256=hashlib.sha256(b).hexdigest(),actual=v['images'],rails=[(m.get('left-catalog-rail',{}).get('w'),m.get('right-control-panel',{}).get('w')) for m in [v['layout'],v['wide']]]))
out['total']={key:[sum(r[5] for r in out['ui'] if r[4]==key),sum(r[6] for r in out['ui'] if r[4]==key)] for key in ['discover','explore','focus','picker','capacitor-final']}
assert len(out['gold'])==4 and len(out['platform'])==2 and len(out['catalog'])==2 and len(out['ui'])==18
print(json.dumps(out,ensure_ascii=False))