"""Read-only verification of the exact shipped products and original gate logs. Never execute HTML."""
import sys, json, zipfile, hashlib, gzip, io, re, pathlib
from pathlib import Path
sha=lambda x:hashlib.sha256(x).hexdigest()
folder=Path(sys.argv[1]);pin=json.loads(Path(sys.argv[2]).read_bytes())
root=pin['source'];product=pin['product'];out={'pins':pin,'inspected':{},'native':{},'web':{}}
def archive(name):
    i,size,digest=pin['archives'][name];p=folder/(str(i)+'.zip')
    assert p.stat().st_size==size and sha(p.read_bytes())==digest
    z=zipfile.ZipFile(p);names=z.namelist()
    assert len(names)==len(set(names)) and not z.testzip()
    assert all(not n.startswith('/') and '..' not in n.split('/') for n in names)
    assert z.read('premerge/source.txt').decode().splitlines()==[root,product]
    out['inspected'][name]=len(names)
    return z
def receipt(z,p):
    r=json.loads(z.read(p));assert r['product']==product and r['source']==root;return r
def read(b):return json.loads(b)
z=archive('web')
for host,base in [('root','/'),('pages','/PhysForge/')]:
    r=receipt(z,'products/'+host+'.json');assert r['base']==base
    assert r['entry'].startswith(base+'assets/index-')
    h=z.read('products/'+host+'.SHA256SUMS');assert sha(h)==r['manifestSha256']
    prefix='products/'+host+'-dist/'
    files={p[len(prefix):]:sha(z.read(p))for p in z.namelist() if p.startswith(prefix)}
    assert len(files)==r['count'] and ''.join(files[p]+'  ./'+p+'\n'for p in sorted(files)).encode()==h
    entry=r['entry'][len(base):];raw=z.read(prefix+entry)
    actual=len(gzip.compress(raw,compresslevel=6,mtime=0))
    assert actual<350000 and r['gzip']<350000
    assert all(k in files for k in ('manifest.webmanifest','sw.js','ai-vault.html','index.html'))
    out['web'][host]=dict(entry=r['entry'],nodeGzip=r['gzip'],pythonGzip=actual,files=len(files),manifest=sha(h),entrySha=sha(raw))

# At this point the exact final Web package has been verified. For equivalence,
# use hashes only to generate name candidates; the proof below substitutes
# the complete, shipped, bijective filename pairs, not arbitrary code tokens.
import collections
older=json.loads(Path(sys.argv[3]).read_bytes())
middle=json.loads(Path(sys.argv[4]).read_bytes())
def origin(manifest):
    n,size,digest=manifest['archives']['web'];p=folder/(str(n)+'.zip')
    assert p.stat().st_size==size and sha(p.read_bytes())==digest
    z=zipfile.ZipFile(p);assert z.testzip()is None
    assert z.read('premerge/source.txt').decode().splitlines()==[manifest['source'],manifest['product']]
    return z
def section(z,host):
    d='products/'+host+'-dist/';r={p[len(d):]:z.read(p)for p in z.namelist()if p.startswith(d)}
    man=z.read('products/'+host+'.SHA256SUMS')
    assert len(r)==651 and ''.join(sha(r[k])+'  ./'+k+'\n'for k in sorted(r)).encode()==man
    return r
def equivalent(u,v,host):
    a,b=section(u,host),section(v,host)
    common=set(a)&set(b)
    keep={k for k in common if a[k]==b[k]}
    assert common-keep=={'index.html','sw.js'},sorted(common-keep)
    def canon(x):
        return re.sub(rb'-[A-Za-z0-9_-]{8}(?=\.(?:js|css)(?![a-z]))',b'-<asset>',x)
    def ids(d):
        found={}
        for k in sorted(set(d)-common):
            assert k.startswith('assets/')and k.endswith(('.css','.js'))
            m=(canon(k.encode()),sha(canon(d[k]))if k.endswith('.js')else 'styles')
            assert m not in found,k
            found[m]=k
        return found
    old,new=ids(a),ids(b)
    assert old.keys()==new.keys(),[x for x in old if x not in new][:3]
    pair={old[t]:new[t]for t in old}
    assert len(pair)==len(set(pair.values()))
    before={k.rsplit('/',1)[-1].encode():v.rsplit('/',1)[-1].encode()for k,v in pair.items()}
    assert len(before)==len(pair)
    # Only exact names referring to the known shipped modules.
    token=re.compile(rb'[\w.-]+\.(?:js|css)\b')
    def replace(data):
        return token.sub(lambda m:before.get(m.group(),m.group()),data)
    assert replace(a['index.html'])==b['index.html']
    for k,t in pair.items():
        if k.endswith('.js'):assert replace(a[k])==b[t],k
    styles=[k for k in pair if k.endswith('.css')];assert len(styles)==1
    k=styles[0];x,y=a[k],b[pair[k]]
    i=next(i for i,(p,q)in enumerate(zip(x,y))if p!=q)
    assert x[i-1:].startswith(b'@property') and y[i-1:].startswith(b'@media');i-=1
    end=len(y)-len(x)+i
    assert y[:i]+y[end:]==x
    delta=y[i:end].decode()
    cnt=3 if v is middleArchive else 2
    assert delta.count('@media')==cnt and delta.count('app-shell')==3 and delta.count('{')==delta.count('}')==3+cnt
    for s in ('modern-rutherford-bohr','optics-wave-interference','builder-optics-ray','bohr-balmer-ensemble-vs-single','parallel-glass-slab'):assert delta.count(s)==1
    def sw(d):
        h=d['sw.js']
        r=re.compile(rb'\{url:"([^"]+)",revision:(null|"[a-f0-9]{32}")\}')
        parts=r.findall(h);assert len(parts)>580
        assert [(k,n)for k,n in collections.Counter(p for p,r in parts).items()if n>1]==[(b'icon.svg',2)]
        mapping=collections.Counter()
        for name,rev in parts:
            url=name.decode();assert url in d
            if rev!=b'null':assert rev[1:-1].decode()==hashlib.md5(d[url]).hexdigest()
            mapping[(url,rev==b'null')]+=1
        return r.sub(b'CACHE',h),mapping
    pre,aa=sw(a);post,bb=sw(b)
    if host=='pages':
        assert pre.count(b',c={module:{uri:r},exports:f,require:o};')==pre.count(b'i.map(a=>c[a]||o(a))')==1
        pre=pre.replace(b',c={module:{uri:r},exports:f,require:o};',b',n={module:{uri:r},exports:f,require:o};').replace(b'i.map(a=>c[a]||o(a))',b'i.map(a=>n[a]||o(a))')
    assert pre==post and {(pair.get(k,k),kind):v for (k,kind),v in aa.items()}==bb
    return dict(exact=len(keep),renamedJs=sum(k.endswith('.js')for k in pair),cssBytes=end-i,css=delta,cacheEntries=sum(bb.values()),iconTwice=True,namePairsSha=sha(json.dumps(sorted(pair.items())).encode()),total=len(b),indexReferences=True,cacheRevisionVerified=True)
u=origin(older);v=middleArchive=origin(middle);w=origin(pin)
out['derivation']={};out['prior']=[older['product'],middle['product']]
for host in ('root','pages'):
    first=equivalent(u,v,host);last=equivalent(u,w,host)
    originalClause='}@media(min-width:1000px)and (max-width:1150px)and (min-height:500px)and (max-height:650px){'
    assert first['css'].count(originalClause)==1 and first['css'].replace(originalClause,'')==last['css']
    out['derivation'][host]=dict(middle=first,last=last)
print(json.dumps(out,ensure_ascii=False,sort_keys=True))
