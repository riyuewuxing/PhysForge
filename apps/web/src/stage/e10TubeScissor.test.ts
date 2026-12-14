import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {E10TubeScissor} from './e10TubeScissor.js';

import {DynamicTubeTrail} from './dynamicTubeTrail.js';

function fixture() {
  const camera = new THREE.PerspectiveCamera(50, 4/3, .1, 40);
  camera.position.set(0,0,6);
  camera.updateMatrixWorld(true);
  const tube = new THREE.TubeGeometry(new THREE.LineCurve3(
    new THREE.Vector3(-2,0,0), new THREE.Vector3(2,0,0)), 80,.1,10,false);
  const mesh = new THREE.Mesh(tube,new THREE.MeshBasicMaterial({transparent:true}));
  const group = new THREE.Group(); group.add(mesh); group.updateMatrixWorld(true);
  return {group,mesh,tube,camera,scissor:new E10TubeScissor()};
}
const clip = {x:350,y:270,width:100,height:60};

describe('E10 restored index intervals on preserved scissored renders',()=>{
  it('keeps every potentially visible indexed triangle over both projections and noninteger scales',()=>{
    const {tube,camera,mesh,group,scissor} = fixture();
    const ortho = new THREE.OrthographicCamera(-3,3,2.25,-2.25,.01,50);
    ortho.position.copy(camera.position); ortho.updateMatrixWorld(true);
    const index=tube.index!,position=tube.getAttribute('position');
    let narrowed=0, seen=0, missed=0;
    for (const view of [camera,ortho]) for (const dpr of [.75,1,1.25,2]) for (const angle of [0,.4,1.05]) {
      mesh.rotation.y=angle;mesh.rotation.z=.36*angle;group.updateMatrixWorld(true);
      for (const x of [120,246,368,479,660]) {
        const box={...clip,x};
        scissor.render(group,view,box,800,600,dpr,()=>{
          const {start,count}=tube.drawRange;
          if(count<index.count)narrowed++;
          for(let i=0;i<index.count;i+=3){
            const pts=[0,1,2].map(k=>new THREE.Vector3().fromBufferAttribute(position,index.getX(i+k))
              .applyMatrix4(mesh.matrixWorld).project(view));
            const xx=pts.map(p=>(p.x+1)*400), yy=pts.map(p=>(1-p.y)*300);
            if(Math.max(...xx)<x-2||Math.min(...xx)>x+box.width+2||
               Math.max(...yy)<box.y-2||Math.min(...yy)>box.y+box.height+2)continue;
            seen++;
            if(start>i||start+count<i+3)missed++;
          }
        });
        expect(tube.drawRange).toEqual({start:0,count:Infinity});
      }
    }
    expect(seen).toBeGreaterThan(1000);expect(narrowed).toBeGreaterThan(60);expect(missed).toBe(0);
  });
  it('refreshes projected ranges on camera and vertex changes; restores picking after an exception',()=>{
    const {tube,camera,group,scissor} = fixture();
    const range=()=>{let value=NaN;scissor.render(group,camera,clip,800,600,1,()=>{value=tube.drawRange.count;});return value;};
    expect(range()).toBeGreaterThan(0);
    camera.position.x=3;camera.updateMatrixWorld(true);expect(range()).toBe(0);
    tube.translate(3,0,0);expect(range()).toBeGreaterThan(0);
    expect(()=>scissor.render(group,camera,clip,800,600,1,()=>{throw new Error('lost');})).toThrow('lost');
    expect(tube.drawRange).toEqual({start:0,count:Infinity});
  });
  it('uses the original interval on near plane crossing, NaN and explicit partial draws',()=>{
    const {tube,camera,group,scissor} = fixture();
    const read=()=>{let result=NaN;scissor.render(group,camera,clip,800,600,1,()=>{result=tube.drawRange.count;});return result;};
    tube.translate(0,0,5.9);expect(read()).toBe(Infinity);
    tube.translate(0,0,-5.9);
    const pos=tube.getAttribute('position');pos.setX(0,NaN);pos.needsUpdate=true;
    expect(read()).toBe(Infinity);tube.setDrawRange(30,60);expect(read()).toBe(60);
    expect(tube.drawRange).toEqual({start:30,count:60});
  });
  it('does not alter the actual index, vertex bytes, primitive ordering or non-tube meshes',()=>{
    const {tube,group,scissor,camera}=fixture(),index=tube.index!,pos=tube.getAttribute('position');
    const indices=Array.from(index.array),vertices=Array.from(pos.array);
    const cone=new THREE.Mesh(new THREE.ConeGeometry());group.add(cone);group.updateMatrixWorld(true);
    scissor.render(group,camera,clip,800,600,1,()=>{
      expect(tube.drawRange.count).toBeLessThan(index.count);
      expect(cone.geometry.drawRange.count).toBe(Infinity);
      expect(tube.index).toBe(index);
      expect(Array.from(index.array)).toEqual(indices);expect(Array.from(pos.array)).toEqual(vertices);
    });
  });
});

describe('ordered E10 disjoint projection runs',()=>{
  it('retains every potentially covering triangle on separated arcs and restores the mesh on throw',()=>{
    const {group,camera,mesh,scissor} = fixture();
    const points=Array.from({length:64},(_,i)=>new THREE.Vector3(
      2*Math.cos(i*Math.PI/32), 1.4*Math.sin(i*Math.PI/32),0));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,true),256,.04,6,true);
    mesh.geometry=g;
    const old=mesh.material;
    group.updateMatrixWorld(true);
    const index=g.index!, pos=g.getAttribute('position');
    let runs=0, rejected=0, matches=0, missing=0;
    expect(()=>scissor.render(group,camera,{x:378,y:0,width:44,height:600},800,600,1,()=>{
      runs=g.groups.length;
      for(let i=0;i<index.count;i+=3) {
        const xx=[0,1,2].map(j=>(new THREE.Vector3().fromBufferAttribute(pos,index.getX(i+j)).project(camera).x+1)*400);
        const keep=g.groups.some(h=>i>=h.start&&i+3<=h.start+h.count);
        if(!keep)rejected++;
        if(Math.max(...xx)<376||Math.min(...xx)>424)continue;
        matches++; if(!keep)missing++;
      }
      throw Error('restoration');
    })).toThrow('restoration');
    expect(runs).toBeGreaterThan(1);expect(rejected).toBeGreaterThan(1000);
    expect(matches).toBeGreaterThan(40);expect(missing).toBe(0);
    expect(mesh.material).toBe(old);expect(g.groups).toEqual([]);
    expect(g.drawRange).toEqual({start:0,count:Infinity});
    old.side=THREE.DoubleSide;
    scissor.render(group,camera,{x:378,y:0,width:44,height:600},800,600,1,()=>{
      expect(mesh.material).toBe(old);expect(g.groups).toEqual([]);
    });
  });
  it('only masks an already disjoint visible cone during draw and does not mask children',()=>{
    const {group,camera,scissor}=fixture();
    const cone=new THREE.Mesh(new THREE.ConeGeometry(.02,.04,8),new THREE.MeshBasicMaterial());
    cone.position.set(-2,0,0);group.add(cone);group.updateMatrixWorld(true);
    scissor.render(group,camera,clip,800,600,1,()=>expect(cone.visible).toBe(false));
    expect(cone.visible).toBe(true);
    cone.add(new THREE.Object3D());
    scissor.render(group,camera,clip,800,600,1,()=>expect(cone.visible).toBe(true));
  });
});

describe('E10 sparse static render stream',()=>{
  it('keeps the exact ordered subsequence, full sort bounds, original picking and disposal on throw',()=>{
    const {mesh,tube,group,camera,scissor}=fixture();
    const index=tube.index!,pos=tube.getAttribute('position'),material=mesh.material;
    const snapshot=Array.from(index.array),columns=[-.44,-.25,-.13,-.01,.09,.25,.4,.49];
    const coverage={overlaps:(l:number,r:number)=>columns.some(x=>x>=l&&x<=r)};
    const view={x:0,y:0,width:800,height:600};
    let disposed=0;
    for(const angle of [0,.7,.16]){
      mesh.rotation.y=angle;group.updateMatrixWorld(true);
      const expected:number[]=[];
      for(let i=0;i<index.count;i+=3){
        const ids=snapshot.slice(i,i+3);
        const xx=ids.map(j=>new THREE.Vector3().fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld).project(camera).x);
        if(coverage.overlaps(Math.min(...xx)-.01,Math.max(...xx)+.01))expected.push(...ids);
      }
      expect(expected.length).toBeGreaterThan(100);
      expect(expected.length).toBeLessThan(index.count/2);
      expect(()=>scissor.render(group,camera,view,800,600,1,()=>{
        const g=mesh.geometry;
        expect(g).not.toBe(tube);
        expect(g.boundingSphere).toBe(tube.boundingSphere);
        expect(g.getAttribute('position')).toBe(pos);
        expect(mesh.material).toBe(material);
        expect(Array.from(g.index!.array.slice(0,g.drawRange.count))).toEqual(expected);
        if(!angle)g.addEventListener('dispose',()=>disposed++);
        throw Error('stream exception');
      },coverage)).toThrow('stream exception');
      expect(mesh.geometry).toBe(tube);expect(tube.index).toBe(index);
      expect(Array.from(index.array)).toEqual(snapshot);
    }
    scissor.render(group,camera,view,800,600,1,()=>expect(mesh.visible).toBe(false),{overlaps:()=>false});
    expect(mesh.visible).toBe(true);
    tube.dispose();expect(disposed).toBe(1);
  });
  it('does not stream wireframes, clipped tubes or unsupported material sides',()=>{
    const {mesh,tube,group,camera,scissor}=fixture();
    const coverage={overlaps:()=>true};
    const run=()=>scissor.render(group,camera,clip,800,600,1,()=>expect(mesh.geometry).toBe(tube),coverage);
    mesh.material.wireframe=true;run();
    mesh.material.wireframe=false;mesh.material.side=THREE.DoubleSide;run();
    mesh.material.side=THREE.FrontSide;tube.translate(0,0,5.91);run();
  });
});

describe('E10 conservative projected winding and upload reuse',()=>{
  it('does not remove a possible front face or thin silhouette and reuses unchanged GPU prefixes',()=>{
    const {mesh,tube,group,camera,scissor}=fixture();
    const index=tube.index!,pos=tube.getAttribute('position');
    const viewport={x:0,y:0,width:800,height:600},all={overlaps:()=>true};
    const restore=()=>expect(mesh.geometry).toBe(tube);
    const run=(f:()=>void)=>scissor.render(group,camera,viewport,800,600,1,f,all,true);
    let initialSize=0,revision=0;
    run(()=>{
      const g=mesh.geometry;
      expect(g).not.toBe(tube);
      initialSize=g.drawRange.count;revision=g.index!.version;
      expect(initialSize).toBeGreaterThan(0);
      expect(initialSize).toBeLessThan(index.count);
      const kept=new Set<string>();
      for(let j=0;j<initialSize;j+=3)kept.add(Array.from(g.index!.array.slice(j,j+3)).join(':'));
      let missed=0,omitted=0;
      for(let j=0;j<index.count;j+=3){
        const ids=Array.from(index.array.slice(j,j+3));
        if(kept.has(ids.join(':')))continue;
        const p=ids.map(v=>new THREE.Vector3().fromBufferAttribute(pos,v).project(camera));
        const u=p[1]!.sub(p[0]!),v=p[2]!.sub(p[0]!);
        if(u.x*v.y-u.y*v.x>=0)missed++;
        omitted++;
      }
      expect(missed).toBe(0);expect(omitted).toBeGreaterThan(20);
    });
    restore();run(()=>expect(mesh.geometry.index!.version).toBe(revision));restore();
    mesh.scale.x=-1;group.updateMatrixWorld(true);run(restore);
    mesh.scale.x=1;group.updateMatrixWorld(true);mesh.material.side=THREE.BackSide;run(restore);
    mesh.material.side=THREE.FrontSide;
    scissor.render(group,camera,viewport,800,600,1,restore,all,false);
    tube.translate(0,0,5.9);run(restore);
  });
  it('takes the original immutable index for one contiguous projected interval',()=>{
    const {mesh,tube,group,camera,scissor}=fixture();
    const pos=tube.getAttribute('position'),idx=tube.index!;
    // A deliberately wide equal-height test strip intersects complete rings.
    const keep={overlaps:(l:number,r:number)=>l<=.04&&r>=-.04};
    const ortho=new THREE.OrthographicCamera(-3,3,2.25,-2.25,.01,50);
    ortho.position.copy(camera.position);ortho.updateMatrixWorld(true);
    scissor.render(group,ortho,{x:0,y:0,width:800,height:600},800,600,1,()=>{
      expect(mesh.geometry).toBe(tube);expect(mesh.geometry.index).toBe(idx);
      expect(tube.drawRange.count).toBeGreaterThan(0);
      expect(tube.drawRange.count).toBeLessThan(idx.count);
      expect(tube.getAttribute('position')).toBe(pos);
    },keep);
    expect(tube.drawRange.count).toBe(Infinity);
  });
});

describe('E10 rolling concentric trails',()=>{
 const pts=Array.from({length:360},(_,i)=>({x:1.8*Math.cos(i*.029),y:1.1*Math.sin(i*.029),z:i*.001}));
 const view={x:0,y:0,width:800,height:600},all={overlaps:()=>true};
 it('matches two independent exact projections at growth, wrap, reversal, reset and bad inputs',()=>{
  const x=new DynamicTubeTrail(301,.012),y=new DynamicTubeTrail(301,.029);
  const a=new DynamicTubeTrail(301,.012),b=new DynamicTubeTrail(301,.029);
  for(const points of [pts.slice(0,119),pts.slice(0,301),pts,[...pts].reverse(),pts.slice(0,9),[],[pts[0]!,{x:NaN,y:0,z:0}]]){
   let projections=0;
   x.update(points,p=>{projections++;return p;},y);a.update(points,p=>p);b.update(points,p=>p);
   expect(projections).toBe(Math.min(points.length,301));
   for(const [duo,single] of [[x,a],[y,b]] as const){
    expect(duo.geometry.drawRange).toEqual(single.geometry.drawRange);
    for(const key of ['position','normal']){
     const u=duo.geometry.getAttribute(key).array,v=single.geometry.getAttribute(key).array;
     expect(u.every((val,i)=>Object.is(val,v[i]))).toBe(true);
    }
   }
  }
  expect(()=>x.update(pts,p=>p,new DynamicTubeTrail(300,.029))).toThrow();
 });
 it('does not resurrect a masked prefix or stale vertices beyond the live range; retains every front triangle',()=>{
  const {camera,scissor}=fixture(),group=new THREE.Group(),tail=new THREE.Group();
  const tube=new DynamicTubeTrail(301,.029),g=tube.geometry;
  const mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial({transparent:true}));
  mesh.name='magnetic-particle-trail-halo';tail.add(mesh);
  for(const points of [pts,pts.slice(0,151),pts.slice(45),pts.slice(38,118)]){
   tube.update(points,p=>p);const begin=36*5,end=g.drawRange.count-36*4;
   g.setDrawRange(begin,end-begin);
   const shown=new Set<string>(),original:number[]=[],attr=g.getAttribute('position');
   const pt=(j:number)=>new THREE.Vector3().fromBufferAttribute(attr,g.index!.getX(j)).project(camera);
   expect(()=>scissor.render(group,camera,view,800,600,1.25,()=>{
    const sub=mesh.geometry;
    expect(sub).not.toBe(g);expect(sub.drawRange.count).toBeLessThan(end-begin);
    expect(sub.boundingSphere).toBe(g.boundingSphere);
    for(let i=0;i<sub.drawRange.count;i+=3){
     const triangle=Array.from(sub.index!.array.slice(i,i+3));
     shown.add(triangle.join(':'));original.push(...triangle);
    }
    throw Error('restore');
   },all,true,tail)).toThrow('restore');
   expect(mesh.geometry).toBe(g);expect(g.drawRange).toEqual({start:begin,count:end-begin});
   const ordered=[];let fronts=0;
   for(let j=begin;j<end;j+=3){
    const tri=Array.from(g.index!.array.slice(j,j+3));
    const a=pt(j),b=pt(j+1).sub(a),c=pt(j+2).sub(a);
    if(b.x*c.y-b.y*c.x>=0){fronts++;expect(shown.has(tri.join(':'))).toBe(true);}
    if(shown.has(tri.join(':')))ordered.push(...tri);
   }
   expect(fronts).toBeGreaterThan(100);expect(ordered).toEqual(original);
   scissor.render(group,camera,view,800,600,1,()=>expect(mesh.geometry).toBe(g),all,false,tail);
  }
 });
});
