// MIT. Finite-solenoid screen coverage only. Compute a conservative union of
// old and new moving primitive footprints; never approximate material, depth
// order or sample count. The original scene draws complete pixels inside it.
import * as THREE from 'three';

type Rect={x:number;y:number;width:number;height:number};
type Strip={mesh:THREE.Mesh;pose:THREE.Matrix4;material:THREE.MeshBasicMaterial;
  revision:number;rgb:THREE.Color;opacity:number;index:THREE.BufferAttribute;iv:number;vertices:Float32Array};
type Span={strip:Strip;start:number;end:number};
type ScreenBox={x0:number;y0:number;x1:number;y1:number;link?:Span};
const STRIDE=2;
const MAX_RECTS=768;

export class E10Footprint {
  private old:ScreenBox[]|null=null;
  private readonly local=new THREE.Matrix4();
  private readonly vp=new THREE.Matrix4();
  private readonly p=new THREE.Vector4();
  private readonly size=new THREE.Vector3();
  private readonly maskScene=new THREE.Scene();
  private readonly camera=new THREE.Camera();
  private readonly data=new THREE.BufferAttribute(new Float32Array(MAX_RECTS*6*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly geometry=new THREE.BufferGeometry();
  private readonly material=new THREE.ShaderMaterial({
    colorWrite:false,depthTest:false,depthWrite:false,stencilWrite:true,
    stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp,
    vertexShader:'void main(){ gl_Position=vec4(position,1.0); }',
    fragmentShader:'void main(){ gl_FragColor=vec4(0.0); }'
  });
  // A row is a packed word mask, not a coarser draw. The actual GL stencil
  // still uses the original padded CSS rectangles and original MSAA samples.
  private cells=new Uint32Array();
  private words=0;
  private any(l:number,r:number,b:number,t:number):boolean{
    if(l>r||b>t)return false;
    const x0=l>>>5,x1=r>>>5,first=-1<<(l&31),last=0xffffffff>>>(31-(r&31));
    if(x0===x1){
      const word=first&last;
      for(let i=b*this.words+x0,end=t*this.words+x0;i<=end;i+=this.words)
        if(this.cells[i]!&word)return true;
      return false;
    }
    for(let y=b;y<=t;y++){
      const row=y*this.words;
      if((this.cells[row+x0]!&first)||(this.cells[row+x1]!&last))return true;
      for(let i=row+x0+1;i<row+x1;i++)if(this.cells[i])return true;
    }
    return false;
  }
  private guardX=0;
  private guardY=0;
  private nx=0;
  private ny=0;
  private live=false;
  private touched=0;
  private w=0;
  private h=0;
  private clip:Rect|null=null;
  get region():Rect|null{return this.live?this.clip:null;}
  get fraction():number {
    if (!this.live) return 1;
    return this.touched/(this.nx*this.ny);
  }
  constructor(){
    this.geometry.setAttribute('position',this.data);
    const mesh=new THREE.Mesh(this.geometry,this.material);
    mesh.frustumCulled=false;
    this.maskScene.add(mesh);
  }
  dispose():void{this.geometry.dispose();this.material.dispose();this.invalidate();}
  invalidate():void{this.live=false;this.old=null;}

  // x and y are NDC (not CSS pixels), padded boxes for static tubes.
  overlaps(left:number,right:number,bottom:number,top:number):boolean{
    if(!this.live)return true;
    const l=Math.max(0,Math.floor((1+left)*this.w/(2*STRIDE)));
    const r=Math.min(this.nx-1,Math.floor((1+right)*this.w/(2*STRIDE)));
    const b=Math.max(0,Math.floor((1-top)*this.h/(2*STRIDE)));
    const t=Math.min(this.ny-1,Math.floor((1-bottom)*this.h/(2*STRIDE)));
    return this.any(l,r,b,t);
  }

  prepare(camera:THREE.Camera,objects:readonly THREE.Object3D[],width:number,height:number,dpr:number,damage:Rect|null):boolean{
    this.live=false;
    if(!(width>0&&height>0&&dpr>0&&Number.isFinite(width+height+dpr))){this.invalidate();return false;}
    const old=this.old,boxes:ScreenBox[]=[];
    this.old=null;
    const pad=Math.max(3,3/dpr);
    this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,valid=true;
    const project=()=>{
      const {x,y,z,w}=this.p;
      if(!(w>.001&&Math.abs(z)<.999999*w&&Number.isFinite(x+y+z+w))){valid=false;return;}
      const sx=(x/w+1)*width/2,sy=(1-y/w)*height/2;
      x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);
    };
    const flush=(link?:Span)=>{
      const a=Math.max(0,Math.floor(x0-pad)),b=Math.max(0,Math.floor(y0-pad)),
        c=Math.min(width,Math.ceil(x1+pad)),d=Math.min(height,Math.ceil(y1+pad));
      if(c>a&&d>b)boxes.push({x0:a,y0:b,x1:c,y1:d,...(link?{link}:{})});
      x0=y0=Infinity;x1=y1=-Infinity;
    };
    for(const root of objects){
      if(!root.visible)continue;
      root.updateWorldMatrix(true,true);
      root.traverseVisible(o=>{
        if(!valid||o instanceof THREE.Group||o instanceof THREE.ArrowHelper)return;
        if(o instanceof THREE.Sprite){
          if(!o.material.sizeAttenuation||o.material.rotation!==0||o.center.x!==.5||o.center.y!==.5){valid=false;return;}
          const center=this.size.setFromMatrixPosition(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
          const {x,y,z}=center;
          this.size.setFromMatrixScale(o.matrixWorld);
          for(const a of [-.5,.5])for(const b of [-.5,.5]){
            this.p.set(x+a*this.size.x,y+b*this.size.y,z,1).applyMatrix4(camera.projectionMatrix);
            project();
          }
          flush();return;
        }
        if(!(o instanceof THREE.Mesh)||o.morphTargetInfluences||o instanceof THREE.InstancedMesh||o instanceof THREE.SkinnedMesh){valid=false;return;}
        const g=o.geometry,pos=g.getAttribute('position');
        if(!(pos instanceof THREE.BufferAttribute)||g.drawRange.start!==0){valid=false;return;}
        if(!g.drawRange.count)return;
        this.local.multiplyMatrices(this.vp,o.matrixWorld);
        const tail=o.name==='magnetic-particle-trail'||o.name==='magnetic-particle-trail-halo';
        // Subdivide the shaft in *local* coordinates, never the actual
        // geometry. Under perspective (w>0), a projected point in the prism
        // remains a convex combination of the projected prism corners.
        if(o.name==='magnetic-vector-shaft'&&g instanceof THREE.CylinderGeometry){
          if(!g.boundingBox)g.computeBoundingBox();
          if(!g.boundingBox){valid=false;return;}
          const {min,max}=g.boundingBox;
          for(let s=0;s<9;s++){
            for(let j=0;j<8;j++){
              const y=min.y+(max.y-min.y)*(s+((j>>1)&1))/9;
              this.p.set(j&1?min.x:max.x,y,j&4?min.z:max.z,1).applyMatrix4(this.local);project();
            }
            flush();
          }
          return;
        }
        // Trail: six vertices/ring, 36 indices/link. Keep the connecting
        // ring in BOTH adjacent blocks (not just the two disjoint AABBs).
        const count=tail?6*(1+g.drawRange.count/36):pos.count;
        if(!Number.isInteger(count)||count>pos.count||count<1){valid=false;return;}
        // An added sample changes the previous end ring. Compare actual
        // rendered buffers, including the connecting ring, separately for both
        // meshes. Normals are not used by this unlit solid-color material.
        const m=o.material;
        const strip:Strip|undefined=tail&&g.index&&pos.itemSize===3&&!pos.normalized&&
          pos.array instanceof Float32Array&&m instanceof THREE.MeshBasicMaterial&&
          !m.map&&!m.alphaMap&&!m.vertexColors&&!m.wireframe
          ? {mesh:o,pose:this.local.clone(),material:m,revision:m.version,rgb:m.color.clone(),
             opacity:m.opacity,index:g.index,iv:g.index.version,vertices:pos.array.slice(0,3*count)}
          : undefined;
        for(let i=0;i<count;){
          const end=tail?Math.min(i+4*6,count):count;
          for(let j=i;j<end;j++){
            this.p.set(pos.getX(j),pos.getY(j),pos.getZ(j),1).applyMatrix4(this.local);project();
          }
          flush(strip?{strip,start:i,end}:undefined);if(end===count)break;i=end-6;
        }
      });
    }
    if(!valid||boxes.length>MAX_RECTS/2)return false;
    this.old=boxes;
    if(!damage||!old)return false;
    this.w=width;this.h=height;
    const guard=Math.max(4,4/dpr);
    this.guardX=2*guard/width;this.guardY=2*guard/height;
    this.nx=Math.ceil(width/STRIDE);this.ny=Math.ceil(height/STRIDE);
    this.words=Math.ceil(this.nx/32);
    if(this.cells.length!==this.words*this.ny)this.cells=new Uint32Array(this.words*this.ny);
    this.cells.fill(0);this.touched=0;
    let n=0,minX=width,maxX=0,minY=height,maxY=0;
    // Avoid drawing the identical area for both the trail core and halo.
    // Only discard boxes fully enclosed by another, never partial crossings.
    const kept:ScreenBox[]=[];
    const area=(b:ScreenBox)=>(b.x1-b.x0)*(b.y1-b.y0);
    const unchanged=new Set<ScreenBox>();
    const byStrip=new Map<THREE.Mesh,Map<number,ScreenBox>>();
    for(const z of old)if(z.link){
      const key=z.link.strip.mesh;
      let index=byStrip.get(key);
      if(!index){index=new Map();byStrip.set(key,index);}
      index.set(z.link.start,z);
    }
    for(const z of boxes)if(z.link){
      const {strip:x,start,end}=z.link;
      const before=byStrip.get(x.mesh)?.get(start);
      if(!before?.link||before.link.end!==end)continue;
      const y=before.link.strip;
      if(x.index!==y.index||x.iv!==y.iv||x.material!==y.material||x.revision!==y.revision||
        x.opacity!==y.opacity||!x.rgb.equals(y.rgb)||!x.pose.equals(y.pose)||
        z.x0!==before.x0||z.y0!==before.y0||z.x1!==before.x1||z.y1!==before.y1)continue;
      let same=true;
      for(let j=start*3;j<end*3;j++)if(!Object.is(x.vertices[j],y.vertices[j])){same=false;break;}
      if(same){unchanged.add(z);unchanged.add(before);}
    }
    // These triangles still draw inside every other primitive's damage so a
    // changing occluder, arrow or glow cannot punch holes in the trail.
    // Once the particle is outside, the only visible primitives can be a
    // stationary part of the changing trail. Previously the empty delta
    // discarded the stencil and submitted a large rectangular redraw.
    // Repaint *all* those visible links using the same shaders instead.
    // This is a real trail repaint, not evidence of new visible motion.
    if(unchanged.size===old.length+boxes.length)unchanged.clear();
    for(const box of old.concat(boxes).sort((a,b)=>area(b)-area(a))){
      if(unchanged.has(box))continue;
      if(kept.some(z=>box.x0>=z.x0&&box.y0>=z.y0&&box.x1<=z.x1&&box.y1<=z.y1))continue;
      kept.push(box);
      const l=Math.max(box.x0,damage.x),r=Math.min(box.x1,damage.x+damage.width),
        t=Math.max(box.y0,damage.y),b=Math.min(box.y1,damage.y+damage.height);
      if(l>=r||t>=b)continue;
      minX=Math.min(minX,l);minY=Math.min(minY,t);maxX=Math.max(maxX,r);maxY=Math.max(maxY,b);
      const left=Math.floor(l/STRIDE),right=Math.ceil(r/STRIDE);
      for(let y=Math.floor(t/STRIDE);y<Math.ceil(b/STRIDE);y++){
        const start=left>>>5,stop=(right-1)>>>5;
        for(let i=start;i<=stop;i++){
          const mask=(i===start?-1<<(left&31):-1)&(i===stop?0xffffffff>>>(31-((right-1)&31)):-1);
          const key=y*this.words+i,prior=this.cells[key]!;
          this.cells[key]=prior|mask;
          // Popcount only newly touched cells; no padding bits in the count.
          let v=mask&~prior;
          v-=v>>>1&0x55555555;
          v=(v&0x33333333)+((v>>>2)&0x33333333);
          this.touched+=(((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
        }
      }
      const u=2*l/width-1,v=2*r/width-1,s=1-2*t/height,q=1-2*b/height;
      this.data.setXYZ(n++,u,q,0);this.data.setXYZ(n++,v,q,0);this.data.setXYZ(n++,v,s,0);
      this.data.setXYZ(n++,u,q,0);this.data.setXYZ(n++,v,s,0);this.data.setXYZ(n++,u,s,0);
    }
    if(!n)return false;
    this.clip={x:minX,y:minY,width:maxX-minX,height:maxY-minY};
    this.geometry.setDrawRange(0,n);
    this.data.clearUpdateRanges();this.data.addUpdateRange(0,n*3);this.data.needsUpdate=true;
    return this.live=true;
  }


  /** The finite-solenoid ground is 51 immutable, independently sorted line
   * strips. Never change a strip's primitive order, bounds, alpha, or pick
   * shape. Only skip the entire line when EACH segment's padded clip-space
   * box misses this frame's stencil. Only reject a near-plane crossing with a common separating plane. */
  paintGrid(grid:THREE.Group,draw:()=>void):void {
    if(!this.live||!grid.visible){draw();return;}
    const off:THREE.Line[]=[];
    const bounds=this.region!;
    const l=2*bounds.x/this.w-1-this.guardX,r=2*(bounds.x+bounds.width)/this.w-1+this.guardX,
      b=1-2*(bounds.y+bounds.height)/this.h-this.guardY,t=1-2*bounds.y/this.h+this.guardY;
    grid.updateWorldMatrix(true,true);
    try{
      for(const o of grid.children){
        if(!(o instanceof THREE.Line)||o instanceof THREE.LineLoop||
           o instanceof THREE.LineSegments||!o.visible||o.children.length||
           !(o.material instanceof THREE.LineBasicMaterial)||o.material.linewidth!==1||
           o.morphTargetInfluences||o.geometry.index)continue;
        const p=o.geometry.getAttribute('position');
        if(!(p instanceof THREE.BufferAttribute)||p.itemSize!==3||p.count<2||p.normalized)continue;
        this.local.multiplyMatrices(this.vp,o.matrixWorld);
        let x0=0,y0=0,code0=0,front0=false,hit=false;
        for(let i=0;i<p.count;i++){
          const v=this.p.set(p.getX(i),p.getY(i),p.getZ(i),1).applyMatrix4(this.local);
          if(!Number.isFinite(v.x+v.y+v.z+v.w)){hit=true;break;}
          // Homogeneous half spaces remain linear even behind the eye.
          // A pair excluded by the same plane cannot enter the padded
          // stencil rectangle anywhere along the original line. Do not
          // divide through w=0; keep any ambiguous crossing and the entire
          // original ordered, translucent strip in that case.
          const margin=.002*Math.max(1,Math.abs(v.w),Math.abs(v.x),Math.abs(v.y));
          const code=(v.x<l*v.w-margin?1:0)|(v.x>r*v.w+margin?2:0)|
            (v.y<b*v.w-margin?4:0)|(v.y>t*v.w+margin?8:0);
          const front=v.w>.001,x=front?v.x/v.w:0,y=front?v.y/v.w:0;
          if(i&&!(code0&code)){
            if(!front||!front0||this.overlaps(Math.min(x0,x)-this.guardX,Math.max(x0,x)+this.guardX,
              Math.min(y0,y)-this.guardY,Math.max(y0,y)+this.guardY)){hit=true;break;}
          }
          x0=x;y0=y;code0=code;front0=front;
        }
        if(!hit){off.push(o);o.visible=false;}
      }
      draw();
    }finally{for(const o of off)o.visible=true;}
  }


  private readonly topology=new WeakMap<THREE.BufferAttribute,{revision:number;local:boolean}>();
  private localIndex(index:THREE.BufferAttribute):boolean {
    // A dynamic link comprises 36 indices referencing its two adjacent
    // six-vertex rings. Validate topology, rather than trust the mesh name.
    const record=this.topology.get(index);
    if(record&&record.revision===index.version)return record.local;
    let local=index.count%36===0&&index.itemSize===1&&!index.normalized;
    for(let j=0;j<index.count&&local;j++){
      const offset=index.getX(j)-6*Math.floor(j/36);
      if(!Number.isInteger(offset)||offset<0||offset>=12)local=false;
    }
    this.topology.set(index,{revision:index.version,local});return local;
  }
  /** Keep the original triangle strip data and transparent ordering. Only
   * omit a prefix or suffix when no padded screen cell overlaps any
   * rewrite, including the old and new marker, halo and force arrows. */
  paintTrails(draw:()=>void):void {
    if(!this.live||!this.old){draw();return;}
    const runs=new Map<THREE.BufferGeometry,{start:number;end:number;count:number}>();
    for(const box of this.old){
      if(!box.link)continue;
      const {strip,start,end}=box.link,g=strip.mesh.geometry;
      if(g.index!==strip.index||g.groups.length||!this.localIndex(strip.index))continue;
      let range=runs.get(g);
      if(!range){range={start:g.drawRange.count,end:0,count:g.drawRange.count};runs.set(g,range);}
      const l=Math.floor(box.x0/STRIDE),r=Math.ceil(box.x1/STRIDE);
      const keep=this.any(l,r-1,Math.floor(box.y0/STRIDE),Math.ceil(box.y1/STRIDE)-1);
      if(keep){range.start=Math.min(range.start,start*6);range.end=Math.max(range.end,(end-6)*6);}
    }
    try{
      for(const [g,range] of runs)g.setDrawRange(range.start,Math.max(0,range.end-range.start));
      draw();
    }finally{for(const [g,range] of runs)g.setDrawRange(0,range.count);}
  }

  draw(renderer:THREE.WebGLRenderer,renderScene:()=>void):void{
    if(!this.live){renderScene();return;}
    const s=renderer.state.buffers.stencil,gl=renderer.getContext(),clear=renderer.autoClear;
    try{
      // Keep the existing color samples outside the stencil. The normal
      // opaque texture backdrop is drawn first inside; depth is rebuilt.
      renderer.autoClear=false;s.setMask(0xff);s.setClear(0);
      renderer.state.buffers.depth.setMask(true);
      renderer.clear(false,true,true);
      renderer.render(this.maskScene,this.camera);
      s.setTest(true);s.setMask(0);
      s.setFunc(gl.EQUAL,1,0xff);s.setOp(gl.KEEP,gl.KEEP,gl.KEEP);
      s.setLocked(true);
      this.paintTrails(renderScene);
    }finally{
      s.setLocked(false);s.setTest(false);s.setMask(0xff);
      renderer.autoClear=clear;
    }
  }
}
