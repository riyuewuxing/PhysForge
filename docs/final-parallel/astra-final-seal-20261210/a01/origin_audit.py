#!/usr/bin/env python3
"""Read-only metadata, never executes any referenced workflow/test or downloads its corpus."""
import concurrent.futures, hashlib, json, os, pathlib, re, urllib.error, urllib.request
dir=pathlib.Path(__file__).resolve().parent
rows=json.loads((dir/'FINAL_CLOSURE_LEDGER.json').read_text())['rows']
keys={}
for row in rows:
 if row['technicalStatus']=='BLOCKED_SCOPE': continue
 refs=set(re.findall(r'\b\d{10,}\b',';'.join(x or '' for x in [*row['previousRuns'],row['directionalRun']])))
 for r in refs: keys.setdefault(int(r),[]).append(row['id'])
repo='riyuewuxing/PhysForge'
base='https://api.github.com/repos/'+repo
def api(suffix):
 req=urllib.request.Request(base+suffix,headers={'Authorization':'Bearer '+os.environ['GH_TOKEN'],'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'physforge-a01-origin-audit'})
 with urllib.request.urlopen(req,timeout=25) as r: return json.load(r)
def verify(rid):
 ret={'id':rid,'keys':keys[rid]}
 try:
  run=api('/actions/runs/'+str(rid))
  assert run['repository']['full_name']==repo and not run['repository']['private']
  artifacts=api('/actions/runs/'+str(rid)+'/artifacts?per_page=100')
  ret.update(runnerSha=run['head_sha'],runnerBranch=run['head_branch'],workflow=run['path'],conclusion=run['conclusion'],event=run['event'],attempt=run['run_attempt'],artifactCount=artifacts['total_count'],artifacts=[{k:a.get(k) for k in ('id','name','size_in_bytes','expired','digest')} for a in artifacts['artifacts']])
  assert len(ret['artifacts'])==ret['artifactCount'], 'requires pagination'
 except Exception as e: ret['lookupError']=str(e)
 return ret
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool: audits=list(pool.map(verify,sorted(keys)))
out=pathlib.Path('evidence');out.mkdir(exist_ok=True)
(out/'origin-inventory.json').write_text(json.dumps({'note':'Runner SHA is not product SHA. Metadata and ZIP digests are not proof of applicable A–G gates. No historic artifact payloads executed or implicitly admitted.','repo':repo,'head':os.environ['GITHUB_SHA'],'runs':audits},indent=2)+'\n')
print(len(audits),'unique previous execution IDs;',sum('lookupError' in r for r in audits),'metadata lookup errors.')
if any('lookupError' in r for r in audits): raise SystemExit(1)
