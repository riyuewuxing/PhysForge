"""Read-only comparison of distinct gl draw submissions, common *physical* time and same-size cohorts."""
import sys,math,hashlib,statistics,zipfile,json
out={}
for arch in sys.argv[1:]:
    z=zipfile.ZipFile(arch);index=json.loads(z.read('paired.json'))
    w=index['width'];flows={}
    assert len(index['sameFrames'])==9 and all(x['before']==x['after']for x in index['sameFrames'])
    for part in index['cadence']:
        a=part['arm'];name=f"p03-cadence-{part['phase']}{a}-{w}/report.json"
        row=json.loads(z.read(name))['rows'][0];d=row['data']
        assert not row['errors'] and not row['external'] and 'SwiftShader' in d['gpuRenderer']
        s=d['submitted'];dt=d['rawIntervalsMs']
        assert len(s)==181 and len(dt)==180 and all(x>0 for x in dt)
        assert all(j[0]>i[0] and j[1]>i[1] for i,j in zip(s,s[1:]))
        def portion(lo,hi):
            sel=[(t,u[0]-v[0])for v,u,t in zip(s,s[1:],dt)if v[0]>=lo and u[0]<=hi]
            intervals=sorted(t for t,_ in sel);ms=sum(intervals);seconds=sum(x for _,x in sel);n=len(intervals)
            return dict(actualIntervals=n,ms=ms,seconds=seconds,effectiveRate=1000*seconds/ms,
              drawHz=n*1000/ms,p50=statistics.median(intervals),p95=intervals[math.ceil(n*.95)-1],worst=max(intervals))
        full=portion(0,999);assert abs(full['drawHz']-part['hz'])<.01
        flows[a]=dict(subject=part['phase'],all=full,withinHalfToEightAndHalf=portion(.5,8.5),
            report=hashlib.sha256(z.read(name)).hexdigest(),intervalStart=s[0][0],intervalEnd=s[-1][0])
    out[w]=dict(runner=index['source'],baseline=index['baseline'],candidate=index['candidate'],pixelPairs=index['sameFrames'],arms=flows)
print(json.dumps(out,indent=1,sort_keys=True))
