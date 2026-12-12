#!/usr/bin/env python3
"""Independent active G24d ledger consistency check.  No checkout of any model.
Keep the immutable CF3A checker plus the predecessor G21 checker in the same workflow; never infer closure from
the structural mode.  Terminal mode MUST exit 2 while any work can proceed.
"""
import argparse,csv,hashlib,json,pathlib,re,sys
from collections import Counter
P='88e8e8e4561ab45252dbb1faf61d5ae768a40c1d'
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
P23='cff262d6ba498463ff69aa107bc732a9e197fd2e'
prior=pathlib.Path('evidence/predecessor')
assert I['currentG24d']['summary']==L['activeCandidateSummary']==G['activeCandidateSnapshot']
assert L['archivedG23']==G['archivedG23']==I['currentG24d']['prior'] and L['archivedG23']['product']==P23
assert len(L['archivedG23']['blobs'])==5 and all(gitblob(prior/k)==v for k,v in L['archivedG23']['blobs'].items())
assert all(gitblob(h/k)==v for k,v in I['currentG24d']['blobs'].items())
t=I['currentG24d']['proofRecalculation']
assert t['conclusion']=='success'and t['source']=='de1441968f6efcabab319c3e75adf78803af4b29'and t['run']==48997279676
previous=json.loads((prior/'FINAL_CLOSURE_LEDGER.json').read_bytes());x0=keyed(previous['rows'],bid)
assert previous['activeCandidate']==P23 and previous['activeCandidateSummary']==L['archivedG23']['summary']and set(x0)==set(x)
rights=lambda r:{k:v for k,v in r.items()if k!='activeCandidateReview'}
assert all(rights(x[k])==rights(x0[k])for k in x)
natives=set()
new=keyed(read('G24D_FOUR_TECHNICAL.json')['rows'],bid)
older={k:r['activeCandidateReview']for k,r in x0.items()if r['activeCandidateReview']['status']=='VERIFIED_EQUIVALENT'}
assert len(older)==26 and len(new)==4 and not(set(older)&set(new))
current=set(older)|set(new)
assert read('G24D_AUTHORIZED_AND_ORIGINS.json')['parent']==P23
assert read('G24D_DIMENSION_AND_WORKER_LINK.json')['previous']==P23
def check_current(k,a):
 assert a['product']==P and a['newFormalApproval']is False
 if k in new:
  r=new[k]
  assert r['product']==P and a['proof']=='G24D_FOUR_TECHNICAL.json'and a['binary']==r['sha256'] and dig(a['binary'])and 0<r['byteCount']<2500000
  assert set(r['gateEvidence'])==set('ABCDEFG') and all(r['gateEvidence'].values())
  assert set(read('G24D_FOUR_TECHNICAL.json')['evidence']).issubset(a['evidence'])
  return
 prev=older[k]
 assert a['proof']==prev['proof']and set(prev['evidence']).issubset(a['evidence']) and a['dependencyG24d']and not k.startswith('builder-custom-ode-lab/')
 assert {'G24D_AUTHORIZED_AND_ORIGINS.json','G24D_DIMENSION_AND_WORKER_LINK.json','G23_ACCOUNTING_RESULT.json'}.issubset(a['evidence'])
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
assert (len(scope),len(pending),len(fixed),len(openIDs),len(orphan))==(31,0,169,195,190)
assert len(openIDs)==L['activeCandidateSummary']['needsWork'] and L['activeCandidateSummary']['currentProvenWhole']==30
assert L['activeCandidateSummary']['originallyUnsignedNowTechnicallyCurrent']==29==len(set(current)&set(unsigned))
for k,v in g.items():
 n=v['activeG24d'];assert n==json.loads(gt[k]['activeG24d'])and n['product']==P and not n['officialApproval']and n['scope'] and all((h/t).exists()for t in n['evidence']),k
 if n['status']=='NEEDS_WORK':restrictions.append(k)
 else:assert k=='L3.hardware_release' and n['status']=='BLOCKED_DEVICE'
r={'product':P,'represented':len(x),'verified':whole,'missingProofOrUnadjudicatedStatus':bad,'openWork':openIDs,'scopeProtected':len(scope),'legacyStillNotClosed':orphan,'projectorRepaired':len(fixed),'projectionPending':pending,'globalOpenGates':restrictions,'scopeOnlyTwoExcludedSeparate':True,'formalFrozen':[176,258],'newFormal':0,'originalHistoricalOnly':True,'terminal':False}
print(json.dumps(r,ensure_ascii=False,indent=2))
if bad or set(whole)!=set(current):sys.exit(1)
if args.require_terminal and (openIDs or orphan or restrictions or L['phase']!='SECOND_AUDIT_COMPLETE'):sys.exit(2)
