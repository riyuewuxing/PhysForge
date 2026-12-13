"""Reconstruct the immutable 25cdf59d archive without the assembly, finder,
or freeze artifacts. A separate receipt identifies the true recovery inputs.

Only accepts the *preapproved* published dual-web and six-shard equivalents in
RECONSTRUCT.json. For a later authorized fresh build, its independently checked
artifact IDs, provenance and digests must first be bound in a reviewed copy of
the inputs section. Never edit the archived inner provenance. The output hash,
all HTML fingerprints and both full Web manifests remain hard checks.
"""
import hashlib, json, stat, sys, zipfile, zlib
from contextlib import ExitStack
from pathlib import Path, PurePosixPath

HERE = Path(__file__).parent
A04 = HERE.parents[3] / 'astra-final-closure-20261213' / 'delivery' / 'a04'
LOCK = json.loads((HERE / 'RECONSTRUCT.json').read_text())
RECIPE = json.loads((HERE.parent / 'PACKAGE_RECIPE.json').read_text())
CANDIDATE = '25cdf59d34d96a1b3c184cc2164509fab17027c6'
DIGEST = 'e15c34f9111d665d930dc6ea6301557563996debf9e9d9faa5c2383365f1413b'
MANIFEST = 'cef302575a6969397a73191c33e7448e4980b299359fd5d31aa14e5b119d551e'

def require(ok, why):
    if not ok:
        raise ValueError(why)

def safe(name):
    p = PurePosixPath(name)
    return (str(p) == name and not p.is_absolute() and '..' not in p.parts and
            '\\' not in name and ':' not in name and all(ord(x) >= 32 for x in name)
            and not any(x.lower() in {'.env','.git','credentials','id_rsa','.npmrc','.netrc','storage-state.json'} for x in p.parts))

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def dump(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False)+'\n').encode()

def archived(name):
    desc = LOCK['documents'][name]
    require(safe(desc['stored']), 'invalid document path')
    root = A04 / 'recovery' if desc.get('inherit') == 'A04' else HERE
    raw = (root / desc['stored']).read_bytes()
    require(sha(raw) == desc['sha'], 'archive metadata changed: '+name)
    return raw

def reconstruct(src, dest):
    idx = json.loads(archived('INDEX.json'))
    require(LOCK['product'] == RECIPE['product'] == idx['product'] == CANDIDATE, 'candidate')
    require(idx['workflow'] == LOCK['workflow'] and not idx['formal'], 'candidate provenance')
    require(LOCK['manifest'] == MANIFEST and LOCK['canonical']['sha256'] == DIGEST, 'wrong reference')
    expected = {r['file']: r for r in idx['native']}
    require(len(expected) == len(idx['native']) == 225, 'duplicate or missing lessons')
    require(set(LOCK['inputs']) == {'web'} | set(RECIPE['shards']), 'wrong components')
    checks = {}
    provenance = {}
    with ExitStack() as stack:
        inputs = {}
        for key, v in LOCK['inputs'].items():
            require(isinstance(v['id'], int), 'bad input')
            p = src / (str(v['id'])+'.zip')
            require(not p.is_symlink() and p.stat().st_size == v['bytes'] and sha(p.read_bytes()) == v['sha256'], 'input '+key)
            z = stack.enter_context(zipfile.ZipFile(p))
            require(len(set(z.namelist())) == len(z.namelist()) and
                    all(safe(f.filename) and not stat.S_ISLNK(f.external_attr >> 16) for f in z.infolist()) and
                    sum(f.file_size for f in z.infolist()) < 1000000000 and z.testzip() is None, 'unsafe input')
            inputs[key] = z
            report = json.loads(z.read('products/'+('root' if key == 'web' else 'native')+'.json'))
            require(report['source'] == v['workflow'] and report['product'] == v['product'], 'wrong input '+key)
            provenance[key] = dict(product=v['product'], source=v['workflow'], run=v['run'], artifact=v['id'], sha256=v['sha256'])
        output = stack.enter_context(zipfile.ZipFile(dest, 'x', compression=zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=False))

        def add(name, raw, digest=None):
            require(safe(name) and name not in checks, 'unsafe output')
            checks[name] = sha(raw)
            if digest is not None:
                require(checks[name] == digest, 'wrong member: '+name)
            f = zipfile.ZipInfo(name, date_time=(2026,12,14,0,0,0))
            f.external_attr = 0o100644 << 16
            output.writestr(f, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)

        web = inputs['web']
        for host, folder in [('root','root-dist/'),('pages','pages/PhysForge/')]:
            raw = web.read('products/'+host+'.SHA256SUMS')
            ref = json.loads(archived('proof/'+host+'.json'))
            actual = json.loads(web.read('products/'+host+'.json'))
            require(actual['product'] == provenance['web']['product'] and actual['source'] == provenance['web']['source'], 'web identity')
            require(sha(raw) == ref['manifestSha256'] == actual['manifestSha256'], 'web payload changed')
            rows = raw.decode().splitlines()
            prefix = 'products/'+host+'-dist/'
            require(len(rows) == 653 == sum(p.startswith(prefix) for p in web.namelist()), 'web count')
            for row in rows:
                sig, name = row.split('  ./', 1)
                require(safe(name), 'web filename')
                add(folder+name, web.read(prefix+name), sig)
            add('proof/'+host+'.json', archived('proof/'+host+'.json'))
            add('proof/'+host+'.SHA256SUMS', raw)
        for key, allow in RECIPE['shards'].items():
            z = inputs[key]
            rows = json.loads(z.read('products/native.json'))['rows']
            require(sorted(x['file'] for x in rows) == sorted(i+'.html' for i in allow), 'wrong shard')
            orig = [{k:v for k,v in x.items() if k not in ('shard','artifact')} for x in idx['native'] if x['shard'] == key]
            require(orig == rows, 'scope, identity, order or size mismatch')
            # These records are a byte-copy of archived evidence, not a new run.
            native = idx['nativeComponent']
            require(native['product'] == '465538eb9fafb229af0cedaf04566d06e9a52065' and native == RECIPE['nativeComponent'], 'native origin')
            meta = dump(dict(source=native['workflow'],product=native['product'],rows=orig))
            add('proof/'+key+'.json', meta, RECIPE['closure']['revision']['shards'][key]['manifest'])
            for row in orig:
                name = row['file']
                require(safe(name) and expected[name]['shard'] == key, 'lesson path')
                raw = z.read('products/'+name)
                require(len(raw) == row['bytes'], 'lesson byte count')
                add('native/'+name, raw, row['sha256'])
        add('START.html', archived('START.html'), idx['guide'])
        add('proof/finder.json', archived('proof/finder.json'))
        add('proof/origin.json', dump({k:v for k,v in RECIPE.items() if k not in ['license','start','thirdPartyNotices']}))
        add('INDEX.json', archived('INDEX.json'))
        add('LICENSE', RECIPE['license'].encode())
        add('THIRD_PARTY_NOTICES.md', RECIPE['thirdPartyNotices'].encode())
        add('LC-RLC.md', (A04/'LC-RLC.md').read_bytes())
        add('START.txt', ('\ufeff'+RECIPE['start']).encode())
        add('LESSONS.md', archived('LESSONS.md'))
        add('SHA256SUMS', ''.join(v+'  '+k+'\n' for k,v in sorted(checks.items())).encode(), MANIFEST)
    require(len(checks) == 1551 and sha(dest.read_bytes()) == DIGEST, 'canonical ZIP mismatch')
    with zipfile.ZipFile(dest) as restored:
        require(restored.testzip() is None and set(restored.namelist()) == set(checks), 'readback')
        for n, sig in checks.items():
            require(sha(restored.read(n)) == sig, 'readback: '+n)
    return dict(mode='RECOVER_EXISTING_BYTES_NO_NEW_BUILD', archive=CANDIDATE, inputs=provenance,
                members=len(checks), native=len(expected), web=1306, manifest=MANIFEST,
                bytes=dest.stat().st_size, sha256=DIGEST, zlib=zlib.ZLIB_RUNTIME_VERSION)

if __name__ == '__main__':
    require(len(sys.argv) == 3, 'reconstruct.py <input-directory> <new-output.zip>')
    print(json.dumps(reconstruct(Path(sys.argv[1]), Path(sys.argv[2])),indent=2))
