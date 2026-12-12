# Public evidence reader. No network access. Arguments: path-to-artifact.zip sha256:... from the associated receipt.
import sys,io,zipfile,hashlib,json,collections,re
from PIL import Image
H=lambda x:hashlib.sha256(x).hexdigest()
b=open(sys.argv[1],'rb').read()
digest='sha256:'+H(b)
assert digest==sys.argv[2]
z=zipfile.ZipFile(io.BytesIO(b));names=z.namelist()

read=lambda k:json.loads(z.read(k))
idn=read("evidence/identity.json");P='412a4f596e7de8aaadaca2d46271432be7308037';S='596eabf2d467c82c4d4fe322bac372adf1d0f3a0'
assert idn['source']==P and idn['runner']==S and idn['release']['source']=='1e7ae4370040f46b53afa70a93983e4266b0d584' and idn['bank']['source']=='1e7ae4370040f46b53afa70a93983e4266b0d584'
assert H(z.read('evidence/bound-files.txt'))==idn['release']['manifestSha256'] and len(z.read('evidence/bound-files.txt').splitlines())==648
stock={r['id'].split('/')[1]:r['sha256']for r in idn['bank']['rows']};assert len(stock)==9 and stock=={"deflection-capacitor-tube":"b7cfac31b026240ab389195a26f458da483de04f697cd58557f8ebebb4bffbc0","deflection-negative-charge":"32ad41519f2ece45a309d33407f8f13048077d28b0a47f9d881b51bc8f9e1650","deflection-neutral":"5c628a703d8d4dc8c3afe652040b5d9ba3a0b6fe24a1223a9ea023f24956315d","deflection-plate-contact":"76e92209acea8129f66f7ba329a766cd88858eaf39f99a2a11182e4c6120ce56","dipole-opposite-charges":"5155c976efd911a50373c50911c8584ee607be0d13c864e9af0f80b1752706e6","equal-same-sign-charges":"50e6060c3e208180da2853edb9e7996552457c704eef674e2377ae5420987767","uniform-equal-potential":"55f22bbfa99df604f12e3a681aa0aa255c2f0453572503731f812bec8298e1ab","uniform-reordered-potential":"24c1af29b443be0ec0ebf25b7e899cf6c4a72d8a1e4f115c57d6a174fd7b8b1e","uniform-three-point-trisection":"b45bc1ca64fcfb0a1a57c5e8bf91227737c6e2df989526e0ef5c39a15ca78799"}
reports=[n for n in names if n.endswith('/report.json')]
out={'zip':digest,'reports':[],'hostBase':idn['release']['base'],'manifest':idn['release']['manifestSha256'],'identity':H(z.read('evidence/identity.json'))};pngs=set()
def proof(name,sha,ln=None):
 b=z.read(name);assert H(b)==sha and (ln is None or len(b)==ln)
 if name.endswith('.png'):pngs.add(name)
 return b
for fn in sorted(reports):
 x=read(fn);base=fn.rsplit('/',1)[0]+'/';g={'path':fn,'hash':H(z.read(fn)),'rows':[]};out['reports'].append(g)
 assert x.get('source',x.get('sourceRevision'))==S
 assert not any(x.get(k) for k in ('caseFailures','parityFailures','errors','external','pageErrors','externalRequests','failedResponses','globalFailures','missingOrHeld')),fn
 for li in x.get('images',[]):proof(base+li['filename'],li['sha256'],li['bytes'])
 if 'e01-field-' in fn:
  g['kind']='science';g['host']='web' if '-web/' in fn else 'file'
  assert set(x['result'])==set(stock) and x['build']==idn
  assert len(x['photoHashes'])==27
  for file,h in x['photoHashes'].items():proof(base+file,h)
  if g['host']=='file':
   assert len(x['exports'])==9 and all(t['sha256']==stock[t['id']] for t in x['exports'])
  for key,rec in x['result'].items():
   tr=rec['trace'];assert rec['status']=='PASS_SCOPED' and len(tr)>=8 and tr[0]['t']==0 and all(u['t']<v['t'] for u,v in zip(tr,tr[1:]))
   g['rows'].append({'id':key,'frames':len(tr),'final':tr[-1]['t'],'phase':rec['brackets'],'mode':tr[0]['mode'],'last':tr[-1]})
 elif 'dot-direct-e01-stock' in fn:
  g['kind']='direct';assert x['status']=='PASS' and len(x['rows'])==18 and len(x['parity'])==9 and all(p['t0InputsAndReadoutsMatch'] for p in x['parity'].values());assert all(x['globalChecks'].values())
  for key,r in x['products'].items():assert r['sha256']==stock[key] and proof(r['file'],r['sha256'],r['bytes'])
  for r in x['rows']:
   assert r['status']=='SCOPED_PASS_PENDING_ROOT_RUN' and r['invalidEditsLeftModelUntouched'] and r['actualTrace']['t']>0
   assert all(e['stayedAtInitial']and e['accepted']!=e['rejected'] for e in r['scalarEdits'])
   g['rows'].append({'id':r['preset'],'host':r['variant'],'edit':r['scalarEdits'],'geometry':bool(r['directGeometry']),'at':r['actualTrace']['t'],'originalStatus':r['status']})
 elif 'native-touch' in fn:
  g['kind']='touch';assert x['status']=='PASS_SCOPED_NATIVE_TOUCH_COVERAGE_ONLY' and all(x['globalChecks'].values()) and len(x['rows'])==4
  f=x['fileFixture'];assert f['sha256']==stock['equal-same-sign-charges'] and proof(f['path'],f['sha256'],f['bytes'])
  for r in x['rows']:
   assert r['status']=='PASS_SCOPED_NATIVE_TOUCH_CANCEL_RELEASE_AND_GEOMETRY_READBACK' and r['cancelStatus']=='PASS_NATIVE_TOUCH_CAPTURE_CANCEL_RELEASE_NO_STATE_CHANGE'
   g['rows'].append(dict(id=r['preset'],host=r['variant'],control=r['geometryInput']['key'],delta=r['nativeTouchDisplacement']['worldUnits'],cdp=r['cdpMethod']))
 elif 'exports-' in fn:
  g['kind']='exports';g['base']=x['base'];assert len(x['rows'])==3 and x['product']==P
  v=read(base+'decoded-video.json');g['decodeSha']=H(z.read(base+'decoded-video.json'))
  assert len(v['rows'])==3
  for r in x['rows']:
   key=r['key'];assert r['status']=='PASS' and not r['errors'] and set(o['format']for o in r['objects'])=={'svg','print6x','tikz','scene','strobe','webm'}
   for o in r['objects']:proof(base+o['file'],o['sha256'],o['bytes'])
   for o in r['sourceFrames']:proof(base+o['file'],o['sha256'])
   d=next(h for h in v['rows'] if h['key']==key);assert d['rawVideoSha']==next(t['sha256'] for t in r['objects'] if t['format']=='webm') and d['metrics']['frames']>0
   r0=r['actualPlayback'];assert r0['actualNativePlayback'] and len(r0['frames'])>0
   if key=='deflection-plate-contact':assert d['metrics']['actualSourceRGBWorstMeanDelta']<10 and r0['frames'][-1]['mediaTime']-r0['frames'][0]['mediaTime']>.5 and abs(r['recordedClock'][0]-.45355339059330274)<1e-8
   g['rows'].append(dict(id=key,frames=d['metrics']['frames'],native=len(r0['frames']),physicalTimes=r['recordedClock'],metrics=d['metrics'],output={o['format']:o['sha256']for o in r['objects']}))
 elif 'e01-' in fn:
  assert x['product']==P and x['status']=='PASS_SCOPED' and len(x['rows'])==9 and len(x['images'])==18
  g.update(kind='visual',width=x['W'],height=x['H'],host=x['host'],theme=x['theme'])
  for t in x['rows']:
   assert t['status']=='PASS_SCOPED' and t['time']==0 and t['initialView']['dpr']==1
   if x['host']=='web':assert t['native']['ok']and t['nativeGlyph']['glyphs']>0 and not t['nativeGlyph']['clipped']
   else:assert t['fixture']['sha256']==stock[t['preset']]
   if t['mode']=='uniform-three-point':assert not t['studioInk']['intersections'] and t['studioInk']['handles']
   g['rows'].append(dict(id=t['preset'],basic=[t['initialView'][b]for b in ('w','h')],large=[t['largeView'][b]for b in ('w','h')],glyphs=(t.get('nativeGlyph')or{}).get('glyphs'),legends=(t.get('studioInk')or{}).get('recorded'),images={a['filename']:a['sha256']for a in x['images']if a['filename'].startswith(t['preset']+'-')}))
 else:raise AssertionError(fn)
out.update(screens=len(pngs));assert set(n for n in names if n.endswith('.png'))==pngs
print(json.dumps(out))
