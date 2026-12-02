import * as THREE from 'three';
import {describe,it,expect} from 'vitest';
import {createWorldMapper,resolvePluginParams} from '@physforge/sim-sdk';
import {stseEmDevicesSuitePlugin} from '@physforge/simulations/stse-em-devices-suite';
import {astroOrbitalMechanicsPlugin,orbitDisplayXY,orbitalBurnMarkers,orbitDisplayVelocity,orbitAnalyticalGuide} from '@physforge/simulations/astro-orbital-mechanics';
import {magnetic3dDisplayPoint} from '@physforge/simulations/em-3d-magnetic-fields';
import type {EmDevicesParams} from '../../../../simulations/stse-em-devices-suite/engine.js';
import {deviceDiagramPoint,getDeviceSchematic,deeOutline} from '../../../../simulations/stse-em-devices-suite/deviceGeometry.js';
import type {AstroOrbitalParams} from '../../../../simulations/astro-orbital-mechanics/engine.js';
import {CameraMorphController,alignedCanvasViewport} from './cameraMorphController.js';
import {createRemainingFlagshipScene,deviceDisplayPoint,orbitDisplayPoint} from './remainingFlagshipScenes.js';

describe('remaining planar flagship projections',()=>{
  it('S02 projects the actual normalized particle and cleans up all scene children',()=>{
    const p=stseEmDevicesSuitePlugin,params=resolvePluginParams<EmDevicesParams>(p.paramSchema,{device:'cyclotron'});
    const s=p.engine.createInitialState(params),scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    driver.sync(s,params,new Set(['main']));
    const object=scene.getObjectByName('device-particle')!;
    expect(object.position.distanceTo(deviceDisplayPoint(s.particlePos.x,s.particlePos.y))).toBeLessThan(1e-9);
    const camera=new CameraMorphController(p.spatial3D,1440,900);camera.startMorphTo(1,0,0);
    const a=camera.project3DToScreen(object.position),b=createWorldMapper(alignedCanvasViewport(camera.get2DAlignMetrics())).toScreen(-0.25+0.7*s.particlePos.x,0.7*s.particlePos.y);
    expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeLessThan(0.5);
    expect(scene.getObjectByName('dee-left')).toBeDefined();
    driver.dispose();expect(scene.children.length).toBe(0);
  });
  it('switches all six S02 device structures and projects their shared schematic geometry',()=>{
    const p=stseEmDevicesSuitePlugin,scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    const devices=[
      ['velocity-selector','selector-chamber'],['mass-spectrometer','spectrometer-analyzer'],
      ['cyclotron','dee-left'],['hall-sensor','hall-semiconductor'],
      ['mhd-generator','mhd-load'],['em-flowmeter','flowmeter-pipe']
    ] as const;
    const camera=new CameraMorphController(p.spatial3D,1280,800);camera.startMorphTo(1,0,0);
    const mapper=createWorldMapper(alignedCanvasViewport(camera.get2DAlignMetrics()));
    let previous:string|null=null;
    for(const [device,expected] of devices){
      const params=resolvePluginParams<EmDevicesParams>(p.paramSchema,{device}),state=p.engine.createInitialState(params);
      driver.sync(state,params,new Set(['main']));
      if(previous)expect(scene.getObjectByName(previous)).toBeUndefined();
      previous=expected;
      const diagram=getDeviceSchematic(device);
      for(const part of diagram.parts){
        const object=scene.getObjectByName(part.id);
        expect(object,part.id).toBeDefined();
        const projected=camera.project3DToScreen(object!.position),canvas=mapper.toScreen(part.x,part.y);
        expect(Math.hypot(projected.x-canvas.x,projected.y-canvas.y),part.id).toBeLessThan(0.5);
      }
      const particle=scene.getObjectByName('device-particle')!;
      const q=deviceDiagramPoint(state.particlePos.x,state.particlePos.y);
      expect(particle.position.distanceTo(new THREE.Vector3(q.x,0,-q.y))).toBeLessThan(1e-9);
      const ir=p.exportDiagramIR?.(state,params);
      expect(ir?.primitives.filter(item=>item.kind==='fieldMarker')).toHaveLength(diagram.fields.length);
      expect(ir?.primitives.filter(item=>item.kind==='rect'||item.kind==='polyline')).toHaveLength(diagram.parts.length);
      expect(ir?.primitives.find(item=>item.kind==='circle')).toMatchObject({cx:q.x,cy:q.y});
      const field=scene.getObjectByName('device-field-0')!;
      expect(new THREE.Vector3(0,1,0).applyQuaternion(field.quaternion).y).toBeCloseTo(1);
    }
    driver.dispose();expect(scene.children.length).toBe(0);
  });
  it('D-shaped footprints open into the same central gap',()=>{
    const [left,right]=getDeviceSchematic('cyclotron').parts;
    expect(left&&right).toBeTruthy();
    const l=deeOutline(left!),r=deeOutline(right!);
    expect(Math.max(...l.map(p=>p.x))).toBeCloseTo(-0.29,12);
    expect(Math.min(...r.map(p=>p.x))).toBeCloseTo(-0.21,12);
  });
  it('incident selector forces use positive particle charge, not Hall carrier type',()=>{
    const p=stseEmDevicesSuitePlugin,params=resolvePluginParams<EmDevicesParams>(p.paramSchema,{
      device:'velocity-selector',carrierType:'electron',eFieldVPerM:2e5,bFieldT:1,particleSpeedMps:2e5
    });
    const state=p.engine.createInitialState(params);
    const forces=p.getForceVectors!(state,params);
    expect(forces[0]!.force.y).toBeGreaterThan(0);
    expect(forces[1]!.force.y).toBeLessThan(0);
    expect(forces[0]!.force.y+forces[1]!.force.y).toBeCloseTo(0,20);
    expect(p.getForceVectors!(state,{...params,carrierType:'hole'})).toEqual(forces);
  });
  it('M10 renders only actual burn events and transforms each genuine historical sample',()=>{
    const p=astroOrbitalMechanicsPlugin,params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'hohmann-transfer'});
    const scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    const initial=p.engine.createInitialState(params);
    driver.sync(initial,params,new Set(['orbit']));
    expect(scene.getObjectByName('orbital-burn-1')).toBeDefined();
    expect(scene.getObjectByName('orbital-burn-2')).toBeUndefined();
    const event={id:'hohmann-burn-2-test',time:1,label:'burn',position:{x:-2.4,y:0},metrics:{deltaV2SI:1000}};
    const next={...initial,events:[...initial.events,event]};
    const marker=orbitalBurnMarkers(next,params).find(burn=>burn.index===2)!;
    expect(marker.x).toBe(-2.4);expect(marker.dy).toBeCloseTo(-1);
    driver.sync(next,params,new Set(['orbit']));
    expect(scene.getObjectByName('orbital-burn-2')?.position.x).toBe(-2.4);
    const binary=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'binary-lagrange'});
    const state=p.engine.step(p.engine.createInitialState(binary),binary,1).nextState;
    driver.sync(state,binary,new Set(['orbit','corotatingView']));
    expect(scene.getObjectByName('orbital-burn-1')).toBeUndefined();
    const line=scene.getObjectByName('engine-trail') as THREE.Line;
    expect(line.visible).toBe(true);
    expect(line.geometry.drawRange.count).toBe(state.trailNorm.length);
    const positions=line.geometry.getAttribute('position');
    state.trailNorm.forEach((point,i)=>{
      const expected=orbitDisplayPoint(point.x,point.y,point.tNorm,true);
      expect(new THREE.Vector3().fromBufferAttribute(positions,i).distanceTo(expected)).toBeLessThan(1e-6);
    });
    driver.sync(state,binary,new Set(['orbit']));
    state.trailNorm.forEach((point,i)=>expect(new THREE.Vector3().fromBufferAttribute(positions,i).distanceTo(orbitDisplayPoint(point.x,point.y,0,false))).toBeLessThan(1e-6));
    const v=orbitDisplayVelocity(state,true);
    const expected=orbitDisplayXY(state.vxNorm+state.yNorm,state.vyNorm-state.xNorm,state.tNorm,true);
    expect(v).toEqual(expected);
    driver.dispose();
  });
  it('M10 co-rotating mode uses the same projection as the 2D view',()=>{
    const p=astroOrbitalMechanicsPlugin,params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'binary-lagrange'});
    const initial=p.engine.createInitialState(params),s={...initial,tNorm:0.61,xNorm:0.3,yNorm:0.9};
    const scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    driver.sync(s,params,new Set(['orbit','corotatingView']));
    const body=scene.getObjectByName('orbiting-body')!;
    expect(body.position.distanceTo(orbitDisplayPoint(s.xNorm,s.yNorm,s.tNorm,true))).toBeLessThan(1e-9);
    const camera=new CameraMorphController(p.spatial3D,1280,720);camera.startMorphTo(1,0,0);
    const a=camera.project3DToScreen(body.position),c=Math.cos(-s.tNorm),sin=Math.sin(-s.tNorm);
    const b=createWorldMapper(alignedCanvasViewport(camera.get2DAlignMetrics())).toScreen(s.xNorm*c-s.yNorm*sin,s.xNorm*sin+s.yNorm*c);
    expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeLessThan(0.5);
    driver.dispose();expect(scene.children.length).toBe(0);
  });
  it('M10 shared conic guide keeps physical ellipse, parabola and transfer distinct',()=>{
    const p=astroOrbitalMechanicsPlugin;
    for(const v0Ratio of [.7,1,1.2,1.41,Math.SQRT2,1.45]){
      const params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'kepler-ellipse',v0Ratio});
      const guide=orbitAnalyticalGuide(params)!;
      expect(guide.points.length).toBeGreaterThan(10);
      expect(guide.closed).toBe(v0Ratio<Math.SQRT2&&v0Ratio*v0Ratio/(1-Math.abs(v0Ratio*v0Ratio-1))<=6);
      for(const pt of guide.points)expect(Math.hypot(pt.x,pt.y)+(v0Ratio*v0Ratio-1)*pt.x).toBeCloseTo(v0Ratio*v0Ratio,10);
    }
    const params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'hohmann-transfer',r2OverR1:2.4});
    const guide=orbitAnalyticalGuide(params)!;
    expect(guide.closed).toBe(false);expect(guide.points[0]!.x).toBeCloseTo(1,12);expect(guide.points.at(-1)!.x).toBeCloseTo(-2.4,12);
    expect(guide.points.every(pt=>pt.y>=-1e-12)).toBe(true);
  });
  it('M10 analytical Kepler orbit passes through the initial body and rebuilds with orbital speed',()=>{
    const p=astroOrbitalMechanicsPlugin;
    const params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'kepler-ellipse',r1Ratio:1.3,v0Ratio:1.2});
    const state=p.engine.createInitialState(params),scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    driver.sync(state,params,new Set(['orbit']));

    const orbit=scene.getObjectByName('kepler-analytical-orbit') as THREE.LineLoop;
    const body=scene.getObjectByName('orbiting-body') as THREE.Mesh;
    expect(orbit).toBeInstanceOf(THREE.LineLoop);
    expect(scene.getObjectByName('primary-star-halo')).toBeInstanceOf(THREE.Mesh);
    expect(body.position.distanceTo(new THREE.Vector3(1,0,0))).toBeLessThan(1e-12);
    const positions=orbit.geometry.getAttribute('position');
    expect(new THREE.Vector3().fromBufferAttribute(positions,0).distanceTo(body.position)).toBeLessThan(1e-6);

    const camera=new CameraMorphController(p.spatial3D,1280,720);camera.startMorphTo(1,0,0);
    const a=camera.project3DToScreen(body.position);
    const b=createWorldMapper(alignedCanvasViewport(camera.get2DAlignMetrics())).toScreen(state.xNorm,state.yNorm);
    expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeLessThan(0.5);

    const slower=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'kepler-ellipse',r1Ratio:1.3,v0Ratio:0.9});
    driver.sync(p.engine.createInitialState(slower),slower,new Set(['orbit']));
    const updated=scene.getObjectByName('kepler-analytical-orbit') as THREE.LineLoop;
    expect(updated).not.toBe(orbit);
    expect(updated.geometry.getAttribute('position').getZ(32)).not.toBeCloseTo(positions.getZ(32),4);

    driver.dispose();expect(scene.children.length).toBe(0);
  });
});

describe('S02 and M10 scene-owned resources',()=>{
  type Resource=THREE.BufferGeometry|THREE.Material|THREE.Texture;
  function observe(scene:THREE.Scene){
    const disposal=new Map<Resource,number>();
    const observeResource=(resource:Resource)=>{
      if(disposal.has(resource))return;
      disposal.set(resource,0);
      resource.addEventListener('dispose',()=>disposal.set(resource,disposal.get(resource)!+1));
    };
    function capture(){
      const active=new Set<Resource>();
      scene.traverse(object=>{
        if(object instanceof THREE.Mesh||object instanceof THREE.Line)active.add(object.geometry);
        // Sprite geometry is a Three.js module singleton, not driver-owned.
        if(object instanceof THREE.Mesh||object instanceof THREE.Line||object instanceof THREE.Sprite){
          for(const material of Array.isArray(object.material)?object.material:[object.material]){
            active.add(material);
            for(const value of Object.values(material))if(value instanceof THREE.Texture)active.add(value);
          }
        }
      });
      for(const resource of active)observeResource(resource);
      return new Map([...active].map(resource=>[resource,disposal.get(resource)!]));
    }
    function checkRetired(before:Map<Resource,number>){
      const after=capture();
      for(const [resource,count] of before)if(!after.has(resource)){
        expect(disposal.get(resource),resource.type+' '+resource.uuid).toBeGreaterThan(count);
      }
      return after;
    }
    return {capture,checkRetired,disposal};
  }
  it('S02 releases removed geometry/material on device rebuild and owned sprite texture on exit',()=>{
    const p=stseEmDevicesSuitePlugin,scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    const audit=observe(scene);
    let active=audit.capture();
    for(const device of ['velocity-selector','mass-spectrometer','cyclotron','hall-sensor','mhd-generator','em-flowmeter','cyclotron'] as const){
      const params=resolvePluginParams<EmDevicesParams>(p.paramSchema,{device});
      driver.sync(p.engine.createInitialState(params),params,new Set(['main']));
      active=audit.checkRetired(active);
    }
    expect([...active.keys()].filter(resource=>resource instanceof THREE.Texture)).toHaveLength(1);
    driver.dispose();
    expect(audit.checkRetired(active).size).toBe(0);
    expect(scene.children.length).toBe(0);
  });
  it('M10 releases removed guides/contours/burns and owned stellar texture on exit',()=>{
    const p=astroOrbitalMechanicsPlugin,scene=new THREE.Scene(),driver=createRemainingFlagshipScene(p.meta.id,scene)!;
    const audit=observe(scene);let active=audit.capture();
    const cases=[
      {mode:'kepler-ellipse',v0Ratio:1.2},
      {mode:'hohmann-transfer',r2OverR1:2.4},
      {mode:'binary-lagrange',massRatioQ:.2},
      {mode:'binary-lagrange',massRatioQ:.35},
      {mode:'kepler-ellipse',v0Ratio:.9}
    ] as const;
    for(const overrides of cases){
      const params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,overrides);
      const state=p.engine.createInitialState(params);
      driver.sync(state,params,new Set(['orbit','corotatingView','rocheIsolines','keplerSectors']));
      active=audit.checkRetired(active);
    }
    expect([...active.keys()].filter(resource=>resource instanceof THREE.Texture)).toHaveLength(1);
    driver.dispose();
    expect(audit.checkRetired(active).size).toBe(0);
    expect(scene.children.length).toBe(0);
  });
});

describe('spatial physical vector projections',()=>{
  it('E10 side view is a proper rotation, not a mirror of the Lorentz cross product',()=>{
    const v=new THREE.Vector3(2,-3,1), b=new THREE.Vector3(-1,2,4);
    const project=(p:THREE.Vector3)=>{const q=magnetic3dDisplayPoint(p);return new THREE.Vector3(q.x,q.y,q.z);};
    expect(project(v).cross(project(b)).distanceTo(project(v.clone().cross(b)))).toBeLessThan(1e-12);
    expect(project(v).length()).toBeCloseTo(v.length(),12);
    expect(project(v).x).toBe(v.z);
    expect(project(v).y).toBe(v.y);
  });
  it('M10 binary gravity follows both moving stars in either display frame',()=>{
    const p=astroOrbitalMechanicsPlugin,params=resolvePluginParams<AstroOrbitalParams>(p.paramSchema,{mode:'binary-lagrange',massRatioQ:0.2});
    const s={...p.engine.createInitialState(params),tNorm:0.71,xNorm:0.35,yNorm:0.85};
    const inertial=p.getForceVectors!(s,params,new Set(['orbit']));
    const rotating=p.getForceVectors!(s,params,new Set(['orbit','corotatingView']));
    expect(inertial).toHaveLength(2);
    const primaries=[-0.2,0.8];
    for(let i=0;i<2;i++){
      const a=inertial[i]!,b=rotating[i]!,radius=primaries[i]!;
      const dx=radius*Math.cos(s.tNorm)-s.xNorm,dy=radius*Math.sin(s.tNorm)-s.yNorm;
      expect((a.force.x*dx+a.force.y*dy)/(Math.hypot(a.force.x,a.force.y)*Math.hypot(dx,dy))).toBeCloseTo(1,12);
      const expected=orbitDisplayXY(a.force.x,a.force.y,s.tNorm,true);
      expect(b.force.x).toBeCloseTo(expected.x,12);
      expect(b.force.y).toBeCloseTo(expected.y,12);
      expect(b.origin).toEqual(orbitDisplayXY(s.xNorm,s.yNorm,s.tNorm,true));
    }
    expect(p.referenceFrames![0]!.getOrigin(s,params,new Set(['corotatingView']))).toEqual(rotating[0]!.origin);
  });
});
