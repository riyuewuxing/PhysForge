import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { e10FluxRole, e10FrameSamples, E10ParticleProjection, e10ProjectedCloudOverlaps, placeE10ScreenLabels } from './e10SceneFocus.js';

const camera = () => {
  const c = new THREE.PerspectiveCamera(60, 1, 1, 30);
  c.position.set(0,0,10); c.lookAt(0,0,0); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
  return c;
};
const box = (z:number) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1,1,.5), new THREE.MeshBasicMaterial());
  mesh.position.z=z; mesh.updateMatrixWorld(true); return mesh;
};
const origin = new THREE.Vector3(0,0,0);
describe('E10 physical meridian, scene visibility and annotation contract',()=>{
  it('emphasizes the actual z-y meridian of a finite solenoid without relabelling other models',()=>{
    expect(e10FluxRole('finite-solenoid',[{x:0,y:2,z:0}])).toBe('meridian');
    expect(e10FluxRole('finite-solenoid',[{x:2,y:0,z:0}])).toBe('context');
    expect(e10FluxRole('single-loop',[{x:2,y:0,z:0}])).toBe('meridian');
    expect(e10FluxRole('finite-solenoid',[])).toBe('meridian');
  });
  it('uses the original body/domain samples and falls back to the domain if the body is empty',()=>{
    const body=[{x:1}],domain=[{x:1},{x:2}];
    expect(e10FrameSamples('body',body,domain)).toBe(body);
    expect(e10FrameSamples('domain',body,domain)).toBe(domain);
    expect(e10FrameSamples('body',[],domain)).toBe(domain);
  });
  it('projects the center without moving the particle and only reports front visible conductors',()=>{
    const c=camera(),probe=new E10ParticleProjection(),front=box(4),back=box(-4);
    const clear=probe.read(origin,.1,c,[back],400,400);
    expect(clear).toMatchObject({visible:true,occluded:false,x:200,y:200,hitDistance:null});
    const blocked=probe.read(origin,.1,c,[front,back],400,400);
    expect(blocked.visible).toBe(true);expect(blocked.occluded).toBe(true);
    expect(blocked.hitDistance).toBeLessThan(blocked.centerDistance!);
    front.visible=false;
    expect(probe.read(origin,.1,c,[front,back],400,400).occluded).toBe(false);
    expect(origin.toArray()).toEqual([0,0,0]);
  });
  it('ignores a conductor entirely before the near plane and rejects offscreen or rear centers',()=>{
    const c=camera(),probe=new E10ParticleProjection(),clipped=box(9.5);
    expect(probe.read(origin,.1,c,[clipped],400,400).occluded).toBe(false);
    expect(probe.read(new THREE.Vector3(50,0,0),.1,c,[],400,400).visible).toBe(false);
    expect(probe.read(new THREE.Vector3(0,0,11),.1,c,[],400,400).visible).toBe(false);
  });
  it('detects an actual projected sample in an overlay, but not a sample behind the camera',()=>{
    const c=camera(),r={left:190,right:210,top:190,bottom:210};
    expect(e10ProjectedCloudOverlaps([{x:0,y:0,z:0}],c,400,400,r,0)).toBe(true);
    expect(e10ProjectedCloudOverlaps([{x:3,y:0,z:0}],c,400,400,r,0)).toBe(false);
    expect(e10ProjectedCloudOverlaps([{x:0,y:0,z:11}],c,400,400,r,0)).toBe(false);
  });
  it('places distinct annotation boxes clear of the measured HUD without mutating input',()=>{
    const labels=[{id:'B',x:100,y:100,width:40,height:20},{id:'v',x:100,y:100,width:40,height:20}];
    const obstacle={left:75,right:125,top:75,bottom:125},m=6;
    const placed=placeE10ScreenLabels(labels,200,200,[obstacle],m);
    const boxes=placed.map(l=>({left:l.x-l.width/2,right:l.x+l.width/2,top:l.y-l.height/2,bottom:l.y+l.height/2}));
    const apart=(a:typeof obstacle,b:typeof obstacle)=>a.right<=b.left-m||a.left>=b.right+m||a.bottom<=b.top-m||a.top>=b.bottom+m;
    expect(placed.map(l=>l.id)).toEqual(['B','v']);
    expect(boxes.every(b=>b.left>=m&&b.right<=200-m&&b.top>=m&&b.bottom<=200-m&&apart(b,obstacle))).toBe(true);
    expect(apart(boxes[0]!,boxes[1]!)).toBe(true);
    expect(labels.map(l=>[l.x,l.y])).toEqual([[100,100],[100,100]]);
  });
});
