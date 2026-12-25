import { DirectSpatialInputs } from './DirectSpatialInputs.js';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { getPixelsPerMeter, isSimulationPluginV3, type NumberParamSpec, type ParamRecord, type SimulationPluginV2, type ThreeSceneBridge, type Viewport } from '@physforge/sim-sdk';
import { DynamicTubeTrail } from './dynamicTubeTrail.js';
import { E10Footprint } from './e10Footprint.js';
import { E10TubeScissor } from './e10TubeScissor.js';
import { E10FrameDamage } from './e10FrameDamage.js';
import { CameraMorphController, alignedCanvasViewport, liftPoint, projectCameraDirection, separateScreenLabelBoxes } from './cameraMorphController.js';
import { spatialViewFromOrbit, type StorySpatialCommand, type PaintedSpatialCamera } from '../presentation/storyCamera.js';
import { brushedCopperMaterial, magneticFluxMaterial, dielectricGlassMaterial, coilCopperMaterial, coilFluxCoreMaterial, coilFluxHaloMaterial, createParticleGlow, applyFluxEndpointFade, createMagneticBackdrop, e10ConductorRadius, e10CopperMaterial, e10FluxCoreMaterial, e10FluxHaloMaterial, e10GridLineGeometry } from './spatialMaterials.js';
import { fitFusionSpatialFrame,projectFusionFrame } from './fusionFraming.js';
import { inductionOpeningPoints, inductionOpeningSafeRect, isStockInductionTeachingOpening } from './inductionSpatialFrame.js';
import { E10ParticleProjection,e10FluxRole,e10ProjectedCloudOverlaps,e10FrameSamples,placeE10ScreenLabels,type E10FrameMode,type E10ScreenRect } from './e10SceneFocus.js';
import { createPlanarFlagshipScene,fitB1SpatialFrame,b1ProjectedBounds,b1ProjectionFits } from './planarFlagshipScenes.js';
import { b1FieldCaption,b1StateCaption,b1FrameBounds,b1SafeRect } from '../../../../simulations/em-bounded-magnetic-field/plugin.js';
import type { BoundedMagneticParams,BoundedMagneticState } from '../../../../simulations/em-bounded-magnetic-field/engine.js';
import { createRemainingFlagshipScene } from './remainingFlagshipScenes.js';
import { magnetic3dDisplayPoint, magnetic3dDefaultVisibleHeight, magnetic3dDirectTargetOracle, type Magnetic3dDirectTarget } from '@physforge/simulations/em-3d-magnetic-fields';
import { fusionDisplayPoint,fusionDisplayGeometry,fusionGeometryKey,fusionVelocityVectors,fusionEventPoints,fusionStatus,fusionFramePoints,fusionSafeRect,fusionLessonSafeRect,fusionScreenFits } from '@physforge/simulations/stse-tokamak-magnetic-mirror';
import { orbitRenderSnapshot } from '@physforge/simulations/astro-orbital-mechanics';
import type { AstroOrbitalState,AstroOrbitalParams } from '../../../../simulations/astro-orbital-mechanics/engine.js';
import type { EmDevicesState } from '../../../../simulations/stse-em-devices-suite/engine.js';
import { flightReadout } from '../../../../simulations/stse-em-devices-suite/particleFlight.js';
import { cyclotronReadout } from '../../../../simulations/stse-em-devices-suite/cyclotronFlight.js';
import { isSensorDevice, sensorReadout, type EmDevicesParams } from '../../../../simulations/stse-em-devices-suite/engine.js';
import { getDeviceSchematic, deviceCueColor } from '../../../../simulations/stse-em-devices-suite/deviceGeometry.js';
import {
  buildMagneticConductorPaths,
  magneticFieldGeometrySignature,
  getMagneticDisplayFieldLines,
  type Magnetic3dParams,
  type Magnetic3dState
} from '@physforge/simulations/em-3d-magnetic-fields/engine';
import {
  computeMirrorLossConeDeg,
  fusionParallelVelocity,
  FUSION_TRAIL_CAP,
  TOKAMAK_MINOR_RADIUS_M,
  type TokamakMirrorParams,
  type TokamakMirrorState
} from '@physforge/simulations/stse-tokamak-magnetic-mirror/engine';

interface ThreeStageProps {
  readonly plugin: SimulationPluginV2<ParamRecord, unknown>;
  readonly simState: unknown;
  readonly simStateRef?: React.RefObject<unknown>;
  readonly getFrameState?: () => unknown;
  readonly params: ParamRecord;
  readonly getFrameParams?: () => ParamRecord;
  readonly storyCameraCommandRef?: React.RefObject<StorySpatialCommand | null>;
  readonly paintedCameraRef?: React.RefObject<PaintedSpatialCamera | null>;
  readonly activeLayers: ReadonlySet<string>;
  readonly getFrameLayers?: () => ReadonlySet<string>;
  readonly presentationMode?: boolean;
  readonly theme?: 'chalkboard' | 'projector';
  readonly morphTarget?: 0 | 1;
  readonly initialFlatViewport?: Viewport;
  readonly onMorphProgress?: (progress: number) => void;
  readonly onMorphFlat?: (viewport: Viewport,b1Automatic?:boolean) => void;
  readonly initialB1AutoFit?:boolean;
  readonly stockDeviceStory?:boolean;
  readonly b1AutoFitAllowed?:boolean;
  readonly b1ResetViewNonce?:number;
  readonly b1ScopeCollapsed?:boolean;
  readonly onWebGLFallback?: () => void;
  readonly allowDirectInitialEdit?: boolean;
  readonly onDirectInitialEdit?: (key:string,value:number,label:string)=>void;
}

function disposeObjectResources(root: THREE.Object3D): void {
  root.traverse((child) => {
    if (
      child instanceof THREE.Mesh ||
      child instanceof THREE.Line ||
      child instanceof THREE.LineSegments
    ) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

function disposeGroupChildren(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0]!;
    group.remove(child);
    disposeObjectResources(child);
  }
}

function mapMagneticPoint(point: { x: number; y: number; z: number }): THREE.Vector3 {
  const p = magnetic3dDisplayPoint(point);
  return new THREE.Vector3(p.x, p.y, p.z);
}

const magneticAxisColors = [
  { name: 'X', color: '#fb7185', direction: { x: 1, y: 0, z: 0 } },
  { name: 'Y', color: '#4ade80', direction: { x: 0, y: 1, z: 0 } },
  { name: 'Z', color: '#38bdf8', direction: { x: 0, y: 0, z: 1 } }
] as const;

// An interior arrow may be hidden by copper. Keep the depth test and the
// actual world arrow; repeat its view-plane direction in a separate key.
// In particular, two nearly collinear projections do not imply v ∥ B.
function ViewBearing({kind,swatch}:{kind:'v'|'a'|'B';swatch:string}) {
  return <>
    <i className={'h-2 w-2 rounded-full '+swatch} />
    <svg className="pf-view-bearing" data-bearing={kind} viewBox="-10 -10 20 20" aria-hidden="true">
      <path fill="currentColor" d="M-9,-1.4H2V-5L10,0 2,5V1.4H-9Z" visibility="hidden" />
      <text x="0" y="5" fontSize="15" fontWeight="bold" textAnchor="middle" fill="currentColor">·</text>
    </svg>
  </>;
}

function updateViewBearings(legend:HTMLElement,state:Magnetic3dState,camera:THREE.Camera):void {
  const v=mapMagneticPoint(state.velocity),a=mapMagneticPoint(state.lorentzForce),b=mapMagneticPoint(state.bAtParticle);
  const caption=legend.querySelector<HTMLElement>('[data-field-angle]');
  if(caption) {
    const enabled=state.fieldDefined&&v.length()>1e-10&&b.length()>1e-10;
    const value=enabled?(v.angleTo(b)*180/Math.PI).toFixed(1)+'°':'—';
    if(caption.textContent!==value)caption.textContent=value;
  }
  for(const [key,world] of [['v',v],['a',a],['B',b]] as const){
    const icon=legend.querySelector<SVGElement>('[data-bearing="'+key+'"]');
    if(!icon)continue;
    const n=projectCameraDirection(world,camera);
    const glyph=key!=='v'&&!state.fieldDefined?'—':world.length()<=1e-10?'0':
      Math.hypot(n.x,n.y)<1e-6?(n.z>0?'⊙':'⊗'):'';
    const arrow=icon.querySelector('path')!,text=icon.querySelector('text')!;
    if(text.textContent!==glyph)text.textContent=glyph;
    const visible=glyph?'hidden':'visible';
    if(arrow.getAttribute('visibility')!==visible)arrow.setAttribute('visibility',visible);
    if(!glyph) {
      const transform='rotate('+(-Math.atan2(n.y,n.x)*180/Math.PI).toFixed(3)+')';
      if(arrow.getAttribute('transform')!==transform)arrow.setAttribute('transform',transform);
    }
  }
}

function updateMagneticAxisWidget(widget:SVGSVGElement,camera:THREE.Camera,directPhysicalAxes=false,fusionMode?:TokamakMirrorParams['mode'],deviceAxes=false):void{
  const directions = magneticAxisColors.map(axis => projectCameraDirection(fusionMode?new THREE.Vector3(...Object.values(fusionDisplayPoint(axis.direction,fusionMode)) as [number,number,number]):deviceAxes?new THREE.Vector3(axis.direction.x,axis.direction.z,-axis.direction.y):directPhysicalAxes?new THREE.Vector3(axis.direction.x,axis.direction.y,axis.direction.z):mapMagneticPoint(axis.direction), camera));
  // S01's displayed axis uses three decimals; signed rounded zero is the same
  // direction, not a camera change. Keep every nonzero digit intact.
  const orientation = directions.map(v => v.toArray().map(x => {
    const rounded=x.toFixed(3);
    return fusionMode&&rounded==='-0.000'?'0.000':rounded;
  }).join(',')).join(';');
  if (widget.getAttribute('data-axis-orientation') === orientation) return;
  widget.setAttribute('data-axis-orientation', orientation);
  for (let i = 0; i < magneticAxisColors.length; i++) {
    const axis = magneticAxisColors[i]!, v = directions[i]!;
    const group = widget.querySelector<SVGGElement>(`[data-physical-axis="${axis.name}"]`);
    const line = group?.querySelector('line'), arrow = group?.querySelector('polygon'), label = group?.querySelector('text');
    if (!line || !arrow || !label) continue;
    const dx = v.x * 21, dy = -v.y * 21, length = Math.hypot(dx,dy);
    const x = 30 + dx, y = 30 + dy;
    if (length < 3.5) {
      line.setAttribute('visibility','hidden'); arrow.setAttribute('visibility','hidden');
      label.textContent = axis.name + (v.z > 0 ? '⊙' : '⊗');
      label.setAttribute('x','30'); label.setAttribute('y','39');
    } else {
      const ux = dx/length, uy = dy/length, bx = x-ux*5, by = y-uy*5;
      line.setAttribute('visibility','visible'); arrow.setAttribute('visibility','visible');
      line.setAttribute('x2',String(bx)); line.setAttribute('y2',String(by));
      arrow.setAttribute('points',`${x},${y} ${bx-uy*2.8},${by+ux*2.8} ${bx+uy*2.8},${by-ux*2.8}`);
      label.textContent = axis.name;
      label.setAttribute('x',String(30+ux*Math.min(26,length+6)));
      label.setAttribute('y',String(32+uy*Math.min(26,length+6)));
    }
  }
}

function updateVectorArrow(
  arrow: THREE.ArrowHelper,
  origin: THREE.Vector3,
  vector: THREE.Vector3,
  magnitude: number,
  lengthScale: number,
  minLength: number,
  maxLength: number
): number {
  if (!Number.isFinite(magnitude) || magnitude <= 1e-10) {
    arrow.visible = false;
    return 0;
  }

  arrow.visible = true;
  arrow.position.copy(origin);
  arrow.setDirection(vector.clone().multiplyScalar(1 / magnitude));
  const length = Math.max(minLength, Math.min(maxLength, magnitude * lengthScale));
  const headLength = Math.min(0.22, length * 0.32);
  arrow.setLength(length, headLength, Math.min(0.13, length * 0.2));
  const shaft = arrow.getObjectByName('magnetic-vector-shaft');
  if (shaft) {
    const stem = Math.max(0.001, length-headLength);
    shaft.scale.y = stem; shaft.position.y = stem/2;
  }
  return length;
}

/** Solid arrow shaft in the same local +Y direction as ArrowHelper's cone. */
function addMagneticVectorShaft(arrow: THREE.ArrowHelper, color: number): void {
  arrow.line.visible=false;
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,1,10),
    new THREE.MeshBasicMaterial({color,toneMapped:false}));
  shaft.name='magnetic-vector-shaft'; arrow.add(shaft);
  if (arrow.cone.material instanceof THREE.MeshBasicMaterial) arrow.cone.material.toneMapped=false;
}

class PerformanceGuard {
  private targetInterval = 1000 / 60;
  private slowFrames = 0;
  private recoveredFrames = 0;

  get interval(): number {
    return this.targetInterval;
  }

  observe(renderDurationMs: number): void {
    if (this.targetInterval > 1000 / 60) {
      this.recoveredFrames = renderDurationMs < 16 ? this.recoveredFrames + 1 : 0;
      if (this.recoveredFrames >= 45) {
        this.targetInterval = 1000 / 60;
        this.recoveredFrames = 0;
        this.slowFrames = 0;
      }
      return;
    }

    this.slowFrames = renderDurationMs > 24 ? this.slowFrames + 1 : 0;
    if (this.slowFrames >= 8) {
      this.targetInterval = 1000 / 30;
      this.slowFrames = 0;
      this.recoveredFrames = 0;
    }
  }

}

function createRadialGrid(magnetic = false): THREE.Group {
  const grid = new THREE.Group();
  const xLimit = 7;
  const nearZ = magnetic ? -5 : -2;
  const farZ = 8;
  for (let index = 0; index <= (magnetic ? 21 : 16); index++) {
    const z = nearZ + index * 0.625;
    const points = [
      new THREE.Vector3(-xLimit, -0.025, z),
      new THREE.Vector3(xLimit, -0.025, z)
    ];
    const material = new THREE.LineBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: (magnetic ? 0.055 : 0.035) + (magnetic ? 0.09 : 0.065) * Math.exp(-Math.abs(z) * 0.2),
      ...(magnetic?{vertexColors:true,depthWrite:false}:{})
    });
    grid.add(new THREE.Line(magnetic?e10GridLineGeometry(points[0]!,points[1]!):new THREE.BufferGeometry().setFromPoints(points), material));
  }
  for (let index = -14; index <= 14; index++) {
    const x = index * 0.5;
    const points = [
      new THREE.Vector3(x, -0.025, nearZ),
      new THREE.Vector3(x, -0.025, farZ)
    ];
    const material = new THREE.LineBasicMaterial({
      color: 0x475569,
      transparent: true,
      opacity: magnetic ? 0.13 : 0.075,
      ...(magnetic?{vertexColors:true,depthWrite:false}:{})
    });
    grid.add(new THREE.Line(magnetic?e10GridLineGeometry(points[0]!,points[1]!):new THREE.BufferGeometry().setFromPoints(points), material));
  }
  return grid;
}

function createWorldLabel(text: string, color: string): CSS2DObject {
  const element = document.createElement('div');
  element.className = 'pf-3d-label';
  element.textContent = text;
  element.style.color = color;
  return new CSS2DObject(element);
}

/**
 * 纯 Vanilla Three.js + OrbitControls 命令式懒加载 3D 舞台，卸载时释放 WebGL 与 DOM 资源。
 */
export const ThreeStage: React.FC<ThreeStageProps> = ({
  plugin,
  simState,
  simStateRef,
  getFrameState,
  params,
  activeLayers,
  getFrameLayers,
  presentationMode = false,
  theme = 'chalkboard',
  morphTarget = 0, initialFlatViewport, getFrameParams, storyCameraCommandRef, paintedCameraRef, onMorphProgress, onMorphFlat, onWebGLFallback,
  initialB1AutoFit=true,b1AutoFitAllowed=true,b1ResetViewNonce=0,b1ScopeCollapsed=false,stockDeviceStory=false,
  allowDirectInitialEdit=false,onDirectInitialEdit
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [spatialPickArmed,setSpatialPickArmed]=useState(false);
  const [spatialTarget,setSpatialTarget]=useState<Magnetic3dDirectTarget['anchorKind']|null>(null);
  const [spatialAnchor,setSpatialAnchor]=useState<{x:number;y:number;vectors:readonly {l:number;t:number;r:number;b:number}[]}|null>(null);
  const spatialPickRef=useRef(false);
  const canPickRef=useRef(false);
  const mirrorSpatial=plugin.meta.id==='stse-tokamak-magnetic-mirror'&&params.mode==='magnetic-mirror';
  canPickRef.current=allowDirectInitialEdit&&morphTarget===0&&(plugin.meta.id==='em-3d-magnetic-fields'||mirrorSpatial);
  const armSpatial=(on:boolean)=>{spatialPickRef.current=on;setSpatialPickArmed(on);};
  const dismissSpatial=()=>{armSpatial(false);setSpatialTarget(null);setSpatialAnchor(null);};
  useEffect(()=>{if(!canPickRef.current)dismissSpatial();},[allowDirectInitialEdit,morphTarget,mirrorSpatial,plugin]);

  const [e10Outside,setE10Outside]=useState(false);
  const e10Locate=useRef({outside:false,requested:false});
  const [e10Mode,setE10Mode]=useState<E10FrameMode>('body');
  const [e10Automatic,setE10Automatic]=useState(initialB1AutoFit&&b1AutoFitAllowed);
  // A teacher's explicit choice survives layout changes. The untouched default
  // can favor the conductor in a narrow portrait presentation.
  const e10ModeRequest=useRef<{mode:E10FrameMode|null;nonce:number}>({mode:null,nonce:0});
  const selectE10Mode=(mode:E10FrameMode)=>{
    if(!b1AutoFitAllowed||morphTarget!==0)return;
    e10Locate.current.requested=false;
    e10ModeRequest.current={mode,nonce:e10ModeRequest.current.nonce+1};
    setE10Mode(mode);
  };
  // A full-screen session owns a renderer lifetime. Returning to an
  // already-enabled studio 3D view must dispose that context without
  // toggling the user's view or resetting the host simulation.
  const [rendererEpoch,setRendererEpoch] = useState(0);
  const previousPresentationRef = useRef(presentationMode);
  const pendingExitRetirementRef=useRef(false);
  const exitCameraRef = useRef<{ modelId:string; position:THREE.Vector3; target:THREE.Vector3; fov:number; autoFit:boolean }|null>(null);
  useEffect(() => {
    if(previousPresentationRef.current&&!presentationMode)pendingExitRetirementRef.current=true;
    previousPresentationRef.current=presentationMode;
    // Custom bridges have no local morph loop. The vanilla path waits for
    // the settled perspective pose, or lets a pending 2D morph unmount it.
    if(plugin.mountThreeScene&&pendingExitRetirementRef.current&&morphTarget===0){
      pendingExitRetirementRef.current=false;
      setRendererEpoch(epoch=>epoch+1);
    }
  },[presentationMode,morphTarget,plugin]);
  const bridgeRef = useRef<ThreeSceneBridge<ParamRecord, unknown> | null>(null);
  const latestStateRef = useRef(simState);
  const latestParamsRef = useRef(params);
  const latestLayersRef = useRef(activeLayers);
  const themeRef = useRef(theme); themeRef.current = theme;
  const morphPropsRef = useRef({ morphTarget, onMorphProgress, onMorphFlat, onWebGLFallback });
  morphPropsRef.current = { morphTarget, onMorphProgress, onMorphFlat, onWebGLFallback };
  const deviceStoryRef=useRef(stockDeviceStory);deviceStoryRef.current=stockDeviceStory;
  const initialViewportRef = useRef(initialFlatViewport);
  const b1PolicyRef=useRef({allowed:b1AutoFitAllowed,nonce:b1ResetViewNonce,presentation:presentationMode,scopeCollapsed:b1ScopeCollapsed});
  b1PolicyRef.current={allowed:b1AutoFitAllowed,nonce:b1ResetViewNonce,presentation:presentationMode,scopeCollapsed:b1ScopeCollapsed};
  latestStateRef.current = simState;
  latestParamsRef.current = params;
  latestLayersRef.current = activeLayers;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (paintedCameraRef) paintedCameraRef.current = null;
    // A null result from the owner-checked getter is intentional; never fall back to a previous model.
    const readState = () => getFrameState ? getFrameState() : simStateRef ? simStateRef.current : latestStateRef.current;
    const readLayers = () => getFrameLayers?.() ?? latestLayersRef.current;
    if (plugin.mountThreeScene) {
      const bridge = plugin.mountThreeScene(container);
      bridgeRef.current = bridge;
      const state = readState();
      if (state !== null && state !== undefined) bridge.sync(state, getFrameParams?.() ?? params, readLayers());

      const ro = new ResizeObserver(() => {
        if (!containerRef.current) return;
        bridge.resize(containerRef.current.clientWidth, containerRef.current.clientHeight);
      });
      ro.observe(container);

      return () => {
        ro.disconnect();
        bridge.dispose();
        bridgeRef.current = null;
      };
    }

    const isMag3d = plugin.meta.id === 'em-3d-magnetic-fields';
    const isTokamak3d = plugin.meta.id === 'stse-tokamak-magnetic-mirror';
    const isBoundedStage=plugin.meta.id==='builder-composite-em-field';
    const isOrbitStage=plugin.meta.id==='astro-orbital-mechanics';
    const isInductionStage=plugin.meta.id==='em-induction-double-rod';
    const isDeviceStage=plugin.meta.id==='stse-em-devices-suite';
    const magneticAxisWidget = isMag3d||isBoundedStage||isTokamak3d||isDeviceStage ? container.querySelector<SVGSVGElement>('[data-magnetic-axis-widget]') : null;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(240, container.clientHeight);
    const scene = new THREE.Scene();
    const magneticBackdrop=isMag3d||isDeviceStage||isBoundedStage||isTokamak3d||isOrbitStage?createMagneticBackdrop(isMag3d):null;
    scene.background = magneticBackdrop ?? new THREE.Color('#0b0f17');
    // An abstract electromagnetic field has no atmospheric attenuation.
    // Keep B1's small physical symbols legible when fitting a long trajectory.
    scene.fog = isMag3d||isBoundedStage||isTokamak3d||isOrbitStage?null:new THREE.FogExp2('#0b0f17',0.085);

    const spatial = isSimulationPluginV3(plugin) ? plugin.spatial3D : undefined;
    const initialMagneticParams = isMag3d ? (getFrameParams?.() ?? params) as Magnetic3dParams : null;
    const magneticFrameKey=(p:Magnetic3dParams)=>JSON.stringify([p.geometryType,p.geometryType==='uniform-helix'?null:p.radiusR]);
    let framedMagneticGeometry = initialMagneticParams?magneticFrameKey(initialMagneticParams):'';
    const orbitParams=isOrbitStage?(getFrameParams?.()??params) as AstroOrbitalParams:null;
    const framedSpec = spatial && initialMagneticParams ? { ...spatial, defaultVisibleHeight: magnetic3dDefaultVisibleHeight(initialMagneticParams,width/height) } : spatial&&orbitParams?{...spatial,defaultVisibleHeight:orbitParams.mode==='hohmann-transfer'?Math.max(5.8,2*orbitParams.r2OverR1+1.2):orbitParams.mode==='binary-lagrange'?5.8:5.9}:spatial;
    const morph = framedSpec ? new CameraMorphController(framedSpec, width, height) : null;
    const camera = morph?.perspCamera ?? new THREE.PerspectiveCamera(48, width / height, 0.1, 200);
    if (!morph) {
      camera.position.set(isMag3d ? 2.2 : 3.4, isMag3d ? 1.9 : 2.5, isMag3d ? 2.8 : 4.4);
      camera.lookAt(0, 0, 0);
    }
    const exitCamera=exitCameraRef.current?.modelId===plugin.meta.id?exitCameraRef.current:null;
    exitCameraRef.current=null;
    // The flat opening viewport belongs to the first 2D -> 3D transition,
    // not a renderer replacement while the 3D view is still enabled.
    const initialViewport = rendererEpoch===0?initialViewportRef.current:undefined;
    const orbitTarget = new THREE.Vector3();
    if(exitCamera){
      orbitTarget.copy(exitCamera.target);
      if(morph)morph.syncFromOrbitPosition(exitCamera.position,exitCamera.target,exitCamera.fov);
      else{camera.position.copy(exitCamera.position);camera.fov=exitCamera.fov;camera.updateProjectionMatrix();camera.lookAt(orbitTarget);}
    }
    if (morph && spatial && initialViewport) {
      const ppm = getPixelsPerMeter(initialViewport);
      orbitTarget.copy(liftPoint((initialViewport.width * 0.05 - initialViewport.offsetX) / ppm,
        initialViewport.offsetY / ppm, spatial.flattenPlane));
      morph.setFraming(orbitTarget, initialViewport.height / ppm);
      morph.startMorphTo(1, performance.now(), 0);
    }
    let lastMorphTarget: 0 | 1 = initialViewport && morph ? 1 : 0;
    let flatNotified = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: isMag3d, stencil: isMag3d });
    } catch {
      morphPropsRef.current.onWebGLFallback?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const cssRenderer = new CSS2DRenderer();
    cssRenderer.setSize(width, height);
    cssRenderer.domElement.style.position = 'absolute';
    cssRenderer.domElement.style.inset = '0';
    cssRenderer.domElement.style.overflow = 'hidden';
    cssRenderer.domElement.style.pointerEvents = 'none';
    cssRenderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(cssRenderer.domElement);

    // B1 has no reflective matter or transmissive box. Avoid allocating and
    // sampling a room environment solely to depict an abstract field.
    const pmremGenerator=isBoundedStage?null:new THREE.PMREMGenerator(renderer);
    const roomEnvironment=pmremGenerator?new RoomEnvironment():null;
    const environmentTarget=pmremGenerator&&roomEnvironment?pmremGenerator.fromScene(roomEnvironment,.04):null;
    if(environmentTarget)scene.environment=environmentTarget.texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.copy(orbitTarget);
    if (!morph || !initialViewport) controls.update();
    else controls.enabled = false;

    // A completed morph/keyframe owns the perspective pose. OrbitControls may
    // retain damping from a prior manual gesture even while it is disabled.
    // Flush on the handoff, not just before starting a keyframe, and restore
    // the authoritative pose before synchronizing the controller.
    const transferOrbitFromMorph = () => {
      if (!morph) return;
      const position = camera.position.clone(), rotation = camera.quaternion.clone();
      const target = morph.getOrbitTarget();
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.target.copy(target);
      controls.update();
      camera.position.copy(position);
      camera.quaternion.copy(rotation);
      controls.target.copy(target);
      controls.update();
      controls.enableDamping = damping;
    };

    const grid = createRadialGrid(isMag3d);
    const ambient = new THREE.HemisphereLight(0xc7e7ff, 0x101826, isMag3d||isDeviceStage ? 0.72 : 1.05);
    const keyLight = new THREE.DirectionalLight(0xffe1b1, isMag3d||isDeviceStage ? 2.0 : 3.1);
    keyLight.position.set(3.5, 5, 4);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, isMag3d||isDeviceStage ? 1.45 : 2.2);
    rimLight.position.set(-4, 2, -3);
    scene.add(grid, ambient, keyLight, rimLight);
    const planarDriver = createPlanarFlagshipScene(plugin.meta.id, scene) ?? createRemainingFlagshipScene(plugin.meta.id, scene);
    if (planarDriver) grid.visible = false;

    const staticGroup = new THREE.Group();
    const trailGroup = new THREE.Group();
    scene.add(staticGroup, trailGroup);
    const magneticTrail=isMag3d?new DynamicTubeTrail(301,.012,6):null;
    const magneticTrailHalo=isMag3d?new DynamicTubeTrail(301,.029,6):null;
    const applyTrailNearCameraFade = (mat: THREE.MeshBasicMaterial, minDistance = 0.85) => {
      mat.customProgramCacheKey = () => `pf-trail-near-fade-${minDistance}`;
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vPfTrailWorldPos;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvPfTrailWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vPfTrailWorldPos;')
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (distance(cameraPosition, vPfTrailWorldPos) < ${minDistance.toFixed(2)}) discard;`);
      };
      return mat;
    };
    if(magneticTrailHalo){
      const mesh=new THREE.Mesh(magneticTrailHalo.geometry,applyTrailNearCameraFade(new THREE.MeshBasicMaterial({color:0xff9b38,toneMapped:false,transparent:true,opacity:.20,depthWrite:false,blending:THREE.AdditiveBlending})));
      mesh.name='magnetic-particle-trail-halo';mesh.frustumCulled=false;trailGroup.add(mesh);
    }
    if(magneticTrail){
      const mesh=new THREE.Mesh(magneticTrail.geometry,applyTrailNearCameraFade(new THREE.MeshBasicMaterial({ color: 0xffcb75, toneMapped: false })));
      mesh.name='magnetic-particle-trail';mesh.frustumCulled=false;trailGroup.add(mesh);
    }
    const fusionTrail=isTokamak3d?new DynamicTubeTrail(FUSION_TRAIL_CAP,.009,6):null;
    const fusionHalo=isTokamak3d?new DynamicTubeTrail(FUSION_TRAIL_CAP,.023,6):null;
    if(fusionTrail&&fusionHalo){
      const halo=new THREE.Mesh(fusionHalo.geometry,new THREE.MeshBasicMaterial({color:0xffa445,toneMapped:false,transparent:true,opacity:.15,depthWrite:false,blending:THREE.AdditiveBlending}));
      const core=new THREE.Mesh(fusionTrail.geometry,new THREE.MeshBasicMaterial({color:0xffcb75,toneMapped:false}));
      core.name='fusion-particle-trail';halo.name='fusion-particle-trail-halo';core.frustumCulled=halo.frustumCulled=false;trailGroup.add(halo,core);
    }
    const fusionPins=isTokamak3d?new THREE.Group():null;
    if(fusionPins)scene.add(fusionPins);
    let fusionPinKey='',lastFusionTrail:TokamakMirrorState['trail']|null=null,lastFusionMode='';
    const sphereGeo = new THREE.SphereGeometry(1, 20, 20);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: isMag3d ? 0xffe8bd : 0x86efac,
      emissive: isMag3d ? 0xffb64f : 0x16a34a,
      emissiveIntensity: isMag3d ? 2.4 : 1.4,
      metalness: 0.2,
      roughness: 0.28
    });
    const marker = new THREE.Mesh(sphereGeo, sphereMat);
    const particleGlow = isMag3d||isTokamak3d ? createParticleGlow() : null;
    if (particleGlow) marker.add(particleGlow.sprite);
    const magneticOccluders:THREE.Mesh[]=[];
    const directFieldGeometry:THREE.Mesh[]=[];
    const fusionOpaqueGeometry:THREE.Mesh[]=[];
    const raycaster=new THREE.Raycaster();
    let directRayCamera:THREE.Camera|null=null;
    const pickSpatial=(event:PointerEvent)=>{
      if((!isMag3d&&!isTokamak3d)||!spatialPickRef.current||event.button!==0||!event.isPrimary||!canPickRef.current||!directRayCamera||morph?.isAnimating)return;
      const current=readState() as Magnetic3dState|TokamakMirrorState|null;
      if(!current||current.t!==0)return;
      // Capture only the explicit edit mode. Ordinary selection, drag and pinch still belong to OrbitControls.
      event.preventDefault();event.stopImmediatePropagation();
      const rect=renderer.domElement.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      const geometry=[...(marker.visible?[marker]:[]),...(isMag3d?[...magneticOccluders,...directFieldGeometry]:fusionOpaqueGeometry)];
      raycaster.setFromCamera(new THREE.Vector2(2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height),directRayCamera);
      const hit=raycaster.intersectObjects(geometry,false).find(x=>x.object.visible);
      if(!hit)return;
      const vectors=[velocityArrow,magneticFieldArrow,lorentzForceArrow].flatMap(arrow=>{
        if(!arrow.visible||!directRayCamera)return [];
        // Project the actual rendered arrow world bounds, not an icon-size guess.
        const box=new THREE.Box3().setFromObject(arrow,true);
        if(box.isEmpty())return [];
        const points:THREE.Vector3[]=[];
        for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
          points.push(new THREE.Vector3(x,y,z).project(directRayCamera));
        }
        if(points.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))return [];
        const xs=points.map(p=>(1+p.x)/2),ys=points.map(p=>(1-p.y)/2);
        return [{l:Math.min(...xs),t:Math.min(...ys),r:Math.max(...xs),b:Math.max(...ys)}];
      });
      const anchor={x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height,vectors};
      if(isTokamak3d){
        const liveParams=(getFrameParams?.()??latestParamsRef.current) as TokamakMirrorParams;
        // Only the visible mesh of the educational magnetic-mirror particle.
        // No invisible projected-point hotspot and no editable apparatus.
        if(liveParams.mode==='magnetic-mirror'&&hit.object===marker){
          setSpatialTarget('particle');setSpatialAnchor(anchor);armSpatial(false);
        }
        return;
      }
      const kind=hit.object===marker?'particle':magneticOccluders.includes(hit.object as THREE.Mesh)?'conductor':'uniform-field-line';
      const layers=readLayers();
      const p=(getFrameParams?.()??latestParamsRef.current) as Magnetic3dParams;
      const target=magnetic3dDirectTargetOracle(p).targets.find(x=>x.anchorKind===kind&&(!x.requiredLayer||layers.has(x.requiredLayer)));
      if(!target)return;
      setSpatialTarget(kind);setSpatialAnchor(anchor);armSpatial(false);
    };
    if(isMag3d||isTokamak3d)renderer.domElement.addEventListener('pointerdown',pickSpatial,true);

    const e10Projection=isMag3d?new E10ParticleProjection():null;
    const mirrorProjection=isTokamak3d?new E10ParticleProjection():null;
    const e10Ring=isMag3d?document.createElement('div'):null;
    if(e10Ring){
      e10Ring.dataset.testid='e10-occlusion-ring';e10Ring.setAttribute('aria-hidden','true');
      Object.assign(e10Ring.style,{position:'absolute',left:'0',top:'0',display:'none',pointerEvents:'none',border:'2px dashed #fff2c1',borderRadius:'50%',boxSizing:'border-box',zIndex:'1',boxShadow:'0 0 0 1px #0b1018, inset 0 0 0 1px #0b1018',filter:'drop-shadow(0 0 1px #080d16) drop-shadow(0 0 2px #080d16)'});
      container.appendChild(e10Ring);
    }
    scene.add(marker);
    if (planarDriver) marker.visible = false;

    const velocityArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.65, 0xfacc15, 0.2, 0.12);
    const lorentzForceArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.55, 0xfb7185, 0.18, 0.11);
    const magneticFieldArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 0.6, 0x38bdf8, 0.2, 0.12);
    velocityArrow.name = 'particle-velocity-vector';
    lorentzForceArrow.name = 'particle-lorentz-force-vector';
    magneticFieldArrow.name = 'particle-magnetic-field-vector';
    if (isMag3d||isTokamak3d) {
      addMagneticVectorShaft(velocityArrow,0xffd36b);
      addMagneticVectorShaft(lorentzForceArrow,isTokamak3d?0xf472b6:0xfb7185);
      addMagneticVectorShaft(magneticFieldArrow,0x54d7ed);
    }
    velocityArrow.visible = false;
    lorentzForceArrow.visible = false;
    magneticFieldArrow.visible = false;
    scene.add(velocityArrow, lorentzForceArrow, magneticFieldArrow);

    const velocityLabel = createWorldLabel('v', '#facc15');
    const forceLabel = createWorldLabel('a洛', '#fb7185');
    const fieldLabel = createWorldLabel('B', '#38bdf8');
    velocityLabel.visible = false;
    forceLabel.visible = false;
    fieldLabel.visible = false;
    scene.add(velocityLabel, forceLabel, fieldLabel);
    // CSS2DRenderer normally attaches labels on its first render. Mount E10
    // labels before layout so the very first paused frame can measure the
    // real responsive font instead of using the detached 30x32 fallback.
    if(isMag3d)for(const label of [velocityLabel,forceLabel,fieldLabel]){
      label.element.style.display='none';
      cssRenderer.domElement.appendChild(label.element);
    }

    const performanceGuard = new PerformanceGuard();
    let lastConfigSig = '';
    let lastMagneticTrail:Magnetic3dState['trail']|null=null;
    let lastSyncedState: unknown;
    let rafId = 0;
    let dirty = true;
    let contextLost = false;
    let lastRenderTime = -Infinity;
    // Only E10's finite-solenoid scene has the audited static / moving mesh split.
    const e10Damage=isMag3d&&renderer.getContext().getContextAttributes()?.preserveDrawingBuffer
      ? new E10FrameDamage() : null;
    // Project spatially coherent bounds separately before taking ONE screen-space union.
    // A world-space AABB between widely separated depths can cover untouched pixels.
    // The lists/tube/quality, clear, depth, draw order and number of render passes stay unchanged.
    const footprint=e10Damage&&renderer.getContext().getContextAttributes()?.stencil?new E10Footprint():null;
    const e10Moving=[marker,velocityArrow,magneticFieldArrow,lorentzForceArrow,trailGroup];
    const e10GL=footprint?renderer.getContext():null;
    const e10Front=!!e10GL&&renderer.capabilities.precision==='highp'&&
      (e10GL.getShaderPrecisionFormat(e10GL.VERTEX_SHADER,e10GL.HIGH_FLOAT)?.precision??0)>=23&&
      e10GL.getParameter(e10GL.SUBPIXEL_BITS)>=4;
    const screenCoverage={overlaps:(l:number,r:number,b:number,t:number)=>r>=-1&&l<=1&&t>=-1&&b<=1};
    const e10Tubes = isMag3d ? new E10TubeScissor() : null;
    const e10PartBounds=isMag3d?Array.from({length:5+Math.ceil(301/24)},()=>new THREE.Box3()):[];
    const movingCenter=new THREE.Vector3(),movingScale=new THREE.Vector3();
    const e10RenderSize=new THREE.Vector2();
    const expandMovingRadius=(bounds:THREE.Box3,p:{x:number;y:number;z:number},r:number)=>{
      bounds.expandByPoint(movingCenter.set(p.x-r,p.y-r,p.z-r));
      bounds.expandByPoint(movingCenter.set(p.x+r,p.y+r,p.z+r));
    };

    const markDirty = () => {
      dirty = true;
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      e10Damage?.invalidate();footprint?.invalidate();
      morphPropsRef.current.onWebGLFallback?.();
    };
    const onContextRestored = () => {
      contextLost = false;
      e10Damage?.invalidate();
      dirty = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);
    controls.addEventListener('change', markDirty);
    let b1AutoFit=exitCamera?.autoFit??initialB1AutoFit,b1FramingKey='',b1FramedAt=-Infinity,b1RenderCount=0,pfRenderCount=0,pfGlFrameCount=0;
    let b1LastPolicy=b1PolicyRef.current;
    let deviceStoryAuto=isDeviceStage&&(exitCamera?.autoFit??initialB1AutoFit),deviceStoryKey='';
    let deviceSafe:{left:number;right:number;top:number;bottom:number}|null=null;
    let deviceLastPolicy=b1PolicyRef.current;
    const lockDeviceCamera=()=>{deviceStoryAuto=false;dirty=true;};
    if(isDeviceStage)controls.addEventListener('start',lockDeviceCamera);
    const lockB1Camera=()=>{b1AutoFit=false;};
    if(isBoundedStage||isTokamak3d||isMag3d)controls.addEventListener('start',lockB1Camera);
    // OrbitControls continues applying its damping tail even after the change
    // event threshold stops marking the scene dirty. A later palette repaint
    // then unexpectedly reveals that hidden camera motion. Settle and publish
    // the final actual render for S01 only; never disable damping during input.
    type FusionOrbitPhase='idle'|'gesture'|'damping'|'final-render';
    let fusionOrbitPhase:FusionOrbitPhase='idle',fusionOrbitStableFrames=0,fusionOrbitQuiescent=false;
    const fusionPreviousPosition=new THREE.Vector3(),fusionPreviousTarget=new THREE.Vector3(),fusionPreviousQuaternion=new THREE.Quaternion();
    const setFusionOrbitPhase=(phase:FusionOrbitPhase)=>{
      fusionOrbitPhase=phase;
      if(isTokamak3d)container.dataset.s01OrbitPhase=phase;
    };
    const cancelFusionOrbitSettle=()=>{
      if(!isTokamak3d)return;
      fusionOrbitQuiescent=false;fusionOrbitStableFrames=0;setFusionOrbitPhase('idle');
    };
    const startFusionOrbit=()=>{
      fusionOrbitQuiescent=false;fusionOrbitStableFrames=0;setFusionOrbitPhase('gesture');
    };
    const endFusionOrbit=()=>{
      fusionOrbitQuiescent=false;fusionOrbitStableFrames=0;setFusionOrbitPhase('damping');dirty=true;
    };
    if(isTokamak3d){
      setFusionOrbitPhase('idle');
      controls.addEventListener('start',startFusionOrbit);
      controls.addEventListener('end',endFusionOrbit);
    }
    const updateOrbitControls=()=>{
      // The damping residual was explicitly flushed. Re-running lookAt and
      // spherical conversion on an idle, manually owned camera only introduces
      // rounding drift. New gestures, authored morphs and resets reopen updates.
      if(isTokamak3d&&fusionOrbitQuiescent&&!b1AutoFit)return;
      if(!isTokamak3d||fusionOrbitPhase!=='damping'){controls.update();return;}
      fusionPreviousPosition.copy(camera.position);
      fusionPreviousTarget.copy(controls.target);
      fusionPreviousQuaternion.copy(camera.quaternion);
      controls.update();
      const scale=Math.max(1,camera.position.distanceTo(controls.target));
      const q=camera.quaternion,p=fusionPreviousQuaternion;
      const rotation=Math.min(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z,q.w-p.w),Math.hypot(q.x+p.x,q.y+p.y,q.z+p.z,q.w+p.w));
      // Measure the real pose update, not OrbitControls' change event or a
      // stale DOM frame. Flush only a sub-pixel residual after 4 stable ticks.
      const stable=fusionPreviousPosition.distanceTo(camera.position)<=scale*1e-7&&
        fusionPreviousTarget.distanceTo(controls.target)<=scale*1e-7&&rotation<=1e-7;
      fusionOrbitStableFrames=stable?fusionOrbitStableFrames+1:0;
      if(fusionOrbitStableFrames<4)return;
      const damping=controls.enableDamping;
      controls.enableDamping=false;
      controls.update();
      controls.enableDamping=damping;
      fusionOrbitQuiescent=true;setFusionOrbitPhase('final-render');dirty=true;
    };
    // An authored E04 opening may fit the real circuit once its transition
    // settles. A teacher orbit/pan/zoom owns subsequent framing.
    let inductionOpeningAuto=isInductionStage&&!exitCamera&&isStockInductionTeachingOpening(getFrameParams?.()??params),
      inductionOpeningKey='',inductionOpeningCheckedAt=-Infinity;
    const lockInductionOpening=()=>{inductionOpeningAuto=false;dirty=true;};
    if(isInductionStage)controls.addEventListener('start',lockInductionOpening);
    const inductionOverlayRect=(testId:string)=>{
      const node=document.querySelector('[data-testid="'+testId+'"]');
      if(!node)return null;
      const r=node.getBoundingClientRect(),box=container.getBoundingClientRect(),style=getComputedStyle(node);
      if(r.width<=0||r.height<=0||style.display==='none'||style.visibility==='hidden')return null;
      const q=(n:number)=>Math.round(n*4)/4;
      return {left:q(r.left-box.left),right:q(r.right-box.left),top:q(r.top-box.top),bottom:q(r.bottom-box.top)};
    };
    let inductionSafe:ReturnType<typeof inductionOpeningSafeRect>|null=null;
    let magneticSceneFitKey='',magneticScenePoints:THREE.Vector3[]=[],magneticBodyPoints:THREE.Vector3[]=[];
    let lastMagneticSceneKey='',lastMagneticProjectionKey='';
    let lastMagneticShapeLayout='',magneticSceneSafe:E10ScreenRect|null=null,magneticSceneObstacles:E10ScreenRect[]=[];
    let lastE10ModeNonce=e10ModeRequest.current.nonce;
    let lastE10EffectiveMode:E10FrameMode|null=null;
    let lastE10Automatic=initialB1AutoFit&&b1PolicyRef.current.allowed;
    let magneticLayoutKey='',magneticLayoutViewportKey='',magneticLayoutAt=-Infinity;
    let e10LabelObstacles:E10ScreenRect[]=[];
    const measureE10Overlays=(presentation:boolean)=>{
      const box=container.getBoundingClientRect();
      const localRect=(selector:string):E10ScreenRect|null=>{
        const node=document.querySelector(selector);
        if(!node)return null;
        const r=node.getBoundingClientRect(),style=getComputedStyle(node);
        if(r.width<=0||r.height<=0||style.visibility==='hidden'||style.display==='none'||r.right<=box.left||r.left>=box.right||r.bottom<=box.top||r.top>=box.bottom)return null;
        // Quarter-pixel quantization prevents insignificant layout jitter
        // from initiating repeated automatic camera fits.
        const q=(v:number)=>Math.round(v*4)/4;
        return {left:q(r.left-box.left),right:q(r.right-box.left),top:q(r.top-box.top),bottom:q(r.bottom-box.top)};
      };
      const title=localRect('[data-testid="fullscreen-title"]');
      // E10 only: a wrapped actual title (not a nominal fixed height) owns
      // its space. Do not change authored Story or manual camera transforms.
      const stack=container.querySelector<HTMLElement>('[data-testid="e10-legend-stack"]');
      const vector=container.querySelector<HTMLElement>('[data-testid="three-vector-legend"]');
      const focus=container.querySelector<HTMLElement>('[data-testid="e10-focus-legend"]');
      if(presentation&&title){
        const top=Math.ceil(title.bottom+8);
        if(stack){stack.style.top=top+'px';}
        else{
          if(vector)vector.style.top=top+'px';
          if(focus){const v=localRect('[data-testid="three-vector-legend"]');focus.style.top=Math.ceil((v?.bottom??top)+6)+'px';}
        }
      }else{if(stack)stack.style.removeProperty('top');if(vector)vector.style.removeProperty('top');if(focus)focus.style.removeProperty('top');}
      const panel=localRect(presentation?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
      const dock=localRect(presentation?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]');
      const legend=localRect('[data-testid="e10-legend-stack"]');
      e10LabelObstacles=[panel,dock,legend,...(!stack?[localRect('[data-testid="three-vector-legend"]'),localRect('[data-testid="e10-focus-legend"]')]:[]),title,...['three-axis-widget','stage-tool-dock','btn-expand-oscilloscope','story-hud'].map(id=>localRect('[data-testid="'+id+'"]'))].filter((r):r is E10ScreenRect=>r!==null);
      return {panel,dock,legend};
    };
    let magneticLayout:{panel:E10ScreenRect|null;dock:E10ScreenRect|null;legend:E10ScreenRect|null}={panel:null,dock:null,legend:null};

    const velocityLabelAnchor = new THREE.Vector3();
    const forceLabelAnchor = new THREE.Vector3();
    const fieldLabelAnchor = new THREE.Vector3();

    // S02 labels share the schematic anchors; rebuild only when direction/polarity changes.
    let deviceLabels: Array<{obj:CSS2DObject;anchor:THREE.Vector3}> = [];
    let deviceLabelSignature='';
    const clearDeviceLabels=()=>{for(const {obj} of deviceLabels){scene.remove(obj);obj.element.remove();}deviceLabels=[];};
    const syncDeviceLabels=(p:EmDevicesParams,layers:ReadonlySet<string>)=>{
      const signature=[p.device,p.carrierType,Math.sign(p.hallCurrentA),Math.sign(p.bFieldT),Math.sign(p.particleSpeedMps)].join(':');
      if(signature!==deviceLabelSignature){
        deviceLabelSignature=signature;clearDeviceLabels();
        if(isSensorDevice(p.device)){
          const diagram=getDeviceSchematic(p.device,p);
          const add=(text:string,color:string,x:number,y:number)=>{
            const obj=createWorldLabel(text,color),anchor=new THREE.Vector3(x,.22,-y);
            obj.element.dataset.deviceLabel=text;obj.position.copy(anchor);scene.add(obj);deviceLabels.push({obj,anchor});
          };
          for(const l of diagram.labels.filter(l=>/^(上|下) /.test(l.text)))add(l.text,'#f8fafc',l.x,l.y);
          for(const c of diagram.cues)add(c.label,deviceCueColor(c.kind),c.x+c.dx*.5,c.y+c.dy*.5);
        }
      }
      for(const {obj} of deviceLabels)obj.visible=layers.has('main');
    };

    const separateWorldLabels = (viewportWidth: number, viewportHeight: number) => {
      const activeCamera = morph?.getActiveCamera() ?? camera;
      activeCamera.updateMatrixWorld();
      const activeLabels: Array<{ obj: CSS2DObject; ndcZ: number; x: number; y: number; width: number; height: number }> = [];
      const candidates: Array<{ obj: CSS2DObject; anchor: THREE.Vector3 }> = [
        { obj: velocityLabel, anchor: velocityLabelAnchor },
        { obj: forceLabel, anchor: forceLabelAnchor },
        { obj: fieldLabel, anchor: fieldLabelAnchor },
        ...deviceLabels
      ];
      for (const item of candidates) {
        if (!item.obj.visible) continue;
        const projected = item.anchor.clone().project(activeCamera);
        if (![projected.x, projected.y, projected.z].every(Number.isFinite)) continue;
        // A previously hidden vector can become visible after a slider change.
        // Measure it before separation; the renderer still owns final visibility.
        if(isMag3d)item.obj.element.style.display='';
        const rect = item.obj.element.getBoundingClientRect();
        activeLabels.push({
          obj: item.obj,
          ndcZ: projected.z,
          x: (projected.x * 0.5 + 0.5) * viewportWidth,
          y: (-projected.y * 0.5 + 0.5) * viewportHeight,
          width: Math.max(30, rect.width, item.obj.element.offsetWidth, item.obj.element.dataset.deviceLabel ? item.obj.element.dataset.deviceLabel.length*12+12 : 0),
          height: Math.max(32, rect.height, item.obj.element.offsetHeight)
        });
      }
      const separated = isMag3d&&((b1AutoFit&&b1PolicyRef.current.allowed)||b1PolicyRef.current.presentation)
        ? placeE10ScreenLabels(activeLabels,viewportWidth,viewportHeight,e10LabelObstacles,
          Math.max(6,...activeLabels.map(item=>6*(Number.parseFloat(getComputedStyle(item.obj.element).fontSize)||22)/22)))
        : separateScreenLabelBoxes(activeLabels);
      for (let i = 0; i < activeLabels.length; i++) {
        const item = activeLabels[i]!, next = separated[i]!;
        // Exact inverse projection at the same NDC depth, including orthographic morph.
        item.obj.position.copy(new THREE.Vector3(
          next.x / viewportWidth * 2 - 1,
          1 - next.y / viewportHeight * 2,
          item.ndcZ
        ).unproject(activeCamera));
      }
    };

    const syncState = (
      state: unknown,
      curParams: ParamRecord,
      layers: ReadonlySet<string>
    ) => {
      if (state === null || state === undefined) return;
      if (planarDriver) { planarDriver.sync(state, curParams, layers); if(isDeviceStage)syncDeviceLabels(curParams as EmDevicesParams,layers); dirty = true; return; }
      if (isMag3d || isTokamak3d) {
        const magState = state as Magnetic3dState | TokamakMirrorState;
        const fusionParams = curParams as TokamakMirrorParams;
        const project = (point: { x: number; y: number; z: number }) => {
          if (isMag3d) return mapMagneticPoint(point);
          const p = fusionDisplayPoint(point, fusionParams.mode);
          return new THREE.Vector3(p.x, p.y, p.z);
        };
        const position = project(magState.position);
        marker.position.copy(position);

        if (isMag3d) {
          const magneticParams = curParams as Magnetic3dParams;
          const frameKey=magneticFrameKey(magneticParams);
          if (framedMagneticGeometry !== frameKey) {
            framedMagneticGeometry = frameKey;
            if (b1AutoFit && b1PolicyRef.current.allowed && morph && morph.getMorphT() === 0 && !morph.isAnimating) {
              morph.syncFromOrbitPosition(camera.position, controls.target, camera.fov);
              const aspect=(container.clientWidth || width)/(container.clientHeight || height);
              controls.target.set(0,0,0);
              morph.setFraming(controls.target,magnetic3dDefaultVisibleHeight(magneticParams,aspect));
              controls.update();
            }
          }
          const particleRadius = magneticParams.geometryType === 'uniform-helix'
            ? 0.055 : Math.max(0.025, 0.055 * Math.max(0.2, magneticParams.radiusR));
          marker.scale.setScalar(particleRadius);
          const particleState = state as Magnetic3dState;
          const vectorsVisible = layers.has('handednessTriad');
          const wire=magneticParams.geometryType==='straight-wire'||magneticParams.geometryType==='parallel-wires',vectorScale=wire?1.45:1;
          const velocity = mapMagneticPoint(particleState.velocity);
          const lorentzForce = mapMagneticPoint(particleState.lorentzForce);
          const magneticField = mapMagneticPoint(particleState.bAtParticle);
          const speed = velocity.length();
          const forceMagnitude = lorentzForce.length();
          const fieldMagnitude = magneticField.length();
          const velocityLength = vectorsVisible
            ? updateVectorArrow(velocityArrow, position, velocity, speed, 0.48*vectorScale, 0.48*vectorScale, 0.95*vectorScale)
            : 0;
          const forceLength = vectorsVisible&&particleState.fieldDefined
            ? updateVectorArrow(lorentzForceArrow, position, lorentzForce, forceMagnitude, 0.62*vectorScale, 0.4*vectorScale, 0.82*vectorScale)
            : 0;
          const fieldLength = vectorsVisible&&particleState.fieldDefined
            ? updateVectorArrow(magneticFieldArrow, position, magneticField, fieldMagnitude, 0.52*vectorScale, 0.45*vectorScale, 0.9*vectorScale)
            : 0;
          if(!particleState.fieldDefined){lorentzForceArrow.visible=false;magneticFieldArrow.visible=false;}
          if (!vectorsVisible) {
            velocityArrow.visible = false;
            lorentzForceArrow.visible = false;
            magneticFieldArrow.visible = false;
          }
          container.dataset.renderedVelocityArrow = String(velocityArrow.visible);
          container.dataset.renderedForceArrow = String(lorentzForceArrow.visible);
          container.dataset.renderedFieldArrow = String(magneticFieldArrow.visible);
          container.dataset.magneticRendered=JSON.stringify({t:particleState.t,geometryType:magneticParams.geometryType,uniformBz:magneticParams.uniformBz,qOverM:magneticParams.qOverM,currentI:magneticParams.currentI,vPerp:magneticParams.vPerp,vParallel:magneticParams.vParallel,radiusR:magneticParams.radiusR,position:particleState.position,velocity:particleState.velocity,B:particleState.fieldDefined?particleState.bAtParticle:null,a:particleState.fieldDefined?particleState.lorentzForce:null,fieldDefined:particleState.fieldDefined,domainHalted:particleState.domainHalted,trailCount:particleState.trail.length});
          velocityLabel.visible = velocityLength > 0;
          forceLabel.visible = forceLength > 0;
          fieldLabel.visible = fieldLength > 0;
          if (velocityLength > 0) {
            velocityLabelAnchor
              .copy(position)
              .add(velocity.clone().normalize().multiplyScalar(velocityLength + 0.24));
            velocityLabel.position.copy(velocityLabelAnchor);
          }
          if (forceLength > 0) {
            const forceLabelOffset = magneticParams.geometryType === 'finite-solenoid' ? 0.56 : 0.22;
            forceLabelAnchor
              .copy(position)
              .add(lorentzForce.clone().normalize().multiplyScalar(forceLength + forceLabelOffset));
            forceLabel.position.copy(forceLabelAnchor);
          }
          if (fieldLength > 0) {
            fieldLabelAnchor
              .copy(position)
              .add(magneticField.clone().normalize().multiplyScalar(fieldLength + 0.22));
            fieldLabel.position.copy(fieldLabelAnchor);
          }
          // Separate labels once, after the final camera is selected for this paint.
        } else {
          marker.scale.setScalar(.038);
          const fusion=state as TokamakMirrorState;
          const paper=themeRef.current==='projector';
          sphereMat.color.set(paper?(fusion.escaped?0xbe123c:0xb45309):(fusion.escaped?0xfb7185:0xffe9b0));
          sphereMat.emissive.set(paper?(fusion.escaped?0x881337:0x78350f):(fusion.escaped?0xa5253e:0xffaf4b));
          sphereMat.emissiveIntensity=paper?.18:1.4;
          if(fusionTrail&&fusionHalo&&(lastFusionTrail!==fusion.trail||lastFusionMode!==fusionParams.mode)){
            lastFusionTrail=fusion.trail;lastFusionMode=fusionParams.mode;
            fusionTrail.update(fusion.trail,p=>fusionDisplayPoint(p,fusionParams.mode));
            fusionHalo.update(fusion.trail,p=>fusionDisplayPoint(p,fusionParams.mode));
          }
          const vectors=fusionVelocityVectors(fusion,fusionParams);
          for(const [i,arrow] of [velocityArrow,magneticFieldArrow,lorentzForceArrow].entries()){
            const v=vectors[i]!,origin=new THREE.Vector3(v.a.x,v.a.y,v.a.z),delta=new THREE.Vector3(v.b.x-v.a.x,v.b.y-v.a.y,v.b.z-v.a.z);
            if(layers.has('velocityComponents')&&delta.length()>1e-8)updateVectorArrow(arrow,origin,delta,delta.length(),1,0,1);
            else arrow.visible=false;
          }
          velocityLabel.visible=forceLabel.visible=fieldLabel.visible=false;
          if(fusionPins){
            const pins=layers.has('eventPins')?fusionEventPoints(fusion,fusionParams):[];
            const key=JSON.stringify([fusionParams.mode,pins]);
            if(key!==fusionPinKey){
              fusionPinKey=key;disposeGroupChildren(fusionPins);
              for(const ev of pins){
                const color=ev.id==='fusion-escape'?0xfb7185:0x4ade80;
                const pin=new THREE.Mesh(new THREE.SphereGeometry(.065,12,8),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.75,wireframe:true,toneMapped:false}));
                pin.name=ev.id;pin.position.set(ev.point.x,ev.point.y,ev.point.z);fusionPins.add(pin);
              }
            }
          }

        }

        const configSignature = JSON.stringify({
          model: plugin.meta.id,
          params: isMag3d ? magneticFieldGeometrySignature(curParams as Magnetic3dParams) : fusionGeometryKey(fusionParams),
          conductors: layers.has('conductors'),
          fieldLines: layers.has('fieldLines3d')
        });
        if (configSignature !== lastConfigSig) {
          lastConfigSig = configSignature;
          disposeGroupChildren(staticGroup);
          magneticOccluders.length=0;
          fusionOpaqueGeometry.length=0;
          directFieldGeometry.length=0;

          if (isMag3d) grid.position.y = -1.2 * Math.max(0.2, (curParams as Magnetic3dParams).radiusR);
          let renderedConductorCount = 0,renderedCurrentArrowCount=0,renderedCurrentDirection=0;
          if (layers.has('conductors')) {
            const magneticParams = curParams as Magnetic3dParams;
            const fusionSegments=isTokamak3d?fusionDisplayGeometry(fusionParams).segments:[];
            const fusionSize = fusionParams.mode === 'tokamak' ? 24 : 32;
            const paths = isMag3d ? buildMagneticConductorPaths(magneticParams)
              : Array.from({ length: Math.ceil(fusionSegments.length / fusionSize) }, (_, i) => fusionSegments.slice(i*fusionSize, (i+1)*fusionSize));
            for (const group of paths) {
              if (group.length === 0) continue;
              const points = [group[0]!.a, ...group.map(segment => segment.b)].map(project);
              const closed = isTokamak3d || (isMag3d && ['single-loop','helmholtz-coil','finite-solenoid'].includes(magneticParams.geometryType));
              if (closed && points[0]!.distanceTo(points[points.length - 1]!) < 1e-8) points.pop();
              const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
              const radius = isMag3d ? e10ConductorRadius(magneticParams.geometryType,magneticParams.radiusR,magneticParams.solenoidTurns) : .043;
              const tubeGeo = new THREE.TubeGeometry(curve, Math.max(64, group.length), radius, isMag3d ? 14 : 10, closed);
              const copper=isMag3d?e10CopperMaterial():coilCopperMaterial();
              const conductor=new THREE.Mesh(tubeGeo,copper);
              if(isMag3d){conductor.name='e10-conductor';tubeGeo.computeBoundingBox();magneticOccluders.push(conductor);}
              else if(isTokamak3d){tubeGeo.computeBoundingBox();fusionOpaqueGeometry.push(conductor);}
              staticGroup.add(conductor);
              // Signed conventional current markers along real conductor tangents.
              if(isMag3d&&magneticParams.currentI!==0&&(!closed||renderedConductorCount%Math.max(1,Math.ceil(paths.length/4))===0)){
                for(const fraction of (closed?[.22]:[.25,.75])){
                  const idx=Math.max(1,Math.min(points.length-1,Math.floor(fraction*points.length)));
                  const a=points[idx-1]!,b=points[idx]!,dir=b.clone().sub(a).normalize().multiplyScalar(Math.sign(magneticParams.currentI));
                  const cone=new THREE.Mesh(new THREE.ConeGeometry(radius*1.55,radius*4,12),new THREE.MeshBasicMaterial({color:0xffd28c,toneMapped:false}));
                  cone.name='signed-current-arrow';cone.position.copy(a).lerp(b,.5);cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);staticGroup.add(cone);renderedCurrentArrowCount++;
                  renderedCurrentDirection=Math.sign(new THREE.Vector3(0,1,0).applyQuaternion(cone.quaternion).dot(b.clone().sub(a)));
                }
              }
              if (isMag3d && !closed) {
                // The visual finite conductor is a solid cylinder, not an open pipe.
                for (const [end, adjacent] of [[points[0]!,points[1]!],[points.at(-1)!,points.at(-2)!]] as const) {
                  const cap=new THREE.Mesh(new THREE.CircleGeometry(radius,16),copper.clone());
                  cap.position.copy(end);
                  cap.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),end.clone().sub(adjacent).normalize());
                  cap.name='e10-conductor-cap';cap.geometry.computeBoundingBox();magneticOccluders.push(cap);
                  staticGroup.add(cap);
                }
              }
              renderedConductorCount++;
            }
          }

          if (isTokamak3d && layers.has('conductors') && fusionParams.mode === 'tokamak') {
            const chamber = new THREE.Mesh(new THREE.TorusGeometry(fusionParams.majorRadiusM,TOKAMAK_MINOR_RADIUS_M,24,96),new THREE.MeshBasicMaterial({color:0x7dd3fc,transparent:true,opacity:.06,depthWrite:false,toneMapped:false}));
            chamber.name = 'tokamak-vacuum-chamber';
            staticGroup.add(chamber);
          }
          let renderedFieldCount = 0,meridianCount=0,contextCount=0;
          if (layers.has('fieldLines3d')) {
            const lines = isMag3d
              ? getMagneticDisplayFieldLines(curParams as Magnetic3dParams)
              : fusionDisplayGeometry(fusionParams).lines;
            for (const line of lines) {
              if (line.length < 2) continue;
              const points = line.map(project);
              const role=isMag3d?e10FluxRole((curParams as Magnetic3dParams).geometryType,line):'meridian';
              if(isMag3d){if(role==='meridian')meridianCount++;else contextCount++;}
              const closed=isMag3d&&points[0]!.distanceTo(points[points.length-1]!)<.06;
              if (isMag3d && closed && points[0]!.distanceTo(points[points.length - 1]!) < 1e-8) points.pop();
              const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
              const divisions=Math.min(512,Math.max(32,points.length));
              const geometry = new THREE.TubeGeometry(curve, divisions, isMag3d?(role==='meridian'?.0065:.0026):.009, 5, closed);
              applyFluxEndpointFade(geometry,closed);
              const fluxCore=new THREE.Mesh(geometry,isMag3d?e10FluxCoreMaterial(true,role):coilFluxCoreMaterial(true));
              if(isMag3d)fluxCore.name='e10-field-'+role;
              else if(isTokamak3d)fluxCore.name='fusion-field-core';
              staticGroup.add(fluxCore);
              if(isMag3d&&(curParams as Magnetic3dParams).geometryType==='uniform-helix'&&
                line.every(point=>Math.abs(point.x)<1e-10&&Math.abs(point.y)<1e-10))directFieldGeometry.push(fluxCore);

              if (isMag3d||isTokamak3d) {
                const haloGeometry = new THREE.TubeGeometry(curve, divisions, isMag3d?(role==='meridian'?.016:.007):.024, 5, closed);
                applyFluxEndpointFade(haloGeometry,closed);
                const halo=new THREE.Mesh(haloGeometry, isMag3d?e10FluxHaloMaterial(role):coilFluxHaloMaterial());
                if(isTokamak3d)halo.name='fusion-field-halo';
                staticGroup.add(halo);
                // Tangent of an actual ordered field sample, not a decorative direction.
                if (renderedFieldCount % (isTokamak3d?2:4) === 0) {
                  const index = Math.max(1, Math.floor(points.length / 2));
                  const start = points[index-1]!, delta = points[index]!.clone().sub(start);
                  if (delta.lengthSq() > 1e-10) {
                    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.085, 8), isMag3d?e10FluxCoreMaterial(false,role):coilFluxCoreMaterial());
                    if(isTokamak3d)cone.name='fusion-field-direction';
                    cone.position.copy(start).lerp(points[index]!, 0.5);
                    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), delta.normalize());
                    staticGroup.add(cone);
                  }
                }
              }
              renderedFieldCount++;
            }
          }
          if(isMag3d||isTokamak3d){
            container.dataset.fieldLineCount = String(renderedFieldCount);
            container.dataset.conductorCount = String(renderedConductorCount);
            if(isMag3d){container.dataset.currentArrowCount=String(renderedCurrentArrowCount);container.dataset.currentArrowDirection=String(renderedCurrentDirection);container.dataset.e10MeridianCount=String(meridianCount);container.dataset.e10ContextCount=String(contextCount);staticGroup.updateMatrixWorld(true);}
          }
        }

        if(isMag3d&&magneticTrail){
          const trail=(state as Magnetic3dState).trail;
          if(trail!==lastMagneticTrail){
            lastMagneticTrail=trail;magneticTrail.update(trail,magnetic3dDisplayPoint,magneticTrailHalo??undefined);
          }
        }
      } else {
        const generic = state as { x?: number; y?: number; z?: number; x1?: number };
        marker.position.set(generic.x ?? generic.x1 ?? 0, generic.y ?? 0, generic.z ?? 0);
      }
      dirty = true;
    };

    bridgeRef.current = {
      sync: syncState,
      resize: (nextWidth, nextHeight) => {
        const nextW = Math.max(320, nextWidth);
        const nextH = Math.max(240, nextHeight);
        if (morph) {
          if (morph.getMorphT() === 0 && !morph.isAnimating) morph.syncFromOrbitPosition(camera.position, controls.target, camera.fov);
          morph.resize(nextW, nextH);
        }
        else { camera.aspect = nextW / nextH; camera.updateProjectionMatrix(); }
        renderer.setSize(nextW, nextH);
        e10Damage?.invalidate();
        cssRenderer.setSize(nextW, nextH);
        dirty = true;
      },
      dispose: () => {
        cancelAnimationFrame(rafId);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        if(isMag3d||isTokamak3d)renderer.domElement.removeEventListener('pointerdown',pickSpatial,true);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.removeEventListener('change', markDirty);
        if(isDeviceStage)controls.removeEventListener('start',lockDeviceCamera);
        if(isBoundedStage||isTokamak3d||isMag3d)controls.removeEventListener('start',lockB1Camera);
        if(isTokamak3d){
          controls.removeEventListener('start',startFusionOrbit);
          controls.removeEventListener('end',endFusionOrbit);
          delete container.dataset.s01OrbitPhase;
          delete container.dataset.s01CameraPose;
        }
        if(isInductionStage)controls.removeEventListener('start',lockInductionOpening);
        e10Ring?.remove();
        planarDriver?.dispose();
        clearDeviceLabels();
        disposeGroupChildren(staticGroup);
        disposeGroupChildren(trailGroup);
        if(fusionPins){disposeGroupChildren(fusionPins);scene.remove(fusionPins);}
        scene.remove(velocityArrow, lorentzForceArrow, magneticFieldArrow, marker, velocityLabel, forceLabel, fieldLabel);
        disposeObjectResources(velocityArrow);
        disposeObjectResources(lorentzForceArrow);
        disposeObjectResources(magneticFieldArrow);
        if (particleGlow) { marker.remove(particleGlow.sprite); particleGlow.material.dispose(); particleGlow.texture.dispose(); }
        sphereGeo.dispose();
        sphereMat.dispose();
        disposeObjectResources(grid);
        footprint?.dispose();
        magneticBackdrop?.dispose();
        environmentTarget?.dispose();
        pmremGenerator?.dispose();
        if(roomEnvironment)disposeObjectResources(roomEnvironment);
        controls.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        if (cssRenderer.domElement.parentNode === container) container.removeChild(cssRenderer.domElement);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current) return;
      bridgeRef.current?.resize(containerRef.current.clientWidth, containerRef.current.clientHeight);
    });
    resizeObserver.observe(container);

    // S01 paper palette changes only display materials, never the camera,
    // physics state, geometry, field samples or WebGL context ownership.
    const fusionPaperBackground=new THREE.Color('#f8fafc');
    let lastFusionPalette:string|null=null;
    let lastFusionPaletteKey='';
    const applyFusionPalette=()=>{
      const paper=themeRef.current==='projector';
      const palette=paper?'projector':'chalkboard';
      const key=JSON.stringify([palette,lastConfigSig,fusionPinKey]);
      if(lastFusionPaletteKey===key)return;
      lastFusionPaletteKey=key;lastFusionPalette=palette;
      scene.background=paper?fusionPaperBackground:magneticBackdrop;
      const paint=(obj:THREE.Object3D,color:number,opacity?:number)=>{
        if(obj instanceof THREE.Mesh&&obj.material instanceof THREE.MeshBasicMaterial){obj.material.color.setHex(color);if(opacity!==undefined)obj.material.opacity=opacity;}
      };
      staticGroup.traverse(o=>{
        if(o.name==='fusion-field-core'||o.name==='fusion-field-direction')paint(o,paper?0x075985:0x75e5f1,paper?.95:.87);
        else if(o.name==='fusion-field-halo')paint(o,0x2ebbd7,paper?0:.11);
        else if(o.name==='tokamak-vacuum-chamber')paint(o,paper?0x0e7490:0x7dd3fc,paper?.09:.06);
      });
      const trail=trailGroup.getObjectByName('fusion-particle-trail');if(trail)paint(trail,paper?0x92400e:0xffcb75);
      const halo=trailGroup.getObjectByName('fusion-particle-trail-halo');if(halo)paint(halo,0xffa445,paper?0:.15);
      if(particleGlow)particleGlow.material.opacity=paper?0:1;
      for(const [arrow,head,shaft] of [[velocityArrow,paper?0x92400e:0xfacc15,paper?0x92400e:0xffd36b],[lorentzForceArrow,paper?0xbe123c:0xfb7185,paper?0xbe123c:0xf472b6],[magneticFieldArrow,paper?0x075985:0x38bdf8,paper?0x075985:0x54d7ed]] as const){
        arrow.setColor(new THREE.Color(head));const stem=arrow.getObjectByName('magnetic-vector-shaft');if(stem)paint(stem,shaft);
      }
      fusionPins?.children.forEach(pin=>paint(pin,pin.name==='fusion-escape'?(paper?0xbe123c:0xfb7185):(paper?0x166534:0x4ade80)));
    };
    let lastSyncedParams = getFrameParams?.() ?? latestParamsRef.current;
    let lastSyncedLayers = readLayers();
    syncState(readState(), lastSyncedParams, lastSyncedLayers);

    let coldSeedPaint: number | null = null;
    const renderLoop = (now: number) => {
      rafId = requestAnimationFrame(renderLoop);
      let startingColdSeed: number | null = null;
      if (morph) {
        if (coldSeedPaint !== null) {
          if (!contextLost) morph.anchorManualToPaint(coldSeedPaint, now);
          coldSeedPaint = null;
        }
        const target = morphPropsRef.current.morphTarget;
        const command = storyCameraCommandRef?.current;
        const wasEnabled = controls.enabled;
        let authored = false;
        if (command && command.modelId === plugin.meta.id &&
            target === (command.view.morphT === 1 ? 1 : 0)) {
          if (morph.getMorphT() === 0 && !morph.isAnimating) {
            morph.syncFromOrbitPosition(camera.position, controls.target, camera.fov);
          }
          if(isBoundedStage||isTokamak3d||isMag3d)b1AutoFit=isTokamak3d&&b1PolicyRef.current.allowed;
          cancelFusionOrbitSettle();
          if(isInductionStage){
            // An explicit authored keyframe owns the camera. Auto-fit is reserved for un-authored openings.
            inductionOpeningAuto=false;
            inductionOpeningKey='';inductionOpeningCheckedAt=-Infinity;inductionSafe=null;
          }
          if(isDeviceStage){deviceStoryAuto=deviceStoryRef.current&&command.view.morphT===0;deviceStoryKey='';}
          morph.startKeyframe(command.view, now, command.durationMs);
          if (isInductionStage) container.dataset.storyCameraApplied = JSON.stringify(command.view);
          if (storyCameraCommandRef) storyCameraCommandRef.current = null;
          lastMorphTarget = target;
          flatNotified = false;
          authored = true;
          dirty = true;
        } else if (target !== lastMorphTarget) {
          cancelFusionOrbitSettle();
          if(isInductionStage&&target===1){inductionOpeningAuto=false;inductionSafe=null;}
          if (target === 1 && morph.getMorphT() === 0 && !morph.isAnimating) {
            morph.syncFromOrbitPosition(camera.position, controls.target, camera.fov);
          }
          const coldRaise=(isMag3d||isInductionStage)&&target===0&&initialViewport&&morph.getMorphT()===1&&!morph.isAnimating;
          morph.startMorphTo(target, now);
          if(coldRaise&&morph.isAnimating)startingColdSeed=now;
          lastMorphTarget = target;
          flatNotified = false;
          dirty = true;
        }
        if (morph.update(now)) dirty = true;
        controls.enabled = morph.getMorphT() === 0 && !morph.isAnimating;
        if (controls.enabled) {
          if (!wasEnabled || authored) transferOrbitFromMorph();
          else updateOrbitControls();
        }
        const progress = morph.getMorphT();
        container.dataset.morphT = String(progress);
        morphPropsRef.current.onMorphProgress?.(progress);
      } else {
        updateOrbitControls();
      }

      // A pending flat transition already owns retirement: let it complete
      // and transfer its camera/ownership before unmounting. Never build an
      // extra renderer only to cut to Canvas. If the teacher reverses it
      // before unmount, retire once the restored perspective pose settles.
      if(pendingExitRetirementRef.current&&morphPropsRef.current.morphTarget===0&&
          (!morph||(morph.getMorphT()===0&&!morph.isAnimating))){
        pendingExitRetirementRef.current=false;
        setRendererEpoch(epoch=>epoch+1);
        return;
      }

      const b1Policy=b1PolicyRef.current;
      if(isBoundedStage||isTokamak3d||isMag3d){
        if(b1Policy.nonce!==b1LastPolicy.nonce){cancelFusionOrbitSettle();b1AutoFit=true;b1FramingKey='';magneticSceneFitKey='';lastMagneticProjectionKey='';lastMagneticShapeLayout='';b1FramedAt=-Infinity;dirty=true;}
        if(b1Policy.allowed!==b1LastPolicy.allowed||b1Policy.presentation!==b1LastPolicy.presentation||b1Policy.scopeCollapsed!==b1LastPolicy.scopeCollapsed)dirty=true;
        b1LastPolicy=b1Policy;
      }
      if(isDeviceStage){
        if(b1Policy.nonce!==deviceLastPolicy.nonce){deviceStoryAuto=true;deviceStoryKey='';dirty=true;}
        if(b1Policy.presentation!==deviceLastPolicy.presentation||b1Policy.allowed!==deviceLastPolicy.allowed){deviceStoryKey='';dirty=true;}
        deviceLastPolicy=b1Policy;
      }
      const latestState = readState();
      const frameParams = getFrameParams?.() ?? latestParamsRef.current;
      const frameLayers = readLayers();
      if(isMag3d){
        if(e10Locate.current.requested)dirty=true;
        const request=e10ModeRequest.current;
        if(frameParams.geometryType==='finite-solenoid'&&request.nonce!==lastE10ModeNonce){
          lastE10ModeNonce=request.nonce;
          if(b1Policy.allowed){b1AutoFit=true;magneticSceneFitKey='';lastMagneticShapeLayout='';lastMagneticProjectionKey='';dirty=true;}
        }
        // A mobile inspector can unmount without resizing the stage. Invalidate
        // its measured obstacle immediately rather than carry the old panel
        // into the next painted frame (the interval still handles animation).
        const panelMounted=!!document.querySelector(b1Policy.presentation?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const layoutViewportKey=JSON.stringify([container.clientWidth,container.clientHeight,b1Policy.presentation,b1Policy.scopeCollapsed,panelMounted]);
        if(layoutViewportKey!==magneticLayoutViewportKey||now-magneticLayoutAt>=150||magneticLayoutKey===''){
          magneticLayoutViewportKey=layoutViewportKey;
          magneticLayoutAt=now;
          magneticLayout=measureE10Overlays(b1Policy.presentation);
          const layoutKey=JSON.stringify([magneticLayout,e10LabelObstacles]);
          if(layoutKey!==magneticLayoutKey){magneticLayoutKey=layoutKey;dirty=true;}
        }
      }
      const fusionThemeChanged=isTokamak3d&&lastFusionPalette!==themeRef.current;
      if(fusionThemeChanged)dirty=true;
      const changed=latestState!==null&&latestState!==undefined&&(latestState!==lastSyncedState||frameParams!==lastSyncedParams||frameLayers!==lastSyncedLayers);
      const syncLatest=()=>{
        syncState(latestState,frameParams,frameLayers);
        lastSyncedState=latestState;lastSyncedParams=frameParams;lastSyncedLayers=frameLayers;
      };
      // B1's tube buffers are computed for a rendered frame, not every rAF
      // callback that the adaptive frame guard is about to discard.
      if(changed&&!isBoundedStage&&!isTokamak3d&&!isMag3d)syncLatest();
      if(changed&&(isBoundedStage||isTokamak3d||isMag3d))dirty=true;
      if(isInductionStage&&inductionOpeningAuto&&isStockInductionTeachingOpening(frameParams)&&morph&&morph.getMorphT()===0&&!morph.isAnimating&&
          (now-inductionOpeningCheckedAt>=250||!inductionOpeningKey)){
        inductionOpeningCheckedAt=now;
        const w=renderer.domElement.clientWidth||width,h=renderer.domElement.clientHeight||height;
        const presentation=b1Policy.presentation;
         const safe=inductionOpeningSafeRect(w,h,inductionOverlayRect(presentation?'fullscreen-formula':'right-control-panel'),
           inductionOverlayRect(presentation?'fullscreen-controls':'floating-scope-dock'),presentation?inductionOverlayRect('story-hud'):null);
         // Leave one orbit gesture of clearance for the stock perspective before
         // a user takes authority; the real overlay bounds remain the metric.
         const fit={...safe,right:safe.right-26,bottom:safe.bottom-14};
        const key=JSON.stringify([w,h,safe,frameParams,[...frameLayers]]);
        if(key!==inductionOpeningKey){
          inductionOpeningKey=key;inductionSafe=safe;
          const root=scene.getObjectByName('physforge-flagship-em-induction-double-rod');
          const points=root?inductionOpeningPoints(root):[];
          if(points.length&&fit.right-fit.left>140&&fit.bottom-fit.top>140){
            morph.syncFromOrbitPosition(camera.position,controls.target,camera.fov);
            fitFusionSpatialFrame(morph,points,w,h,fit);
            controls.target.copy(morph.getOrbitTarget());controls.update();dirty=true;
          }
        }
      }
      // Fit a stock S02 perspective after the authored orientation settles.
      // Use fixed actual mesh corners, not a moving tracer's instantaneous position.
      if(isDeviceStage&&(deviceStoryRef.current||b1Policy.allowed)&&deviceStoryAuto&&morph&&morph.getMorphT()===0&&!morph.isAnimating){
        const w=renderer.domElement.clientWidth||width,h=renderer.domElement.clientHeight||height;
        const cap=container.querySelector<HTMLElement>('[data-testid="s02-spatial-readout"]');
        const box=renderer.domElement.getBoundingClientRect(),r=cap?.getBoundingClientRect();
        const safe={left:12,right:w-12,top:12,bottom:Math.min(h-12,r?r.top-box.top-12:h-12)};
        // Direct presentation docks formula/controls; workbench can overlay its
        // parameter panel and scope. Reserve actual intersecting rectangles.
        for(const id of ['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-controls','story-hud','three-axis-widget']){
          const o=inductionOverlayRect(id);
          if(!o||o.right<=0||o.left>=w||o.bottom<=0||o.top>=h)continue;
          if(o.left>=w*.5&&o.bottom-o.top>=h*.2)safe.right=Math.min(safe.right,o.left-12);
          else if(o.top>=h*.5)safe.bottom=Math.min(safe.bottom,o.top-12);
        }
        deviceSafe=safe;
        const key=JSON.stringify([w,h,safe,frameParams.device,frameParams.carrierType,[...frameLayers].sort()]);
        if(key!==deviceStoryKey&&safe.right-safe.left>100&&safe.bottom-safe.top>100){
          const root=scene.getObjectByName('s02-fixed-apparatus');
          const points=root?inductionOpeningPoints(root):[];
          if(points.length){
            deviceStoryKey=key;
            morph.syncFromOrbitPosition(camera.position,controls.target,camera.fov);
            fitFusionSpatialFrame(morph,points,w,h,safe);
            controls.target.copy(morph.getOrbitTarget());controls.update();dirty=true;
          }
        }
      }
      // Never manufacture idle paints when context is lost or nothing changed.
      // When PerformanceGuard is healthy, follow native VSync (blocking only
      // sub-millisecond duplicate/out-of-order stamps) instead of hard-capping
      // high-refresh GPUs at 60.000 Hz; keep the 30 fps fallback for slow GPUs.
      if (contextLost || !dirty) return;
      const allowThreeFrame = performanceGuard.interval <= 1000 / 60 + 0.01
        ? Number.isFinite(now) && now - lastRenderTime >= 1
        : Number.isFinite(now) && now - lastRenderTime >= performanceGuard.interval;
      if (!allowThreeFrame) return;

      const renderStart = performance.now();
      if((changed&&(isBoundedStage||isTokamak3d||isMag3d))||fusionThemeChanged)syncLatest();
      if(isMag3d&&e10Locate.current.requested){
        e10Locate.current.requested=false;
        // A single manual pan in the existing world camera. Translate eye
        // and orbit target together at the actual paint instant. Never take
        // the camera from a story, a scrub or a morph; no tracking loop.
        if(frameParams.geometryType==='finite-solenoid'&&marker.visible&&latestState&&b1Policy.allowed&&
          morph&&!morph.isAnimating&&morph.getMorphT()===0&&controls.enabled&&e10Locate.current.outside){
          const target=marker.position.clone(),eye=camera.position.clone().sub(controls.target).add(target);
          if([target,eye].every(v=>Number.isFinite(v.x+v.y+v.z))){
            b1AutoFit=false;
            morph.syncFromOrbitPosition(eye,target,camera.fov);
            transferOrbitFromMorph();
            lastMagneticProjectionKey='';
          }
        }
      }
      if(isTokamak3d)applyFusionPalette();
      const b1=isBoundedStage&&latestState!==null&&latestState!==undefined?latestState as BoundedMagneticState:null;
      const bp=frameParams as BoundedMagneticParams;
      const rw=renderer.domElement.clientWidth||width,rh=renderer.domElement.clientHeight||height;
      if(b1&&morph&&morph.getMorphT()===0&&!morph.isAnimating){
        const safe=b1SafeRect(rw,rh,b1Policy.presentation,!b1Policy.scopeCollapsed);
        // Direct presentation has a real separate title/formula/control lane.
        // Fit the actual remaining canvas, not a second hypothetical overlay reserve.
        if(b1Policy.presentation&&b1Policy.allowed){
          Object.assign(safe,{left:12,right:rw-12,top:12,bottom:rh-12});
          const cr=container.getBoundingClientRect();
          for(const id of ['b1-field-caption','three-axis-widget','fullscreen-title','fullscreen-formula','fullscreen-controls']){
            const el=document.querySelector<HTMLElement>('[data-testid="'+id+'"]'),r=el?.getBoundingClientRect();
            if(!r||r.width<=0||r.height<=0||r.left>=cr.right||r.right<=cr.left||r.top>=cr.bottom||r.bottom<=cr.top)continue;
            const l=r.left-cr.left,top=r.top-cr.top;
            if(top>rh*.4)safe.bottom=Math.min(safe.bottom,top-12);
            else if(l>rw*.45)safe.right=Math.min(safe.right,l-12);
            else safe.top=Math.max(safe.top,r.bottom-cr.top+12);
          }
        }
        const key=JSON.stringify([bp.mode,bp.fieldScale,rw,rh,b1Policy.presentation,b1Policy.scopeCollapsed,safe]);
        const fresh=key!==b1FramingKey;
        if(fresh){b1FramingKey=key;}
        if(b1AutoFit&&b1Policy.allowed&&(fresh||now-b1FramedAt>=250)){
          b1FramedAt=now;
          const bounds=b1FrameBounds(b1,bp,frameLayers);
          if(fresh||!b1ProjectionFits(bounds,camera,rw,rh,safe)){
            morph.syncFromOrbitPosition(camera.position,controls.target,camera.fov);
            fitB1SpatialFrame(morph,bounds,rw,rh,safe);
            controls.target.copy(morph.getOrbitTarget());controls.update();
          }
        }
      }
      const fusion=isTokamak3d&&latestState!==null&&latestState!==undefined?latestState as TokamakMirrorState:null;
      const fp=frameParams as TokamakMirrorParams;
      const fusionPoints=fusion?fusionFramePoints(fusion,fp,frameLayers):null;
      if(fusionPoints&&morph&&morph.getMorphT()===0&&!morph.isAnimating){
        const safe=fusionLessonSafeRect(rw,rh,b1Policy.presentation,!b1Policy.scopeCollapsed);
        const canvasRect=container.getBoundingClientRect();
        for(const id of ['floating-scope-dock','mirror-loss-cone','s01-torus-status','fullscreen-controls']){
          const el=document.querySelector<HTMLElement>('[data-testid="'+id+'"]'),rect=el?.getBoundingClientRect();
          if(!rect||rect.width<=0||rect.height<=0||rect.left>=canvasRect.right||rect.right<=canvasRect.left||rect.top>=canvasRect.bottom||rect.bottom<=canvasRect.top)continue;
          const top=rect.top-canvasRect.top;
          if(top>rh*.4)safe.bottom=Math.min(safe.bottom,top-12);
          else if(!b1Policy.presentation&&(id==='mirror-loss-cone'||id==='s01-torus-status')){
            // Narrow workbench docks the essential status above the field,
            // not underneath the real sampled-scope overlay. Fit to both lanes.
            safe.top=Math.max(safe.top,rect.bottom-canvasRect.top+12);
          }
        }
        const key=JSON.stringify([fusionGeometryKey(fp),rw,rh,b1Policy.presentation,b1Policy.scopeCollapsed,[...frameLayers],safe]);
        const fresh=key!==b1FramingKey;
        if(fresh)b1FramingKey=key;
        if(b1AutoFit&&b1Policy.allowed){
          // Check every actual rendered frame; a final paused frame cannot
          // be left outside merely because the previous fit was <250 ms ago.
          if(fresh||!fusionScreenFits(projectFusionFrame(fusionPoints,camera,rw,rh),safe)){
            morph.syncFromOrbitPosition(camera.position,controls.target,camera.fov);
            fitFusionSpatialFrame(morph,fusionPoints,rw,rh,safe);
            controls.target.copy(morph.getOrbitTarget());controls.update();
          }
        }
      }
      if(isMag3d&&latestState&&morph&&morph.getMorphT()===0&&!morph.isAnimating){
        const p=frameParams as Magnetic3dParams;
        const wire=p.geometryType==='straight-wire'||p.geometryType==='parallel-wires';
        const solenoid=p.geometryType==='finite-solenoid';
        if(wire||solenoid){
          // Use the same static centerline samples as the rendered tubes. Do
          // not trim outer field lines or follow the time-dependent particle.
          // The existing 24px fitting margin covers symbolic tube/arrow widths.
          const geometryKey=JSON.stringify([magneticFrameKey(p),solenoid?p.solenoidTurns:null,solenoid?Math.sign(p.currentI):p.currentI===0]);
          if(lastMagneticSceneKey!==geometryKey){
            lastMagneticSceneKey=geometryKey;
            magneticBodyPoints=buildMagneticConductorPaths(p).flatMap(path=>path.flatMap(seg=>[mapMagneticPoint(seg.a),mapMagneticPoint(seg.b)]));
            magneticScenePoints=[...magneticBodyPoints];
            for(const line of getMagneticDisplayFieldLines(p))for(const q of line)magneticScenePoints.push(mapMagneticPoint(q));
          }
          const compactStage=(rw<600&&rh>rw)||rh<440;
          const compactPresentation=b1Policy.presentation&&compactStage;
          // The original reference is a conductor close-up. Retain every real
          // field mesh and the explicit whole-domain option; label the crop.
          // Never override a teacher's requested domain/manual/story view.
          const mode:E10FrameMode=solenoid?(e10ModeRequest.current.mode??'body'):'domain';
          if(solenoid&&mode!==lastE10EffectiveMode){lastE10EffectiveMode=mode;setE10Mode(mode);}
          const fitPoints=e10FrameSamples(mode,magneticBodyPoints,magneticScenePoints);
          const initialVectorKey=solenoid?[p.qOverM,p.vPerp,p.vParallel,frameLayers.has('handednessTriad')]:null;
          const key=JSON.stringify([geometryKey,rw,rh,b1Policy.presentation,b1Policy.scopeCollapsed,mode,solenoid?magneticLayoutKey:null,initialVectorKey,solenoid?p.currentI:null]);
          const conservative=fusionSafeRect(rw,rh,b1Policy.presentation,!b1Policy.scopeCollapsed);
          if(b1AutoFit&&b1Policy.allowed&&key!==magneticSceneFitKey&&magneticScenePoints.length){
            const shapeLayout=JSON.stringify([magneticFrameKey(p),solenoid?p.solenoidTurns:null,rw,rh,b1Policy.presentation,b1Policy.scopeCollapsed,mode,solenoid?magneticLayoutKey:null,initialVectorKey]);
            // Turning current off removes curves, not the conductor or the
            // teacher's framing. Keep the previous view of this same shape.
            const holdZero=solenoid&&p.currentI===0&&lastMagneticShapeLayout===shapeLayout&&magneticSceneSafe!==null;
            if(!holdZero){
              morph.syncFromOrbitPosition(camera.position,controls.target,camera.fov);
              magneticSceneSafe=conservative;magneticSceneObstacles=[];
              if(solenoid){
                const {panel,dock,legend}=magneticLayout;
                magneticSceneObstacles=[panel,dock,legend].filter((r):r is E10ScreenRect=>r!==null);
                // A fullscreen formula card occupies only a corner, not an
                // entire vertical strip. Try the larger real available stage
                // first, then a narrower fit, then the established safe area.
                // Docked formula/controls are outside this stage. Do not reserve
                // their old overlay footprint again; keep the axis widget clear.
                const dockedPortrait=compactPresentation&&rh>rw&&!panel&&!dock;
                const bottom=dock?Math.min(rh-24,dock.top-12):dockedPortrait||!b1Policy.presentation?rh-80:conservative.bottom;
                const top=b1Policy.presentation?54:38;
                const right=b1Policy.presentation||!panel?rw-24:panel.left-12;
                const broad={left:30,right,top,bottom};
                const belowLegend={...broad,top:Math.max(top,(legend?.bottom??top)+12)};
                const middle={...belowLegend,right:(right+conservative.right)/2};
                const narrow={...belowLegend,right:panel?Math.min(right,panel.left-16):conservative.right};
                const fallback=dockedPortrait?belowLegend:{...conservative,top:Math.max(conservative.top,belowLegend.top),bottom:Math.min(conservative.bottom,bottom)};
                // Short landscape stages cannot fit below a tall legend and above
                // the dock simultaneously. Use the free side of the actual
                // legend/dock before considering the old vertical fallback.
                const shortStage=rh<440;
                const rightOfLegend={...broad,left:Math.max(broad.left,(legend?.right??broad.left)+12),top:b1Policy.presentation?broad.top:12};
                const leftOfDock={...belowLegend,right:Math.min(right,(dock?.left??right)-12),bottom:rh-24};
                const rightOfDock={...broad,left:Math.max(broad.left,(dock?.right??broad.left)+12,(legend?.right??broad.left)+12),bottom:rh-80};
                // In the direct reference landscape frame, bias the real
                // coil toward the reference center without changing its geometry.
                // The original broad fit is still a fallback if any measured
                // body/overlay safety constraint fails.
                const hero=mode==='body'&&container.closest('[data-e10-compact-hero="true"]')!==null;
                // The hard 24px fit inset already reserves the conductor/arrow stroke.
                // In the direct close-up do not reserve the same HUD clearance twice.
                // A shallow real orbit exposes the finite coil length; only automatic
                // body framing owns this pose, never the teacher or an authored Story.
                if(hero){
                  const target=controls.target.clone(),distance=camera.position.distanceTo(target);
                  const direction=new THREE.Vector3().setFromSpherical(new THREE.Spherical(distance,1.365,-.618));
                  morph.syncFromOrbitPosition(target.clone().add(direction),target,camera.fov);
                }
                const heroFrame={...belowLegend,left:Math.max(belowLegend.left,Math.round(rw*.18)),right:panel?Math.min(belowLegend.right,panel.left-24):belowLegend.right,
                  top:b1Policy.presentation?Math.max(top,(legend?.bottom??top)+12,Math.round(rh*.14)):Math.max(top,legend?.bottom??top),
                  bottom:dock?Math.min(rh-24,dock.top-Math.round(.055*rh)):bottom};
                const heroFitOptions={padding:Math.round(Math.min(rw,rh)*.135),minFill:.78};
                const trials=shortStage?[rightOfLegend,...(dock?[rightOfDock]:[]),leftOfDock,broad,belowLegend,middle,narrow,fallback]:[...(hero?[heroFrame]:[]),broad,belowLegend,middle,narrow,fallback];
                // For the reset/initial teaching frame, reserve the actual
                // symbolic vector tips and their labels with the coil. Do not
                // follow the moving particle or reframe on integration steps.
                const resetAnchors=(latestState as Magnetic3dState).t===0&&mode==='body'
                  ? [{label:velocityLabel,anchor:velocityLabelAnchor},{label:forceLabel,anchor:forceLabelAnchor},{label:fieldLabel,anchor:fieldLabelAnchor}].filter(v=>v.label.visible).map(v=>v.anchor)
                  : [];
                const cameraFitPoints=resetAnchors.length?[...fitPoints,...resetAnchors]:fitPoints;
                let accepted=false;
                for(const trial of trials){
                  const minimum=shortStage?120:150;
                  if(trial.right-trial.left<minimum||trial.bottom-trial.top<minimum)continue;
                  const bounds=fitFusionSpatialFrame(morph,cameraFitPoints,rw,rh,trial,hero&&trial===heroFrame?heroFitOptions:undefined);
                  const view=morph.getActiveCamera();
                  if(!fusionScreenFits(bounds,trial,24)||magneticSceneObstacles.some(r=>e10ProjectedCloudOverlaps(cameraFitPoints,view,rw,rh,r,15)))continue;
                  magneticSceneSafe=trial;accepted=true;break;
                }
                if(!accepted){
                  // Never force a sub-pixel model into an exhausted strip.
                  const usable=trials.filter(r=>r.right-r.left>=100&&r.bottom-r.top>=100).sort((a,b)=>Math.min(b.right-b.left,b.bottom-b.top)-Math.min(a.right-a.left,a.bottom-a.top))[0];
                  magneticSceneSafe=usable??fallback;
                  if(usable)fitFusionSpatialFrame(morph,cameraFitPoints,rw,rh,usable);
                }
              }else fitFusionSpatialFrame(morph,magneticScenePoints,rw,rh,conservative);
              controls.target.copy(morph.getOrbitTarget());controls.update();
            }
            magneticSceneFitKey=key;lastMagneticShapeLayout=shapeLayout;
          }
          const safe=magneticSceneSafe??conservative;
          const view=morph.getActiveCamera();view.updateMatrixWorld(true);
          // Thousands of static samples need projection only when the actual
          // camera/geometry/layout changes, not at every particle integration step.
          const projectionKey=JSON.stringify([key,...view.matrixWorld.elements,...view.projectionMatrix.elements]);
          if(projectionKey!==lastMagneticProjectionKey){
            lastMagneticProjectionKey=projectionKey;
            const bounds=projectFusionFrame(magneticScenePoints,view,rw,rh);
            if(solenoid){
              const body=projectFusionFrame(magneticBodyPoints,view,rw,rh);
              container.dataset.e10SolenoidBounds=JSON.stringify({viewport:{width:rw,height:rh},bounds,body,safe,mode,samples:magneticScenePoints.length,bodySamples:magneticBodyPoints.length,fitSamples:fitPoints.length,overlays:magneticSceneObstacles,overlaps:magneticSceneObstacles.filter(r=>e10ProjectedCloudOverlaps(magneticScenePoints,view,rw,rh,r,15)).length,fitOverlaps:magneticSceneObstacles.filter(r=>e10ProjectedCloudOverlaps(fitPoints,view,rw,rh,r,15)).length});
              delete container.dataset.e10WireBounds;
            }else{
              container.dataset.e10WireBounds=JSON.stringify({bounds,safe});
              delete container.dataset.e10SolenoidBounds;
            }
          }
        }else{
          magneticSceneFitKey='';lastMagneticSceneKey='';lastMagneticProjectionKey='';lastMagneticShapeLayout='';magneticSceneSafe=null;magneticSceneObstacles=[];magneticScenePoints=[];magneticBodyPoints=[];
          delete container.dataset.e10WireBounds;delete container.dataset.e10SolenoidBounds;
        }
      }
      if (isMag3d || isDeviceStage) {
        separateWorldLabels(renderer.domElement.clientWidth || width, renderer.domElement.clientHeight || height);
      }
      const renderCamera = morph?.getActiveCamera() ?? camera;
      if(isMag3d||isTokamak3d)directRayCamera=renderCamera;
      if(mirrorProjection&&marker.visible&&latestState&&canPickRef.current&&(latestState as TokamakMirrorState).t===0){
        container.dataset.s01ParticleProjection=JSON.stringify(mirrorProjection.read(marker.position,marker.scale.x,renderCamera,fusionOpaqueGeometry,rw,rh));
      }else if(mirrorProjection)delete container.dataset.s01ParticleProjection;
      if(isMag3d&&e10Ring&&e10Projection&&latestState){
        if(frameParams.geometryType==='finite-solenoid'&&b1Policy.presentation&&frameLayers.has('handednessTriad')){
          const key=container.querySelector<HTMLElement>('[data-testid="three-vector-legend"]');
          if(key)updateViewBearings(key,latestState as Magnetic3dState,renderCamera);
        }
        const p=e10Projection.read(marker.position,marker.scale.x,renderCamera,magneticOccluders,rw,rh);
        const show=p.visible&&p.occluded&&(morph?.getMorphT()??0)<.999;
        e10Ring.style.display=show?'block':'none';
        if(show){
          e10Ring.style.width=e10Ring.style.height=2*p.radiusPx+'px';
          e10Ring.style.transform='translate3d('+p.x+'px,'+p.y+'px,0) translate(-50%,-50%)';
        }
        container.dataset.e10ParticleProjection=JSON.stringify(p);
        const outside=frameParams.geometryType==='finite-solenoid'&&marker.visible&&!p.visible&&
          b1Policy.allowed&&!!morph&&!morph.isAnimating&&morph.getMorphT()===0;
        if(outside!==e10Locate.current.outside){e10Locate.current.outside=outside;setE10Outside(outside);}
        const automatic=b1AutoFit&&b1Policy.allowed;
        container.dataset.e10AutoFit=String(automatic);
        // Only ownership transitions enter React state; never publish rAF
        // positions or per-step particle coordinates into the component.
        if(lastE10Automatic!==automatic){lastE10Automatic=automatic;setE10Automatic(automatic);}
      }
      if (magneticAxisWidget) updateMagneticAxisWidget(magneticAxisWidget,renderCamera,isBoundedStage,isTokamak3d?(frameParams as TokamakMirrorParams).mode:undefined,isDeviceStage);
      let damage=null;
      if(e10Damage&&frameParams.geometryType==='finite-solenoid'&&latestState){
        for(const box of e10PartBounds)box.makeEmpty();
        if(marker.visible){
          e10PartBounds[0]!.setFromObject(marker);
          if(particleGlow?.sprite.visible){
            // Sprite faces the camera. A rotation-independent radius bounds the complete quad.
            const glow=particleGlow.sprite;
            glow.getWorldScale(movingScale);
            const radius=.5*Math.hypot(movingScale.x,movingScale.y);
            const p=glow.getWorldPosition(movingCenter).clone();
            expandMovingRadius(e10PartBounds[1]!,p,radius);
          }
        }
        if(velocityArrow.visible)e10PartBounds[2]!.setFromObject(velocityArrow);
        if(magneticFieldArrow.visible)e10PartBounds[3]!.setFromObject(magneticFieldArrow);
        if(lorentzForceArrow.visible)e10PartBounds[4]!.setFromObject(lorentzForceArrow);
        const trail=(latestState as Magnetic3dState).trail;
        if(trail.length>=2){
          // The existing tube wrappers use the latest 301 unchanged samples.
          // The drawn halo is the wider of the two trails (.029 scene units).
          const first=Math.max(0,trail.length-301);
          for(let i=first;i<trail.length;i++){
            expandMovingRadius(e10PartBounds[5+Math.floor((i-first)/24)]!,magnetic3dDisplayPoint(trail[i]!),.029);
          }
        }
        renderer.getSize(e10RenderSize);
        if(!morph?.isAnimating&&e10RenderSize.x===rw&&e10RenderSize.y===rh){
          damage=e10Damage.update(e10PartBounds,renderCamera,lastConfigSig,rw,rh,renderer.getPixelRatio());
        }else e10Damage.invalidate();
        container.dataset.e10RenderArea=String(e10Damage.canKeepStaticPixels?0:damage?damage.width*damage.height/(rw*rh):1);
        container.dataset.e10Raster=e10Damage.canKeepStaticPixels?'held-exterior':damage?'partial':'full';
      }else if(e10Damage){
        e10Damage.invalidate();
        delete container.dataset.e10RenderArea;
        delete container.dataset.e10Raster;
      }
      const masked=!!(footprint&&e10Damage&&!e10Damage.canKeepStaticPixels&&
        frameParams.geometryType==='finite-solenoid'&&scene.background===magneticBackdrop&&magneticBackdrop&&
        footprint.prepare(renderCamera,e10Moving,rw,rh,renderer.getPixelRatio(),damage));
      if(masked&&footprint?.region){
        damage=footprint.region;
        container.dataset.e10RenderArea=String(damage.width*damage.height/(rw*rh));
      }
      if(footprint){
        if(!damage&&!masked)footprint.invalidate();
        if(masked)container.dataset.e10MaskArea=String(footprint.fraction);
        else delete container.dataset.e10MaskArea;
      }
      let pfSubmittedGl=false;
      if(damage){
        pfSubmittedGl=true;
        // Clear and redraw the SAME complete scene and ordering inside the union.
        // Keep the original viewport, antialiasing, samples, tone mapping and every layer.
        renderer.setScissor(damage.x,rh-damage.y-damage.height,damage.width,damage.height);
        renderer.setScissorTest(true);
        try {
          const region=damage;
          const draw=()=>renderer.render(scene, renderCamera);
          // Even without a valid stencil, the existing device scissor is
          // authoritative. Cull only outside its padded half spaces, never
          // replace a failed mask with a cached previous footprint.
          const dpr=renderer.getPixelRatio(),guard=Math.max(4,4/dpr);
          const coverage=masked&&footprint?footprint:e10Front?{
            overlaps:(l:number,r:number,b:number,t:number)=>r>=2*(region.x-guard)/rw-1&&
              l<=2*(region.x+region.width+guard)/rw-1&&t>=1-2*(region.y+region.height+guard)/rh&&
              b<=1-2*(region.y-guard)/rh
          }:undefined;
          const compose=()=>e10Tubes?e10Tubes.render(staticGroup, renderCamera, region, rw, rh,
            dpr,draw,coverage,e10Front,trailGroup):draw();
          if(masked&&footprint)footprint.paintGrid(grid,()=>footprint.draw(renderer,compose));else compose();
        } finally { renderer.setScissorTest(false); }
      }else if(!e10Damage?.canKeepStaticPixels){
        pfSubmittedGl=true;
        // Camera motion invalidates ALL retained pixels. The complete
        // framebuffer, depth and stencil are still cleared. Cull only
        // provably non-rasterizing triangles, never freeze or throttle.
        if(e10Front&&footprint&&e10Tubes&&frameParams.geometryType==='finite-solenoid'&&!morph?.isAnimating&&
          e10RenderSize.x===rw&&e10RenderSize.y===rh){
          renderCamera.updateMatrixWorld(true);
          e10Tubes.render(staticGroup,renderCamera,{x:0,y:0,width:rw,height:rh},rw,rh,
            renderer.getPixelRatio(),()=>renderer.render(scene,renderCamera),screenCoverage,true,trailGroup);
        }else renderer.render(scene,renderCamera);
        e10Damage?.confirmFullPaint();
      }
      // Physical time, visible readings and the out-of-view locator remain
      // live. A retained static image is explicitly not a submitted GL frame.
      cssRenderer.render(scene, renderCamera);
      pfRenderCount++;
      if(pfSubmittedGl)pfGlFrameCount++;
      container.dataset.pfRenderCount=String(pfRenderCount);
      container.dataset.pfGlFrameCount=String(pfGlFrameCount);
      const pfRawTime=latestState&&typeof latestState==='object'
        ?(typeof (latestState as {t?:unknown}).t==='number'
          ?(latestState as {t:number}).t
          :(latestState as {flight?:{physicalTimeS?:number};cyclotron?:{physicalTimeS?:number}}).flight?.physicalTimeS
            ??(latestState as {cyclotron?:{physicalTimeS?:number}}).cyclotron?.physicalTimeS)
        :undefined;
      if(typeof pfRawTime==='number'&&Number.isFinite(pfRawTime)){
        container.dataset.pfSimTimeRaw=String(pfRawTime);
      }else{
        delete container.dataset.pfSimTimeRaw;
      }
      if(startingColdSeed!==null)coldSeedPaint=startingColdSeed;
      if (paintedCameraRef) {
        const view = morph && morph.getMorphT() === 0 && !morph.isAnimating && renderCamera === camera && latestState != null
          ? spatialViewFromOrbit(camera.position.toArray(), controls.target.toArray(), camera.getEffectiveFOV()) : null;
        paintedCameraRef.current = view ? { modelId: plugin.meta.id, params: frameParams, view } : null;
        if (b1Policy.presentation && view) container.dataset.paintedStoryCamera = JSON.stringify(view);
        else delete container.dataset.paintedStoryCamera;
      }
      if(isTokamak3d&&lastFusionPalette)container.dataset.s01Palette=lastFusionPalette;
      if(isDeviceStage){
        const root=scene.getObjectByName('s02-fixed-apparatus'),points=root?inductionOpeningPoints(root):[];
        if(points.length)container.dataset.s02SpatialBounds=JSON.stringify({bounds:projectFusionFrame(points,renderCamera,rw,rh),width:rw,height:rh,safe:deviceSafe,automatic:deviceStoryAuto&&(deviceStoryRef.current||b1Policy.allowed),animating:morph?.isAnimating??false});
      }
      if(isInductionStage){
        const root=scene.getObjectByName('physforge-flagship-em-induction-double-rod');
        const points=root?inductionOpeningPoints(root):[];
        if(points.length)container.dataset.inductionSpatialBounds=JSON.stringify({bounds:projectFusionFrame(points,renderCamera,rw,rh),safe:inductionSafe,viewport:{width:rw,height:rh},points:points.length,automatic:inductionOpeningAuto,animating:morph?.isAnimating??false});
        else delete container.dataset.inductionSpatialBounds;
      }
      if(isOrbitStage&&latestState){
        const trail=scene.getObjectByName('engine-trail');
        const actual=trail instanceof THREE.Line?trail.geometry.drawRange.count:0;
        container.dataset.m10Rendered=JSON.stringify({...orbitRenderSnapshot(latestState as AstroOrbitalState,frameParams as AstroOrbitalParams,frameLayers),actualTrailVertices:actual});
      }
      if(isTokamak3d&&latestState){
        const f=latestState as TokamakMirrorState,p=frameParams as TokamakMirrorParams;
        container.dataset.s01Rendered=JSON.stringify({t:f.t,position:f.position,velocity:f.velocity,bField:f.bField,escaped:f.escaped,reflectionCount:f.reflectionCount,escapeEvent:f.escapeEvent,lastReflection:f.lastReflection,trailLength:f.trail.length,muDev:f.maxMuRelDev,vParallel:fusionParallelVelocity(f.velocity,f.bField),mode:p.mode});
        container.dataset.s01VelocityVectors=String(frameLayers.has('velocityComponents'));
        if(fusionPoints)container.dataset.s01ScreenBounds=JSON.stringify(projectFusionFrame(fusionPoints,renderCamera,rw,rh));
        container.dataset.s01AutoFit=String(b1AutoFit&&b1Policy.allowed);
        // These values describe the camera that just rendered, never a
        // pending controls update. Idle is published only after final paint.
        container.dataset.s01CameraPose=JSON.stringify({position:renderCamera.position.toArray(),
          quaternion:renderCamera.quaternion.toArray(),target:controls.target.toArray(),projection:renderCamera.projectionMatrix.toArray()});
        if(fusionOrbitPhase==='final-render')setFusionOrbitPhase('idle');
      }
      if(b1){
        // Diagnostics and visible caption refer to the state just rendered.
        // No React state is updated at animation frequency.
        container.dataset.b1RenderTime=String(b1.t);
        container.dataset.b1RenderPrimary=JSON.stringify(b1.particles[0]?.state??null);
        container.dataset.b1RenderExits=JSON.stringify(b1.particles.flatMap(t=>t.exitPoint?[t.exitPoint]:[]));
        container.dataset.b1RenderMode=bp.mode;
        container.dataset.b1RenderCount=String(++b1RenderCount);
        container.dataset.b1AutoFit=String(b1AutoFit&&b1Policy.allowed);
        const b=b1FrameBounds(b1,bp,frameLayers);
        container.dataset.b1ScreenBounds=JSON.stringify(b1ProjectedBounds(b,renderCamera,rw,rh));
        // Observe the actual visible particle meshes at the rendered camera,
        // independently of the engine state fields already published above.
        container.dataset.b1MeshParticles=JSON.stringify(b1.particles.flatMap(track=>{
          const mesh=scene.getObjectByName('b1-particle-'+track.id);
          if(!mesh||!mesh.visible)return [];
          const pos=mesh.getWorldPosition(new THREE.Vector3()),screen=pos.clone().project(renderCamera);
          return [{id:track.id,world:{x:pos.x,y:pos.y,z:pos.z},
            screen:{x:(screen.x+1)*rw/2,y:(1-screen.y)*rh/2},depth:screen.z,
            velocity:track.state.velocity,entryTime:track.entryTime??null,exitTime:track.exitTime??null}];
        }));
      }
      if (morph && morphPropsRef.current.morphTarget === 1 && morph.getMorphT() === 1 && !morph.isAnimating && !flatNotified) {
        flatNotified = true;
        morphPropsRef.current.onMorphFlat?.(alignedCanvasViewport(morph.get2DAlignMetrics(), Math.min(window.devicePixelRatio || 1, 2)),(isBoundedStage||isTokamak3d)?b1AutoFit:undefined);
      }
      const renderDuration = performance.now() - renderStart;
      performanceGuard.observe(renderDuration);
      lastRenderTime = now;
      dirty = false;
    };
    lastSyncedState = readState();
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      // Keep only CPU-side orbit data. Never retain any renderer, geometry
      // or texture when the full-screen resource lifetime ends.
      if(!contextLost&&morphPropsRef.current.morphTarget===0&&(!morph||(morph.getMorphT()===0&&!morph.isAnimating))){
        exitCameraRef.current={modelId:plugin.meta.id,position:camera.position.clone(),target:controls.target.clone(),fov:camera.fov,autoFit:isDeviceStage?deviceStoryAuto:b1AutoFit};
      }else exitCameraRef.current=null;
      if (paintedCameraRef) paintedCameraRef.current = null;
      resizeObserver.disconnect();
      bridgeRef.current?.dispose();
      bridgeRef.current = null;
    };
  }, [plugin,rendererEpoch]);

  useEffect(() => {
    if (plugin.mountThreeScene && simState !== null && simState !== undefined) bridgeRef.current?.sync(simState, params, activeLayers);
  }, [plugin, simState, params, activeLayers]);

  const magnetic3dState = plugin.meta.id === 'em-3d-magnetic-fields'
    && simState !== null
    && typeof simState === 'object'
    ? simState as Magnetic3dState
    : null;
  const mirrorState=mirrorSpatial?simState as TokamakMirrorState|null:null;
  const editSpatial=Boolean(canPickRef.current&&(magnetic3dState?.t===0||mirrorState?.t===0));
  const targetSpatial=editSpatial&&spatialTarget
    ? mirrorSpatial ? {label:'磁镜粒子初始条件',keys:['pitchAngleDeg','speed0']}
      : magnetic3dDirectTargetOracle(params as Magnetic3dParams).targets
        .find(t=>t.anchorKind===spatialTarget&&(!t.requiredLayer||activeLayers.has(t.requiredLayer)))
    : undefined;
  const spatialFields=(plugin.getParamFields?.(params)??plugin.paramSchema)
    .filter((f):f is NumberParamSpec=>f.kind==='number'&&Boolean(targetSpatial?.keys.includes(f.key)));
  const b1State=plugin.meta.id==='builder-composite-em-field'?simState as BoundedMagneticState|null:null;
  const b1Params=params as BoundedMagneticParams;
  const b1Primary=b1State?.particles[0];
  const deviceState=plugin.meta.id==='stse-em-devices-suite'?simState as EmDevicesState|null:null;
  const deviceFlight=deviceState?.flight;
  const cyclotron=deviceState?.cyclotron;
  const speed = magnetic3dState
    ? Math.hypot(magnetic3dState.velocity.x, magnetic3dState.velocity.y, magnetic3dState.velocity.z)
    : undefined;
  const forceMagnitude = magnetic3dState
    ? Math.hypot(
        magnetic3dState.lorentzForce.x,
        magnetic3dState.lorentzForce.y,
        magnetic3dState.lorentzForce.z
      )
    : undefined;
  const vectorsVisible = Boolean(magnetic3dState && activeLayers.has('handednessTriad'));
  const particleRadius = magnetic3dState && params.geometryType === 'finite-solenoid'
    ? 0.055 * Math.max(0.2, typeof params.radiusR === 'number' ? params.radiusR : 1)
    : undefined;

  const fusionState=plugin.meta.id==='stse-tokamak-magnetic-mirror'?simState as TokamakMirrorState|null:null;
  const fusionParams=params as TokamakMirrorParams;
  const lossCone = plugin.meta.id === 'stse-tokamak-magnetic-mirror' && params.mode === 'magnetic-mirror'
    ? computeMirrorLossConeDeg(params as TokamakMirrorParams) : undefined;
  const coneRadius = 23;
  const coneX = lossCone === undefined ? 0 : coneRadius * Math.cos(lossCone * Math.PI / 180);
  const coneY = lossCone === undefined ? 0 : coneRadius * Math.sin(lossCone * Math.PI / 180);
  const e10Solenoid=plugin.meta.id==='em-3d-magnetic-fields'&&params.geometryType==='finite-solenoid';
  return (
    <div
      ref={containerRef}
      data-testid="three-stage-container"
      data-s01-workbench={plugin.meta.id==='stse-tokamak-magnetic-mirror'&&!presentationMode?'true':undefined}
      data-sim-time={magnetic3dState?.t}
      data-trail-points={magnetic3dState?.trail.length}
      data-speed={speed}
      data-lorentz-force-magnitude={forceMagnitude}
      data-velocity-arrow-visible={vectorsVisible && (speed ?? 0) > 1e-10}
      data-force-arrow-visible={vectorsVisible && (forceMagnitude ?? 0) > 1e-10}
      data-particle-radius={particleRadius}
      data-beam-status={deviceFlight?.status}
      data-beam-physical-time={deviceFlight?.physicalTimeS}
      data-beam-x={deviceFlight?.position.x}
      data-beam-y={deviceFlight?.position.y}
      data-cyclotron-status={cyclotron?.status}
      data-cyclotron-gaps={cyclotron?.gapCount}
      data-cyclotron-energy={cyclotron?.energyJ}
      data-cyclotron-phase={cyclotron?.phaseSlip}
      data-cyclotron-time={cyclotron?.physicalTimeS}
      data-cyclotron-radius={cyclotron?.radiusM}
      data-cyclotron-rf={cyclotron?.rfVoltageV}
      data-b1-time={b1State?.t}
      data-b1-primary={b1Primary?JSON.stringify(b1Primary.state):undefined}
      data-b1-exits={b1State?JSON.stringify(b1State.particles.flatMap(t=>t.exitPoint?[t.exitPoint]:[])):undefined}
      data-sensor-drift={deviceState&&isSensorDevice((params as EmDevicesParams).device)?deviceState.particleVel.x:undefined}
      data-hall-voltage={deviceState?.hallVoltageV}
      data-mhd-emf={deviceState?.mhdEmfV}
      data-mhd-terminal={deviceState?.mhdTerminalVoltageV}
      data-mhd-current={deviceState?.mhdLoadCurrentA}
      data-flow-voltage={deviceState?.flowVoltageV}
      data-flow-rate={deviceState?.flowRateM3ps}
      className="relative w-full h-full min-h-[260px] rounded-xl overflow-hidden"
    >
      {b1State&&<div data-testid="b1-field-caption" className={`pointer-events-none absolute ${presentationMode?'bottom-3':'bottom-[78px]'} left-3 z-10 rounded-lg border border-white/10 bg-slate-950/80 px-2 py-1 text-slate-200 break-words`} style={{right:'clamp(88px,4vw,154px)',fontSize:'clamp(11px,.6vw,23px)',lineHeight:1.35}}><div>{b1FieldCaption(b1Params)}</div><div>{b1StateCaption(b1State,b1Params)}</div>{b1Params.mode==='crossed-eb'&&b1Params.charge!==0&&b1Params.magneticFieldZ!==0&&activeLayers.has('speedDecomposition')&&<div><span className="text-emerald-300">v</span> = <span className="text-amber-300">v_d</span> + <span className="text-pink-300">v_rot</span></div>}</div>}
      {lossCone !== undefined && <div data-testid="mirror-loss-cone" className={`pointer-events-none absolute ${presentationMode?'bottom-3':'bottom-[78px]'} left-3 z-10 rounded-lg border border-white/10 bg-slate-950/85 px-3 py-2 text-[11px] text-slate-200`}>
        <div>中心速度空间 · θc≈{lossCone.toFixed(1)}°</div>
        <svg viewBox="0 0 104 60" width="104" height="60" aria-label="速度空间示意">
          <path d={`M52 30 L${52 + coneX} ${30 - coneY} L${52 + coneX} ${30 + coneY} Z M52 30 L${52 - coneX} ${30 - coneY} L${52 - coneX} ${30 + coneY} Z`} fill="#fbbf2455" stroke="#fbbf24" />
          <path d="M5 30 H99 M52 5 V55" stroke="#94a3b8" strokeWidth="1" />
          <path d={`M52 30 L${52+coneRadius*Math.cos(fusionParams.pitchAngleDeg*Math.PI/180)} ${30-coneRadius*Math.sin(fusionParams.pitchAngleDeg*Math.PI/180)}`} stroke="#4ade80" strokeWidth="2" />
          <text x="76" y="15" fontSize="8" fill="#86efac">θ₀</text><text x="85" y="42" fontSize="8" fill="#cbd5e1">v∥</text>
        </svg>
        <div>{fusionState?fusionStatus(fusionState,fusionParams):''}</div>
        {activeLayers.has('velocityComponents')&&<div><span className="text-amber-300">v</span> = <span className="text-sky-300">v∥</span> + <span className="text-pink-300">v⊥</span></div>}
      </div>}
      {fusionState&&fusionParams.mode==='tokamak'&&<div data-testid="s01-torus-status" className={`pointer-events-none absolute ${presentationMode?'bottom-3':'bottom-[78px]'} left-3 z-10 rounded-lg border border-white/10 bg-slate-950/85 px-3 py-2 text-[11px] text-slate-200`}><div>给定外场 · 单粒子教学模型</div><div>{fusionStatus(fusionState,fusionParams)}</div></div>}
      {plugin.meta.id === 'stse-em-devices-suite' && <div data-testid="s02-spatial-readout" className={`pointer-events-none absolute ${presentationMode?'bottom-3':'bottom-[78px]'} left-3 z-10 rounded bg-slate-950/90 p-2 text-slate-200 break-words`} style={{right:'clamp(88px,4vw,154px)',fontSize:'clamp(11px,.6vw,23px)',lineHeight:1.35}}>{deviceFlight?flightReadout(deviceFlight):cyclotron?cyclotronReadout(params as EmDevicesParams,cyclotron):deviceState&&isSensorDevice((params as EmDevicesParams).device)?sensorReadout(deviceState,params as EmDevicesParams)+' · 蓝色箭头 B 出剖面 · 稳态示意': '归一化原理示意 · 蓝色箭头 B 垂直剖面 · 定量值见公式区'}{cyclotron&&cyclotron.arcIndex>=8&&<div className="mt-1 text-amber-200/80">浅色：抽样历史圆弧 · 亮色：最近实际轨迹</div>}</div>}
      {plugin.meta.id === 'astro-orbital-mechanics' && <div data-testid="m10-orbit-caption" className={`pointer-events-none absolute ${presentationMode ? 'bottom-3' : 'bottom-[78px]'} left-3 z-10 rounded border border-white/10 bg-slate-950/80 px-2.5 py-1.5 text-[11px] text-slate-200`}>轨道使用归一化长度 · 天体尺寸为示意{params.mode === 'binary-lagrange' && activeLayers.has('corotatingView') ? ' · 共转系按各采样时刻变换历史轨迹' : params.mode === 'hohmann-transfer' ? ' · 橙色标记为引擎记录的点火' : ''}</div>}
      {editSpatial&&<DirectSpatialInputs enabled={editSpatial} armed={spatialPickArmed} fields={spatialFields} params={params}
        layoutKey={mirrorSpatial ? undefined : [presentationMode, theme, params.geometryType, vectorsVisible, b1ScopeCollapsed].join(':')}
        testIdPrefix={mirrorSpatial?'s01-spatial':'e10-spatial'}
        pickHelp={mirrorSpatial?'点按可见磁镜粒子，空白处不改参数。':undefined}
        anchor={spatialAnchor} label={targetSpatial?.label} onArm={()=>{setSpatialTarget(null);setSpatialAnchor(null);armSpatial(!spatialPickArmed);}}
        onDismiss={dismissSpatial} onCommit={(key,value,label)=>{
          if(!canPickRef.current||!targetSpatial?.keys.includes(key))return;
          onDirectInitialEdit?.(key,value,label);dismissSpatial();
        }}/>}
      <div data-testid={e10Solenoid?'e10-legend-stack':undefined} className={e10Solenoid?`pointer-events-none absolute left-3 ${presentationMode?'top-[80px] [@media(min-height:440px)]:w-max [@media(min-height:440px)]:max-w-[calc(100%_-_24px)] [@media(min-height:440px)]:flex-row [@media(min-height:440px)]:flex-wrap':'top-3'} z-10 flex max-w-[360px] flex-col items-start gap-1`:'contents'}>
      {vectorsVisible && (
        <div data-testid="three-vector-legend" className={`pointer-events-none ${e10Solenoid?'relative':`absolute ${presentationMode?(plugin.meta.id==='em-3d-magnetic-fields'?'top-[80px] left-3':'bottom-3 left-3'):'left-3 top-3'} z-10`} ${e10Solenoid?'flex flex-wrap items-center gap-x-2 gap-y-1 bg-slate-950/60 px-2 py-1':'flex items-center gap-3 bg-slate-950/75 px-3 py-2'} rounded-lg border border-white/10 text-[11px] text-slate-200 shadow-lg backdrop-blur`}>
          <span className="inline-flex items-center gap-1.5">{e10Solenoid&&presentationMode?<ViewBearing kind="v" swatch="bg-amber-300" />:<i className="h-2 w-2 rounded-full bg-amber-300" />}v 速度</span>
          <span className="inline-flex items-center gap-1.5">{e10Solenoid&&presentationMode?<ViewBearing kind="a" swatch="bg-rose-400" />:<i className="h-2 w-2 rounded-full bg-rose-400" />}aₗ 洛伦兹加速度</span>
          <span className="inline-flex items-center gap-1.5">{e10Solenoid&&presentationMode?<ViewBearing kind="B" swatch="bg-sky-400" />:<i className="h-2 w-2 rounded-full bg-sky-400" />}B 磁场</span>
          <span className="text-slate-400">方向示意 · 非比例{e10Solenoid&&presentationMode&&<span className="pf-field-angle" title="箭头为相机平面方向，符号 ⊙ 向外、⊗ 向里。下列为实际三维夹角，零矢量或磁场未定义时不计算。">　∠(v,B) <span data-field-angle="">—</span></span>}</span>
        </div>
      )}
      {plugin.meta.id==='em-3d-magnetic-fields'&&<div data-testid="e10-focus-legend" className={`pointer-events-none ${e10Solenoid?'relative':`absolute ${presentationMode?'top-[124px] left-3':'left-3 top-[46px]'} z-10`} max-w-[360px] rounded-md border border-white/10 ${e10Solenoid&&presentationMode?'bg-slate-950/65':'bg-slate-950/85'} px-2 py-1 text-[11px] font-medium leading-relaxed text-slate-200`}>
        {params.geometryType==='finite-solenoid'&&<div className="mb-1 flex flex-wrap items-center gap-1.5" role="group" aria-label="螺线管取景">
          {(['domain','body'] as const).map(mode=><button key={mode} type="button" data-testid={'e10-frame-'+mode} aria-pressed={e10Automatic&&b1AutoFitAllowed&&e10Mode===mode} disabled={!b1AutoFitAllowed||morphTarget!==0} onClick={()=>selectE10Mode(mode)} className={`pointer-events-auto rounded border px-2 py-1 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-40 ${e10Automatic&&b1AutoFitAllowed&&e10Mode===mode?'border-sky-300/70 bg-sky-400/20 text-sky-100':'border-white/15 text-slate-300 hover:bg-white/10'}`}>{mode==='domain'?'全域磁场':'线圈特写'}</button>)}
          <span data-testid="e10-frame-caption" className="text-slate-300">{!b1AutoFitAllowed?'分镜 / 回放镜头':!e10Automatic?'手动视角 · 点击重取景':e10Mode==='body'?(presentationMode?'特写 · 外围场线可出画':'局部取景 · 外围场线可出画'):'全域取景'}</span>
        </div>}
        {params.geometryType==='finite-solenoid'&&activeLayers.has('fieldLines3d')?(presentationMode?'亮线：z-y 剖面 · 淡线：其他空间采样（非场强） · ':'亮线：z-y 观察剖面 · 淡线：其他空间采样（非场强） · '):''}虚线环：粒子中心被导体遮挡
        {e10Solenoid&&e10Outside&&b1AutoFitAllowed&&morphTarget===0&&
          <button type="button" data-testid="e10-find-particle" title="平移一次，保持方向与倍率；点全域磁场或线圈特写可重新取景"
            className="pointer-events-auto absolute left-0 top-full mt-1 rounded border border-sky-300/70 bg-slate-950 px-3 py-2 text-xs font-medium text-sky-100 hover:bg-sky-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
            onClick={()=>{e10Locate.current.requested=true;containerRef.current?.querySelector<HTMLButtonElement>('[data-testid="e10-frame-'+e10Mode+'"]')?.focus({preventScroll:true});}}>
            粒子已出画 · 定位一次
          </button>}
      </div>}
      </div>
       <div aria-hidden="true" data-testid="three-axis-widget" className={`pointer-events-none absolute ${plugin.meta.id==='stse-em-devices-suite'&&!presentationMode?'bottom-[78px]':'bottom-3'} right-3 z-10 rounded-lg border border-white/10 bg-slate-950/70 p-1 shadow-lg backdrop-blur`}>
        {(plugin.meta.id === 'em-3d-magnetic-fields'||plugin.meta.id==='builder-composite-em-field'||plugin.meta.id==='stse-tokamak-magnetic-mirror'||plugin.meta.id==='stse-em-devices-suite') ? <svg data-magnetic-axis-widget="" viewBox="0 0 60 60" width="60" height="60" style={plugin.meta.id==='stse-em-devices-suite'?{width:'clamp(60px,3vw,120px)',height:'clamp(60px,3vw,120px)'}:undefined} aria-label="实际物理坐标轴方向">
          <circle cx="30" cy="30" r="1.8" fill="#cbd5e1" />
          {magneticAxisColors.map(axis => <g key={axis.name} data-physical-axis={axis.name}>
            <line x1="30" y1="30" x2="30" y2="30" stroke={axis.color} strokeWidth="1.8" strokeLinecap="round" />
            <polygon fill={axis.color} />
            <text x="30" y="30" textAnchor="middle" fontSize="9" fill={axis.color} fontWeight="600">{axis.name}</text>
          </g>)}
        </svg> : <svg viewBox="0 0 44 38" width="44" height="38">
          <path d="M8 30 L34 30 M8 30 L8 6 M8 30 L25 13" fill="none" strokeWidth="2" strokeLinecap="round" />
          <path d="M34 30 L29 27 L29 33 Z" fill="#fb7185" />
          <path d="M8 6 L5 11 L11 11 Z" fill="#4ade80" />
          <path d="M25 13 L19 14 L23 19 Z" fill="#38bdf8" />
          <path d="M8 30 L34 30" stroke="#fb7185" strokeWidth="2" />
          <path d="M8 30 L8 6" stroke="#4ade80" strokeWidth="2" />
          <path d="M8 30 L25 13" stroke="#38bdf8" strokeWidth="2" />
          <text x="35" y="33" fill="#fb7185" fontSize="7">X</text>
          <text x="5" y="6" fill="#4ade80" fontSize="7">Y</text>
          <text x="26" y="12" fill="#38bdf8" fontSize="7">Z</text>
        </svg>}
      </div>
    </div>
  );
};
