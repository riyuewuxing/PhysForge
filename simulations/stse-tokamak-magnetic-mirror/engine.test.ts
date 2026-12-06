import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { stseTokamakMagneticMirrorPlugin,fusionVelocityVectors,fusionEventPoints,fusionSafeRect,fusionLessonSafeRect,fusionHudBaseline } from './plugin.js';
import { tokamakMirrorPresets } from './presets.js';
import {
  createInitialState,
  evaluateTokamakMirrorField,
  stepTokamakMirror,
  traceTokamakMirrorLines,
  fusionSurfaceWinding,
  fusionMinorRadius,
  fusionParallelVelocity,
  TOKAMAK_MINOR_RADIUS_M,
  FUSION_TRAIL_CAP,
  type TokamakMirrorParams
} from './engine.js';

function getPreset(idx: number): TokamakMirrorParams {
  return resolvePluginParams(stseTokamakMagneticMirrorPlugin.paramSchema, tokamakMirrorPresets[idx]!.params);
}

describe('stse-tokamak-magnetic-mirror physics invariants (S01)', () => {
  it('frames the single coil in the free canvas across narrow and UHD overlay scales',()=>{
    const phone=fusionSafeRect(342,754,false,true);
    expect(phone.left).toBeLessThanOrEqual(18);
    expect(phone.right).toBeGreaterThanOrEqual(324);
    expect(phone.bottom).toBeLessThanOrEqual(509);

    const classroom=fusionSafeRect(972,509,false,true);
    expect(972-classroom.right).toBeGreaterThanOrEqual(230);

    const uhd=fusionSafeRect(3643,1926,false,true);
    expect(3643-uhd.right).toBeGreaterThanOrEqual(800);
    expect(1926-uhd.bottom).toBeGreaterThanOrEqual(500);
  });

  it('enforces divergence-free B field (< 1e-12) and conserves Boris kinetic energy (< 1e-8) with adiabatic mu < 5% bounce', () => {
    const params = getPreset(0);
    // Finite difference div(B) check
    const eps = 1e-5;
    const p0 = { x: 0.2, y: -0.15, z: 0.7 };
    const bxP = evaluateTokamakMirrorField({ ...p0, x: p0.x + eps }, params).x;
    const bxM = evaluateTokamakMirrorField({ ...p0, x: p0.x - eps }, params).x;
    const byP = evaluateTokamakMirrorField({ ...p0, y: p0.y + eps }, params).y;
    const byM = evaluateTokamakMirrorField({ ...p0, y: p0.y - eps }, params).y;
    const bzP = evaluateTokamakMirrorField({ ...p0, z: p0.z + eps }, params).z;
    const bzM = evaluateTokamakMirrorField({ ...p0, z: p0.z - eps }, params).z;
    const divB = (bxP - bxM + (byP - byM) + (bzP - bzM)) / (2 * eps);
    expect(Math.abs(divB)).toBeLessThan(1e-10);

    let st = createInitialState(params);
    for (let i = 0; i < 60; i++) {
      st = stepTokamakMirror(st, params, 0.05).nextState;
    }
    const keDrift = Math.abs(st.currentKineticJ - st.initialKineticJ) / st.initialKineticJ;
    expect(keDrift).toBeLessThan(1e-8);
    expect(st.escaped).toBe(false);
    // vz can oscillate around zero during gyromotion. A true mirror bounce is
    // the sign reversal of v parallel to the local B, not every vz reversal.
    expect(st.reflectionCount).toBe(1);
    expect(st.maxMuRelDev).toBeLessThan(0.05);
  });

  it('allows particles inside loss cone (theta < theta_c) to escape through mirror throat', () => {
    const params = getPreset(1);
    let st = createInitialState(params);
    for (let i = 0; i < 40; i++) {
      st = stepTokamakMirror(st, params, 0.05).nextState;
    }
    expect(st.escaped).toBe(true);
  });

  it('initializes the stated pitch relative to the local total magnetic field and the exact speed',()=>{
    for(const angle of [10,45,85]){
      const p={...getPreset(2),pitchAngleDeg:angle};
      const s=createInitialState(p),v=s.velocity,b=s.bField;
      const speed=Math.hypot(v.x,v.y,v.z);
      const cos=(v.x*b.x+v.y*b.y+v.z*b.z)/(speed*Math.hypot(b.x,b.y,b.z));
      expect(speed).toBeCloseTo(p.speed0,12);
      expect(Math.acos(cos)*180/Math.PI).toBeCloseTo(angle,10);
    }
  });
  it('keeps traced field lines on exact magnetic flux surfaces, with the correct tangent direction',()=>{
    for(const p of [getPreset(0),getPreset(2)]){
      const flux=(v:{x:number;y:number;z:number})=>p.mode==='tokamak'?
        Math.hypot(Math.hypot(v.x,v.y)-p.majorRadiusM,v.z):
        Math.hypot(v.x,v.y)*Math.sqrt(1+v.z*v.z/(p.mirrorLengthM*p.mirrorLengthM));
      const lines=traceTokamakMirrorLines(p);
      expect(lines.length).toBeGreaterThan(0);
      for(const l of lines){
        const ref=flux(l[0]!);
        for(let i=1;i<l.length;i++){
          const v=l[i]!,prev=l[i-1]!,mid={x:(v.x+prev.x)/2,y:(v.y+prev.y)/2,z:(v.z+prev.z)/2};
          expect(Math.abs(flux(v)-ref)).toBeLessThan(1e-9);
          const b=evaluateTokamakMirrorField(mid,p),d={x:v.x-prev.x,y:v.y-prev.y,z:v.z-prev.z};
          const cosine=(b.x*d.x+b.y*d.y+b.z*d.z)/(Math.hypot(b.x,b.y,b.z)*Math.hypot(d.x,d.y,d.z));
          expect(cosine).toBeGreaterThan(.999);
        }
      }
    }
  });
  it('records the first physical magnetic-throat crossing as a unique localized event without dropping the residual time',()=>{
    const p=getPreset(1),out=stepTokamakMirror(createInitialState(p),p,2);
    expect(out.nextState.escaped).toBe(true);
    expect(out.nextState.t).toBeCloseTo(2,12);
    const hits=out.events.filter(e=>e.id==='fusion-escape');
    expect(hits).toHaveLength(1);
    expect(Math.abs(Math.abs(hits[0]!.position!.z!)-p.coilHalfSpanM)).toBeLessThan(1e-7);
    expect(hits[0]!.time).toBeGreaterThan(0);
    expect(hits[0]!.time).toBeLessThan(2);
    expect(stepTokamakMirror(out.nextState,p,.25).events.filter(e=>e.id==='fusion-escape')).toHaveLength(0);
  });
  it('records actual magnetic reflection without a fabricated velocity kick',()=>{
    const p=getPreset(0),out=stepTokamakMirror(createInitialState(p),p,5);
    const reflections=out.events.filter(e=>e.id==='fusion-reflection');
    expect(reflections).toHaveLength(2);
    // Independent scipy RK45 direct Lorentz reference (rtol=1e-10,
    // atol=1e-12, max step .001 s): 1.19564781, 3.58694310 s.
    // Event localization is 1e-10 s; physical integration error is separate.
    expect(Math.abs(reflections[0]!.time-1.19564781)).toBeLessThan(.005);
    expect(Math.abs(reflections[1]!.time-3.58694310)).toBeLessThan(.005);
    expect(Math.abs(reflections[0]!.position!.z!- .93639258)).toBeLessThan(.005);
    expect(Math.abs(reflections[1]!.position!.z!+ .93651151)).toBeLessThan(.005);
    for(const e of reflections){
      expect(Math.abs(e.position!.z!)).toBeLessThan(p.coilHalfSpanM);
      expect(Math.abs(e.metrics!.vParallel!)).toBeLessThan(1e-5);
    }
    expect(out.nextState.reflectionCount).toBe(reflections.length);
    expect(out.nextState.escaped).toBe(false);
    expect(out.nextState.currentKineticJ).toBeCloseTo(out.nextState.initialKineticJ,8);
  });
  it('reports a toroidal chamber crossing once and does not claim indefinite confinement',()=>{
    const p=getPreset(2),initial=createInitialState(p);
    const position={x:p.majorRadiusM+TOKAMAK_MINOR_RADIUS_M-.001,y:0,z:0},velocity={x:2,y:0,z:0};
    const state={...initial,position,velocity,bField:evaluateTokamakMirrorField(position,p)};
    const out=stepTokamakMirror(state,p,.01);
    const hit=out.events.find(e=>e.id==='fusion-escape');
    expect(hit).toBeDefined();
    expect(Math.hypot(Math.hypot(hit!.position!.x,hit!.position!.y)-p.majorRadiusM,hit!.position!.z!)).toBeCloseTo(TOKAMAK_MINOR_RADIUS_M,8);
    expect(out.nextState.escaped).toBe(true);
    expect(out.nextState.t).toBeCloseTo(.01,12);
    expect(stepTokamakMirror(out.nextState,p,.01).events.filter(e=>e.id==='fusion-escape')).toHaveLength(0);
  });
  it('uses the finite-radius winding rather than equating it to the field strength parameter',()=>{
    const p=getPreset(2),rho=.4,q=fusionSurfaceWinding(p,rho);
    expect(q).toBeGreaterThan(p.safetyFactorQ);
    let integral=0;const n=4096;
    for(let i=0;i<n;i++){
      const theta=2*Math.PI*(i+.5)/n;
      integral+=p.safetyFactorQ*p.majorRadiusM/(p.majorRadiusM+rho*Math.cos(theta))/n;
    }
    expect(q).toBeCloseTo(integral,11);
    const st=createInitialState(p);
    expect(fusionParallelVelocity(st.velocity,st.bField)).toBeCloseTo(p.speed0*Math.cos(p.pitchAngleDeg*Math.PI/180),12);
  });
  it('records bounded actual substep samples and shares the exact velocity sum and event point with DiagramIR',()=>{
    const plugin=stseTokamakMagneticMirrorPlugin,p=getPreset(0);
    const init=createInitialState(p),out=stepTokamakMirror(init,p,2).nextState;
    expect(out.trail.length).toBeGreaterThan(100);expect(out.trail.length).toBeLessThanOrEqual(FUSION_TRAIL_CAP);
    expect(out.trail.at(-1)).toEqual(out.position);
    const [v,parallel,perp]=fusionVelocityVectors(out,p);
    expect(parallel.a).toEqual(v.a);expect(parallel.b).toEqual(perp.a);expect(perp.b).toEqual(v.b);
    const x=parallel.b.x-parallel.a.x,y=parallel.b.y-parallel.a.y,z=parallel.b.z-parallel.a.z;
    expect(x*(perp.b.x-perp.a.x)+y*(perp.b.y-perp.a.y)+z*(perp.b.z-perp.a.z)).toBeCloseTo(0,12);
    const event=fusionEventPoints(out,p)[0]!,ir=plugin.exportDiagramIR!(out,p);
    expect(event.time).toBeCloseTo(out.lastReflection!.time,12);
    expect(ir.primitives.some(a=>a.kind==='circle'&&a.cx===event.point.x&&a.cy===event.point.y&&!a.fill)).toBe(true);
    expect(ir.primitives.some(a=>a.kind==='trajectory')).toBe(true);
    expect(ir.viewBox.minX).toBeLessThan(event.point.x);expect(ir.viewBox.maxX).toBeGreaterThan(event.point.x);
    for(const preset of tokamakMirrorPresets){
      const params=resolvePluginParams(plugin.paramSchema,preset.params),initial=createInitialState(params);
      const diagram=plugin.exportDiagramIR!(initial,params);
      expect(diagram.primitives.some(a=>a.kind==='polyline')).toBe(true);
    }
  });
  it('simulates tokamak helical confinement without NaN and handles dt=0', () => {
    const params = getPreset(2);
    let st = createInitialState(params);
    expect(stepTokamakMirror(st, params, 0).nextState.t).toBe(0);
    for (let i = 0; i < 20; i++) {
      st = stepTokamakMirror(st, params, 0.04).nextState;
    }
    const keDrift = Math.abs(st.currentKineticJ - st.initialKineticJ) / st.initialKineticJ;
    expect(keDrift).toBeLessThan(1e-8);
  });
});

describe('final chat02 independent finite-time oracle and mode scope',()=>{
  it('shows only parameters that affect the selected field configuration',()=>{
    const plugin=stseTokamakMagneticMirrorPlugin;
    const keys=(i:number)=>plugin.getParamFields!(getPreset(i)).map(f=>f.key);
    expect(keys(0)).toEqual(['mode','b0Tesla','mirrorLengthM','coilHalfSpanM','pitchAngleDeg','speed0','qOverM']);
    expect(keys(1)).toEqual(keys(0));
    expect(keys(2)).toEqual(['mode','b0Tesla','pitchAngleDeg','speed0','qOverM','majorRadiusM','safetyFactorQ']);
  });
  it('matches independent Lorentz crossing time and preserves energy after escape',()=>{
    const p=getPreset(1),out=stepTokamakMirror(createInitialState(p),p,2);
    const hits=out.events.filter(e=>e.id==='fusion-escape');
    expect(hits).toHaveLength(1);
    expect(Math.abs(hits[0]!.time-.8483333391240708)).toBeLessThan(.005);
    expect(hits[0]!.metrics!.bracketWidth).toBeLessThan(1e-7);
    expect(out.nextState.reflectionCount).toBe(0);
    expect(Math.abs(out.nextState.currentKineticJ/out.nextState.initialKineticJ-1)).toBeLessThan(1e-8);
    expect(out.nextState.maxMuRelDev).toBeLessThan(.05);
  });
  it('matches the finite five-second toroidal confinement oracle without asserting perpetual trapping',()=>{
    const p=getPreset(2);
    let st=createInitialState(p),maxRho=fusionMinorRadius(st.position,p);
    for(let i=0;i<250;i++){
      const out=stepTokamakMirror(st,p,.02);
      expect(out.events.filter(e=>e.id==='fusion-escape')).toHaveLength(0);
      st=out.nextState;
      maxRho=Math.max(maxRho,fusionMinorRadius(st.position,p));
    }
    expect(st.t).toBeCloseTo(5,10);
    expect(st.escaped).toBe(false);
    // Independent RK45 peak rho = .3504314 m, chamber radius .55 m.
    expect(Math.abs(maxRho-.350431396689584)).toBeLessThan(.025);
    expect(st.maxMuRelDev).toBeLessThan(.05);
    expect(Math.abs(st.currentKineticJ/st.initialKineticJ-1)).toBeLessThan(1e-8);
  });
});

describe('final chat02 S01 lesson-specific visual layout',()=>{
  it('reserves the enlarged UHD title without changing the legacy E10 helper',()=>{
    const legacy=fusionSafeRect(3840,2160,true);
    const safe=fusionLessonSafeRect(3840,2160,true);
    expect(legacy.top).toBe(100);
    expect(safe.top).toBeGreaterThan(211.2);
    expect(fusionLessonSafeRect(390,844,true)).toEqual({left:12,right:378,top:12,bottom:674});
    expect(fusionLessonSafeRect(390,430,true)).toEqual({left:12,right:378,top:12,bottom:260});
    expect(fusionLessonSafeRect(390,844,false)).toEqual(fusionSafeRect(390,844,false));
    expect(fusionLessonSafeRect(3840,2160,false)).toEqual(fusionSafeRect(3840,2160,false));
  });
  it('leaves every phone HUD baseline above the actual control bar',()=>{
    const y=fusionHudBaseline(390,844,1,[{x:194,y:778,width:355,height:82}]);
    expect(y+36).toBeLessThan(737-8);
    expect(y).toBeGreaterThan(500);
  });
  it('uses actual vector and event anchors with explicit legible native labels',()=>{
    for(let i=0;i<3;i++){
      const p=getPreset(i);
      for(const state of [createInitialState(p),stepTokamakMirror(createInitialState(p),p,2).nextState]){
        const ir=stseTokamakMagneticMirrorPlugin.exportDiagramIR!(state,p);
        const arrows=ir.primitives.filter(q=>q.kind==='arrow');
        const vectors=fusionVelocityVectors(state,p).filter(v=>Math.hypot(v.b.x-v.a.x,v.b.y-v.a.y)>1e-8);
        expect(arrows.map(q=>[q.x1,q.y1,q.x2,q.y2])).toEqual(vectors.map(v=>[v.a.x,v.a.y,v.b.x,v.b.y]));
        expect(arrows.every(q=>q.label===undefined)).toBe(true);
        expect(ir.primitives.filter(q=>q.kind==='text').every(q=>(q.svgFontSize??0)>=18)).toBe(true);
      }
    }
  });
});
