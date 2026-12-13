#!/usr/bin/env python3
"""Compare two named, immutable Web archives. No execution or extraction.
The candidate mapping ignores content suffixes only in a lookup hint;
the final check requires exact byte equality after real basename substitution.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import re
import zipfile

INPUTS = [{"id":16670430492,"workflow":"2b58f5e2d1ad78e64e3954b42507839e87fb589f","product":"c9d3aa500c6ac9c95e9a0b72168bef781cc1781b","sha256":"94a37b0f87dcd80463b4a0846cca4760fb7de92d5cc516c71253ab9785f5ecf0"},{"id":16670852346,"workflow":"ab5ffe4dc0e3265323c84117b2a833563e3239c0","product":"dced19b9e5da29dda8fda5b8b4cf30eb2d828784","sha256":"74861e6a5e9d364671a55f72caddd5e3b09808651def0a3bcb976de8e27e4001"}]
TAG = re.compile(rb'-[A-Za-z0-9_-]{8}\.(js|css)')
ASSET = re.compile(rb'\{url:"([^"]+)",revision:(null|"[0-9a-f]{32}")\}')
EXTRA = b'''@media(min-width:1000px)and (min-height:500px)and (orientation:landscape){#root [data-testid=app-shell][data-model-id=optics-wave-interference]:not([data-app-mode=story]) [data-testid=presentation-stage-area]>[data-testid=fullscreen-title].absolute{width:max-content;left:75vw;top:calc(9 * var(--pf-ref-unit));translate:-100%}#root [data-testid=app-shell][data-model-id=builder-optics-ray]:is([data-active-preset=parallel-glass-slab],[data-active-preset=""]:has([data-scalar-group=slab])) [data-testid=fullscreen-controls].absolute{left:60vw}}@media(min-width:3200px)and (min-height:1700px)and (orientation:landscape){#root [data-testid=app-shell][data-model-id=modern-rutherford-bohr][data-active-preset=bohr-balmer-ensemble-vs-single][data-presentation-surface=off] [data-scalar-group=n02-bohr-probe-kind]{translate:3vw}}'''
sha = lambda x:hashlib.sha256(x).hexdigest()

def check(ok, why):
    if not ok:
        raise ValueError(why)

def read(archive, record, base):
    q = archive / (str(record['id'])+'.zip')
    check(not q.is_symlink() and sha(q.read_bytes())==record['sha256'],'archive')
    with zipfile.ZipFile(q) as z:
        prefix = 'products/'+base
        m = json.loads(z.read(prefix+'.json'))
        check(m['source']==record['workflow'] and m['product']==record['product'],'source')
        table = z.read(prefix+'.SHA256SUMS')
        check(sha(table)==m['manifestSha256'],'manifest')
        folder = prefix+'-dist/'
        data = {p[len(folder):]:z.read(p) for p in z.namelist() if p.startswith(folder)}
        check(len(data)==m['count']==len(table.splitlines()),'count')
        for line in table.decode().splitlines():
            digest,path = line.split('  ./',1)
            check(sha(data[path])==digest,'asset '+path)
        return data

def slot(key,data):
    if key.startswith('assets/index-') and key.endswith('.css'):
        return 'entry-css'
    return (TAG.sub(rb'-<name>.\1',key.encode()),sha(TAG.sub(rb'-<name>.\1',data[key])))

def cache(data):
    sw = data['sw.js']
    pre,records = sw.split(b'.precacheAndRoute([',1)
    records,post = records.split(b'],{}),',1)
    entries=ASSET.findall(records)
    check(b','.join(b'{url:"'+f+b'",revision:'+v+b'}' for f,v in entries)==records,'precache syntax')
    checks=[]
    for url,rev in entries:
        path=url.decode()
        check(path in data,'missing cache asset '+path)
        if path=='index.html':
            # This revision is a Workbox cache key, not the integrity hash.
            check(rev[1:-1].decode()==hashlib.md5(data[path]).hexdigest(),'document revision')
            rev=b'verified-index-md5'
        checks.append((path,rev))
    return pre,post,checks

def compare(archive,base):
    left,right=[read(archive,rec,base) for rec in INPUTS]
    equal={k for k in left if left[k]==right.get(k)}
    special={'index.html','sw.js'}
    remaining=[set(d)-equal-special for d in [left,right]]
    dest={}
    for k in remaining[1]:
        token=slot(k,right)
        check(token not in dest,'ambiguous slot '+k)
        dest[token]=k
    rename={k:dest[slot(k,left)] for k in sorted(remaining[0])}
    check(len(rename)==len(set(rename.values())) and set(rename.values())==remaining[1],'not bijective')
    refs={Path(x).name.encode():Path(y).name.encode() for x,y in rename.items()}
    check(len(refs)==len(rename) and all(Path(x).parent==Path(y).parent==Path('assets') for x,y in rename.items()),'basename')
    # Only replace old filenames observed in this exact graph. No JS tokens,
    # comments, whitespace, expressions or unrelated hashes are removed.
    pattern=re.compile(b'|'.join(map(re.escape,sorted(refs,key=len,reverse=True))))
    def project(value):
        return pattern.sub(lambda m:refs[m.group()],value)
    changed_css=[]
    for a,b in rename.items():
        if a.endswith('.css'):
            check(right[b].count(EXTRA)==1 and right[b].replace(EXTRA,b'')==left[a], 'unexpected CSS delta')
            changed_css.append([a,b,len(EXTRA),sha(EXTRA)])
        else:
            check(a.endswith('.js') and project(left[a])==right[b],'other code difference '+a)
    check(len(changed_css)==1,'additional CSS')
    check(project(left['index.html'])==right['index.html'],'document changed')
    start,end,assets=cache(left)
    new_start,new_end,new_assets=cache(right)
    worker='EXACT_CODE'
    if start!=new_start:
        # The generated loader renamed only the local export table and its
        # sole lookup. Match this precise self-contained declaration, not all
        # occurrences of an identifier. A different change remains a failure.
        def canonical(pre):
            tokens=[(b',%s={module:{uri:r},exports:f,require:o};s[r]=Promise.all(i.map(a=>%s[a]||o(a)))'%(c,c)) for c in [b'c',b'n']]
            check(sum(pre.count(t) for t in tokens)==1,'loader')
            for t in tokens: pre=pre.replace(t,tokens[0])
            return pre
        check(canonical(start)==canonical(new_start),'worker loader differs beyond local binding')
        worker='SAME_LOADER_AFTER_LOCAL_TABLE_RENAME'
    check(end==new_end,'worker tail')
    check(Counter((rename.get(n,n),r) for n,r in assets)==Counter(new_assets),'worker set changed')
    return dict(host=base,all=len(left),same=len(equal),renamedJs=len(rename)-1,css=changed_css,
        document='EXACT_AFTER_REFERENCES',worker=worker+'_AND_VERIFIED_PRECACHE_MEMBERSHIP',
        precache=len(assets),renames=rename)

if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('archives',type=Path)
    root=args.parse_args().archives
    print(json.dumps(dict(inputs=INPUTS,insert=EXTRA.decode(),bases=[compare(root,t) for t in ('root','pages')]),sort_keys=True,indent=1))
