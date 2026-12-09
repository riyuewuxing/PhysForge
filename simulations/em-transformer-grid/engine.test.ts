import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emTransformerGridPlugin, fitTransformerViewport, transformerBoundsFit, transformerDirectScalarGroups, transformerScene } from './plugin.js';
import { transformerGridPresets } from './presets.js';
import {
  createInitialState,
  checkInvariants,
  computeObservables,
  solveTransformerMetrics,
  stepTransformerGrid,
  type TransformerGridParams
} from './engine.js';

function getPreset(idx: number): TransformerGridParams {
  return resolvePluginParams(emTransformerGridPlugin.paramSchema, transformerGridPresets[idx]!.params);
}

describe('em-transformer-grid conservation & 1/4 power-loss scaling (E08)', () => {
  it('stacks the transformer ratios and receiving-end power equations without changing their meaning', () => {
    const transformerParams=getPreset(0);
    const transformerState=createInitialState(transformerParams);
    const transformer=emTransformerGridPlugin.formatFormulas?.(transformerState,transformerParams)??[];
    const ratio=transformer.find(formula=>formula.id==='grid-ratio')?.latex??'';
    expect(ratio).toContain('\\frac{U_1}{n_1}=\\frac{U_2}{n_2}');
    expect(ratio).toContain('\\frac{U_2}{n_2}=\\frac{U_3}{n_3}');

    const gridParams=getPreset(1);
    const gridState=createInitialState(gridParams);
    const grid=emTransformerGridPlugin.formatFormulas?.(gridState,gridParams)??[];
    const receiving=grid.find(formula=>formula.id==='grid-recv')?.latex??'';
    expect(receiving).toContain('U_r=U_s-IR');
    expect(receiving).toContain('P_r=U_r I');
    expect(grid.find(formula=>formula.id==='grid-power')?.latex).toBe('P=P_r+\\Delta P');
  });
  it('satisfies multi-tap ideal transformer power conservation sum(Uk*Ik) = U1*I1 within < 1e-10', () => {
    const p = getPreset(0);
    const m = solveTransformerMetrics(p);
    const pSec = m.u2 * m.i2 + m.u3 * m.i3;
    expect(Math.abs(pSec - m.u1 * m.i1) / (m.u1 * m.i1)).toBeLessThan(1e-10);
  });

  it('reduces transmission line loss strictly to 1/4 when doubling step-up turns ratio at constant power', () => {
    const grid10 = { ...getPreset(1), stepUpRatioK1: 10 };
    const grid20 = { ...getPreset(1), stepUpRatioK1: 20 };
    const m10 = solveTransformerMetrics(grid10);
    const m20 = solveTransformerMetrics(grid20);
    expect(Math.abs(m20.pLineLossW / m10.pLineLossW - 0.25)).toBeLessThan(1e-10);
  });

  it('handles zero power and zero dt cleanly without NaN', () => {
    const p0: TransformerGridParams = { ...getPreset(1), genPowerKw: 0 };
    const s0 = createInitialState(p0);
    expect(stepTransformerGrid(s0, p0, 0).nextState.current.pLineLossW).toBe(0);
    const s1 = stepTransformerGrid(s0, p0, 0.05).nextState;
    expect(Number.isFinite(s1.current.efficiency)).toBe(true);
  });
});

describe('E08 independent power boundaries and actual-state audit',()=>{
  it('accounts for supply, primary copper loss, transformer input and both secondary outputs',()=>{
    const p={...getPreset(0),sourceU0:220,primaryR0:10,n1Ratio:2,n2Ratio:1,n3Ratio:1,loadR2:50,loadR3:40,parallelUsersCount:2,branch3Closed:true};
    const s=createInitialState(p),m=s.current;
    const G=.25*(2/50+1/40),u1=220/(1+10*G),i1=u1*G;
    expect(m.u1).toBeCloseTo(u1,10);expect(m.i1).toBeCloseTo(i1,10);
    expect(m.pInW).toBeCloseTo(220*i1,10);
    expect(m.pUserW+m.pLineLossW).toBeCloseTo(m.pInW,10);
    expect(m.efficiency).toBeCloseTo(u1/220,10);
  });
  it('flags an infeasible fixed-power request rather than fabricating an operating point',()=>{
    const p={...getPreset(1),sourceU0:100,stepUpRatioK1:5,genPowerKw:200,lineResistanceR:50};
    const s=createInitialState(p);
    expect(computeStatus(s)).toBe(0);
    expect(s.current.pInW).toBe(0);
    expect(s.current.lineCurrentA).toBe(0);
    expect(s.current.pUserW).toBe(0);
    expect(s.current.pLineLossW).toBe(0);
  });
  it('does not certify an impossible operating point as a successful conservation audit',()=>{
    const p={...getPreset(1),sourceU0:100,stepUpRatioK1:5,genPowerKw:200,lineResistanceR:50};
    const s=createInitialState(p);
    expect(checkInvariants(s,s,p).some(x=>!x.passed)).toBe(true);
  });
  it('rejects a corrupted displayed secondary power instead of re-solving the ideal state',()=>{
    const p=getPreset(0),s=createInitialState(p),bad={...s,current:{...s.current,pUserW:s.current.pUserW+100}};
    expect(checkInvariants(bad,s,p).some(x=>!x.passed)).toBe(true);
  });
  it('zero power does not imply 100 percent actual transfer efficiency',()=>{
    const p={...getPreset(1),genPowerKw:0},s=createInitialState(p);
    expect(s.current.efficiency).toBe(0);
  });
});
function computeStatus(s: ReturnType<typeof createInitialState>){
  return computeObservables(s).operatingPointValid;
}

describe('E08 grid operating domain',()=>{
  it('uses actual I²R, receiving voltage, and power ledger without clipping in the valid region',()=>{
    const p={...getPreset(1),sourceU0:250,stepUpRatioK1:20,lineResistanceR:20,genPowerKw:100};
    const s=createInitialState(p),m=s.current;
    expect(m.lineVoltageV).toBe(5000);expect(m.lineCurrentA).toBe(20);
    expect(m.u2).toBe(4600);expect(m.pLineLossW).toBe(8000);expect(m.pUserW).toBe(92000);
    expect(m.u3*m.i3).toBeCloseTo(92000,8);expect(m.efficiency).toBeCloseTo(.92,10);
    expect(checkInvariants(s,s,p).every(r=>r.passed)).toBe(true);
  });
  it('distinguishes the short-circuit boundary and zero resistance from a normal regulated bus',()=>{
    const p={...getPreset(1),sourceU0:100,stepUpRatioK1:5,lineResistanceR:50,genPowerKw:5};
    const s=createInitialState(p),m=s.current;
    expect(m.operatingPointValid).toBe(1);expect(m.u2).toBe(0);expect(m.u3).toBe(0);
    expect(m.pLineLossW).toBe(5000);expect(m.pUserW).toBe(0);
    const z=createInitialState({...p,lineResistanceR:0}).current;
    expect(z.powerLimitDefined).toBe(0);expect(z.pLineLossW).toBe(0);expect(z.efficiency).toBe(1);
  });
  it('disconnected secondary retains induced voltage but carries no current',()=>{
    const p={...getPreset(0),branch3Closed:false,parallelUsersCount:0};
    const s=createInitialState(p),m=s.current;
    expect(m.u3).toBeGreaterThan(0);expect(m.i3).toBe(0);expect(m.i2).toBe(0);
    expect(m.pInW).toBe(0);expect(m.efficiencyDefined).toBe(0);
    expect(checkInvariants(s,s,p).every(r=>r.passed)).toBe(true);
  });
});

describe('E08 truthful topology export and mode controls',()=>{
  const layers=new Set(['topology','powerWaterfall']);
  it('shares the full visible geometry with print output and separates both topologies',()=>{
    const p=getPreset(0),s=createInitialState(p),g=getPreset(1),gs=createInitialState(g);
    const a=emTransformerGridPlugin.exportDiagramIR!(s,p),b=emTransformerGridPlugin.exportDiagramIR!(gs,g);
    expect(a.primitives).toEqual(transformerScene(s,p,layers).map(m=>m.primitive));
    expect(b.primitives).toEqual(transformerScene(gs,g,layers).map(m=>m.primitive));
    expect(a.title).not.toBe(b.title);
    expect(a.primitives.some(q=>q.kind==='text'&&q.text.includes('副路2'))).toBe(true);
    expect(b.primitives.some(q=>q.kind==='text'&&q.text.includes('U送='))).toBe(true);
    expect(emTransformerGridPlugin.getParamFields!(p).some(f=>f.key==='genPowerKw')).toBe(false);
    expect(emTransformerGridPlugin.getParamFields!(g).some(f=>f.key==='primaryR0')).toBe(false);
  });
  it('renders an actual open switch gap and never a fake power ledger for an invalid request',()=>{
    const p={...getPreset(0),branch3Closed:false},s=createInitialState(p);
    const a=transformerScene(s,p,layers).map(m=>m.primitive);
    expect(a.some(q=>q.kind==='line'&&q.x1===1.16&&q.x2===1.66&&q.y1!==q.y2)).toBe(true);
    const g={...getPreset(1),sourceU0:100,stepUpRatioK1:5,genPowerKw:200,lineResistanceR:50},gs=createInitialState(g);
    const b=transformerScene(gs,g,layers).map(m=>m.primitive);
    expect(b.some(q=>q.kind==='text'&&q.text.includes('无无源受端工作点'))).toBe(true);
    expect(b.some(q=>q.kind==='text'&&q.text.includes('效率 '))).toBe(false);
  });
});

it('does not publish invalid numeric sentinels or undefined efficiency as observables',()=>{
  const p={...getPreset(1),sourceU0:100,stepUpRatioK1:5,genPowerKw:200,lineResistanceR:50};
  const bad=computeObservables(createInitialState(p));
  expect(bad.operatingPointValid).toBe(0);expect(bad.requestedPowerW).toBe(200000);
  expect(bad.pInW).toBeUndefined();expect(bad.lineCurrentA).toBeUndefined();expect(bad.pUserW).toBeUndefined();
  expect(bad.efficiencyPct).toBeUndefined();
  const idle=computeObservables(createInitialState({...p,genPowerKw:0}));
  expect(idle.operatingPointValid).toBe(1);expect(idle.pInW).toBe(0);
  expect(idle.efficiencyDefined).toBe(0);expect(idle.efficiencyPct).toBeUndefined();expect(idle.efficiency).toBeUndefined();
});

it('E08 multi-winding power ledger stays distinct from its real primary resistor owner',()=>{
  const p=getPreset(0),s=createInitialState(p),layers=new Set(['topology','powerWaterfall']);
  const marks=transformerScene(s,p,layers).map(m=>m.primitive);
  const text=marks.filter(q=>q.kind==='text');
  const bar=marks.find(q=>q.kind==='rect'&&q.width===5.6&&q.height===.16);
  const total=text.find(q=>q.text.startsWith('电源 '));
  const efficiency=text.find(q=>q.text.startsWith('效率 '));
  const secondary3=text.find(q=>q.text.startsWith('I₃='));
  const resistor=transformerDirectScalarGroups(p).find(g=>g.id==='e08-primary-resistor')!;
  expect(bar?.kind).toBe('rect');
  if(!bar||bar.kind!=='rect'||!total||!efficiency||!secondary3)throw Error('missing teaching marks');
  expect(total.y).toBeGreaterThan(bar.y+bar.height+.1);
  expect(secondary3.y).toBeGreaterThan(total.y+.4);
  expect(efficiency.y).toBeLessThan(bar.y-.1);
  expect(resistor.keys).toEqual(['primaryR0']);
  expect(resistor.requiredLayer).toBe('topology');
  expect(resistor.position.y).toBeGreaterThan(total.y+.4);
  expect(total.text).toContain(s.current.pInW.toFixed(1));
});

describe('E08 portrait workbench composition',()=>{
  const layers=new Set(['topology','powerWaterfall']);
  const phone={width:390,height:844,dpr:2,scale:1,offsetX:0,offsetY:0};
  const safe={left:30,right:360,top:24,bottom:820};

  it('fits complete portrait bounds while preserving real component anchors',()=>{
    for(const preset of transformerGridPresets){
      const p=getPreset(transformerGridPresets.indexOf(preset));
      const fitted=fitTransformerViewport(phone,safe,p);
      expect(fitted).not.toBeNull();
      expect(transformerBoundsFit(fitted!,safe,p)).toBe(true);
      const actual=transformerDirectScalarGroups(p,fitted!);
      const authored=transformerDirectScalarGroups(p,{width:phone.width,height:phone.height});
      expect(actual.map(g=>[g.id,g.position,g.keys])).toEqual(authored.map(g=>[g.id,g.position,g.keys]));
      expect(actual).toHaveLength(p.mode==='multi-tap-transformer'?8:2);
      expect(actual.every(g=>g.requiredLayer==='topology')).toBe(true);
    }
  });

  it('keeps every independent multi-tap readout in separate authored portrait rows',()=>{
    for(const index of [0,2,6]){
      const p=getPreset(index),s=createInitialState(p);
      const marks=transformerScene(s,p,layers,true).map(mark=>mark.primitive).filter((mark)=>mark.kind==='text');
      const text=marks.map((mark)=>mark.kind==='text'?mark.text:'');
      expect(text.some(row=>row.includes('U₀='))).toBe(true);
      expect(text.some(row=>row.includes('U₁='))).toBe(true);
      expect(text.some(row=>row.includes('U₂=')&&row.includes('n₂='))).toBe(true);
      expect(text.some(row=>row.includes('I₂='))).toBe(true);
      expect(text.some(row=>row.includes('R₂/N=')||row.includes('R₂ 开路'))).toBe(true);
      expect(text.some(row=>row.includes('U₃=')&&row.includes('n₃='))).toBe(true);
      expect(text.some(row=>row.includes('I₃='))).toBe(true);
      expect(text.some(row=>row.startsWith('副边 3')&&row.includes('R₃='))).toBe(true);
      expect(text.some(row=>row.startsWith('P₀='))).toBe(true);
      expect(text.some(label=>label.includes('拖动滑轨'))).toBe(false);
      const readoutY=marks.filter((mark)=>mark.kind==='text'&&/^(U₀=|I₁=|U₂=|I₂=|U₃=|I₃=|P₀=|P₂=)/.test(mark.text)).map(mark=>mark.kind==='text'?mark.y:0);
      expect(new Set(readoutY).size).toBe(readoutY.length);
      const find=(prefix:string)=>marks.find(mark=>mark.kind==='text'&&mark.text.startsWith(prefix))!;
      const ordered=['原边','U₀=','I₁=','副边 2','U₂=','I₂=','N=','副边 3','U₃=','I₃=','功率账本','P₀=','P₂=','I₁²R₀=','基准：'];
      for(let i=1;i<ordered.length;i++)expect(find(ordered[i-1]!).y-find(ordered[i]!).y).toBeGreaterThanOrEqual(.70);
      expect(find('U₁=').x-find('U₀=').x).toBeGreaterThan(3.8);
      const local=transformerDirectScalarGroups(p,{width:phone.width,height:phone.height}).find(g=>g.id==='e08-primary-resistor')!;
      expect(local.keys).toEqual(['primaryR0']);
      expect(local.position.y-find('基准：').y).toBeGreaterThan(8);
      expect(emTransformerGridPlugin.getParamFields!(p).find(f=>f.key==='primaryR0')).toMatchObject({min:0,max:30,step:2});
    }
  });

  it('preserves valid grid measurements and reports only the request boundary for an infeasible portrait case',()=>{
    const valid=getPreset(3),validState=createInitialState(valid);
    const values=transformerScene(validState,valid,layers,true).map(mark=>mark.primitive).filter(mark=>mark.kind==='text').map(mark=>mark.kind==='text'?mark.text:'');
    for(const fragment of ['U₀=','P发=','U送=','I线=','压降=','线损=','U受=','U用户=','P用户='])
      expect(values.some(row=>row.includes(fragment))).toBe(true);
    expect(values.some(label=>label.includes('拖动滑轨'))).toBe(false);
    expect(transformerDirectScalarGroups(valid,{width:phone.width,height:phone.height}).flatMap(g=>g.keys)).toEqual(['sourceU0','genPowerKw','lineResistanceR']);
    expect(emTransformerGridPlugin.getParamFields!(valid).find(f=>f.key==='stepUpRatioK1')).toMatchObject({min:5,max:40,step:5});
    const marks=transformerScene(validState,valid,layers,true).map(mark=>mark.primitive).filter(mark=>mark.kind==='text');
    const find=(prefix:string)=>marks.find(mark=>mark.kind==='text'&&mark.text.startsWith(prefix))!;
    const order=['恒送端功率','发电机','U₀=','升压变压器','U送=','输电线','压降=','受端','U受=','P用户=','功率分配','P发=','线损=','k=10 基准线损'];
    for(let i=1;i<order.length;i++)expect(find(order[i-1]!).y-find(order[i]!).y).toBeGreaterThanOrEqual(.70);
    expect(find('发电机').x).toBeGreaterThan(0);
    expect(find('功率分配').x).toBeLessThan(0);

    const invalid={...getPreset(4),sourceU0:100,stepUpRatioK1:5,genPowerKw:200,lineResistanceR:50},invalidState=createInitialState(invalid);
    const invalidValues=transformerScene(invalidState,invalid,layers,true).map(mark=>mark.primitive).filter(mark=>mark.kind==='text').map(mark=>mark.kind==='text'?mark.text:'').join('\n');
    expect(invalidValues).toContain('P请求=200.00 kW');
    expect(invalidValues).toContain('上限 5.00 kW');
    expect(invalidValues).toContain('U送=500 V');
    expect(invalidValues).not.toContain('I线=');
    expect(invalidValues).not.toContain('线损=');
    expect(invalidValues).not.toContain('P用户=');
    expect(invalidValues).not.toContain('η=');
  });
});
