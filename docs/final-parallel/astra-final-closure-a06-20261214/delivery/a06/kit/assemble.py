"""Rebuild the adopted independent R18 preview from source, not an old artifact.
The six provenance documents reproduce historical records, not execution IDs.
Fresh reconstruction identities are exclusively in evidence/rebuild.json.
"""
import os, subprocess, zipfile, sys, json, hashlib, time, gzip, zlib
from pathlib import Path
from lessons import check, read, save, digest

A4=Path(os.environ['PF_QA']).parent
R=A4/'recovery'
OUT=Path('classroom')
E=Path('evidence')
R18='465538eb9fafb229af0cedaf04566d06e9a52065'
PRODUCT=os.environ['PF_UI_PRODUCT']
HISTORIC=os.environ['PF_FLAVOR']=='r18'
PIN=read(R/'RECONSTRUCT.json')
SCOPE=read(A4/'qa/scope.json')
META=read(A4/'PACKAGE_RECIPE.json')
DX=read(R/'INDEX.json') if HISTORIC else read(Path(os.environ['PF_PREVIOUS'])/'r22'/'INDEX.json')

def put(path,data):
    check(not path.exists(),'duplicate: '+str(path))
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(data)
def archive(path):
    d=PIN['documents'][path]
    data=(R/d['stored']).read_bytes()
    check(digest(data)==d['sha'],'metadata: '+path)
    return data
def dump(obj):
    return (json.dumps(obj,indent=2,ensure_ascii=False)+'\n').encode('utf8')
def tree(root):
    paths={}
    for p in root.rglob('*'):
        check(not p.is_symlink(),'no links in payload')
        if p.is_file():
            key=p.relative_to(root).as_posix()
            check(all(ord(c)>=32 and c not in ':\\' for c in key) and not any(part.startswith('.') for part in Path(key).parts),'member')
            paths[key]=digest(p.read_bytes())
    return paths

def web():
    hosts={}
    for site,base,sub in [('root','/','root-dist/'),('pages','/PhysForge/','pages/PhysForge/')]:
        root=OUT/sub
        items=tree(root)
        check(len(items)>0,'empty web')
        data=''.join(h+'  ./'+p+'\n' for p,h in sorted(items.items())).encode()
        info=read('artifacts/products/'+site+'.json')
        check(info['base']==base and info['product']==PRODUCT and info['source']==os.environ['GITHUB_SHA'],'site identity')
        check(info['count']==len(items) and info['manifestSha256']==digest(data) and info['gzip']<350000,'site bytes or entry budget')
        if HISTORIC:
            frozen=archive('proof/'+site+'.json')
            actual={k:v for k,v in info.items() if k!='source'}
            check(actual=={k:v for k,v in json.loads(frozen).items() if k!='source'},'frozen web '+site)
        else:
            frozen=dump(info)
        put(OUT/f'proof/{site}.json',frozen if HISTORIC else dump(dict(info,source=PRODUCT)))
        put(OUT/f'proof/{site}.SHA256SUMS',data)
        hosts[site]=dict(info,folder=sub)
    return hosts

def build():
    check(PIN['product']==META['product']==R18 and (not HISTORIC or PRODUCT==R18),'archives')
    check(subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()==PRODUCT,'source checkout')
    out=dict(source=PRODUCT,workflow=os.environ['GITHUB_SHA'],run=int(os.environ['GITHUB_RUN_ID']),zlib=zlib.ZLIB_RUNTIME_VERSION,
             node=subprocess.check_output(['node','--version'],text=True).strip(),pnpm=subprocess.check_output(['pnpm','-v'],text=True).strip(),
             lock=digest(Path('pnpm-lock.yaml').read_bytes()),fresh=read(E/'lessons.json')['summary'])
    check(len(DX['native'])==225,'lesson count')
    hosts=web()
    idx=DX.copy()
    shards=read(A4/'qa/shards.json')
    rows=[]
    expected={x['file']:x for x in DX['native']}
    check(set(expected)=={r['id']+'.html' for r in SCOPE['allowed']},'set')
    for key,allow in shards.items():
        if HISTORIC:
            batch=[r for r in DX['native'] if r['shard']==key]
        else:
            batch=[expected[name+'.html'] for name in allow]
        check(sorted(r['file'] for r in batch)==sorted(n+'.html' for n in allow),'batch')
        raw=[{k:r[k] for k in ['model','preset','authorization','profile','file','sha256','bytes']} for r in batch]
        for r in raw:
            f=OUT/'native'/r['file']
            check(f.stat().st_size==r['bytes'] and digest(f.read_bytes())==r['sha256'],'member '+str(f))
            rows.append(dict(r,shard=key))
        put(OUT/f'proof/{key}.json',dump(dict(source=DX['workflow'] if HISTORIC else PRODUCT,product=PRODUCT,rows=raw)))
    check(len(rows)==225,'shards')
    # Historical documents are compared against their canonical unmodified hashes.
    guide=archive('START.html')
    if HISTORIC:
        origin={k:v for k,v in META.items() if k not in ['license','start','thirdPartyNotices']}
        start=META['start']
        index=archive('INDEX.json')
        lessons=archive('LESSONS.md')
        finder=archive('proof/finder.json')
    else:
        check(guide.count(R18[:8].encode())==1,'guide version')
        guide=guide.replace(R18[:8].encode(),PRODUCT[:8].encode())
        start='PhysForge V4 · 独立课堂工程候选 '+PRODUCT+'\n未采纳，未发布，不覆盖旧站和旧档案。\n双击 START.html，225 份独立 HTML 可断网使用。194 个整族、26 个限定演示、5 个仅首帧，不扩展许可。\nWeb 两种基址各自独立，只在新目录用临时浏览器环境。勿以 file: 直接打开 Web。\n根站：python3 -m http.server 8741 --bind 127.0.0.1 --directory root-dist\n子路径：python3 -m http.server 8742 --bind 127.0.0.1 --directory pages\n打开 http://127.0.0.1:8741/ 或 http://127.0.0.1:8742/PhysForge/ 。关闭用 Ctrl+C。\n完整性：在解包目录中执行 sha256sum -c --strict SHA256SUMS，先与公开提交中的总清单摘要比对，失败勿用。\n'
        # Compiler-run IDs live outside this deterministic product. No agent
        # workspace path, host clock, or short-lived download pointer belongs here.
        hosts={k:dict(v,source=PRODUCT) for k,v in hosts.items()}
        finder=dump(dict(version=PRODUCT,source=digest(archive('START.html')),guide=digest(guide)))
        index=dump(dict(product=PRODUCT,web=hosts,native=rows,guide=digest(guide),formal=False))
        origin=dict(product=PRODUCT,lock=out['lock'],nativeReference=DX['product'],scope=digest((A4/'qa/scope.json').read_bytes()))
        lessons=('# 独立课堂课程索引\n\n'+''.join(f"- [{v['model']} / {v['preset']}](native/{v['file']}) · {v['profile']} · {v['authorization']}\n" for v in rows)).encode()
    for name,data in [('START.html',guide),('proof/finder.json',finder),('proof/origin.json',dump(origin)),('INDEX.json',index),('LICENSE',META['license'].encode()),
                      ('THIRD_PARTY_NOTICES.md',META['thirdPartyNotices'].encode()),('LC-RLC.md',(A4/'LC-RLC.md').read_bytes()),('START.txt',('\ufeff'+start).encode()),('LESSONS.md',lessons)]:
        put(OUT/name,data)
    items=tree(OUT)
    sums=''.join(h+'  '+p+'\n' for p,h in sorted(items.items())).encode()
    put(OUT/'SHA256SUMS',sums)
    out.update(web=hosts,manifest=digest(sums),members=len(items)+1,index=digest(index),archiveOriginal=HISTORIC)
    check(out['members']==245+sum(h['count'] for h in hosts.values()),'members') # 225 lessons + 20 other files
    if HISTORIC:
        check(PIN['manifest']==digest(sums),'R18 manifest')
        order=[]
        for site,host in hosts.items():
            order.extend(sorted(p for p in items if p.startswith(host['folder'])))
            order.extend(['proof/'+site+'.json','proof/'+site+'.SHA256SUMS'])
        for key in shards:
            order.append('proof/'+key+'.json')
            order.extend('native/'+r['file'] for r in DX['native'] if r['shard']==key)
        order.extend(['START.html','proof/finder.json','proof/origin.json','INDEX.json','LICENSE','THIRD_PARTY_NOTICES.md','LC-RLC.md','START.txt','LESSONS.md','SHA256SUMS'])
        check(set(order)==set(items)|{'SHA256SUMS'} and len(order)==1551,'order')
        before=time.monotonic()
        z=Path('preview-rebuilt.zip')
        with zipfile.ZipFile(z,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6,allowZip64=False) as dst:
            for p in order:
                i=zipfile.ZipInfo(p,date_time=(2026,12,14,0,0,0))
                i.external_attr=0o100644<<16
                dst.writestr(i,(OUT/p).read_bytes(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
        with z.open('rb') as f:
            zipsha=hashlib.file_digest(f,'sha256').hexdigest()
        with zipfile.ZipFile(z) as reader:
            for p in order:
                check(digest(reader.read(p))==digest((OUT/p).read_bytes()),'readback: '+p)
        out.update(zipSha256=zipsha,zipBytes=z.stat().st_size,zipSeconds=round(time.monotonic()-before,3))
    save(E/'rebuild.json',out)
    print(json.dumps(out))
    if HISTORIC:
        check(out['zipSha256']==PIN['canonical']['sha256'],'R18 envelope')
if __name__=='__main__':
    build()
