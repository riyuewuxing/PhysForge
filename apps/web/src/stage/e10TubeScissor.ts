import * as THREE from 'three';

type Rect = { x: number; y: number; width: number; height: number };
type Projection = {
  transform: THREE.Matrix4;
  position: THREE.BufferAttribute;
  index: THREE.BufferAttribute;
  positionVersion: number;
  indexVersion: number;
  blocks: Float64Array | null;
};
const STRIDE = 96; // 32 consecutive triangles, always aligned to primitives

/**
 * Finite-solenoid static tubes only. Ordinary WebGL scissoring still owns the
 * exact pixel boundary. Reject only a prefix and suffix of triangles whose
 * expanded projected boxes are disjoint; keep all interior triangles in the
 * original order. No substitute geometry, render targets, or index uploads.
 *
 * For w>0 the perspective projection of each point inside a triangle is a
 * convex combination of the projected vertices (weights proportional to w).
 * A clipped or ill-conditioned tube takes the original full-range path.
 * This proof is specific to ordinary TubeGeometry with no vertex displacement.
 */
export class E10TubeScissor {
  private readonly memo = new WeakMap<THREE.Mesh, Projection>();
  private readonly vp = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly point = new THREE.Vector4();
  private readonly changed: THREE.BufferGeometry[] = [];

  private compile(position: THREE.BufferAttribute, index: THREE.BufferAttribute) {
    const xy = new Float64Array(2 * position.count);
    for (let i = 0; i < position.count; ++i) {
      const p = this.point.set(position.getX(i), position.getY(i), position.getZ(i), 1)
        .applyMatrix4(this.local);
      if (!(p.w > 1e-3 && Math.abs(p.z) < .999999 * p.w &&
        Math.abs(p.x) < 8 * p.w && Math.abs(p.y) < 8 * p.w && Number.isFinite(p.w))) return null;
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
    return boxes;
  }

  render(group: THREE.Group, camera: THREE.Camera, clip: Rect,
    width: number, height: number, dpr: number, draw: () => void) {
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
      for (const mesh of group.children) {
        if (!(mesh instanceof THREE.Mesh) || !(mesh.geometry instanceof THREE.TubeGeometry)) continue;
        const g = mesh.geometry;
        if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity || g.groups.length ||
            mesh.morphTargetInfluences || Array.isArray(mesh.material) ||
            !(mesh.material instanceof THREE.MeshBasicMaterial || mesh.material instanceof THREE.MeshStandardMaterial) ||
            ('displacementMap' in mesh.material && mesh.material.displacementMap)) continue;
        const position = g.getAttribute('position'), index = g.index;
        if (!(position instanceof THREE.BufferAttribute) || !index ||
            index.count % 3 || index.count <= STRIDE) continue;
        this.local.multiplyMatrices(this.vp, mesh.matrixWorld);
        let e = this.memo.get(mesh);
        if (!e || e.position !== position || e.index !== index ||
            e.positionVersion !== position.version || e.indexVersion !== index.version ||
            !e.transform.equals(this.local)) {
          e = {transform:this.local.clone(), position, index, positionVersion:position.version,
            indexVersion:index.version, blocks:this.compile(position, index)};
          this.memo.set(mesh, e);
        }
        if (!e.blocks) continue;
        let start = index.count, end = 0;
        for (let k = 0; k < e.blocks.length; k += 4) {
          const v = e.blocks;
          if (v[k]! > r || v[k+1]! < l || v[k+2]! > t || v[k+3]! < b) continue;
          start = Math.min(start, k / 4 * STRIDE);
          end = Math.min(index.count, (k / 4 + 1) * STRIDE);
        }
        if (start === 0 && end === index.count) continue;
        this.changed.push(g);
        g.setDrawRange(start, Math.max(0, end - start));
      }
      draw();
    } finally {
      for (const geometry of this.changed) geometry.setDrawRange(0, Infinity);
      this.changed.length = 0;
    }
  }
}
