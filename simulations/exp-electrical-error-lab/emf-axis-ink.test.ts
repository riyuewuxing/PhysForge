import { describe, expect, it } from 'vitest';
import { resolvePluginParams, resolveInitialCameraTransform, createWorldMapper, type Viewport } from '@physforge/sim-sdk';
import { electricalItems, type ElectricalPlotInk } from './geometry.js';
import { expElectricalErrorLabPlugin } from './plugin.js';
import { createInitialState, type ElectricalErrorParams } from './engine.js';

const q=resolvePluginParams<ElectricalErrorParams>(expElectricalErrorLabPlugin.paramSchema,{mode:'emf-inner-outer',emfWiring:'voltmeter-across-source',emfVolts:3,rInternalOhm:1.5,rVoltmeterOhm:150});
const state=createInitialState(q);
const metrics=(ppm:number,f:number,stroke=1):ElectricalPlotInk=>({pixelsPerWorld:ppm,fontPx:f,strokeScale:stroke,textWidth:s=>Array.from(s).reduce((n,c)=>n+(/[\u3000-\uFFFF]/u.test(c)?f:.65*f),0)});

describe('X02 chart-only native pixel geometry',()=>{
  for(const [width,ppm,font,stroke] of [[342,44,10,1],[390,67,10,1],[848,104,13,1.1],[1900,262,21,1.8]] as const){
    it('separates tick, units and legend at '+width+' px without moving a measurement',()=>{
      const ink=metrics(ppm,font,stroke);
      const rows=electricalItems(state,q,width,ink),old=electricalItems(state,q,width);
      const read=(value:string)=>rows.flatMap(({primitive:p})=>p.kind==='text'&&p.text===value?[p]:[]);
      const signal=(items:typeof rows)=>items.filter(x=>x.primitive.kind==='polyline'||x.primitive.kind==='arrow'||(x.role==='measured'&&x.primitive.kind==='circle'&&x.primitive.cy> -1.4));
      expect(signal(rows)).toEqual(signal(old));
      const end=read('1').sort((x,y)=>y.x-x.x)[0],u=read('U / V')[0],i=read('I / A')[0],last=read('MNA 测点')[0];
      const [ref,fit]=[read('理想参照')[0],read('模拟拟合')[0]] as const;
      if(!end||!u||!i||!last||!ref||!fit)throw new Error('Missing chart tick, axis title or legend text at '+width+' px');
      expect(((-1.4-end.y)*ppm)-(.60*font)-Math.max(.02*ppm,7*stroke*Math.sin(.45))-.625*stroke).toBeCloseTo(5,8);
      expect((end.y-i.y)*ppm).toBeGreaterThanOrEqual(font+4.99);
      expect((i.y-last.y)*ppm).toBeGreaterThanOrEqual(font+7.99);
      expect((fit.x-ref.x)*ppm-ink.textWidth(ref.text)).toBeGreaterThan(12);
      expect((last.x-fit.x)*ppm-ink.textWidth(fit.text)).toBeGreaterThan(12);
      expect(u.align).toBe('end');
      expect(u.x).toBeLessThan(-1.72);
      expect(state.emfSummary.uiCurve).toHaveLength(5);
      const fittedE=3*150/151.5,fittedR=1.5*150/151.5;
      expect(state.emfSummary.eFittedV).toBeCloseTo(fittedE,12);
      for(const p of state.emfSummary.uiCurve)expect(p.voltageV).toBeCloseTo(fittedE-fittedR*p.currentA,12);
    });
  }
  it('keeps the full ordinate title inside an actual short Web canvas with insufficient outer margin',()=>{
    const ink={...metrics(68,10),screenX:(worldX:number)=>worldX*68+154};
    const rows=electricalItems(state,q,342,ink);
    const units=rows.flatMap(x=>x.primitive.kind==='text'&&x.primitive.text==='U / V'?[x.primitive]:[]);
    expect(units).toHaveLength(1);
    expect(units[0]?.align).toBe('start');
    expect(ink.screenX(units[0]!.x)).toBeGreaterThan(15);
    expect(units[0]!.y).toBeGreaterThan(-.2);
    expect(units[0]!.y).toBeLessThan(.14);
  });
  it('does not affect a different model mode, the paper default or invalid display metrics',()=>{
    const bulb={...q,mode:'bulb-iv-curve' as const},st=createInitialState(bulb);
    expect(electricalItems(st,bulb,342,metrics(44,10))).toEqual(electricalItems(st,bulb,342));
    expect(electricalItems(state,q,342,metrics(0,10))).toEqual(electricalItems(state,q,342));
    expect(electricalItems(state,q,undefined)).toEqual(electricalItems(state,q));
  });
});

describe('compact classroom voltmeter source ownership',()=>{
  const get=(p:ElectricalErrorParams,v?:Viewport)=>expElectricalErrorLabPlugin.getDirectScalarGroups!(p,v);
  const view=(w:number,h:number):Viewport=>({width:w,height:h,dpr:1,...resolveInitialCameraTransform(expElectricalErrorLabPlugin,q,w,h)});
  const lane=(g:ReturnType<typeof get>[number])=>(g as typeof g & {ownerLane?:{x:number;y:number;top:number;bottom:number;editorWidth:number}}).ownerLane;
  it('keeps all three live keys and circuit anchors on the measured short Web and file frames',()=>{
    const original=get(q);
    for(const [w,h,expectedWidth] of [[342,552,136],[370,220,114]] as const){
      const scoped=get(q,view(w,h));expect(scoped.map(s=>s.position)).toEqual(original.map(s=>s.position));
      expect(scoped.map(s=>s.keys)).toEqual(original.map(s=>s.keys));
      expect(scoped.map(s=>lane(s)?.editorWidth)).toEqual([expectedWidth,expectedWidth,expectedWidth]);
      if(w===370){const box=lane(scoped[0]!)!;for(const g of scoped)expect(lane(g)!.y-15).toBeGreaterThan(box.bottom+2);}
    }
  });
  it('refuses an ordinary screen, an uncertified pan, or different wiring',()=>{
    const file=view(370,220),web=view(342,552);
    for(const v of [view(848,600),{...file,offsetX:file.offsetX+70},{...web,offsetY:web.offsetY-60}]){
      expect(get(q,v).every(s=>lane(s)===undefined)).toBe(true);
    }
    const other={...q,emfWiring:'ammeter-in-series' as ElectricalErrorParams['emfWiring']};
    expect(get(other,file).every(s=>lane(s)===undefined)).toBe(true);
  });
});

describe('X02 landscape owner clearance at measured native short frames',()=>{
  const view=(w:number,h:number):Viewport=>({width:w,height:h,dpr:1,...resolveInitialCameraTransform(expElectricalErrorLabPlugin,q,w,h)});
  const get=(p:ElectricalErrorParams,v?:Viewport)=>expElectricalErrorLabPlugin.getDirectScalarGroups!(p,v);
  const box=(g:ReturnType<typeof get>[number])=>(g as typeof g & {ownerLane?:{x:number;y:number}}).ownerLane!;
  it('leaves the source value and circuit top clear without moving or changing an electrical control',()=>{
    for(const [w,h] of [[684,430],[940,430],[774,447],[1215,642],[968,647]] as const){
      const v=view(w,h),mapper=createWorldMapper(v),a=get(q,v),plain=get(q);
      expect(a.map(t=>[t.position,t.keys,t.requiredLayer])).toEqual(plain.map(t=>[t.position,t.keys,t.requiredLayer]));
      const [source,ammeter,voltmeter]=a.map(box),wire=mapper.toScreen(-1.73,.81),top=mapper.toScreen(0,1.3).y;
      expect(source!.x+12+80).toBeLessThan(wire.x-6);
      expect(ammeter!.y+15).toBeLessThan(top-22);
      expect(voltmeter!.y+15).toBeLessThan(top-22);
      expect(voltmeter!.x+12+80).toBeLessThan(ammeter!.x+12-6);
    }
  });
  it('assigns component-side space only with physically available margins and preserves scalar inputs',()=>{
    const v=view(684,430),bulb={...q,mode:'bulb-iv-curve' as const},half={...q,mode:'half-bias-rg' as const};
    for(const p of [bulb,half]){const g=get(p,v),org=get(p);expect(box(g[0]!)).toBeDefined();expect(g.map(x=>[x.position,x.keys])).toEqual(org.map(x=>[x.position,x.keys]));}
    expect(get(q,{...v,offsetX:v.offsetX-500}).every(g=>!box(g))).toBe(true);
  });
});
