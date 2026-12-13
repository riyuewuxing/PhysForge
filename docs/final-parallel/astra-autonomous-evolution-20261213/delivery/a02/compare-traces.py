"""Compare a new declared-time cohort with both the direct replay and previous same-keys cohort."""
import sys,hashlib,zipfile,json
def data(p):
    z=zipfile.ZipFile(p);assert not z.testzip()
    a=json.loads(z.read('time.json'));b=json.loads(z.read('laws.json'));v=json.loads(z.read('vitest.json'))
    assert hashlib.sha256(z.read('time.json')).hexdigest()==b['trace'] and v['numPassedTests']==v['numTotalTests']==196
    assert a['source']==b['source'] and a['candidate']==b['candidate']
    r={q['id']:q for q in a['rows']};assert len(r)==len(a['rows'])==len(b['rows'])==194
    assert {x['id'] for x in b['rows']}==set(r)=={k[0] for k in b['tamper']};assert len(b['tamper'])==194
    assert not any(x['failures']for x in b['rows'])
    return z,a,b,r
_,old,l0,before=data(sys.argv[1]);z,new,l1,now=data(sys.argv[2])
assert set(now)==set(before)
assert l0['program']==l1['program']
out=dict(subject=new['candidate'],source=new['source'],prior=old['candidate'],priorSource=old['source'],trace=l1['trace'],
    controls=len(l1['tamper']),testFiles=1,assertions=196,keys=len(now),scheduleCases=len(new['stress']),
    physicalCanPlay=sum(q['canPlay']for q in now.values()),rawSDKStaticProbes=sum(not q['canPlay']for q in now.values()),
    lawProgram=l1['program'],comparisons=sum(q['checks']for q in l1['rows']),lawsSamples=sum(q['samples']for q in l1['rows']),
    timingChanges=[k for k in now if now[k]['canPlay']!=before[k]['canPlay']],
    directDifferences=[k for k in now if now[k]['directDigest']!=before[k]['directDigest']],
    sampleDifferences=[k for k in now if now[k]['samples']!=before[k]['samples']],
    eventDifferences=[k for k in now if now[k]['events']!=before[k]['events']],
    files={n:hashlib.sha256(z.read(n)).hexdigest()for n in z.namelist()},
    rows={k:[q['canPlay'],q['quanta'],q['emissions'],q['replacements'],q['directDigest']] for k,q in now.items()})
print(json.dumps(out,sort_keys=True,indent=1))
