import {describe,it,expect,afterAll} from 'vitest';
import {writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createInitialState,stepWaveFdtd,computeObservables,type WaveFdtdParams,type WaveFdtdState} from '../../../../simulations/wave-2d-ripple-fdtd/engine.js';
import {waveFdtdPresets} from '../../../../simulations/wave-2d-ripple-fdtd/presets.js';
const rows:Record<string,unknown>[]=[],X=200,Y=150,dx=.05,h=1/240,screen=178,src=22,keySet=['fdtd-double-slit-interference','fdtd-single-slit-diffraction','fdtd-obstacle-shadow-bend','fdtd-refraction-snell','fdtd-double-slit-fast','fdtd-overlap-invalid'];
const sha=(x:Float32Array)=>createHash('sha256').update(new Uint8Array(x.buffer,x.byteOffset,x.byteLength)).digest('hex');
function close(actual:number,expected:number,delta:number){expect(Number.isFinite(actual)).toBe(true);expect(Math.abs(actual-expected)).toBeLessThanOrEqual(delta);}
function cx(p:WaveFdtdParams,i:number,j:number){
 if(p.mode==='refraction-prism')return i>=68+Math.round(.35*(j-75))?p.waveSpeed/p.refractiveIndexN:p.waveSpeed;
 if(i<67||i>69)return p.waveSpeed;
 const open=p.mode==='single-slit'?j>=72&&j<=79:p.mode==='obstacle-diffraction'?j<70||j>80:(j>=58&&j<=62)||(j>=88&&j<=92);
 return open?p.waveSpeed:0;
}
const next=(s:WaveFdtdState,p:WaveFdtdParams,t:number)=>stepWaveFdtd(s,p,t).nextState;
function independentNext(s:WaveFdtdState,p:WaveFdtdParams,after:WaveFdtdState){
 const u=s.fieldSnapshot,prev=s.fdtdRef.uPrev,field=after.fieldSnapshot,c=p.waveSpeed,w=2*Math.PI*c/(p.wavelengthCells*dx),soft=p.mode==='single-slit',C=c*h/dx,kdx=2*Math.asin(Math.sin(w*h/2)/C),sourceFirst=p.mode==='refraction-prism'?45:18,sourceLast=p.mode==='refraction-prism'?105:131;
 let max=0,walls=0,activePoints=0,sourceError=0,nearInterface=0,driven=0;
 for(let j=1;j<Y-1;j++)for(let i=1;i<X-1;i++){
  const k=j*X+i,cc=cx(p,i,j),dist=Math.min(i,j,X-1-i,Y-1-j),gamma=24*c*Math.pow(Math.max(0,16-dist)/16,2),l=(cc*h/dx)**2;
  const a=(u[k-1]! -u[k]!)+(u[k+1]!-u[k]!)+(u[k-X]!-u[k]!)+(u[k+X]!-u[k]!);
  let pred=cc===0?0:(2*u[k]!+(gamma*h/2-1)*prev[k]!+l*a)/(1+gamma*h/2);
  if(i===src&&j>=sourceFirst&&j<=sourceLast){pred=soft?pred+2*C*C*Math.sin(kdx)*p.amplitude*Math.sin(w*s.fieldTime):p.amplitude*Math.sin(w*after.fieldTime);sourceError=Math.max(sourceError,Math.abs(pred-field[k]!));driven++;}
  const err=Math.abs(pred-field[k]!);max=Math.max(max,err);if(cc===0)walls=Math.max(walls,Math.abs(field[k]!));else if(Math.abs(field[k]!)>1e-5)activePoints++;
  if(p.mode==='refraction-prism'&&Math.abs(i-(68+Math.round(.35*(j-75))))<=2)nearInterface=Math.max(nearInterface,Math.abs(field[k]!));
 }
 return {max,walls,activePoints,sourceError,nearInterface,driven};
}
afterAll(()=>{mkdirSync('evidence',{recursive:true});writeFileSync('evidence/independent-field-report.json',JSON.stringify({product:process.env.PF_PRODUCT,runner:process.env.GITHUB_SHA,source:'Six exact authored classroom W02 IDs only. Reference uses independent centered PDE residual including known hard/soft source, physical sponge, hard walls and refraction. Late raw screen samples and sums independently reconstructed; settle threshold is a nominal classroom estimator NOT an exact causal-arrival theorem.',rows},null,2));});
describe('six separate native classroom W02 field and screen contracts',()=>{
 it('discovers exactly six fixed native W02 authored stocks',()=>{expect(waveFdtdPresets.map(v=>v.id)).toEqual(keySet);});
 for(const preset of waveFdtdPresets)it(preset.id,()=>{
  const p=preset.params as WaveFdtdParams,s=createInitialState(p),r:Record<string,unknown>={id:preset.id,initial:sha(s.fieldSnapshot),params:p};rows.push(r);expect([s.nx,s.ny,s.wallI,s.screenI,s.fdtdRef.dt]).toEqual([200,150,68,178,h]);expect(s.fieldSnapshot.length).toBe(30000);expect(sha(s.fdtdRef.uPrev)).toBe(r.initial);expect(stepWaveFdtd(s,p,0).nextState).toBe(s);
  if(preset.id==='fdtd-overlap-invalid'){const res=stepWaveFdtd(s,p,7.5),o=computeObservables(s,p);expect(p.slitWidthCells).toBe(20);expect(p.slitSepCells).toBe(14);expect(20-14).toBeGreaterThan(0);expect(res.nextState).toBe(s);expect(res.halt).toBe(true);expect(res.advancedTime).toBe(0);expect(s.geometry.apertures).toHaveLength(0);expect(s.screenAverageSamples).toBe(0);expect(o.geometryValid).toBe(0);expect(o).not.toHaveProperty('centerScreenIntensity');r.halt={actual:res.halt,advanced:res.advancedTime,fieldBytes:sha(res.nextState.fieldSnapshot)};return;}
  const c=p.waveSpeed,T=p.wavelengthCells*dx/c,settle=Math.hypot((178-22)*dx,(75-16)*dx)/c*(p.mode==='refraction-prism'?p.refractiveIndexN:1)+2*T;close(s.averageStartTime,settle,2e-13);close(s.courantNumber,c*h/dx,2e-14);expect(s.courantNumber).toBeLessThan(1/Math.sqrt(2));const ob=computeObservables(s,p);close(ob.frequency!,1/T,1e-13);close(ob.incidentWavelength!,p.wavelengthCells*dx,1e-13);
  let mask=0,speedErr=0;for(let j=0;j<Y;j++)for(let i=0;i<X;i++){const ref=cx(p,i,j);speedErr=Math.max(speedErr,Math.abs(ref-s.speedSnapshot[j*X+i]!));if(!ref)mask++;}expect(speedErr).toBeLessThan(1e-7);
  if(p.mode==='refraction-prism'){close(ob.transmittedSpeed!,c/p.refractiveIndexN,1e-13);close(ob.transmittedWavelength!,c*T/p.refractiveIndexN,1e-13);expect(mask).toBe(0);}
  else if(p.mode==='single-slit'){expect(mask).toBe(3*(150-8));expect(ob.widthMeters).toBe(8*dx);}
  else if(p.mode==='obstacle-diffraction'){expect(mask).toBe(3*11);expect(ob.widthMeters).toBe(11*dx);}
  else{expect(mask).toBe(3*(150-10));expect(ob.separationMeters).toBe(30*dx);}
  const sub=next(s,p,.63*h);expect(sub.stepsRun).toBe(0);const whole=next(s,p,7*h),parts=next(sub,p,6.37*h);expect(sha(whole.fieldSnapshot)).toBe(sha(parts.fieldSnapshot));expect(sha(whole.fdtdRef.uPrev)).toBe(sha(parts.fdtdRef.uPrev));expect(sha(s.fieldSnapshot)).toBe(r.initial);
  const target=Math.ceil(settle/h);const first=next(s,p,(target-1)*h);expect(first.screenAverageSamples).toBe(0);expect(computeObservables(first,p)).not.toHaveProperty('centerScreenIntensity');const sum=new Float64Array(Y),samples=[];let last=first;let maxResidual=0,maxSource=0,maxWall=0,active=0,nearInterface=0;
  for(let step=1;step<=10;step++){const t=next(last,p,h),v=independentNext(last,p,t);maxResidual=Math.max(maxResidual,v.max);maxSource=Math.max(maxSource,v.sourceError);maxWall=Math.max(maxWall,v.walls);active=Math.max(active,v.activePoints);nearInterface=Math.max(nearInterface,v.nearInterface);expect(t.stepsRun).toBe(target-1+step);expect(t.screenAverageSamples).toBe(step);for(let j=0;j<Y;j++)sum[j]+=t.fieldSnapshot[j*X+screen]!**2;let maxScreen=0;for(let j=0;j<Y;j++)maxScreen=Math.max(maxScreen,Math.abs(sum[j]!/step-t.screenIntensity[j]!));close(maxScreen,0,2e-6);samples.push({step:t.stepsRun,t:t.fieldTime,source:t.fieldSnapshot[75*X+22],u:t.fieldSnapshot[75*X+screen],rawMean:sum[75]!/step,published:t.screenIntensity[75],maxScreen,maxResidual:v.max,rawField:sha(t.fieldSnapshot)});last=t;}
  close(maxResidual,0,3e-6);close(maxSource,0,2e-6);expect(maxWall).toBe(0);expect(active).toBeGreaterThan(100);if(p.mode==='refraction-prism')expect(nearInterface).toBeGreaterThan(.005);
  const o=computeObservables(last,p);close(o.centerScreenIntensity!,sum[75]!/10,2e-6);close(o.screenAverageDuration!,10*h,1e-12);close(o.centerScreenDisplacement!,last.fieldSnapshot[75*X+178]!,1e-14);expect(Math.max(...sum)).toBeGreaterThan(1e-4);
  const unpartitioned=next(s,p,(target+9)*h);expect(sha(unpartitioned.fieldSnapshot)).toBe(sha(last.fieldSnapshot));expect(sha(unpartitioned.screenIntensity)).toBe(sha(last.screenIntensity));Object.assign(r,{T,nominalSettle:settle,firstTick:target,mask,speedErr,active,nearInterface,maxSource,maxResidual,maxWall,samples,partitionIdentical:true});
 },90000);
});
