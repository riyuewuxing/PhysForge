import * as THREE from 'three';

type Rect={x:number;y:number;width:number;height:number};

/**
 * Tracks the union of the old and new screen coverage of the moving E10 meshes.
 * The caller must use a preserved default framebuffer and must still redraw the
 * original complete scene inside this scissor (including color, depth and backdrop).
 * Unknown/clipped bounds, a new camera, static scene, or viewport trigger full repaint.
 */
export class E10FrameDamage {
  private previous:{rect:Rect;stamp:string;width:number;height:number;dpr:number;view:THREE.Matrix4;projection:THREE.Matrix4}|null=null;
  private readonly viewProjection=new THREE.Matrix4();
  private readonly projected=new THREE.Vector4();

  invalidate():void{this.previous=null;}

  update(bounds:THREE.Box3,camera:THREE.Camera,stamp:string,width:number,height:number,dpr:number):Rect|null{
    if(bounds.isEmpty()||!(width>0&&height>0&&dpr>0)||![width,height,dpr].every(Number.isFinite)){
      this.invalidate();return null;
    }
    camera.updateMatrixWorld(true);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      const p=this.projected.set(x,y,z,1).applyMatrix4(this.viewProjection);
      // If an edge can cross the eye, near, or far plane, do not approximate clipping.
      if(!(p.w>0&&p.z>=-p.w&&p.z<=p.w)||![p.x,p.y,p.z,p.w].every(Number.isFinite)){
        this.invalidate();return null;
      }
      const sx=(1+p.x/p.w)*width/2,sy=(1-p.y/p.w)*height/2;
      minX=Math.min(minX,sx);minY=Math.min(minY,sy);
      maxX=Math.max(maxX,sx);maxY=Math.max(maxY,sy);
    }
    // Whole CSS-pixel guard contains MSAA coverage after integer device-pixel
    // scissor rounding; includes edges of opaque/transparent geometry.
    const pad=Math.max(3,3/dpr);
    const left=Math.max(0,Math.floor(minX-pad)),right=Math.min(width,Math.ceil(maxX+pad));
    const top=Math.max(0,Math.floor(minY-pad)),bottom=Math.min(height,Math.ceil(maxY+pad));
    if(!(right>left&&bottom>top)){this.invalidate();return null;}
    const rect={x:left,y:top,width:right-left,height:bottom-top};
    const prev=this.previous;
    const unchanged=prev&&prev.stamp===stamp&&prev.width===width&&prev.height===height&&prev.dpr===dpr&&
      prev.view.equals(camera.matrixWorld)&&prev.projection.equals(camera.projectionMatrix);
    if(!unchanged){
      this.previous={rect,stamp,width,height,dpr,view:camera.matrixWorld.clone(),projection:camera.projectionMatrix.clone()};
      return null;
    }
    const old=prev.rect;
    prev.rect=rect;
    const x=Math.min(old.x,rect.x),y=Math.min(old.y,rect.y);
    const w=Math.max(old.x+old.width,right)-x,h=Math.max(old.y+old.height,bottom)-y;
    return w*h<width*height*.85?{x,y,width:w,height:h}:null;
  }
}

/**
 * Optional broad phase for the finite-solenoid damage pass. The draw itself
 * still uses the original WebGL camera, viewport, blending and scissor. A
 * cached world-space box (not point samples) may eliminate a static mesh only
 * when it is entirely outside an expanded crop of that camera's view frustum.
 */
export class E10StaticDamageCull {
  private readonly normalizedCrop=new THREE.Matrix4();
  private readonly cropProjection=new THREE.Matrix4();
  private readonly frustum=new THREE.Frustum();
  private bounds:{mesh:THREE.Mesh;box:THREE.Box3}[]=[];
  private readonly hidden:THREE.Mesh[]=[];

  rebuild(group:THREE.Group):void{
    this.bounds=[];
    const candidates:typeof this.bounds=[];
    for(const object of group.children){
      if(!(object instanceof THREE.Mesh)||object.children.length||Object.keys(object.geometry.morphAttributes).length)return;
      const m:unknown=object.material;
      // Full frame/off-axis inputs are not valid here: in particular no
      // material can read the scene behind it through a transmission buffer.
      if(!(m instanceof THREE.MeshBasicMaterial)&&
        !(m instanceof THREE.MeshPhysicalMaterial&&m.transmission===0&&m.displacementMap===null))return;
      const geometry=object.geometry as THREE.BufferGeometry;
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      const box=geometry.boundingBox?.clone().applyMatrix4(object.matrixWorld);
      if(!box||box.isEmpty()||!box.min.toArray().concat(box.max.toArray()).every(Number.isFinite))return;
      candidates.push({mesh:object,box});
    }
    this.bounds=candidates;
  }

  draw(rect:Readonly<Rect>,width:number,height:number,camera:THREE.Camera,paint:()=>void):number{
    if(!this.bounds.length||!(width>0&&height>0)){paint();return 0;}
    // Extra CSS-pixel margin outside the already padded damage rect. It is
    // only a bound for conservative rejection; no change to the draw area.
    const l=2*Math.max(0,rect.x-2)/width-1, r=2*Math.min(width,rect.x+rect.width+2)/width-1;
    const t=1-2*Math.max(0,rect.y-2)/height, b=1-2*Math.min(height,rect.y+rect.height+2)/height;
    if(!(r>l&&t>b)){paint();return 0;}
    this.normalizedCrop.set(2/(r-l),0,0,-(r+l)/(r-l),0,2/(t-b),0,-(t+b)/(t-b),0,0,1,0,0,0,0,1);
    this.cropProjection.multiplyMatrices(this.normalizedCrop,camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.cropProjection);
    for(const {mesh,box} of this.bounds){
      if(mesh.visible&&!this.frustum.intersectsBox(box)){
        this.hidden.push(mesh);
        mesh.visible=false;
      }
    }
    const count=this.hidden.length;
    try{paint();}finally{
      for(const object of this.hidden)object.visible=true;
      this.hidden.length=0;
    }
    return count;
  }
}
