import * as THREE from 'three';

/** Fixed physical z-y meridian, emphasized only for teaching contrast. */
export type E10FluxRole='meridian'|'context';
export function e10FluxRole(geometryType:string,line:readonly {x:number;y:number;z:number}[]):E10FluxRole{
  if(geometryType!=='finite-solenoid')return 'meridian';
  let r=0,x=0;
  for(const p of line){const rr=Math.hypot(p.x,p.y);if(rr>r){r=rr;x=p.x;}}
  return r<1e-7||Math.abs(x)<=.16*r?'meridian':'context';
}

/** Scene-depth query for the displayed sphere CENTER, not its whole silhouette.
 * Only actual opaque conductor meshes can occlude it. */
export class E10ParticleProjection {
  private readonly ray=new THREE.Raycaster();
  private readonly ndc=new THREE.Vector3();
  private readonly eye=new THREE.Vector3();
  private readonly ndcXY=new THREE.Vector2();
  private readonly offset=new THREE.Vector3();
  private readonly hits:THREE.Intersection[]=[];
  read(center:THREE.Vector3,radius:number,camera:THREE.PerspectiveCamera|THREE.OrthographicCamera,occluders:readonly THREE.Mesh[],width:number,height:number){
    camera.updateMatrixWorld(true);
    this.eye.copy(center).applyMatrix4(camera.matrixWorldInverse);
    this.ndc.copy(center).project(camera);
    const {x,y,z}=this.ndc;
    const visible=this.eye.z<0&&[x,y,z].every(Number.isFinite)&&Math.abs(x)<=1&&Math.abs(y)<=1&&Math.abs(z)<=1;
    const screenX=(x+1)*width/2,screenY=(1-y)*height/2;
    if(!visible)return {visible,occluded:false,x:screenX,y:screenY,radiusPx:0,centerDistance:null,hitDistance:null};
    this.offset.set(radius,0,0).applyQuaternion(camera.quaternion).add(center).project(camera);
    const radiusPx=Math.max(12,Math.min(26,Math.abs(this.offset.x-x)*width/2+3));
    this.ndcXY.set(x,y);this.ray.setFromCamera(this.ndcXY,camera);
    const centerDistance=center.distanceTo(this.ray.ray.origin);
    this.ray.near=0;this.ray.far=Math.max(0,centerDistance-1e-6);
    this.hits.length=0;
    for(const mesh of occluders)if(mesh.visible)this.ray.intersectObject(mesh,false,this.hits);
    // A ray hit before the actual near clipping plane is not rendered and
    // must not masquerade as a visible occluder. Test view-space depth rather
    // than Euclidean ray distance (off-axis perspective rays differ).
    const hit=this.hits.find(h=>{
      const depth=-this.eye.copy(h.point).applyMatrix4(camera.matrixWorldInverse).z;
      return depth>=camera.near-1e-8&&depth<=camera.far+1e-8;
    });
    const hitDistance=hit?.distance??null;
    return {visible,occluded:hitDistance!==null,x:screenX,y:screenY,radiusPx,centerDistance,hitDistance};
  }
}

export type E10ScreenRect={left:number;right:number;top:number;bottom:number};
/** Screen-space collision of real static samples with a visible overlay.
 * Margin covers the symbolic tube and arrow widths, not physical radius. */
export function e10ProjectedCloudOverlaps(points:readonly {x:number;y:number;z:number}[],camera:THREE.Camera,width:number,height:number,rect:E10ScreenRect,margin=12):boolean{
  camera.updateMatrixWorld(true);
  const matrix=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const v=new THREE.Vector4();
  for(const p of points){
    v.set(p.x,p.y,p.z,1).applyMatrix4(matrix);
    if(v.w<=0)continue;
    const x=(v.x/v.w+1)*width/2,y=(1-v.y/v.w)*height/2,z=v.z/v.w;
    if(Math.abs(z)<=1&&x>=rect.left-margin&&x<=rect.right+margin&&y>=rect.top-margin&&y<=rect.bottom+margin)return true;
  }
  return false;
}

/** Two explicitly named camera crops of the same scene. Focus must never
 * remove a field mesh or change the physical parameters. */
export type E10FrameMode='domain'|'body';
export function e10FrameSamples<T>(mode:E10FrameMode,body:readonly T[],domain:readonly T[]):readonly T[]{
  return mode==='body'&&body.length>0?body:domain;
}

export type E10ScreenLabel={x:number;y:number;width:number;height:number};

/** Nearest clear label position in the real visible stage. This is a screen
 * annotation only: never rotate, scale or move its underlying vector. */
export function placeE10ScreenLabels<T extends E10ScreenLabel>(labels:readonly T[],width:number,height:number,obstacles:readonly E10ScreenRect[],margin=6):T[]{
  const occupied=[...obstacles],placed:T[]=[];
  const intersects=(a:E10ScreenRect,b:E10ScreenRect)=>a.left<b.right+margin&&a.right>b.left-margin&&a.top<b.bottom+margin&&a.bottom>b.top-margin;
  for(const label of labels){
    const hw=label.width/2,hh=label.height/2;
    const minX=hw+margin,maxX=width-hw-margin,minY=hh+margin,maxY=height-hh-margin;
    if(maxX<minX||maxY<minY){placed.push({...label});continue;}
    const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
    const x0=clamp(label.x,minX,maxX),y0=clamp(label.y,minY,maxY);
    const rect=(x:number,y:number)=>({left:x-hw,right:x+hw,top:y-hh,bottom:y+hh});
    let best={...label,x:x0,y:y0},bestScore=Infinity;
    const consider=(x:number,y:number)=>{
      x=clamp(x,minX,maxX);y=clamp(y,minY,maxY);
      const box=rect(x,y),score=(x-label.x)**2+(y-label.y)**2;
      if(score<bestScore&&!occupied.some(o=>intersects(box,o))){best={...label,x,y};bestScore=score;}
    };
    consider(x0,y0);
    if(!Number.isFinite(bestScore)){
      const xs=[x0,minX,maxX],ys=[y0,minY,maxY];
      for(const o of occupied){xs.push(o.left-hw-margin-.5,o.right+hw+margin+.5);ys.push(o.top-hh-margin-.5,o.bottom+hh+margin+.5);}
      for(const x of xs)for(const y of ys)consider(x,y);
    }
    occupied.push(rect(best.x,best.y));placed.push(best);
  }
  return placed;
}
