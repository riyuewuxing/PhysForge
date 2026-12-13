// Independent consumer of the public control contract. No simulation imports,
// fixture inheritance, real measurements or reconstruction of inaccessible data.
import { describe, expect, it } from 'vitest';
import { checkedControlEdits, readControlNumber, type ControlHandle, type ParamRecord } from './index.js';

const schema = [
  {key:'hallCurrentA',kind:'number'}, {key:'hallThicknessM',kind:'number'},
  {key:'flowDiameterM',kind:'number'}, {key:'display', kind:'boolean'},
  {key:'label',kind:'select'}
] as const;
const handle: ControlHandle = {
  id:'scalar-witness', label:'Synthetic ruler', handleKind:'point', position:{x:0,y:0},
  onDrag:({x,y})=>({hallCurrentA:x, hallThicknessM:y/1000, flowDiameterM:y/100,
                     label:'ruler',display:x!==0})
};
type Triple = { current:number; thickness:number; diameter:number };
function consume(edit: ReturnType<ControlHandle['onDrag']>): Triple {
  // These three typed assignments are also individually mutation-tested.
  const current: number = readControlNumber(edit,'hallCurrentA');
  const thickness: number = readControlNumber(edit,'hallThicknessM');
  const diameter: number = readControlNumber(edit,'flowDiameterM');
  return {current,thickness,diameter};
}
function apply(pos:{x:number;y:number}, inject?: (v:ParamRecord)=>ParamRecord){
  const drag=handle.onDrag(pos);
  const update=checkedControlEdits(inject?inject(drag):drag,schema);
  if(!update)throw new TypeError('Whole edit rejected');
  return consume(update);
}
describe('nonphysical control → typed number boundary',()=>{
  for(const x of [-5,0,4])it('tracks signed scalar and both scales, x='+x,()=>{
    for(const y of [.125,1,10])expect(apply({x,y})).toEqual({current:x,thickness:y/1000,diameter:y/100});
  });
  for(const k of schema.slice(0,3).map(f=>f.key))it('atomic rejection for '+k,()=>{
    for(const invalid of ['0',false,NaN,Infinity,-Infinity]){
      expect(()=>apply({x:4,y:3},o=>({...o,[k]:invalid}))).toThrow(TypeError);
    }
    expect(()=>apply({x:4,y:3},o=>{const missing={...o};delete missing[k];return missing})).toThrow(TypeError);
    let calls=0;
    expect(()=>apply({x:4,y:3},o=>Object.defineProperty(o,k,{get(){calls++;return 1}}))).toThrow(TypeError);
    expect(calls).toBe(0);
  });
});
