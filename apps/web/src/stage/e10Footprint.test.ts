import * as T from 'three';
import {describe,it,expect} from 'vitest';
import {DynamicTubeTrail} from './dynamicTubeTrail.js';
import {E10Footprint} from './e10Footprint.js';
const full={x:0,y:0,width:800,height:600};
function fixture(){
 const c=new T.OrthographicCamera(-4,4,3,-3,.1,30);
 c.position.set(0,0,6);c.updateMatrixWorld();
 const mesh=new T.Mesh(new T.SphereGeometry(.12));
 const sprite=new T.Sprite(new T.SpriteMaterial());sprite.scale.set(.8,.8,1);mesh.add(sprite);
 return {c,mesh,sprite,mask:new E10Footprint()};
}
describe('E10 moving primitive coverage (no texture substitution)',()=>{
 it('includes the old and new glow quads, not the static void between them',()=>{
  const {c,mesh,mask}=fixture();mesh.position.x=-2;
  expect(mask.prepare(c,[mesh],800,600,1,full)).toBe(false);
  mesh.position.x=2;expect(mask.prepare(c,[mesh],800,600,1,full)).toBe(true);
  for(const center of [-.5,.5])for(const x of [-.099,.099])for(const y of [-.13,.13]){
   expect(mask.overlaps(center+x,center+x,y,y)).toBe(true);
  }
  expect(mask.overlaps(-.01,.01,-.01,.01)).toBe(false);
  expect(mask.fraction).toBeLessThan(.09);mask.dispose();
 });
 it('retains only bit-identical trail links and repaints any changed vertex or material',()=>{
   const {c,mask,mesh}=fixture(),g=new T.BufferGeometry(),points=[];
   for(let i=0;i<25;i++)for(let j=0;j<6;j++)points.push(-3+i*.1,j*.002,0);
   const attr=new T.Float32BufferAttribute(points,3);
   g.setAttribute('position',attr);g.setIndex(new Array(24*36).fill(0));g.setDrawRange(0,24*36);
   const trail=new T.Mesh(g,new T.MeshBasicMaterial({color:0xfbc66b}));trail.name='magnetic-particle-trail';
   mesh.position.x=1;
   const go=()=>mask.prepare(c,[mesh,trail],800,600,1,full);
   expect(go()).toBe(false);mesh.position.y=.1;expect(go()).toBe(true);expect(mask.region!.x).toBeGreaterThan(400);
   // A subpixel change inside the same bounds must still invalidate the block.
   attr.setY(20,.0025);expect(go()).toBe(true);expect(mask.region!.x).toBeLessThan(120);
   expect(go()).toBe(true);expect(mask.region!.x).toBeGreaterThan(400);
   trail.material.color.setHex(0xeeeeee);expect(go()).toBe(true);expect(mask.region!.x).toBeLessThan(120);
   trail.visible=false;expect(go()).toBe(true);expect(mask.region!.x).toBeLessThan(120);mask.dispose();
 });
 it('keeps an intersecting line even if both endpoints miss, restores visibility on exceptions',()=>{
  const {c,mask,mesh}=fixture(),g=new T.Group();
  const line=(y:number,z=0)=>new T.Line(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-3,y,z),new T.Vector3(3,y,z)
  ]),new T.LineBasicMaterial());
  const miss=line(2.5),hit=line(0),hid=line(2.5);hid.visible=false;
  const special=line(2.5);special.material.linewidth=3;
  g.add(miss,hit,hid,special);
  for(const ratio of [.75,1,1.5,2]){
    mask.invalidate();mask.prepare(c,[mesh],800,600,ratio,full);
    expect(mask.prepare(c,[mesh],800,600,ratio,full)).toBe(true);
    expect(()=>mask.paintGrid(g,()=>{
      expect(g.children.map(o=>o.visible)).toEqual([false,true,false,true]);
      throw new Error('witness');
    })).toThrow('witness');
    expect(g.children.map(o=>o.visible)).toEqual([true,true,false,true]);
    g.position.y=-2.5;
    mask.paintGrid(g,()=>expect(g.children.map(o=>o.visible)).toEqual([true,false,false,true]));
    g.position.y=0;
  }
  mask.dispose();
 });
 it('submits only complete trail links touching a rewrite and restores the full picking range',()=>{
  const {c,mask,mesh}=fixture(),tube=new DynamicTubeTrail(61,.01,6);
  const points=Array.from({length:61},(_,i)=>({x:-3+i*.1,y:0,z:0}));
  tube.update(points,p=>p);
  const g=tube.geometry,trail=new T.Mesh(g,new T.MeshBasicMaterial());
  trail.name='magnetic-particle-trail';
  const go=()=>mask.prepare(c,[mesh,trail],800,600,1,full);
  expect(go()).toBe(false);mesh.position.x=.05;expect(go()).toBe(true);
  const total=g.drawRange.count;
  expect(()=>mask.paintTrails(()=>{
   const {start,count}=g.drawRange;
   expect(start%36).toBe(0);expect(count%36).toBe(0);
   expect(start).toBeGreaterThan(0);expect(start+count).toBeLessThan(total);
   expect(start).toBeLessThan(29*36);expect(start+count).toBeGreaterThan(31*36);
   throw new Error('context-lost');
  })).toThrow('context-lost');
  expect(g.drawRange).toEqual({start:0,count:total});
  const index=g.getIndex()!;index.setX(0,55);index.needsUpdate=true;
  expect(go()).toBe(true);mask.paintTrails(()=>expect(g.drawRange.count).toBe(total));
  mask.dispose();g.dispose();trail.material.dispose();
 });
 it('bounds a moving inclined arrow including both end rings while dropping empty corners',()=>{
   const {c,mask}=fixture(),shaft=new T.Mesh(new T.CylinderGeometry(.012,.012,1,10));
   shaft.name='magnetic-vector-shaft';shaft.scale.y=3;shaft.rotation.z=Math.PI/4;
   mask.prepare(c,[shaft],800,600,1,full);shaft.position.x=.1;
   expect(mask.prepare(c,[shaft],800,600,1,full)).toBe(true);
   const p=new T.Vector3(),bb=mask.region!;
   expect(bb.width*bb.height).toBeLessThan(70000);
   for(const x of [0,.1]){
     shaft.position.x=x;shaft.updateMatrixWorld();
     const attr=shaft.geometry.getAttribute('position');
     for(let k=0;k<attr.count;k++){
       p.fromBufferAttribute(attr,k).applyMatrix4(shaft.matrixWorld).project(c);
       expect(mask.overlaps(p.x,p.x,p.y,p.y)).toBe(true);
     }
   }
   expect(mask.overlaps(.21,.25,.28,.34)).toBe(false);mask.dispose();
 });
 it('fails open to original draw for malformed, near-plane, unsupported or reset scenes',()=>{
  const {c,mesh,sprite,mask}=fixture();const go=()=>mask.prepare(c,[mesh],800,600,1,full);
  expect(go()).toBe(false);expect(go()).toBe(true);mask.invalidate();expect(go()).toBe(false);
  mesh.position.z=6;expect(go()).toBe(false);mesh.position.z=0;expect(go()).toBe(false);expect(go()).toBe(true);
  sprite.material.rotation=.15;expect(go()).toBe(false);expect(mask.overlaps(0,0,0,0)).toBe(true);mask.dispose();
 });
 it('preserves the strip between two consecutive tube chunks for fractional CSS sizes',()=>{
  const {c,mask}=fixture(),g=new T.BufferGeometry(),pos=[];
  for(let ring=0;ring<20;ring++)for(let j=0;j<6;j++)pos.push(ring<9?-3:3,j*.001,0);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setDrawRange(0,36*19);
  const trail=new T.Mesh(g);trail.name='magnetic-particle-trail-halo';
  for(const dpr of [.75,1,1.5,2]){
    mask.invalidate();mask.prepare(c,[trail],800,600,dpr,full);
    expect(mask.prepare(c,[trail],800,600,dpr,full)).toBe(true);
    expect(mask.overlaps(0,0,-.001,.001)).toBe(true);
  }
  mask.dispose();
 });
});

describe('E10 packed coverage',()=>{
 it('covers bit 31, crossed words and clipped last words without padding cells',()=>{
  const {c,mesh,sprite,mask}=fixture();sprite.visible=false;
  mesh.scale.setScalar(.1);
  for(const w of [799,800,801,817]){
   const snap={x:0,y:0,width:w,height:600};
   for(const ratio of [.75,1,1.25,2]){
    mask.invalidate();
    for(let j=0;j<=Math.ceil(w/64);j++){
     const center=Math.min(w-1,64*j);
     mesh.position.x=(2*center/w-1)*4;
     const ready=mask.prepare(c,[mesh],w,600,ratio,snap);
     if(!j){expect(ready).toBe(false);continue;}
     expect(ready).toBe(true);
     const a=2*center/w-1,b=2*(64*(j-1))/w-1;
     for(const x of [a,b])expect(mask.overlaps(x,x,0,0)).toBe(true);
     expect(mask.overlaps(-2,2,-1,1)).toBe(true);
     expect(mask.overlaps(1.1,2,-1,1)).toBe(false);
     expect(mask.overlaps(-2,-1.1,-1,1)).toBe(false);
     expect(mask.fraction).toBeGreaterThan(0);
     expect(mask.fraction).toBeLessThan(.003);
    }
   }
  }
  mask.dispose();
 });
 it('preserves two complete 301-ring curved trails and all shared ring edges under motion',()=>{
  const {c,mask,mesh}=fixture();
  const strips=[.012,.029].map((r,i)=>{
    const tube=new DynamicTubeTrail(301,r,6);
    const trail=new T.Mesh(tube.geometry,new T.MeshBasicMaterial());
    trail.name='magnetic-particle-trail'+(i?'-halo':'');
    return {tube,trail};
  });
  let misses=0;
  for(const phase of [0,.03,.13,.23]){
   const points=Array.from({length:301},(_,i)=>({x:-3+i*.02,y:Math.sin(.22*i+phase),z:0}));
   for(const {tube} of strips)tube.update(points,p=>p);
   const ready=mask.prepare(c,[mesh,...strips.map(p=>p.trail)],800,600,1,full);
   expect(ready).toBe(phase>0);
   if(!ready)continue;
   for(const {tube} of strips){
    const attr=tube.geometry.getAttribute('position');
    const p=new T.Vector3();
    for(let k=0;k<attr.count;k++){
     p.fromBufferAttribute(attr,k).project(c);
     if(!mask.overlaps(p.x,p.x,p.y,p.y))misses++;
    }
   }
  }
  expect(misses).toBe(0);
  for(const {tube,trail} of strips){tube.geometry.dispose();trail.material.dispose();}
  mask.dispose();
 });
});

describe('E10 near-eye grid and visible trail beyond the particle',()=>{
 it('rejects common homogeneous exterior but keeps crossing, near-eye and nonfinite uncertainty',()=>{
  const {mask,mesh}=fixture(),g=new T.Group(),c=new T.PerspectiveCamera(60,4/3,.1,40);
  c.position.set(0,0,6);c.updateMatrixWorld();
  const line=(x:number)=>new T.Line(new T.BufferGeometry().setFromPoints([
   new T.Vector3(x,0,0),new T.Vector3(x,0,6),new T.Vector3(x,0,7)
  ]),new T.LineBasicMaterial());
  const diagonal=new T.Line(new T.BufferGeometry().setFromPoints([
   new T.Vector3(3,0,0),new T.Vector3(-3,0,7)
  ]),new T.LineBasicMaterial());
  g.add(line(2),line(-2),line(0),diagonal,line(NaN));
  for(const ratio of [.75,1,1.25,2]){
   mask.invalidate();mask.prepare(c,[mesh],800,600,ratio,full);
   expect(mask.prepare(c,[mesh],800,600,ratio,full)).toBe(true);
   mask.paintGrid(g,()=>expect(g.children.map(o=>o.visible)).toEqual([false,false,true,true,true]));
   expect(g.children.every(o=>o.visible)).toBe(true);
  }
  mask.dispose();
 });
 it('continues painting every visible link when only the remote end advances',()=>{
  const {mask,c,mesh}=fixture(),tube=new DynamicTubeTrail(301,.029);
  const points=Array.from({length:245},(_,i)=>({x:-2+i*.04,y:Math.sin(i*.02),z:0}));
  const trail=new T.Mesh(tube.geometry,new T.MeshBasicMaterial());
  trail.name='magnetic-particle-trail-halo';
  mesh.position.x=8;
  const go=(n:number)=>{
   tube.update(points.slice(0,n),p=>p);
   return mask.prepare(c,[mesh,trail],800,600,1,full);
  };
  expect(go(240)).toBe(false);
  for(const n of [241,242,245,245]){
   expect(go(n)).toBe(true);expect(mask.fraction).toBeLessThan(.15);
   mask.paintTrails(()=>{
    const range=tube.geometry.drawRange;
    expect(range.start).toBe(0);expect(range.count).toBeGreaterThanOrEqual(149*36);
    expect(range.count).toBeLessThan((n-1)*36);
    for(const point of points.slice(0,150))expect(mask.overlaps(point.x/4,point.x/4,point.y/3,point.y/3)).toBe(true);
   });
   expect(tube.geometry.drawRange.count).toBe((n-1)*36);
  }
  mask.dispose();tube.geometry.dispose();trail.material.dispose();
 });
});
