#!/usr/bin/env python3
"""Independent, fail-closed reconciliation. Only parses permitted stock metadata.
Normal mode checks structural integrity, --require-terminal ALSO refuses open work.
The legacy S03 keys are not enumerated, printed, checked out or run."""
import argparse, csv, json, pathlib, sys
from collections import Counter
p = argparse.ArgumentParser()
p.add_argument('--require-terminal', action='store_true')
args = p.parse_args()
here = pathlib.Path(__file__).resolve().parent
root = next(x for x in here.parents if (x/'AGENTS.md').exists())
src = root/'docs/final-parallel/sol-closure-20261210/p03/STOCK_RECONCILIATION.tsv'
def read_tsv(path):
    with path.open(encoding='utf-8', newline='') as f: return list(csv.DictReader(f, delimiter='\t'))
ledger = json.loads((here/'FINAL_CLOSURE_LEDGER.json').read_text(encoding='utf-8'))
rows = ledger['rows']
table = read_tsv(here/'FINAL_CLOSURE_LEDGER.tsv')
original = read_tsv(src)
key = lambda r: r['model']+'/'+r['preset']
legacy = {'CHECK_CURRENT_DEPENDENCY_OR_REPRODUCE','INTEGRATION_RECHECK_DEPENDS_ON_P03_FINAL_HOST','VERIFIED_LOCAL_CANDIDATE_INTAKEN_AWAITING_FINAL_HOST'}
check = []
def need(ok, why):
    if not ok: check.append(why)
keys = [r['id'] for r in rows]
need(len(set(keys)) == len(keys) == 256, 'row uniqueness/denominator')
need({key(r) for r in original} == set(keys), 'original stock identity')
need(len({r['model'] for r in rows}) == 42, 'model denominator')
need(Counter(r['owner'] for r in rows) == {'P01':150,'P02':106}, 'owner counts')
orig = {key(r):r for r in original}
ts = {r['id']:r for r in table}
need(len(table)==256 and set(ts)==set(keys), 'TSV join')
good = {'VERIFIED_CURRENT','VERIFIED_EQUIVALENT'}
blocked = {'BLOCKED_SCOPE','BLOCKED_DEVICE','BLOCKED_CREDENTIAL','BLOCKED_APPROVAL','BLOCKED_ENV'}
need(ledger['isolated'].get('originalRows')==2 and ledger['isolated'].get('formalSigned')==0 and ledger['isolated'].get('technicalStatus')=='BLOCKED_SCOPE', 'isolation aggregate')
need(sum(r['formalSigned'] for r in rows)==176 and len(rows)-176+2==82, 'frozen formal tally')
need(sum(r['in220'] for r in rows)==220 and sum(r['in220'] and not r['formalSigned'] for r in rows)==54,'legacy-open intersection')
need(len([r for r in rows if r['in220'] or not r['formalSigned']])+2==248, 'legacy union')
cycles = json.loads((here/'FOUR_STATIC_CYCLES_CURRENT.json').read_text(encoding='utf-8'))
fb55 = json.loads((here/'FB55_WHOLE_BRIDGE_AND_REAL_NEGATIVES.json').read_text())
cf3a = json.loads((here/'CF3A_WHOLE_STOCK_AND_OWNER_PROOF.json').read_text())
for r in rows:
    id = r['id']; o = orig.get(id,{}); t = ts.get(id,{})
    need(key(r)==id and r['authorization']==o.get('executionBoundary') and r['previousStatus']==o.get('ownerCurrentStatus'), id+': scope or identity changed')
    need(r['in220']==(o.get('ownerCurrentStatus') in legacy), id+': old gate remapped')
    need(r['formalSigned']==(o.get('previousFormalEvidence') in {'HISTORICAL_STRICT','STRICT_CLOUD_MODEL_REVIEW_PASS'}) and r['newFormalApproval'] is False,id+': formal mutation')
    need(t.get('technicalStatus')==r['technicalStatus'] and json.loads(t['gateEvidence'])==r['gateEvidence'],id+': TSV/JSON mismatch')
    status = r['technicalStatus']
    need(status in good|blocked|{'NEEDS_WORK','NOT_APPLICABLE'},id+': unknown adjudication')
    if status in good:
        need(set(r['gateEvidence'])>=set('ABCDEFG'),id+': incomplete per-gate evidence')
        for gate,ev in r['gateEvidence'].items():
            need(isinstance(ev,dict) and ev.get('product')==ledger['product'] and bool(ev.get('source')) and bool(ev.get('original')) and bool(ev.get('hash')) and bool(ev.get('scope')), id+': '+gate+' lacks provenance')
        if status=='VERIFIED_EQUIVALENT':
            need(bool(r.get('dependencyClosure')),id+': no dependency closure proof')
    if status in blocked:
        need(bool(r.get('statusBasis')) and bool(r.get('next')) and (r['statusBasis'] in ledger['terms'] or r.get('blockerEvidence')),id+': no blocker, evidence or remedy')
    if status=='NOT_APPLICABLE': need(bool(r.get('specification')),id+': no specification')
    if r.get('statusBasis') in {'all-authorized-passive-cycle-current','fb55-b442-equivalent-passive-cycle'}:
        st=cycles['rows'].get(r['preset'],{})
        need(r['model']=='thermo-cycles-kinetic-md' and status==('VERIFIED_CURRENT' if r.get('statusBasis')=='all-authorized-passive-cycle-current' else 'VERIFIED_EQUIVALENT') and len(st.get('file',{}).get('sha256',''))==64 and st.get('visuals',{}).get('shaCompact'),id+': missing actual static-cycle originals')
        need(all(x.get('row',{}).get('kind') in {'rect','carnot','invalid'} and 'disabled' in x.get('row',{}).get('transport','') for x in st.get('science',{}).values()) and set(st.get('science',{}))=={'web','file'},id+': masked static transport')
        need(len(st.get('teacher',[]))==2 and all(len(x.get('case',{}).get('objects',[]))==6 and x.get('case',{}).get('playback') is True for x in st.get('teacher',[])),id+': missing scoped actual exports')
    if r.get('statusBasis')=='fb55-b442-equivalent-passive-cycle':
        f=fb55['rows'].get(r['preset'],{}); dep=f; rel=dep.get('fileRelation',{}); views=dep.get('shortScreens',[])
        need(dep.get('product')==fb55['product'] and r.get('dependencyClosure',{}).get('reference')==fb55['product'] and dep.get('fileRelation')==f.get('fileRelation') and rel.get('wholeOtherThanScopedStyleExact') is True and rel.get('newMinusOnlyExactRule')==rel.get('old') and len(rel.get('new',''))==64,id+': no exact single-rule file comparison')
        need(len(views)==8 and len({(v['lane'],v['mode']) for v in views})==8 and all(v.get('selectorMatched') is False and v.get('ownerGlyphCuts')==0 and len(v.get('pixelSHA',''))==64 for v in views),id+': static render dependency is not demonstrated inert')
        need(dep.get('trueDirect',{}).get('calibration',{}).get('reason')=='net::ERR_INTERNET_DISCONNECTED' and all(x.get('state')=='PASS' for x in dep.get('trueDirect',{}).get('scope',{}).values()) and set(dep.get('trueDirect',{}).get('scope',{}))=={'web','offline'},id+': no true current direct receipt')
    if r.get('statusBasis') in {'fb55-b442-equivalent-passive-cycle','all-authorized-e01-evidence'}:
        d=r['dependencyClosure'];need(cf3a['rows'].get(r['preset'],{}).get('rootAndPages')==d.get('rootAndPages') and d.get('product')==ledger['product'] and d.get('singleFile',{}).get('wholeExact') is True and d.get('singleFile',{}).get('old')==d.get('singleFile',{}).get('new') and {x.get('base') for x in d.get('rootAndPages',[])}=={'root','/PhysForge/'} and all(x['actualTeacherTabsAndPresentation'] and x['nontrivialChanges']==0 and x['requests']>0 for x in d['rootAndPages']),id+': no current real teacher/host observation')
    if r.get('statusBasis')=='all-authorized-e01-evidence':
        need(r['model']=='em-electrostatic-field' and status=='VERIFIED_EQUIVALENT',id+': unexpected scope')
        need(set(r['gateEvidence'])==set('ABCDEFG') and r.get('historicalAuxiliaryEvidence') is not None,id+': historical/release provenance')
        dep=r.get('dependencyClosure',{})
        need(dep.get('product')==ledger['product'] and len(dep.get('offlineExact',''))==64 and len(dep.get('rootAndPages',[]))==2,id+': no two-base+offline proof')
        for ed in dep.get('rootAndPages',[]):
            need(ed.get('requests',0)>0 and ed.get('nontrivialChanges')==0 and len(ed.get('hash',''))==64,id+': compiled layout dependency is not equivalent')
    if r.get('statusBasis')=='cf3a-visible-current-and-measured-large':
        f=cf3a['rows'].get(r['preset'],{});vis=f.get('visual',{});ph=f.get('phys',{});cur=vis.get('current',[]);large=vis.get('priorLarge',[])
        need(f.get('product')==ledger['product'] and f.get('visibleOnly') and r['model']=='modern-photoelectric-compton' and status=='VERIFIED_EQUIVALENT' and not r['newFormalApproval'],id+': wrong optical scope/approval')
        need(len(cur)==16 and len(large)==24 and all(x['rule'] is False for x in large) and all(len(x['edit'])==len(x['sha'])==64 for x in cur) and len({(v['host'],v['theme'],v['w'],v['role']) for v in cur+large})==40,id+': incomplete authenticated optical state matrix')
        need(len(ph.get('traces',[]))==2 and {v['host'] for v in ph['traces']}=={'web','file'} and all(v['status']=='PASS_SCOPED' and v['beforeOracle'] and v['afterOracle'] and v['events'] for v in ph['traces']),id+': no real scientific edit/threshold')
        need(len(f.get('teacher',[]))==2 and all(len(x['objects'])==6 and x['held'] and x['decodedNativeFrames']>1 for x in f['teacher']),id+': missing original six-format export/decode')
        need(len(f.get('ink',[]))==4 and all(len(x['rows'])==2 and all(z[2]==z[3]==0 for z in x['rows']) for x in f['ink']),id+': actual corrected visible touch owner obscures chart')
need(sum(r['technicalStatus'] in good for r in rows)==ledger['summary']['wholeRowsVerified'],'summary good keys != actual')
need(sum(r['technicalStatus']=='NEEDS_WORK' for r in rows)==ledger['summary']['currentWholeRowsOpen'],'summary open keys != actual')

print(json.dumps({'product':ledger['product'],'rows':len(rows),'technicalCounts':dict(Counter(r['technicalStatus'] for r in rows)), 'openIDs':[r['id'] for r in rows if r['technicalStatus']=='NEEDS_WORK'], 'unadjudicatedOldIDs':[r['id'] for r in rows if r['in220'] and r['technicalStatus']=='NEEDS_WORK'],'errors':check},ensure_ascii=False,indent=2))
if check: sys.exit(1)
if args.require_terminal and (any(r['technicalStatus']=='NEEDS_WORK' for r in rows) or ledger['phase']!='SECOND_AUDIT_COMPLETE'): sys.exit(2)
