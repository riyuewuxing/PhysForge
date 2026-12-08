import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { wave2dRippleFdtdPlugin } from './plugin.js';
import { waveFdtdPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  rippleGeometry,
  stepWaveFdtd,
  DX,
  WALL_I,
  SOURCE_I
} from './engine.js';
import { gridX, gridY, rippleScene } from './diagram.js';

function getPreset(id: string) {
  const preset=waveFdtdPresets.find(row=>row.id===id);
  if(!preset)throw new Error('missing W02 preset '+id);
  return resolvePluginParams(wave2dRippleFdtdPlugin.paramSchema,preset.params);
}

describe('W02 direct input contract',()=>{
  it('keeps nonspatial source values local and exposes refractive index only in the refraction mode',()=>{
    const p=getPreset('fdtd-double-slit-interference');
    const source=wave2dRippleFdtdPlugin.getDirectScalarGroups!(p);
    expect(source).toHaveLength(1);
    expect(source[0]).toMatchObject({
      id:'wave-source',keys:['wavelengthCells','waveSpeed','amplitude'],requiredLayer:'waveField'
    });
    expect(source[0]!.position.x).toBeCloseTo(gridX(SOURCE_I)-.95,12);
    const refracting={...getPreset('fdtd-refraction-snell')};
    const groups=wave2dRippleFdtdPlugin.getDirectScalarGroups!(refracting);
    expect(groups.find(group=>group.id==='refraction-medium')).toMatchObject({
      keys:['refractiveIndexN'],requiredLayer:'waveField'
    });
    expect(groups.flatMap(group=>group.keys)).not.toContain('centerScreenIntensity');
  });

  it('drags the actual double-slit center-spacing segment and opening edge with exact grid quantization',()=>{
    const p=getPreset('fdtd-double-slit-interference'),s=createInitialState(p);
    const handles=wave2dRippleFdtdPlugin.getControlHandles!(s,p);
    const separation=handles.find(handle=>handle.id==='slit-sep')!;
    const width=handles.find(handle=>handle.id==='slit-width')!;
    const a=s.geometry.apertures[0]!,b=s.geometry.apertures[1]!;
    const midpoint=(gridY(a.centerJ)+gridY(b.centerJ))/2;
    expect(separation.position.x).toBeCloseTo(gridX(WALL_I)-.5,12);
    expect(separation.hitSegment?.from.y).toBeCloseTo(gridY(a.centerJ),12);
    expect(separation.hitSegment?.to.y).toBeCloseTo(gridY(b.centerJ),12);
    expect(width.position.y).toBeCloseTo(gridY(a.firstJ)+DX/2,12);
    const desiredSeparation=36;
    const separationChange=separation.onDrag({
      x:separation.position.x,y:midpoint+desiredSeparation*DX/2
    }).slitSepCells;
    if(typeof separationChange!=='number')throw new Error('separation drag did not return a number');
    expect(separationChange).toBe(desiredSeparation);
    const afterSeparation={...p,slitSepCells:separationChange};
    expect(rippleGeometry(afterSeparation)).toMatchObject({valid:true,separationCells:36});
    const desiredWidth=8;
    const widthChange=width.onDrag({
      x:width.position.x,y:gridY(a.centerJ)+desiredWidth*DX/2
    }).slitWidthCells;
    if(typeof widthChange!=='number')throw new Error('slit-width drag did not return a number');
    expect(widthChange).toBe(desiredWidth);
    expect(rippleGeometry({...p,slitWidthCells:widthChange})).toMatchObject({valid:true,widthCells:8,separationCells:30});
  });

  it('maps the single opening and odd-width obstacle edges to their exact integer-grid parameters',()=>{
    const single=getPreset('fdtd-single-slit-diffraction'),singleState=createInitialState(single);
    const opening=wave2dRippleFdtdPlugin.getControlHandles!(singleState,single).find(handle=>handle.id==='slit-width')!;
    const aperture=singleState.geometry.apertures[0]!,singleTarget=10;
    const singleWidth=opening.onDrag({
      x:opening.position.x,y:gridY(aperture.centerJ)+singleTarget*DX/2
    }).slitWidthCells;
    if(typeof singleWidth!=='number')throw new Error('single-slit drag did not return a number');
    expect(rippleGeometry({...single,slitWidthCells:singleWidth})).toMatchObject({valid:true,widthCells:10});

    const obstacle=getPreset('fdtd-obstacle-shadow-bend'),obstacleState=createInitialState(obstacle);
    const handle=wave2dRippleFdtdPlugin.getControlHandles!(obstacleState,obstacle).find(handle=>handle.id==='obstacle-half-width')!;
    const run=obstacleState.geometry.blockedRuns[0]!,centerY=(gridY(run.firstJ)+gridY(run.lastJ))/2,halfWidth=8;
    expect(handle.position.y).toBeCloseTo(gridY(run.firstJ)+DX/2,12);
    const half=handle.onDrag({
      x:handle.position.x,y:centerY+(halfWidth+.5)*DX
    }).slitWidthCells;
    if(typeof half!=='number')throw new Error('obstacle drag did not return a number');
    expect(half).toBe(8);
    expect(rippleGeometry({...obstacle,slitWidthCells:half})).toMatchObject({valid:true,widthCells:17});
  });

  it('does not expose moving-state or invalid-geometry handles, and rejects non-grid slit requests without a fabricated solve',()=>{
    const p=getPreset('fdtd-double-slit-interference'),s=createInitialState(p);
    const moving=stepWaveFdtd(s,p,.001).nextState;
    expect(wave2dRippleFdtdPlugin.getControlHandles!(moving,p)).toEqual([]);
    const fractional={...p,slitWidthCells:4.5};
    const geometry=rippleGeometry(fractional);
    expect(geometry.valid).toBe(false);
    expect(geometry.apertures).toEqual([]);
    const initial=createInitialState(fractional),obs=computeObservables(initial,fractional);
    expect(obs.geometryValid).toBe(0);
    expect(obs.maxAmplitude).toBeUndefined();
    expect(stepWaveFdtd(initial,fractional,1).halt).toBe(true);
    expect(stepWaveFdtd(initial,fractional,1).advancedTime).toBe(0);
    expect(wave2dRippleFdtdPlugin.getControlHandles!(initial,fractional)).toEqual([]);
    expect(checkInvariants(initial).some(row=>row.name==='网格几何可实现'&&!row.passed)).toBe(true);
    const status=rippleScene(initial,fractional).flatMap(mark=>mark.primitive.kind==='text'?[mark.primitive.text]:[]);
    expect(status).toContain('缝宽与中心距须为范围内整格数 · 未启动求解');
  });

  it('gives a clear single-slit discretization diagnostic instead of describing it as a double slit',()=>{
    const p={...getPreset('fdtd-single-slit-diffraction'),slitWidthCells:8.5};
    const state=createInitialState(p);
    const status=rippleScene(state,p).flatMap(mark=>mark.primitive.kind==='text'?[mark.primitive.text]:[]);
    expect(status).toContain('二维波动池 · 无效单缝请求');
    expect(status).toContain('实际开口宽度须为3–20格整值 · 未启动求解');
    expect(state.geometry.valid).toBe(false);
  });
});
