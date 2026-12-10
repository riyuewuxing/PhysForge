import * as THREE from 'three';
import {describe,it,expect} from 'vitest';
import {E10StaticDamageCull} from './e10FrameDamage.js';

function scene(){
  const camera=new THREE.PerspectiveCamera(55,2,.1,100);
  camera.position.z=10;camera.updateMatrixWorld(true);
  const group=new THREE.Group();
  const mesh=(x:number,y:number,r=.2,m=new THREE.MeshBasicMaterial())=>{
    const o=new THREE.Mesh(new THREE.BoxGeometry(r,r,r),m);o.position.set(x,y,0);group.add(o);return o;
  };
  const inside=mesh(0,0),outside=mesh(8,1),crossing=mesh(1.1,0,2),alreadyHidden=mesh(-6,0);
  alreadyHidden.visible=false;group.updateMatrixWorld(true);
  const cull=new E10StaticDamageCull(); cull.rebuild(group);
  return {camera,group,cull,inside,outside,crossing,alreadyHidden};
}
const crop={x:180,y:85,width:40,height:30};
describe('E10 damage broad phase, original draw camera',()=>{
  it('only skips outside static boxes, retains partial boxes and prior visibility',()=>{
    const {camera,cull,inside,outside,crossing,alreadyHidden}=scene();
    const view=camera.matrixWorld.clone(),projection=camera.projectionMatrix.clone();
    expect(cull.draw(crop,400,200,camera,()=>{
      expect(inside.visible).toBe(true);expect(crossing.visible).toBe(true);
      expect(outside.visible).toBe(false);expect(alreadyHidden.visible).toBe(false);
    })).toBe(1);
    expect(outside.visible).toBe(true);expect(alreadyHidden.visible).toBe(false);
    expect(camera.matrixWorld.equals(view)).toBe(true);expect(camera.projectionMatrix.equals(projection)).toBe(true);
  });
  it('restores original visibility on a failed draw; full-frame after pan may see the object',()=>{
    const {camera,cull,outside}=scene();
    expect(()=>cull.draw(crop,400,200,camera,()=>{throw Error('paint failed');})).toThrow('paint failed');
    expect(outside.visible).toBe(true);
    expect(cull.draw({x:0,y:0,width:400,height:200},400,200,camera,()=>expect(outside.visible).toBe(true))).toBe(0);
  });
  it('fails open for a transmission material that could reflect elsewhere',()=>{
    const {camera,cull,group,outside}=scene();
    const glass=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshPhysicalMaterial({transmission:1}));
    group.add(glass);group.updateMatrixWorld(true);cull.rebuild(group);
    expect(cull.draw(crop,400,200,camera,()=>expect(outside.visible).toBe(true))).toBe(0);
  });
  it('uses the canvas top-down damage coordinate under orthographic projection',()=>{
    const camera=new THREE.OrthographicCamera(-2,2,1,-1,.1,20);
    camera.position.z=5;camera.updateMatrixWorld(true);
    const group=new THREE.Group(), top=new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.1),new THREE.MeshBasicMaterial());
    const bottom=top.clone();top.position.y=.65;bottom.position.y=-.65;
    group.add(top,bottom);group.updateMatrixWorld(true);
    const cull=new E10StaticDamageCull();cull.rebuild(group);
    expect(cull.draw({x:160,y:10,width:80,height:60},400,200,camera,()=>{
      expect(top.visible).toBe(true);expect(bottom.visible).toBe(false);
    })).toBe(1);
  });
});
