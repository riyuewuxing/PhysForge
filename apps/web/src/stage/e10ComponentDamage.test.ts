import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {E10FrameDamage} from './e10FrameDamage.js';
const camera=()=>{const c=new THREE.OrthographicCamera(-4,4,3,-3,1,40);c.position.set(7,5,10);c.lookAt(0,0,0);c.updateMatrixWorld();return c;};
const box=(p:THREE.Vector3,r=.12)=>new THREE.Box3(p.clone().addScalar(-r),p.clone().addScalar(r));
describe('E10 coherent damage projection, not a quality/decimation switch',()=>{
  it('tightly contains every projected corner and the segment between depths',()=>{
    const c=camera(),u=c.position.clone().normalize(),a=box(u.clone().multiplyScalar(-1.9)),b=box(u.clone().multiplyScalar(1.7)),empty=new THREE.Box3();
    const d=new E10FrameDamage(),old=new E10FrameDamage(),parts=[a,empty,b],union=a.clone().union(b);
    expect(d.update(parts,c,'e',800,600,1)).toBeNull();expect(old.update(union,c,'e',800,600,1)).toBeNull();
    const r=d.update(parts,c,'e',800,600,1)!,s=old.update(union,c,'e',800,600,1)!;expect(r).not.toBeNull();expect(s).not.toBeNull();
    expect(r.width*r.height).toBeLessThan(s.width*s.height*.2);
    for(const bounds of [a,b])for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      const q=new THREE.Vector3(x,y,z).project(c),sx=(1+q.x)*400,sy=(1-q.y)*300;
      expect(sx).toBeGreaterThanOrEqual(r.x+2);expect(sx).toBeLessThanOrEqual(r.x+r.width-2);
      expect(sy).toBeGreaterThanOrEqual(r.y+2);expect(sy).toBeLessThanOrEqual(r.y+r.height-2);
    }
  });
  it('falls back for an eye/near-plane crossing component and clears the preceding stamp',()=>{
    const c=camera(),normal=[box(new THREE.Vector3())],d=new E10FrameDamage();
    d.update(normal,c,'e',800,600,2);expect(d.update(normal,c,'e',800,600,2)).not.toBeNull();
    expect(d.update([...normal,box(c.position,.8)],c,'e',800,600,2)).toBeNull();
    expect(d.update(normal,c,'e',800,600,2)).toBeNull();
  });
  it('preserves old footprint after disappearances and invalidates all-empty/NaN lists',()=>{
    const c=camera(),d=new E10FrameDamage(),a=box(new THREE.Vector3(-.9,0,0)),b=box(new THREE.Vector3(.9,0,0));
    d.update([a,b],c,'e',800,600,1);const both=d.update([a,b],c,'e',800,600,1);
    expect(d.update([a,new THREE.Box3()],c,'e',800,600,1)).toEqual(both);
    expect(d.update([a],c,'e',800,600,1)!.width).toBeLessThan(both!.width);
    expect(d.update([],c,'e',800,600,1)).toBeNull();
    expect(d.update([box(new THREE.Vector3(NaN,0,0))],c,'e',800,600,1)).toBeNull();
  });
});
