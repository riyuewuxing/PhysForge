"""MIT. Read-only check of the A07 classroom, before opening any course.
No extractor, network, repo checkout or third-party modules required.
Input: an unpacked directory OR an exact inner tar.xz and its published Git lock.
"""
import argparse, hashlib, json, re, tarfile
from pathlib import Path, PurePosixPath

def require(test, message):
    if not test: raise ValueError(message)

def sha(blob):
    return hashlib.sha256(blob).hexdigest()

def regular(path):
    return path.is_file() and not path.is_symlink()

def name_ok(name):
    p=PurePosixPath(name)
    return (bool(p.parts) and not p.is_absolute() and str(p)==name and '..' not in p.parts
            and not any(x in name for x in ('\\',':','\n','\r','\x00')))

def entries(path,lock):
    require(not path.is_symlink(),'unexpected alias')
    if path.is_dir():
        for item in path.rglob('*'):
            require(not item.is_symlink(),'links not accepted')
            if item.is_dir(): continue
            require(regular(item) and item.stat().st_size<=lock['largest'],'unrecognized file')
            yield item.relative_to(path).as_posix(),item.read_bytes()
    else:
        require(regular(path) and path.stat().st_size==lock['xzBytes'],'envelope length')
        with path.open('rb') as f:
            require(sha(f.read())==lock['xz'],'envelope SHA-256')
            f.seek(0)
            with tarfile.open(fileobj=f,mode='r|xz') as archive:
                for m in archive:
                    require(m.isreg() and 0<=m.size<=lock['largest'],'nonfile or unexpected size')
                    require(name_ok(m.name),'unsafe member name')
                    with archive.extractfile(m) as f1: yield m.name,f1.read()

def inspect(items,lock):
    actual={}; metadata={}; size=0; names=set()
    for name,data in items:
        require(name_ok(name) and name.casefold() not in names,'duplicate or unsafe path')
        names.add(name.casefold()); size+=len(data)
        require(len(names)<=lock['members'] and size<=lock['bytes'],'unexpected expansion')
        actual[name]=(len(data),sha(data))
        if name in ('INDEX.json','SHA256SUMS','proof/origin.json'): metadata[name]=data
    require(len(actual)==lock['members'] and size==lock['bytes'],'incomplete tree')
    require(actual.pop('SHA256SUMS')[1]==lock['manifest'],'manifest authority')
    require(metadata['SHA256SUMS']==''.join(h+'  '+n+'\n' for n,(_,h) in sorted(actual.items())).encode(),'changed file')
    require(actual["INDEX.json"][1]==lock["index"],"index digest")
    idx=json.loads(metadata['INDEX.json'])
    require(idx['product']==lock['product'] and idx['formal'] is False,'identity / approval')
    require(json.loads(metadata['proof/origin.json'])['lock']==lock['pnpm'],'dependency lock')
    require(idx['guide']==actual['START.html'][1],'launcher digest')
    ids=set()
    for r in idx['native']:
        k=r['model']+'/'+r['preset']
        require(k not in ids and r['file']==k+'.html','course identity')
        ids.add(k)
        require(actual['native/'+r['file']]==(r['bytes'],r['sha256']),'course digest')
        if r['model']=='builder-mechanics-lab': require(r['bytes']<2500000,'B4')
    require(len(ids)==225 and len({i.split('/')[0] for i in ids})==42,'approved course set')
    for host,prefix in [('root','root-dist/'),('pages','pages/PhysForge/')]:
        site=idx['web'][host]
        require(site['gzip']<350000 and site['folder']==prefix,'delivery contract')
        files={k[len(prefix):]:v for k,v in actual.items() if k.startswith(prefix)}
        sums=''.join(h+'  ./'+k+'\n' for k,(_,h) in sorted(files.items())).encode()
        require(len(files)==site['count'] and site['manifestSha256']==sha(sums)==lock[host],host)
    return dict(product=idx['product'],members=len(names),logical=size,courses=len(ids),accepted=False)

def negatives():
    # All seven mutations must be refused before any content is opened.
    for path in ['','..','../x','/root','drive:path','x\\y','a//b']:
        require(not name_ok(path),'path control')
    for seq in [[('a',b''),('A',b'')],[('a',b''),('a',b'')],[('a',b'forged')]]:
        try: inspect(seq,{'members':2,'bytes':1})
        except ValueError as e:
            require(str(e) in ('duplicate or unsafe path','unexpected expansion'),'unexpected refusal')
        else: raise ValueError('bad input accepted')

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('input',type=Path,nargs='+')
    cli.add_argument('--lock',type=Path,default=Path(__file__).with_name('TARGET_R29.json'))
    args=cli.parse_args()
    pin=json.loads(args.lock.read_bytes())
    require(re.fullmatch('[0-9a-f]{40}',pin['product']),'bad product')
    negatives()
    for source in args.input:
        print('PF_CHECK',json.dumps(inspect(entries(source,pin),pin)))
