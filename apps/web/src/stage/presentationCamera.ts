import type { ParamRecord, Viewport } from '@physforge/sim-sdk';
import { fitAtomicCamera, type AtomicCameraWorldBounds } from './atomicCamera.js';
import { halfLifeViewBounds } from '../../../../simulations/modern-nuclear-recoil-decay/portraitLayout.js';
import { quantumViewBounds, quantumPortrait } from '../../../../simulations/modern-photoelectric-compton/sceneBounds.js';
import { THERMAL_BOUNDS } from '../../../../simulations/thermo-cycles-kinetic-md/sceneBounds.js';
import { RUTHERFORD_BOUNDS } from '../../../../simulations/modern-rutherford-bohr/sceneGeometry.js';
import { B4_SPRING_CLASSROOM_ENVELOPE, b4AtwoodCompactPresentationLayout } from '../../../../simulations/mech-free-sandbox/classroomView.js';
import { closedKeplerOrbitBounds } from '../../../../simulations/astro-orbital-mechanics/orbitGuide.js';
// E01 finite teaching apparatus: actual dotted beam axis, two physical plates.
// Fixed pixel caption clearance is supplied separately, not inflated world bounds.
const E01_TUBE_BOUNDS={minX:-1.6,maxX:2.7,minY:-1,maxY:1};
export function fitE01DeflectionDiagram(viewport:Viewport,safe:Parameters<typeof fitAtomicCamera>[3]){
  if(safe.right-safe.left<180||safe.bottom-safe.top<145)return null;
  return fitAtomicCamera({...viewport,scale:4},E01_TUBE_BOUNDS,[
    {x:-1.6,y:0,leftPx:-8,rightPx:0,topPx:-8,bottomPx:8},
    {x:2.7,y:0,leftPx:0,rightPx:8,topPx:-8,bottomPx:8},
    {x:0,y:1,leftPx:-42,rightPx:42,topPx:-32,bottomPx:4},
    {x:0,y:-1,leftPx:-42,rightPx:42,topPx:-4,bottomPx:32}
  ],safe);
}
// The exact equal-positive stock's initial trial particle starts at x=-2.2.
// The open field curves need not fit entirely, but the sources, initial
// particle and nearby teaching region must fit the real phone lane.
export function fitE01EqualStockPhone(viewport:Viewport,safe:Parameters<typeof fitAtomicCamera>[3]){
  if(viewport.width>500||safe.right-safe.left<180||safe.bottom-safe.top<145)return null;
  return fitAtomicCamera({...viewport,scale:.85},{minX:-2.35,maxX:2.35,minY:-1.65,maxY:1.65},[
    {x:-2.2,y:1,leftPx:-8,rightPx:8,topPx:-8,bottomPx:8},
    ...[-1.2,1.2].map(x=>({x,y:0,leftPx:-42,rightPx:42,topPx:-28,bottomPx:28}))
  ],safe);
}
const F01_TEACHING_BOUNDS={minX:-2.38,maxX:2.38,minY:-1.50,maxY:1.59};

/** Bounds of the teaching diagram, not a restriction on a teacher's manual view.
 * E01's field curves can continue outside the diagram; reserve the entire potential inset
 * and the central charge/plate construction, rather than clipping the inset itself.
 */
export function presentationDiagramBounds(id: string, p: ParamRecord, viewport?:Pick<Viewport,'width'|'height'>): AtomicCameraWorldBounds | null {
  switch (id) {
    case 'builder-mechanics-lab': return p.scenario==='spring-oscillator'?B4_SPRING_CLASSROOM_ENVELOPE:null;
    case 'modern-photoelectric-compton': return quantumViewBounds(p.mode,viewport);
    case 'thermo-cycles-kinetic-md': return THERMAL_BOUNDS;
    case 'thermo-piston-gas-laws': return F01_TEACHING_BOUNDS;
    case 'modern-rutherford-bohr': return p.mode==='rutherford'?RUTHERFORD_BOUNDS:null;
    case 'exp-mechanics-error-lab': return {minX:-2.3,maxX:2.3,minY:-1.75,maxY:1.65};
    case 'em-electrostatic-field':
      return p.mode === 'dipole-point-charges'
        ? { minX: -3.1, maxX: 3.1, minY: -2.15, maxY: 2.15 }
        : p.mode === 'deflection-tube' ? E01_TUBE_BOUNDS : { minX: -2.8, maxX: 2.8, minY: -1.65, maxY: 1.65 };
    case 'stse-em-launch-regen-brake':
      return p.mode === 'regen-brake'
        ? { minX: -2.35, maxX: 2.35, minY: -1.4, maxY: 1.65 }
        : { minX: -2.25, maxX: p.driveMode === 'constant-current' ? 3.25 : 2.25, minY: -1.45, maxY: 1.1 };
    case 'astro-orbital-mechanics':
      return p.mode === 'kepler-ellipse'
        ? closedKeplerOrbitBounds({
            mode: 'kepler-ellipse',
            v0Ratio: typeof p.v0Ratio === 'number' ? p.v0Ratio : 1.2,
            r2OverR1: typeof p.r2OverR1 === 'number' ? p.r2OverR1 : 2.4
          })
        : null;
    default: return null;
  }
}

/** Known finite diagrams that need their entire teaching content in the ordinary workbench.
 * Keep this separate from presentation framing: classroom layouts already have independent fits.
 */
export function workbenchDiagramBounds(id: string, p: ParamRecord): AtomicCameraWorldBounds | null {
  switch(id) {
    case 'builder-mechanics-lab': return p.scenario==='spring-oscillator'?B4_SPRING_CLASSROOM_ENVELOPE:null;
    case 'em-electrostatic-field':
      return p.mode==='dipole-point-charges' ? presentationDiagramBounds(id,p) : null;
    case 'stse-em-launch-regen-brake': return presentationDiagramBounds(id,p);
    case 'mech-dynamic-equilibrium': {
      // M02: the 1.48 m construction, 1.12 m normalized force vectors,
      // triangle origin x=2.25, and angle-plot right edge x=3.65.
      // Use a fixed mode envelope so the view does not chase the quasi-static sweep.
      const sphere=p.mode==='hemisphere-suspension';
      const rod=p.mode==='hinged-rod'||p.mode==='fixed-rod';
      return {minX:sphere?-2.65:rod?-2.3:-1.65,maxX:3.65,minY:rod?-1.95:-1.75,maxY:sphere?2.85:1.55};
    }
    case 'thermo-piston-gas-laws': return F01_TEACHING_BOUNDS;
    case 'exp-electrical-error-lab': return {minX:-2.25,maxX:2.25,minY:-2,maxY:1.76};
    case 'exp-mechanics-error-lab': return {minX:-2.3,maxX:2.3,minY:-1.75,maxY:1.65};
    case 'modern-nuclear-recoil-decay': return {minX:-2.4,maxX:2.4,minY:-1.84,maxY:1.6};
    case 'stse-em-devices-suite':
      return p.device==='cyclotron' ? {minX:-1.35,maxX:1.55,minY:-1.20,maxY:1.36} : null;
    default: return null;
  }
}
export function fitWorkbenchDiagram(viewport:Viewport,bounds:AtomicCameraWorldBounds,
  panelLeft:number,dockTop:number,content:Parameters<typeof fitAtomicCamera>[2]=[],topInset=24) {
  if(!Number.isFinite(panelLeft)||!Number.isFinite(dockTop))return null;
  const safe={left:24,right:Math.min(viewport.width,panelLeft)-32,
    top:topInset,bottom:Math.min(viewport.height,dockTop)-24};
  if(safe.right-safe.left<180||safe.bottom-safe.top<140)return null;
  return fitAtomicCamera(viewport,bounds,content,safe);
}

/** Only graph-rich T02/N01 opt in to this normal-workbench framing.
 * Reserve measured floating instruments without changing the canvas or physics.
 * A tiny remaining lane cannot honestly display the teaching diagram; leave the
 * ordinary view available behind the closable inspector in that case.
 */
export function fitDenseWorkbenchDiagram(id: string, p: ParamRecord, viewport: Viewport,
  panelLeft: number, dockTop: number) {
  if (id !== 'modern-photoelectric-compton' && id !== 'thermo-cycles-kinetic-md') return null;
  const bounds = presentationDiagramBounds(id, p, viewport);
  if (!bounds || !Number.isFinite(panelLeft) || !Number.isFinite(dockTop)) return null;
  const safe = {
    left: 24, right: Math.min(viewport.width, panelLeft) - 32,
    top: 24, bottom: Math.min(viewport.height, dockTop) - 32
  };
  if (safe.right - safe.left < 180 || safe.bottom - safe.top < 140) return null;
  return fitAtomicCamera(id==='modern-photoelectric-compton'&&quantumPortrait(viewport)?{...viewport,scale:4}:viewport, bounds, [], safe);
}

/** Direct, wide reference thermal composition: the real measured free lane
 * is authoritative, not the plugin's small natural view or obsolete gutters.
 * This helper has no camera ownership; the caller must exclude manual views,
 * Story, replay, alternate frames and active parameter handles. */
export function thermalReferenceBounds(mode:unknown):AtomicCameraWorldBounds{
  // The Carnot temperature control has a rail at y=-1.66. The rectangular
  // cycle has no such rail (last captions at -1.27); MD ends at -1.47.
  // Keep enough room for real label ink and fixed handle marks.
  return {...THERMAL_BOUNDS,minY:mode==='cycle-rect-pv'?-1.48:mode==='kinetic-md-box'?-1.66:THERMAL_BOUNDS.minY};
}
export function fitThermalReferenceDiagram(viewport:Viewport,safe:Parameters<typeof fitAtomicCamera>[3],mode?:unknown){
  if(viewport.width<600||viewport.height<340||safe.right-safe.left<300||safe.bottom-safe.top<220)return null;
  return fitAtomicCamera({...viewport,scale:4},thermalReferenceBounds(mode),[],safe);
}

/** Maximize the complete authored thermal envelope in a real empty rectangle.
 * Enumerating obstacle edges is exact for axis-aligned rectangles. In particular,
 * a small corner tool dock does not consume the entire bottom of the canvas.
 * Bounds already reserve physical labels and handles; the extra chrome gap
 * is scaled separately. No change to model coordinates or input mapping. */
export function fitThermalReferenceObstacles(viewport:Viewport,mode:unknown,
  obstacles:readonly {left:number;right:number;top:number;bottom:number}[]){
  const unit=Math.min(viewport.width,viewport.height)/509;
  const edge=mode==='kinetic-md-box'?Math.max(12,12*unit):Math.max(5,5*unit);
  const outer={left:edge,right:viewport.width-edge,top:edge,bottom:viewport.height-edge};
  const rects=obstacles.filter(r=>[r.left,r.right,r.top,r.bottom].every(Number.isFinite)&&
    r.right>0&&r.left<viewport.width&&r.bottom>0&&r.top<viewport.height&&r.right>r.left&&r.bottom>r.top)
    .map(r=>({left:Math.max(outer.left,r.left-edge),right:Math.min(outer.right,r.right+edge),
      top:Math.max(outer.top,r.top-edge),bottom:Math.min(outer.bottom,r.bottom+edge)}))
    .filter(r=>r.left<r.right&&r.top<r.bottom);
  const xs=[...new Set([outer.left,outer.right,...rects.flatMap(r=>[r.left,r.right])])].sort((a,b)=>a-b);
  const ys=[...new Set([outer.top,outer.bottom,...rects.flatMap(r=>[r.top,r.bottom])])].sort((a,b)=>a-b);
  let best:ReturnType<typeof fitThermalReferenceDiagram>=null, bestDistance=Infinity;
  const targetX=(outer.left+Math.min(outer.right,...rects.filter(r=>r.right>=outer.right-1).map(r=>r.left)))/2;
  const targetY=(outer.top+outer.bottom)/2;
  for(let i=0;i<xs.length-1;i++)for(let j=i+1;j<xs.length;j++){
    if(xs[j]!-xs[i]!<300)continue;
    for(let k=0;k<ys.length-1;k++)for(let l=k+1;l<ys.length;l++){
      const safe={left:xs[i]!,right:xs[j]!,top:ys[k]!,bottom:ys[l]!};
      if(safe.bottom-safe.top<220||rects.some(r=>Math.min(r.right,safe.right)-Math.max(r.left,safe.left)>1e-7&&Math.min(r.bottom,safe.bottom)-Math.max(r.top,safe.top)>1e-7))continue;
      const fit=fitThermalReferenceDiagram(viewport,safe,mode);
      if(!fit)continue;
      const b=fit.contentBounds,distance=Math.hypot((b.left+b.right)/2-targetX,(b.top+b.bottom)/2-targetY);
      if(!best||fit.camera.scale>best.camera.scale+1e-8||(Math.abs(fit.camera.scale-best.camera.scale)<=1e-8&&distance<bestDistance)){
        best=fit;bestDistance=distance;
      }
    }
  }
  return best;
}

/** The shell reserves the title, formula and controls outside these canvases.
 * Fit the diagram in the actual stage, using the same transform for handles and physics.
 * A fixed pixel margin also protects strokes and the ordinary label hit targets.
 */
export function fitPresentationDiagram(id: string, p: ParamRecord, viewport: Viewport) {
  if (id === 'builder-mechanics-lab' && p.scenario === 'atwood-constrained') {
    const compact = b4AtwoodCompactPresentationLayout(viewport.width, viewport.height);
    return compact ? fitAtomicCamera({ ...viewport, scale: compact.scale }, compact.apparatus, compact.labels, compact.safe) : null;
  }
  const bounds = presentationDiagramBounds(id, p, viewport);
  if (!bounds) return null;
  const f01Wide=id==='thermo-piston-gas-laws'&&viewport.width>=750&&viewport.height>=420;
  const margin = f01Wide ? 20 : 24;
  // The complete apparatus envelope is known. On a wide classroom stage,
  // fit it to available space rather than capping at the smaller initial view.
  return fitAtomicCamera(id==='modern-photoelectric-compton'&&quantumPortrait(viewport)?{...viewport,scale:4}:f01Wide ? {...viewport,scale:Math.max(2.2,viewport.scale)} : viewport, bounds, [], {
    left: margin, right: viewport.width - margin,
    top: margin, bottom: viewport.height - margin
  });
}

/** Screen-space readout lane from real DOM rectangles, independent of camera and physics. */
export function resolveCanvasReadoutLane(
  canvas: Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>,
  title: Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'> | null,
  panel: Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'> | null,
): NonNullable<Viewport['presentationReadoutArea']> {
  const left=16, edge=Math.max(left, canvas.width-16);
  const overlaps=(r: typeof title): r is NonNullable<typeof title> => !!r &&
    r.right>canvas.left && r.left<canvas.left+canvas.width &&
    r.bottom>canvas.top && r.top<canvas.top+canvas.height;
  let top=overlaps(title)?Math.max(12,title.bottom-canvas.top+10):12;
  let right=edge;
  if(overlaps(panel)&&panel.top-canvas.top<top+80&&panel.bottom-canvas.top>top){
    const available=panel.left-canvas.left-16;
    if(available-left>=Math.min(280,canvas.width*.45))right=Math.min(edge,available);
    else if(panel.bottom-canvas.top+90<canvas.height)top=panel.bottom-canvas.top+10;
  }
  return {left,right,top};
}

/** N03 has three distinct finite teaching diagrams. These bounds include
 * real traces, inset, graph axes, rail and caption anchors, not a fixed UI gutter. */
export function nuclearClassroomBounds(mode:unknown,viewport?:Pick<Viewport,'width'|'height'>):AtomicCameraWorldBounds{
  if(mode==='cloud-chamber-recoil')return {minX:-2.02,maxX:2.02,minY:-1.58,maxY:1.66};
  if(mode==='half-life-mc')return halfLifeViewBounds(viewport);
  return {minX:-1.92,maxX:2.22,minY:-1.24,maxY:1.22};
}
export function fitNuclearClassroom(viewport:Viewport,mode:unknown,safe:Parameters<typeof fitAtomicCamera>[3],
  content:Parameters<typeof fitAtomicCamera>[2]=[]){
  if(safe.right-safe.left<160||safe.bottom-safe.top<140)return null;
  // The old plugin default is a fallback, not a maximum camera scale.
  return fitAtomicCamera({...viewport,scale:4},nuclearClassroomBounds(mode,viewport),content,safe);
}
