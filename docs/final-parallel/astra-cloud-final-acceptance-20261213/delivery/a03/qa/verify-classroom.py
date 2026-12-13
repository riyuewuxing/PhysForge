"""Join original Web UI, real dual-host, dual-window and scoped synthetic data boundaries."""
import sys,json,zipfile,hashlib
from pathlib import Path
prod='66d31cc9cb2e833b44f31e1c6bdb775050236443'
refs=[[16679410257,49120515702,"32c64a7f358e7305f427314dc8c9d22aa73d3bf2","13409b1e19e404283dda13180e572a98a47d220116a18a2b3ba4b96ee4e3e646"],[16679350724,49120515702,"32c64a7f358e7305f427314dc8c9d22aa73d3bf2","bd3dafc1233b655756fb4e8b3cf5ffc8c0032f32e13e85ea1e475ea5839dddab"],[16679345166,49120515702,"32c64a7f358e7305f427314dc8c9d22aa73d3bf2","7e37bdbae7f32cf0224b7b29f352630a6e728d9d707c611bc73824f999521d1e"],[16678987764,49120515702,"32c64a7f358e7305f427314dc8c9d22aa73d3bf2","fdeb454045a5bda30e38bd0d5c898675f6fa80d237c0e32e94a0afd2aa292173"],[16678554293,49120574376,"0a395ade5e115868885c989e1776a19e74a8c9f7","7bdea811fa486f551a3d672b010883f595e7e7aa11eddbe7ed98ccf53f25e2f0"],[16678409011,49120574376,"0a395ade5e115868885c989e1776a19e74a8c9f7","9a88d366c7ade98caeaefef86fda81dd3ebb5db960cd36a3b84e6151f67db207"],[16678947447,49120555283,"f4ad477c409891f3fba45b186114bf78a342bbc1","f6c9a22b529da5e69a671d6029b2ae2a1049a978e23652514d0302cabace41e7"],[16678309655,49120555283,"f4ad477c409891f3fba45b186114bf78a342bbc1","94edc340746146888c82c2974eeba322514d2daf61fa949d5e890d7898770de4"]]
out={'product':prod,'ui':[],'platform':[],'gold':[],'catalog':{},'live':None,'inputs':refs}
for aid,run,src,dig in refs:
 p=Path(sys.argv[1 if run==49120515702 else 2])/(str(aid)+'.zip')
 assert hashlib.sha256(p.read_bytes()).hexdigest()==dig
 z=zipfile.ZipFile(p);assert not z.testzip();read=lambda k:json.loads(z.read(k))
 if run==49120515702:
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
 if run==49120574376:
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
 if run==49120555283:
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