"""MIT. Reproduce the complete R22 product from R21's verified R18+Web tree
and a pinned native seven-file build. Do not substitute another product, real
accounts, URLs or a production site. No execution of any file in an archive.
"""
from contextlib import ExitStack
from pathlib import Path, PurePosixPath
import io, json, stat, sys, zipfile, hashlib, zlib

def digest(b):
    return hashlib.sha256(b).hexdigest()

def dump(d):
    return (json.dumps(d,ensure_ascii=False,indent=2)+'\n').encode()

def inspect(z):
    names=z.namelist()
    assert len(set(names))==len(names)
    for i in z.infolist():
        p=PurePosixPath(i.filename)
        assert str(p)==i.filename and not p.is_absolute() and '..' not in p.parts
        assert '\\' not in i.filename and ':' not in i.filename
        assert not stat.S_ISLNK(i.external_attr>>16)
    assert sum(i.file_size for i in z.infolist())<1200000000 and z.testzip() is None
    return z

def main(lock,src,dest,mode):
    assert mode in ('primary','restore') and not dest.exists() and __debug__
    plan=json.loads(lock.read_text())
    ids=plan[mode]
    product=plan['product']
    origin={k:v for k,v in plan.items() if k not in ['start','restore']}
    with ExitStack() as stack:
        def unpack(k):
            it=ids[k]
            file=src/(str(it['id'])+'.zip')
            assert not file.is_symlink() and file.stat().st_size==it['bytes'] and digest(file.read_bytes())==it['sha256']
            return inspect(stack.enter_context(zipfile.ZipFile(file)))
        tree=unpack('tree')
        if mode=='restore':
            body=tree.read(plan['prior']['canonical']['name'])
            assert digest(body)==plan['prior']['canonical']['sha256']
            tree=inspect(stack.enter_context(zipfile.ZipFile(io.BytesIO(body))))
        extra=unpack('thermal')
        assert len(tree.namelist())==1551
        raw=tree.read('SHA256SUMS')
        assert digest(raw)==plan['prior']['manifest']
        old=dict((n,s) for s,n in (line.split('  ',1) for line in raw.decode().splitlines()))
        assert len(old)==1550 and set(tree.namelist())==set(old)|{'SHA256SUMS'}
        idx=json.loads(tree.read('INDEX.json'))
        assert idx['product']==plan['prior']['product'] and idx['workflow']==plan['prior']['workflow'] and not idx['formal']
        assert len(idx['native'])==225 and len({v['file'] for v in idx['native']})==225
        assert idx['nativeComponent']['product']==plan['inherited']['product']
        patch=json.loads(extra.read('products/native.json'))
        assert patch['product']==product and patch['source']==ids['thermal']['workflow']
        closure=json.loads(extra.read('closure.json'))
        assert closure['unchanged']==218 and closure['product']==product and closure['source']==patch['source']
        assert closure['cases']==320 and len(closure['rows'])==225
        incoming={r['file']:r for r in patch['rows'] if r['model']=='thermo-cycles-kinetic-md'}
        assert len(incoming)==7 and sorted(incoming)==sorted(closure['changed'])==sorted(plan['thermalHashes'])
        assert all((lhs!=rhs)==(n in incoming) for n,lhs,rhs in closure['rows'])
        changes={'START.txt':b'\xef\xbb\xbf'+plan['start'].encode()}
        menu=tree.read('START.html')
        assert digest(menu)==plan['prior']['guide'] and menu.count(plan['prior']['product'][:8].encode())==1
        menu=menu.replace(plan['prior']['product'][:8].encode(),product[:8].encode())
        assert digest(menu)==plan['guide']
        changes['START.html']=menu
        distribution=plan['primary']['thermal']
        idx.update(product=product,guide=plan['guide'],workflow=distribution['workflow'],run=distribution['run'],nativeComponent=plan['inherited'],thermalComponent=distribution)
        inherited,patched=0,0
        for rec in idx['native']:
            f=rec['file']
            if f not in incoming:
                assert rec['sha256']==old['native/'+f]
                inherited+=1
                continue
            hit=incoming[f]
            assert all(rec[key]==hit[key] for key in ['model','preset','authorization','profile'])
            assert rec['sha256']==old['native/'+f] and hit['sha256']!=rec['sha256']
            payload=extra.read('products/'+f)
            assert digest(payload)==plan['thermalHashes'][f]==hit['sha256'] and len(payload)==hit['bytes']<2500000
            changes['native/'+f]=payload
            rec.update(hit,shard='thermal',artifact=distribution['id'])
            patched+=1
        assert (inherited,patched)==(218,7)
        for shard in ('native-0','native-1','native-2','native-3'):
            f='proof/'+shard+'.json'
            report=json.loads(tree.read(f))
            report['rows']=[r for r in report['rows'] if r['file'] not in incoming]
            assert [r['file'] for r in report['rows']]==[r['file'] for r in idx['native'] if r['shard']==shard]
            report['note']='R18 subset after replacing T02; unmodified archive provenance in proof/origin.json'
            changes[f]=dump(report)
        changes['proof/origin.json']=dump(dict(delivery=origin,thermal=[v for v in idx['native'] if v['shard']=='thermal'],base=json.loads(tree.read('proof/origin.json'))))
        changes['INDEX.json']=dump(idx)
        assert len(changes)==15 and set(changes)<=set(old)
        assert all(not n.startswith(('root-dist/','pages/')) for n in changes)
        sums={}
        z=stack.enter_context(zipfile.ZipFile(dest,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6,allowZip64=False))
        def put(name,raw):
            assert name not in sums
            item=zipfile.ZipInfo(name,(2026,12,14,0,0,0))
            item.external_attr=0o100644<<16
            z.writestr(item,raw,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
            sums[name]=digest(raw)
        for n in sorted(old):
            content=tree.read(n)
            assert digest(content)==old[n]
            if n in changes:
                content=changes[n]
            put(n,content)
        put('SHA256SUMS',''.join(s+'  '+n+'\n' for n,s in sorted(sums.items())).encode())
    with zipfile.ZipFile(dest) as z:
        inspect(z)
        assert set(z.namelist())==set(sums) and len(sums)==1551
        assert all(digest(z.read(n))==s for n,s in sums.items())
        assert all(digest(z.read('native/'+r['file']))==r['sha256'] for r in idx['native'])
    return dict(name=dest.name,product=product,mode=mode,zlib=zlib.ZLIB_RUNTIME_VERSION,sha256=digest(dest.read_bytes()),bytes=dest.stat().st_size,members=len(sums),native=inherited+patched,replaced=patched,web=1306,manifest=sums['SHA256SUMS'],index=sums['INDEX.json'],sources=ids)

if __name__=='__main__':
    assert len(sys.argv)==5
    print(json.dumps(main(Path(sys.argv[1]),Path(sys.argv[2]),Path(sys.argv[3]),sys.argv[4]),indent=2))
