"""MIT. R26 read-only replay of posted observations, no application imports.
Compare all spatial samples to independent frozen references and also
to invariants and finite-step bounds. The references alone are NOT proof.
"""
from pathlib import Path
import math,hashlib,json
import sys

def require(b,label):
    if not b: raise ValueError(label)

def check_field(key,x,y):
    # Unit mass specific kinetic energy, not the energy of a named particle.
    def checks(v):
        require(all(math.isfinite(z) for z in v.values()),'nonfinite')
        speed=math.hypot(v['vx'],v['vy'],v['vz'])
        require(abs(speed-v['speed'])<1e-11 and abs(.5*speed*speed-v['ke'])<1e-11,'speed')
        dot=sum(v['v'+k]*v['a'+k] for k in 'xyz')
        require(abs(dot)<1e-9 and abs(dot-v['vDotF'])<1e-9,'transverse force')
        require(v['fieldDefined']==1 and v['domainHalted']==0,'domain')
        return dot
    dots=[checks(v) for v in [x,y]]
    rel=abs(y['ke']-x['ke'])/max(1e-12,x['ke'])
    require(rel<1e-8,'energy')
    require(abs(x['t'])<1e-12 and abs(y['t']-.25)<1e-11,'60 x 1/240')
    out={'relKe':rel,'absDot':max(map(abs,dots))}
    # Signed cyclotron frequencies in the five *uniform* classroom presets.
    # Zero B / parallel velocity are independent straight-line limits.
    w={'uniform-3d-helical-pitch':2.,'uniform-negative-field':-16.,
       'uniform-negative-charge':-16.,'uniform-zero-field':0.,'uniform-parallel-only':0.}.get(key)
    if w is None: return out
    require(x['bzT']==y['bzT'] and all(v['bxT']==v['byT']==0. for v in [x,y]),'field direction')
    if key=='uniform-parallel-only':require(x['vx']==x['vy']==0 and x['bzT']!=0,'parallel')
    if key=='uniform-zero-field':require(x['bzT']==0,'zero field')
    for v in (x,y):
        require(math.hypot(v['ax']-w*v['vy'],v['ay']+w*v['vx'],v['az'])<1e-9,'Lorentz direction')
    t=.25
    v0=complex(x['vx'],x['vy'])
    f=complex(math.cos(w*t),-math.sin(w*t))
    d=v0*(1-f)/(1j*w) if w else t*v0
    # Cayley phase lag over the full step <= |omega*t| (.002)^2/12.
    # Symmetric position update preserves the transverse guiding centre.
    phase=abs(w*t)*.002**2/12
    dv=abs(complex(y['vx'],y['vy'])-v0*f)
    dp=abs(complex(y['x']-x['x'],y['y']-x['y'])-d)
    require(dv<=abs(v0)*phase+1e-10,'velocity phase')
    require(dp<=(abs(v0/w)*phase if w else 0)+1e-10,'position phase')
    require(abs(y['z']-x['z']-t*x['vz'])<1e-10 and abs(y['vz']-x['vz'])<1e-10,'pitch')
    return dict(out,phaseBound=phase,dv=dv,dp=dp)

def validate(receipt):
    keys=set(); results={}
    for record in receipt:
        key=record['id'].split('/')[1]
        require(key not in keys and record['id'].startswith('em-3d-magnetic-fields/'),'course identity')
        keys.add(key)
        x,y=record['pair']
        results[key]=check_field(key,x,y)
    require(len(keys)==9 and sum('dp' in r for r in results.values())==5,'field count')
    return results

def collect(views,refs):
    require(len(views['rows'])==len(refs)==9,'scope')
    out=[]
    for row in views['rows']:
        k=row['id']
        require(row['finished'] and not row['issues'],'journey')
        pair=[]
        for n in ['start','step','reload','reset']:
            raw=row['compare'][n]; v=raw['v']
            q=60 if n=='step' else 0
            goal=refs[k][int(q!=0)]
            require(raw['bad']==[] and raw['q']==goal['q']==q and set(v)==set(goal['obs']),'step match')
            for channel,ref in goal['obs'].items():
                actual=v[channel]
                require(abs(actual-ref)<=1e-9+2e-7*max(abs(actual),abs(ref)),'reference tolerance')
            if n in ['start','step']: pair.append(v)
        out.append({'id':k,'pair':pair})
    validate(out)
    return sorted(out,key=lambda r:r['id'])

if __name__=='__main__':
    root=Path(__file__).parent
    a=json.loads((root.parent/'SPATIAL.json').read_text())
    for host in ('root','pages'):
        rows=a[host]['records']
        print(host,json.dumps(validate(rows)))
        for negative in ('vx','x','az','t'):
            q=next(z for z in rows if z['id'].endswith('/uniform-negative-charge'))
            x,y=q['pair'];changed=dict(y);changed[negative]+=.001
            try:check_field('uniform-negative-charge',x,changed)
            except ValueError:pass
            else:raise ValueError('negative accepted')
