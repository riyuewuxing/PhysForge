#!/usr/bin/env python3
"""Summarize ALREADY captured, anonymised classroom compositor receipts. Never launches
software, fetches a URL, reads keys, changes simulation state, or grants acceptance."""
import argparse,csv,json,math,pathlib,re,statistics,sys
p=argparse.ArgumentParser();p.add_argument('receipt');a=p.parse_args()
fn=pathlib.Path(a.receipt).resolve();r=json.loads(fn.read_text());d=fn.parent
if not re.fullmatch('[0-9a-f]{40}',r['product']) or not re.fullmatch('[0-9a-f]{64}',r['manifestSha256']):raise ValueError('need exact product & manifest')
if r['scene']!='em-3d-magnetic-fields/finite-solenoid-3d' or r['fieldLines']!=33 or r['coils']!=10:raise ValueError('not the matched educational scene')
def data(name):
 f=(d/r[name]).resolve();assert f.parent==d and f.suffix=='.csv'
 with f.open(encoding='utf-8',newline='') as fd:rows=list(csv.DictReader(fd))
 assert len(rows)>=2
 out=[]
 for v in rows:
  at=float(v['present_ms']);phys=float(v['physics_t_s']);h=v['scene_crop_sha256'];assert all(map(math.isfinite,[at,phys])) and re.fullmatch('[0-9a-f]{64}',h)
  if out:assert at>out[-1][0] and phys+1e-12>=out[-1][1]
  out.append((at,phys,h))
 return out
def percentile(xs,f):return sorted(xs)[max(0,math.ceil(f*len(xs))-1)]
active,paused=data('activeCsv'),data('pausedCsv')
def changed(rows):
 return [rows[0]]+[y for x,y in zip(rows,rows[1:]) if y[1]>x[1]+1e-12 and y[2]!=x[2]]
def controls(row):
 return {'distinctPhysicalTimes':len({t for _,t,_ in row}),'distinctSceneCrops':len({h for _,_,h in row})}
q=changed(active);spans=[y[0]-x[0] for x,y in zip(q,q[1:])]
assert spans,'no independently changing scene frames'
# Whole observation time is the denominator, including trailing/starting stalls.
hz=(len(q)-1)*1000/(active[-1][0]-active[0][0])
out={'product':r['product'],'manifest':r['manifestSha256'],'displayHz':r['displayHz'],'reportedRendererClass':r['rendererClass'],'observedMs':active[-1][0]-active[0][0],'activeRecords':len(active),'genuineAdjacentSceneChanges':len(q)-1,'actualChangedHz':hz,'p50Ms':statistics.median(spans),'p95Ms':percentile(spans,.95),'p99Ms':percentile(spans,.99),'active':controls(active),'paused':controls(paused),'officialSeal':False}
if r['rendererClass']!='hardware':out['disposition']='NOT_REAL_HW_PROOF'
elif controls(paused)!={'distinctPhysicalTimes':1,'distinctSceneCrops':1}:out['disposition']='INCONCLUSIVE_PAUSED_CONTROL'
elif len(q)-1<180:out['disposition']='INCONCLUSIVE_SHORT_SAMPLE'
else:out['disposition']='OBSERVED_AT_OR_ABOVE_60__MANUAL_REVIEW_REQUIRED' if hz>=60 else 'MEASURED_BELOW_60'
print(json.dumps(out,indent=2))
