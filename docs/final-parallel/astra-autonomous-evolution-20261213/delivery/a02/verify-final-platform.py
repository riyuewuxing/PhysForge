"""Cross-read actual approved platform packages. No services contacted, no classroom code run."""
import io,sys,json,zipfile,hashlib
from pathlib import Path
base=Path(sys.argv[1]);source=json.loads(Path(sys.argv[2]).read_bytes())
platform=json.loads(Path(sys.argv[3]).read_bytes())
stage=json.loads(Path(sys.argv[4]).read_bytes());final=source;sha=lambda b:hashlib.sha256(b).hexdigest()
read=lambda z,n:json.loads(z.read(n))
result={'product':final['pins']['product'],'inputs':platform,'reports':{}}
def verify(z,root,r):
    n=r.get('file',r.get('name'))
    b=z.read(root+'/'+n)
    assert sha(b)==r['sha256'] and len(b)==r.get('bytes',len(b))
    if n.endswith('.png'):assert b[:8]==b'\x89PNG\r\n\x1a\n'
    elif n.endswith('.webm'):assert b[:4]==b'\x1aE\xdf\xa3'
    elif n.endswith('.zip'):
        t=zipfile.ZipFile(io.BytesIO(b));assert not t.testzip()and len(t.infolist())>0
    elif n.endswith('.svg'):assert b'<svg'in b and b'</svg>'in b
    elif n.endswith('.tex'):assert b'\\begin{tikzpicture}'in b
    else:assert b
    return len(b)
for name,pin in platform.items():
    source=stage if name.startswith('boundary-')else final
    product=source['pins']['product'];assert product.startswith(pin['product'])
    p=base/(str(pin['id'])+'.zip');assert sha(p.read_bytes())==pin['digest']
    z=zipfile.ZipFile(p);assert not z.testzip() and len(set(z.namelist()))==len(z.namelist())
    host=name.split('-')[-1];route='/PhysForge/' if host=='pages' else '/'
    now=read(z,'evidence/mount.json');w=source['web'][host];runner=pin['source']
    assert now['source']==source['pins']['source']and now['product']==product
    assert now['base']==route and now['manifestSha256']==w['manifest']
    assert now['entry']==w['entry'] and now['count']==w['files']and now['gzip']==w['nodeGzip']
    item={'manifest':w['manifest'],'files':{},'runner':runner};result['reports'][name]=item
    def report(n):
        f=read(z,n);item['files'][n]=sha(z.read(n))
        assert f.get('source',f.get('runner'))==runner and f.get('product',product)==product
        assert not f.get('external')and not f.get('errors')and not f.get('externalRequests')and not f.get('failedResponses')
        assert f.get('base',f.get('basePrefix',route))==route
        return f
    if name.startswith('boundary-'):
        root='artifacts/p03-benign-presenter-'+host
        sh=report(root+'/report.json');assert sh['entry']==w['entry']and sh['model']=='em-induction-double-rod'
        assert len(sh['checks'])==8 and all(x['ok'] for x in sh['checks'])
        item['presenter']=[x['label']for x in sh['checks']]
        item['snapshots']=[verify(z,root,x)for x in sh['shots']]
        for k in ('provider','vault','concurrent'):
            doc=report('evidence/boundary/'+k+'.json');assert doc['host']==host
            q=doc['report'];t=q['checks']
            if k=='provider':
                assert q['mock']=={'gets':2,'posts':2,'unexpected':0} and t['fixtureEndToEnd']=='PASS'
                assert t['realAuthenticatedProvider'].startswith('NOT_RUN')and t['cors'].startswith('NOT_RUN') and t['deployment']=='NOT_RUN'
            elif k=='vault':
                assert q['result']=='PASS' and len(t)==4 and set(t.values())=={'PASS'}and all(u==0 for u in q['network'].values())
            else:
                assert not q['fail']and q['product']==product and q['base']==route and t['realByok']=='NOT_RUN'
                assert t['external']=='NO_REQUESTS'and all(t[f].startswith('PASS_')for f in ['staleImport','concurrentBusy','latestAndForget'])
            item[k]=t
    else:
        root='artifacts/p03-safe-export';s=report(root+'/report.json')
        assert len(s['objects'])==5 and s['webmCheck']['isEbml']and s['directRecorderCheck']['isEbml']and s['pngCheck']['found']
        item['observedBytes']={q['key']:verify(z,root,q)for q in s['objects']}
        m=s['morph'];assert len(m)==2 and all(q['intermediateMorph']and q['flatCanvas']and q['roundTrip']for q in m)
        item['mix']={q['model']:{d:len(q[d]['states'])for d in ('flatten','raise')}for q in m}
        for q in m:
            for d in ('flatten','raise'):
                assert any(0<a['progress']<1 for a in q[d]['states'])
        root='artifacts/pwa-vault';q=report(root+'/report.json')
        assert len(q['checks'])==9 and all(x['ok']for x in q['checks'])
        item['pwa']=[x['label']for x in q['checks']]
        item['restored']=[verify(z,root,f)for f in q['files']]
        root='artifacts/route';q=report(root+'/report.json')
        assert q['oppositeIndexStatus']==404 and q['entry']==w['entry'] and q['entryGzipBytes']==w['nodeGzip']and int(q['run'])==pin['run']
        assert len(q['rows'])==3 and all(r['pathname']==route for r in q['rows'])
        item['routes']=[verify(z,root,f)for f in q['rows']]
assert len(result['reports'])==4
print(json.dumps(result,sort_keys=True))
