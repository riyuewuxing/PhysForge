import { describe, expect, it } from 'vitest';
import { liveEquipotentialChains } from './plugin.js';
import { extractElectrostaticIsolines, type ElectrostaticParams } from './engine.js';
import { electrostaticPresets } from './presets.js';

type P={x:number;y:number};
const key=(p:P)=>p.x.toFixed(8)+','+p.y.toFixed(8);
const edge=(a:P,b:P)=>[key(a),key(b)].sort().join('|');
const base=electrostaticPresets[0]!.params as ElectrostaticParams;

describe('live equipotential dash topology',()=>{
  for(const id of ['equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential']){
    it(id+' retains every sampled edge and caches paths',()=>{
      const spec=electrostaticPresets.find(p=>p.id===id)!;
      const contours=extractElectrostaticIsolines({...base,...spec.params});
      let long=false,count=0;
      for(const contour of contours){
        const chains=liveEquipotentialChains(contour.segments);
        const actual=chains.flatMap(c=>c.slice(1).map((p,i)=>edge(c[i]!,p))).sort();
        expect(actual).toEqual(contour.segments.map(s=>edge(s.a,s.b)).sort());
        expect(liveEquipotentialChains(contour.segments)).toBe(chains);
        long ||= chains.some(c=>c.length>10);
        count+=actual.length;
      }
      if(id==='uniform-equal-potential')expect(count).toBe(0);
      else {expect(count).toBeGreaterThan(0);expect(long).toBe(true);}
    });
  }
  it('does not bridge disconnected or branching components, including a closed loop',()=>{
    const p=(x:number,y=0)=>({x,y});
    const edges=[{a:p(1),b:p(0)},{a:p(1),b:p(2)},{a:p(1),b:p(1,1)},
      {a:p(10),b:p(11)},{a:p(20),b:p(21)},{a:p(21),b:p(20,1)},{a:p(20,1),b:p(20)}];
    const chains=liveEquipotentialChains(edges);
    expect(chains.flatMap(c=>c.slice(1).map((b,i)=>edge(c[i]!,b))).sort()).toEqual(edges.map(e=>edge(e.a,e.b)).sort());
    expect(chains.some(c=>c.length===4&&key(c[0]!)===key(c[3]!))).toBe(true);
    expect(chains.every(c=>c.length>=2)).toBe(true);
  });
});
