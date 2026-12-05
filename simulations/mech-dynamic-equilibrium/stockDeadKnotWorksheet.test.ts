import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { it, expect, describe } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { renderDiagramToSvg } from '../../packages/export-studio/src/svgRenderer.js';
import { renderDiagramToTikz } from '../../packages/export-studio/src/tikzRenderer.js';
import { createInitialState, solveEquilibriumAtAngle, stepEquilibrium } from './engine.js';
import { equilibriumGeometry, mechDynamicEquilibriumPlugin as plugin } from './plugin.js';
import { equilibriumPresets } from './presets.js';

const id='dead-knot-triangle';
const p=resolvePluginParams(plugin.paramSchema,equilibriumPresets.find(x=>x.id===id)!.params);
const fmt=(key:string)=>createHash('sha256').update(key).digest('hex');
const beforeFile=process.env.M02_DEAD_KNOT_CAPTURE_PRIOR;
const compareFile=process.env.M02_DEAD_KNOT_COMPARE_PRIOR;
function stripText(s:string){return s.replace(/(?:^|\n)  <text [^>\n]+>T[₁₂] 曲线<\/text>/g,'').replace(/(?:^|\n)  <text [^>\n]+>T₁=15\.65N<\/text>/,'')
  .replace(/(?:^|\n)  <text [^>\n]+>T₂=11\.80N<\/text>/,'');}
function snapshots(){
 const negative:Record<string,string[]>={};
 for(const q of [...equilibriumPresets.filter(x=>x.id!==id),{id:'custom-alpha',params:{...p,baseAngleDeg:38}}]){
  const v=resolvePluginParams(plugin.paramSchema,q.params),init=createInitialState(v);
  negative[q.id]=[init,stepEquilibrium(init,v,1.35).nextState].flatMap(s=>{
    const ir=plugin.exportDiagramIR!(s,v);
    return [fmt(renderDiagramToSvg(ir)),fmt(renderDiagramToTikz(ir))];
  });
 }
 return {negative,stockSansCaptions:fmt(stripText(renderDiagramToSvg(plugin.exportDiagramIR!(createInitialState(p),p))))};
}
describe('M02 dead-knot exact classroom worksheet labels only',()=>{
 it('matches five other preset exports plus edited custom before and after, without moving any primary stock non-caption bytes',()=>{
  const data=snapshots();
  if(beforeFile){fs.writeFileSync(beforeFile,JSON.stringify(data,null,2));return;}
  if(compareFile)expect(data).toEqual(JSON.parse(fs.readFileSync(compareFile,'utf8')));
  else expect(Object.keys(data.negative)).toHaveLength(6);
 });
 it('retains identical six true arrow endpoints and chooses the safe rope side across the exact stock sweep',()=>{
  if(beforeFile)return;
  for(const beta of [-30,-1,0,17,37,60,75]){
   const s={t:0,...solveEquilibriumAtAngle(p,beta),events:[]};
   expect(s.status).toBe('balanced');
   const ir=plugin.exportDiagramIR!(s,p),geom=equilibriumGeometry(s);
   const arrows=ir.primitives.filter(d=>d.kind==='arrow');
   expect(arrows.map(x=>[x.x1,x.y1,x.x2,x.y2])).toEqual([...geom.arrows,...geom.triangle].map(q=>[q.from.x,q.from.y,q.to.x,q.to.y]));
   expect(arrows.filter(a=>a.label)).toHaveLength(4);
   const labels=ir.primitives.filter(d=>d.kind==='mathLabel').filter(d=>/^T[₁₂]=/.test(d.text));
   expect(labels).toHaveLength(2);
   const [firstLabel,secondLabel]=labels,[firstArrow,secondArrow]=geom.arrows;
   if(!firstLabel||!secondLabel||!firstArrow||!secondArrow)throw new Error('expected two worksheet labels and two geometric rope arrows');
   expect(firstLabel.align).toBe('end');expect(secondLabel.align).toBe('start');
   expect(firstLabel.y).toBeCloseTo(firstArrow.to.y-.18,12);
   expect(secondLabel.y).toBeCloseTo(secondArrow.to.y+(beta<0 ? .18 : -.18),12);
  }
 });
});