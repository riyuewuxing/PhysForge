import * as THREE from 'three';

type Rect = { x: number; y: number; width: number; height: number };
type Projection = {
  transform: THREE.Matrix4;
  position: THREE.BufferAttribute;
  index: THREE.BufferAttribute;
  positionVersion: number;
  indexVersion: number;
  screen: {blocks:Float64Array;xy:Float64Array;minW:number;maxP:number;zGuard:number} | null;
};
const STRIDE = 30; // 10 triangles: one complete five-sided field-line link

/**
 * Finite-solenoid static tubes and explicitly paired moving strips only. Ordinary WebGL scissoring still owns the
 * exact pixel boundary. Disjoint intervals are omitted only when their padded
 * projections miss the scissor, preserving every surviving triangle in order.
 * No substitute facets, targets, material changes or double-sided splits.
 *
 * For w>0 the perspective projection of each point inside a triangle is a
 * convex combination of the projected vertices (weights proportional to w).
 * A clipped or ill-conditioned tube takes the original full-range path.
 * Only applies to ordinary tubes, strips and cones without vertex displacement.
 */
export class E10TubeScissor {
  private readonly memo = new WeakMap<THREE.Mesh, Projection>();
  private readonly vp = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly point = new THREE.Vector4();
  private readonly changed: THREE.BufferGeometry[] = [];
  private readonly hidden: THREE.Mesh[] = [];
  private readonly divided: {mesh:THREE.Mesh; material:THREE.Material}[] = [];

  // No persistent mutation of the live scene's geometry, including in a pick
  // following a failed draw. Use one streaming index per source geometry.
  // Share all vertex attributes and the *full* bounding sphere, so Three's
  // render-list depth and the original transparent ordering are unchanged.
  private readonly streams=new WeakMap<THREE.BufferGeometry,THREE.BufferGeometry>();
  private readonly swapped:{mesh:THREE.Mesh;source:THREE.BufferGeometry}[]=[];
  private streamFor(g:THREE.BufferGeometry,index:THREE.BufferAttribute) {
    const prior=this.streams.get(g);
    if(prior)return prior;
    const stream=new THREE.BufferGeometry();
    stream.setIndex(new THREE.BufferAttribute(index.array.slice(),1).setUsage(THREE.DynamicDrawUsage));
    g.addEventListener('dispose',()=>{stream.dispose();this.streams.delete(g);});
    this.streams.set(g,stream);
    return stream;
  }

  private scratch=new Uint32Array();
  private readonly eye=new THREE.Matrix4();
  private compile(position: THREE.BufferAttribute, index: THREE.BufferAttribute) {
    let minW=Infinity,maxP=1,zGuard=Infinity;
    const xy = new Float64Array(2 * position.count);
    for (let i = 0; i < position.count; ++i) {
      const p = this.point.set(position.getX(i), position.getY(i), position.getZ(i), 1)
        .applyMatrix4(this.local);
      if (!(p.w > 1e-3 && Math.abs(p.z) < .999999 * p.w &&
        Math.abs(p.x) < 8 * p.w && Math.abs(p.y) < 8 * p.w && Number.isFinite(p.w))) return null;
      minW=Math.min(minW,p.w);zGuard=Math.min(zGuard,p.w-Math.abs(p.z));
      maxP=Math.max(maxP,Math.abs(position.getX(i)),Math.abs(position.getY(i)),Math.abs(position.getZ(i)));
      xy[2*i] = p.x / p.w;
      xy[2*i + 1] = p.y / p.w;
    }
    const boxes = new Float64Array(4 * Math.ceil(index.count / STRIDE));
    for (let n = 0, k = 0; n < index.count; n += STRIDE, k += 4) {
      let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
      const end = Math.min(index.count, n + STRIDE);
      for (let j = n; j < end; ++j) {
        const idx = index.getX(j);
        if (!(idx >= 0 && idx < position.count && Number.isInteger(idx))) return null;
        const x = xy[2*idx]!, y = xy[2*idx + 1]!;
        left = Math.min(x, left); right = Math.max(x, right);
        bottom = Math.min(y, bottom); top = Math.max(y, top);
      }
      boxes[k] = left; boxes[k+1] = right;
      boxes[k+2] = bottom; boxes[k+3] = top;
    }
    return {blocks:boxes,xy,minW,maxP,zGuard};
  }

  // A bound for the highp matrix-vector products rather than a heuristic
  // angle threshold. For |x|<=M, |P V x|<=||P||inf ||V||inf M. Allow
  // 64 single-precision roundoff units through conversion and both dot
  // products. If either the clip depths or homogeneous divide is uncertain,
  // keep the original winding decision entirely on the GPU.
  private infinityNorm(m:THREE.Matrix4){
    const a=m.elements;let n=0;
    for(let i=0;i<4;i++)n=Math.max(n,Math.abs(a[i]!)+Math.abs(a[i+4]!)+Math.abs(a[i+8]!)+Math.abs(a[i+12]!));
    return n;
  }

  render(group: THREE.Group, camera: THREE.Camera, clip: Rect,
    width: number, height: number, dpr: number, draw: () => void,
    coverage?:{overlaps:(l:number,r:number,b:number,t:number)=>boolean},highpFront=false,trails?:THREE.Group) {
    if (!(width > 0 && height > 0 && dpr > 0 && clip.width > 0 && clip.height > 0) ||
        ![width,height,dpr,clip.x,clip.y,clip.width,clip.height].every(Number.isFinite)) {
      draw(); return;
    }
    const pad = Math.max(4, 4 / dpr); // MSAA, CSS-to-device scissor rounding, float guard
    const l = 2 * (clip.x - pad) / width - 1, r = 2 * (clip.x + clip.width + pad) / width - 1;
    const t = 1 - 2 * (clip.y - pad) / height, b = 1 - 2 * (clip.y + clip.height + pad) / height;
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    try {
      // The E10 static group exclusively owns these immutable geometries. No
      // changes to sibling views, picking, model state or transparent sorting.
      // Use precisely the same conservative clipping for a long, rolling
      // 301-ring tail, but only inside its *live* prefix / masked draw range.
      // A separate stream preserves the full index and sorting sphere.
      const moving=trails?.visible&&coverage&&highpFront?trails:null;
      if(moving)moving.updateWorldMatrix(true,true);
      for (const mesh of moving?[...group.children,...moving.children]:group.children) {
        if (!(mesh instanceof THREE.Mesh) || !mesh.visible || mesh.children.length) continue;
        const cone = mesh.geometry instanceof THREE.ConeGeometry;
        const tail=moving!==null&&mesh.parent===moving;
        if (!tail&&!cone && !(mesh.geometry instanceof THREE.TubeGeometry)) continue;
        const g = mesh.geometry, material = mesh.material;
        if ((!tail&&(g.drawRange.start !== 0 || g.drawRange.count !== Infinity)) || (!cone && g.groups.length) ||
            mesh.morphTargetInfluences || Array.isArray(mesh.material) ||
            !(mesh.material instanceof THREE.MeshBasicMaterial || mesh.material instanceof THREE.MeshStandardMaterial) ||
            ('displacementMap' in mesh.material && mesh.material.displacementMap)) continue;
        const position = g.getAttribute('position'), index = g.index;
        if (!(position instanceof THREE.BufferAttribute) || !index ||
            index.count % 3 || (!cone && index.count <= STRIDE)) continue;
        const lo=tail?g.drawRange.start:0,hi=tail?lo+g.drawRange.count:index.count;
        if(tail&&(
            (mesh.name!=='magnetic-particle-trail'&&mesh.name!=='magnetic-particle-trail-halo')||
            !(material instanceof THREE.MeshBasicMaterial)||material.side!==THREE.FrontSide||material.wireframe||
            !Number.isSafeInteger(lo)||lo%3||lo<0||!Number.isSafeInteger(hi)||hi%3||hi>index.count||hi-lo<720||
            index.itemSize!==1||index.normalized||mesh instanceof THREE.InstancedMesh||mesh instanceof THREE.SkinnedMesh))continue;
        this.local.multiplyMatrices(this.vp, mesh.matrixWorld);
        let e = this.memo.get(mesh);
        if (!e || e.position !== position || e.index !== index ||
            e.positionVersion !== position.version || e.indexVersion !== index.version ||
            !e.transform.equals(this.local)) {
          e = {transform:this.local.clone(), position, index, positionVersion:position.version,
            indexVersion:index.version, screen:this.compile(position, index)};
          this.memo.set(mesh, e);
        }
        if (!e.screen) continue;
        const {blocks:v,xy}=e.screen;
        let start = index.count, end = 0, from = -1;
        const splittable = !cone && material.side !== THREE.DoubleSide && !material.wireframe;
        const stream=coverage&&splittable?this.streamFor(g,index):undefined;
        const target=stream?.index;
        const compact=target&&target.count===index.count&&
          target.array.constructor===index.array.constructor&&index.itemSize===1&&!index.normalized;
        if(tail&&!compact)continue;
        let count=0;
        let uncertainty=Infinity;
        if(compact&&highpFront&&material.side===THREE.FrontSide&&mesh.matrixWorld.determinant()>0){
          const {minW,maxP,zGuard}=e.screen;
          this.eye.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
          const envelope=this.infinityNorm(camera.projectionMatrix)*this.infinityNorm(this.eye)*maxP;
          const eps=64*2**-23*envelope;
          if(minW>eps&&zGuard>2*eps)uncertainty=1/16+Math.max(width,height)*dpr*eps/(minW-eps);
        }
        if(compact&&this.scratch.length<index.count)this.scratch=new Uint32Array(index.count);
        const scratch=this.scratch;
        let firstKept=-1,lastKept=-1;
        // On a known highp path, triangles strictly inside the frustum need
        // only cover a device-pixel rounding guard on both sides + the
        // transformed-vertex error. Keep the old 4px block and fallback.
        const precisePad=uncertainty<.5?Math.min(pad,(2+uncertainty)/dpr):pad;
        const dx=2*pad/width,dy=2*pad/height;
        const px=2*precisePad/width,py=2*precisePad/height;
        for (let k = 0; k < v.length; k += 4) {
          if(tail&&(k/4*STRIDE>=hi||k/4*STRIDE+STRIDE<=lo))continue;
          if (v[k]! > r || v[k+1]! < l || v[k+2]! > t || v[k+3]! < b) continue;
          if(coverage&&!coverage.overlaps(v[k]!-2*pad/width,v[k+1]!+2*pad/width,
            v[k+2]!-2*pad/height,v[k+3]!+2*pad/height))continue;
          const first = k / 4 * STRIDE;
          if(compact&&target&&coverage){
            // Refine only surviving blocks. AABB of a triangle with positive
            // clip w encloses every covered sample. Only reject a back face
            // when the original GPU side test provably rejects it too.
            const last=Math.min(first+STRIDE,hi);
            for(let j=Math.max(lo,first);j<last;j+=3){
              const a=index.getX(j),d=index.getX(j+1),c=index.getX(j+2);
              const ax=xy[2*a]!,bx=xy[2*d]!,cx=xy[2*c]!;
              const ay=xy[2*a+1]!,by=xy[2*d+1]!,cy=xy[2*c+1]!;
              const interior=uncertainty<.5&&Math.max(Math.abs(ax),Math.abs(ay),Math.abs(bx),Math.abs(by),Math.abs(cx),Math.abs(cy))<.99;
              const xpad=interior?px:dx,ypad=interior?py:dy;
              if(!coverage.overlaps(Math.min(ax,bx,cx)-xpad,Math.max(ax,bx,cx)+xpad,
                Math.min(ay,by,cy)-ypad,Math.max(ay,by,cy)+ypad))continue;
              if(interior){
                const ux=(bx-ax)*width*dpr/2,uy=(by-ay)*height*dpr/2;
                const vx=(cx-ax)*width*dpr/2,vy=(cy-ay)*height*dpr/2;
                // Each edge coordinate changes by at most 2δ including
                // subpixel snapping. Bound both linear and quadratic terms.
                const err=2*uncertainty*(Math.abs(ux)+Math.abs(uy)+Math.abs(vx)+Math.abs(vy)+4*uncertainty);
                if(ux*vy-uy*vx < -err)continue;
              }
              if(firstKept<0)firstKept=j;
              lastKept=j+3;
              scratch[count++]=a;scratch[count++]=d;scratch[count++]=c;
            }
            continue;
          }
          // A single entry in the material array: Three sorts with the same
          // mesh identity, depth and material id. The stable order within it
          // remains ascending. Avoid an extra draw for short gaps or wireframes.
          if (end && splittable && first - end >= 18 * STRIDE && g.groups.length < 3) {
            if (from < 0) {
              this.divided.push({mesh,material});
              mesh.material = [material];
              from = start;
            }
            g.addGroup(from,end-from,0);
            from = first;
          }
          start = Math.min(start, first);
          end = Math.min(index.count, first + STRIDE);
        }
        if(compact&&stream&&target){
          if(count===0){this.hidden.push(mesh);mesh.visible=false;}
          else if(!tail&&count<index.count&&lastKept-firstKept===count){
            this.changed.push(g);
            g.setDrawRange(firstKept,count);
          }
          else if(count<hi-lo){
            // Contiguous draws cost no stream upload. Repeated sparse
            // intervals keep their GPU data; a changed prefix is fully
            // refreshed, even after a previously shorter stream.
            let different=false;
            for(let i=0;i<count;i++)if(target.array[i]!==scratch[i]){different=true;break;}
            if(different){
              target.array.set(scratch.subarray(0,count));
              target.clearUpdateRanges();target.addUpdateRange(0,count);target.needsUpdate=true;
            }
            stream.setDrawRange(0,count);
            stream.attributes=g.attributes;
            if(!g.boundingSphere)g.computeBoundingSphere();
            stream.boundingSphere=g.boundingSphere;
            this.swapped.push({mesh,source:g});
            mesh.geometry=stream;
          }
          continue;
        }
        if (from >= 0) g.addGroup(from,end-from,0);
        if (end === 0) {
          this.hidden.push(mesh);
          mesh.visible=false; // strictly off-clip; no children, no shadow map
        }
        if (cone || (start === 0 && end === index.count)) continue;
        this.changed.push(g);
        g.setDrawRange(start, Math.max(0, end - start));
      }
      draw();
    } finally {
      for(const {mesh,source} of this.swapped)mesh.geometry=source;
      this.swapped.length=0;
      for (const geometry of this.changed) geometry.setDrawRange(0, Infinity);
      this.changed.length = 0;
      for (const mesh of this.hidden) mesh.visible=true;
      this.hidden.length=0;
      for (const {mesh,material} of this.divided) {
        mesh.material=material;
        mesh.geometry.clearGroups();
      }
      this.divided.length=0;
    }
  }
}
