import argparse
import json
import numpy as np
from pathlib import Path
import math
NX,NY=200,150
DX,H=.05,1/240
C,L=1,.6
PERIOD=L/C
GATE=math.hypot((178-22)*DX,(75-16)*DX)/C+2*PERIOD
j,i=np.mgrid[0:NY,0:NX]
edge=np.minimum.reduce((i,NX-1-i,j,NY-1-j))
screen=178
cuts=np.rint((GATE+np.array([20,28,36,44])*PERIOD)/H).astype(int)
begin=math.ceil(GATE/H)
def one(ramp,rate,width,cavity=0,soft=False):
    mask=(np.abs(i-68)<=1)&((j<72)|(j>79))
    gamma=rate*np.clip(1-edge/width,0,1)**2+cavity*((i>22)&(i<67))
    k=((C*H/DX)**2)*(~mask[1:-1,1:-1])
    gd=(.5*H*gamma)[1:-1,1:-1].astype(np.float32)
    u,v,w=(np.zeros((NY,NX),dtype=np.float32) for _ in range(3))
    a=np.zeros(NY); win=[]; last=None
    def drive(n):
        t=n*H
        f=(1-math.cos(math.pi*t/(ramp*PERIOD)))/2 if ramp>0 and t<ramp*PERIOD else 1
        return f*math.sin(2*math.pi*t/PERIOD)
    # For the homogeneous 1D stencil, a harmonic source sheet of amplitude
    # 2 Courant² sin(k dx) radiates unit-amplitude outgoing waves.
    courant=C*H/DX
    kd=2*math.asin(math.sin(math.pi*H/PERIOD)/courant)
    gain=2*courant*courant*math.sin(kd)
    for n in range(1,cuts[-1]+1):
        if not soft:u[18:132,22]=drive(n-1)
        z=u[1:-1,1:-1]
        lap=u[1:-1,:-2]+u[1:-1,2:]+u[:-2,1:-1]+u[2:,1:-1]-4*z
        w[1:-1,1:-1]=(2*z-v[1:-1,1:-1]+k*lap+gd*v[1:-1,1:-1])/(1+gd)
        w[mask]=0
        if soft:w[18:132,22]+=gain*drive(n-1)
        else:w[18:132,22]=drive(n)
        v,u,w=u,w,v
        if n>=begin:a+=u[:,screen].astype(float)**2
        if n in cuts:
            if last is not None:win.append((a-last[1])/(n-last[0]))
            last=(n,a.copy())
    w0,w1,w2=win
    rel=lambda x,y:float(np.linalg.norm((x-y)[26:124])/np.linalg.norm(y[26:124]))
    return {"simEnd":float(cuts[-1]*H),"period":PERIOD,"windowsCenter":[float(z[75]) for z in win],"drift":[rel(w0,w1),rel(w1,w2)],"norms":[float(np.linalg.norm(z[26:124])) for z in win]}
labels={"baseline":(0,24,16),"smooth-4-periods":(4,24,16),"smooth-12-periods":(12,24,16),"outer-rate-48":(0,48,16),"outer-width-21":(0,24,21),"diagnostic-source-wall-damping":(0,24,16,1),"diagnostic-soft-sheet":(0,24,16,0,True),"diagnostic-soft-sheet-smooth4":(4,24,16,0,True)}
if __name__=="__main__":
    parser=argparse.ArgumentParser(description="Independent vectorized single-slit numerical diagnostic; not UI evidence.")
    parser.add_argument("--out",type=Path,default=Path("artifacts/w02-source-diagnostic.json"))
    args=parser.parse_args()
    results={}
    for label,p in labels.items():
        results[label]=one(*p)
        print(label,results[label],flush=True)
    args.out.parent.mkdir(parents=True,exist_ok=True)
    args.out.write_text(json.dumps({"parameters":labels,"runs":results},indent=2)+'\n')
