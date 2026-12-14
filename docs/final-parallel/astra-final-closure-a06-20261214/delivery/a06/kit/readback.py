"""Read back public A06 output, not a build input. No extraction of Web site payloads."""
import hashlib, json, os, sys, subprocess, tempfile, zipfile
from pathlib import Path
import verify, science
root=Path(__file__).parent
def read(p): return json.loads((root/p).read_bytes())
def check(ok,name):
    if not ok: raise ValueError(name)
def git_api(endpoint):
    return ['gh','api','repos/riyuewuxing/PhysForge/'+endpoint]
receipt=read('RECEIPTS.json')
check(os.environ['GITHUB_REPOSITORY']=='riyuewuxing/PhysForge','wrong repo')
out=Path('evidence');out.mkdir()
lock=read('TARGET.json')
summary={'runner':os.environ['GITHUB_SHA'],'product':lock['product'],'receipts':{}}
for key,expected in receipt['jobs'].items():
    url='actions/artifacts/'+str(expected['id'])
    meta=json.loads(subprocess.check_output(git_api(url)))
    check(meta['id']==expected['id'] and meta['name']==expected['name'] and not meta['expired'],'asset identity')
    check(meta['workflow_run']['id']==expected['run'] and meta['workflow_run']['head_sha']==expected['workflow'],'exact run')
    check(meta['size_in_bytes']==expected['bytes'] and meta['digest']=='sha256:'+expected['sha'],'manifest')
    result=summary['receipts'][key]={'received':expected['id']}
    with tempfile.TemporaryDirectory(dir=os.environ['RUNNER_TEMP']) as tmp:
        f=Path(tmp)/'outer.zip'
        with f.open('xb') as fd:subprocess.run(git_api(url+'/zip'),stdout=fd,check=True)
        result['sha']=verify.sha(f.read_bytes())
        check(f.stat().st_size==expected['bytes'] and expected['sha']==result['sha'],'transport')
        with zipfile.ZipFile(f) as archive:
            check(archive.testzip() is None,'CRC')
            names=archive.namelist()
            check(len(names)==len(set(names)),'duplicate')
            if key=='distribution':
                check(names==[expected['file']],'single distribution')
                file=Path(tmp)/'classroom.tar.xz';file.write_bytes(archive.read(names[0]))
                result.update(verify.inspect(verify.entries(file,lock),lock))
            else:
                files=[n for n in names if n in ('views.json','evidence/views.json')]
                check(len(files)==1,'views report')
                raw=archive.read(files[0]);v=json.loads(raw)
                check(v['product']==lock['product'] and v['runner']==expected['workflow'] and v['host']==key,'views')
                check(v['observations']['sha256']==receipt['source']['traceSha256'],'independent comparison')
                rows=science.collect(v,receipt['oracles'])
                result.update(rawSha=verify.sha(raw),records=rows,shots=sum(len(q['images']) for q in v['rows']))
                for r in rows: print('PF_FIELD',json.dumps({'base':key,**r},separators=(',',':')))
                print('PF_SOLVE',json.dumps({'base':key,'analysis':science.validate(rows)}))
        print('PF_RECEIPT',json.dumps({key:{k:v for k,v in result.items() if k!='records'}}))
(out/'verified.json').write_text(json.dumps(summary,indent=2)+'\n')
