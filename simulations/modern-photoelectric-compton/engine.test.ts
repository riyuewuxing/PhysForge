import { createWorldMapper, resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { comptonMomentumVectors, modernPhotoelectricComptonPlugin } from './plugin.js';
import { photoelectricComptonPresets } from './presets.js';
import {photoelectricCurves,quantumGeometry,IV_PLOT,EK_PLOT,graphX,graphY} from './sceneGeometry.js';
import {
  E_CHARGE,
  H_PLANCK,
  computePhotocurrentMa,
  computeObservables,
  HC_EV_NM,
  C_LIGHT,
  M_ELECTRON,
  COMPTON_WAVELENGTH_NM,
  createInitialState,
  solveComptonScattering,
  solvePhotoelectric,
  stepPhotoelectricCompton,
  type PhotoelectricComptonParams
} from './engine.js';

function getPreset(idx: number): PhotoelectricComptonParams {
  return resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema, photoelectricComptonPresets[idx]!.params);
}

describe('modern-photoelectric-compton physics invariants (N01)', () => {
  it('keeps the two photoelectric graph captions on separate responsive rows', () => {
    const p=getPreset(0),s=createInitialState(p),marks=quantumGeometry(s,p).marks;
    const caption=(text:string)=>{
      const primitive=marks.find(({primitive})=>primitive.kind==='text'&&primitive.text===text)?.primitive;
      if(primitive?.kind!=='text')throw Error('missing physical graph caption: '+text);
      return primitive;
    };
    const topCaption=caption('U_AK（V） · 实点为当前值');
    const lowerTitle=caption('最大初动能–频率（纵轴 eV）');
    for(const [width,height,dpr] of [[342,756,2],[972,509,1],[1822,963,1]] as const){
      const viewport:Viewport={width,height,dpr,scale:1,offsetX:0,offsetY:0},mapper=createWorldMapper(viewport);
      const upper=mapper.toScreen(topCaption.x,topCaption.y),lower=mapper.toScreen(lowerTitle.x,lowerTitle.y);
      expect(lower.y-upper.y,`${width}x${height}: graph caption row clearance`).toBeGreaterThanOrEqual(14);
      const lowerAxis=mapper.toScreen(EK_PLOT.x,EK_PLOT.y-.10),bottomCaption=mapper.toScreen(EK_PLOT.x,-1.98);
      expect(bottomCaption.y-lowerAxis.y,`${width}x${height}: lower x-axis label clearance`).toBeGreaterThanOrEqual(14);
    }
  });

  it('distinguishes applied voltage from stopping voltage and uses the correct threshold formula', () => {
    const p = {...getPreset(0), wavelengthNm:400, anodeVoltageV:0};
    const s = createInitialState(p);
    expect(s.photoelectric.stoppingVoltageV).toBeCloseTo(0.7396, 3);
    expect(modernPhotoelectricComptonPlugin.getControlHandles?.(s,p)[0]?.label).toBe('U_AK=0.0 V');
    expect(computePhotocurrentMa(-s.photoelectric.stoppingVoltageV,s.photoelectric,p.intensityRel)).toBe(0);
    const below = getPreset(1);
    const st = createInitialState(below);
    const formula = modernPhotoelectricComptonPlugin.formatFormulas?.(st,below)[0];
    expect(formula?.latex).toContain('I=0');
    expect(formula?.latex).not.toContain('U_c');
    expect(formula?.substitutedLatex).not.toContain('U_c');
  });
  it('reports the same saturation asymptote as the plotted response; intensity does not move the stopping point', () => {
    const a = solvePhotoelectric({...getPreset(0), intensityRel:1});
    const b = solvePhotoelectric({...getPreset(0), intensityRel:3});
    expect(computePhotocurrentMa(100,a,1)).toBeCloseTo(a.saturationCurrentMa,10);
    expect(b.saturationCurrentMa/a.saturationCurrentMa).toBeCloseTo(3,10);
    expect(b.stoppingVoltageV).toBe(a.stoppingVoltageV);
  });
  it('uses signed, common-scale momentum vectors in the diagram and keeps Compton axes out of the I–U plot', () => {
    for (const angle of [10,30,90,135,180]) {
      const p = {...getPreset(2), scatterAngleDeg:angle};
      const s = createInitialState(p);
      const v = comptonMomentumVectors(s.compton,angle);
      expect(v.recoil.y).toBeLessThanOrEqual(1e-12);
      expect(v.scattered.y+v.recoil.y).toBeCloseTo(0,9);
      expect(v.scattered.x+v.recoil.x).toBeCloseTo(v.incident.x,9);
      const handle = modernPhotoelectricComptonPlugin.getControlHandles?.(s,p)[0];
      expect(handle?.position.x).toBeCloseTo(-0.8+v.scattered.x,12);
      expect(handle?.position.y).toBeCloseTo(v.scattered.y,12);
      expect(handle?.onDrag({x:-0.8,y:1}).scatterAngleDeg).toBe(90);
      const ir = modernPhotoelectricComptonPlugin.exportDiagramIR?.(s,p);
      const arrows = ir?.primitives.filter(q=>q.kind==='arrow') ?? [];
      expect(arrows).toHaveLength(3);
      expect(arrows[2]?.y2).toBeCloseTo(v.recoil.y,12);
      expect(arrows[2]?.x2).toBeCloseTo(-.8+v.recoil.x,12);
      expect(arrows.find(q=>q.label==='U_AK (V)')).toBeUndefined();
    }
  });

  it('matches cutoff frequency ν0 = W0/h and Einstein stopping voltage e*Uc = hν - W0 within < 1e-10', () => {
    for (const metal of ['Cs', 'Na', 'Zn', 'Pt'] as const) {
      const params: PhotoelectricComptonParams = { ...getPreset(0), cathodeMetal: metal, wavelengthNm: 200 };
      const sol = solvePhotoelectric(params);
      expect(Math.abs(sol.cutoffFreqHz - (sol.workFunctionEv * E_CHARGE) / H_PLANCK) / sol.cutoffFreqHz).toBeLessThan(
        1e-12
      );
      expect(sol.thresholdPassed).toBe(true);
      expect(Math.abs(sol.photonEnergyEv - sol.workFunctionEv - sol.stoppingVoltageV)).toBeLessThan(1e-10);
      expect(computePhotocurrentMa(-sol.stoppingVoltageV, sol, params.intensityRel)).toBe(0);
    }
  });

  it('closes Compton relativistic energy and 2D momentum triangle within < 1e-10 across angles', () => {
    for (const lam of [0.05, 0.071]) {
      for (const deg of [30, 90, 135, 180]) {
        const c = solveComptonScattering(lam, deg);
        expect(c.pxResidualRel).toBeLessThan(1e-10);
        expect(c.pyResidualRel).toBeLessThan(1e-10);
        expect(c.energyResidualRel).toBeLessThan(1e-10);
      }
    }
  });

  it('produces zero photocurrent below threshold and handles dt=0 cleanly', () => {
    const p = getPreset(1);
    const st = createInitialState(p);
    expect(st.photoelectric.thresholdPassed).toBe(false);
    expect(st.photoelectric.currentMa).toBe(0);
    const same = stepPhotoelectricCompton(st, p, 0).nextState;
    expect(same.t).toBe(0);
  });
});

describe('H46 F03 independent photon/photocurrent and recoil boundary regressions',()=>{
  it('has a legal shutter-closed setting with identically zero photocurrent, not a hidden minimum flux',()=>{
    const p={...getPreset(0),intensityRel:0};
    const resolved=resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,p);
    expect(resolved.intensityRel).toBe(0);
    const s=solvePhotoelectric(p);
    expect(s.thresholdPassed).toBe(true); // energetically permitted, not observed
    expect(s.saturationCurrentMa).toBe(0);
    expect(s.currentMa).toBe(0);
    expect(computePhotocurrentMa(6,s,0)).toBe(0);
  });
  it('does not report a stopping-voltage measurement below threshold or in darkness',()=>{
    for(const p of [getPreset(1),{...getPreset(0),intensityRel:0}]){
      const s=createInitialState(p),o=computeObservables(s);
      expect(o).not.toHaveProperty('stoppingVoltageV');
      expect(o.currentMa).toBe(0);
    }
  });
  it('keeps the exact threshold distinct from positive escape energy without floating-point leakage',()=>{
    const p={...getPreset(0),cathodeMetal:'custom' as const,customWorkFunctionEv:HC_EV_NM/405,wavelengthNm:405,anodeVoltageV:6};
    const s=solvePhotoelectric(p);
    expect(s.thresholdPassed).toBe(false);
    expect(s.currentMa).toBe(0);
    expect(s.maxKineticEv).toBe(0);
  });
  it('retains the physically positive forward-angle wavelength shift even when 1-cos(theta) loses precision',()=>{
    for(const deg of [1e-6,1e-5,1e-4]){
      const theta=deg*Math.PI/180,lam=.2,c=solveComptonScattering(lam,deg);
      const want=2*COMPTON_WAVELENGTH_NM*Math.sin(theta/2)**2;
      expect(c.deltaLambdaNm).toBeGreaterThan(0);
      expect(c.deltaLambdaNm/want).toBeCloseTo(1,12);
      expect(c.electronKineticKev).toBeGreaterThan(0);
      const K=HC_EV_NM/1000*want/(lam*(lam+want));
      expect(c.electronKineticKev/K).toBeCloseTo(1,11);
      expect(c.pElectron).toBeGreaterThan(0);
      expect(c.pElectron*c.pElectron*C_LIGHT*C_LIGHT/(K*E_CHARGE*1000*(K*E_CHARGE*1000+2*M_ELECTRON*C_LIGHT*C_LIGHT))).toBeCloseTo(1,10);
      expect(c.pyResidualRel).toBeLessThan(1e-12);
      expect(c.pxResidualRel).toBeLessThan(1e-12);
    }
  });
  it('allows forward scattering and does not assign an angle to an exactly zero recoil momentum',()=>{
    const p={...getPreset(2),scatterAngleDeg:0};
    expect(resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,p).scatterAngleDeg).toBe(0);
    const s=createInitialState(p);
    expect(s.compton.deltaLambdaNm).toBe(0);
    expect(s.compton.electronKineticKev).toBe(0);
    expect(s.compton.pElectron).toBe(0);
    expect(computeObservables(s)).not.toHaveProperty('recoilAngleDeg');
  });
  it('does not mix unrelated experiment readings or advance a fabricated physical time',()=>{
    for(const p of [getPreset(0),getPreset(2)]){
      const s=createInitialState(p),step=stepPhotoelectricCompton(s,p,1);
      expect(step.nextState.t).toBe(0);
      expect(step.advancedTime).toBe(0);
      const o=computeObservables(s);
      if(p.mode==='photoelectric')expect(o).not.toHaveProperty('deltaLambdaPm');
      else expect(o).not.toHaveProperty('photonEnergyEv');
    }
  });
});

describe('F03 common geometry and physically distinct reference contracts',()=>{
  it('contains the exact I–U stopping and current points and the true h/e frequency-energy slope',()=>{
    const p={...getPreset(0),cathodeMetal:'custom' as const,customWorkFunctionEv:1,wavelengthNm:200,intensityRel:3,anodeVoltageV:-7,freezeRefEnabled:true,refWavelengthNm:200,refIntensityRel:1};
    const s=createInitialState(p),q=photoelectricCurves(s,p);
    expect(s.photoelectric.stoppingVoltageV).toBeGreaterThan(5);
    expect(-s.photoelectric.stoppingVoltageV).toBeGreaterThan(IV_PLOT.uMin);
    expect(q.live.find(v=>v.voltageV===-s.photoelectric.stoppingVoltageV)?.currentMa).toBe(0);
    expect(q.live.find(v=>v.voltageV===p.anodeVoltageV)?.currentMa).toBe(s.photoelectric.currentMa);
    expect(q.referenceSolution!.stoppingVoltageV).toBe(s.photoelectric.stoppingVoltageV);
    expect(q.referenceSolution!.saturationCurrentMa*3).toBeCloseTo(s.photoelectric.saturationCurrentMa,12);
    const a=q.energyLine[0]!,b=q.energyLine[1]!;
    expect(a.frequency14*1e14).toBeCloseTo(s.photoelectric.cutoffFreqHz,-1);
    expect(a.kineticEv).toBe(0);
    expect((b.kineticEv-a.kineticEv)/((b.frequency14-a.frequency14)*1e14)/(H_PLANCK/E_CHARGE)).toBeCloseTo(1,12);
    const ir=modernPhotoelectricComptonPlugin.exportDiagramIR!(s,p);
    const physical=(q:import('@physforge/sim-sdk').DiagramPrimitive)=>{if(q.kind==='text')return null;if(q.kind==='arrow'){const {label,...v}=q;return v;}if(q.kind==='line'){const {strokeWidth,...v}=q;return v;}if(q.kind==='trajectory'){const {strokeWidth,...v}=q;return {...v,kind:'polyline'};}if(q.kind==='rect'){const {hatch,...v}=q;return v;}return q;};
    expect(ir.primitives.map(physical).filter(Boolean)).toEqual(quantumGeometry(s,p).marks.map(m=>physical(m.primitive)).filter(Boolean));
    expect(ir.primitives.some(v=>v.kind==='circle'&&v.cx===graphX(p.anodeVoltageV)&&v.cy===graphY(s.photoelectric.currentMa))).toBe(true);
    expect(ir.primitives.some(v=>v.kind==='text'&&v.text.includes('最大初动能–频率'))).toBe(true);
  });
  it('omits false stop and recoil arrows in dark and exactly-forward scenes; layers and parameters remain mode scoped',()=>{
    const dark={...getPreset(0),intensityRel:0,freezeRefEnabled:false},sd=createInitialState(dark),gd=quantumGeometry(sd,dark);
    expect(gd.marks.some(m=>m.tone==='electron')).toBe(false);
    expect(gd.marks.some(m=>m.primitive.kind==='text'&&m.primitive.text==='−Uc')).toBe(false);
    const p={...getPreset(2),scatterAngleDeg:0},s=createInitialState(p),ir=modernPhotoelectricComptonPlugin.exportDiagramIR!(s,p);
    expect(ir.primitives.filter(q=>q.kind==='arrow')).toHaveLength(2);
    expect(ir.primitives.some(q=>q.kind==='arrow'&&q.label==='pe')).toBe(false);
    expect(modernPhotoelectricComptonPlugin.getParamFields!(p).map(f=>f.key)).toEqual(['mode','xrayWavelengthNm','scatterAngleDeg']);
    expect(modernPhotoelectricComptonPlugin.getParamFields!(dark).map(f=>f.key)).not.toContain('refWavelengthNm');
  });
  it('closes stable independent mass shell and momentum from zero through backscatter at short wavelengths',()=>{
    for(const lam of [.01,.071,.2])for(const angle of [0,1e-6,10,45,90,135,180]){
      const c=solveComptonScattering(lam,angle);
      expect(c.energyResidualRel).toBeLessThan(1e-12);
      expect(c.massShellResidualRel).toBeLessThan(1e-12);
      expect(Math.hypot(c.pxResidualRel,c.pyResidualRel)).toBeLessThan(1e-12);
      expect(Math.hypot(c.pElectronX,c.pElectronY)/c.pIncident).toBeCloseTo(c.pElectron/c.pIncident,12);
      if(angle===0)expect(c.recoilAngleDefined).toBe(false);
      else expect(c.recoilAngleDefined).toBe(true);
    }
  });
});
