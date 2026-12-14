"""MIT. Exact, standard tar.xz. No hard-link semantics for a teacher.
Sort once by release role, related lesson and verified content identity.
Deduplicate *only* the transient read-only staging inodes. Every output
member is a regular file: editing one host after extraction can't corrupt
the other. Raw/ZIP and per-component numbers are independently accumulated.
"""
from collections import Counter, defaultdict
from pathlib import Path
import hashlib, json, lzma, os, re, shutil, subprocess, tarfile, time, zipfile, zlib
from assemble import tree, OUT, PRODUCT, E
from lessons import read, save, check, digest

def location(path):
    if path.startswith('native/'): return 'lessons'
    if path.startswith('root-dist/'): return 'root'
    if path.startswith('pages/PhysForge/'): return 'subpath'
    return 'guide'

def physical(root):
    seen=set()
    result=Counter()
    for p in root.rglob('*'):
        if p.is_symlink(): continue
        q=p.stat()
        if p.is_file():
            result['files']+=1
            result['logical']+=q.st_size
        k=q.st_dev,q.st_ino
        if k not in seen:
            seen.add(k)
            result['allocated']+=q.st_blocks*512
            if p.is_file(): result['inodeFiles']+=1
    return dict(result)

def sourceFootprint():
    out={}
    for d in ['apps','packages','content','simulations','scripts','.git','node_modules','evidence']:
        if Path(d).is_dir():
            out[d]=physical(Path(d))
    # Per-root allocation counts links within each measurement only, so these
    # subtotals are *not* additive (e.g. pnpm) and not the full remote repo.
    return out

def measureNative(data):
    # Exact nonoverlapping source byte categories. Keep delimiters and inline
    # data URLs inside their owners. Group only complete equal blocks as
    # definite duplicate lower bound (no extrapolation to unseen code).
    total=Counter()
    for m in re.finditer(rb'<(script|style)(?:\s[^>]*?)?>(.*?)</\1\s*>',data,re.S|re.I):
        total[m[1].decode().lower()]+=len(m[2])
    total['other']=len(data)-sum(total.values())
    check(total['other']>=0,'inline accounting')
    return total

def part(data):
    # Exact partition of byte streams, not a similarity estimate or an
    # inference that the repeated bytes can be deleted from an offline file.
    # Delimiter anchors resynchronize chunks after a changed preset literal.
    p=0
    for m in re.finditer(rb'(?:\}\);|\},\{|function |[A-Za-z0-9+/]AAA[A-Za-z0-9+/])',data):
        if m.end()-p>=8192:
            yield data[p:m.end()]
            p=m.end()
    if p<len(data):
        yield data[p:]

class Sink:
    def __init__(self):
        self.n=0
        self.hash=hashlib.sha256()
    def write(self,b):
        self.n+=len(b)
        self.hash.update(b)
        return len(b)
    def tell(self): return self.n
    def flush(self): pass

def census(files,full):
    classes=defaultdict(Counter)
    sites=defaultdict(Counter)
    groups=defaultdict(Counter)
    byHash=defaultdict(list)
    blockBytes=Counter()
    nativeBytes=Counter()
    big=[]
    total=Counter()
    z=Sink() # real streaming ZIP envelope, no redundant second product staged
    start=time.monotonic()
    with zipfile.ZipFile(z,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6,allowZip64=False) as zip:
        for name,h in sorted(files.items()):
            p=OUT/name
            data=p.read_bytes()
            where=location(name)
            byHash[h].append(name)
            if where=='lessons':
                nativeBytes.update(measureNative(data))
                if full:
                    for chunk in part(data):
                        blockBytes.setdefault(digest(chunk),len(chunk))
            kind=p.suffix.lower() or '(no extension)'
            rec={'raw':len(data),'files':1}
            if full:
                i=zipfile.ZipInfo(name,date_time=(2026,12,14,0,0,0))
                i.external_attr=0o100644<<16
                zip.writestr(i,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
                rec['deflate']=i.compress_size
            sites[where].update(rec)
            classes[where+':'+kind].update(rec)
            if where=='lessons':groups[p.parent.name].update(rec)
            big.append([len(data),name,h,rec.get('deflate')])
            total.update(rec)
    report=dict(total=total,byRole=sites,byComponent=classes,byModel=groups,
                inline=nativeBytes,largest=sorted(big,reverse=True)[:12],
                uniqueFiles=len(byHash),seconds=round(time.monotonic()-start,3))
    if full:
        raw=sites['lessons']['raw']
        report['lessonBlocks']={'raw':raw,'unique':sum(blockBytes.values()),'exactRepeatedLowerBound':raw-sum(blockBytes.values()),
            'distinctBlocks':len(blockBytes),'algorithm':'SHA256 of non-overlapping, delimiter-aligned byte ranges; include file tails'}
        # ZIP data descriptors, 16 bytes per member, are specific to
        # non-seekable output. Subtract them for equal-seekable comparison.
        check(z.n==sum((30+46)+2*len(p.encode())+16 for p in files)+22+total['deflate'],'ZIP size accounting')
        report['zip']={'streaming':z.n,'streamingDigest':z.hash.hexdigest(),'equivalentSeekable':z.n-16*len(files)}
    return byHash,report

def logicalGroup(p,h):
    role=location(p)
    if role=='guide': return (0,'',p)
    if role=='lessons':return (1,p.split('/')[1],p)
    key=re.sub(r'-[A-Za-z0-9_-]{8}(?=\.)','',Path(p).name)
    return (2,Path(p).suffix+':'+key,h)

def main():
    # Standalone reconstruction policy. No external path, release cache,
    # mutable artifact or prior pack participates in building the tree.
    expected=read(E/'rebuild.json')
    files=tree(OUT)
    check(len(files)==expected['members'] and expected['source']==PRODUCT,'source')
    sums=files.copy()
    check(sums.pop('SHA256SUMS')==expected['manifest'],'manifest')
    check((OUT/'SHA256SUMS').read_text()==''.join(h+'  '+p+'\n' for p,h in sorted(sums.items())),'tree drift')
    check(len({n.casefold() for n in files})==len(files),'case-insensitive collision')
    check(sum(1 for n in files if location(n)=='lessons')==225,'all lessons')
    for n in files:
        if n.startswith('native/builder-mechanics-lab/'):
            check((OUT/n).stat().st_size<2500000,'B4 budget')
    analysis=os.environ.get('PF_COST','1')=='1'
    byHash,cost=census(files,analysis)
    report={'source':PRODUCT,'workflow':os.environ['GITHUB_SHA'],'manifest':expected['manifest'],
            'rebuild':expected['run'],'before':physical(OUT),'cost':cost,'disk':sourceFootprint()}
    save(E/'space.json',report)
    # Only after all builders and sign-off manifests finish. Distribution
    # stores no hardlinks, no symlinks, no executable overlay scripts.
    same=Counter()
    for h,names in byHash.items():
        first=OUT/names[0]
        for name in names[1:]:
            p=OUT/name
            check(p.read_bytes()==first.read_bytes(),'collision')
            tmp=p.with_name(p.name+'.link-a06')
            os.link(first,tmp)
            os.replace(tmp,p)
            same['identicalBytes']+=p.stat().st_size;same['copies']+=1
            if {location(names[0]),location(name)}=={'root','subpath'}:same['acrossHosts']+=p.stat().st_size
    report.update(dedup=same,after=physical(OUT))
    check(tree(OUT)==files,'dedup altered bytes')
    order=sorted(files,key=lambda n:(logicalGroup(n,files[n]),n))
    archive=Path('distribution/PhysForge-V4-independent-'+PRODUCT[:12]+'.tar.xz')
    archive.parent.mkdir(exist_ok=True)
    start=time.monotonic()
    with lzma.open(archive,'xb',format=lzma.FORMAT_XZ,check=lzma.CHECK_CRC64,
        filters=[{'id':lzma.FILTER_LZMA2,'preset':6,'dict_size':32<<20}]) as stream:
        with tarfile.open(fileobj=stream,mode='w|',format=tarfile.PAX_FORMAT,bufsize=256<<10) as dst:
            for name in order:
                member=tarfile.TarInfo(name)
                member.size=(OUT/name).stat().st_size
                member.mode=0o644
                with (OUT/name).open('rb') as src:dst.addfile(member,src)
    report['packSeconds']=round(time.monotonic()-start,3)
    report['xz']=dict(name=archive.name,bytes=archive.stat().st_size,sha256=digest(archive.read_bytes()),
        filter='LZMA2 preset=6 dict_size=33554432 CRC64',
        version=subprocess.check_output(['xz','--version'],text=True).strip())
    save(E/'space.json',report)
    print('PF_COST',json.dumps({k:v for k,v in report.items() if k!='cost'}),json.dumps({k:v for k,v in cost.items() if k not in ('byModel','largest','byComponent')}),flush=True)
    print('PF_COMPONENTS',json.dumps(cost['byComponent']),flush=True)
    check(report['after']['inodeFiles']==len(byHash),'on-disk dedup')
    check(archive.stat().st_size<55_000_000,'A06 packaging size regression; review before promotion')
    check(archive.stat().st_size<sum((OUT/n).stat().st_size for n in files)//8,'storage ratio')
    start=time.monotonic()
    # Simulate clean recovery into fresh ordinary files. Include the one-time
    # simultaneous staged and restored trees in measured QA peak disk.
    # The only removed directory is this throwaway runner's validated staging.
    check(OUT==Path('classroom') and Path('evidence/rebuild.json').is_file(),'staging guard')
    restored=Path('restored')
    restored.mkdir()
    with tarfile.open(archive,'r|xz') as reader:
        seen=set()
        for member in reader:
            n=member.name
            check(member.isreg() and n in files and n not in seen,'non-regular, unexpected or duplicate member')
            check(not Path(n).is_absolute() and '..' not in Path(n).parts,'unsafe path')
            with reader.extractfile(member) as material:
                data=material.read()
            check(digest(data)==files[n],'restore hash mismatch '+n)
            q=restored/n
            q.parent.mkdir(parents=True,exist_ok=True)
            with q.open('xb') as fd:fd.write(data)
            seen.add(n)
    check(seen==set(files) and tree(restored)==files,'incomplete restoration')
    report['restoreSeconds']=round(time.monotonic()-start,3)
    report['unpacked']=physical(restored)
    check(report['unpacked']['inodeFiles']==len(files),'cross-site write isolation')
    shutil.rmtree(OUT)
    restored.rename(OUT)
    save(E/'space.json',report)
    print('PF_UNPACK',json.dumps({k:report[k] for k in ['unpacked','restoreSeconds','manifest','xz']}))
if __name__=='__main__':
    main()
