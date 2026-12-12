#!/usr/bin/env python3
"""Independent active 8ea4 ledger consistency check.  No checkout of any model.
Keep the immutable CF3A checker in the same workflow; never infer closure from
the structural mode.  Terminal mode MUST exit 2 while any work can proceed.
"""
import argparse,csv,hashlib,json,pathlib,re,sys
from collections import Counter
P='8ea40b12c380f986d7c4a0977d77398fe233e096'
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
assert L['activeCandidate']==G['activeCandidate']==I['activeCandidate']==D['product']==R['product']==P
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
assert units['product']==P and len(units['thermals'])==5 and sum(t['passing']for t in units['thermals'])==50
for b in ['root','pages']:
 assert web[b]['count']==build[b]['count']==648 and web[b]['sha256']==build[b]['manifestSha256'] and build[b]['product']==P and build[b]['gzip']<350000
approved=build['b4']['currentCompanion'];assert len(approved['sameTwo'])==2 and len(approved['additionalFour'])==4
assert all(dig(i['sha256']) and i['bytes']<2500000 for i in approved['sameTwo']+approved['additionalFour'])
natives={}
for o in R['fidelity']['recompile']:
 assert o['product']==P and o['actuallyDownloaded'] and archive(o['reportZip']) and archive(o['htmlZip'])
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
 assert e['product']==P and a['binary']==natives[k]['sha256']==n['native']['sha256']==n['transport']['html']['sha256']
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
  try:check_cycle(k,a);whole.append(k)
  except Exception as exc:bad.append([k,repr(exc)])
 else:bad.append([k,s])
assert (len(old),len(unsigned)+2,len(set(unsigned)&set(old)),len(set(old)|set(unsigned))+2)==(220,82,54,248)
assert (len(scope),len(pending),len(fixed),len(openIDs),len(orphan))==(31,19,150,221,216)
assert len(openIDs)==L['activeCandidateSummary']['needsWork'] and L['activeCandidateSummary']['currentProvenWhole']==4
for k,v in g.items():
 n=v['active8ea4'];assert n==json.loads(gt[k]['active8ea4'])and n['product']==P and not n['officialApproval']and n['scope'] and all((h/t).exists()for t in n['evidence']),k
 if n['status']=='NEEDS_WORK':restrictions.append(k)
 else:assert k=='L3.hardware_release' and n['status']=='BLOCKED_DEVICE'
r={'product':P,'represented':len(x),'verified':whole,'missingProofOrUnadjudicatedStatus':bad,'openWork':openIDs,'scopeProtected':len(scope),'legacyStillNotClosed':orphan,'projectorRepaired':len(fixed),'projectionPending':pending,'globalOpenGates':restrictions,'scopeOnlyTwoExcludedSeparate':True,'formalFrozen':[176,258],'newFormal':0,'originalHistoricalOnly':True,'terminal':False}
print(json.dumps(r,ensure_ascii=False,indent=2))
if bad or set(whole)!=set(cycles):sys.exit(1)
if args.require_terminal and (openIDs or orphan or restrictions or L['phase']!='SECOND_AUDIT_COMPLETE'):sys.exit(2)
