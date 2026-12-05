import {describe,expect,it} from 'vitest';
import {angleRange,createInitialState,type EquilibriumParams} from './engine.js';
import {mechDynamicEquilibriumPlugin as plugin} from './plugin.js';
import {equilibriumPresets} from './presets.js';

const stock=equilibriumPresets.find(a=>a.id==='hemisphere-suspended-rope')!.params as EquilibriumParams;
const before=(p:EquilibriumParams)=>createInitialState(p);
const items=(p:EquilibriumParams)=>plugin.formatFormulas?.(before(p),p)??[];
const cap=(p:EquilibriumParams)=>items(p).find(i=>i.id==='eq-bound')?.latex;
describe('hemisphere signed geometry and classroom lower-bound distinction',()=>{
  it('shows h/R contact criterion, true legal minimum, and the excluded nonunique pole',()=>{
    expect(angleRange(stock.mode,stock)).toEqual([1,51]);
    const f=cap(stock)!;
    expect(f).toContain('R+h\\ge R\\sec\\theta');
    expect(f).toContain('T_{\\min}=7.3550\\,\\mathrm N');
    expect(f).toContain('\\theta\\to0^+');
    expect(f).toContain('T\\to7.3500\\,\\mathrm N');
    expect(f).toContain('\\theta=0^\\circ');
    expect(f).toContain('N+T=mg');
    expect(items(stock).find(i=>i.id==='eq-law')?.latex).toBe('\\begin{gathered}N=\\frac{mgR}{R+h}\\\\T=\\frac{mgL}{R+h}\\end{gathered}');
    const nearPole=before({...stock,sweepAngleDeg:0});
    expect(nearPole.activeAngleDeg).toBe(1);
    expect(nearPole.minPullForceN).toBe(7.35);
    expect(nearPole.force2.mag).toBeGreaterThan(nearPole.minPullForceN!);
  });
  it('uses the real h/R geometry at both extremes without changing the applicable solver',()=>{
    const tight={...stock,radiusM:1.5,anchorHeightM:.2},wide={...stock,radiusM:.5,anchorHeightM:1.2};
    expect(angleRange(stock.mode,tight)).toEqual([1,28]);
    expect(angleRange(stock.mode,wide)).toEqual([1,72]);
    expect(cap(tight)).toContain('T_{\\min}=2.3282\\,\\mathrm N');
    expect(cap(tight)).toContain('\\theta\\to0^+');
    expect(cap(tight)).toContain('T\\to2.3059\\,\\mathrm N');
    expect(cap(wide)).toContain('T_{\\min}=13.8365\\,\\mathrm N');
    expect(cap(wide)).toContain('\\theta\\to0^+');
    expect(cap(wide)).toContain('T\\to13.8353\\,\\mathrm N');
  });
  it('leaves all five other stock rows on their respective prior cap or no cap',()=>{
    for(const a of equilibriumPresets){
      if(a.id==='hemisphere-suspended-rope')continue;
      const p=a.params as EquilibriumParams,s=before(p);
      if(a.id==='similar-triangle-support'){
        expect(cap(p)).toBe('\\begin{aligned}\\theta&\\in[10^\\circ,75^\\circ]\\\\F_{\\min}&=3.46\\,\\mathrm N\\\\\\lim_{\\theta\\to0^+}F&=0\\\\&\\text{角域外}\\end{aligned}');
      }else expect(cap(p)).toBe(s.minPullForceN===undefined?undefined:'F_{2,\\min}='+s.minPullForceN.toFixed(2)+'\\,\\mathrm N');
    }
  });
});

describe('exact stock hemisphere worksheet',()=>{
  const canonical=()=>createInitialState(stock);
  const exportIR=(p:EquilibriumParams)=>plugin.exportDiagramIR!(canonical(),p,{monochrome:true,showForceLabels:true,showTrajectory:true,showVelocityVectors:true});
  it('relocates only the R and main T annotations while preserving all physical arrows and the basic sphere paths',()=>{
    const base=exportIR({...stock,autoSweep:false}),after=exportIR(stock);
    expect(base.width).toBe(after.width);expect(base.height).toBe(after.height);expect(base.viewBox).toEqual(after.viewBox);
    const arrows=(x:ReturnType<typeof exportIR>)=>x.primitives.flatMap(a=>a.kind==='arrow'?[[a.x1,a.y1,a.x2,a.y2]]:[]);
    expect(arrows(after)).toEqual(arrows(base));expect(arrows(after)).toHaveLength(6);
    expect(after.primitives.slice(0,6)).toEqual(base.primitives.slice(0,6));
    const afterR=after.primitives.find(x=>x.kind==='text'&&x.text==='R=1.0m');
    expect(afterR?.kind==='text'&&afterR.x).toBe(.37);
    const afterT=after.primitives.find(x=>x.kind==='mathLabel'&&x.text==='T=11.87N');
    expect(afterT?.kind==='mathLabel'&&afterT.align).toBe('end');
    expect(afterT?.kind==='mathLabel'&&afterT.x).toBeLessThan(-.1);
  });
  it('uses the exact existing 51 points per curve with opposite styles, plus two legend swatches',()=>{
    const base=exportIR({...stock,autoSweep:false}),after=exportIR(stock);
    const lines=base.primitives.flatMap(x=>x.kind==='line'&&!x.dashed&&x.x2-x.x1>.04&&x.x2-x.x1<.043?[x]:[]);
    expect(lines).toHaveLength(100);
    const paths=after.primitives.flatMap(x=>x.kind==='trajectory'?[x]:[]);
    expect(paths.map(x=>[x.points.length,!!x.dashed])).toEqual([[51,false],[51,true]]);
    paths.forEach((x,i)=>{
      const l=lines.slice(i*50,(i+1)*50);
      expect(x.points).toEqual([{x:l[0]!.x1,y:l[0]!.y1},...l.map(t=>({x:t.x2,y:t.y2}))]);
    });
    expect(after.primitives.filter(x=>x.kind==='line'&&(x.strokeWidth===1.2||x.strokeWidth===1.35))).toHaveLength(2);
  });
});
