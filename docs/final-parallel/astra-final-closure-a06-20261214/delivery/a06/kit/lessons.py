"""MIT. Build self-contained lessons, not shortcuts to a server.
Fast path: only reuse an exact literal binding if the ENTIRE resulting file
equals the independent frozen per-lesson digest and size for this source
line. New projections or changed compilers always fall back to native Vite.
No prior lesson, archive, browser cache, or network input.
"""
from collections import defaultdict
from pathlib import Path
import hashlib, json, os, re, subprocess, time
from concurrent.futures import ThreadPoolExecutor, as_completed

def check(ok, message):
    if not ok:
        raise ValueError(message)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def read(p):
    return json.loads(Path(p).read_text())

def save(p, obj):
    p=Path(p)
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(obj, ensure_ascii=False, indent=2)+'\n')

def materialize(template, old, row):
    # The bound argument can also appear as a literal in the catalog. Never
    # replace that string globally. Do not export the candidate until its
    # exact byte identity, including the catalog, is proven.
    a,b=old.encode(),row['preset'].encode()
    if len(template)+len(b)-len(a)!=row['bytes']:
        return
    for i in [m.start() for m in re.finditer(re.escape(a),template)][:32]:
        candidate=template[:i]+b+template[i+len(a):]
        if digest(candidate)==row['sha256']:
            return candidate

def main():
    t=time.monotonic()
    old=os.environ['PF_FLAVOR']=='r18'
    qa=Path(os.environ['PF_QA'])
    baseline=read(qa.parent/'recovery'/'INDEX.json' if old else Path(os.environ['PF_PREVIOUS'])/'r22'/'INDEX.json')
    check(baseline['product']==('465538eb9fafb229af0cedaf04566d06e9a52065' if old else '45516977ec4119618ca80d38d509d0b55b942c45'),'baseline')
    allowed=read(qa/'scope.json')['allowed']
    keys={row['id']:row for row in allowed}
    groups=defaultdict(list)
    for row in baseline['native']:
        model,preset=row['model'],row['preset']
        key=model+'/'+preset
        check(re.fullmatch(r'[\w-]+/[\w-]+',key,re.ASCII) and row['file']==key+'.html','path')
        check(all(row[k]==keys[key][k] for k in ('model','preset','authorization','profile')),'profile')
        check(re.fullmatch(r'[0-9a-f]{64}',row['sha256']) and row['bytes']>0,'fingerprint')
        groups[model].append(row)
    check(len(groups)==42 and len(keys)==len(allowed)==len(baseline['native'])==225,'scope')
    check(set(keys)=={r['file'][:-5] for r in baseline['native']},'missing or duplicate')
    target=Path('classroom/native').resolve()
    target.mkdir(parents=True,exist_ok=False)
    # Native builds share Vite/Tailwind roots even with per-model outputs.
    # A noncanonical file is NEVER a template or a product. End all writer
    # contention, retain its fingerprint, and retry only that member, twice
    # in serial. BOTH isolated compiler outputs must exactly equal the pin.
    rejected=[]
    def build(rows):
        start=time.monotonic()
        templates=[]
        output=[]
        for row in rows:
            p=target/row['file']
            p.parent.mkdir(exist_ok=True)
            check(not p.exists(),'stale member')
            data=None
            if os.getenv('PF_EXHAUSTIVE','0')!='1':
                for file,template in templates:
                    data=materialize(template,file,row)
                    if data is not None:
                        p.write_bytes(data)
                        via=file
                        break
            if data is None:
                cmd=['node','apps/singlefile-exporter/export.mjs','--model',row['model'],'--preset',row['preset'],'--out',str(p)]
                subprocess.run(cmd,check=True,timeout=240)
                data=p.read_bytes()
                if len(data)!=row['bytes'] or digest(data)!=row['sha256']:
                    rejected.append((row,cmd,p,dict(file=row['file'],bytes=len(data),sha256=digest(data))))
                    continue
                templates.append((row['preset'],data))
                via=None
            check(len(data)==row['bytes'] and digest(data)==row['sha256'],'new bytes require independent scientific & browser requalification: '+row['file'])
            check(row['model']!='builder-mechanics-lab' or len(data)<2500000,'B4 cap')
            output.append([row['file'],via,row['bytes'],row['sha256']])
        return dict(model=rows[0]['model'],elapsed=round(time.monotonic()-start,3),members=output)
    workers=min(2,os.cpu_count() or 1)
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results=[item.result() for item in as_completed([pool.submit(build,g) for g in sorted(groups.values(),key=len,reverse=True)])]
    diagnostics=[]
    for row,cmd,p,first in rejected:
        check(p.is_file() and not p.is_symlink() and digest(p.read_bytes())==first['sha256'],'unexpected native writer')
        check(p.parent.parent==target and row['file']==p.relative_to(target).as_posix(),'output boundary')
        record={'rejected':first,'isolated':[]}
        diagnostics.append(record)
        save('evidence/compiler-drift.json',diagnostics)
        print('PF_REJECTED_MEMBER',json.dumps(first),flush=True)
        started=time.monotonic()
        for i in range(2):
            p.unlink()
            subprocess.run(cmd,check=True,timeout=240)
            check(p.is_file() and not p.is_symlink(),'missing isolated native output')
            data=p.read_bytes()
            record['isolated'].append(dict(bytes=len(data),sha256=digest(data)))
            save('evidence/compiler-drift.json',diagnostics)
            check(len(data)==row['bytes'] and digest(data)==row['sha256'],'persistent native change: '+row['file'])
            check(row['model']!='builder-mechanics-lab' or len(data)<2500000,'B4 cap')
        saved=next(g for g in results if g['model']==row['model'])
        saved['members'].append([row['file'],None,row['bytes'],row['sha256']])
        saved['elapsed']+=round(time.monotonic()-started,3)
    results.sort(key=lambda x:x['model'])
    totals=[r for g in results for r in g['members']]
    check(len(totals)==225 and len(list(target.rglob('*.html')))==225,'incomplete directory')
    summary=dict(product=os.environ['PF_UI_PRODUCT'],sourceIndex=baseline['product'],members=len(totals),
                 bytes=sum(r[2] for r in totals),fullBuilds=sum(r[1] is None for r in totals),
                 verifiedBindings=sum(r[1] is not None for r in totals),rejectedOutputs=len(rejected),extraCompilations=2*len(rejected),workers=workers,seconds=round(time.monotonic()-t,3))
    print(summary,flush=True)
    save('evidence/lessons.json',dict(summary=summary,groups=results))

if __name__=='__main__':
    main()
