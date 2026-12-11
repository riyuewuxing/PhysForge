"""Read event headers, not job bodies; check that a branch-only product edit will not run any unisolated workflow. This is a conservative branch/path classifier, not a workflow executor."""
import json,os,sys,re,subprocess,hashlib
from pathlib import Path
import yaml
ROOT=Path('.github/workflows'); current=os.environ['GITHUB_REF_NAME']; required='cloud/v4-astra-final-seal-a01-20261210';assert current==required and os.environ['GITHUB_REPOSITORY']=='riyuewuxing/PhysForge'
prod=["apps/singlefile-exporter/export.mjs","apps/singlefile-exporter/licensed-pupil-projection.mjs","apps/singlefile-exporter/src/licensedPupilProjection.ts","apps/singlefile-exporter/src/licensedPupilProjection.css"];dest=Path('evidence');dest.mkdir(exist_ok=True)
def header(p):
 scan=False;buf=[]
 with p.open(encoding='utf-8-sig') as f:
  for line in f:
   if not scan:
    if re.match(r"^(?:on|'on'|\"on\")\s*:",line):scan=True;buf.append(line)
    elif re.match(r"^jobs\s*:",line):break
   elif re.match(r"^[\w'\"-]+\s*:",line):break
   else:buf.append(line)
 if not buf:raise ValueError('uncertain trigger header '+p.name)
 return yaml.load(''.join(buf),Loader=yaml.BaseLoader)['on']
def match(text,pat):
 if not isinstance(pat,str) or any(c in pat for c in ['{','[','(','\\','+']):raise ValueError('non-trivial pattern requires manual proof '+repr(pat))
 i=0;s=''
 while i<len(pat):
  if pat[i:i+3]=='**/':s+='(?:.*/)?';i+=3
  elif pat[i:i+2]=='**':s+='.*';i+=2
  elif pat[i]=='*':s+='[^/]*';i+=1
  elif pat[i]=='?':s+='[^/]';i+=1
  else:s+=re.escape(pat[i]);i+=1
 return bool(re.fullmatch(s,text))
def filtered(text,includes,ignores):
 if includes is not None:
  allow=False
  for p in includes if isinstance(includes,list) else [includes]:
   neg=p.startswith('!');pat=p[1:] if neg else p
   if match(text,pat):allow=not neg
  if not allow:return False
 if ignores is not None and any(match(text,p) for p in (ignores if isinstance(ignores,list) else [ignores])):return False
 return True
rows=[];hits=[];indeterminate=[]
for path in sorted(ROOT.glob('*.y*ml')):
 try:
  on=header(path); cfg=on.get('push') if isinstance(on,dict) else None; kinds=on.keys() if isinstance(on,dict) else on if isinstance(on,list) else [on]
  if 'push' not in kinds: decision='NO_PUSH'
  else:
   cfg=cfg or {};assert isinstance(cfg,dict)
   if (('tags' in cfg or 'tags-ignore' in cfg) and 'branches' not in cfg and 'branches-ignore' not in cfg) or not filtered(current,cfg.get('branches'),cfg.get('branches-ignore')):decision='BRANCH_EXCLUDED'
   elif not any(filtered(q,cfg.get('paths'),cfg.get('paths-ignore')) for q in prod):decision='PATH_EXCLUDED'
   else:decision='CAN_TRIGGER';hits.append(path.name)
  rows.append({'file':path.name,'headerSha256':hashlib.sha256(json.dumps(on,sort_keys=True,separators=(',',':')).encode()).hexdigest(),'push':cfg,'decision':decision})
 except Exception as e:indeterminate.append([path.name,str(e)])
out={'repo':os.environ['GITHUB_REPOSITORY'],'branch':current,'source':os.environ['GITHUB_SHA'],'productPaths':prod,'tree':subprocess.check_output(['git','rev-parse','HEAD:.github/workflows'],text=True).strip(),'files':len(rows)+len(indeterminate),'hits':hits,'indeterminate':indeterminate,'headers':rows,'scope':'No workflow job or model body is read and no product filesystem checkout exists. Only event header semantics for the exact four named product paths as a jointly applied push (any matching path triggers). A new or changed workflow tree invalidates this decision.'};(dest/'trigger-filters.json').write_text(json.dumps(out,indent=2)+'\n');print('workflow headers, definite hits, uncertain',out['files'],hits,indeterminate);assert out['files']>=790 and not hits and not indeterminate
