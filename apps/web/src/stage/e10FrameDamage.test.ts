import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { E10FrameDamage } from './e10FrameDamage.js';

const box=(x:number,y=0,z=0,r=.1)=>new THREE.Box3(
  new THREE.Vector3(x-r,y-r,z-r),new THREE.Vector3(x+r,y+r,z+r));
const view=()=>{
  const camera=new THREE.OrthographicCamera(-4,4,3,-3,1,30);
  camera.position.set(0,0,10);camera.lookAt(0,0,0);
  return camera;
};
describe('E10 damage projection preserves all original coverage',()=>{
  it('unions old and new coverage in top-left CSS coordinates and includes MSAA padding',()=>{
    const d=new E10FrameDamage(),camera=view();
    expect(d.update(box(-2,1),camera,'initial',800,600,1)).toBeNull();
    const r=d.update(box(2,-1),camera,'initial',800,600,1);
    expect(r).toEqual({x:187,y:187,width:426,height:226});
    expect(d.update(box(2,-1),camera,'initial',800,600,1)).toEqual({x:587,y:387,width:26,height:26});
  });
  it('forces a full render after resize, DPR, byte-level camera, data and buffer changes',()=>{
    const d=new E10FrameDamage(),camera=view(),b=box(0);
    expect(d.update(b,camera,'a',800,600,1)).toBeNull();
    expect(d.update(b,camera,'a',800,600,1)).not.toBeNull();
    expect(d.update(b,camera,'a',800,600,1.5)).toBeNull();
    expect(d.update(b,camera,'a',801,600,1.5)).toBeNull();
    expect(d.update(b,camera,'b',801,600,1.5)).toBeNull();
    camera.position.x=.00001;
    expect(d.update(b,camera,'b',801,600,1.5)).toBeNull();
    camera.zoom=1.01;camera.updateProjectionMatrix();
    expect(d.update(b,camera,'b',801,600,1.5)).toBeNull();
    d.invalidate();
    expect(d.update(b,camera,'b',801,600,1.5)).toBeNull();
  });
  it('bails out rather than underestimating meshes crossing the camera clip planes',()=>{
    const d=new E10FrameDamage(),camera=view();
    d.update(box(0),camera,'a',800,600,1);
    expect(d.update(box(0,0,8.9,.5),camera,'a',800,600,1)).toBeNull();
    expect(d.update(box(0),camera,'a',800,600,1)).toBeNull();
    expect(d.update(box(0,0,-19.9,.5),camera,'a',800,600,1)).toBeNull();
  });
  it('bounds clipped side pixels, switches to full repaint on huge movement and rejects invalid bounds',()=>{
    const d=new E10FrameDamage(),camera=view();
    d.update(box(-3.99),camera,'a',800,600,1);
    expect(d.update(box(-3.98),camera,'a',800,600,1)?.x).toBe(0);
    const large=new THREE.Box3(new THREE.Vector3(-6,-4,-1),new THREE.Vector3(6,4,1));
    expect(d.update(large,camera,'a',800,600,1)).toBeNull();
    expect(d.update(box(0),camera,'a',800,600,1)).toBeNull();
    expect(d.update(box(NaN),camera,'a',800,600,1)).toBeNull();
    expect(d.update(box(0),camera,'a',800,600,1)).toBeNull();
  });
});

describe('E10 static retention is not an animation frame',()=>{
  it('requires a confirmed full repaint after exit and on return',()=>{
    const d=new E10FrameDamage(),camera=view();
    const step=(x:number)=>{d.update(box(x),camera,'s',800,600,1);return d.canKeepStaticPixels;};
    expect(step(0)).toBe(false);
    d.confirmFullPaint();
    expect(step(-8)).toBe(false);
    expect(step(-9)).toBe(false);
    d.confirmFullPaint();
    expect(step(-10)).toBe(true);
    expect(d.update(box(0),camera,'s',800,600,1)).toBeNull();
    expect(d.canKeepStaticPixels).toBe(false);
    expect(step(8)).toBe(false);
  });
  it('rejects a partially visible moving group, opposite sides and uncertain edges',()=>{
    const d=new E10FrameDamage(),camera=view();
    const draw=(parts:THREE.Box3[])=>{d.update(parts,camera,'s',800,600,1);d.confirmFullPaint();return d.canKeepStaticPixels;};
    expect(draw([box(7),box(8)])).toBe(false);
    expect(draw([box(8),box(9)])).toBe(true);
    for(const parts of [[box(6),box(-7)],[box(6),box(0)],[box(4.11)],[box(NaN)],[]]){
      expect(draw(parts)).toBe(false);expect(draw(parts)).toBe(false);
    }
  });
  it('drops retention on resize, DPR, static identity, pan, projection and context loss',()=>{
    const d=new E10FrameDamage(),camera=view();
    let w=800,s='field',dpr=1;
    const draw=()=>{d.update(box(12),camera,s,w,600,dpr);d.confirmFullPaint();return d.canKeepStaticPixels;};
    expect(draw()).toBe(false);expect(draw()).toBe(true);
    for(const change of [()=>{w++},()=>{dpr=2},()=>{s='other'},()=>{camera.position.y+=.00001},
      ()=>{camera.zoom=1.002;camera.updateProjectionMatrix()},()=>d.invalidate()]){
      change();expect(draw()).toBe(false);expect(draw()).toBe(true);
    }
  });
  it('never treats a near-plane crossing inside the frustum as a clean exterior frame',()=>{
    const camera=new THREE.PerspectiveCamera(52,16/9,.1,80);
    const d=new E10FrameDamage();
    for(const b of [box(10,0,-2),box(11,0,-2),box(0,0,-.1,.2),box(0,0,-.1,.2)]){
      d.update(b,camera,'s',1920,1080,1);d.confirmFullPaint();
      expect(d.canKeepStaticPixels).toBe(b.min.x>10);
    }
  });
});
