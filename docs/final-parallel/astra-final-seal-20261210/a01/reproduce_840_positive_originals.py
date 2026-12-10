import sys,os,json,hashlib,zipfile,pathlib,subprocess,concurrent.futures
spec=[[48623620428,"c0565b812adc83ce1dcf8bb1cf5884ba9f424844","a01-b442-21-view-",4],[48624763395,"4c44cab1645215c499b75b80d9aa5daa7bd05b78","a01-b442-21-final-view-",18],[48625810770,"92d3a4e4ad2d873eb6e0132fd6776e8730ac0524","a01-b442-two-uhd-native-palette-",1]]
repo='riyuewuxing/PhysForge';branch='cloud/v4-astra-final-seal-a01-20261210';ev=pathlib.Path('evidence');ev.mkdir(exist_ok=True);dst=pathlib.Path('download');dst.mkdir(exist_ok=True);tmp=pathlib.Path(os.environ['RUNNER_TEMP'])
def query(s):return json.loads(subprocess.check_output(['gh','api','repos/'+repo+s]))
meta=query('');assert meta['visibility']=='public' and not meta['private']
sources=[];todo=[]
for i,d,p,k in spec:
 r=query('/actions/runs/'+str(i));assert r['head_sha']==d and r['head_branch']==branch and not r['repository']['private']
 ar=[a for a in query('/actions/runs/'+str(i)+'/artifacts?per_page=100')['artifacts'] if a['name'].startswith(p)];assert len(ar)==k,(i,len(ar),k)
 sources.append({'id':i,'driver':d,'originalWorkflowConclusion':r['conclusion'],'artifacts':[{z:a[z] for z in ('id','name','digest','size_in_bytes')} for a in ar]});todo.extend(ar)
def take(a):
 path=tmp/('a01-'+str(a['id'])+'.zip')
 with path.open('wb') as fp:subprocess.run(['gh','api','repos/'+repo+'/actions/artifacts/'+str(a['id'])+'/zip'],stdout=fp,check=True)
 with path.open('rb') as fp:assert 'sha256:'+hashlib.file_digest(fp,'sha256').hexdigest()==a['digest']
 dest=dst/a['name'];dest.mkdir(exist_ok=True)
 with zipfile.ZipFile(path) as z:
  assert z.testzip() is None
  for name in z.namelist():
   parts=pathlib.PurePosixPath(name).parts;assert parts and '..' not in parts and not pathlib.PurePosixPath(name).is_absolute()
   if name.endswith(('.png','/report.json')):z.extract(name,dest)
 return a['name']
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:
 for name in ex.map(take,todo):print('verified exact public artifact',name,flush=True)
(ev/'sources.json').write_text(json.dumps(sources,indent=2)+'\n')
