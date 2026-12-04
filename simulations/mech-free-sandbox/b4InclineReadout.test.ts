import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {createInitialState,type SandboxParams,type SandboxState} from './engine.js';
import {b4StockInclineSlide,b4StockInclineTypography} from './inclineReadout.js';
import {mechFreeSandboxPlugin as p} from './plugin.js';

const stock=p.presets.find(s=>s.id==='incline-slide-impact')!;
const params=resolvePluginParams(p.paramSchema,stock.params) as SandboxParams;
const make=(s:SandboxState,pm:SandboxParams)=>p.exportDiagramIR!(s,pm,{monochrome:true});
const withoutLabels=(pp:readonly DiagramPrimitive[])=>pp.filter(x=>x.kind!=='text')
 .map(b=>{if(b.kind!=='block')return b;const {label,...outline}=b;return outline;});

describe('stock B4 incline display and printed diagram only',()=>{
 it('keeps exact compact font roles, raises the wide roles, and excludes custom and other presets',()=>{
  expect(b4StockInclineSlide(params)).toBe(true);
  expect(b4StockInclineTypography(944,492,params)).toMatchObject({velocityPx:13,statusPx:13,statusBaseline:26});
  expect(b4StockInclineTypography(1232,672,params)).toMatchObject({velocityPx:13,statusPx:13});
  expect(b4StockInclineTypography(1462,913,params)).toMatchObject({velocityPx:15});
  expect(b4StockInclineTypography(2979,1937,params)).toMatchObject({velocityPx:22,statusPx:20});
  for(const pr of p.presets.filter(s=>s.id!==stock.id))
   expect(b4StockInclineTypography(2979,1937,resolvePluginParams(p.paramSchema,pr.params) as SandboxParams)).toBeNull();
  for(const v of [{inclineDeg:35},{massRatio:2},{friction:.1},{restitution:.8},{gravity:9.6},{springK:25}])
   expect(b4StockInclineSlide({...params,...v})).toBe(false);
 });
 it('detaches exactly three labels with the same underlying outline, fixed viewbox and no other stock effects',()=>{
  const held=createInitialState(params),d=make(held,params),samePoseOldProtocol=make(held,{...params,restitution:.8});
  expect({...d,primitives:withoutLabels(d.primitives)}).toEqual({...samePoseOldProtocol,primitives:withoutLabels(samePoseOldProtocol.primitives)});
  expect(d.primitives.filter(q=>q.kind==='block').every(q=>!q.label)).toBe(true);
  expect(d.primitives.filter(q=>q.kind==='text').map(q=>q.text)).toEqual(['斜面','滑块 1','滑块 2']);
  expect(samePoseOldProtocol.primitives.filter(q=>q.kind==='block').map(q=>q.label)).toEqual(['斜面','滑块 1','滑块 2']);
  for(const pr of p.presets.filter(s=>s.id!==stock.id)){
   const pm=resolvePluginParams(p.paramSchema,pr.params) as SandboxParams;
   const before=make(createInitialState(pm),pm);
   expect(before.primitives.some(q=>q.kind==='text')).toBe(false);
  }
 });
 it('stacks the two block captions above the same actual upper support in a near-contact pose',()=>{
  const held=createInitialState(params);
  const pose:SandboxState={...held,bodies:held.bodies.map(b=>b.id==='slider'?{...b,x:.57,y:-.91,angle:1.45}:b)};
  const d=make(pose,params),ss=d.primitives.filter(q=>q.kind==='text');
  const [ramp,slider,target]=ss;
  expect(slider!.x).toBe(.57);
  expect(target!.x).toBe(1);
  expect(target!.y-slider!.y).toBeCloseTo(.34,12);
  expect(slider!.y).toBeGreaterThan(-.91+Math.abs(Math.sin(1.45))*.22+Math.abs(Math.cos(1.45))*.18+.219);
  expect(ramp!.x).toBeCloseTo(-1.84,12);
 });
});
