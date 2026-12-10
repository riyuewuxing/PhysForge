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
