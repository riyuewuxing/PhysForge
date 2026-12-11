#!/usr/bin/env python3
"""Independent active-candidate check. Reads authorized metadata only. Not a sign-off."""
import argparse,csv,json,re,sys,pathlib
from collections import Counter
ap=argparse.ArgumentParser();ap.add_argument('--require-terminal',action='store_true');args=ap.parse_args()
here=pathlib.Path(__file__).resolve().parent
root=next(p for p in here.parents if (p/'AGENTS.md').exists())
def doc(name): return json.loads((here/name).read_text(encoding='utf8'))
def tsv(path):
    csv.field_size_limit(32*1024*1024)
    with path.open(encoding='utf8',newline='') as fh:return list(csv.DictReader(fh,delimiter='\t'))
def unique(seq,key=lambda x:x['id']):
    items=list(seq);result={key(x):x for x in items}
    if len(result)!=len(items): raise ValueError('duplicate stable identity: '+str([k for k,v in Counter(map(key,items)).items() if v>1]))
    return result
errs=[];need=lambda ok,why: None if ok else errs.append(str(why))
hex64=lambda s:isinstance(s,str) and bool(re.fullmatch('[a-f0-9]{64}',s))
P='469323f1592d3e9f49d907652f3f57d7c73f6792'
L=doc('FINAL_CLOSURE_LEDGER.json');G=doc('FINAL_GATE_MATRIX.json');idx=doc('EVIDENCE_INDEX.json')
rows=unique(L['rows']);orig=unique(tsv(root/'docs/final-parallel/sol-closure-20261210/p03/STOCK_RECONCILIATION.tsv'),lambda a:a['model']+'/'+a['preset'])
flat=unique(tsv(here/'FINAL_CLOSURE_LEDGER.tsv'));gates=unique(G['gates'],lambda x:x['gate']);gf=unique(tsv(here/'FINAL_GATE_MATRIX.tsv'),lambda x:x['gate'])
need(L['activeCandidate']==G['activeCandidate']==idx['activeCandidate']==P,'active product mismatch');need(set(rows)==set(orig)==set(flat) and len(rows)==256 and len({r['model'] for r in rows.values()})==42,'42 models/256 exact keys');need(L['isolated'].get('originalRows')==2 and L['isolated'].get('formalSigned')==0 and L['isolated'].get('technicalStatus')=='BLOCKED_SCOPE','isolated aggregate');need(sum(r['formalSigned'] for r in rows.values())==176 and 256-176+2==82,'formal numerator or original 82');need(sum(r['in220'] for r in rows.values())==220 and sum(r['in220'] and not r['formalSigned'] for r in rows.values())==54 and 2+sum(r['in220'] or not r['formalSigned'] for r in rows.values())==248,'original intersection or union');need(Counter(r['owner'] for r in rows.values())=={'P01':150,'P02':106},'original ownership totals')
legacy={'CHECK_CURRENT_DEPENDENCY_OR_REPRODUCE','INTEGRATION_RECHECK_DEPENDS_ON_P03_FINAL_HOST','VERIFIED_LOCAL_CANDIDATE_INTAKEN_AWAITING_FINAL_HOST'}
good={'VERIFIED_CURRENT','VERIFIED_EQUIVALENT'};blocked={'BLOCKED_SCOPE','BLOCKED_DEVICE','BLOCKED_CREDENTIAL','BLOCKED_APPROVAL','BLOCKED_ENV'}
route=doc('ROUTE_CURRENT_188_NATIVE_STOCKS.json');web={};mod=doc('NATIVE_70_COMPILER_CLOSURES.json');files={};meas=doc('PUPIL_59_ACTUAL_PROJECTION_4693.json');pr={};neg=set()
for a in route['archives']:
    need(a['after']==P and hex64(a['reportSha']) and a['zip'].startswith('sha256:'),'188 archive provenance')
    for r in a['rows']:
        k=(r['id'],a['base']);need(k not in web,k);web[k]=(r,a)
        need(r['id'] in rows and r['afterStart']==[rows[r['id']]['model']],k+('post-correction wrong or extraneous classroom',))
        need(all(hex64(p['oldPNG']) and (hex64(p['newPNG']) or (p['newPNG']=='IDENTICAL' and p['full'])) for p in r['phase']),k+('native capture digests',))
need(len(web)==376 and len({k[0] for k in web})==188 and {k[1] for k in web}=={'root','pages'},'188 exact dual native URL products')
for s in mod['shards']:
    need(s['product']==P and hex64(s['reportSHA']),'native compiled shard origin')
    for r in s['rows']:
        k=r['id'];need(k not in files,k);files[k]=r;g=r['moduleGraph']
        need(hex64(r['actual']) and r['actual']==r['expected'] and r['bytes']>0 and r['exit']==0 and g['teacherAppReachable'] is False and g['modules']>40 and hex64(g['normalizedSha256']),k+' unproved compiled closure')
need(len(files)==70 and set(files)<=set(rows),'70 compiled named files')
for a in meas['archives']:
    need(hex64(a['reportSHA']) and a['zip'].startswith('sha256:'),'projector source')
    for r in a['rows']:
        k=(r['id'],a['W'],a['palette']);need(k not in pr,k);pr[k]=r
        need(r['status']=='OBSERVED' and r['normal']==r['restored'] and len(r['images'])==3 and all(hex64(i['sha256']) and i['bytes']>0 for i in r['images']),k+('raw/restore',))
        if r['verdict']=='CLASS_CHANGED_WITHOUT_SCENE_OR_TEXT_GAIN':
            neg.add(k[0]);need(r['ratios']['canvas']==r['ratios']['button']==r['ratios']['documentFont']==1,k+('class-only verdict cannot mask gain',))
need(len(pr)==236 and len({k[0] for k in pr})==59 and len(neg)==40,'59 real projection cohort');need(all(len([k for k in pr if k[0]==i and pr[k]['verdict']=='CLASS_CHANGED_WITHOUT_SCENE_OR_TEXT_GAIN'])==4 for i in neg),'positive failures need both widths and palettes')
reb=doc('WHOLE_CANDIDATE_34_CURRENT_REBIND.json');hist={k for k,v in rows.items() if v['technicalStatus'] in good};need(set(reb['ids'])==hist and len(hist)==34,'historical full source identity')
for k in hist:
    for origin in ['pages','root']:
        r=web[(k,origin)][0];need(r['deep'] and len(r['phase'])>=3 and r['status']=='EXACT_SETTLED_NATIVE' and all(all(p[e] for e in ('full','visualScene','rawSemantics','hostText','nativeMarker')) for p in r['phase']),k+' exact native original rebind')
    need(k in files and k in neg,k+' native pupil or re-read actual classroom effect')
gaps=[];unar=[];unattributed=[];missing=[];blockids=[];stillwait=[];approved=[];checks=Counter()
for k,r in rows.items():
    x=r['activeCandidateReview'];o=orig[k];s=x['status'];checks[s]+=1
    need(s in good|blocked|{'NEEDS_WORK','NOT_APPLICABLE'} and x['product']==P,k+' status/product')
    need(json.loads(flat[k]['activeCandidateReview'])==x,k+' active TSV mismatch')
    signed=o['previousFormalEvidence'] in {'HISTORICAL_STRICT','STRICT_CLOUD_MODEL_REVIEW_PASS'}
    need(r['id']==r['model']+'/'+r['preset'] and r['authorization']==o['executionBoundary'] and r['previousStatus']==o['ownerCurrentStatus'] and r['in220']==(o['ownerCurrentStatus'] in legacy),k+' ownership/authorization identity')
    need(r['formalSigned']==signed and r['newFormalApproval'] is False and x['newFormalApproval'] is False,k+' formal alteration')
    need(x['originalScope']['authorization']==o['executionBoundary'] and x['originalScope']['row']==r['evidenceRow'] and x['sourceStatus']==r['previousStatus'],k+' missing original provenance')
    for e in x['evidence']:
        f=e.get('receipt','');need(pathlib.PurePosixPath(f).name==f and (here/f).is_file(),k+' missing exact supporting file '+f)
    if k in neg:need(x['checks'].get('pupilProjection')=='REPRODUCED_DEFECT__40_POSITIVE_AUTHORED_FILES' and s=='NEEDS_WORK',k+' masked real no-op')
    if r['in220'] and x['legacyDisposition'].startswith('UNADJUDICATED'):unar.append(k)
    if s in good:
        approved.append(k)
        gates_for_stock=x.get('gateEvidence',{})
        if set(gates_for_stock)!=set('ABCDEFG') or not x.get('evidence'):missing.append(k)
        for gate,ev in gates_for_stock.items():
            if ev.get('product')!=P or not ev.get('original') or not hex64(ev.get('sha256')) or not ev.get('scope'):missing.append(k+':'+gate)
        if s=='VERIFIED_EQUIVALENT' and not x.get('dependencyClosure'):missing.append(k+': dependencies')
    elif s in blocked:
        blockids.append(k);need(x.get('minimumRelief') and x.get('next') and x.get('basis') and x['originalScope'].get('url'),k+' blocker without authority, gap and relief')
    elif s=='NEEDS_WORK':gaps.append(k);need(x.get('next') and x.get('basis'),k+' no action')
    elif s=='NOT_APPLICABLE':need(x.get('originalSpecification'),k+' no original evidence for NA')
    if 'AWAITING' in s or s in legacy:stillwait.append(k)
need(checks['BLOCKED_SCOPE']==31 and sum(checks.values())==256,'original held vs eligible counts')
need(set(gates)==set(gf) and set(gates)==set('ABCDEFG')|{'T02-R','T03','T04–T07','T08','L3.unit','L3.pack','L3.web','L3.file','L3.platform','L3.gold','L3.performance','L3.hardware_release'},'missing original A-G/platform gate')
for k,g in gates.items():
    a=g['active4693'];need(a['product']==P and a.get('scope') and a['status'] in good|blocked|{'NEEDS_WORK','NOT_APPLICABLE'} and a['officialApproval'] is False and all((here/f).exists() for f in a['evidence']),k+' gate identity, sources or status')
    need(json.loads(gf[k]['active4693'])==a,k+' TSV gate identity')
    if a['status'] in good and not a['evidence']:missing.append(k)
    if a['status'] in blocked and not a.get('next'):unattributed.append(k)
need(not missing and not unattributed and not stillwait,'missing PASS, unattributed gate or stale owner label in authoritative status')
print(json.dumps({'product':P,'structuralErrors':errs,'eligibleWhole':225,'activeWholeCompleted':len(approved),'scopeBlocked':blockids,'currentOrdinaryWork':gaps,'unadjudicatedLegacyIDs':unar,'staleWaitingActiveIDs':stillwait,'evidenceMissingForPASS':missing,'unattributedRedIDs':unattributed,'openOriginalGateIDs':[k for k,g in gates.items() if g['active4693']['status']=='NEEDS_WORK'],'candidateEvidenceNotFormal':True},ensure_ascii=False,indent=2))
if errs:sys.exit(1)
if args.require_terminal and (gaps or unar or stillwait or missing or unattributed or any(g['active4693']['status']=='NEEDS_WORK' for g in gates.values())):sys.exit(2)
