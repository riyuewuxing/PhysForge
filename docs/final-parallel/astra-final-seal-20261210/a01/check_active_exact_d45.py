"""Independent D45 active adjudication (not formal admission). Explicit records/originals and failures, no isolated model read."""
import sys,json,pathlib,hashlib,csv,re,argparse
from collections import Counter
here=pathlib.Path(__file__).resolve().parent
root=next(p for p in here.parents if (p/'AGENTS.md').is_file())
ap=argparse.ArgumentParser();ap.add_argument('--require-terminal',action='store_true');args=ap.parse_args()
D='d45b7c0960a5b9f19b63c400ddbf55da35b6b5b8';O='469323f1592d3e9f49d907652f3f57d7c73f6792'
def rd(n):return json.loads((here/n).read_text())
def ts(p):
 csv.field_size_limit(32*1024*1024)
 with p.open(encoding='utf8',newline='') as f:return list(csv.DictReader(f,delimiter='\t'))
def ix(a,key): 
 b={key(v):v for v in a}
 if len(b)!=len(a):raise AssertionError('duplicate stable IDs')
 return b
def digest(s):return isinstance(s,str) and bool(re.fullmatch(r'[0-9a-f]{64}',s))
errors=[];need=lambda x,t:None if x else errors.append(str(t));hf=lambda n:hashlib.sha256((here/n).read_bytes()).hexdigest()
J=rd('FINAL_CLOSURE_LEDGER.json'); G=rd('FINAL_GATE_MATRIX.json');I=rd('EVIDENCE_INDEX.json')
allrows=ix(J['rows'],lambda r:r['id']);T=ix(ts(here/'FINAL_CLOSURE_LEDGER.tsv'),lambda r:r['id']);o=ix(ts(root/'docs/final-parallel/sol-closure-20261210/p03/STOCK_RECONCILIATION.tsv'),lambda r:r['model']+'/'+r['preset']);g=ix(G['gates'],lambda r:r['gate']);gt=ix(ts(here/'FINAL_GATE_MATRIX.tsv'),lambda r:r['gate']);mapid=set(allrows)
need(set(o)==set(T)==mapid and len(allrows)==256 and len(set(r['model'] for r in allrows.values()))==42,'42 models, 256 exact original identities');need(J['isolated']=={'id':'S03_COUNT_ONLY','originalRows':2,'formalSigned':0,'technicalStatus':'BLOCKED_SCOPE','reason':'Excluded from access, checkout, build and all testing. Count only.'},'isolated two counts only');need(J['activeCandidate']==G['activeCandidate']==I['activeCandidate']==D,'wrong candidate');need(Counter(v['owner'] for v in allrows.values())=={'P01':150,'P02':106},'owner totals')
named=rd('PUPIL_40_R4_REAL_UNIT_AND_RASTER.json');proto={};areas=[]
for a in named['archives']:
 need(digest(a['reportSHA']) and a['zip'].startswith('sha256:'),'bad prototype archive')
 for q in a['outputs']:need(q['id'] not in proto,q['id']);proto[q['id']]=q
 for q in a['cases']:
  areas.append((q['id'],q['W'],q['palette']));need(all(digest(x['sha256']) for x in q['images']),q['id']+' prototype screenshot')
  if q['W']==390:need(q['authenticMobile']['normalPNG'] and q['authenticMobile']['projectorPNG'],q['id']+' false mobile claim')
  if 'worldGain'in q:need(q['worldGain']>=.99999,q['id']+' contracted classroom artwork')
need(len(set(areas))==400 and len(proto)==40,'positive forty/five widths/two palettes')
current=rd('D45_40_CURRENT_FILE_AND_NATIVE_BEHAVIOR.json');cand={}
for a in current['archives']:
 need(a['product']==D and digest(a['report']) and a['zip'].startswith('sha256:'),'current artifact')
 for r in a['rows']:
  k,oldfile,newfile,status,fail,native=r;need(k not in cand and k in proto,k);cand[k]=r;need(newfile['sha256']==proto[k]['sha256'] and oldfile['sha256']==proto[k]['beforeSha'] and newfile['bytes']==proto[k]['bytes'],k+' actual current and source')
  if status:need(all(e[1]=='PASS' and e[3]>=1 for e in native),k+' incomplete native scope')
need(set(cand)==set(proto) and sum(bool(r[3]) for r in cand.values())==31 and set(v['id'] for v in current['diagnostics'])=={k for k,v in cand.items() if not v[3]},'unattributed original native red')
extra=rd('PUPIL_129_ADDITIONAL_NATIVE_NOOP_4693.json');neg={}
for a in extra['archives']:
 for m in a['models']:
  for r in m['rows']:
   k,v=r['id'],r['W'];need((k,v) not in neg,k);neg[k,v]=r;need(r['verdict']=='MEASURED_NATIVE_CLASS_WITHOUT_CANVAS_OR_VISIBLE_TYPOGRAPHY_GAIN' and r['gain']['area']==r['gain']['root']==r['gain']['button']==r['gain']['title']==1,k+' unproved defect')
negkeys={k for k,v in neg};need(len(negkeys)==129 and len(neg)==258 and not set(cand)&negkeys,'169 unique originals')
s17=rd('SEVENTEEN_4693_AUTHORED_INTAKE.json');routes=s17['effective51'];need(len(routes)==51 and len(set(y[1] for y in routes.values()))==17,'legacy partial source discovery');six=rd('SIX_AUTHORIZED_FIXED_OR_STATIC_4693.json');need(sum(len(a['rows']) for a in six['archives'])==36,'six original fixed/authorized conditions')
fdt=rd('W02_D45_EXTERNAL_STENCIL_AND_SCREEN_SAMPLES.json');need(fdt['native']['product']==D and fdt['tests']==7 and len(fdt['native']['rows'])==6,'wave test identity');need(sum(x.get('partitionIdentical') is True and x['maxResidual']<3e-6 for x in fdt['native']['rows'] if x.get('partitionIdentical'))==5 and len([x for x in fdt['native']['rows'] if x.get('halt',{}).get('advanced')==0])==1,'five genuine native grids and invalid guard')
B=rd('B4_D45_SIX_LOSSLESS_NATIVE_AND_PUBLIC_OUTPUTS.json');fo={a[0]:a[1:] for v in B['nativeFiles'] for a in v['files']};need(len(fo)==6 and all(b<2500000 and digest(h) for b,h in fo.values()),'B4 actual prototype outputs')
for a in B['archives']:
 for q in a['outputs']:need(fo[q['key']+'.html']==[q['proposed']['bytes'],q['proposed']['sha256']] and q['authentic']['bytes']-q['proposed']['bytes']==18486,q['key']+' B4 byte provenance')
 for q in a['observations']:need(q['fontCount']==21 and len(q['steps'])==3 and digest(q['fontDigest']),q['key']+' B4 native fonts/three true physics steps')
gateids=set('ABCDEFG')|{'T02-R','T03','T04–T07','T08','L3.unit','L3.pack','L3.web','L3.file','L3.platform','L3.gold','L3.performance','L3.hardware_release'};need(set(g)==set(gt)==gateids,'original gate universe')
legacy={'CHECK_CURRENT_DEPENDENCY_OR_REPRODUCE','INTEGRATION_RECHECK_DEPENDS_ON_P03_FINAL_HOST','VERIFIED_LOCAL_CANDIDATE_INTAKEN_AWAITING_FINAL_HOST'};good={'VERIFIED_CURRENT','VERIFIED_EQUIVALENT'};blocked={'BLOCKED_SCOPE','BLOCKED_DEVICE','BLOCKED_CREDENTIAL','BLOCKED_APPROVAL','BLOCKED_ENV'}
work=[];unseen=[];historicalNotFinal=[];unattributed=[];unsupported=[];stale=[];signed=0;approval=0;status=Counter();seen=[]
for k,r in allrows.items():
 a=r['activeCandidateReview'];s=a['status'];status[s]+=1;src=o[k];official=src['previousFormalEvidence'] in {'HISTORICAL_STRICT','STRICT_CLOUD_MODEL_REVIEW_PASS'};signed+=official;approval+=int(r['newFormalApproval'] or a['newFormalApproval']);isL=src['ownerCurrentStatus'] in legacy;seen.append((isL,official))
 need(k==r['model']+'/'+r['preset'] and a['product']==D and a['previousReviewedProduct']==O and r['formalSigned']==official and r['in220']==isL and r['authorization']==a['originalScope']['authorization']==src['executionBoundary'] and a['sourceStatus']==src['ownerCurrentStatus'],k+' original ID/ownership/auth/formal')
 need(json.loads(T[k]['activeCandidateReview'])==a and a['originalScope']['row']==r['evidenceRow'] and a['originalScope']['url'].endswith('#L'+str(r['evidenceRow'])),k+' flat/original')
 for e in a['evidence']:
  n=e['receipt'];need(pathlib.PurePath(n).name==n and (here/n).is_file(),k+' missing receipt '+n)
  if 'measuredOn' not in e and n in J['active4693Audit']['extraReceipts']:need(hf(n)==e.get('sha256'),k+' receipt bytes '+n)
 if s in legacy or s.startswith('AWAIT'):stale.append(k)
 if isL and a['legacyDisposition'].startswith('UNADJUDICATED'):unseen.append(k)
 if isL and s=='NEEDS_WORK':historicalNotFinal.append(k)
 if s=='NEEDS_WORK':work.append(k);need(a['next'] and a['basis'],k+' empty work')
 elif s in blocked:need(a['minimumRelief'] and a['next'] and a['basis'],k+' blocked without original relief')
 elif s in good:
  ev=a.get('gateEvidence',{}); 
  if set(ev)!=set('ABCDEFG') or not all(v.get('product')==D and digest(v.get('sha256')) and v.get('original') and v.get('scope') for v in ev.values()) or (s=='VERIFIED_EQUIVALENT' and not a.get('dependencyClosure')):unsupported.append(k)
 elif s=='NOT_APPLICABLE':need(a.get('originalSpecification'),k+' unproved NA')
 else:need(False,k+' unknown status')
 if k in cand:need(a['checks']['explicitIndividualCompiler']['current']['sha256']==cand[k][2]['sha256'],k+' missing specific current native byte')
 if k in negkeys:need(a['checks']['originalAdditionalProjection']['selected']==k and s=='NEEDS_WORK',k+' masked no-op on D45')
for k,n in g.items():
 a=n['activeD45'];need(a['product']==D and a['officialApproval'] is False and a['scope'] and json.loads(gt[k]['activeD45'])==a,'gate '+k);need(all((here/x).is_file() for x in a['evidence']),'missing gate file '+k)
 if a['status'] in good and not a['evidence']:unsupported.append(k)
 if a['status'] in blocked and not a['next']:unattributed.append(k)
need(signed==176 and 256-signed+2==82 and sum(l for l,_ in seen)==220 and sum(l and not f for l,f in seen)==54 and 2+sum(l or not f for l,f in seen)==248,'historical numerator or cross-map');need(status['BLOCKED_SCOPE']==31 and approval==0,'scope inflation or unauthorized formal approval')
need(not unsupported and not unattributed and not stale,'missing PASS, unattributed official gate, or stale active label');print(json.dumps({'product':D,'structuralErrors':errors,'formal':[signed,258],'formalGold':[0,4],'activeEligible':225,'statuses':dict(status),'openGates':[k for k,n in g.items() if n['activeD45']['status']=='NEEDS_WORK'],'allUnresolvedExecutableIDs':work,'uninspectedLegacySources':unseen,'old220StillWithoutWholeFinalDecision':historicalNotFinal,'missingEvidencePASS':unsupported,'unattributedGates':unattributed,'staleActiveWaits':stale,'newApprovals':approval},indent=2))
if errors:sys.exit(1)
if args.require_terminal and (work or unseen or unsupported or unattributed or stale or any(n['activeD45']['status']=='NEEDS_WORK' for n in g.values())):sys.exit(2)
