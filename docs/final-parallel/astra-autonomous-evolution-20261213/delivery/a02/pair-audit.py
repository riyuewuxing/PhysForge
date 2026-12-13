"""Reconcile renderer output against raw independent-semantic traces, not CI status.
Usage: python3 pair-audit.py <archives> pair-pins.json gate-c9d3aa50.json rc-routes.json
"""
import math,sys,json,zipfile,hashlib,collections,re,struct
from pathlib import Path
folder=Path(sys.argv[1]);pins=json.loads(Path(sys.argv[2]).read_bytes());products=json.loads(Path(sys.argv[3]).read_bytes());acl=json.loads(Path(sys.argv[4]).read_bytes())
sha=lambda b:hashlib.sha256(b).hexdigest()
def openzip(i,digest):
    path=folder/(str(i)+'.zip');assert sha(path.read_bytes())==digest
    z=zipfile.ZipFile(path);paths=z.namelist()
    assert z.testzip()is None and len(set(paths))==len(paths)and all(not n.startswith('/')and'..'not in n.split('/')for n in paths)
    return z
z=openzip(*pins['trace'])
t=json.loads(z.read('time.json'));g=json.loads(z.read('laws.json'))
assert sha(z.read('time.json'))==g['trace']==acl['traceSha256'] and t['candidate']==g['candidate']==products['pins']['product']
assert t['source']==g['source']==acl['traceSource']
timeline={r['id']:r for r in t['rows']};laws={r['id']:r for r in g['rows']}
negative={q[0]:q[1:]for q in g['tamper']}
assert len(laws)==194 and set(laws)==set(timeline)==set(negative)
labels=['archive','seq','images','interaction','physicalValuesMatched','distinctMotionTimes','commandsOrSteps']
out={'product':t['candidate'],'timeline':g['trace'],'runner':pins['runner'],'run':pins['run'],'clips':{},'columns':labels,'readbacks':{},'checks':{},'e10Camera':{},'input':{},'zipReports':{}}
S=collections.Counter();bins=collections.Counter()
def near(x,y,tol=0):
    assert math.isfinite(x)and math.isfinite(y) and abs(x-y)<=tol+1e-9+2e-7*max(abs(x),abs(y)),(k,x,y,tol)
def diagram(k,q,expected,observed):
    # Some families expose only a clock on the public stage. Use the actual
    # labels intercepted at CanvasRenderingContext2D.fillText, respecting the
    # printed rounding. No identity comparison is counted as a number check.
    ink=' '.join(observed['ink']).replace('−','-')
    checks=[]
    def labels(pattern,fields,tol):
        m=re.search(pattern,ink);assert m,(k,pattern,ink[-200:])
        for v,name in zip(m.groups(),fields):
            near(float(v),expected[name],tol);checks.append(name)
    if k.startswith('exp-mechanics-error-lab/'):
        labels(r'逐差=([-\d.]+)/([-\d.]+)',['aTrueMps2','aDiffMeasuredMps2'],.00005001)
        if 'heavy-'not in k:
            if 'under-'in k:labels(r'OLS 外推 F=([+-]?[\d.]+)',['interceptFitF'],.00005001)
            else:labels(r'OLS 外推 a₀?=([+-]?[\d.]+)',['interceptFitA'],.00005001)
    elif '/emf-' in k:labels(r'拟合 E=([\d.]+) V\s+r=([\d.]+)',['eFittedV','rFittedOhm'],.00005001)
    elif '/half-bias-' in k:
        labels(r'R₂=([\d.]+) Ω',['rgMeasuredOhm'],.0001);labels(r'R₁=([\d.]+) Ω',['rSeriesR1Ohm'],.0001)
    elif '/bulb-' in k:
        labels(r'U=([\d.]+) V',['bulbVoltageV'],.0005001);labels(r'I=([\d.]+) A',['bulbCurrentA'],.00005001)
    elif '/caliper-' in k:
        labels(r'格 × 0.02 = ([\d.]+) mm',['vernierReadoutMm'],.0001)
        labels(r'× 0.01 mm = ([\d.]+) mm',['microReadoutMm'],.0001)
    elif '/chaos-' in k:
        for name,pattern in [('dpDivergenceRad',r'主值角距 ([\d.]+e[+-]\d+)'),('dpEnergyDriftRel',r'漂移 ([\d.]+e[+-]\d+)')]:
            v=re.search(pattern,ink);assert v
            assert abs(float(v[1])-expected[name])<=.0051*10**int(v[1].split('e')[1]),(k,q,name);checks.append(name)
    elif '/coupled-normal-'in k:
        labels(r'K=([\d.]+) J',['kineticEnergy'],.0005001)
        labels(r'E同相=([\d.]+) J · E反相=([\d.]+) J · E总=([\d.]+) J',['normalSymEnergyJ','normalAntiEnergyJ','normalEnergyJ'],.0005001)
    elif '/coriolis-'in k:
        labels(r'地面惯性系 r=([\d.]+) m 旋转坐标系 r=([\d.]+) m',['labRadius','rotRadius'],.0005001)
    else:raise AssertionError(k)
    assert checks
    out['readbacks'].setdefault(k,{})[q]=checks
    return len(checks)
def compare(q,row,gl):
    k=row['id'];truth=timeline[k];expected={s['q']:s for s in truth['samples']}
    rec=row['compare'];matched=0
    extra={'cradle-'+str(i) for i in range(15,181,15)}if k.endswith('/newtons-cradle-chain')else set()
    assert set(rec)==extra|({'start','step','reset','reload'}if gl else {'initial','reload'}|({'step','rewind','afterLive'}if truth['canPlay']else set()))
    for tag,v in rec.items():
        assert not v['bad']
        point=expected[v['q']];vals=point['obs']
        if gl:actual=v['v']
        elif tag in extra:
            actual=row['cradle'][int(tag.split('-')[1])//15-1];assert actual['rapierActive']==1 and actual['engineUnavailable']==0
            near(actual['t'],point['t']);near(actual['mechanicalEnergyJ'],actual['kineticEnergy']+actual['potentialEnergy']);S['b4MatchedReadouts']+=1
        else:
            reading=row[{'afterLive':'restored','reload':'reloaded'}.get(tag,tag)]
            actual=reading['v']
            near(v['expectedTime'],point['t'])
            if actual.get('t')is not None:near(actual['t'],point['t'])
            if reading.get('summary')is not None:near(reading['summary'],point['t'])
            if 'roundedClock'in actual:near(actual['roundedClock'],point['t'],.00501)
        channel=set(v['channels']);assert len(channel)==len(v['channels'])
        if not channel:
            assert not gl
            matched+=diagram(k,v['q'],vals,reading);S['renderedLabelWitnesses']+=1
        for key in channel:
            if key=='rapierActive'and v['q']==0 and vals[key]==1 and actual[key]==0:
                assert not gl and actual['engineUnavailable']==0 and actual['t']==0 and any('已就绪' in m and '待首步绑定' in m for m in reading['ink'])
                S['declaredColdPendingStages']+=1;continue
            near(vals[key],actual[key]);matched+=1
    assert matched>0
    return matched
for i,identity in pins['browsers']:
    z=openzip(i,identity);raw=z.read('views.json');a=json.loads(raw)
    assert a['runner']==pins['runner']and a['product']==t['candidate']and a['build']==products['pins']['source']
    assert a['observations']=={'sha256':g['trace'],'source':t['source'],'subject':t['candidate']}
    host=a['host'];native=host=='native';part=a['part'];gl=part=='web-e10';rows=a['rows']
    assert len(rows)==a['items'] and len(set(r['id'] for r in rows))==len(rows)
    if native:
        assert a['calibration']=='200 / ERR_INTERNET_DISCONNECTED'
        assert set(a['files'])=={r['id']for r in rows}
        for k,v in a['files'].items():assert v==products['native'][k][1:]
    else:
        w=products['web'][host];assert a['files']['full']==w['manifest'] and a['files']['entry']==w['entry']and a['files']['gzip']==w['nodeGzip']
    seen=set()
    for r in rows:
        k=r['id'];kind=acl['allow'][k]['kind'];assert r['finished']and not r['issues']
        assert host not in out['clips'].setdefault(k,{})
        handles=r['images'];cmd=0;matches=0;timestamps=0
        for tag,v in handles.items():
            if tag=='return':
                assert not v.get('image') and not v['fullscreen'];S['returnedWithoutAdditionalScreenshot']+=1;continue
            fname,size,digest=v['image'];assert fname not in seen and fname==r['seq']+'-'+tag+'.png',(k,tag,fname)
            b=z.read(fname);assert sha(b)==digest and len(b)==size and b[:8]==b'\x89PNG\r\n\x1a\n'
            width,height=struct.unpack('>II',b[16:24]);assert width>500 and height>280
            seen.add(fname)
            if tag!='return':
                assert not v.get('hits')and not v.get('chipHits')and not v.get('edge'),(k,tag)
            S['png']+=1
        if kind=='whole':
            assert k in timeline and not laws[k]['failures'] and laws[k]['checks']>0
            assert negative[k][-1]=='MISMATCH'
            truth=timeline[k];matches=compare(k,r,gl);live=truth['canPlay'];S['comparedValues']+=matches
            timestamps=len(set(m[1] for m in r.get('motion',[])))
            if live:assert timestamps>=1
            else:assert timestamps==0
            mode=r['edit']['kind']
            if gl:
                assert k.startswith('em-3d-magnetic-fields/')and mode=='trusted 3D particle ray'
                ray=r['edit']['trace'];assert any(f[0] and f[-1]==('touch' if host=='root'else'mouse')for f in ray['rays'])
                assert any(f[0]and f[1]=='vPerp'for f in ray['forms'])and r['edit']['old']!=r['edit']['new']
                assert handles['step']['gl'][0]>handles['start']['gl'][0]>0 and handles['presentation']['full']
                cmd=1
                if k.endswith('/finite-solenoid-3d'):
                    assert len(r['checks'])==18 and all(x[1] for x in r['checks'])
                    tail,moved=handles['tail'],handles['moved'];assert not tail['q']['visible']and moved['q']['visible'] and moved['t']==tail['t']
                    out['e10Camera'][host]=dict(checks=18,t=tail['t']['t'],xy=[moved['q']['x'],moved['q']['y']],traceRows=len(r['longTrace']),pick=ray['rays'][-1][-1])
            else:
                assert all(p==k.split('/')[1]for p in r['active']),k
                assert r['controller']==dict(permitted=live,paused=not live,frozen=not live)
                if live:
                    assert r['actualMotion']['timestamps']==timestamps
                    if truth['advanced']>0:assert r['actualMotion']['paints']>=1
                else:assert r['staticObservation']==dict(canPlay=False,canStep=False)
                assert all(s in handles for s in ('start','edit','show','return'))and handles['show']['fullscreen'] and not handles['return']['fullscreen']
                if k.startswith('em-3d-magnetic-fields/'):
                    assert native and mode=='real projection scalar, not 3D' and r['poe']=='hidden'
                    assert r['edit']['x']!=r['edit']['y']
                    near(r['edit']['edited']['v']['vx'],r['edit']['y'])
                    cmd=1
                else:
                    assert mode.startswith('trusted ') and r['edit']['after']is not None
                    assert r['trusted']['pointerDown']and r['trusted']['pointerUp']
                    cmd=r['trusted']['pointerDown']
            bins[mode]+=1
        elif kind=='fixed':
            assert r['fixed']==0 and list(handles)==['fixed']and not handles['fixed'].get('events')
            mode='untouched initial only'
        elif kind.startswith('paused-'):
            assert list(handles)==['initial','reload']and r['initial']['t']==r['reload']['t']==0
            assert r['initial']['selected']==r['reload']['selected']==k.split('/')[1]
            mode='paused only + cold reload'
        else:
            assert len(r['phases'])>0 and r['reload']==r['initial'],(k,host)
            mode=kind;cmd=len(r.get('actions',[])) or len(r['phases'])-(1 if kind=='half'else 0)
            if kind=='half':assert [r['phases'][j][1]for j in (0,120,240,360,480)]==[1600,786,408,204,100]
            if kind in ('collision','cart','classroom-ac'):assert r['restored']==r['initial']
            if kind in ('visible','bohr','hall','flow','event'):assert len(r['actions'])>=2
        out['clips'][k][host]=[i,r['seq'],sum('image'in item for item in handles.values()),mode,matches,timestamps,cmd]
        S[host]+=1;S['motionTimes']+=timestamps
    assert seen=={p for p in z.namelist()if p.endswith('.png')}
    out['zipReports'][i]=[host,part,len(rows),len(seen),sha(raw),a['chrome']]
assert set(out['clips'])==set(acl['allow'])==set(products['native'])and len(out['clips'])==225
for k,v in out['clips'].items():assert set(v)==({'root','native','pages'}if k.startswith('em-3d-magnetic-fields/')else {'root','native'})
assert len(out['readbacks'])==11
out['checks']=dict(S);out['input']=dict(bins)
print(json.dumps(out,sort_keys=True))
