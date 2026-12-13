import * as T from 'three';
import {describe,it,expect} from 'vitest';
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
