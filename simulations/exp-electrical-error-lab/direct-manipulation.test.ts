import { resolvePluginParams, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { expElectricalErrorLabPlugin } from './plugin.js';
import { electricalErrorPresets } from './presets.js';
import { CALIPER_MM_WORLD, CALIPER_ZERO_X, ELECTRICAL_DIRECT_ANCHORS, MICRO_MM_WORLD, MICRO_ZERO_X, caliperX, electricalItems, microX, rheostatSliderPosition } from './geometry.js';
import { createInitialState, decodeInstruments, solveBulbOperatingPoint, type ElectricalErrorParams, type ElectricalErrorState } from './engine.js';

const plugin=expElectricalErrorLabPlugin as SimulationPluginV2<ElectricalErrorParams,ElectricalErrorState>;
const preset=(index:number,overrides:Partial<ElectricalErrorParams>={})=>resolvePluginParams(plugin.paramSchema,{...electricalErrorPresets[index]!.params,...overrides});

describe('X02 direct apparatus manipulation contract',()=>{
  it('exposes only independent numeric inputs at visible apparatus anchors',()=>{
    const cases=[preset(0),preset(1),preset(2),preset(3)];
    for(const p of cases){
      const groups=plugin.getDirectScalarGroups?.(p)??[];
      const numeric=(plugin.getParamFields?.(p)??plugin.paramSchema).filter(f=>f.kind==='number').map(f=>f.key);
      for(const group of groups){
        expect(group.requiredLayer).toBe('main');
        expect(group.keys.length).toBeGreaterThan(0);
        for(const key of group.keys)expect(numeric).toContain(key);
      }
      expect(groups.flatMap(g=>g.keys)).not.toContain('eFittedV');
      expect(groups.flatMap(g=>g.keys)).not.toContain('vernierReadoutMm');
      expect(groups.flatMap(g=>g.keys)).not.toContain('bulbVoltageV');
    }
    expect(plugin.getDirectScalarGroups?.(cases[0]!)?.[0]?.position).toEqual(ELECTRICAL_DIRECT_ANCHORS.source);
    expect(plugin.getDirectScalarGroups?.(cases[3]!)).toEqual([]);
  });

  it.each(['voltmeter-across-source','ammeter-in-series'] as const)('anchors both meter-resistance inputs to the rendered devices in %s topology',wiring=>{
    const p=preset(0,{emfWiring:wiring}),s=createInitialState(p),items=electricalItems(s,p,1024);
    const groups=plugin.getDirectScalarGroups?.(p)??[];
    const byId=new Map(groups.map(group=>[group.id,group]));
    const ammeter=items.find(i=>i.primitive.kind==='circuitElement'&&i.primitive.element==='ammeter')?.primitive;
    const voltmeter=items.find(i=>i.primitive.kind==='circuitElement'&&i.primitive.element==='voltmeter')?.primitive;
    expect(ammeter?.kind).toBe('circuitElement');
    expect(voltmeter?.kind).toBe('circuitElement');
    expect(byId.get('emf-ammeter-resistance')?.keys).toEqual(['rAmmeterOhm']);
    expect(byId.get('emf-voltmeter-resistance')?.keys).toEqual(['rVoltmeterOhm']);
    const center=(item:typeof ammeter)=>{
      if(!item||item.kind!=='circuitElement')throw new Error('Expected the actual rendered meter symbol');
      return {x:(item.x1+item.x2)/2,y:(item.y1+item.y2)/2};
    };
    expect(byId.get('emf-ammeter-resistance')?.position).toEqual(center(ammeter));
    expect(byId.get('emf-voltmeter-resistance')?.position).toEqual(center(voltmeter));
    for(const group of groups)expect(group.requiredLayer).toBe('main');
    expect(groups.flatMap(group=>group.keys).sort()).toEqual(['emfVolts','rAmmeterOhm','rInternalOhm','rVoltmeterOhm'].sort());
    expect(groups.flatMap(group=>group.keys)).not.toContain('eFittedV');
    const fields=plugin.getParamFields?.(p)??[];
    expect(fields.find(field=>field.key==='rAmmeterOhm')).toMatchObject({min:.05,max:2,step:.05});
    expect(fields.find(field=>field.key==='rVoltmeterOhm')).toMatchObject({min:20,max:3000,step:10});
  });

  it.each(['voltmeter-across-source','ammeter-in-series'] as const)('keeps the authored E/r meter stock and supported direct edits on the native browser step grid in %s topology',wiring=>{
    const p=preset(0,{emfWiring:wiring});
    const fields=plugin.getParamFields?.(p)??[];
    expect(p.rAmmeterOhm).toBe(.4);
    expect(p.rVoltmeterOhm).toBe(150);
    const cases=[
      {key:'rAmmeterOhm' as const,values:[p.rAmmeterOhm,.85,1.15],min:.05,max:2,step:.05},
      {key:'rVoltmeterOhm' as const,values:[p.rVoltmeterOhm,270,320],min:20,max:3000,step:10}
    ];
    for(const item of cases){
      const field=fields.find(candidate=>candidate.key===item.key);
      expect(field?.kind).toBe('number');
      if(!field||field.kind!=='number')throw new Error('Expected active E/r number field '+item.key);
      expect(field).toMatchObject({min:item.min,max:item.max,step:item.step});
      for(const value of item.values){
        const nativeStepIndex=(value-item.min)/item.step;
        expect(Math.abs(nativeStepIndex-Math.round(nativeStepIndex))).toBeLessThan(1e-9);
      }
    }
  });

  it('does not expose meter controls outside the E/r measurement mode',()=>{
    for(const p of [preset(1),preset(2),preset(3)]){
      const ids=(plugin.getDirectScalarGroups?.(p)??[]).map(group=>group.id);
      expect(ids).not.toContain('emf-ammeter-resistance');
      expect(ids).not.toContain('emf-voltmeter-resistance');
    }
  });

  it.each(['voltage-divider','current-limit'] as const)('reversibly maps the visible rheostat slider in %s mode with exact 0.05 steps',wiring=>{
    const p=preset(2,{bulbWiring:wiring,rheostatTapFrac:.35});
    const state=createInitialState(p);
    const handle=plugin.getControlHandles?.(state,p).find(h=>h.id==='bulb-rheostat-slider');
    expect(handle).toBeDefined();
    expect(handle?.requiredLayer).toBe('main');
    expect(handle?.position).toEqual(rheostatSliderPosition(wiring,.35));
    const atFraction=(f:number)=>wiring==='voltage-divider'
      ?{x:handle!.position.x,y:.32+f*(1.30-.32)}
      :{x:-1.73+f*(1.73-(-1.73)),y:1.30};
    expect(Number(handle?.onDrag(atFraction(0)).rheostatTapFrac)).toBe(0);
    expect(Number(handle?.onDrag(atFraction(.375)).rheostatTapFrac)).toBe(.4);
    expect(Number(handle?.onDrag(atFraction(1)).rheostatTapFrac)).toBe(1);
    const moved={...p,rheostatTapFrac:.4};
    expect(createInitialState(moved).bulbOperatingPoint.tap).toBe(.4);
    const selectedDots=electricalItems(state,p).filter(i=>i.role==='selected'&&i.primitive.kind==='circle');
    expect(selectedDots.some(i=>i.primitive.kind==='circle'&&i.primitive.cx===handle?.position.x&&i.primitive.cy===handle?.position.y)).toBe(true);
    const atZero=solveBulbOperatingPoint({...p,rheostatTapFrac:0});
    const atOne=solveBulbOperatingPoint({...p,rheostatTapFrac:1});
    if(wiring==='voltage-divider'){
      expect(atZero.voltageV).toBe(0);
      const span=1.30-.32;
      expect((rheostatSliderPosition(wiring,.35).y-.32)/span).toBeCloseTo(.35,12);
      expect(((1-.35)*p.rheostatMaxOhm)/p.rheostatMaxOhm).toBeCloseTo(.65,12);
      expect((.35*p.rheostatMaxOhm)/p.rheostatMaxOhm).toBeCloseTo(.35,12);
    }else expect(atZero.voltageV).toBeGreaterThan(0);
    expect(atOne.voltageV).toBeCloseTo(p.emfVolts,10);
    const sampleParams={...p,rheostatTapFrac:.35};
    const sampleDiagram=electricalItems(createInitialState(sampleParams),sampleParams,1024);
    const activeResistors=sampleDiagram.filter(i=>i.primitive.kind==='circuitElement'&&i.primitive.element==='resistor');
    if(wiring==='voltage-divider'){
      const span=1.30-.32;
      const segmentFractions=activeResistors.map(i=>i.primitive.kind==='circuitElement'?Math.abs(i.primitive.y2-i.primitive.y1)/span:0).sort((a,b)=>a-b);
      expect(segmentFractions).toHaveLength(2);
      expect(segmentFractions[0]).toBeCloseTo(.35,12);
      expect(segmentFractions[1]).toBeCloseTo(.65,12);
    }else{
      expect(activeResistors).toHaveLength(1);
      const resistor=activeResistors[0]!.primitive;
      expect(resistor.kind).toBe('circuitElement');
      if(resistor.kind==='circuitElement'){
        expect(resistor.x1).toBeCloseTo(rheostatSliderPosition(wiring,.35).x,12);
        expect(resistor.x2).toBeCloseTo(1.73,12);
        expect((resistor.x2-resistor.x1)/(1.73-(-1.73))).toBeCloseTo(.65,12);
      }
    }
    for(const f of [0,.35,1]){
      const diagram=electricalItems(createInitialState({...p,rheostatTapFrac:f}),{...p,rheostatTapFrac:f},1024);
      const lamp=diagram.find(i=>i.primitive.kind==='circuitElement'&&i.primitive.element==='lamp');
      expect(lamp?.primitive.kind).toBe('circuitElement');
      if(lamp?.primitive.kind==='circuitElement')expect(Math.abs(lamp.primitive.y2-lamp.primitive.y1)).toBeGreaterThan(.1);
    }
  });

  it.each([
    {divisions:'10' as const,readout:23.5,error:.033},
    {divisions:'20' as const,readout:23.45,error:.017},
    {divisions:'50' as const,readout:23.46,error:.007}
  ])('keeps true caliper length continuous at 0.001 mm while the $divisions-division readout is quantized',({divisions,readout,error})=>{
    const p=preset(3,{vernierDivisions:divisions,targetVernierMm:23.463});
    const s=createInitialState(p),jaw=plugin.getControlHandles?.(s,p).find(h=>h.id==='vernier-jaw');
    expect(jaw).toBeDefined();
    expect(jaw?.position.x).toBeCloseTo(caliperX(p.targetVernierMm),12);
    const moved=Number(jaw?.onDrag({x:caliperX(23.467),y:jaw!.position.y}).targetVernierMm);
    expect(moved).toBe(23.467);
    const reading=decodeInstruments(moved,divisions,p.targetMicrometerMm);
    expect(reading.vernierReadoutMm).toBeCloseTo(readout,12);
    expect(reading.vernierQuantErrorMm).toBeCloseTo(error,12);
    const jawRect=electricalItems(s,p).find(i=>i.primitive.kind==='rect'&&Math.abs(i.primitive.x-(caliperX(p.targetVernierMm)-.045))<1e-12&&Math.abs(i.primitive.width-((Number(divisions)-1)*CALIPER_MM_WORLD+.09))<1e-12);
    expect(jawRect?.primitive.kind).toBe('rect');
  });

  it('moves the micrometer body by true length, reports 0.01 mm quantization, and clamps to 0..20 mm',()=>{
    const p=preset(3,{targetMicrometerMm:5.734});
    const s=createInitialState(p),thimble=plugin.getControlHandles?.(s,p).find(h=>h.id==='micrometer-thimble');
    expect(thimble?.position.x).toBeCloseTo(microX(p.targetMicrometerMm),12);
    const moved=Number(thimble?.onDrag({x:microX(5.737),y:thimble!.position.y}).targetMicrometerMm);
    expect(moved).toBe(5.737);
    const reading=decodeInstruments(p.targetVernierMm,p.vernierDivisions,moved);
    expect(reading.microReadoutMm).toBeCloseTo(5.74,12);
    expect(reading.microQuantErrorMm).toBeCloseTo(.003,12);
    expect(Number(thimble?.onDrag({x:MICRO_ZERO_X-1,y:thimble!.position.y}).targetMicrometerMm)).toBe(0);
    expect(Number(thimble?.onDrag({x:MICRO_ZERO_X+20*MICRO_MM_WORLD+1,y:thimble!.position.y}).targetMicrometerMm)).toBe(20);
    const barrel=electricalItems(s,p).find(i=>i.primitive.kind==='rect'&&Math.abs(i.primitive.x-microX(p.targetMicrometerMm))<1e-12&&Math.abs(i.primitive.width-.53)<1e-12);
    expect(barrel).toBeDefined();
  });

  it('clamps the vernier jaw while preserving the exact numeric input step',()=>{
    const p=preset(3),s=createInitialState(p),jaw=plugin.getControlHandles?.(s,p).find(h=>h.id==='vernier-jaw');
    expect(Number(jaw?.onDrag({x:CALIPER_ZERO_X-1,y:jaw!.position.y}).targetVernierMm)).toBe(0);
    expect(Number(jaw?.onDrag({x:CALIPER_ZERO_X+50*CALIPER_MM_WORLD+1,y:jaw!.position.y}).targetVernierMm)).toBe(50);
  });
});
