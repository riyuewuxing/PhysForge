"""Recompute the complete ABBA + BAAB experiment from the original archives. Python 3.10+ stdlib."""
import hashlib,io,json,pathlib,statistics as st,sys,zipfile
base="a4ba13aa0e565b46b6ed5fdc942627d85a3de003"
trial="6720126f3a861af2096587f5875c56da4659de06"
source="dbf9fa868c1fe817a3f8e48185482b1f5ba151c4"
arts=[[16634230650,"58678ffe566f8cfe9a78fffdb1e2afdbfc5fbbb67472e90cab12f51fdcf73658","a02-tubes1-comparison-1280","2027-01-11T19:11:30Z"],[16633816271,"394e6022b61167b3e4b30ad9abaa983e2ba45f3bdd1223e6083d4ccaae307871","a02-tubes1-proposed-cert","2027-01-11T19:07:14Z"],[16633439152,"b1595e11d2d7e5c3de330fdd0272ebddb1447f83538c3947543597a963d9f97c","a02-tubes1-comparison-1920","2027-01-11T19:11:34Z"]]
H=lambda b:hashlib.sha256(b).hexdigest()
def read(index):
    a=arts[index]
    data=(pathlib.Path(sys.argv[1])/(str(a[0])+'.zip')).read_bytes()
    assert H(data)==a[1]
    return zipfile.ZipFile(io.BytesIO(data))
def get(z,p):return json.loads(z.read(p))
def verify(z,f,png):
    b=z.read(f+'/'+png['file']); assert H(b)==png['sha256']
    return b
cert=read(1)
t=get(cert,'p03-closure-build/exact-tests.json')
assert t['success'] and t['numPassedTests']==t['numTotalTests']==17 and len(t['testResults'])==4
out={'source':source,'control':base,'trial':trial,'run':49013961900,'files':[["apps/web/src/stage/ThreeStage.tsx","2c454cb7458db1bab00c24d6f522a33c3f948797"],["apps/web/src/stage/e10TubeScissor.test.ts","395551127a236412176a6a33f752f77e6b144601"],["apps/web/src/stage/e10TubeScissor.ts","29bc650f666ecd3d72579ede55223495bf05b64f"]],'archives':arts,'build':{},'resolutions':[]}
for name in ('root','pages'):
    rec=get(cert,'p03-closure-build/'+name+'.json')
    assert rec['source']==source and rec['product']==trial and rec['count']==648 and rec['gzip']<350000
    assert H(cert.read('p03-closure-build/'+name+'.SHA256SUMS'))==rec['manifestSha256']
    out['build'][name]=rec
for width,index in [(1280,0),(1920,2)]:
    z=read(index)
    shots=[]
    r={'width':width,'arms':{},'frames':[]};out['resolutions'].append(r)
    for phase,pin in [('baseline',base),('candidate',trial)]:
        folder=f'p03-e10-crop-pixel-parity-{phase}-{width}'
        d=get(z,folder+'/report.json')
        assert d['product']==pin and d['source']==source and d['width']==width
        assert len(d['runs'])==1
        u=d['runs'][0];r['browser']=d['browser']
        assert u['full']==(phase=='baseline') and u['status']=='MEASURED' and not u['errors'] and not u['external']
        assert [s['n'] for s in u['shots']]==[0,1,4,12,24,36,65,80,92]
        verify(z,folder,u['studio'])
        for i,s in enumerate(u['shots']):
            assert s['lineCount']==33 and s['conductorCount']==10 and s['preserve']
            b=verify(z,folder,s['color'])
            if phase=='baseline':shots.append((s,b))
            else:
                control,c=shots[i]
                assert c==b and s['drawing']==control['drawing'] and s['state']==control['state']
                r['frames'].append([s['n'],s['state']['t'],H(b)])
    for arm in 'ABCDEFGH':
        is_base=arm in 'ADFG'
        phase='baseline' if is_base else 'candidate'
        folder=f'p03-cadence-{phase}{arm}-{width}'
        rr=get(z,folder+'/report.json')
        assert rr['product']==(base if is_base else trial) and rr['src']==source and rr['browser']==r['browser']
        x,=rr['rows'];assert not x['errors'] and not x['external'] and x['status']=='MEASURED'
        verify(z,folder,x['png'])
        d=x['data'];v=d['submitted'];dt=d['rawIntervalsMs']
        assert len(v)==181 and all(a[0]<b[0] and a[1]<b[1] for a,b in zip(v,v[1:]))
        assert len(dt)==180 and min(dt)>0 and abs(sum(dt)-d['span'])<1e-6
        assert d['gpuRenderer'].find('SwiftShader')>=0 and d['mode']=='3D'
        r['renderer']=d['gpuRenderer']
        assert x['browserTrace']['fieldLineCount']=='33' and x['browserTrace']['conductorCount']=='10'
        assert abs(x['realHz']-180000/sum(dt))<1e-8 and x['nominal60Observed']==False
        y={k:round(d[k],4) for k in ['hz','p50','p95','p99','max','meanArea','drawCallsPerRaf','trianglesPerRaf','distinctSubmittedPhysicalFrames']}
        for k in ['bufferUploads','uploadBytes','apiMs','heap']:y[k+'Delta']=round(d['gl1'][k]-d['gl0'][k],4)
        r['arms'][arm]=y
    def seq(k,arms):return [r['arms'][a][k] for a in arms]
    def summary(pair):
        a,b=pair
        def mean(k,x):return st.fmean(seq(k,x))
        def pct(k):return round(100*(mean(k,b)/mean(k,a)-1),3)
        return dict(order=pair,control=round(mean('hz',a),3),trial=round(mean('hz',b),3),changeHzPct=pct('hz'),changeP95Pct=pct('p95'),changeTrianglesPct=pct('trianglesPerRaf'),changeUploadPct=pct('uploadBytesDelta'),separated=min(seq('hz',b))>max(seq('hz',a)))
    r['pairing']=[summary(p) for p in [('AD','BC'),('FG','EH'),('ADFG','BCEH')]]
print(json.dumps(out,indent=2))
