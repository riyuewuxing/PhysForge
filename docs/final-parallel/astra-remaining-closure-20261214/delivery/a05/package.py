#!/usr/bin/env python3
"""Assemble verified public outputs, not source builds. Python 3.10+ / stdlib."""
import argparse
from contextlib import ExitStack
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile

def require(test, why):
    if not test:
        raise ValueError(why)

def digest(b):
    return hashlib.sha256(b).hexdigest()

def clean(name):
    p=PurePosixPath(name)
    return (str(p)==name and not p.is_absolute() and '..' not in p.parts
            and '\\' not in name and ':' not in name and all(ord(x)>=32 for x in name)
            and not any(x.lower() in {'.env','.git','credentials','id_rsa','.npmrc','.netrc','storage-state.json'} for x in p.parts))

def assemble(info,folder,outpath):
    require(info['product']=='25cdf59d34d96a1b3c184cc2164509fab17027c6' and info['workflow']=='53bfe3210b7cfe44b0b63906bf07a994414b9f97' and info['repo']=='riyuewuxing/PhysForge' and info['branch']=='cloud/v4-astra-remaining-closure-a05-20261214','wrong source')
    product,source=info['product'],info['workflow']
    require(all(re.fullmatch('[a-f0-9]{40}',x) for x in (product,source)), 'bad revision')
    shards=info['shards']
    require(list(shards)==['native-0','native-1','native-2','native-3','native-limit','native-fixed'],'shard order')
    require([len(x) for x in shards.values()]==[49,49,48,48,26,5], 'scope')
    allowed=set().union(*shards.values())
    require(len(allowed)==225 and all(re.fullmatch('[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+',i) for i in allowed),'permission register')
    require(set(info['artifacts'])==set(shards)|{'web','finder'},'archive set')
    native=info['nativeComponent']
    require(all(re.fullmatch('[a-f0-9]{40}',x) for x in (native['product'],native['workflow'],info['finderWorkflow'])), 'component identity')
    if native['product']!=product:
        proof=info['closure']
        require(proof['before']==native['product'] and proof['after']==product and proof['result']=='EQUIVALENT_NATIVE_NO_PRODUCT_CHANGE','native proof')
        require(bool(proof.get('affectedWebFiles')) and len(proof.get('rechecked',[]))>=1,'insufficient native proof')
    with ExitStack() as stack:
        sources={}
        for task,data in info['artifacts'].items():
            uid=data['id']
            require(isinstance(uid,int) and uid>0,'bad artifact ID')
            file=folder/(str(uid)+'.zip')
            require(not file.is_symlink() and file.stat().st_size==data['bytes'] and digest(file.read_bytes())==data['sha256'],'archive mismatch '+str(uid))
            z=stack.enter_context(zipfile.ZipFile(file))
            require(len(z.namelist())==len(set(z.namelist())) and all(clean(i.filename) and not stat.S_ISLNK(i.external_attr>>16) for i in z.infolist()) and sum(i.file_size for i in z.infolist())<1000000000 and z.testzip() is None,'unsafe archive')
            sources[task]=z

        output=stack.enter_context(zipfile.ZipFile(outpath,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6,allowZip64=False))
        checks={}
        def put(path,b,expected=None):
            if isinstance(b,str): b=b.encode('utf-8')
            require(clean(path) and path not in checks,'output path')
            sha=digest(b)
            if expected is not None:require(sha==expected,'member mismatch: '+path)
            checks[path]=sha
            zinfo=zipfile.ZipInfo(path,date_time=(2026,12,14,0,0,0))
            zinfo.external_attr=(0o100644 << 16)
            output.writestr(zinfo,b,compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
        def match(m,is_native=False):
            p,s=(native['product'],native['workflow']) if is_native else (product,source)
            require(m['product']==p and m['source']==s,'different checkout')
        def dump(x):
            return json.dumps(x,indent=2,ensure_ascii=False)+'\n'
        web={}
        for host,base,dest in [('root','/','root-dist/'),('pages','/PhysForge/','pages/PhysForge/')]:
            z=sources['web']
            path='products/'+host
            m=json.loads(z.read(path+'.json'))
            match(m)
            require(m['base']==base and 0<m['gzip']<350000,'wrong base or entry size')
            raw=z.read(path+'.SHA256SUMS')
            require(digest(raw)==m['manifestSha256'],'manifest digest')
            prefix=path+'-dist/'
            lines=raw.decode().splitlines()
            require(len(lines)==m['count']==sum(f.startswith(prefix) for f in z.namelist()),'member count')
            for line in lines:
                sha,name=line.split('  ./',1)
                require(clean(name),'relative path')
                put(dest+name,z.read(prefix+name),sha)
            require(all(dest+p in checks for p in ('sw.js','index.html','manifest.webmanifest','ai-vault.html')),'web essentials')
            web[host]=dict(m,folder=dest)
            put('proof/'+host+'.json',z.read(path+'.json'))
            put('proof/'+host+'.SHA256SUMS',raw)
        rows=[]; pages=set()
        for shard,keys in shards.items():
            z=sources[shard]
            raw=z.read('products/native.json')
            m=json.loads(raw);match(m,True)
            require(sorted(r['model']+'/'+r['preset'] for r in m['rows'])==sorted(keys),'shard keys')
            put('proof/'+shard+'.json',raw)
            for r in m['rows']:
                lesson=r['model']+'/'+r['preset']
                require(r['file']==lesson+'.html' and lesson not in pages,'file key mismatch')
                pages.add(lesson)
                b=z.read('products/'+r['file'])
                require(0<len(b)==r['bytes'],'native size')
                if r['model']=='builder-mechanics-lab':require(len(b)<2500000,'B4 budget')
                put('native/'+r['file'],b,r['sha256'])
                rows.append(dict(r,shard=shard,artifact=info['artifacts'][shard]['id']))
        require(pages==allowed and len({r['sha256'] for r in rows})==225,'missing or dupe')
        require(all(r['authorization'].startswith(('PASSIVE_', 'STATIC_FIXED'))==(r['shard']=='native-fixed') for r in rows),'first-frame scope')
        guide=sources['finder']
        raw=guide.read('evidence/guide.json')
        g=json.loads(raw);anchor=info['finderSource']
        require(g['product']==anchor['product'] and g['source']==anchor['workflow'] and anchor['count']==225,'wrong finder reference')
        rev=info['closure']['revision']
        require(rev['source']==native['product'] and rev['runner']==native['workflow'] and rev['count']==225 and not rev['mismatch'] and not rev['missing'] and rev['total']==sum(r['bytes'] for r in rows),'incomplete provenance')
        require(rev['unchanged']==225 and not rev['rings'] and len(rev['B4'])==6,'all native files must match the prior candidate')
        require({r[0] for r in rev['B4']}=={r['file'] for r in rows if r['model']=='builder-mechanics-lab'},'unexpected B4 paths')
        for file,dig,size in rev['B4']:
            require(checks['native/'+file]==dig and size<2500000,'B4 fingerprint or cap')
        require(g['runner']==info['finderWorkflow'] and g['errors']==g['external']==[] and len(g['rows'])==3,'finder result')
        require(all(q['returned'] and q['geometry']=={'wide':False,'wrap':0} and sum(q['topicCounts'])==225 for q in g['rows']),'finder smoke')
        require(g['lesson']=='f5a2b4ca6c6863679688c64483a06b25c508b1e1d974d7178ae2d4d07417b52d','prior guide target identity')
        # The finder is a navigation document. E04 received real artwork
        # changes; validate the actual new member independently and open it
        # in the offline walker. The previous guide smoke is not transferred.
        require(checks['native/em-induction-double-rod/single-rod-battery-drive.html']=='6f0f1d602f2e7aa5b040185c94590f59669fe9b118ba2b6b0745dcbc12c3a990','A04 E04 lesson')
        baseline=json.loads((Path(__file__).parents[3]/'astra-final-closure-20261213'/'delivery'/'a04'/'qa'/'reference.json').read_text())
        require(set(baseline['native']['rows'])==pages,'missing replay paths')
        for r in rows:
            old=baseline['native']['rows'][r['model']+'/'+r['preset']]
            require(old[:3]==[r['sha256'],r['bytes'],r['shard']],'not the 225 tested classroom files')
        require(len(proof['rechecked'])==3 and len(proof['imports'])==5, 'standalone dependency check')
        for rec in proof['rechecked']:
            require(checks['native/'+rec['file']]==rec['sha256'] and rec['bytes']==baseline['native']['rows'][rec['file'][:-5]][1], 'native recheck failed')
        new_web={"root":"636c824d1da43f6ee508e3e21bbbc5683b9b745362d3dcb5201012e7ad65b3cd","pages":"55850c1bae75fe88e76d5be2928fdf7001b7841cf6510a6104abafe1e6ad0528"}
        for h in ('root','pages'):
            require(web[h]['manifestSha256']==new_web[h],'web byte identity')
        for s in shards:
            require(digest(sources[s].read('products/native.json'))==rev['shards'][s]['manifest'],'shard integrity')

        menu=guide.read('evidence/START.html')
        links=re.findall('href="([^"]+)"',menu.decode('utf-8'))
        require(sorted(links)==sorted(['#top']+['native/'+x+'.html' for x in pages]),'finder relative links')
        require(digest(menu)==g['index']==info['finderSha256'],'finder digest')
        old='技术候选 · '+info['finderSource']['product'][:8]
        new='课堂版本 · '+product[:8]+'　目录来源 · '+info['finderSource']['product'][:8]
        require(menu.count(old.encode())==1,'expected finder identity')
        menu=menu.replace(old.encode(),new.encode())
        put('START.html',menu,info['releaseFinderSha256'])
        put('proof/finder.json',raw)
        put('proof/origin.json',dump({k:v for k,v in info.items() if k not in ['license','start','thirdPartyNotices']}))
        put('INDEX.json',dump(dict(product=product,workflow=source,run=info['run'],nativeComponent=native,guide=digest(menu),guideSource=g['index'],web=web,native=rows,formal=False)))
        put('LICENSE',info['license'])
        put('THIRD_PARTY_NOTICES.md',info['thirdPartyNotices'])
        put('LC-RLC.md',(Path(__file__).parents[3]/'astra-final-closure-20261213'/'delivery'/'a04'/'LC-RLC.md').read_bytes(),'7b452accabe6f7df639e5b70a22ab25d8611edb89f1bcdb9c25ec18b3f85e38a')
        put('START.txt','\ufeff'+info['start'])
        lines=['# PhysForge V4 · 单课入口','','只使用下列许可键，受限页不切换、扩展到其他实验。路径相对于解压后的本目录。','']
        for group,title in [('family','整族课 · 194'),('native-limit','限定课堂 · 26（逐条按 INDEX.json 许可）'),('native-fixed','仅允许查看被动首帧 · 5（不操作、不导出）')]:
            lines.extend(['## '+title,''])
            for r in sorted(rows,key=lambda r:r['file']):
                if (group=='family' and r['shard'] not in ['native-limit','native-fixed']) or r['shard']==group:
                    lines.append('- ['+r['model']+' / '+r['preset']+'](native/'+r['file']+')')
            lines.append('')
        put('LESSONS.md','\n'.join(lines))
        put('SHA256SUMS',''.join(v+'  '+k+'\n' for k,v in sorted(checks.items())))
    with zipfile.ZipFile(outpath) as result:
        require(result.testzip() is None and set(checks)==set(result.namelist()),'archive readback')
        for f,sha in checks.items():
            require(digest(result.read(f))==sha,'readback '+f)
    return dict(name=outpath.name,bytes=outpath.stat().st_size,sha256=digest(outpath.read_bytes()),members=len(checks),native=len(pages),web=sum(r['count'] for r in web.values()))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('recipe',type=Path,help='Packaging recipe with explicit qualified ZIP identities')
    parser.add_argument('inputs',type=Path,help='Directory containing <artifact_id>.zip')
    parser.add_argument('output',type=Path,help='New candidate ZIP; never overwrite')
    a=parser.parse_args()
    print(json.dumps(assemble(json.loads(a.recipe.read_text(encoding='utf-8')),a.inputs,a.output)))
