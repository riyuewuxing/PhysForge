import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import type { Viewport } from '@physforge/sim-sdk';
import { relativityBounds, relativityItems } from './geometry.js';
import { compRelativityQuantumTunnelingPlugin } from './plugin.js';
import { relativityQuantumPresets } from './presets.js';
import {
  createInitialState,
  TDSE_DX,
  TDSE_GRID_N,
  solveLorentzInterval,
  stepRelativityQuantum,
  type RelativityQuantumParams
} from './engine.js';

function getPreset(idx: number): RelativityQuantumParams {
  return resolvePluginParams(compRelativityQuantumTunnelingPlugin.paramSchema, relativityQuantumPresets[idx]!.params);
}

describe('comp-relativity-quantum-tunneling invariants (C03)', () => {
  it('conserves 1D Crank-Nicolson TDSE probability norm (< 1e-10) over 1000 steps', () => {
    const p = getPreset(0);
    let st = createInitialState(p);
    for (let i = 0; i < 1000; i++) {
      st = stepRelativityQuantum(st, p, 0.04).nextState;
    }
    expect(st.normDrift).toBeLessThan(1e-10);
  });

  it('produces sub-barrier quantum tunneling T > 0 when E0 < V0 and exponential decay with barrier width', () => {
    const thin = { ...getPreset(0), barrierWidth: 1.0 };
    const thick = { ...getPreset(0), barrierWidth: 2.2 };
    let stThin = createInitialState(thin);
    let stThick = createInitialState(thick);
    // k0 = 2.0 => v_g = 2.0, x0 = -18 => wavepacket hits and finishes tunneling by t = 15 (375 steps * 0.04)
    for (let i = 0; i < 375; i++) {
      stThin = stepRelativityQuantum(stThin, thin, 0.04).nextState;
      stThick = stepRelativityQuantum(stThick, thick, 0.04).nextState;
    }
    expect(stThin.transmissionProb).toBeGreaterThan(0.01);
    expect(stThick.transmissionProb).toBeGreaterThan(0);
    expect(stThick.transmissionProb).toBeLessThan(stThin.transmissionProb);
  });

  it('preserves Minkowski spacetime interval Δs² across Lorentz boosts (< 1e-10) and handles dt=0', () => {
    for (const beta of [-0.85, 0, 0.6, 0.92]) {
      const lor = solveLorentzInterval(beta, 4.5, 7.2);
      expect(lor.err).toBeLessThan(1e-10);
    }
    const p = getPreset(2);
    const st = createInitialState(p);
    expect(stepRelativityQuantum(st, p, 0).nextState.t).toBe(0);
  });
});

describe('C03 compact presentation regression',()=>{
  const phone:Viewport={width:390,height:844,dpr:2,scale:1,offsetX:0,offsetY:0,theme:'chalkboard'};
  const texts=(p:RelativityQuantumParams,s:ReturnType<typeof createInitialState>,v?:Viewport)=>
    relativityItems(s,p,v).flatMap(i=>i.primitive.kind==='text'?[i.primitive]:[]);
  it('reflows the two TDSE teaching captions and retains every axis tick/value on phone',()=>{
    for(const index of [0,1]){
      const p=getPreset(index),s=createInitialState(p),phoneLabels=texts(p,s,phone),desktopLabels=texts(p,s);
      const phoneTicks=phoneLabels.filter(q=>q.x< -3.65).map(q=>q.text);
      const desktopTicks=desktopLabels.filter(q=>q.x< -3.65).map(q=>q.text);
      expect(phoneTicks).toEqual(desktopTicks);
      const words=phoneLabels.map(q=>q.text);
      expect(words).toContain('一维含时薛定谔演化');
      expect(words).toContain('512 节点 · ℏ=m=1（约化单位）');
      expect(words.some(x=>x.startsWith('中心 E₀='))).toBe(true);
      expect(words.some(x=>x.startsWith('σ='))).toBe(true);
      expect(words.some(x=>x.startsWith('右区 '))).toBe(true);
      expect(words.some(x=>x.startsWith('边缘占据历史峰值 '))).toBe(true);
      const bounds=relativityBounds(p,phone),desktop=relativityBounds(p);
      expect(bounds.minX).toBeLessThan(desktop.minX);
      expect(bounds.minY).toBeLessThan(desktop.minY);
      const noteYs=phoneLabels.filter(q=>q.y<=-2.1).map(q=>q.y);
      for(let i=1;i<noteYs.length;i++)expect(noteYs[i-1]!-noteYs[i]!).toBeGreaterThanOrEqual(.43);
    }
  });
  it('stacks the phone proper-time panel without changing the Lorentz geometry or its static status',()=>{
    const p=getPreset(2),s=createInitialState(p),phoneLabels=texts(p,s,phone),desktopLabels=texts(p,s);
    const phrases=['理想折返 · 同出发与重逢事件','留守（实线） 远行（虚线）',
      '瞬时反向，忽略加速段；c=1 约化单位','每段惯性运动长度/时间单位相同',
      '两条世界线比较的是相同出发/重逢事件'];
    for(const phrase of phrases)expect(phoneLabels.some(q=>q.text===phrase)).toBe(true);
    expect(phoneLabels.map(q=>q.text)).toContain(desktopLabels.find(q=>q.text.startsWith('E=('))?.text);
    const bounds=relativityBounds(p,phone);
    expect(bounds.minY).toBeLessThan(-8);
    expect(bounds.maxX).toBeLessThan(1);
    const semantics=compRelativityQuantumTunnelingPlugin.timeSemantics;
    expect(typeof semantics==='function'?semantics(p):semantics).toBe('static-analytic');
    expect(stepRelativityQuantum(s,p,2).nextState.t).toBe(0);
  });
  it('reserves extra Minkowski footer separation only in short landscape viewports',()=>{
    const p=getPreset(2),s=createInitialState(p),v:Viewport={...phone,width:1024,height:430,dpr:1};
    const b=relativityBounds(p,v),labels=texts(p,s,v);
    expect(b).toEqual({minX:-4.55,minY:-2.74,maxX:4.55,maxY:2.66});
    const interval=labels.find(q=>q.text.includes('跨系误差'))!,footer=labels.find(q=>q.text.startsWith('光锥斜率'))!;
    expect(interval.y-footer.y).toBeGreaterThanOrEqual(.24);
    expect(footer.y-b.minY).toBeGreaterThan(.1);
    expect(relativityBounds(p,{...v,width:1440})).toEqual(relativityBounds(p));
    expect(relativityBounds(getPreset(0),v)).toEqual(relativityBounds(getPreset(0)));
  });
  it('keeps the normal desktop bounds and complete desktop captions unchanged',()=>{
    const p=getPreset(2),s=createInitialState(p),labels=texts(p,s),b=relativityBounds(p);
    expect(b).toEqual({minX:-4.55,minY:-2.66,maxX:4.55,maxY:2.66});
    expect(labels.some(q=>q.text==='理想折返 · 同出发与重逢事件'&&q.x===2.44&&q.y===2.46)).toBe(true);
    expect(labels.some(q=>q.text==='两条世界线比较的是相同出发/重逢事件'&&q.y===-2.30)).toBe(true);
  });
});

describe('F12 independently specified scattering and Lorentz evidence (prepared before implementation)',()=>{
  // The finite difference Hamiltonian uses zero-valued ghost cells outside the grid.
  const energy=(s:ReturnType<typeof createInitialState>)=>{
    let E=0;
    for(let j=0;j<TDSE_GRID_N;j++){
      const a=s.psiRe[j]!,b=s.psiIm[j]!,V=s.potential[j]!;
      const Ha=(2*a-(s.psiRe[j-1]??0)-(s.psiRe[j+1]??0))/(2*TDSE_DX**2)+V*a;
      const Hb=(2*b-(s.psiIm[j-1]??0)-(s.psiIm[j+1]??0))/(2*TDSE_DX**2)+V*b;
      E+=(a*Ha+b*Hb)*TDSE_DX;
    }
    return E;
  };
  it('matches the exact discrete free eigenstate Cayley phase with zero ghost boundaries',()=>{
    const p={...getPreset(0),barrierHeightV0:0},base=createInitialState(p),n=31;
    const q=n*Math.PI/(TDSE_GRID_N+1),E=(1-Math.cos(q))/TDSE_DX**2;
    const a=Float64Array.from({length:TDSE_GRID_N},(_,j)=>Math.sin(q*(j+1))*Math.sqrt(2/((TDSE_GRID_N+1)*TDSE_DX)));
    const b=new Float64Array(TDSE_GRID_N),dt=.04,phase=-2*Math.atan(dt*E/2);
    const s=stepRelativityQuantum({...base,psiRe:a,psiIm:b},p,dt).nextState;
    for(let j=0;j<TDSE_GRID_N;j++){expect(s.psiRe[j]).toBeCloseTo(a[j]!*Math.cos(phase),10);expect(s.psiIm[j]).toBeCloseTo(a[j]!*Math.sin(phase),10);}
    expect(s.totalNorm).toBeCloseTo(1,11);
  });
  it('keeps the selected Lorentz event a static analytic comparison instead of inventing flight time',()=>{
    const p=getPreset(2),s=createInitialState(p),plugin=compRelativityQuantumTunnelingPlugin;
    const semantics=plugin.timeSemantics;
    expect(typeof semantics==='function'?semantics(p):semantics).toBe('static-analytic');
    const r=stepRelativityQuantum(s,p,2);
    expect(r.nextState.t).toBe(0);expect(r.advancedTime).toBe(0);expect(r.halt).toBe(true);
  });
  it('conserves an independently calculated discrete Hamiltonian expectation under static V',()=>{
    const p={...getPreset(0),barrierWidth:1.6,packetSigma:2.2};
    let s=createInitialState(p);const E=energy(s);
    for(let i=0;i<450;i++)s=stepRelativityQuantum(s,p,.04).nextState;
    expect(energy(s)).toBeCloseTo(E,9);
    expect(s.totalNorm).toBeCloseTo(1,10);
  });
  for(const shape of ['single-barrier','double-barrier','potential-well'] as const){
    it('partitions actual grid support consistently at t=0 and after evolution: '+shape,()=>{
      const p={...getPreset(0),potentialShape:shape,barrierWidth:3.8,packetSigma:5.8};
      let s=createInitialState(p);
      for(let k=0;k<2;k++){
        const support=Array.from(s.potential).flatMap((v,j)=>v!==0?[j]:[]);
        expect(support.length).toBeGreaterThan(0);
        const first=support[0]!,last=support.at(-1)!;
        let left=0,inside=0,right=0;
        for(let j=0;j<TDSE_GRID_N;j++){
          const q=(s.psiRe[j]!**2+s.psiIm[j]!**2)*TDSE_DX;
          if(j<first)left+=q;else if(j>last)right+=q;else inside+=q;
        }
        expect(s.reflectionProb).toBeCloseTo(left,12);
        expect(s.transmissionProb).toBeCloseTo(right,12);
        expect(s.totalNorm-left-right).toBeCloseTo(inside,12);
        expect(left+inside+right).toBeCloseTo(s.totalNorm,12);
        s=stepRelativityQuantum(s,p,.04).nextState;
      }
    });
  }
  it('inverts signed Lorentz boosts and preserves null intervals for both light directions',()=>{
    for(const beta of [-.95,-.4,0,.4,.95]){
      for(const [x,ct] of [[4.5,7.2],[-5,5],[5,5],[4,-1]]){
        const a=solveLorentzInterval(beta,x!,ct!),b=solveLorentzInterval(-beta,a.xPrime,a.ctPrime);
        expect(b.xPrime).toBeCloseTo(x!,10);expect(b.ctPrime).toBeCloseTo(ct!,10);
        expect(a.s2Prime).toBeCloseTo(a.s2,10);
      }
    }
  });
  it('keeps one idle event label and separates the twin legend from its time axis',()=>{
    const p=getPreset(2),s=createInitialState(p),plugin=compRelativityQuantumTunnelingPlugin;
    const d=plugin.exportDiagramIR!(s,p),h=plugin.getControlHandles!(s,p).find(v=>v.id==='spacetime-event');
    expect(h?.showWhenIdle).toBe(false);
    const labels=d.primitives.flatMap(v=>v.kind==='text'?[v]:[]);
    expect(labels.filter(v=>v.text==='E')).toHaveLength(1);
    const axis=labels.find(v=>v.text==='ct'&&v.x>0),note=labels.find(v=>v.text.startsWith('瞬时反向'));
    expect(axis).toBeDefined();expect(note).toBeDefined();expect(note!.y-axis!.y).toBeGreaterThan(.25);
    expect(h?.onDrag(h.position)).toMatchObject({eventX:p.eventX,eventCt:p.eventCt});
  });
  it('retains measurable right-region probability before finite-box edge interaction',()=>{
    const p=getPreset(0),initial=createInitialState(p);
    let s=initial;for(let i=0;i<375;i++)s=stepRelativityQuantum(s,p,.04).nextState;
    expect(s.transmissionProb).toBeGreaterThan(.005);
    expect(s.transmissionProb).toBeLessThan(.95);
    expect(s.maxBoundaryProb).toBeLessThan(.01);
    expect(s.totalNorm).toBeCloseTo(1,10);expect(energy(s)).toBeCloseTo(energy(initial),9);
  });
  it('exports all four spacetime axes, null rays and the actual event rather than a generic empty cone',()=>{
    const p={...getPreset(2),lorentzBeta:-.65,eventX:2.5,eventCt:4.5},s=createInitialState(p);
    const d=compRelativityQuantumTunnelingPlugin.exportDiagramIR!(s,p);
    const lines=d.primitives.flatMap(v=>v.kind==='line'||v.kind==='arrow'?[v]:[]);
    const slopes=lines.filter(v=>Math.abs(v.x2-v.x1)>1e-9).map(v=>(v.y2-v.y1)/(v.x2-v.x1));
    expect(slopes.some(v=>Math.abs(v-p.lorentzBeta)<1e-8)).toBe(true);
    expect(slopes.some(v=>Math.abs(v-1/p.lorentzBeta)<1e-8)).toBe(true);
    expect(slopes.some(v=>Math.abs(v-1)<1e-8)).toBe(true);
    expect(slopes.some(v=>Math.abs(v+1)<1e-8)).toBe(true);
    expect(d.primitives.some(v=>v.kind==='circle'&&v.fill)).toBe(true);
  });
  it('uses only mode-relevant controls and telemetry, and never labels an incoming packet as already reflected',()=>{
    const plugin=compRelativityQuantumTunnelingPlugin,td=getPreset(0),sr=getPreset(2);
    const tf=plugin.getParamFields?.(td)??plugin.paramSchema,sf=plugin.getParamFields?.(sr)??plugin.paramSchema;
    expect(tf.map(f=>f.key)).not.toContain('lorentzBeta');
    expect(sf.map(f=>f.key)).not.toContain('barrierHeightV0');
    const tc=plugin.getTelemetryChannels?.(td)??plugin.telemetryChannels,sc=plugin.getTelemetryChannels?.(sr)??plugin.telemetryChannels;
    expect(tc.map(c=>c.key)).not.toContain('gammaFactor');
    expect(sc.map(c=>c.key)).not.toContain('reflectionProb');
    expect(tc.find(c=>c.key==='reflectionProb')?.label).not.toMatch(/反射率/);
  });
  it('offers mode-local direct inputs and locks evolving TDSE geometry to its matching initial state',()=>{
    const plugin=compRelativityQuantumTunnelingPlugin,td=getPreset(0),tdState=createInitialState(td);
    const tdGroups=plugin.getDirectScalarGroups?.(td)??[];
    expect(tdGroups.map(g=>g.keys)).toEqual([['waveMomentumK0','packetSigma'],['potentialShape','barrierWidth']]);
    const activeTd=new Set((plugin.getParamFields?.(td)??plugin.paramSchema).map(f=>f.key));
    expect(tdGroups.flatMap(g=>g.keys).every(k=>activeTd.has(k))).toBe(true);
    expect(tdGroups.flatMap(g=>g.keys)).not.toContain('barrierHeightV0');
    const potentialHandle=plugin.getControlHandles!(tdState,td).find(h=>h.id==='potential-height')!;
    expect(potentialHandle.requiredLayer).toBe('main');
    expect(potentialHandle.onDrag({x:Number.NaN,y:potentialHandle.position.y})).toEqual({barrierHeightV0:td.barrierHeightV0});
    expect(potentialHandle.onDrag({x:potentialHandle.position.x,y:Number.POSITIVE_INFINITY})).toEqual({barrierHeightV0:td.barrierHeightV0});
    expect(potentialHandle.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({barrierHeightV0:5});
    const moved=stepRelativityQuantum(tdState,td,.05).nextState;
    expect(moved.t).toBeGreaterThan(0);
    expect(plugin.getControlHandles!(moved,td)).toEqual([]);
    expect(plugin.getControlHandles!(tdState,{...td,barrierWidth:td.barrierWidth+.2})).toEqual([]);
    expect(plugin.getControlHandles!(tdState,{...td,mode:'minkowski-relativity'})).toEqual([]);
    const sr=getPreset(2),srGroups=plugin.getDirectScalarGroups?.(sr)??[];
    expect(srGroups.map(g=>g.keys)).toEqual([['lorentzBeta']]);
    expect(srGroups[0]!.position).toEqual({x:-2.1+2*sr.lorentzBeta,y:2});
    const activeSr=new Set((plugin.getParamFields?.(sr)??plugin.paramSchema).map(f=>f.key));
    expect(srGroups.flatMap(g=>g.keys).every(k=>activeSr.has(k))).toBe(true);
    expect(srGroups.flatMap(g=>g.keys)).not.toContain('eventX');
    const eventHandle=plugin.getControlHandles!(createInitialState(sr),sr).find(h=>h.id==='spacetime-event')!;
    expect(eventHandle.requiredLayer).toBe('main');
    expect(eventHandle.onDrag({x:Number.NaN,y:eventHandle.position.y})).toEqual({eventX:sr.eventX,eventCt:sr.eventCt});
    expect(eventHandle.onDrag({x:eventHandle.position.x,y:Number.POSITIVE_INFINITY})).toEqual({eventX:sr.eventX,eventCt:sr.eventCt});
    expect(eventHandle.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({eventX:6,eventCt:8});
    const semantics=plugin.timeSemantics;
    expect(typeof semantics==='function'?semantics(sr):semantics).toBe('static-analytic');
  });
  it('exports actual potential as well as full-resolution probability density in the tunneling diagram',()=>{
    const p={...getPreset(0),potentialShape:'double-barrier' as const},s=createInitialState(p);
    const d=compRelativityQuantumTunnelingPlugin.exportDiagramIR!(s,p);
    const paths=d.primitives.flatMap(v=>v.kind==='polyline'||v.kind==='trajectory'?[v.points]:[]);
    expect(paths.some(q=>q.length===TDSE_GRID_N)).toBe(true);
    expect(d.primitives.some(v=>v.kind==='text'&&v.text.includes('V(x)'))).toBe(true);
    expect(d.primitives.some(v=>v.kind==='text'&&v.text.includes('概率密度'))).toBe(true);
  });
});
