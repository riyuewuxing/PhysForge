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
