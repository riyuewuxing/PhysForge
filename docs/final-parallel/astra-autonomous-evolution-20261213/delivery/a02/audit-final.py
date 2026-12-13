#!/usr/bin/env python3
"""Read only published A02 reports and historical authority. No model, executable, network or ZIP execution.
Usage: python3 audit-final.py [directory] [--challenge] . This checks completeness, not the product itself."""
import sys, json, hashlib, collections, copy, re
from pathlib import Path
from functools import lru_cache
assert __debug__
root=Path(next((x for x in sys.argv[1:] if x!='--challenge'),'.'))
def read(s):
 p=root/s
 if not p.is_file() or p.is_symlink():raise ValueError('missing/unsafe evidence '+s)
 return p.read_bytes()
def unique(pairs):
 d=dict(pairs)
 if len(d)!=len(pairs):raise ValueError('nonunique IDs '+repr([k for k,n in collections.Counter(k for k,v in pairs).items() if n>1]))
 return d
@lru_cache(None)
def load(n):return json.loads(read(n+'.json'),object_pairs_hook=unique)
oid=lambda b:hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
sha=lambda s:hashlib.sha256(read(s)).hexdigest()
C='c9d3aa500c6ac9c95e9a0b72168bef781cc1781b';F='9fc0228d09edae8ebee97abfc1fd1c7c80f04803';P='dced19b9e5da29dda8fda5b8b4cf30eb2d828784'
L=load('FINAL_CLOSURE_LEDGER');M=load('FINAL_GATE_MATRIX');I=load('EVIDENCE_INDEX')
H=load('historical-map');A=load('rc-routes')['allow'];G=load('geometry-1540')
B=load('browser-225');R=load('gate-c9d3aa50');W=load('graph-dced19b9');T=load('gate-9fc0228d')
E=load('exports-220');J=load('delta-15');S=load('sampled-laws');V=load('clock-c9d3aa50');K=load('permitted-c9d3aa50')
D=load('source-domains');Y=load('classroom-gold');Z=load('gold-pixels');O=load('platform-dced19b9')
def run(l,m,idx):
 out={n:[] for n in ['needsWork','unresolvedLegacy','missingEvidence','staleWaiting','unattributedRed','escalated','nonterminal','mismatch']}
 def test(v,msg,why='mismatch'):
  if not v:out[why].append(msg)
 def same(a,b,label):
  if set(a)!=set(b):
   for k in sorted(set(a)^set(b)):test(False,label+':'+str(k),'missingEvidence')
 def exists(f):return (root/f).is_file() and not (root/f).is_symlink() and (root/f).stat().st_size>0
 test(l['product']==m['product']==idx['product']==W['pins']['product']==O['product']==G['subject']==P,'final subject')
 test(E['product']==B['product']==S['subject']==V['subject']==R['pins']['product']==K['web']['candidate']==K['native']['candidate']==C,'RC cohort')
 test(T['pins']['product']==J['product']==F,'increment cohort')
 test(l['historicalBlob']==oid(read('historical-map.json'))=='cb31e5169984e8b498cd87cde736882f8ff4d430','history')
 test(H['counts']==l['counts'] and H['countOnly']==l['countOnly']=={'authorization':'NO_ACCESS','checks':0,'formalUnsigned':2},'two count-only')
 for f in l['shared']:test(exists(f),f,'missingEvidence')
 rows=l['keys'];orig=H['cases'];same(rows,orig,'inventory')
 test(len(orig)==256 and len({k.split('/')[0] for k in orig})==42 and len({v[0] for v in orig.values()})==256,'42/256')
 test(len({k.split('/')[0] for k in A})==42 and len(A)==225,'eligible')
 X={k for k,r in orig.items() if not r[5]};U={k for k,r in orig.items() if r[6]}
 counts=collections.Counter(orig[k][4] for k in U)
 test(counts=={'CHECK_CURRENT_DEPENDENCY_OR_REPRODUCE':130,'INTEGRATION_RECHECK_DEPENDS_ON_P03_FINAL_HOST':87,'VERIFIED_LOCAL_CANDIDATE_INTAKEN_AWAITING_FINAL_HOST':3},'original statuses')
 test((len(X)+2,len(U),len(U&X),len(U|X)+2,len(set(orig)-X),len(set(A)&X))==(82,220,54,248,176,56),'frozen arithmetic')
 test(sum(x[9]=='VERIFIED_EQUIVALENT' for x in orig.values())==40 and sum(x[9]=='NEEDS_WORK' for x in orig.values())==185,'predecessor')
 test(collections.Counter(r[1]for r in orig.values() if r[10]=='NO_ACCESS')=={'P01':15,'P02':16},'31 excludes')
 same(m['gates'],H['gates'],'gate identities')
 test(len(m['gates'])==19 and [k for k,v in m['gates'].items() if not v['cloud']]==['L3.hardware_release'],'18+1')
 for name,g in m['gates'].items():
  test(g['name']==H['gates'][name][0],name)
  test(g['state']!='NEEDS_WORK',name,'needsWork')
  test(g['state'] in ['VERIFIED_CURRENT','VERIFIED_EQUIVALENT','BLOCKED_SCOPE','BLOCKED_ENV','BLOCKED_APPROVAL','BLOCKED_DEVICE'],name,'nonterminal')
  test(g['result'] and g['proof'] and (g['runs'] or not g['cloud']),name,'missingEvidence')
  for f in g['proof']:test(exists(f),name+'→'+f,'missingEvidence')
  for r in g['runs']:test(str(r) in idx['runs'],name+':run'+str(r),'missingEvidence')
  test(not g['state'].startswith('BLOCKED') or g['blocked'],name,'unattributedRed')
  for b in g['blocked']:test(b in m['holds'] and len(m['holds'][b])==3 and all(m['holds'][b]),name+':'+b,'unattributedRed')
 test(set(m['holds'])=={'SCOPE','VAULT','MIXED','B4_PIN','SOFT60','GOLD','SERVICE','DEVICE','DECISION','RELEASE'},'hold codes')
 same(R['native'],A,'offline');same(B['clips'],A,'pair');same(E['clips'],U,'teacher')
 whole={k for k,r in A.items()if r['kind']=='whole'}
 same(S['ledger'],whole,'laws');same(V['rows'],whole,'clock')
 test(len(whole)==194 and len(K['rows'])==14 and len(S['restricted'])==10,'194/14/10')
 test(V['trace']==S['rawSha']==B['timeline']==load('rc-routes')['traceSha256'] and S['program']==V['lawProgram'],'same samples')
 test(S['totals']=={'archive':38533,'checks':19094,'emissions':38534,'quanta':168903,'rejected':194,'replacements':1,'samples':2894},'science totals')
 test(sum(x[0] for x in S['ledger'].values())==2894 and sum(x[1] for x in S['ledger'].values())==19094,'laws sum')
 test(sum(x['checks'] for x in K['rows'].values())==10695 and sum(x['records'] for x in K['rows'].values())==835 and K['stepsPerHost']==821,'prescribed sum')
 rcCount=collections.Counter(); active=collections.Counter(); changed=set()
 for k,v in orig.items():
  if k not in rows:
   if k in U or k in X:test(False,k,'unresolvedLegacy')
   continue
  r=rows[k];state=r.get('decision','')
  if state=='NEEDS_WORK':test(False,k,'needsWork')
  if re.search('PENDING|AWAITING|WAITING|DEPENDS_ON|UNKNOWN|INTERRUPTED',state):test(False,k,'staleWaiting')
  if state not in ['VERIFIED_EQUIVALENT','BLOCKED_SCOPE']:test(False,k,'nonterminal')
  if k in U or k in X:test(state in ['VERIFIED_EQUIVALENT','BLOCKED_SCOPE'],k,'unresolvedLegacy')
  test([r['line'],r['owner'],r['task'],r['signed'],r['old220'],r['old82'],r['scope']]==[v[0],v[1],v[2],v[5],v[6],not v[5],v[10]],k+':authority')
  test((v[7],v[8])==(k in X&U,k in X|U),k+':cross')
  test(len(l['profiles'].get(r['AG'],[]))==7 and r['L3'] and set(r['L3'])<=set(m['holds']),k+':terms')
  if v[-1]=='NO_ACCESS':
   test(k not in A and state=='BLOCKED_SCOPE' and r.get('reason')==v[3] and r['AG']=='NO_ACCESS' and 'zip' not in r and k not in G['keys'],k,'escalated')
   continue
  a=A[k];mode=a['kind'];rcCount[r['AG']]+=1
  test(state=='VERIFIED_EQUIVALENT' and mode==r['mode'] and a['scope']==v[3],k,'escalated')
  test(R['pins']['archives'][R['native'][k][0]][0]==r.get('offline') and R['native'][k][1]>0 and len(R['native'][k][2])==64,k+':offline','missingEvidence')
  pair=B['clips'][k];spatial=k.startswith('em-3d-magnetic-fields/')
  test(set(pair)==({'root','native','pages'} if spatial else {'root','native'}),k+':hosts')
  test([pair[x][0] for x in ('root','native','pages') if x in pair]==r.get('zip'),k+':zip','missingEvidence')
  for host,s in pair.items():
   test(B['zipReports'][str(s[0])][0]==host and s[2]>0 and str(s[0]) in idx['archives'],k+host,'missingEvidence')
  if k in whole:
   exp='FULL_SPATIAL' if spatial else ('FULL_ADVANCE' if V['rows'][k][0] else 'FULL_FROZEN')
   w=S['ledger'][k];test(r.get('numerical')==w[:2] and w[1]>=w[0]>0 and w[4] and 0<=w[3][0]<=1,k+':law','missingEvidence')
   test(r.get('probe')==pair['root'][3] and all(s[4]>0 and (s[5]>0)==V['rows'][k][0] and s[-1]>0 for s in pair.values()),k+':interaction','missingEvidence')
  elif mode=='fixed':
   exp='COLD_0'
   test(k not in E['clips'] and 'export' not in r and all(s[2:]==[1,'untouched initial only',0,0,0] for s in pair.values()),k,'escalated')
  elif mode in ('paused-binary','paused-comparison'):
   exp='PAUSED_0';test(all(s[2:]==[2,'paused only + cold reload',0,0,0] for s in pair.values()),k,'escalated')
  elif mode in ('cart','collision','classroom-ac'):
   exp='RESTRICTED_STEP';w=K['rows'][k];test(r.get('numerical')==[w['records'],w['checks']] and w['rejectedPerturbation'],k,'missingEvidence')
  else:
   exp='RESTRICTED_OBSERVE';w=S['restricted'][k];test(r.get('observation')==w[:2] and mode==w[0] and w[1]>0,k,'missingEvidence')
  test(exp==r['AG'],k+':profile','escalated')
  if k in U:
   hosts=E['clips'][k];test(set(hosts)=={'root','pages'},k+':teacher')
   test(r.get('export')==[hosts['root'][2],hosts['root'][0],hosts['pages'][0]] and hosts['root'][2]==hosts['pages'][2],k+':export','missingEvidence')
   for where,q in hosts.items():test(str(q[0]) in idx['archives'] and q[3]>0 and q[4]>0 and len(q[-1])==64,k+':decoded','missingEvidence')
   active[('whole'if k in whole else 'limited',hosts['root'][2])]+=1
  domain='B3_DCED' if k=='builder-optics-ray/parallel-glass-slab' else 'O01_9FC' if k.startswith('optics-wave-interference/') else 'N02_9FC' if k=='modern-rutherford-bohr/bohr-balmer-ensemble-vs-single' else 'BASE'
  test(r.get('domain')==domain,k+':dependency')
  vis=G['keys'].get(k,[]);test(r['visual']==len(vis) and (vis or k not in whole),k+':visual','missingEvidence')
  if domain!='BASE':
   changed.add(k);test(k in J['clips'] and k in T['native'],k+':delta','missingEvidence')
   if domain=='B3_DCED':test(all(str(v[3]) in ('16670313984','16670548379') for v in vis),k+':latest')
  if k in T['native']:test(T['native'][k]==R['native'][k][1:] and r.get('exportDelta')==[J['clips'][k][h][0]for h in ('root','pages')],k+':rebuild')
  if spatial or k=='em-induction-double-rod/single-rod-battery-drive':test('SOFT60' in r['L3'],k,'unattributedRed')
  if k in {v[0]for v in Y['flags'].values()}:test('GOLD'in r['L3']and r['gold'] in Z,k,'unattributedRed')
  if k.startswith('builder-mechanics-lab/')and k.split('/')[1]in R['B4']['historicalTwo']:test('B4_PIN'in r['L3'],k,'unattributedRed')
 test(len(changed)==13 and len(J['clips'])==15 and set(J['clips'])==set(T['native']),'affected coverage')
 test(rcCount=={'FULL_SPATIAL':9,'FULL_ADVANCE':142,'FULL_FROZEN':43,'RESTRICTED_STEP':14,'RESTRICTED_OBSERVE':10,'PAUSED_0':2,'COLD_0':5},'coverage totals')
 test(active=={('whole','LIVE_ARTIFACTS'):139,('whole','HELD_ARTIFACTS'):55,('limited','LIVE_ARTIFACTS'):12,('limited','HELD_ARTIFACTS'):14},'motion sets')
 test(len(G['keys'])==216 and sum(map(len,G['keys'].values()))==1540 and len(G['afterEdits'])==18 and G['minimumGap']>22,'layout')
 test(G['referenceAxes']=={'expanded':1540,'historical':1224,'representative':296},'axes')
 test(E['summary']['objects']==2640 and J['summary']['unchangedInitialAndPaper']==150 and J['summary']['objects']==180,'teacher paper')
 for x,v in Z.items():
  test(v['leftMismatch']==0 and v['rightMismatch']==0 and v['reference']==Y['flags'][x][1]['sha256'] and v['actual']==Y['flags'][x][2][0]['sha256'],x,'missingEvidence')
 test(len(Z)==4 and len(Y['e10Samples'])==9 and len(Y['arms'])==32 and Y['stats']['restores']==25,'cross-surface')
 for x in ['root','pages']:
  w=W['web'][x];test(w['files']==651 and w['nodeGzip']<350000 and w['manifest']==O['reports']['platform-'+x]['manifest'],x+':Web')
  test(len(O['reports']['platform-'+x]['pwa'])==9 and len(O['reports']['boundary-'+x]['presenter'])==8,x+':platform')
  test(W['derivation'][x]['last']['cssBytes']==823 and W['derivation'][x]['last']['renamedJs']==175 and W['derivation'][x]['last']['exact']==473 and W['derivation'][x]['last']['cacheEntries']==610,x+':compiled')
 for n,old,new in [('first',C,F),('last',F,P)]:
  q=D[n];test(q['exact']and q['base']==old and q['head']==new and [a[0]for a in q['files']if not a[0].startswith(('docs/final-parallel/astra-autonomous-evolution-20261213/delivery/a01/','.github/workflows/v4-evo-a01-'))]==['apps/web/src/index.css'],n+':domain')
 for g in [R,T]:
  test([g[t][v] for t in ['original','current']for v in ('files','assertions')]==[209,1224,13,163],'suites')
  test(g['content']['canonicalVault']=='RED 43 required, both 42' and g['typeScope']['priorCanonicalExit']==1 and g['typeScope']['protectedMixedTest']=='NOT_RUN','not green','unattributedRed')
 test(sum(v[1] for v in R['native'].values())==481380863 and max(v[1]for v in R['B4']['currentSix'].values())<2500000,'file budget')
 test(len(idx['portOrigin'])==13 and idx['portOrigin'][-1]['integration']==P,'port groups')
 test(len(idx['archives'])==190 and len(idx['runs'])==56 and sum(x['originals'] for x in idx['bundlesA02'])==128 and sum(x['members'] for x in idx['bundlesA02'])==13688,'inventory')
 for i,(runid,dig,n,via) in idx['archives'].items():
  group=idx['runs'][str(runid)];test(len(dig)==64 and i in group['originals'],i,'missingEvidence')
  if group['conclusion']!='success':test(group.get('redDisposition'),str(runid),'unattributedRed')
  test(group['url'].endswith('/'+str(runid)) and len(group['source'])==40,str(runid))
 for s in ['gold-pins','geometry-pins']:
  for i,x in load(s).items():test(idx['archives'][i][:2]==[x[1],x[-1]] and idx['runs'][str(x[1])]['source']==x[2],s+':'+i,'missingEvidence')
 for i,digest in [load('pair-pins')['trace']]+load('pair-pins')['browsers']:test(idx['archives'][str(i)][1]==digest,str(i),'missingEvidence')
 for g in [R,T,W]:
  for i,n,h in g['pins']['archives'].values():test(idx['archives'][str(i)][:2]==[g['pins']['run'],h],str(i),'missingEvidence')
 for q in ['media-pins','delta-15-pins']:
  for i,n,h in load(q)['artifacts']:test(idx['archives'][str(i)][1]==h,str(i),'missingEvidence')
 for k,v in O['inputs'].items():test(idx['archives'][str(v['id'])][1]==v['digest'],k,'missingEvidence')
 rec=load('receipts');s=load('source');test(rec['members']==2011 and rec['totalBytes']==247368992 and len(s['arts'])==len(rec['records'])==21,'initial inventory')
 for a in s['arts']:
  i=str(a['id']);test(a['digest']=='sha256:'+idx['archives'][i][1]and rec['records'][i]['sha256']==idx['archives'][i][1],i,'missingEvidence')
 return out
r=run(L,M,I)
assert len(L['keys'])==256
tried=[]
if '--challenge' in sys.argv:
 k='builder-optics-ray/parallel-glass-slab'
 for check in ['stale','dropped','changedApproval','missingProof','hiddenRed','scopeBroadened','wrongDomain','retiredGate','missingZero']:
  l,m,i=map(copy.deepcopy,[L,M,I]);rows=l['keys']
  if check=='stale':rows[k]['decision']='AWAITING_P03'
  if check=='dropped':del rows[k]
  if check=='changedApproval':rows[k]['signed']=not rows[k]['signed']
  if check=='missingProof':rows[k]['zip']=[]
  if check=='hiddenRed':del i['runs']['49100969274']['redDisposition']
  if check=='scopeBroadened':next(v for v in rows.values()if v['scope']=='NO_ACCESS')['decision']='VERIFIED_EQUIVALENT'
  if check=='wrongDomain':rows[k]['domain']='BASE'
  if check=='retiredGate':del m['gates']['T03']
  if check=='missingZero':l['countOnly']={'authorization':'NO_ACCESS','checks':0,'formalUnsigned':1}
  if not any(run(l,m,i).values()):raise ValueError('challenge not detected: '+check)
  tried.append(check)
print(json.dumps(dict(product=P,records=len(L['keys']),gates=len(M['gates']),issues=r,perturbationsRejected=tried,sha256={s:sha(s)for s in ['FINAL_CLOSURE_LEDGER.json','FINAL_GATE_MATRIX.json','EVIDENCE_INDEX.json','historical-map.json']},meaning='Cross-index integrity only, not a product approval. All declared scope/device, performance, original gate and release holds remain.'),sort_keys=True))
if any(r.values()):raise SystemExit(1)