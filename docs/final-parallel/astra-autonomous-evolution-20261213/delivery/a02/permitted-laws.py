"""Read-only numerical witness: exact approved school demonstrations only. No plugs, mutable APIs or trajectory inputs."""
import math,sys,json,zipfile,hashlib
from pathlib import Path
from math import sin,cos,pi,sqrt,hypot,radians
keys=[
  "em-ac-field-oscilloscope/square-wave-four-phases",
  "em-ac-field-oscilloscope/oscilloscope-lissajous-2to1",
  "em-ac-field-oscilloscope/equivalent-gravity-tilted",
  "em-ac-field-oscilloscope/sine-wave-acceleration",
  "em-ac-field-oscilloscope/equivalent-gravity-zero",
  "em-ac-field-oscilloscope/equivalent-rod-compression",
  "mech-collision-recoil/oblique-equal-mass-elastic",
  "mech-collision-recoil/elastic-1d-heavy-hits-light",
  "mech-collision-recoil/boat-person-recoil",
  "mech-collision-recoil/oblique-miss",
  "mech-collision-recoil/oblique-grazing",
  "mech-collision-recoil/boat-zero-speed",
  "mech-projectile-coupling/flat-throw-onto-37deg",
  "mech-projectile-coupling/semicircle-trough-hit"
]
# Independently solve the angular equation with a much smaller integration step.
def angle(t,gx,gy,theta):
    n=round(t*60)*48
    if not n:return radians(theta),0
    dt=1/(60*48);a=radians(theta);b=0
    def acc(q):return (gx*cos(q)+gy*sin(q))/1.2
    for i in range(n):
        k=acc(a);l=acc(a+dt*b/2);m=acc(a+dt*(b+dt*k/2)/2);p=acc(a+dt*(b+dt*l/2))
        a+=dt*(6*b+dt*(k+l+m))/6;b+=dt*(k+2*l+2*m+p)/6
    return a,b
def check(key,series):
    index=keys.index(key);count=0;mx={};moments=set()
    def test(field,expected,atol=2e-8):
        nonlocal count
        actual=v[field];error=abs(expected-actual);count+=1
        assert math.isfinite(actual) and error<=atol,(key,t,field,expected,actual,error)
        mx[field]=max(mx.get(field,0.),error)
    def many(**fields):
        for k,x in fields.items():test(k,x)
    for i,v in enumerate(series):
        t=v['t'];moments.add(t);u=i/60
        if index<12:
            test('t',u)
        if index in (0,3): # analytic integrals, four release delays
            sq=index==0;A=4 if sq else 5;w=pi
            many(periodT=2,accelA0=A,fieldAcceleration=A if sq and t<1 else -A if sq else A*sin(w*u))
            for j,tag in enumerate(['0','Eighth','Quarter','ThreeEighths']):
                tau=j/4;test('released'+tag,int(i>=15*j))
                if i>=15*j:
                    h=u-tau
                    test('v'+tag,A*h if sq else A/w*(cos(w*tau)-cos(w*u)))
                    test('x'+tag,A*h*h/2 if sq else A/w*(h*cos(w*tau)-(sin(w*u)-sin(w*tau))/w))
        elif index==1: # normalized X-Y screen; no device setup or parameters changed
            w=2*pi/1.6;x=110*sin(w*u);y=110*cos(2*w*u)
            many(signalUxV=x,signalUyV=y,screenXCm=x/30,screenYCm=y/30,trailCount=1+4*i)
        elif index in (2,4,5):
            gx,gy,a0={2:(9.8,-9.8,-10),4:(0,0,35),5:(0,2.2,0)}[index]
            a,b=angle(t,gx,gy,a0);x=1.2*sin(a);y=-1.2*cos(a)
            many(gEffX=gx,gEffY=gy,gEffMag=hypot(gx,gy))
            for k,e in dict(eqThetaDeg=a*180/pi,eqOmega=b,eqX=x,eqY=y,eqThetaDDot=(gx*cos(a)+gy*sin(a))/1.2,
                    rodForceN=1.2*b*b+gx*sin(a)-gy*cos(a),eqTotalEnergy=.72*b*b-gx*x-gy*y).items():
                test(k,e,5e-7)
        elif index in (6,7,9,10): # frictionless balls; equality is tangent, not a spurious impulse
            m,M,s,b={6:(2,2,4,.36),7:(4,1,3,0),9:(2,2,4,.66),10:(2,2,4,.6)}[index]
            nx=sqrt(max(0,1-(b/.6)**2));ny=-b/.6
            contact=(2.6-.6*nx)/s if b<.6 else math.inf
            hit=u>=contact-1e-10;J=2*s*nx/(1/m+1/M) if hit else 0
            dx=J*nx;dy=J*ny;dt=max(0,u-contact)
            x1=-2.6+u*s-dt*dx/m;y1=b-dt*dy/m;x2=dt*dx/M;y2=dt*dy/M
            many(px=m*s,py=0,ek=m*s*s/2,heatLostJ=0,xCm=m*(-2.6+u*s)/(m+M),yCm=m*b/(m+M),collided=int(hit),
                 x1=x1,x2=x2,y1=y1,y2=y2,vx1=s-dx/m,vy1=-dy/m,vx2=dx/M,vy2=dy/M,gap=hypot(x1-x2,y1-y2)-.6)
            if hit:many(impactTime=contact,normalImpulse=J,normalBefore=s*nx,normalAfter=-s*nx)
        elif index in (8,11):
            z=u/2.7 if index==8 else 0;s=z-sin(2*pi*z)/(2*pi);vrel=1-cos(2*pi*z)
            many(walkProgress=s,x1=-1.35+2.7*.75*s,x2=-2.7*.25*s,vx1=.75*vrel,vx2=-.25*vrel,
                 xCm=-.3375,yCm=.0875,px=0,py=0,ek=.375*vrel*vrel)
        elif index in (12,13): # two immutable classroom horizontal drops only
            g=9.8;vx=6 if index==12 else 4
            if index==12:event=2*6*math.tan(radians(37))/g
            else:
                lo=0.;hi=1.
                for j in range(52):
                    mid=(lo+hi)/2
                    if 16*mid+(.5*g)**2*mid**3<20:lo=mid
                    else:hi=mid
                event=hi
            # First check the event against the analytic root within 1 ns;
            # evaluate state and energy at the ACTUAL arrival time separately.
            # A combined absolute-energy criterion confounds g*|v_y|*dt with integration error.
            test('t',min(u,event),1e-9)
            q=t;vy=-g*q
            many(x=vx*q,y=-g*q*q/2,vy=vy,vx=vx,kineticEnergy=(vx*vx+vy*vy)/2,speed=hypot(vx,vy),
                 totalMechanicalEnergy=vx*vx/2,landed=int(u>=event),terminal=int(u>=event))
            if u>=event:test('impactTime',event)
    if index<12:assert len(series)==61
    else:assert series[-1]['terminal']==1 and series[-2]==series[-1]
    return dict(records=len(series),distinctTimes=len(moments),checks=count,maxError=mx)
def read(p):
    with zipfile.ZipFile(p)as z:b=z.read('views.json')
    a=json.loads(b);return dict(host=a['host'],candidate=a['product'],runner=a['runner'],digest=hashlib.sha256(b).hexdigest()),{r['id']:r for r in a['rows'] if r['id'] in keys}
m,r=read(sys.argv[1]);n,o=read(sys.argv[2])
assert m['candidate']==n['candidate'] and m['host']=='root'and n['host']=='native'
results={}
for k in keys:
    a,b=r[k],o[k];assert not a['issues'] and not b['issues'] and a['finished'] and b['finished']
    series=[a['initial'],*a['phases']];assert series==[b['initial'],*b['phases']]
    assert a['initial']==a['restored'] and b['initial']==b['restored']
    q=check(k,series);field=next(f for f in q['maxError']if f not in ('t','periodT','accelA0','gEffX','gEffY','gEffMag','px'))
    corrupt=series[:-1]+[{**series[-1],field:series[-1][field]+.01}]
    try:check(k,corrupt)
    except AssertionError as e:
        assert e.args and isinstance(e.args[0],tuple) and e.args[0][2]==field
        q['rejectedPerturbation']=field
    else:raise ValueError(k)
    results[k]=q
print(json.dumps(dict(web=m,native=n,recordsPerHost=sum(q['records'] for q in results.values()),
      stepsPerHost=sum(q['records']-1 for q in results.values()),independentChecks=sum(q['checks']for q in results.values()),
      rows=results),sort_keys=True,indent=1))
