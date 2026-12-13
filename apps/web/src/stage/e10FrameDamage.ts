import * as THREE from 'three';

type Rect={x:number;y:number;width:number;height:number};

/**
 * Tracks the union of the old and new screen coverage of the moving E10 meshes.
 * The caller must use a preserved default framebuffer and must still redraw the
 * original complete scene inside this scissor (including color, depth and backdrop).
 * Unknown bounds, ambiguous clipping and any view/configuration change require a full repaint.
 * A preserved buffer can be kept only AFTER a full static redraw with all moving
 * objects provably in a common exterior half-space. That is NOT a GL frame.
 */
export class E10FrameDamage {
  private previous:{rect:Rect;stamp:string;width:number;height:number;dpr:number;view:THREE.Matrix4;projection:THREE.Matrix4}|null=null;
  private readonly viewProjection=new THREE.Matrix4();
  private readonly projected=new THREE.Vector4();

  private exterior:{stamp:string;width:number;height:number;dpr:number;view:THREE.Matrix4;projection:THREE.Matrix4}|null=null;
  private exteriorPainted=false;
  private keep=false;
  get canKeepStaticPixels():boolean{return this.keep;}
  confirmFullPaint():void{if(this.exterior)this.exteriorPainted=true;}
  invalidate():void{this.previous=null;this.exterior=null;this.exteriorPainted=this.keep=false;}

  update(bounds:THREE.Box3|readonly THREE.Box3[],camera:THREE.Camera,stamp:string,width:number,height:number,dpr:number):Rect|null{
    if(!(width>0&&height>0&&dpr>0)||![width,height,dpr].every(Number.isFinite)){
      this.invalidate();return null;
    }
    camera.updateMatrixWorld(true);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    const boxes=bounds instanceof THREE.Box3?[bounds]:bounds;
    let any=false,clip=false,common=15;
    this.keep=false;
    for(const part of boxes){
      if(part.isEmpty())continue;
      any=true;
      for(const x of [part.min.x,part.max.x])for(const y of [part.min.y,part.max.y])for(const z of [part.min.z,part.max.z]){
      const p=this.projected.set(x,y,z,1).applyMatrix4(this.viewProjection);
      if(![p.x,p.y,p.z,p.w].every(Number.isFinite)){this.invalidate();return null;}
      // The four homogeneous side-plane inequalities are linear in (x,y,z,w).
      // One strict separating plane for EVERY corner bounds every moving
      // triangle, including transparent halos. No perspective divide near w=0.
      // Use a margin wider than the scissor/MSAA guard, including low DPR.
      const gap=Math.max(1,Math.abs(p.w))*Math.max(.04,10/(Math.min(width,height)*Math.min(1,dpr)));
      common&=(p.x< -p.w-gap?1:0)|(p.x>p.w+gap?2:0)|(p.y< -p.w-gap?4:0)|(p.y>p.w+gap?8:0);
      if(!(p.w>0&&p.z>=-p.w&&p.z<=p.w)){clip=true;continue;}
      const sx=(1+p.x/p.w)*width/2,sy=(1-p.y/p.w)*height/2;
        minX=Math.min(minX,sx);minY=Math.min(minY,sy);
        maxX=Math.max(maxX,sx);maxY=Math.max(maxY,sy);
      }
    }
    if(!any){this.invalidate();return null;}
    if(common){
      const prev=this.exterior;
      this.previous=null;
      this.keep=!!prev&&this.exteriorPainted&&prev.stamp===stamp&&prev.width===width&&prev.height===height&&
        prev.dpr===dpr&&prev.view.equals(camera.matrixWorld)&&prev.projection.equals(camera.projectionMatrix);
      if(!this.keep){
        this.exterior={stamp,width,height,dpr,view:camera.matrixWorld.clone(),projection:camera.projectionMatrix.clone()};
        this.exteriorPainted=false;
      }
      return null;
    }
    this.exterior=null;this.exteriorPainted=false;
    if(clip){this.invalidate();return null;}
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
