import { describe, expect, it } from 'vitest';
import { performance } from 'node:perf_hooks';
import { evalBiotSavartB, type Magnetic3dParams } from './engine.js';
import { magnetic3dPresets } from './presets.js';

type Vec = { x: number; y: number; z: number };

const defaults: Magnetic3dParams = {
  geometryType:'finite-solenoid',currentI:2,radiusR:0.7,solenoidTurns:10,
  qOverM:1.5,vPerp:0.8,vParallel:0.9,uniformBz:2,
};
const phase=(j:number)=>({x:.3*Math.sin(j*.231),y:.37*Math.cos(j*.317),z:-.62+j*.009});
const oldQuadrature=(p:Vec,z0:number,R:number,n:number) => {
  let bx=0,by=0,bz=0;
  const dTh=2*Math.PI/n;
  for(let i=0;i<n;i++){
    const th=i*dTh,cTh=Math.cos(th),sTh=Math.sin(th);
    const px=R*cTh,py=R*sTh,rx=p.x-px,ry=p.y-py,rz=p.z-z0;
    const r2=rx*rx+ry*ry+rz*rz;
    if(r2<1e-8)continue;
    const invR3=1/(r2*Math.sqrt(r2)),dlx=-R*sTh*dTh,dly=R*cTh*dTh;
    bx+=(dly*rz)*invR3;by+=(-dlx*rz)*invR3;bz+=(dlx*ry-dly*rx)*invR3;
  }
  return {bx,by,bz};
};
function prior(pos:Vec,p:Magnetic3dParams): Vec {
  const R=Math.max(.2,p.radiusR),K=((4*Math.PI*1e-7)*p.currentI)/(4*Math.PI);
  if(p.geometryType==='single-loop'){
    const b=oldQuadrature(pos,0,R,128);
    return {x:b.bx*K,y:b.by*K,z:b.bz*K};
  }
  if(p.geometryType==='helmholtz-coil'){
    const a=oldQuadrature(pos,-.5*R,R,96),b=oldQuadrature(pos,.5*R,R,96);
    return {x:(a.bx+b.bx)*K,y:(a.by+b.by)*K,z:(a.bz+b.bz)*K};
  }
  if(p.geometryType!=='finite-solenoid')throw new Error('quadrature control supports loops only');
  const turns=Math.max(4,Math.min(16,Math.round(p.solenoidTurns))),len=2.4*R;
  let bx=0,by=0,bz=0;
  for(let k=0;k<turns;k++){
    const b=oldQuadrature(pos,-.5*len+k/(turns-1)*len,R,64);bx+=b.bx;by+=b.by;bz+=b.bz;
  }
  return {x:bx*K,y:by*K,z:bz*K};
}

describe('E10 bounded exact reuse of teaching-loop quadrature nodes', ()=>{
  it('matches the prior summation at every binary64 component across cache hits, radius changes, return visits and same-order polarity changes',()=>{
    const modes=['single-loop','helmholtz-coil','finite-solenoid'] as const;
    let n=0;
    for(const [j,radiusR] of [.7,1,.7,1.6,.4,.7].entries()){
      for(const geometryType of modes){
        for(const currentI of [2.5,0,-2.5]){
          const p={...defaults,geometryType,currentI,radiusR,solenoidTurns:4+2*j};
          for(let i=0;i<96;i++){
            const x=phase(i);
            const b=prior(x,p),a=evalBiotSavartB(x,p);
            expect(a).toEqual(b);n++;
          }
        }
      }
    }
    expect(n).toBe(5184);
  });
  it('reports paired CPU-only timings for exact approved stock loops; independently matches each checksum',()=>{
    const finite=magnetic3dPresets.find(x=>x.id==='finite-solenoid-3d');
    if(!finite)throw new Error('missing finite teaching preset');
    const p={...defaults,...finite.params};
    const pts=Array.from({length:64},(_,i)=>phase(i));
    const span=(f:(x:Vec,p:Magnetic3dParams)=>Vec,repeat:number)=>{
      let s=0;const t=performance.now();
      for(let j=0;j<repeat;j++)for(const x of pts){const b=f(x,p);s+=b.x-b.y+b.z;}
      return {ms:performance.now()-t,sum:s};
    };
    span(prior,12);span(evalBiotSavartB,12);
    const pair=[];
    for(let k=0;k<4;k++){
      const a0=span(prior,36),b0=span(evalBiotSavartB,36),b1=span(evalBiotSavartB,36),a1=span(prior,36);
      expect([b0.sum,b1.sum,a1.sum]).toEqual([a0.sum,a0.sum,a0.sum]);
      pair.push({baseline:[a0.ms,a1.ms],candidate:[b0.ms,b1.ms]});
    }
    console.log('P01_E10_CPU_QUADRATURE '+JSON.stringify({method:'same-process ABBA, 2304 stock finite-solenoid evaluations per sample; not browser fps',pair}));
  });
});
