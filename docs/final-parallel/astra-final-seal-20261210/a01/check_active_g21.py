#!/usr/bin/env python3
"""Independent active G21 ledger consistency check.  No checkout of any model.
Keep the immutable CF3A checker in the same workflow; never infer closure from
the structural mode.  Terminal mode MUST exit 2 while any work can proceed.
"""
import argparse,csv,hashlib,json,pathlib,re,sys
from collections import Counter
P='fa992678e4b7dd9e23e225cff3238d38c9df6c24'
G14='5adb39b537ffa53d6c87fdb82dae1dcdc4980467'
OLD='8ea40b12c380f986d7c4a0977d77398fe233e096'
p=argparse.ArgumentParser();p.add_argument('--require-terminal',action='store_true')
args=p.parse_args()
h=pathlib.Path(__file__).resolve().parent
root=next(s for s in h.parents if (s/'AGENTS.md').exists())
def read(n):return json.loads((h/n).read_bytes())
def tsv(f):
 csv.field_size_limit(16*1024*1024)
 with f.open(encoding='utf-8',newline='') as t:return list(csv.DictReader(t,delimiter='\t'))
def keyed(items,k):
 d={k(i):i for i in items};assert len(d)==len(items),'duplicate IDs';return d
def gitblob(f):
 b=f.read_bytes();return hashlib.sha1(b'blob '+str(len(b)).encode()+b'\x00'+b).hexdigest()
def dig(t):return bool(re.fullmatch('[0-9a-f]{64}',str(t)))
def archive(s):return bool(re.fullmatch('sha256:[0-9a-f]{64}',str(s)))
L=read('FINAL_CLOSURE_LEDGER.json');G=read('FINAL_GATE_MATRIX.json');I=read('EVIDENCE_INDEX.json')
D=read('8EA4_FOUR_PHYSICAL_CYCLES.json');R=read('8EA4_NATIVE_AND_WEB_REBIND.json')
assert L['activeCandidate']==G['activeCandidate']==I['activeCandidate']==P
assert OLD==D['product']==R['product']==L['archived8ea4']['product']
assert all(gitblob(h/k)==v for k,v in I['currentG14']['blobs'].items())
assert all(gitblob(h/k)==v for k,v in I['current8ea4']['blobs'].items())
bid=lambda t:t['id'];gid=lambda t:t['gate'];x=keyed(L['rows'],bid);flat=keyed(tsv(h/'FINAL_CLOSURE_LEDGER.tsv'),bid)
history=keyed(tsv(root/'docs/final-parallel/sol-closure-20261210/p03/STOCK_RECONCILIATION.tsv'),lambda o:o['model']+'/'+o['preset'])
g=keyed(G['gates'],gid);gt=keyed(tsv(h/'FINAL_GATE_MATRIX.tsv'),gid)
assert x.keys()==history.keys()==flat.keys() and len(x)==256 and len({o['model']for o in x.values()})==42
assert L['isolated']['id']=='S03_COUNT_ONLY' and L['isolated']['originalRows']==2 and L['isolated']['formalSigned']==0
assert set(g)==set(gt)==set('ABCDEFG')|{'T02-R','T03','T04–T07','T08','L3.unit','L3.pack','L3.web','L3.file','L3.platform','L3.gold','L3.performance','L3.hardware_release'}
assert Counter(r['owner']for r in x.values())=={'P01':150,'P02':106}
legacy={'CHECK_CURRENT_DEPENDENCY_OR_REPRODUCE','INTEGRATION_RECHECK_DEPENDS_ON_P03_FINAL_HOST','VERIFIED_LOCAL_CANDIDATE_INTAKEN_AWAITING_FINAL_HOST'}
bad=[];openIDs=[];scope=[];pending=[];old=[];unsigned=[];restrictions=[];fixed=[];whole=[];orphan=[]
units,build,web=R['recompiled']['artifacts']
assert (units['files'],units['found'],units['passes'],units['exit'])==(209,209,1224,0)
assert units['product']==OLD and len(units['thermals'])==5 and sum(t['passing']for t in units['thermals'])==50
for b in ['root','pages']:
 assert web[b]['count']==build[b]['count']==648 and web[b]['sha256']==build[b]['manifestSha256'] and build[b]['product']==OLD and build[b]['gzip']<350000
approved=build['b4']['currentCompanion'];assert len(approved['sameTwo'])==2 and len(approved['additionalFour'])==4
assert all(dig(i['sha256']) and i['bytes']<2500000 for i in approved['sameTwo']+approved['additionalFour'])
natives={}
for o in R['fidelity']['recompile']:
 assert o['product']==OLD and o['actuallyDownloaded'] and archive(o['reportZip']) and archive(o['htmlZip'])
 for v in o['rows']:
  assert v['id'] not in natives and v['matches'] and dig(v['sha256']) and v['measuredBytes']>0
  natives[v['id']]=v
assert len(natives)==24
slots={(w,theme)for w in [1024,1280,1729,1920,2560,3840]for theme in ['chalkboard','projector']}
cycles=keyed(D['rows'],bid);teacher=keyed(D['teacherPins'],bid)
assert len(teacher)==14 and len(cycles)==4
def check_cycle(k,a):
 e=cycles[k];n=e['native'];z=e['teacher'];key=e['key'];w=z['studio'];p=z['presentation']
 assert set(e['gateEvidence'])==set('ABCDEFG') and all(e['gateEvidence'].values()) and e['review']==a['basis']
 assert e['product']==OLD and natives[k]['sha256']==n['native']['sha256']==n['transport']['html']['sha256']
 assert n['transport']['status']=='PASS' and 'disabled' in n['transport']['transport'] and n['transport']['key']==key
 assert archive(n['zip']) and archive(n['htmlZip']) and dig(n['report']) and n['id']==k
 assert len(n['rows'])==14 and sum('after' in t for t in n['rows'])==8
 assert set((t['W'],t['theme'])for t in n['rows'])==slots|{(390,x)for x in ('projector','chalkboard')}
 for t in n['rows']:
  assert len(t['images'])>=2 and all(map(dig,t['images']))
  if t['W']>900:assert t['title'][1]>=t['title'][0]*1.1
  for v in [t['start']]+([t['after']]if 'after'in t else []):
   if v.get('valid') is False: assert key=='carnot-crossed-reservoirs' and list(v)==['valid']
   else:assert v['maxAbs']<1e-7 and 0<v['eta']<100
 for q in [w,p]:
  assert len(q)==12 and {(v['W'],v['theme'])for v in q}==slots
  for v in q:
   pin=teacher[v['id']];assert archive(pin['zip']) and pin['base']==web['pages']['sha256']
   assert all(dig(t['sha256']) and t['bytes']>0 for t in v['images'])
 for v in p:assert v['images'][0]['sha256']==v['images'][1]['sha256']
 for v in w:
  assert v['reloaded'] and v['key']==key
  if key=='carnot-crossed-reservoirs':assert not v['initial']['valid'] and not v['edited'][0][1]['valid'] and [t[0]for t in v['edited']]==[450,500] and abs(v['edited'][-1][1]['eta']-10)<1e-8
  else:assert v['initial']['valid'] and len(v['edited'])==1
  for u in [v['initial']]+[t[1]for t in v['edited']]:
   if u['valid']:assert u['maxSegmentError']<1e-8
 assert {a['base']for a in z['export']}=={'root','pages'}
 for b in z['export']:
  assert b['key']==key and len(b['objects'])==6 and {t['format']for t in b['objects']}=={'svg','print6x','tikz','scene','strobe','webm'}
  assert teacher[b['id']]['manifest']==web[b['base']]['sha256'] and all(dig(t['sha256']) and t['bytes']>0 for t in b['objects'])
# An earlier receipt is never compared as if it were current.
resolved=read('G14_F02_SEVEN_GATE_BINDING.json');current=keyed(resolved['rows'],bid)
rel=read('G14_RELEASE_AND_SOURCE.json');chg=read('G14_ORIGIN_EQUIVALENCE.json')
recent=read('G14_TWO_HOST_E01_AND_REPLAY.json');proj=read('0EB47_NATIVE_FINAL_19.json')
assert G14==resolved['product']==rel['product']==recent['product']==chg['positiveScopeFromG1']['product']
assert len(current)==7 and {k for k in x if x[k]['model']=='thermo-cycles-kinetic-md'}==set(current)
assert len(proj['activeKeys'])==len(set(proj['activeKeys']))==169 and set(proj['activeKeys'])=={k for k in x if x[k]['activeCandidateReview']['projection']=='SCOPED_REPAIRED_IN_PRODUCT'}
assert len(proj['newKeys'])==19 and proj['totals']['pairs']==266
assert ['simulations/thermo-cycles-kinetic-md',resolved['thermalTree'],'tree'] in chg['positiveScopeFromG1']['same']
assert all(not path.startswith(('apps/singlefile-exporter/','simulations/thermo-cycles-kinetic-md/','packages/sim-sdk/'))for path,_,_ in chg['positiveScopeFromG1']['delta'])
u=rel['static']['static'];assert (u['files'],u['found'],u['passes'],u['exit'])==(209,209,1224,0)
assert u['product']==G14 and len(u['rows'])==209 and all(t['passing']==t['assertions']>0 and t['discovery']==1 for t in u['rows'])
assert resolved['currentUnits']==[t for t in u['rows']if 'thermo-cycles-kinetic-md/'in t['file']]
assert len(resolved['currentUnits'])==5 and sum(t['passing']for t in resolved['currentUnits'])==50
assert rel['content']['contracts']['scopedVault']['merged']==7 and rel['static']['canonical']['priorExit']==1
assert rel['build']['controls']['immutableHistoricalCanonical']['exit']==1
assert len(rel['build']['native'])==9 and sum(t[1]for t in rel['build']['tests'])==44
for b in ('root','pages'):
 v=rel['build']['manifests'][b]
 assert v['product']==G14 and v['count']==648 and v['gzip']<350000
 assert v['manifestSha256']==rel['trial']['bases'][b]['manifestSha256']
 z=chg['comparison'][b+'-dist/']
 assert z['same']+len(z['renamed'])+len(z['changed'])==648 and z['precache']['sameWorkerShell']
 assert not any('kinetic-md-300-maxwell'in str(item) for item in z['material'])
assert len(recent['results'])==17 and recent['counts']['media']==108
assert all(t['zip']==recent['results'][str(t['id'])]['zip'] for t in recent['r']['archives'])
G1=read('G1D_THERMAL_PLAYBACK_AND_PLATFORM.json');G2=read('G2_PLATFORM_AND_HELD_THERMAL_RECORDINGS.json')
G12=read('G12_NAMED_PHYSICAL_CYCLES.json');G13=read('G13_REAL_TEACHER_MEDIA.json')
G11=read('G11_GAS_FILE_SURFACES.json');T=read('C00032_MD_SPEED_CAPTION_TRIAL.json')
actual=keyed(G12['rows'],bid)
assert recent['r']['source'] and len(actual)==4 and set(actual)==set(cycles)
assert not resolved['formalHistoryEdited'] and not resolved['specificSeal']
assert sum(t['frames']for e in current.values()for t in e.get('motion',[]))==398
assert sum(t['identical']for e in current.values()if (t:=e.get('comparison')))==160
def check_heat(k,a):
 e=current[k];key=e['key'];binary=e['sha256']
 assert G14==e['product'] and e['review']==a['basis'] and set(e['gateEvidence'])==set('ABCDEFG') and all(e['gateEvidence'].values())
 assert a['proof']=='G14_F02_SEVEN_GATE_BINDING.json' and a['binary']==binary==e['priorNative']['sha256'] and dig(binary)
 assert 0<e['byteCount']==e['priorNative']['bytes']<2500000 and archive(e['priorNative']['digest'])
 assert len(e['projected'])==12 and {(r['W'],r['theme']) for r in e['projected']}==slots
 for row in e['projected']:
  y=G2['platform']['bound'][str(row['artifact'])]
  assert y['zip']==row['zip'] and y['manifest']==row['manifest'] and archive(y['zip'])
  i,j=row['images'];assert i['sha256']==j['sha256']and dig(i['sha256'])and all(t in y['summaries']['rail']['images']for t in (i,j))
 assert len(e['media'])==2 and {t['host']for t in e['media']}=={'root','pages'}
 for t in e['media']:
  info=t['archiveReceipt'];assert archive(info['zip'])and info['url'].endswith('/'+str(t['archive'])) and t['presented']>0 and t['decoded']>0
  assert t['id']==key and set(t['files'])=={'svg','print6x','tikz','scene','strobe','webm'} and all(dig(v)for v in t['files'].values())
  assert {k:q for k,q in t.items() if k!='archiveReceipt'} in G13['media'] and any(info in v['archives']for v in G13['receipts'])
 if k in cycles:
  check_cycle(k,a)
  d=actual[k];assert d['native']['sha256']==binary==G1['cycles'][key]['html']['sha256']
  assert d['equal']==d['compared'] and d['stage']==36 and len(d['rows'])==14
  assert 'disabled' in e['comparison']['transport']and 'unchanged' in e['comparison']['transport']
  for t in d['rows']:
   for p in [t['start']]+([t['after']]if 'after'in t else []):
    if p.get('valid') is False:assert key=='carnot-crossed-reservoirs'
    else: assert p['maxAbs']<1e-7 and 0<p['eta']<100
  return
 assert e['kind']=='dynamic-gas' and len(e['motion'])==2 and {t['host']for t in e['motion']}=={'web','file'}
 for t in e['motion']:
  g=G1['records'][str(t['archive'])];raw=next(f for f in g['rows']if f['key']==key)
  assert archive(t['zip'])and g['zip']==t['zip']and g['report']==t['report']and raw['status']=='PASS'
  assert t['frames']==raw['frameCount']>10 and t['station']==raw['analytic']and t['raw']==raw['raw']
  v=t['station'];assert v['maxRelE']<1e-11 and v['maxPressureError']<1e-9 and v['maxCollision']>0
  if t['host']=='file':assert raw['html']['sha256']==binary
 assert {t['host']for t in e['direct']}=={'web','offline'} and all(t['changed']and t['after']['speedScale']!=t['before']['speedScale']for t in e['direct'])
 assert len(e['ownerWidths'])==6 and {p['W']for p in e['ownerWidths']}=={q[0]for q in slots}
 for t in e['ownerWidths']:
  original=next(y for y in T['reports']if y['id']==t['archive'])
  assert original['zip']==t['zip']and t['file']==binary==original['offline'][key] and t['smallestGap']>0
 assert len(e['offline'])==12 and {(y['W'],y['theme'])for y in e['offline']}==slots
 for t in e['offline']:
  assert t['stock']==binary and t['cold'] and len(t['images'])==3 and t['bigPpm']>t['studioPpm']
  assert t['zip']==G11['classes'][str(t['archive'])]['zip'] and t['drag']['ratio']in (4,.5625)
 assert len(e['strobe'])==2 and {t['route']for t in e['strobe']}=={'/','/PhysForge/'}
 assert all(t['distinct']==12 and t['disks']==12*(v['N']+int(v['pollen']))and archive(t['zip'])and 0<=t['D']<=1 for t in e['strobe'])
# Separate the inherited thermal products from the newer E01 release.
assert all(gitblob(h/k)==v for k,v in I['currentG21']['blobs'].items())
assert L['archivedG14']['product']==G14 and L['archivedG14']==I['currentG21']['prior']==G['archivedG14']
assert I['currentG21']['summary']==L['activeCandidateSummary']==G['activeCandidateSnapshot']
eprod=read('G21_RELEASE_AND_HOST_LINKS.json');pair21=read('G21_E01_PHYSICS_DIRECT_EXPORTS.json');elist=read('G21_NINE_TECHNICAL.json')
lab21=read('G21_BOARD_BINDING.json');host18=read('G18_F02_HOST_RECHECK.json')
assert P==eprod['product']==elist['product']==pair21['product']==eprod['authorized']['static']['product']
assert eprod['base']==host18['product']==lab21['appliedTo'] and host18['previous']==G14
assert set(eprod['delta'])=={'simulations/em-electrostatic-field/plugin.ts'} and not host18['formalEdited'] and not elist['formalHistoryEdited']
assert all(len(q)==40 for q in next(iter(eprod['delta'].values())))
assert eprod['authorized']['canonical']['priorExit']==1 and eprod['build']['controls']['immutableHistoricalCanonical']['exit']==1
assert eprod['independent']['contracts']['scopedVault']['merged']==7 and len(eprod['independent']['contracts']['commands'])==9 and all(p['exit']==int(p['key']=='canonical-vault-original-43') for p in eprod['independent']['contracts']['commands'])
assert [r['key'] for r in eprod['independent']['contracts']['commands'] if r['exit']]==['canonical-vault-original-43']
z21=eprod['authorized']['static'];assert z21['found']==len(z21['rows'])==209 and z21['passes']==sum(t['passing']for t in z21['rows'])==1224 and z21['exit']==0
assert all(t['passing']==t['assertions']>0 and t['discovery']==1 for t in z21['rows'])
assert sum(t[1] for t in eprod['build']['tests'])==44 and len(eprod['build']['tests'])==6
assert eprod['build']['diff']==lab21['build']['isolation'] and lab21['badAnchors']==[] and lab21['maxFitError']<.51
assert len(lab21['records'])==7 and sum(len(v['entries'])for v in lab21['records'].values())==252
assert {(v['W'],v['H'])for v in lab21['records'].values()}=={(1024,571),(1024,768),(1280,720),(1729,863),(1920,1080),(2560,1440),(3840,2160)}
assert all(len(v['entries'])==len({t[0]for t in v['entries']})==36 for v in lab21['records'].values())
assert all(dig(t[1]) for v in lab21['records'].values()for t in v['entries'])
assert lab21['numeric']['samples']==252 and lab21['numeric']['moving']==84 and lab21['numeric']['glyphs']==1344
assert lab21['numeric']['crossed']==lab21['numeric']['controlOverlap']==lab21['numeric']['glyphIntersections']==0 and lab21['numeric']['actualPhysicalResidual']<1e-8
for origin21 in ('root','pages'):
 m21=eprod['build']['manifests'][origin21];net=eprod['graph'][origin21+'-dist/'];sw=net['precache']
 assert m21['manifestSha256']==lab21['build']['bases'][origin21]['manifestSha256'] and m21['product']==P
 assert m21['count']==net['same']+len(net['renamed'])+len(net['changed'])==648 and m21['gzip']<350000
 assert sw['md5VerifiedOld']==sw['md5VerifiedNew']==295 and sw['preciseAliasCheck'] and sw['samePostUrlMultiset']
 assert sw['sameWorkerShell'] or (origin21=='pages' and len(net['localWorkerBinding'])==2)
assert elist['run']==pair21['receipts']['run']==48988337339 and pair21['receipts']['source']==elist['runner']
assert elist['buildRun']==eprod['run']['run']==48988048551 and eprod['run']['source']==elist['buildSha']
assert len(pair21['receipts']['archives'])==len(pair21['reports'])==27
for art in pair21['receipts']['archives']:
 saved=pair21['reports'][str(art['id'])]
 assert saved['zip']==art['zip'] and archive(saved['zip']) and art['url'].endswith('/'+str(art['id']))
thermal18=keyed(host18['rows'],lambda t:t['prior'])
assert set(thermal18)==set(current)
elec=keyed(elist['rows'],bid)
assert set(elec)=={k for k in x if x[k]['model']=='em-electrostatic-field'} and len(elec)==9
assert not (set(elec)&set(current))
current.update(elec)
def proof21(t,name):
 d=pair21['reports'][str(t['archive'])]
 r=next(f for f in d['reports']if f['path']==t['path'] and f['hash']==t['report'] and f['kind']==name)
 assert dig(r['hash']) and d['hostBase']=={'root':'/','pages':'/PhysForge/'}[t['origin']]
 assert d['manifest']==eprod['build']['manifests'][t['origin']]['manifestSha256']
 assert any(all(t[p]==v for p,v in row.items())for row in r['rows'])
 if name=='science':assert r['host']==t['host']
def check_current(k,a):
 if k in thermal18:
  th=thermal18[k];assert th['status']=='VERIFIED_EQUIVALENT'and th['key']==current[k]['key'] and not th['formalApproval'] and a['dependencyEvidence']
  assert len(th['media'])==2 and {t['host']for t in th['media']}=={'root','pages'}
  for t in th['media']:
   assert t['id']==th['key'] and t['presented']>0 and t['decoded']>0 and len(t['files'])==6 and archive(t['archiveReceipt']['zip'])
  return check_heat(k,a)
 e=elec[k];q=e['key'];assert e['product']==P and not e['formalApproval'] and a['basis']==e['review'] and set(e['gateEvidence'])==set('ABCDEFG') and all(e['gateEvidence'].values())
 assert a['proof']=='G21_NINE_TECHNICAL.json' and a['binary']==e['sha256']==eprod['build']['native'][q] and dig(e['sha256']) and 0<e['byteCount']<2500000
 assert e['nativeArchive']==next(z['id']for z in eprod['run']['archives']if z['name'].endswith('-build'))
 assert len(e['images'])==20 and {(t[0],t[1],t[3])for t in e['images']}=={(a1,b1,c1)for a1 in ('web','file')for b1 in (1024,1280,1920,2560,3840)for c1 in ('chalkboard','projector')}
 for host,w,ht,palette,artifact,digest,img1,img2 in e['images']:
  assert dig(digest) and dig(img1) and dig(img2)
  rr=next(t for t in pair21['reports'][str(artifact)]['reports']if t['kind']=='visual'and t['hash']==digest)
  assert (rr['host'],rr['width'],rr['height'],rr['theme'])==(host,w,ht,palette)
  assert next(v['images']for v in rr['rows']if v['id']==q)=={q+'-presentation.png':img1,q+'-restored.png':img2}
 for group in ('science','direct'):
  assert len(e[group])==2 and {t['host']for t in e[group]}=={'web','file'}
  for t in e[group]:assert t['id']==q;proof21(t,group)
 for t in e['science']:
  assert t['frames']>=8 and t['final']==t['last']['t']>0 and abs(t['last']['energyResidual'])<1e-8
  if q=='deflection-plate-contact':assert t['last']['tubePhase']==3 and abs(t['final']-(.1+(2/16)**.5))<1e-9
  if q=='deflection-neutral':assert t['last']['vx']==t['last']['vy']==t['last']['testChargeRatio']==0
  if q=='uniform-equal-potential':assert t['last']['Ex']==t['last']['Ey']==0
 for t in e['direct']:assert t['at']>0 and t['edit'] and all(l['stayedAtInitial'] and l['accepted']!=l['rejected']for l in t['edit'])
 for t in e['touch']:proof21(t,'touch');assert t['id']==q and t['cdp']=='Input.dispatchTouchEvent' and t['delta']!=0
 assert len(e['teacher'])==2 and {t['origin']for t in e['teacher']}=={'root','pages'}
 for t in e['teacher']:
  proof21(t,'exports');assert t['id']==q and t['frames']>0 and t['native']>0 and t['frames']==t['metrics']['frames']
  assert set(t['output'])=={'svg','print6x','tikz','scene','strobe','webm'}and all(dig(val)for val in t['output'].values())
assert sum(len(t['touch'])for t in elec.values())==4 and sum(len(t['edit'])for row in elec.values()for t in row['direct'])==30
assert sum(t['frames']for row in elec.values()for t in row['science'])==782

for k,r in x.items():
 a=r['activeCandidateReview'];o=history[k];s=a['status'];legacyKey=o['ownerCurrentStatus'] in legacy
 known=o['previousFormalEvidence'] in {'HISTORICAL_STRICT','STRICT_CLOUD_MODEL_REVIEW_PASS'}
 assert a==json.loads(flat[k]['activeCandidateReview']) and a['originalScope']['authorization']==r['authorization']==o['executionBoundary'],k
 assert a['originalScope']['row']==r['evidenceRow'] and a['originalScope']['url'].endswith('#L'+str(r['evidenceRow'])),k
 assert a['product']==P and r['in220']==legacyKey and r['formalSigned']==known and not a['newFormalApproval'] and not r['newFormalApproval'],k
 assert a['sourceStatus']==o['ownerCurrentStatus'] and a['basis'] and a['next'] and all((h/v).is_file()for v in a['evidence']),k
 if legacyKey:old.append(k)
 if not known:unsigned.append(k)
 if a['projection']=='HELD_NOT_IN_PRODUCT':pending.append(k)
 if a['projection']=='SCOPED_REPAIRED_IN_PRODUCT':fixed.append(k)
 if s=='BLOCKED_SCOPE':
  assert r['technicalStatus']=='BLOCKED_SCOPE' and a['minimumRelief'] and a['projection']=='OUT_OF_SCOPE' and k not in natives,k
  scope.append(k)
 elif s=='NEEDS_WORK':
  openIDs.append(k)
  if legacyKey:orphan.append(k)
 elif s=='VERIFIED_EQUIVALENT':
  try:check_current(k,a);whole.append(k)
  except Exception as exc:bad.append([k,repr(exc)])
 else:bad.append([k,s])
assert (len(old),len(unsigned)+2,len(set(unsigned)&set(old)),len(set(old)|set(unsigned))+2)==(220,82,54,248)
assert (len(scope),len(pending),len(fixed),len(openIDs),len(orphan))==(31,0,169,209,204)
assert len(openIDs)==L['activeCandidateSummary']['needsWork'] and L['activeCandidateSummary']['currentProvenWhole']==16
assert L['activeCandidateSummary']['originallyUnsignedNowTechnicallyCurrent']==15==len(set(current)&set(unsigned))
for k,v in g.items():
 n=v['activeG21'];assert n==json.loads(gt[k]['activeG21'])and n['product']==P and not n['officialApproval']and n['scope'] and all((h/t).exists()for t in n['evidence']),k
 if n['status']=='NEEDS_WORK':restrictions.append(k)
 else:assert k=='L3.hardware_release' and n['status']=='BLOCKED_DEVICE'
r={'product':P,'represented':len(x),'verified':whole,'missingProofOrUnadjudicatedStatus':bad,'openWork':openIDs,'scopeProtected':len(scope),'legacyStillNotClosed':orphan,'projectorRepaired':len(fixed),'projectionPending':pending,'globalOpenGates':restrictions,'scopeOnlyTwoExcludedSeparate':True,'formalFrozen':[176,258],'newFormal':0,'originalHistoricalOnly':True,'terminal':False}
print(json.dumps(r,ensure_ascii=False,indent=2))
if bad or set(whole)!=set(current):sys.exit(1)
if args.require_terminal and (openIDs or orphan or restrictions or L['phase']!='SECOND_AUDIT_COMPLETE'):sys.exit(2)
