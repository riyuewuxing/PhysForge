import { clockLockedFor } from '../stage/clockPolicy.js';
import {
  advancePhysicalTime,
  computeChangedParamKeys,
  dispatchParamEdit,
  settleFrame,
  retainSample,
  SINGLE_STEP_QUANTA,
  withDisplayTail,
  type ParamEditMeta,
  type ScopedActionCommand,
} from '@physforge/sim-sdk';
import { reserveCaptionInk } from './directInk.js';
import { beginDirectCaptionPass, DirectScalarControls, positionDirectScalarControls, type DirectScalarSurface } from './DirectScalarControls.js';
import { isStockS02Story } from '../presentation/storyCamera.js';
import type {Magnetic3dParams,Magnetic3dState} from '../../../../simulations/em-3d-magnetic-fields/engine.js';
type E10StagePlugin=typeof import('../../../../simulations/em-3d-magnetic-fields/plugin.js').em3dMagneticFieldsPlugin;
import { m07TensionEnergyScopeStyle } from '../../../../simulations/mech-conical-turntable/scopeStyle.js';
import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import uPlot from 'uplot';
import { WidgetControls, useWidgetTransform } from './WidgetControls.js';
import { ChevronDown, Crosshair, MoveDiagonal2, RotateCcw, Ruler } from 'lucide-react';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import {measuredDiagramLane,measuredFiniteDiagramLane,measuredDeviceLane,measuredInductionPortraitLane,intersectingLaneObstacles,type LaneObstacle} from '../stage/measuredDiagramLane.js';
import type {CustomOdeParams,CustomOdeState} from '../../../../simulations/builder-custom-ode-lab/engine.js';
type B5StagePlugin=typeof import('../../../../simulations/builder-custom-ode-lab/plugin.js').builderCustomOdeLabPlugin;
import type {EmDevicesParams,EmDevicesState} from '../../../../simulations/stse-em-devices-suite/engine.js';
type S02StagePlugin=typeof import('../../../../simulations/stse-em-devices-suite/plugin.js').stseEmDevicesSuitePlugin;
import type { BoundedMagneticParams,BoundedMagneticState } from '../../../../simulations/em-bounded-magnetic-field/engine.js';
type B1StagePlugin=typeof import('../../../../simulations/em-bounded-magnetic-field/plugin.js').emBoundedMagneticFieldPlugin;
import type { CircuitParams } from '../../../../simulations/circuit-dc-capacitor-mna/engine.js';
type CircuitStagePlugin=typeof import('../../../../simulations/circuit-dc-capacitor-mna/plugin.js').circuitDcCapacitorMnaPlugin;
import type { OpticsParams } from '../../../../simulations/optics-ray-studio/engine.js';
type OpticsStagePlugin=typeof import('../../../../simulations/optics-ray-studio/plugin.js').opticsRayStudioPlugin;
import type { TokamakMirrorState,TokamakMirrorParams } from '../../../../simulations/stse-tokamak-magnetic-mirror/engine.js';
type FusionStagePlugin=typeof import('../../../../simulations/stse-tokamak-magnetic-mirror/plugin.js').stseTokamakMagneticMirrorPlugin;
import type { AstroOrbitalState,AstroOrbitalParams } from '../../../../simulations/astro-orbital-mechanics/engine.js';
type OrbitStagePlugin=typeof import('../../../../simulations/astro-orbital-mechanics/plugin.js').astroOrbitalMechanicsPlugin;
import type { SandboxState } from '../../../../simulations/mech-free-sandbox/engine.js';
import { B4_ATWOOD_MASS_PAPER_INK, b4AtwoodTypography } from '../../../../simulations/mech-free-sandbox/classroomView.js';
import { turntableHandleScale, turntableLengthCaption } from '../stage/turntableHandleLayout.js';
import { layoutB5HandleCaption, type B5HandleCaption } from '../stage/b5HandleCaption.js';
import { b4AtwoodStudioHudLanes, isB4AtwoodNarrowStudio } from '../stage/b4AtwoodStudioHud.js';
import { B4_CLASSROOM_HAN_FAMILY, B4_CLASSROOM_HAN_MODEL, onB4ClassroomHanReady } from '../stage/b4ClassroomHan.js';
import { cradleBodiesFit,fitCradleCamera,type CradleSafeRect } from '../stage/cradleCamera.js';
import { b4CollisionMassesFit,fitB4CollisionCompactCamera } from '../stage/b4CollisionCamera.js';
import { b4CollisionInboardLane,b4PaintedBlockBox,cradleVelocityFontPx,layoutB4CollisionMassCaption } from '../../../../simulations/mech-free-sandbox/cradleLabelLayout.js';
import { createInitialState as createChaseInitialState,stepKinematicsChase,type KinematicsChaseParams,type KinematicsChaseState } from '../../../../simulations/mech-kinematics-chase/engine.js';
import type { ChaseSafeRect } from '../../../../simulations/mech-kinematics-chase/plugin.js';
type ChaseStagePlugin=typeof import('../../../../simulations/mech-kinematics-chase/plugin.js').mechKinematicsChasePlugin;
import type { ConstrainedVelocityParams } from '../../../../simulations/mech-constrained-velocity/engine.js';
type ConstrainedStagePlugin=typeof import('../../../../simulations/mech-constrained-velocity/plugin.js').mechConstrainedVelocityPlugin;
import type { ProjectileCouplingParams,ProjectileCouplingState } from '../../../../simulations/mech-projectile-coupling/engine.js';
type ProjectileStagePlugin=typeof import('../../../../simulations/mech-projectile-coupling/plugin.js').mechProjectileCouplingPlugin;
type ProjectileSafeRect=import('../../../../simulations/mech-projectile-coupling/diagram.js').SafeRect;
import type { BlockConveyorParams,BlockConveyorState } from '../../../../simulations/mech-block-conveyor/engine.js';
import type {InductionParams,InductionState} from '../../../../simulations/em-induction-double-rod/engine.js';
import { isStockConstantForceTwoRod } from '../../../../simulations/em-induction-double-rod/stockConstantForce.js';
import { inductionForceReadoutLayout, isDrivenIdealSingleCapacitor } from '../../../../simulations/em-induction-double-rod/viewport.js';
type InductionStagePlugin=typeof import('../../../../simulations/em-induction-double-rod/plugin.js').emInductionDoubleRodPlugin;
type ContactStagePlugin=typeof import('../../../../simulations/mech-block-conveyor/plugin.js').mechBlockConveyorPlugin;
import type { VerticalCircularParams,VerticalCircularState } from '../../../../simulations/mech-vertical-circular/engine.js';
type VerticalStagePlugin=typeof import('../../../../simulations/mech-vertical-circular/plugin.js').mechVerticalCircularPlugin;
import type { ConicalTurntableParams,ConicalTurntableState } from '../../../../simulations/mech-conical-turntable/engine.js';
type TurntableStagePlugin=typeof import('../../../../simulations/mech-conical-turntable/plugin.js').mechConicalTurntablePlugin;
import type { SpringSepParams,SpringSepState } from '../../../../simulations/mech-spring-separation/engine.js';
import { fitInclineSpringStory,fitEarlySeparationStory,fitTangentSpringStory,fitImmediateReleaseStory } from '../stage/m08InclineStoryCamera.js';
type SpringStagePlugin=typeof import('../../../../simulations/mech-spring-separation/plugin.js').mechSpringSeparationPlugin;
import type { CollisionRecoilParams,CollisionRecoilState } from '../../../../simulations/mech-collision-recoil/engine.js';
type CollisionStagePlugin=typeof import('../../../../simulations/mech-collision-recoil/plugin.js').mechCollisionRecoilPlugin;
import type { RigidRollingParams } from '../../../../simulations/comp-rigid-rolling-slip/engine.js';
type RollingStagePlugin=typeof import('../../../../simulations/comp-rigid-rolling-slip/plugin.js').compRigidRollingSlipPlugin;
import type { ChaosNormalCoriolisParams,ChaosNormalCoriolisState } from '../../../../simulations/comp-chaos-normal-coriolis/engine.js';
import type {RelativityQuantumParams} from '../../../../simulations/comp-relativity-quantum-tunneling/engine.js';
type RelativityStagePlugin=typeof import('../../../../simulations/comp-relativity-quantum-tunneling/plugin.js').compRelativityQuantumTunnelingPlugin;
type AdvancedStagePlugin=typeof import('../../../../simulations/comp-chaos-normal-coriolis/plugin.js').compChaosNormalCoriolisPlugin;
import {DISPLAY_LENGTH_PER_M} from '../../../../simulations/em-capacitor-millikan/engine.js';
import {CRT_CM_PER_DRAW_UNIT} from '../../../../simulations/em-ac-field-oscilloscope/engine.js';
import type {CapacitorMillikanParams,CapacitorMillikanState} from '../../../../simulations/em-capacitor-millikan/engine.js';
type CapacitorStagePlugin=typeof import('../../../../simulations/em-capacitor-millikan/plugin.js').emCapacitorMillikanPlugin;
import type {AcScopeParams,AcScopeState} from '../../../../simulations/em-ac-field-oscilloscope/engine.js';
type AcStagePlugin=typeof import('../../../../simulations/em-ac-field-oscilloscope/plugin.js').emAcFieldOscilloscopePlugin;
import type {WireframeParams,WireframeState} from '../../../../simulations/em-wireframe-rotation/engine.js';
type WireStagePlugin=typeof import('../../../../simulations/em-wireframe-rotation/plugin.js').emWireframeRotationPlugin;
import type {EddyVortexParams,EddyVortexState} from '../../../../simulations/em-eddy-vortex-field/engine.js';
type EddyStagePlugin=typeof import('../../../../simulations/em-eddy-vortex-field/plugin.js').emEddyVortexFieldPlugin;
function stockSyntheticGeneratorBeat(p:Record<string,unknown>):string|null{
  if(p.turnsN!==10||p.magneticB!==.5||p.coilAreaS!==.2||p.freqHz!==2||p.loadR!==10)return null;
  if(p.waveform==='duty-square'&&p.dcOffsetV===0&&typeof p.dutyCycleD==='number'&&p.dutyCycleD>=0&&p.dutyCycleD<=1)return 'duty-square-wave-rms';
  if(p.waveform==='dc-plus-sine'&&p.dcOffsetV===10&&p.dutyCycleD===.5)return 'dc-ac-superposition';
  return p.waveform==='sawtooth'&&p.dcOffsetV===0&&p.dutyCycleD===.5?'sawtooth-wave-rms':null;
}
import type {AcGeneratorParams} from '../../../../simulations/em-ac-generator-rms/engine.js';
type GeneratorStagePlugin=typeof import('../../../../simulations/em-ac-generator-rms/plugin.js').emAcGeneratorRmsPlugin;
import type {LcRlcParams} from '../../../../simulations/em-lc-rlc-oscillation/engine.js';
type LcStagePlugin=typeof import('../../../../simulations/em-lc-rlc-oscillation/plugin.js').emLcRlcOscillationPlugin;
import type {WaveCouplingParams,WaveCouplingState} from '../../../../simulations/wave-vibration-coupling/engine.js';
type WaveStagePlugin=typeof import('../../../../simulations/wave-vibration-coupling/plugin.js').waveVibrationCouplingPlugin;
function isStockCausalWaveTeaching(p:Record<string,unknown>):boolean{
  return p.mode==='transverse'&&p.causalFront===true&&p.frequency===1&&p.wavelength===2&&
    ((p.amplitude===.65&&p.direction==='right'&&p.probeX===2.6)||(p.amplitude===.6&&p.direction==='left'&&p.probeX===-2.4));
}
function stockInterferenceBeat(p:Record<string,unknown>):string|null{
  if(p.mode!=='interference'||p.amplitude!==.5||p.frequency!==1.5)return null;
  if(p.causalFront===false&&p.wavelength===1.2&&p.sourceSeparation===3.6&&p.probeX===0&&p.probeY===1.4)
    return p.phaseDiffDeg===0?'interference-in-phase':p.phaseDiffDeg===180?'interference-anti-phase-misconception':null;
  return p.causalFront===true&&p.wavelength===2&&p.sourceSeparation===4&&p.probeX===.5&&p.probeY===0&&p.phaseDiffDeg===180
    ?'interference-causal-two-arrivals':null;
}
function stockStandingBeat(p:Record<string,unknown>):string|null{
  if(p.mode!=='standing'||p.wavelength!==2)return null;
  if(p.amplitude===.45&&p.frequency===1.2&&p.probeX===.5)return 'standing-wave-nodes';
  return p.amplitude===.6&&p.frequency===1&&p.probeX===1?'standing-wave-node':null;
}
function stockDopplerBeat(p:Record<string,unknown>):string|null{
  if(p.mode!=='doppler')return null;
  if(p.sourceSpeedRatio===.55&&p.amplitude===.45&&p.frequency===1.8&&p.wavelength===1&&p.probeX===2&&p.probeY===0)return 'doppler-moving-source';
  if(p.sourceSpeedRatio===.5&&p.amplitude===.5&&p.frequency===1.5&&p.wavelength===2&&p.probeX===1.4&&p.probeY===1.1)return 'doppler-offaxis';
  if(p.probeY!==0)return null;
  if(p.sourceSpeedRatio===1.15&&p.amplitude===.45&&p.frequency===2&&p.wavelength===.9&&p.probeX===2)return 'supersonic-mach-cone';
  if(p.frequency===1.5&&p.wavelength===2&&p.probeX===0){
    if(p.sourceSpeedRatio===1&&p.amplitude===.45)return 'doppler-sonic-boundary';
    if(p.sourceSpeedRatio===1.2&&p.amplitude===.5)return 'doppler-two-branches';
  }
  return null;
}
import type {WaveFdtdState} from '../../../../simulations/wave-2d-ripple-fdtd/engine.js';
type RippleStagePlugin=typeof import('../../../../simulations/wave-2d-ripple-fdtd/plugin.js').wave2dRippleFdtdPlugin;
import type {TransformerGridParams} from '../../../../simulations/em-transformer-grid/engine.js';
type TransformerStagePlugin=typeof import('../../../../simulations/em-transformer-grid/plugin.js').emTransformerGridPlugin;
import { ATOMIC_BOUNDS, atomicGeometry, atomicCanvasText, PROBE_RAIL, RUTHERFORD_BOUNDS, RUTHERFORD_PORTRAIT_BODY, rutherfordPortrait, rutherfordPortraitLayout } from '../../../../simulations/modern-rutherford-bohr/sceneGeometry.js';
import type { RutherfordBohrParams, RutherfordBohrState } from '../../../../simulations/modern-rutherford-bohr/engine.js';
import type {PhotoelectricComptonState} from '../../../../simulations/modern-photoelectric-compton/engine.js';
import type {ThermoCycleMdState} from '../../../../simulations/thermo-cycles-kinetic-md/engine.js';
import type {ThermoGasState} from '../../../../simulations/thermo-piston-gas-laws/engine.js';
import type {GravityAssistRendezvousState} from '../../../../simulations/stse-gravity-assist-rendezvous/engine.js';
import { useClassroomStore, type ClassroomTheme, type TelemetrySummary } from '../store/useClassroomStore.js';
import { classroomMarkScale, isSimulationPluginV3, resolvePluginParams, resolveAndDrawLabels, pickControlHandle, visibleControlHandles, type CanvasLabel, type LabelObstacle } from '@physforge/sim-sdk';
import type {
  StoryDeck,
  StoryRunner,
  ControlHandle,
  ParamRecord,
  ParamValue,
  PhysicsEvent,
  SimulationPluginV2,
  Viewport
} from '@physforge/sim-sdk';
import {
  DEFAULT_CAMERA_TRANSFORM,
  clampZoomScale,
  getPixelsPerMeter,
  panViewport,
  resolveInitialCameraTransform,
  screenToWorld,
  worldToScreen,
  zoomViewportAtCursor,
  type CameraTransform
} from '../stage/ViewportController.js';
import type { MeasureToolKind } from '../stage/RulerToolboxOverlay.js';
const RulerToolboxOverlay = React.lazy(() => import('../stage/RulerToolboxOverlay.js').then(m => ({ default: m.RulerToolboxOverlay })));
import { fitForcedPendulumStory, fitPendulumPresentation, fitPendulumDirect, pendulumDirectBounds, measuredPendulumLane } from '../stage/pendulumPresentation.js';
import { fitNewtonPresentation, newtonPresentationChrome } from '../stage/o01NewtonPresentation.js';
import { wideFlatContactCaptionFont } from '../../../../simulations/optics-wave-interference/flatContactCaptions.js';
import { nextW01SlopeLineage } from '../stage/w01SlopeLineage.js';
import { pendulumTeachingBounds } from '../../../../simulations/mech-shm-resonance/diagramGeometry.js';
import { fitPendulumBobStudio, type BobStudioHost, type BobStudioLayout } from '../../../../simulations/mech-shm-resonance/bobStudioFit.js';
import { fitAtomicCamera, type AtomicCameraContent, type AtomicCameraSafeRect } from '../stage/atomicCamera.js';
import { halfLifeRail, halfLifePortrait } from '../../../../simulations/modern-nuclear-recoil-decay/portraitLayout.js';
import { fitE01DeflectionDiagram, fitE01EqualStockPhone, fitDenseWorkbenchDiagram, fitThermalReferenceObstacles, thermalReferenceBounds, fitPresentationDiagram, presentationDiagramBounds, fitWorkbenchDiagram, workbenchDiagramBounds, resolveCanvasReadoutLane, nuclearClassroomBounds, fitNuclearClassroom } from '../stage/presentationCamera.js';
import { fitB4AtwoodFallbackStoryCamera } from '../stage/b4AtwoodStoryCamera.js';
import { AutoFbdBadge, renderAutoFbdToCanvas } from '../stage/AutoFbdOverlay.js';
import { createDisplayLayerSelector, selectDisplayFrame } from '../stage/displayFrame.js';
import { cameraToStoryView, flatStoryView, interpolateStoryView, spatialStoryView, storyCameraDuration,
  storyViewToCamera, validStoryView2D, validStoryView3D, type StorySpatialCommand, type StoryView2D, type StoryCameraCapture, type PaintedSpatialCamera } from '../presentation/storyCamera.js';

const LazyThreeStage = React.lazy(() =>
  import('../stage/ThreeStage.js').then((m) => ({ default: m.ThreeStage }))
);


// Match the local classroom mark size for the audited model handles.
// World positions and drag-to-parameter transforms remain unchanged.
function classroomHandleMark(modelId:string,vp:Pick<Viewport,'width'|'height'>,handleId?:string):number {
  if(modelId==='builder-optics-ray')return Math.max(1,Math.min(2.5,vp.width/1000,vp.height/571));
  // N03 controls are screen-space semantic markers, not world lengths.
  if(modelId==='modern-nuclear-recoil-decay'&&handleId)return Math.max(1,Math.min(2.5,vp.width/1000,vp.height/600));
  if(modelId==='stse-em-devices-suite')return Math.max(1,Math.min(2.2,vp.width/1200,vp.height/680));
  if(modelId==='mech-conical-turntable')return turntableHandleScale(vp.width,vp.height);
  return modelId==='mech-vertical-circular'||modelId==='mech-block-conveyor'||modelId==='mech-projectile-coupling'||modelId==='mech-dynamic-equilibrium'||modelId==='mech-spring-separation'?Math.max(1,Math.min(3,vp.width/1280,vp.height/720)):1;
}

function isExactM11Damped(p:ParamRecord):boolean{
  return p.mode==='damped-free'&&p.lengthL===1&&p.gravityG===9.8&&p.massM===1&&
    p.initialAngleDeg===45&&p.dampingGamma===.25&&p.driveAccelAmp===0&&p.driveOmega===3;
}
function isExactE09SeriesPeak(p:ParamRecord):boolean{
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&p.resistanceR===2&&
    p.initialChargeC===0&&p.driveVoltAmpUm===10&&typeof p.driveOmega==='number'&&
    Math.abs(p.driveOmega-1/Math.sqrt(.25*.1))<=1e-12;
}
function isExactM11Forced(p:ParamRecord):boolean{
  return p.mode==='forced-resonance'&&p.lengthL===1&&p.gravityG===9.8&&p.massM===1&&p.initialAngleDeg===2&&
    p.dampingGamma===.45&&p.driveAccelAmp===.8&&p.driveOmega===3.065;
}
function isExactE09DetunedDrive(p:ParamRecord):boolean{
  // Driven startup ignores the hidden free-release charge. The engine
  // initializes the physical q and i to zero in both relevant hosts.
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&p.resistanceR===.8&&
    p.driveVoltAmpUm===10&&p.driveOmega===4;
}
function isExactE09LosslessAtNatural(p:ParamRecord):boolean{
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&p.resistanceR===0&&
    typeof p.driveOmega==='number'&&Math.abs(p.driveOmega-1/Math.sqrt(.25*.1))<=1e-12;
}
function isExactE09ZeroExcitation(p:ParamRecord):boolean{return p.driveVoltAmpUm===0&&isExactE09LosslessAtNatural(p);}
function isExactE09LosslessPeak(p:ParamRecord):boolean{return p.driveVoltAmpUm===10&&isExactE09LosslessAtNatural(p);}
function isExactE09LosslessDetunedDrive(p:ParamRecord):boolean{
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&p.resistanceR===0&&
    p.driveVoltAmpUm===10&&p.driveOmega===4;
}
function isExactM11Undamped(p:ParamRecord):boolean{
  return p.mode==='forced-resonance'&&p.lengthL===1&&p.gravityG===9&&p.massM===1&&p.initialAngleDeg===0&&
    p.dampingGamma===0&&p.driveAccelAmp===.8&&p.driveOmega===3;
}
const M11_STOCK_STORY = 'mech-shm-resonance:presets';

function isM11StockComparisonBeat(
  deck: StoryDeck, beat: StoryDeck['beats'][number], presets: readonly { id: string; name: string }[]
): boolean {
  return deck.id === M11_STOCK_STORY && deck.modelId === 'mech-shm-resonance' &&
    (beat.id === 'small-angle-pendulum-reference' || beat.id === 'large-angle-nonisochronous' ||
      (beat.id === 'zero-angle-equilibrium' && beat.paramPatch?.initialAngleDeg === 0)) &&
    beat.paramPatch?.mode === 'pendulum-compare' && deck.beats.length === presets.length &&
    deck.beats.every((item, i) => item.id === presets[i]?.id && item.title === presets[i]?.name &&
      item.caption === item.title && !item.camera && item.simAction === 'reset-pause' && item.paramTweenMs === 0);
}

/** Keep the legacy pose where it already fits. In the smaller Story lane the
 * nearest safe pose joins it continuously, then grows into the full fit. */
function fitM11StockStoryViewport(viewport: Viewport, length: number, safe: AtomicCameraSafeRect): CameraTransform | null {
  if (!Number.isFinite(length) || length < .4 || length > 3) return null;
  const world = pendulumTeachingBounds(length, 'pendulum-compare');
  const mark = classroomMarkScale(viewport.width, viewport.height);
  const label = { x: 0, y: 0, leftPx: -117*mark, rightPx: 117*mark, topPx: -40*mark, bottomPx: 10*mark };
  const origin = worldToScreen(0, 0, viewport);
  const lo = worldToScreen(world.minX, world.maxY, viewport);
  const hi = worldToScreen(world.maxX, world.minY, viewport);
  const over = Math.max(safe.left-Math.min(lo.x,origin.x+label.leftPx), safe.top-Math.min(lo.y,origin.y+label.topPx),
    Math.max(hi.x,origin.x+label.rightPx)-safe.right, Math.max(hi.y,origin.y+label.bottomPx)-safe.bottom);
  if (!(over > 0)) return null;

  const nearest = fitAtomicCamera(viewport, world, [label], safe);
  if (!nearest) return null;
  const { camera, contentBounds: b } = nearest;
  const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
  const base = {
    scale: camera.scale,
    offsetX: camera.offsetX + clamp(viewport.offsetX-camera.offsetX, safe.left-b.left, safe.right-b.right),
    offsetY: camera.offsetY + clamp(viewport.offsetY-camera.offsetY, safe.top-b.top, safe.bottom-b.bottom),
  };
  const full = fitPendulumPresentation(viewport, length, 'pendulum-compare', safe)?.camera;
  if (!full) return base;
  const ease = (x: number) => { const t = clamp(x, 0, 1); return t*t*(3-2*t); };
  const blend = ease(over/24) * ease((safe.right-safe.left-280)/40) * ease((safe.bottom-safe.top-240)/40);
  // Every world point and fixed-pixel label corner is affine in this
  // transform. Both endpoints fit the same full, time-independent envelope.
  return {
    scale: base.scale+(full.scale-base.scale)*blend,
    offsetX: base.offsetX+(full.offsetX-base.offsetX)*blend,
    offsetY: base.offsetY+(full.offsetY-base.offsetY)*blend,
  };
}

function getDefaultScopeChannels(
  modelId: string,
  params: ParamRecord,
  channels: ReadonlyArray<{ key: string }>
): [string, string] {
  if (modelId === 'modern-photoelectric-compton') {
    const preferred = params.mode === 'compton'
      ? ['deltaLambdaPm', 'electronKineticKev']
      : ['currentMa', 'stoppingVoltageV'];
    const a = channels.find(c => c.key === preferred[0])?.key;
    const b = channels.find(c => c.key === preferred[1])?.key;
    if (a && b) return [a, b];
  }
  if(modelId==='astro-orbital-mechanics'&&params.mode==='binary-lagrange'){
    const pair=['jacobiConstant','rotatingSpeedNorm'];
    if(pair.every(k=>channels.some(c=>c.key===k)))return [pair[0]!,pair[1]!];
  }
  if(modelId==='stse-tokamak-magnetic-mirror'){
    const pair=params.mode==='tokamak'?['bMagT','minorRadiusM']:['vParallel','vPerp'];
    if(pair.every(k=>channels.some(c=>c.key===k)))return [pair[0]!,pair[1]!];
  }
  if(modelId==='stse-em-devices-suite'){
    const preferred:Record<string,readonly [string,string]>={
      'velocity-selector':['selectedSpeed','particleSpeedMps'],
      'mass-spectrometer':['spectrometerRadiusM','particleSpeedMps'],
      cyclotron:['cyclotronEnergyJ','cyclotronPhaseSlipRad'],
      'hall-sensor':['hallVoltageMv','hallCurrentA'],
      'mhd-generator':['mhdOutputWatt','mhdLoadCurrentA'],
      'em-flowmeter':['flowVoltageMv','flowRateM3ps']
    };
    const pair=preferred[String(params.device)];
    if(pair&&pair.every(k=>channels.some(c=>c.key===k)))return [pair[0],pair[1]];
  }
  if(modelId==='builder-circuit-mna'||modelId==='circuit-dc-capacitor-mna'){
    const pairs:Record<string,[string,string]>={'divider-lamp':['totalCurrent','lampCurrent'],'closed-power':['totalCurrent','outputPower'],'series-parallel-dynamic':['branchCurrent1','branchCurrent2'],'rc-transient':['capVoltage','capCurrent'],'rc-bridge-charge':['capVoltage','capCurrent'],'nonlinear-lamp-diode':['totalCurrent','terminalVoltage']};
    const pair=pairs[String(params.topology)];if(pair&&pair.every(k=>channels.some(c=>c.key===k)))return pair;
  }
  if(modelId==='builder-mechanics-lab'){
    const pair=params.scenario==='atwood-constrained'?['primaryVy','secondaryVy']:params.scenario==='spring-oscillator'?['kineticEnergy','springPotentialEnergy']:null;
    if(pair&&pair.every(k=>channels.some(c=>c.key===k)))return [pair[0]!,pair[1]!];
  }
  const singleRodE04 = modelId === 'em-induction-double-rod' && params.rodMode === 'single';
  const defaultA = singleRodE04
    ? channels.find((channel) => channel.key === 'current')?.key
    : channels[0]?.key;
  const defaultB = singleRodE04
    ? channels.find((channel) => channel.key === 'v1')?.key
    : channels[1]?.key ?? defaultA;
  return [defaultA ?? channels[0]?.key ?? '', defaultB ?? defaultA ?? channels[1]?.key ?? ''];
}

export interface SampleContext {
  readonly modelId:string;
  readonly modelVersion:string;
  readonly params:Readonly<ParamRecord>;
  readonly units:Readonly<Record<string,string|null>>;
}
interface SnapshotFrame {
  t: number;
  state: unknown;
  observables: Record<string, number>;
  context?:SampleContext;
}

export interface RecordedTelemetryFrame {
  t: number;
  state?: unknown;
  observables: Record<string, number>;
  context?:SampleContext;
}

export interface StoryNavigation {
  next: () => boolean;
  prev: () => boolean;
  goTo: (index: number) => boolean;
}

interface SimulationStageProps {
  plugin: AnySimulationPlugin;
  params: ParamRecord;
  activeLayers: readonly string[];
  isPlaying: boolean;
  playbackSpeed: number;
  strobeEnabled: boolean;
  poeMasked: boolean;
  theme: ClassroomTheme;
  measureTool: MeasureToolKind;
  autoFbdEnabled: boolean;
  fbdComponentsEnabled: boolean;
  activeFrameId: string;
  view3dEnabled: boolean;
  oscilloscopeCollapsed: boolean;
  presentationMode: boolean;
  rightSidebarOpen?: boolean;
  resetViewNonce: number;
  resetNonce: number;
  lastParamEdit?: ParamEditMeta | null;
  paramContextEpoch?: number;
  stepOnceNonce: number;
  actionCommand?: ScopedActionCommand | null;
  scrubTime: number | null;
  canvasRefExternal?: React.RefObject<HTMLCanvasElement | null>;
  onResetView: () => void;
  onToggleOscilloscope: () => void;
  onToggleMeasureTool: (tool: Exclude<MeasureToolKind, 'none'>) => void;
  onUpdateParamsBatch: (patch: Record<string, ParamValue>, label?: string) => void;
  onRegisterSnapshotsGetter?: (getter: () => readonly RecordedTelemetryFrame[]) => void;
  onScrubTime: (t: number | null) => void;
  onTogglePoeMask: () => void;
  onTelemetryUpdate: (summary: TelemetrySummary) => void;
  storyDeck?: StoryDeck;
  storyNavigationRef?: React.RefObject<StoryNavigation | null>;
  storyCameraCaptureRef?: React.RefObject<StoryCameraCapture | null>;
  onStoryParams?: (modelId: string, params: ParamRecord) => void;
  onStoryBeat?: (index: number) => void;
  onStoryFreeze?: (badge: string) => void;
  onStoryPlaying?: (playing: boolean) => void;
  onStoryFbd?: (enabled: boolean) => void;
  onStoryFrame?: (frame: string) => void;
  onStoryLayers?: (modelId: string, layerIds: readonly string[]) => void;
  onStoryView3d?: (enabled: boolean) => void;
  onMorphProgress?: (progress: number) => void;
  onWebGLFallback?: () => void;
}

const coherentInstruments = new Set([
  'mech-dynamic-equilibrium', 'wave-vibration-coupling', 'wave-2d-ripple-fdtd',
  'em-ac-generator-rms', 'em-electrostatic-field', 'mech-spring-separation',
  'mech-shm-resonance', 'em-lc-rlc-oscillation', 'em-induction-double-rod'
]);
function isReducedTimeModel(id: string): boolean {
  return id === 'thermo-cycles-kinetic-md' || id === 'stse-gravity-assist-rendezvous'
    || id === 'comp-relativity-quantum-tunneling' || id === 'comp-three-body-gravity'
    || id === 'tb-b2-kepler-satellites';
}
function isDemoTimeModel(id: string): boolean {
  return id === 'modern-rutherford-bohr' || id === 'astro-orbital-mechanics'
    || id === 'stse-em-devices-suite';
}
const SNAPSHOT_INTERVAL = 1 / 60;
const MAX_SNAPSHOTS = 2400;
const snapshotLimit=(id:string)=>id==='wave-2d-ripple-fdtd'?480:MAX_SNAPSHOTS;
const snapshotInterval=(id:string)=>id==='wave-2d-ripple-fdtd'?1/20:SNAPSHOT_INTERVAL;

interface PinchGesture {
  initialDistance: number;
  startX: number;
  startY: number;
  camera: CameraTransform;
}

const dotPatternCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern>();
const heroBackgroundCache = new WeakMap<CanvasRenderingContext2D, { width: number; height: number; dpr: number; gradient: CanvasGradient }>();

// Rebuild only at viewport/DPR changes, never allocate a gradient per frame.
function getHeroBackground(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number): CanvasGradient {
  const cached = heroBackgroundCache.get(ctx);
  if (cached?.width === width && cached.height === height && cached.dpr === dpr) return cached.gradient;
  const cx = width * 0.46, cy = height * 0.42;
  const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, Math.hypot(width, height) * 0.62));
  gradient.addColorStop(0, '#111214');
  gradient.addColorStop(0.57, '#0d0d0f');
  gradient.addColorStop(1, '#08090b');
  heroBackgroundCache.set(ctx, { width, height, dpr, gradient });
  return gradient;
}

function getDotPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const cached = dotPatternCache.get(ctx);
  if (cached) return cached;
  const tile = document.createElement('canvas');
  tile.width = 24;
  tile.height = 24;
  const tileContext = tile.getContext('2d');
  if (!tileContext) return null;
  tileContext.fillStyle = 'rgba(177, 188, 204, 0.13)';
  tileContext.beginPath();
  tileContext.arc(1, 1, 0.8, 0, Math.PI * 2);
  tileContext.fill();
  const pattern = ctx.createPattern(tile, 'repeat');
  if (pattern) dotPatternCache.set(ctx, pattern);
  return pattern;
}


export const SimulationStage: React.FC<SimulationStageProps> = ({
  plugin,
  params,
  activeLayers,
  isPlaying,
  playbackSpeed,
  strobeEnabled,
  poeMasked,
  theme,
  measureTool,
  autoFbdEnabled,
  fbdComponentsEnabled,
  activeFrameId,
  view3dEnabled,
  oscilloscopeCollapsed,
  presentationMode,
  rightSidebarOpen=true,
  resetViewNonce,
  resetNonce,
  lastParamEdit,
  paramContextEpoch,
  stepOnceNonce,
  actionCommand,
  scrubTime,
  canvasRefExternal,
  onResetView,
  onToggleOscilloscope,
  onToggleMeasureTool,
  onUpdateParamsBatch,
  onRegisterSnapshotsGetter,
  onScrubTime,
  onTogglePoeMask,
  onTelemetryUpdate,
  storyDeck, storyNavigationRef, storyCameraCaptureRef, onStoryParams, onStoryBeat, onStoryFreeze, onStoryPlaying, onStoryFbd, onStoryFrame,
  onStoryLayers, onStoryView3d, onMorphProgress, onWebGLFallback
}) => {
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = canvasRefExternal ?? internalCanvasRef;
  const w01SlopeLineageRef = useRef(false);
  useLayoutEffect(() => {
    const initial = useClassroomStore.getState();
    w01SlopeLineageRef.current = nextW01SlopeLineage(false, initial, initial);
    return useClassroomStore.subscribe((current, previous) => {
      w01SlopeLineageRef.current = nextW01SlopeLineage(w01SlopeLineageRef.current, previous, current);
    });
  }, []);
  const paintedSelectorRef = useRef<{ canvas: HTMLCanvasElement; state: unknown; params: ParamRecord; values: NonNullable<TelemetrySummary['paintedSelector']> } | null>(null);
  const paintedFlatCameraRef = useRef<{ modelId: string; frameId: string; params: ParamRecord; canvas: HTMLCanvasElement; view: StoryView2D } | null>(null);
  const paintedSpatialCameraRef = useRef<PaintedSpatialCamera | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);
  const toolDockRef = useRef<HTMLDivElement | null>(null);
  const scopeDockRef = useRef<HTMLDivElement | null>(null);
  const toolDockWidget = useWidgetTransform('stage-tool-dock', 'bottom left');
  const scopeDockWidget = useWidgetTransform('floating-scope-dock', 'bottom right');
  const directScalarRoot = useRef<HTMLDivElement | null>(null);
  const directScalarSurface = useRef<DirectScalarSurface | null>(null);
  const spatial = isSimulationPluginV3(plugin) ? plugin.spatial3D : undefined;
  const [heldThreeId, setHeldThreeId] = useState<string | null>(() => view3dEnabled ? plugin.meta.id : null);
  const b1Stage=plugin.meta.id==='builder-composite-em-field';
  const fusionStage=plugin.meta.id==='stse-tokamak-magnetic-mirror';
  const autoFrameStage=b1Stage||fusionStage;
  const chaseStage=plugin.meta.id==='mech-kinematics-chase';
  const cradleStage=plugin.meta.id==='builder-mechanics-lab'&&(params.scenario==='newtons-cradle'||params.scenario==='elastic-collision');
  const atwoodStudio = plugin.meta.id === 'builder-mechanics-lab' && params.scenario === 'atwood-constrained' && !presentationMode;
  const contactStage=plugin.meta.id==='mech-block-conveyor';
  const inductionStage=plugin.meta.id==='em-induction-double-rod';
  const verticalStage=plugin.meta.id==='mech-vertical-circular';
  const turntableStage=plugin.meta.id==='mech-conical-turntable';
  const springStage=plugin.meta.id==='mech-spring-separation';
  const collisionStage=plugin.meta.id==='mech-collision-recoil';
  const rollingStage=plugin.meta.id==='comp-rigid-rolling-slip';
  const relativityStage=plugin.meta.id==='comp-relativity-quantum-tunneling',relativityStaticStage=relativityStage&&params.mode==='minkowski-relativity';
  const advancedStage=plugin.meta.id==='comp-chaos-normal-coriolis';
  const shmStage=plugin.meta.id==='mech-shm-resonance';
  const electroStage=plugin.meta.id==='em-electrostatic-field';
  const capacitorStage=plugin.meta.id==='em-capacitor-millikan';
  const acStage=plugin.meta.id==='em-ac-field-oscilloscope';
  const wireStage=plugin.meta.id==='em-wireframe-rotation';
  const eddyStage=plugin.meta.id==='em-eddy-vortex-field';
  const generatorStage=plugin.meta.id==='em-ac-generator-rms';
  const lcStage=plugin.meta.id==='em-lc-rlc-oscillation';
  const magneticStage=plugin.meta.id==='em-3d-magnetic-fields';
  const waveStage=plugin.meta.id==='wave-vibration-coupling';
  const rippleStage=plugin.meta.id==='wave-2d-ripple-fdtd';
  const transformerStage=plugin.meta.id==='em-transformer-grid';
  const waveOpticsStage=plugin.meta.id==='optics-wave-interference';
  const thermoStage=plugin.meta.id==='thermo-piston-gas-laws';
  const orbitCompareStage=plugin.meta.id==='stse-gravity-assist-rendezvous';
  const m10BinaryStage=plugin.meta.id==='astro-orbital-mechanics'&&params.mode==='binary-lagrange';
  const m10HohmannStage=plugin.meta.id==='astro-orbital-mechanics'&&params.mode==='hohmann-transfer';
  const m10KeplerStage=plugin.meta.id==='astro-orbital-mechanics'&&params.mode==='kepler-ellipse';
  const thermalCycleStage=plugin.meta.id==='thermo-cycles-kinetic-md';
  const quantumStaticStage=plugin.meta.id==='modern-photoelectric-compton';
  const atomicStage=plugin.meta.id==='modern-rutherford-bohr',atomicStaticStage=atomicStage&&params.mode==='bohr';
  const nuclearStage=plugin.meta.id==='modern-nuclear-recoil-decay',nuclearStaticStage=nuclearStage&&params.mode!=='half-life-mc';
  const mechanicsTapeStaticStage=plugin.meta.id==='exp-mechanics-error-lab'&&params.scenario==='synthetic-tape';
  const thermoStaticStage=(thermoStage&&params.mode!=='stop-pin-cylinder')||(thermalCycleStage&&params.mode!=='kinetic-md-box')||quantumStaticStage||atomicStaticStage||nuclearStaticStage||relativityStaticStage||clockLockedFor(plugin,params);
  const shmCameraKeyRef=useRef('');
  const morphInThisView=Boolean((presentationMode||autoFrameStage)&&spatial);
  const showThree = view3dEnabled || Boolean(morphInThisView && heldThreeId === plugin.meta.id);
  // A spatial HUD and tracking ruler depend on the displayed frame. Other
  // 2D surfaces paint directly from refs and must not rebuild React per frame.
  useClassroomStore(s => showThree || measureTool !== 'none' ? s.telemetry : null);
  const [rulerMounted, setRulerMounted] = useState(false);
  useEffect(() => { if (measureTool !== 'none') setRulerMounted(true); }, [measureTool]);
  const showThreeRef = useRef(showThree);
  showThreeRef.current = showThree;
  const storySpatialCommandRef = useRef<StorySpatialCommand | null>(null);
  const s02FlatMorphPendingRef=useRef(false);
  const b1StockFlatMorphPendingRef=useRef(false);
  const storyCameraTweenRef = useRef<{ from: StoryView2D; to: StoryView2D; start: number; duration: number } | null>(null);
  const storyCameraUiAtRef = useRef(-Infinity);
  // E04's two running story beats explicitly follow the growing circuit
  // extent after their authored transition. Subsequent teacher gestures
  // still own the camera; another authored beat may reacquire it.
  const inductionStoryFollowRef=useRef(false);
  const inductionStoryMorphPendingRef=useRef(false);
  const inductionStoryHudTopRef=useRef<number|null>(null);
  const readInductionStoryHudTop=()=>{
    const hud=document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect();
    const box=canvasRef.current?.getBoundingClientRect();
    return hud&&box&&hud.width>0&&hud.height>0?Math.floor(hud.top-box.top):null;
  };
  const selectDisplayLayers = useMemo(() => createDisplayLayerSelector(), []);
  const threeLayers = selectDisplayLayers(activeLayers, poeMasked);
  const previouslyShowThreeRef = useRef(showThree);
  const initialFlatViewportRef = useRef<Viewport | undefined>(undefined);
  const enterFromCanvas = showThree && !previouslyShowThreeRef.current && morphInThisView;
  useEffect(() => {
    previouslyShowThreeRef.current = showThree;
    if (view3dEnabled) setHeldThreeId(plugin.meta.id);
    else if (!morphInThisView) setHeldThreeId(null);
    if (!showThree) onMorphProgress?.(1);
    else if (!spatial) onMorphProgress?.(0);
  }, [showThree, view3dEnabled, plugin.meta.id, morphInThisView, spatial]);
  const uplotWrapRef = useRef<HTMLDivElement | null>(null);
  const circuitScopeEmptyRef = useRef<HTMLDivElement | null>(null);
  const uplotInstanceRef = useRef<uPlot | null>(null);
  const lastPlotSyncMsRef = useRef(0);

  const channels=useMemo(()=>{
    if(plugin.getTelemetryChannels)return plugin.getTelemetryChannels(params);
    if(plugin.meta.id==='astro-orbital-mechanics')return plugin.telemetryChannels.filter(c=>params.mode==='binary-lagrange'||!['jacobiConstant','rotatingSpeedNorm'].includes(c.key));
    if(plugin.meta.id==='builder-circuit-mna'||plugin.meta.id==='circuit-dc-capacitor-mna'){
      const allowed:Record<string,string[]>={'divider-lamp':['totalCurrent','lampCurrent','lampVoltage','outputPower'],'closed-power':['totalCurrent','terminalVoltage','outputPower'],'series-parallel-dynamic':['totalCurrent','branchCurrent1','branchCurrent2','terminalVoltage','outputPower'],'rc-transient':['capVoltage','capCurrent'],'rc-bridge-charge':['capVoltage','capCurrent','totalCurrent','branchCurrent1','branchCurrent2'],'nonlinear-lamp-diode':['totalCurrent','terminalVoltage','outputPower']};
      const keys=allowed[String(params.topology)];if(keys)return plugin.telemetryChannels.filter(c=>keys.includes(c.key));
    }
    if(plugin.meta.id==='builder-mechanics-lab'){
      const keys=params.scenario==='atwood-constrained'?['primaryVy','secondaryVy','constraintTensionN']:params.scenario==='spring-oscillator'?['kineticEnergy','springPotentialEnergy','primaryVx']:['totalMomentumX','kineticEnergy','primaryVx'];
      return plugin.telemetryChannels.filter(c=>keys.includes(c.key));
    }
    return plugin.telemetryChannels;
  },[plugin,params.mode,params.topology,params.scenario,params.template,capacitorStage?params.oilDropEnabled:undefined,magneticStage?params.geometryType:undefined,nuclearStage?params.magneticFieldT:undefined]);
  const [channelA, setChannelA] = useState<string>(() => getDefaultScopeChannels(plugin.meta.id, params, channels)[0]);
  const [channelB, setChannelB] = useState<string>(() => getDefaultScopeChannels(plugin.meta.id, params, channels)[1]);

  // 当模型或相关实验模式切换时同步默认示波器双通道
  useEffect(() => {
    const [defaultA, defaultB] = getDefaultScopeChannels(plugin.meta.id, params, plugin.getTelemetryChannels?channels:plugin.telemetryChannels);
    setChannelA(defaultA);
    setChannelB(defaultB);
  }, [plugin.meta.id, params.rodMode, plugin.meta.id === 'modern-photoelectric-compton' ? params.mode : undefined, plugin.meta.id === 'builder-circuit-mna' ? params.topology : undefined, plugin.meta.id==='stse-em-devices-suite'?params.device:undefined,['stse-tokamak-magnetic-mirror','astro-orbital-mechanics','mech-conical-turntable','mech-collision-recoil','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-lc-rlc-oscillation','wave-vibration-coupling'].includes(plugin.meta.id)?params.mode:undefined,plugin.meta.id==='builder-mechanics-lab'?params.scenario:undefined,plugin.getTelemetryChannels?params.template:undefined,capacitorStage?params.oilDropEnabled:undefined,magneticStage?params.geometryType:undefined,thermalCycleStage||atomicStage||nuclearStage||orbitCompareStage||advancedStage||relativityStage?params.mode:undefined,nuclearStage?params.magneticFieldT:undefined]);

  // 全部高频物理数据放入 ref，杜绝每帧触发 React 重渲染
  const simStateRef = useRef<unknown>(null);
  const disposeStateRef = useRef<((state:unknown)=>void)|undefined>(undefined);
  const simStateModelIdRef = useRef<string | null>(null);
  const simStateResetNonceRef = useRef<number | null>(null);
  const simStateParamsRef = useRef<ParamRecord | null>(null);
  const initialStateRef = useRef<unknown>(null);
  const eventsRef = useRef<PhysicsEvent[]>([]);
  const snapshotsRef = useRef<SnapshotFrame[]>([]);
  // Share metadata among snapshots that use the same immutable parameter object.
  // Never infer historical parameters from the currently selected controls.
  const sampleContextRef=useRef<{plugin:AnySimulationPlugin;params:ParamRecord;context:SampleContext}|null>(null);
  const captureSampleContext=(p:AnySimulationPlugin,pm:ParamRecord):SampleContext=>{
    const cached=sampleContextRef.current;
    if(cached?.plugin===p&&cached.params===pm)return cached.context;
    const context:SampleContext={modelId:p.meta.id,modelVersion:p.meta.version,params:{...pm},
      units:Object.fromEntries((p.getTelemetryChannels?.(pm)??p.telemetryChannels).map(ch=>[ch.key,ch.unit??null]))};
    sampleContextRef.current={plugin:p,params:pm,context};
    return context;
  };
  const lastSnapshotTRef = useRef<number>(-1);
  const simulationTimeRef = useRef(0);
  const accumulatorRef = useRef<number>(0);
  const lastFrameMsRef = useRef<number | null>(null);
  const lastUiSyncMsRef = useRef<number>(0);
  const viewportRef = useRef<Viewport>({
    width: 800,
    height: 460,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0
  });

  if (enterFromCanvas) initialFlatViewportRef.current = { ...viewportRef.current };
  else if (!showThree) initialFlatViewportRef.current = undefined;

  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [rippleManualCrop,setRippleManualCrop]=useState(false);
  const rippleManualCropRef=useRef(false);
  const [fbdCount, setFbdCount] = useState<number>(0);
  const fbdCountRef = useRef<number>(0);
  const [overlayViewport, setOverlayViewport] = useState<Viewport>({
    width: 800,
    height: 460,
    dpr: 1,
    scale: 1,
    offsetX: 0,
    offsetY: 0
  });
  const cameraRef = useRef<CameraTransform>(DEFAULT_CAMERA_TRANSFORM);
  // Owned mechanics models keep their fitted scene at follow entry. Store the
  // entry position in world units, not pixels, so zoom remains consistent.
  const mechanicsFollowEntryRef = useRef<{key:string;origin:{x:number;y:number}}|null>(null);
  const b4StatusRepaintRef = useRef<(() => void) | null>(null);
  const baseScaleRef = useRef<number>(1);
  const userTransformedViewRef = useRef<boolean>(false);
  const b1FitKeyRef=useRef('');
  const b1BackgroundOcclusionsRef = useRef<NonNullable<Viewport['backgroundSymbolOcclusions']>>([]);
  const hostOverlayOcclusionsRef = useRef<NonNullable<Viewport['overlayOcclusions']>>([]);
  const chaseSafeRef=useRef<{key:string;safe:ChaseSafeRect}|null>(null);
  const chaseStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const cradleSafeRef=useRef<{key:string;safe:CradleSafeRect;collisionFixed:boolean}|null>(null);
  const cradleStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const constrainedFitKeyRef=useRef('');
  const rollingFitKeyRef=useRef('');
  const relativityFitKeyRef=useRef('');
  const p04StockStoryCameraRef=useRef<{model:string;key:string;original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const advancedSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const projectileSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const inductionSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const contactSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const verticalSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const turntableSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const springSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const springStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const collisionSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const capacitorSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const capDistanceStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const b5SafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const acSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const electroTubeFitRef=useRef<{key:string;original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const wireSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const eddySafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const eddyStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const generatorSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const generatorStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const lcSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const lcStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const x01PaperStockStoryCameraRef=useRef<{key:string;original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const waveSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const hemisphereStoryLaneRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const waveCausalStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const rippleSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const rippleStockStoryCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const transformerSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const transformerStockCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const orbitReadoutLaneRef=useRef<Viewport['presentationReadoutArea']>(undefined);
  const x01ReferenceLaneRef=useRef<{width:number;height:number;ppm:number;originX:number;lane:{left:number;right:number}}|null>(null);
  const orbitCompareSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const orbitCompareStockCameraRef=useRef<{original:CameraTransform;applied:CameraTransform;base:number}|null>(null);
  const m10BinarySafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const m10HohmannSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const m10OpenSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const m10ClosedSafeRef=useRef<{key:string;safe:ProjectileSafeRect}|null>(null);
  const o01FitKeyRef=useRef('');
  const o01NewtonPresentationRef=useRef<{key:string;original:CameraTransform;baseScale:number;applied:CameraTransform}|null>(null);
  const rutherfordFitKeyRef=useRef('');
  const atomicFitKeyRef=useRef('');
  const quantumAtomicStockRef=useRef<{model:string;key:string;original:CameraTransform;applied:CameraTransform;zoomBase:number}|null>(null);
  const b1FitAtRef=useRef(-Infinity);
  const m11StockStoryCameraRef = useRef<{ key: string; original: CameraTransform; applied: CameraTransform; zoomBase: number; theoryCard?: Viewport['m11ForcedStoryTheoryCard'] } | null>(null);
  const m03StockStoryCameraRef = useRef<{ key: string; original: CameraTransform; applied: CameraTransform; zoomBase: number } | null>(null);
  const m11BobStudioCameraRef = useRef<{ key: string; original: CameraTransform; applied: CameraTransform; fit: BobStudioLayout } | null>(null);
  const workbenchFitKeyRef=useRef('');
  const workbenchLaneRef=useRef<number|null>(null);
  const b1FitKey=(vp:Viewport)=>{const cur=latestRef.current;return JSON.stringify([cur.resetNonce,vp.width,vp.height,cur.presentationMode,cur.oscilloscopeCollapsed,cur.params.mode,cur.params.fieldScale,cur.params.coilHalfSpanM,cur.params.majorRadiusM,cur.params.mirrorLengthM,cur.params.safetyFactorQ]);};
  const applyDefaultCameraView = (width: number, height: number) => {
    const v2 = latestRef.current.plugin as SimulationPluginV2<ParamRecord, unknown>;
    const cur = latestRef.current;
    const naturalCamera = resolveInitialCameraTransform(v2, cur.params, width, height);
    const story = requestedStoryDeckRef.current;
    const canFit = cur.presentationMode && !showThreeRef.current && cur.activeFrameId === 'ground' && cur.scrubTime === null;
    const initialViewport = { ...viewportRef.current, width, height, ...naturalCamera };
    const fit = !canFit ? null : !story ? fitPresentationDiagram(v2.meta.id, cur.params, initialViewport)
      : v2.meta.id === 'builder-mechanics-lab' && cur.params.scenario === 'atwood-constrained'
        ? fitB4AtwoodFallbackStoryCamera(v2.meta.id, cur.params, initialViewport, story, Boolean(
          canvasRef.current?.closest('[data-testid="app-shell"]')?.querySelector('[data-testid="fullscreen-formula"][data-layout="docked"]')
        )) : null;
    const initialCamera = fit ? { scale: fit.camera.scale, offsetX: fit.camera.offsetX, offsetY: fit.camera.offsetY } : naturalCamera;
    baseScaleRef.current = Math.max(1e-6, initialCamera.scale);
    userTransformedViewRef.current = false;
    m11StockStoryCameraRef.current = null;
    m03StockStoryCameraRef.current = null;
    workbenchFitKeyRef.current='';workbenchLaneRef.current=null;o01NewtonPresentationRef.current=null;x01ReferenceLaneRef.current=null;
    p04StockStoryCameraRef.current=null;
    b1FitKeyRef.current='';b1FitAtRef.current=-Infinity;rollingFitKeyRef.current='';advancedSafeRef.current=null;relativityFitKeyRef.current='';
    cradleSafeRef.current=null;chaseSafeRef.current=null;constrainedFitKeyRef.current='';projectileSafeRef.current=null;inductionSafeRef.current=null;contactSafeRef.current=null;verticalSafeRef.current=null;turntableSafeRef.current=null;springSafeRef.current=null;collisionSafeRef.current=null;capacitorSafeRef.current=null;electroTubeFitRef.current=null;b5SafeRef.current=null;acSafeRef.current=null;wireSafeRef.current=null;eddySafeRef.current=null;generatorSafeRef.current=null;transformerSafeRef.current=null;lcSafeRef.current=null;waveSafeRef.current=null;rippleSafeRef.current=null;orbitCompareSafeRef.current=null;m10BinarySafeRef.current=null;m10HohmannSafeRef.current=null;m10OpenSafeRef.current=null;m10ClosedSafeRef.current=null;o01FitKeyRef.current='';rutherfordFitKeyRef.current='';atomicFitKeyRef.current='';quantumAtomicStockRef.current=null;
    cameraRef.current = initialCamera;
    viewportRef.current = {
      ...viewportRef.current,
      scale: initialCamera.scale,
      offsetX: initialCamera.offsetX,
      offsetY: initialCamera.offsetY
    };
    setZoomPercent(100);
    setOverlayViewport(viewportRef.current);
  };
  const applyStoryCamera2D = (view: StoryView2D, now: number, forceUi = false) => {
    const next = storyViewToCamera(view, viewportRef.current, baseScaleRef.current);
    cameraRef.current = next;
    viewportRef.current = { ...viewportRef.current, ...next };
    userTransformedViewRef.current = true;
    if (forceUi || now - storyCameraUiAtRef.current >= 1000 / 15) {
      storyCameraUiAtRef.current = now;
      setZoomPercent(Math.round(100 * next.scale / Math.max(1e-6, baseScaleRef.current)));
      setOverlayViewport(viewportRef.current);
    }
  };
  const advanceStoryCamera2D = (now: number): boolean => {
    const tween = storyCameraTweenRef.current;
    if (!tween) return false;
    const progress = tween.duration === 0 ? 1 : (now - tween.start) / tween.duration;
    const finished = progress >= 1;
    applyStoryCamera2D(finished ? tween.to : interpolateStoryView(tween.from, tween.to, progress), now, finished);
    if (finished) {
      storyCameraTweenRef.current = null;
      if(inductionStoryFollowRef.current)userTransformedViewRef.current=false;
    }
    return true;
  };
  const completeFlatMorph = (aligned: Viewport,b1Automatic?:boolean) => {
    const transform = { scale: aligned.scale, offsetX: aligned.offsetX, offsetY: aligned.offsetY };
    cameraRef.current = transform;
    viewportRef.current = aligned;
    // A camera morph transfers ownership, not just its projection. A teacher's
    // orbit remains manual; an automatic camera remains automatic.
    const authoredInductionFit=inductionStage&&inductionStoryFollowRef.current&&inductionStoryMorphPendingRef.current;
    inductionStoryMorphPendingRef.current=false;
    const stockDeviceFlat=s02FlatMorphPendingRef.current&&isStockS02Story(latestRef.current.plugin,requestedStoryDeckRef.current);
    s02FlatMorphPendingRef.current=false;
    const b1StockFlat=b1StockFlatMorphPendingRef.current&&latestRef.current.plugin.meta.id==='builder-composite-em-field'&&requestedStoryDeckRef.current===(latestRef.current.plugin as unknown as B1StagePlugin).storyDecks[0];
    b1StockFlatMorphPendingRef.current=false;
    userTransformedViewRef.current=!(autoFrameStage&&b1Automatic===true)&&!authoredInductionFit&&!stockDeviceFlat&&!b1StockFlat;
    if(b1StockFlat){b1FitKeyRef.current='';b1FitAtRef.current=-Infinity;}
    if(stockDeviceFlat)workbenchFitKeyRef.current='';
    if(autoFrameStage){
      if(!b1StockFlat){b1FitKeyRef.current=b1FitKey(aligned);b1FitAtRef.current=performance.now();}
    }
    setZoomPercent(Math.round(100 * aligned.scale / Math.max(1e-6, baseScaleRef.current)));
    setOverlayViewport(aligned);
    setHeldThreeId(null);
  };
  const dragModeRef = useRef<
    | { kind: 'pan'; lastX: number; lastY: number }
    | { kind: 'handle'; handle: ControlHandle; pointerId: number; frozen?: Viewport }
    | null
  >(null);
  const hoveredHandleIdRef = useRef<string | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchGestureRef = useRef<PinchGesture | null>(null);
  useEffect(() => {
    dragModeRef.current = null;
    activePointersRef.current.clear();
    pinchGestureRef.current = null;
    hoveredHandleIdRef.current = null;
  }, [plugin.meta.id, storyDeck, showThree]);

  const storyRunnerRef = useRef<StoryRunner | null>(null);
  const storyParamsRef = useRef<ParamRecord | null>(null);
  const storyOwnerRef = useRef<StoryDeck | undefined>(undefined);
  const requestedStoryDeckRef = useRef(storyDeck);
  requestedStoryDeckRef.current = storyDeck;
  const lastPropsParamsRef = useRef(params);
  const publishedStoryParamsRef = useRef<ParamRecord | null>(null);
  const storyDirtyRef = useRef(false);
  const storyLastSyncRef = useRef(-Infinity);
  const storyCallbacksRef = useRef({ onStoryParams, onStoryBeat, onStoryFreeze, onStoryPlaying, onStoryFbd, onStoryFrame, onStoryLayers, onStoryView3d });
  storyCallbacksRef.current = { onStoryParams, onStoryBeat, onStoryFreeze, onStoryPlaying, onStoryFbd, onStoryFrame, onStoryLayers, onStoryView3d };
  if (params !== lastPropsParamsRef.current) {
    lastPropsParamsRef.current = params;
    if (storyParamsRef.current && params !== publishedStoryParamsRef.current) {
      storyParamsRef.current = params;
      storyDirtyRef.current = false;
      storyRunnerRef.current?.cancelTween();
    }
  }
  const imperativeParams = storyDeck && storyOwnerRef.current === storyDeck ? storyParamsRef.current ?? params : params;

  // 最新 props ref 供 rAF 与 uPlot hook 无闭包陈旧值访问
  const latestRef = useRef({
    plugin,
    params,
    activeLayers,
    isPlaying,
    playbackSpeed,
    strobeEnabled,
    poeMasked,
    theme,
    autoFbdEnabled,
    fbdComponentsEnabled,
    activeFrameId,
    scrubTime,
    resetNonce,
    lastParamEdit,
    resetViewNonce,
    oscilloscopeCollapsed,
    presentationMode,
    rightSidebarOpen,
    channelA,
    channelB,
    measureTool,
    onUpdateParamsBatch,
    onScrubTime,
    onTelemetryUpdate
  });
  latestRef.current = {
    plugin,
    params: imperativeParams,
    activeLayers,
    isPlaying,
    playbackSpeed,
    strobeEnabled,
    poeMasked,
    theme,
    autoFbdEnabled,
    fbdComponentsEnabled,
    activeFrameId,
    scrubTime,
    resetNonce,
    lastParamEdit,
    resetViewNonce,
    oscilloscopeCollapsed,
    presentationMode,
    rightSidebarOpen,
    channelA,
    channelB,
    measureTool,
    onUpdateParamsBatch,
    onScrubTime,
    onTelemetryUpdate
  };

  useEffect(() => {
    onRegisterSnapshotsGetter?.(() =>
      simStateModelIdRef.current===latestRef.current.plugin.meta.id&&simStateResetNonceRef.current===latestRef.current.resetNonce
        ? snapshotsRef.current.map(s=>({t:s.t,state:s.state,observables:s.observables,context:s.context}))
        : []
    );
  }, [onRegisterSnapshotsGetter]);

  useEffect(() => {
    if (!storyCameraCaptureRef) return;
    storyCameraCaptureRef.current = (modelId, frameId) => {
      const current = latestRef.current;
      if (current.plugin.meta.id !== modelId || current.activeFrameId !== frameId ||
          current.presentationMode || current.scrubTime !== null) return null;
      if (showThreeRef.current) {
        const painted = paintedSpatialCameraRef.current;
        return frameId === 'ground' && painted?.modelId === modelId && painted.params === current.params
          ? { view3D: structuredClone(painted.view), durationMs: 0 } : null;
      }
      const painted = paintedFlatCameraRef.current;
      return painted && painted.canvas === canvasRef.current && painted.modelId === modelId &&
        painted.frameId === frameId && painted.params === current.params
        ? { view2D: { ...painted.view }, durationMs: 0 } : null;
    };
    return () => { storyCameraCaptureRef.current = null; };
  }, [storyCameraCaptureRef, canvasRef]);

  const readDisplayedFrame = (expectedModelId = latestRef.current.plugin.meta.id) => {
    if (latestRef.current.plugin.meta.id !== expectedModelId) return null;
    return selectDisplayFrame({
      modelId: expectedModelId, ownerModelId: simStateModelIdRef.current,
      resetNonce: latestRef.current.resetNonce, ownerResetNonce: simStateResetNonceRef.current,
      currentState: simStateRef.current, currentTime: simulationTimeRef.current,
      scrubTime: latestRef.current.scrubTime, snapshots: snapshotsRef.current
    });
  };
  const readDisplayedLayers = () => selectDisplayLayers(latestRef.current.activeLayers, latestRef.current.poeMasked);

  const readM11BobStudioHost = (canvas: HTMLCanvasElement, v: Viewport): BobStudioHost | undefined => {
    const shell=canvas.closest('[data-testid="app-shell"]'),box=canvas.getBoundingClientRect();
    if(!shell||!box.width||!box.height||box.top<0||box.left<0||box.bottom>window.innerHeight+2)return undefined;
    const sx=v.width/box.width,sy=v.height/box.height;
    const visible={left:0,top:0,right:Math.min(v.width,(window.innerWidth-box.left)*sx),
      bottom:Math.min(v.height,(window.innerHeight-box.top)*sy)};
    const obstacles: BobStudioHost['obstacles'][number][]=[];
    const selectors=['left-catalog-sidebar','right-control-panel','floating-scope-dock','btn-expand-oscilloscope',
      'stage-tool-dock','tools-menu','excalidraw-overlay'];
    for(const node of shell.querySelectorAll(selectors.map(id=>'[data-testid="'+id+'"]').join(','))){
      const r=node.getBoundingClientRect(),id=node.getAttribute('data-testid');
      if(id&&r.width>0&&r.height>0&&r.left<box.right&&r.right>box.left&&r.top<box.bottom&&r.bottom>box.top&&getComputedStyle(node).visibility==='visible'){
        obstacles.push({id,left:(r.left-box.left)*sx,right:(r.right-box.left)*sx,top:(r.top-box.top)*sy,bottom:(r.bottom-box.top)*sy});
      }
    }
    return {visible,obstacles};
  };

  const computeEffectiveViewport = (baseVp: Viewport, drawState: unknown): {
    effectiveVp: Viewport;
    frameOrigin: { x: number; y: number };
    projectionOrigin: { x: number; y: number };
  } => {
    const cam = cameraRef.current;
    const zoomedVp: Viewport = {
      ...baseVp,
      scale: cam.scale,
      offsetX: cam.offsetX,
      offsetY: cam.offsetY
    };
    const { plugin: p, params: pm, activeFrameId: frameId } = latestRef.current;
    const v2 = p as SimulationPluginV2<ParamRecord, unknown>;
    let frameOrigin = { x: 0, y: 0 };
    if (frameId !== 'ground' && drawState !== null && v2.referenceFrames) {
      const spec = v2.referenceFrames.find((f) => f.id === frameId);
      if (spec) {
        frameOrigin = spec.getOrigin(drawState, pm, readDisplayedLayers());
      }
    }
    // Scoped classroom models use entry-relative presentation translation.
    // The actual physical origin is still used for the reference-frame badge.
    // Explicit Story camera contracts and all other model paths stay unchanged.
    let projectionOrigin=frameOrigin;
    const scoped=['mech-projectile-coupling','mech-kinematics-chase','mech-dynamic-equilibrium','mech-spring-separation','mech-constrained-velocity','mech-block-conveyor','mech-vertical-circular','mech-conical-turntable'].includes(p.meta.id)&&
      frameId!=='ground'&&!requestedStoryDeckRef.current;
    if(!scoped) mechanicsFollowEntryRef.current=null;
    else if(drawState!==null&&Number.isFinite(frameOrigin.x)&&Number.isFinite(frameOrigin.y)){
      const key=JSON.stringify([p.meta.id,frameId,latestRef.current.resetNonce,latestRef.current.resetViewNonce]);
      if(mechanicsFollowEntryRef.current?.key!==key)mechanicsFollowEntryRef.current={key,origin:{...frameOrigin}};
      const anchor=mechanicsFollowEntryRef.current.origin;
      projectionOrigin={x:frameOrigin.x-anchor.x,y:frameOrigin.y-anchor.y};
    }
    const ppm = getPixelsPerMeter(zoomedVp);
    return {
      frameOrigin,
      projectionOrigin,
      effectiveVp: {
        ...zoomedVp,
        offsetX: zoomedVp.offsetX - projectionOrigin.x * ppm,
        offsetY: zoomedVp.offsetY + projectionOrigin.y * ppm
      }
    };
  };

  const renderFrameToCanvas = () => {
    paintedSelectorRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      plugin: p,
      params: pm,
      strobeEnabled: strobe,
      poeMasked: masked,
      theme: currentTheme,
      autoFbdEnabled: showFbd,
      fbdComponentsEnabled: showFbdComp,
      scrubTime: scrub
    } = latestRef.current;

    const frame=readDisplayedFrame(p.meta.id);
    const drawState=frame?.state??null;
    const measuredLaneModels=[...(!requestedStoryDeckRef.current?['stse-gravity-assist-rendezvous']:[]),'stse-em-devices-suite','modern-nuclear-recoil-decay','modern-rutherford-bohr','stse-tokamak-magnetic-mirror','builder-custom-ode-lab','thermo-piston-gas-laws','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','mech-projectile-coupling','mech-vertical-circular','mech-collision-recoil','comp-rigid-rolling-slip','exp-mechanics-error-lab'];
    const readMeasuredObstacles=():LaneObstacle[]=>{
      const cur=latestRef.current,box=canvas.getBoundingClientRect();
      const ids:ReadonlyArray<[LaneObstacle['role'],string]>=cur.presentationMode
        ? [['panel','fullscreen-formula'],['dock','fullscreen-controls'],['title','fullscreen-title']]
        : [['panel','right-control-panel'],['dock','floating-scope-dock']];
      return ids.flatMap(([role,id])=>{
        const el=document.querySelector<HTMLElement>('[data-testid="'+id+'"]');
        if(!el)return [];
        const r=el.getBoundingClientRect(),style=getComputedStyle(el);
        if(style.display==='none'||style.visibility==='hidden'||r.width<=0||r.height<=0)return [];
        // A portrait docked formula is a bottom sibling, not a right inspector.
        // A rounded one-pixel stage border can still overlap its top edge.
        const actualRole=role==='panel'&&el.dataset.layout==='docked'&&
          isStockS02Story(p,requestedStoryDeckRef.current)&&r.top>=box.top+box.height*.5&&
          r.width>box.width*.5?'dock' as const:role;
        return [{role:actualRole,docked:el.dataset.layout==='docked',rect:{left:r.left-box.left,right:r.right-box.left,top:r.top-box.top,bottom:r.bottom-box.top}}];
      });
    };
    const actualLane=()=>measuredDiagramLane(viewportRef.current.width,viewportRef.current.height,readMeasuredObstacles());
    const relativityLane=()=>{
      const v=viewportRef.current,os=readMeasuredObstacles();
      if(pm.mode==='minkowski-relativity'&&v.width<=500&&!latestRef.current.presentationMode){
        const box=canvas.getBoundingClientRect(),tool=canvas.ownerDocument.querySelector('[data-testid="stage-tool-dock"]')?.getBoundingClientRect();
        if(tool&&tool.width>0&&tool.height>0)os.push({role:'dock',rect:{left:tool.left-box.left,right:tool.right-box.left,top:tool.top-box.top,bottom:tool.bottom-box.top}});
        return measuredInductionPortraitLane(v.width,v.height,os);
      }
      return measuredDiagramLane(v.width,v.height,os);
    };
    const q02Lane=()=>{const v=viewportRef.current;return latestRef.current.presentationMode&&v.width<=500?measuredInductionPortraitLane(v.width,v.height,readMeasuredObstacles()):actualLane();};
    // E01: exact generated equal-charge/deflection reset-pause beats may borrow
    // the measured direct fit. Authored cameras, signed opposite stock and manual views retain ownership.
    const electroEqualStock=p.meta.id==='em-electrostatic-field'&&pm.mode==='dipole-point-charges'&&
      viewportRef.current.width<=500&&pm.q1MicroC===3&&pm.q2MicroC===3&&pm.x1===-1.2&&pm.x2===1.2&&
      pm.testChargeRatio===-.4&&pm.v0x===2&&pm.v0y===-.3&&pm.startY===1;
    const electroDeck=p.meta.id==='em-electrostatic-field'?requestedStoryDeckRef.current:null;
    const electroBeat=electroDeck&&electroDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const electroEqualStory=!!electroDeck&&electroDeck.id==='em-electrostatic-field:presets'&&
      electroBeat?.id==='equal-same-sign-charges'&&electroBeat.simAction==='reset-pause'&&!electroBeat.camera&&latestRef.current.presentationMode;
    const electroTubePreset=electroBeat&&['deflection-capacitor-tube','deflection-plate-contact','deflection-negative-charge','deflection-neutral'].includes(electroBeat.id)?p.presets.find(x=>x.id===electroBeat.id):null;
    const electroTubeStory=!!electroDeck&&electroDeck.id==='em-electrostatic-field:presets'&&!!electroBeat&&!!electroTubePreset&&
      electroBeat.simAction==='reset-pause'&&!electroBeat.camera&&latestRef.current.presentationMode&&pm.mode==='deflection-tube'&&
      Object.entries(electroTubePreset.params).every(([key,value])=>pm[key]===value);
    const electroEqualPhone=electroEqualStock&&(!latestRef.current.presentationMode||electroEqualStory);
    const electroTubeDirect=p.meta.id==='em-electrostatic-field'&&(pm.mode==='deflection-tube'||electroEqualPhone)&&
      (!requestedStoryDeckRef.current||electroEqualStory||electroTubeStory)&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&
      !showThreeRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    const priorTubeFit=electroTubeFitRef.current;
    if(priorTubeFit&&(!electroTubeDirect||cameraRef.current!==priorTubeFit.applied)){
      electroTubeFitRef.current=null;
      if(p.meta.id==='em-electrostatic-field'&&cameraRef.current===priorTubeFit.applied&&
        !userTransformedViewRef.current&&!dragModeRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=priorTubeFit.original;viewportRef.current={...viewportRef.current,...priorTubeFit.original};
        baseScaleRef.current=priorTubeFit.zoomBase;setOverlayViewport(viewportRef.current);setZoomPercent(100);
      }
    }
    if(electroTubeDirect&&drawState!==null){
      const v=viewportRef.current,cur=latestRef.current,os=readMeasuredObstacles(),box=canvas.getBoundingClientRect();
      const tool=canvas.ownerDocument.querySelector('[data-testid="stage-tool-dock"]')?.getBoundingClientRect();
      if(tool&&tool.width>0&&tool.height>0)os.push({role:'dock',rect:{left:tool.left-box.left,right:tool.right-box.left,top:tool.top-box.top,bottom:tool.bottom-box.top}});
      const safe=v.width<=500?measuredInductionPortraitLane(v.width,v.height,os):measuredDiagramLane(v.width,v.height,os);
      const key=JSON.stringify([pm.mode,v.width,v.height,cur.resetNonce,cur.presentationMode,electroEqualStory,electroTubeStory?electroBeat?.id:null,...Object.values(safe).map(x=>Math.round(x*4)/4)]);
      const old=electroTubeFitRef.current;
      if(old?.key!==key){
        const fit=electroEqualPhone?fitE01EqualStockPhone(v,safe):fitE01DeflectionDiagram(v,safe);
        if(fit){
          electroTubeFitRef.current={key,original:old?.original??cameraRef.current,applied:fit.camera,zoomBase:old?.zoomBase??baseScaleRef.current};
          cameraRef.current=fit.camera;viewportRef.current=fit.camera;baseScaleRef.current=fit.camera.scale;
          setOverlayViewport(fit.camera);setZoomPercent(100);
        }
      }
    }
    const finiteLane=()=>measuredFiniteDiagramLane(viewportRef.current.width,viewportRef.current.height,readMeasuredObstacles(),latestRef.current.presentationMode);
    const deviceStockStory=isStockS02Story(p,requestedStoryDeckRef.current);
    const deviceDirect=p.meta.id==='stse-em-devices-suite'&&(!requestedStoryDeckRef.current||deviceStockStory)&&!showThreeRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null;
    const deviceAutomatic=deviceDirect&&!userTransformedViewRef.current&&!dragModeRef.current&&!storyCameraTweenRef.current;
    const deviceLane=deviceDirect?measuredDeviceLane(viewportRef.current.width,viewportRef.current.height,readMeasuredObstacles(),latestRef.current.presentationMode):undefined;
    const compactDeviceHandles=Boolean(deviceLane&&pm.device==='velocity-selector'&&viewportRef.current.width<600&&deviceLane.right-deviceLane.left>=150&&deviceLane.bottom-deviceLane.top>=220);
    const deviceReadoutArea=deviceLane?{left:deviceLane.left,right:deviceLane.right,top:deviceLane.top}:undefined;
    const deviceSafe=deviceLane?(()=>{const l=deviceLane,mark=(p as unknown as S02StagePlugin).deviceTeachingMark(viewportRef.current.width,viewportRef.current.height);return {...l,top:l.top+2*Math.round(14*mark)+16,bottom:l.bottom-(compactDeviceHandles?42*mark:0)};})():undefined;
    const deviceFrame=deviceDirect?(p as unknown as S02StagePlugin).deviceClassroomGeometry(pm as EmDevicesParams):undefined;
    if(deviceAutomatic&&drawState!==null&&deviceFrame&&deviceSafe){
      const v=viewportRef.current,cur=latestRef.current,safe=deviceSafe;
      const key=JSON.stringify(['S02',pm.device,pm.carrierType,pm.bFieldT,pm.eFieldVPerM,pm.bDeflectT,pm.hallCurrentA,pm.particleSpeedMps,cur.resetNonce,v.width,v.height,cur.presentationMode,...[safe.left,safe.right,safe.top,safe.bottom].map(Math.round)]);
      if(key!==workbenchFitKeyRef.current&&safe.right-safe.left>=150&&safe.bottom-safe.top>=110){
        const mark=(p as unknown as S02StagePlugin).deviceTeachingMark(v.width,v.height),hm=classroomHandleMark(p.meta.id,v),handles=(p as unknown as S02StagePlugin).getControlHandles?.(drawState as EmDevicesState,pm as EmDevicesParams)??[];
        ctx.save();ctx.font=Math.round(14*mark)+'px system-ui,sans-serif';
        const content:AtomicCameraContent[]=deviceFrame.captions.map(q=>{
          const w=ctx.measureText(q.text).width;
          return {x:q.x,y:q.y,leftPx:q.kind==='cue'?-4*mark:-w/2-4*mark,rightPx:q.kind==='cue'?w+14*mark:w/2+4*mark,topPx:-22*mark,bottomPx:22*mark};
        });
        ctx.font='bold '+Math.round(12*hm)+'px sans-serif';
        for(const handle of handles){const w=ctx.measureText(handle.label).width,side=handle.id==='device-e-field';content.push({x:handle.position.x,y:handle.position.y,leftPx:compactDeviceHandles?-16*hm:side?-w-18*hm:-16*hm,rightPx:compactDeviceHandles?16*hm:side?16*hm:w+18*hm,topPx:-16*hm,bottomPx:16*hm});}
        ctx.restore();
        const fit=fitAtomicCamera({...v,scale:4},deviceFrame.bounds,content,safe);
        if(fit){workbenchFitKeyRef.current=key;cameraRef.current=fit.camera;viewportRef.current=fit.camera;baseScaleRef.current=fit.camera.scale;setOverlayViewport(fit.camera);setZoomPercent(100);}
      }
    }
    // The N03 generated preset deck owns no authored camera pose. Its real
    // canvas is shorter than direct presentation because of the Story dock.
    const nuclearDeck=p.meta.id==='modern-nuclear-recoil-decay'?requestedStoryDeckRef.current:undefined;
    const nuclearBeat=nuclearDeck&&nuclearDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const nuclearStockStory=Boolean(nuclearDeck?.id==='modern-nuclear-recoil-decay:presets'&&nuclearBeat&&
      p.presets.some(preset=>preset.id===nuclearBeat.id)&&nuclearBeat.simAction==='reset-pause'&&!nuclearBeat.camera);
    const nuclearLane=()=>{
      const v=viewportRef.current,os=readMeasuredObstacles(),pres=latestRef.current.presentationMode;
      if(pm.mode==='half-life-mc'&&halfLifePortrait(v)){
        const lane=measuredInductionPortraitLane(v.width,v.height,os);
        const dock=document.querySelector('[data-testid="stage-tool-dock"]')?.getBoundingClientRect(),box=canvas.getBoundingClientRect();
        return dock&&dock.width>0&&dock.top<box.bottom&&dock.bottom>box.top?{...lane,bottom:Math.min(lane.bottom,dock.top-box.top-12)}:lane;
      }
      return nuclearStockStory?measuredDeviceLane(v.width,v.height,os,pres):finiteLane();
    };
    const nuclearAutomatic=p.meta.id==='modern-nuclear-recoil-decay'&&!userTransformedViewRef.current&&!showThreeRef.current&&
      (!requestedStoryDeckRef.current||nuclearStockStory)&&!storyCameraTweenRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(nuclearAutomatic&&drawState!==null){
      const v=viewportRef.current,safe=nuclearLane(),cur=latestRef.current;
      const key=JSON.stringify(['N03',pm.mode,v.width,v.height,cur.resetNonce,cur.presentationMode,nuclearStockStory?nuclearBeat?.id:null,...[safe.left,safe.right,safe.top,safe.bottom].map(Math.round)]);
      if(key!==workbenchFitKeyRef.current){
        const handles=(p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState,pm,v)??[];
        ctx.save();
        const content=handles.flatMap(h=>{
          const hm=classroomHandleMark(p.meta.id,v,h.id);ctx.font='bold '+Math.round(12*hm)+'px sans-serif';
          const w=ctx.measureText(h.label).width;
          if(h.id==='half-life-slider'){
            // Fit the whole rail, including captions on either side of its midpoint.
            const rail=halfLifeRail(v);
            return [{x:rail.left,y:rail.y,leftPx:-16*hm,rightPx:16*hm,topPx:-16*hm,bottomPx:16*hm},
              {x:rail.right,y:rail.y,leftPx:-16*hm,rightPx:16*hm,topPx:-16*hm,bottomPx:16*hm},
              {x:(rail.left+rail.right)/2,y:rail.y,leftPx:-w-24*hm,rightPx:w+24*hm,topPx:-16*hm,bottomPx:16*hm}];
          }
          return [{x:h.position.x,y:h.position.y,leftPx:-16*hm,rightPx:16*hm+w,topPx:-16*hm,bottomPx:16*hm}];
        });ctx.restore();
        const fit=fitNuclearClassroom(v,pm.mode,safe,content);
        if(fit){workbenchFitKeyRef.current=key;cameraRef.current=fit.camera;viewportRef.current=fit.camera;baseScaleRef.current=fit.camera.scale;setOverlayViewport(fit.camera);setZoomPercent(100);}
      }
    }
    // F02 generated reset-pause beats have no authored pose. Their docked
    // portrait canvas changes size after Story selection; fit the actual lane
    // rather than reusing the previous landscape/default camera.
    const thermalDeck=p.meta.id==='thermo-cycles-kinetic-md'?requestedStoryDeckRef.current:undefined;
    const thermalBeat=thermalDeck&&thermalDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const thermalStockPhone=Boolean(thermalDeck?.id==='thermo-cycles-kinetic-md:presets'&&thermalBeat&&
      p.presets.some(preset=>preset.id===thermalBeat.id)&&thermalBeat.simAction==='reset-pause'&&!thermalBeat.camera&&
      latestRef.current.presentationMode&&viewportRef.current.width<=500&&
      !userTransformedViewRef.current&&!showThreeRef.current&&!storyCameraTweenRef.current&&
      latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current);
    if(thermalStockPhone&&drawState!==null){
      const v=viewportRef.current;
      const key=JSON.stringify(['F02-stock-phone',thermalBeat?.id,pm.mode,v.width,v.height,latestRef.current.resetNonce]);
      if(key!==workbenchFitKeyRef.current){
        const initial={...v,...resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord,unknown>,pm,v.width,v.height)};
        const fit=fitPresentationDiagram(p.meta.id,pm,initial);
        if(fit){workbenchFitKeyRef.current=key;cameraRef.current=fit.camera;viewportRef.current=fit.camera;
          baseScaleRef.current=fit.camera.scale;setOverlayViewport(fit.camera);setZoomPercent(100);}
      }
    }
    const workbenchAutomatic=['builder-circuit-mna','builder-optics-ray'].includes(p.meta.id)&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null;
    const opticalHandleDrag=p.meta.id==='builder-optics-ray'&&dragModeRef.current?.kind==='handle';
    if(workbenchAutomatic&&drawState!==null&&!opticalHandleDrag){
      const cur=latestRef.current,v=viewportRef.current;
      const key=JSON.stringify([p.meta.id,v.width,v.height,pm.topology,pm.sceneMode,cur.presentationMode,cur.rightSidebarOpen,cur.resetNonce,p.meta.id==='builder-circuit-mna'?cur.oscilloscopeCollapsed:null]);
      if(key!==workbenchFitKeyRef.current){
        workbenchFitKeyRef.current=key;
        let next;
        if(cur.presentationMode){
          workbenchLaneRef.current=null;
          next=resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord,unknown>,pm,v.width,v.height);
        }else{
          const panel=cur.rightSidebarOpen?document.querySelector<HTMLElement>('[data-testid="right-control-panel"]')?.getBoundingClientRect():undefined;
          const box=canvas.getBoundingClientRect();
          // A real bottom-docked circuit inspector is a sibling, not a narrow right rail.
          const outside=p.meta.id==='builder-circuit-mna'&&panel&&Math.min(panel.bottom,box.bottom)-Math.max(panel.top,box.top)<=1;
          const usable=cur.rightSidebarOpen&&!outside?Math.max(1,Math.min(v.width,panel&&panel.width>0?panel.left-box.left-16:v.width-300)):v.width;
          workbenchLaneRef.current=usable;
          const scope=p.meta.id==='builder-circuit-mna'&&!cur.oscilloscopeCollapsed?document.querySelector<HTMLElement>('[data-testid="floating-scope-dock"]')?.getBoundingClientRect():undefined;
          // These three classroom circuits put the left current reading in
          // the same lane as the expanded tools. Keep the approved shell.
          const tool=p.meta.id==='builder-circuit-mna'&&(pm.topology==='closed-power'||pm.topology==='nonlinear-lamp-diode')
            ? document.querySelector('[data-testid="stage-tool-dock"]')?.getBoundingClientRect() : undefined;
          const lower=scope&&scope.height>0&&scope.left<box.left+usable?scope.top-box.top-10:undefined;
          const safeBottom=tool&&tool.height&&tool.top>box.top&&tool.right>box.left+usable*.29
            ?Math.min(lower??v.height,tool.top-box.top-16):lower;
          next=p.meta.id==='builder-circuit-mna'?(p as unknown as CircuitStagePlugin).resolveCircuitWorkbenchCamera(pm as CircuitParams,v.width,v.height,usable,safeBottom):(p as unknown as OpticsStagePlugin).resolveOpticsSliceCamera(pm as OpticsParams,v.width,v.height,usable);
        }
        cameraRef.current=next;viewportRef.current={...v,...next};
        baseScaleRef.current=Math.max(1e-6,next.scale);
        setOverlayViewport(viewportRef.current);setZoomPercent(100);
      }
    }
    // T02/N01 contain full-width graphs. Keep their teaching-world bounds out
    // of the actual floating inspector and scope in the automatic workbench.
    // The classroom has its own docked fit; manual/story/replay cameras own their pose.
    const denseWorkbenchAutomatic=(p.meta.id==='thermo-cycles-kinetic-md'||p.meta.id==='modern-photoelectric-compton')&&
      !latestRef.current.presentationMode&&!showThreeRef.current&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    // UI U3: use the actual uncovered wide thermal lane. Static cycles have
    // no scope at all; a legacy 166px reservation wastes real teaching space.
    // Keep existing camera ownership guards and all narrow/Story layouts.
    const thermalReferenceAutomatic=p.meta.id==='thermo-cycles-kinetic-md'&&
      window.matchMedia('(min-width:1000px) and (min-height:500px) and (orientation:landscape)').matches&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current&&
      latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if((denseWorkbenchAutomatic||thermalReferenceAutomatic)&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current;
      const key=JSON.stringify([p.meta.id,pm.mode,v.width,v.height,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,cur.resetNonce,cur.presentationMode]);
      if(key!==workbenchFitKeyRef.current){
        workbenchFitKeyRef.current=key;
        const box=canvas.getBoundingClientRect();
        const panel=cur.rightSidebarOpen?document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect():undefined;
        const dock=!cur.oscilloscopeCollapsed?document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect():undefined;
        // The compact T02 inspector has a real layout track rather than overlaying the canvas.
        const thermalPanelOutside=p.meta.id==='thermo-cycles-kinetic-md'&&panel&&
          (panel.left>=box.right-1||panel.top>=box.bottom-1);
        const panelLeft=thermalPanelOutside?v.width:cur.rightSidebarOpen?Math.min(v.width-284,panel&&panel.width>0?panel.left-box.left:v.width-284):v.width;
        let dockTop=cur.oscilloscopeCollapsed?v.height:Math.min(v.height-166,dock&&dock.height>0?dock.top-box.top:v.height);
        // The vertically stacked quantum graph uses the bottom of the stage;
        // reserve the actual visible measurement/zoom dock, not an imagined gutter.
        if(p.meta.id==='modern-photoelectric-compton'&&v.width<=500&&v.height>=1.25*v.width){
          const tools=document.querySelector('[data-testid="stage-tool-dock"]')?.getBoundingClientRect();
          if(tools&&tools.height>0&&tools.top<box.bottom&&tools.bottom>box.top)dockTop=Math.min(dockTop,tools.top-box.top);
        }
        const natural={...v,...resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord,unknown>,pm,v.width,v.height)};
        let fit=fitDenseWorkbenchDiagram(p.meta.id,pm,natural,panelLeft,dockTop);
        if(thermalReferenceAutomatic){
          const obstacles=readMeasuredObstacles();
          if(!cur.presentationMode){
            const tools=document.querySelector('[data-testid="stage-tool-dock"]')?.getBoundingClientRect();
            if(tools&&tools.width>0&&tools.height>0)obstacles.push({role:'dock',rect:{left:tools.left-box.left,right:tools.right-box.left,top:tools.top-box.top,bottom:tools.bottom-box.top}});
          }
          fit=fitThermalReferenceObstacles(natural,pm.mode,obstacles.map(o=>o.rect))??(cur.presentationMode?fitPresentationDiagram(p.meta.id,pm,natural):fit);
        }
        const next=fit?.camera??natural;
        cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;
        setOverlayViewport(next);setZoomPercent(100);
      }
    }
    // Opt-in finite workbench diagrams. Retain natural scale when possible;
    // neither this fit nor the measured handle margins owns manual/story/replay cameras.
    const finiteWorkbenchAutomatic=p.meta.id!=='modern-nuclear-recoil-decay'&&p.meta.id!=='stse-em-devices-suite'&&!latestRef.current.presentationMode&&!showThreeRef.current&&
      !userTransformedViewRef.current&&!requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(finiteWorkbenchAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current;
      const kepler=p.meta.id==='astro-orbital-mechanics'&&pm.mode==='kepler-ellipse'&&readDisplayedLayers().has('orbit');
      let bounds=workbenchDiagramBounds(p.meta.id,pm);
      if(kepler){
        const guide=(p as unknown as OrbitStagePlugin).orbitAnalyticalGuide(pm as AstroOrbitalParams);
        if(guide?.closed&&guide.points.length){
          bounds={minX:Math.min(0,...guide.points.map(q=>q.x)),maxX:Math.max(1,...guide.points.map(q=>q.x)),
            minY:Math.min(-.2,...guide.points.map(q=>q.y)),maxY:Math.max(.45,...guide.points.map(q=>q.y))};
        }
      }
      if(bounds&&v.width>=600){
        const box=canvas.getBoundingClientRect();
        const panel=cur.rightSidebarOpen?document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect():undefined;
        const dock=!cur.oscilloscopeCollapsed?document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect():undefined;
        const panelLeft=cur.rightSidebarOpen?Math.min(v.width-284,panel&&panel.width>0?panel.left-box.left:v.width-284):v.width;
        const scopeExpected=!cur.oscilloscopeCollapsed&&!(p.meta.id==='thermo-piston-gas-laws'&&pm.mode!=='stop-pin-cylinder')&&
          !(p.meta.id==='modern-nuclear-recoil-decay'&&pm.mode!=='half-life-mc')&&
          !(p.meta.id==='exp-mechanics-error-lab'&&pm.scenario==='synthetic-tape');
        const dockTop=Math.min(v.height-52,scopeExpected?Math.min(v.height-166,dock&&dock.height>0?dock.top-box.top:v.height):v.height);
        const key=JSON.stringify([p.meta.id,pm.mode,pm.device,pm.scenario,v.width,v.height,cur.resetNonce,
          cur.rightSidebarOpen,cur.oscilloscopeCollapsed,Math.round(panelLeft),Math.round(dockTop),bounds]);
        if(key!==workbenchFitKeyRef.current){
          // Measure fixed-pixel handle text only when the automatic camera is recomputed.
          const handles=(p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState,pm)??[];
          const hm=classroomHandleMark(p.meta.id,v);
          ctx.save();ctx.font='bold '+Math.round(12*hm)+'px sans-serif';
          const content=handles.map(h=>({x:h.position.x,y:h.position.y,leftPx:-15*hm,
            rightPx:15*hm+ctx.measureText(h.label).width,topPx:-16*hm,bottomPx:16*hm}));
          ctx.restore();
          // M02 triangle force labels are fixed-pixel text beside the vector,
          // not world-sized glyphs. Reserve their rightward envelope explicitly.
          if(p.meta.id==='mech-dynamic-equilibrium')content.push({x:2.81,y:0,leftPx:0,rightPx:112,topPx:-18,bottomPx:18});
          const natural={...v,...resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord,unknown>,pm,v.width,v.height)};
          // The analytical-orbit legend is screen-space at y=94; keep the guide below it.
          // X01 graph/paper geometry is finite. Fill the real free lane instead
          // of treating the legacy .78 camera as a maximum. Preserve paper
          // calibration, all labels, actual graph data and shared hit mapping.
          const referenceX01=p.meta.id==='exp-mechanics-error-lab'&&v.width>=900&&v.height>=360;
          const fit=referenceX01
            ? fitAtomicCamera({...natural,scale:3.4},
                {minX:-2.02,maxX:2.02,minY:-1.60,maxY:1.58},content,
                {left:Math.max(16,v.width*.015),right:Math.min(v.width,panelLeft)-Math.max(12,v.width*.012),
                 top:Math.max(18,v.height*.035),bottom:dockTop-Math.max(12,v.height*.015)})
            : fitWorkbenchDiagram(natural,bounds,panelLeft,dockTop,content,kepler?112:24);
          if(fit){
            workbenchFitKeyRef.current=key;cameraRef.current=fit.camera;viewportRef.current=fit.camera;
            baseScaleRef.current=fit.camera.scale;setOverlayViewport(fit.camera);setZoomPercent(100);
          }
        }
      }
    }
    const b1Deck=p.meta.id==='builder-composite-em-field'?requestedStoryDeckRef.current:null;
    const b1Beat=b1Deck&&b1Deck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const b1StockFlatStory=!!b1Deck&&b1Deck===(p as unknown as B1StagePlugin).storyDecks[0]&&
      (b1Beat?.id==='b1-focus'||b1Beat?.id==='b1-scale')&&!showThreeRef.current&&!storyCameraTweenRef.current;
    const b1Drag=dragModeRef.current;
    const b1Frozen=p.meta.id==='builder-composite-em-field'&&b1Drag?.kind==='handle'?b1Drag.frozen:undefined;
    const b1Automatic=p.meta.id==='builder-composite-em-field'&&!b1Frozen&&!userTransformedViewRef.current&&
       (!requestedStoryDeckRef.current||b1StockFlatStory)&&latestRef.current.activeFrameId==='ground'&&scrub===null;
    if(b1Automatic&&drawState!==null){
      const model=p as unknown as B1StagePlugin,cur=latestRef.current,vp=viewportRef.current;
      const safe=model.b1SafeRect(vp.width,vp.height,cur.presentationMode,!cur.oscilloscopeCollapsed);
      const useMeasuredUhd=cur.presentationMode&&vp.width>=2300&&vp.height>=1100;
      if(useMeasuredUhd){
        // Clear the actual QHD/UHD chrome with the full physical vector, not just its label.
        // The authored Story and manual view bypass this auto-fit block.
        for(const rect of b1BackgroundOcclusionsRef.current){
          if(rect.top>vp.height*.65&&rect.right-rect.left>vp.width*.12)safe.bottom=Math.min(safe.bottom,rect.top-48);
          else if(rect.left>vp.width*.65&&rect.bottom-rect.top>vp.height*.08)safe.right=Math.min(safe.right,rect.left-24);
          else if(rect.bottom<vp.height*.27&&rect.left<vp.width*.45)safe.top=Math.max(safe.top,rect.bottom+18);
        }
      }
      const key=useMeasuredUhd?JSON.stringify([b1FitKey(vp),Math.round(safe.right),Math.round(safe.top),Math.round(safe.bottom)]):b1FitKey(vp);
      const now=performance.now(),fresh=key!==b1FitKeyRef.current;
      // A full trail scan remains throttled. In QHD/UHD direct classroom, a cheap current
      // particle/vector/field envelope must not wait 250ms to escape a real dock.
      const b1State=drawState as BoundedMagneticState,b1Params=pm as BoundedMagneticParams;
      const b1Layers=readDisplayedLayers();
      const urgent=useMeasuredUhd&&!model.b1BoundsInViewport(model.b1FrameBounds(b1State,b1Params,b1Layers,false),vp,safe);
      if(fresh||urgent||now-b1FitAtRef.current>=250){
        b1FitKeyRef.current=key;b1FitAtRef.current=now;
        const bounds=model.b1FrameBounds(b1State,b1Params,b1Layers);
        if(fresh||!model.b1BoundsInViewport(bounds,vp,safe)){
          const next=model.b1FitViewport(bounds,vp,safe);
          cameraRef.current=next;viewportRef.current=next;
          if(fresh)baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    const fusionModel=p.meta.id==='stse-tokamak-magnetic-mirror'?p as unknown as FusionStagePlugin:null;
    const fusionStockStory=!!requestedStoryDeckRef.current&&requestedStoryDeckRef.current===fusionModel?.storyDecks[0];
    const fusionAutomatic=!!fusionModel&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&
       (!requestedStoryDeckRef.current||fusionStockStory)&&latestRef.current.activeFrameId==='ground'&&scrub===null;
    const fusionPoints=fusionModel&&drawState!==null?fusionModel.fusionFramePoints(drawState as TokamakMirrorState,pm as TokamakMirrorParams,readDisplayedLayers()):null;
    if(fusionAutomatic&&fusionModel&&fusionPoints){
      const cur=latestRef.current,vp=viewportRef.current;
      const safe=fusionModel.fusionLessonSafeRect(vp.width,vp.height,cur.presentationMode,!cur.oscilloscopeCollapsed);
      for(const o of intersectingLaneObstacles(vp.width,vp.height,readMeasuredObstacles())){
        if(o.role==='dock'&&o.rect.top>vp.height*.4)safe.bottom=Math.min(safe.bottom,o.rect.top-12);
      }
      const key=JSON.stringify([b1FitKey(vp),safe]),fresh=key!==b1FitKeyRef.current;
      b1FitKeyRef.current=key;
      if(fresh||!fusionModel.fusionScreenFits(fusionModel.fusionFlatScreenBounds(fusionPoints,vp),safe)){
        const next=fusionModel.fitFusionFlatViewport(fusionPoints,vp,safe);
        cameraRef.current=next;viewportRef.current=next;
        if(fresh)baseScaleRef.current=next.scale;
        setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
      }
    }
    const chaseDeck=p.meta.id==='mech-kinematics-chase'?requestedStoryDeckRef.current:null;
    const chaseBeat=chaseDeck&&chaseDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const chaseStockStory=chaseDeck?.id==='mech-kinematics-chase:presets'&&chaseBeat?.id==='catchup-acceleration'&&
      chaseBeat.simAction==='reset-pause'&&!chaseBeat.camera&&pm.scenario==='accelerate-chase'&&
      pm.vA0===0&&pm.aA===2&&pm.reactionTime===0&&pm.xB0===16&&pm.vB0===8&&pm.aB===0&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const chaseBothLockCaption=chaseDeck?.id==='mech-kinematics-chase:presets'&&chaseBeat?.id==='both-braking-lock'&&
      chaseBeat.simAction==='reset-pause'&&!chaseBeat.camera&&pm.scenario==='two-stage-overtake'&&
      pm.vA0===24&&pm.aA===-6&&pm.reactionTime===0.5&&pm.xB0===35&&pm.vB0===14&&pm.aB===-4&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const previousChaseStory=chaseStockStoryCameraRef.current;
    if(previousChaseStory&&(!chaseStockStory||cameraRef.current!==previousChaseStory.applied)){
      chaseStockStoryCameraRef.current=null;
      if(p.meta.id==='mech-kinematics-chase'&&cameraRef.current===previousChaseStory.applied&&
         !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=previousChaseStory.original;baseScaleRef.current=previousChaseStory.zoomBase;
        viewportRef.current={...viewportRef.current,...previousChaseStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*previousChaseStory.original.scale/Math.max(1e-6,previousChaseStory.zoomBase)));
      }
    }
    const chaseAutomatic=p.meta.id==='mech-kinematics-chase'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||chaseStockStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(chaseAutomatic&&drawState!==null){
      const model=p as unknown as ChaseStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const state=drawState as KinematicsChaseState,params=pm as KinematicsChaseParams;
      const key=JSON.stringify([v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,cur.resetNonce,chaseStockStory]);
      const fresh=chaseSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const docked=cur.presentationMode&&panelNode?.dataset.layout==='docked';
        const panelOn=cur.presentationMode||cur.rightSidebarOpen;
        const right=docked?v.width-12:panelOn?(panel&&panel.width>0?panel.left-box.left-10:v.width-(cur.presentationMode?Math.min(320,v.width*.38)+24:284)-10):undefined;
        const directBottom=docked?v.height-20:cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-12:v.height-(cur.presentationMode?100:170)):v.height-76;
        const hud=chaseStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const title=chaseStockStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        const bottom=chaseStockStory?Math.min(directBottom,v.height-14,hud?.height?hud.top-box.top-14:v.height-14):directBottom;
        const top=chaseStockStory?Math.max(90,title?.height?title.bottom-box.top+5:90):docked?20:cur.presentationMode?90:20;
        chaseSafeRef.current={key,safe:model.chaseSafeRect(v.width,v.height,{right,bottom,top})};
      }
      const safe=chaseSafeRef.current!.safe;
      if(fresh||!model.chaseBoundsInViewport(state,params,v,safe)){
        // Fit one exact physical envelope through the demonstrated post-encounter interval.
        const planned=chaseStockStory&&state.t<11.4?stepKinematicsChase(createChaseInitialState(params),params,11.4).nextState:state;
        const next=model.chaseFitViewport(planned,params,v,safe);
        if(next){
          if(chaseStockStory){const owner=chaseStockStoryCameraRef.current;chaseStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;
          if(fresh)baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    const cradleDeck=p.meta.id==='builder-mechanics-lab'?requestedStoryDeckRef.current:null;
    const cradleBeat=cradleDeck&&cradleDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const cradleWideStory=!!cradleDeck&&cradleDeck.id==='builder-mechanics-lab:presets'&&
      cradleBeat?.id==='newtons-cradle-chain'&&cradleBeat.simAction==='reset-pause'&&!cradleBeat.camera&&
      pm.scenario==='newtons-cradle'&&pm.restitution===1&&pm.friction===0&&pm.gravity===9.8&&
      viewportRef.current.width>=1400&&viewportRef.current.height>=800&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const oldCradleStory=cradleStockStoryCameraRef.current;
    if(oldCradleStory&&(!cradleWideStory||cameraRef.current!==oldCradleStory.applied)){
      cradleStockStoryCameraRef.current=null;
      if(p.meta.id==='builder-mechanics-lab'&&cameraRef.current===oldCradleStory.applied&&
        !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldCradleStory.original;baseScaleRef.current=oldCradleStory.zoomBase;
        viewportRef.current={...viewportRef.current,...oldCradleStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*oldCradleStory.original.scale/Math.max(1e-6,oldCradleStory.zoomBase)));
      }
    }
    const cradleAutomatic=p.meta.id==='builder-mechanics-lab'&&(pm.scenario==='newtons-cradle'||pm.scenario==='elastic-collision')&&
      !userTransformedViewRef.current&&(!requestedStoryDeckRef.current||cradleWideStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(cradleAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current;
      const bodies=(drawState as SandboxState).bodies;
      const key=JSON.stringify([pm.scenario,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,cur.resetNonce,cradleWideStory]);
      const fresh=cradleSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const docked=cur.presentationMode&&panelNode?.dataset.layout==='docked';
        const fallbackRight=v.width-(cur.presentationMode?Math.min(320,v.width*.38)+24:284)-16;
        const fallbackBottom=v.height-(cur.presentationMode?100:180);
        const right=docked?v.width-28:cur.presentationMode||cur.rightSidebarOpen?Math.min(fallbackRight,panel&&panel.width>0?panel.left-box.left-16:fallbackRight):v.width-26;
        const baselineBottom=docked?v.height-24:cur.presentationMode||!cur.oscilloscopeCollapsed?Math.min(fallbackBottom,dock&&dock.height>0?dock.top-box.top-14:fallbackBottom):v.height-76;
        const hud=cradleWideStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const title=cradleWideStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        const bottom=cradleWideStory?Math.min(baselineBottom,v.height-16,hud?.height?hud.top-box.top-16:v.height-16):baselineBottom;
        const top=cradleWideStory?Math.max(90,title?.height?title.bottom-box.top+1:90):docked?28:cur.presentationMode?90:28;
        const safe={left:28,right,top,bottom};
        const fixed=pm.scenario==='elastic-collision'?fitB4CollisionCompactCamera(bodies,v,safe,docked):null;
        cradleSafeRef.current={key,safe,collisionFixed:fixed!==null};
        if(fixed){
          cameraRef.current=fixed;viewportRef.current=fixed;
          baseScaleRef.current=fixed.scale;
          setOverlayViewport(fixed);setZoomPercent(100);
        }
      }
      const framing=cradleSafeRef.current!;
      const safe=framing.safe;
      if(framing.collisionFixed&&!b4CollisionMassesFit(bodies,viewportRef.current,safe))framing.collisionFixed=false;
      if(!framing.collisionFixed){
        const live=viewportRef.current;
        ctx.save();
        const labelPx=pm.scenario==='newtons-cradle'?cradleVelocityFontPx(live.width,live.height):13;
        ctx.font=`bold ${labelPx}px system-ui, sans-serif`;
        const halfWidth=Math.max(0,...bodies.filter(b=>b.dynamic).map(b=>ctx.measureText(b.label+' vₓ='+b.vx.toFixed(2)+' m/s').width/2));
        ctx.restore();
        if((cradleWideStory&&fresh)||!cradleBodiesFit(bodies,live,safe,halfWidth)){
          const next=fitCradleCamera(bodies,live,safe,halfWidth,cradleWideStory?{left:-5.35,right:6.7,bottom:-2.2}:undefined);
          if(next){
            if(cradleWideStory){const owner=cradleStockStoryCameraRef.current;cradleStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
            cameraRef.current=next;viewportRef.current=next;
            if(fresh)baseScaleRef.current=next.scale;
            setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
          }
        }
      }
    }

    // Stock compare beats lack authored camera keys. The Story HUD consumes
    // real Canvas height; re-use the same full pendulum envelope in its lane.
    const m11Deck = p.meta.id === 'mech-shm-resonance' ? requestedStoryDeckRef.current : undefined;
    const m11Beat = m11Deck && m11Deck === storyOwnerRef.current ? storyRunnerRef.current?.getCurrentBeat() : null;
    const m11DampedStory=m11Beat?.id==='damped-phase-spiral'&&m11Deck?.id===M11_STOCK_STORY&&
      m11Beat.simAction==='reset-pause'&&!m11Beat.camera&&isExactM11Damped(pm);
    const m11ForcedStory=m11Deck?.id===M11_STOCK_STORY&&m11Beat!=null&&
      ((m11Beat.id==='forced-resonance-peak'&&isExactM11Forced(pm))||
       (m11Beat.id==='undamped-resonance'&&isExactM11Undamped(pm)))&&
      m11Beat.simAction==='reset-pause'&&!m11Beat.camera;
    const m11StockView = m11Deck && m11Beat &&
      (m11DampedStory||m11ForcedStory||(pm.mode==='pendulum-compare'&&isM11StockComparisonBeat(m11Deck,m11Beat,p.presets)))&&
      latestRef.current.presentationMode && latestRef.current.activeFrameId === 'ground' && scrub === null &&
      !showThreeRef.current && !storyCameraTweenRef.current && !userTransformedViewRef.current &&
      (m11Beat.id !== 'zero-angle-equilibrium' || pm.initialAngleDeg === 0);
    const previousM11Story = m11StockStoryCameraRef.current;
    const applyM11StoryCamera = (camera: CameraTransform, zoomBase: number) => {
      cameraRef.current = camera;
      baseScaleRef.current = zoomBase;
      viewportRef.current = { ...viewportRef.current, ...camera };
      setOverlayViewport(viewportRef.current);
      setZoomPercent(Math.round(100*camera.scale/Math.max(1e-6, zoomBase)));
    };
    if (previousM11Story && (!m11StockView || cameraRef.current !== previousM11Story.applied)) {
      m11StockStoryCameraRef.current = null;
      // Release only our own automatic transform, never a teacher or keyframe camera.
      if (!userTransformedViewRef.current && !storyCameraTweenRef.current &&
          cameraRef.current === previousM11Story.applied && previousM11Story.applied !== previousM11Story.original) {
        applyM11StoryCamera(previousM11Story.original, previousM11Story.zoomBase);
      }
    }
    if (m11StockView && m11Beat && drawState !== null && !dragModeRef.current) {
      const v = viewportRef.current;
      const key = JSON.stringify([m11Beat.id, pm.lengthL, v.width, v.height, v.dpr, latestRef.current.resetNonce]);
      const prior = m11StockStoryCameraRef.current;
      if (prior?.key !== key) {
        const box = canvas.getBoundingClientRect();
        const shell = canvas.closest('[data-testid="app-shell"]');
        const read = (id: string) => shell?.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
        const panel = read('fullscreen-formula'), title = read('fullscreen-title');
        const controls = read('fullscreen-controls'), hud = read('story-hud');
        if (panel && title && controls && hud && box.width > 0 && box.height > 0) {
          const safe = { left: 24, top: Math.max(24, title.bottom-box.top+18),
            right: Math.min(v.width-24, panel.left-box.left-24),
            bottom: Math.min(v.height-24, controls.top-box.top-18, hud.top-box.top-18) };
          const original = prior?.original ?? cameraRef.current;
          const zoomBase = prior?.zoomBase ?? baseScaleRef.current;
          const seeded = { ...v, ...original };
          // The compact repair already fits; the wider stationary beat
          // uses the full safe fit rather than leaving a tiny but nonclipped rig.
          const forcedSplit=m11ForcedStory?fitForcedPendulumStory(seeded,Number(pm.lengthL),safe):null;
          const fit = forcedSplit?.camera ?? (m11DampedStory || m11ForcedStory
            ? fitPendulumPresentation(seeded,Number(pm.lengthL),m11ForcedStory?'forced-resonance':'damped-free',safe)?.camera ?? null
            : m11Beat.id === 'zero-angle-equilibrium' && v.height >= 800
            ? fitPendulumPresentation(seeded, Number(pm.lengthL), 'pendulum-compare', safe)?.camera ?? null
            : fitM11StockStoryViewport(seeded, Number(pm.lengthL), safe));
          const applied = fit ?? original;
          m11StockStoryCameraRef.current = { key, original, applied, zoomBase, theoryCard:forcedSplit?.theoryCard };
          if (cameraRef.current !== applied) applyM11StoryCamera(applied, fit ? fit.scale : zoomBase);
        }
      }
    }

    const pendulumLane=()=>measuredPendulumLane(viewportRef.current.width,viewportRef.current.height,readMeasuredObstacles(),latestRef.current.presentationMode);
    const pendulumAutomatic=p.meta.id==='mech-shm-resonance'&&
      !userTransformedViewRef.current&&!requestedStoryDeckRef.current&&!showThreeRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(pendulumAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current,safe=pendulumLane();
      const key=JSON.stringify(['M11-direct',pm.mode,pm.lengthL,pm.initialAngleDeg,v.width,v.height,cur.resetNonce,cur.presentationMode,
        ...[safe.left,safe.right,safe.top,safe.bottom].map(Math.round)]);
      if(key!==workbenchFitKeyRef.current){
        const fit=fitPendulumDirect(v,Number(pm.lengthL),String(pm.mode),Number(pm.initialAngleDeg),safe);
        if(fit){workbenchFitKeyRef.current=key;cameraRef.current=fit.camera;viewportRef.current=fit.camera;baseScaleRef.current=fit.camera.scale;
          setOverlayViewport(fit.camera);setZoomPercent(100);}
      }
    }
    // Stock ladder, wide wedge and dual-rope beats need a separate HUD-aware
    // lane. Authored cameras and a teacher's manual view still take precedence.
    const constrainedDeck = p.meta.id === 'mech-constrained-velocity' ? requestedStoryDeckRef.current : undefined;
    const constrainedBeat = constrainedDeck && constrainedDeck === storyOwnerRef.current ? storyRunnerRef.current?.getCurrentBeat() : null;
    // Portrait stock beats use the full-width docked diagram lane. Never override an authored camera.
    const constrainedPortraitStock = viewportRef.current.height > viewportRef.current.width &&
      constrainedBeat?.id && p.presets.some(preset => preset.id === constrainedBeat.id);
    const constrainedStockVariant =
      constrainedPortraitStock ? constrainedBeat!.id :
      constrainedBeat?.id === 'ladder-sliding-wall' && pm.mode === 'ladder-wall' &&
      Number(pm.heightOrLength) === 3 && Number(pm.initialAngleDeg) === 55 ? 'ladder' :
      constrainedBeat?.id === 'wedge-vertical-rod' && pm.mode === 'wedge-rod' &&
      Number(pm.heightOrLength) === 2 && Number(pm.initialAngleDeg) === 37 &&
      Number(pm.driveSpeed) === 2 && viewportRef.current.width >= 1600 &&
      viewportRef.current.width > viewportRef.current.height ? 'wedge' :
      constrainedBeat?.id === 'dual-rope-asymmetric' && pm.mode === 'dual-rope-pull' &&
      Number(pm.heightOrLength) === 3 && Number(pm.initialAngleDeg) === 45 &&
      Number(pm.driveSpeed) === 1.5 && Number(pm.secondarySpeedRatio) === .6 ? 'dual-rope' : null;
    const constrainedStockStory = constrainedStockVariant !== null &&
      constrainedDeck?.modelId === p.meta.id && constrainedDeck.id === 'mech-constrained-velocity:presets' &&
      latestRef.current.presentationMode && latestRef.current.activeFrameId === 'ground' &&
      !showThreeRef.current && scrub === null && !storyCameraTweenRef.current && !userTransformedViewRef.current &&
      constrainedDeck.beats.length === p.presets.length &&
      constrainedDeck.beats.every((beat, i) => beat.id === p.presets[i]?.id &&
        beat.title === p.presets[i]?.name && beat.caption === beat.title &&
        !beat.camera && beat.simAction === 'reset-pause' && beat.paramTweenMs === 0);
    const previousConstrainedStory = m03StockStoryCameraRef.current;
    const applyConstrainedStoryCamera = (camera: CameraTransform, zoomBase: number) => {
      cameraRef.current = camera;
      baseScaleRef.current = zoomBase;
      viewportRef.current = { ...viewportRef.current, ...camera };
      setOverlayViewport(viewportRef.current);
      setZoomPercent(Math.round(100*camera.scale/Math.max(1e-6, zoomBase)));
    };
    if (previousConstrainedStory && (!constrainedStockStory || cameraRef.current !== previousConstrainedStory.applied)) {
      m03StockStoryCameraRef.current = null;
      if (!userTransformedViewRef.current && !storyCameraTweenRef.current &&
          cameraRef.current === previousConstrainedStory.applied && previousConstrainedStory.applied !== previousConstrainedStory.original) {
        applyConstrainedStoryCamera(previousConstrainedStory.original, previousConstrainedStory.zoomBase);
      }
    }
    if (constrainedStockStory && drawState !== null && !dragModeRef.current) {
      const v=viewportRef.current, box=canvas.getBoundingClientRect(), shell=canvas.closest('[data-testid="app-shell"]');
      const read=(id:string)=>shell?.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
      const title=read('fullscreen-title'), panel=read('fullscreen-formula'), controls=read('fullscreen-controls'), hud=read('story-hud');
      if(title&&panel&&controls&&hud&&box.width>0&&box.height>0){
        const portraitDocked=panel.top>=box.bottom-2;
        const safe={left:28,top:Math.max(24,title.bottom-box.top+18),
          right:portraitDocked?v.width-28:Math.min(v.width-28,panel.left-box.left-20),
          bottom:Math.min(v.height-22,controls.top-box.top-16,hud.top-box.top-16)};
        const key=JSON.stringify([constrainedStockVariant,v.width,v.height,v.dpr,...Object.values(safe).map(Math.round)]);
        const prior=m03StockStoryCameraRef.current;
        if(prior?.key!==key){
          const original=prior?.original??cameraRef.current,zoomBase=prior?.zoomBase??baseScaleRef.current;
          const model=p as unknown as ConstrainedStagePlugin;
          const fit=model.fitConstrainedViewport(pm as ConstrainedVelocityParams,{...v,...original},safe);
          if(fit){
            m03StockStoryCameraRef.current={key,original,applied:fit,zoomBase};
            applyConstrainedStoryCamera(fit,fit.scale);
          }
        }
      }
    }
    const constrainedAutomatic=p.meta.id==='mech-constrained-velocity'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(constrainedAutomatic&&drawState!==null){
      const model=p as unknown as ConstrainedStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const box=canvas.getBoundingClientRect();
      const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
      const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const portraitDocked=cur.presentationMode&&panel&&panel.top>=box.bottom-2;
      const right=portraitDocked?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
      const bottom=portraitDocked?v.height-24:cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
      const safe={left:30,right,top:portraitDocked?24:cur.presentationMode?90:28,bottom};
      const key=JSON.stringify([pm.mode,pm.heightOrLength,pm.initialAngleDeg,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,...(cur.presentationMode&&v.width<v.height?Object.values(safe).map(Math.round):[])]);
      if(key!==constrainedFitKeyRef.current){
        const next=model.fitConstrainedViewport(pm as ConstrainedVelocityParams,v,safe);
        if(next){constrainedFitKeyRef.current=key;cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(100);}
      }
    }
    // Only generated, camera-free preset beats opt into M04 automatic framing.
    // An authored Story camera or a teacher's manual camera always wins.
    const projectileDeck=p.meta.id==='mech-projectile-coupling'?requestedStoryDeckRef.current:undefined;
    const projectileBeat=projectileDeck&&projectileDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const projectileStockStory=Boolean(projectileDeck&&projectileBeat&&curPresentationStock());
    function curPresentationStock(){
      return !!projectileDeck&&!!projectileBeat&&latestRef.current.presentationMode&&
        projectileDeck.id==='mech-projectile-coupling:presets'&&projectileDeck.modelId===p.meta.id&&
        projectileDeck.beats.length===p.presets.length&&projectileDeck.beats.every((item,i)=>
          item.id===p.presets[i]?.id&&item.title===p.presets[i]?.name&&item.caption===item.title&&
          !item.camera&&item.simAction==='reset-pause'&&item.paramTweenMs===0);
    }
    const projectileAutomatic=p.meta.id==='mech-projectile-coupling'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||projectileStockStory)&&!storyCameraTweenRef.current&&
      latestRef.current.activeFrameId==='ground'&&!dragModeRef.current&&scrub===null;
    if(projectileAutomatic&&drawState!==null){
      const model=p as unknown as ProjectileStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as ProjectileCouplingParams,ss=drawState as ProjectileCouplingState;
      const box=canvas.getBoundingClientRect();
      const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
      const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const title=projectileStockStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():undefined;
      const hud=projectileStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():undefined;
      const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?(projectileStockStory?Math.min(v.width-26,panel.left-box.left-16):panel.left-box.left-16):v.width-300):v.width-26;
      const bottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?(projectileStockStory?Math.min(v.height-18,dock.top-box.top-14):dock.top-box.top-14):v.height-180):v.height-76;
      const safe=projectileStockStory?{left:30,right,top:Math.max(28,title?title.bottom-box.top+16:90),bottom:Math.min(bottom,hud?hud.top-box.top-14:v.height-18)}:actualLane();
      // Quantized overlay geometry catches HUD reflow after beat changes without
      // jittering the camera for subpixel font/layout changes.
      const key=JSON.stringify([pp.mode,pp.v0,pp.inclineDeg,pp.troughRadius,pp.launchAngleDeg,pp.dragCoeff,pp.mass,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,projectileStockStory?projectileBeat?.id:null,...([safe.left,safe.top,safe.right,safe.bottom].map(Math.round))]);
      const fresh=projectileSafeRef.current?.key!==key;
      if(fresh)projectileSafeRef.current={key,safe};
      const lane=projectileSafeRef.current!.safe;
      if(fresh||!model.projectileBoundsFit(pp,ss,v,lane)){
        const next=model.fitProjectileViewport(pp,ss,v,lane);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));}
      }
    }
    const inductionStoryAutomatic=Boolean(requestedStoryDeckRef.current&&inductionStoryFollowRef.current);
    const inductionAutomatic=p.meta.id==='em-induction-double-rod'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||inductionStoryAutomatic)&&!storyCameraTweenRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(inductionAutomatic&&drawState!==null){
      const model=p as unknown as InductionStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as InductionParams,ss=drawState as InductionState;
      const hudTop=inductionStoryAutomatic?readInductionStoryHudTop():null;
      inductionStoryHudTopRef.current=hudTop;
      // Direct portrait presentation has its own docked formula lane. The canvas
      // already excludes it and the reserved title; do not subtract them twice.
      const portraitDirect=cur.presentationMode&&!requestedStoryDeckRef.current&&window.matchMedia('(orientation: portrait)').matches&&
        document.querySelector('[data-testid="fullscreen-formula"]')?.getAttribute('data-layout')==='docked';
      const key=JSON.stringify([cur.resetNonce,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,hudTop,portraitDirect]);
      const fresh=inductionSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=panelNode?.dataset.layout==='docked'?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const controlBottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        const bottom=hudTop===null?controlBottom:Math.min(controlBottom,hudTop-14);
        inductionSafeRef.current={key,safe:portraitDirect
          ?{left:30,right:v.width-26,top:28,bottom:Math.min(v.height-28,bottom)}
          :{left:30,right,top:cur.presentationMode?90:28,bottom}};
      }
      const safe=inductionSafeRef.current!.safe;
      // The legacy opening camera reserves 320px for a desktop inspector.
      // A narrow workbench must instead start from the measured unobscured
      // lane, once per layout change. Keep manual/story/presentation cameras
      // and the desktop gold framing on the existing path.
      const referenceReframe=fresh&&!cur.presentationMode&&!requestedStoryDeckRef.current&&
        v.width>=900&&v.height>=360&&pp.rodMode==='single'&&pp.circuitLoad==='battery';
      const narrowReframe=fresh&&safe.right-safe.left<600&&!cur.presentationMode&&!requestedStoryDeckRef.current;
      let candidate=v;
      const portraitReframe=fresh&&portraitDirect;
      if(narrowReframe||referenceReframe||portraitReframe){
        // The reference requires the genuine connected apparatus to use its
        // lane. Fit a generous seed with the existing isotropic bounds solver.
        // Do not distort rail width, hide the load, or change physical x/y.
        const seed={...v,scale:referenceReframe||portraitReframe?3.4:1.5};
        const bounds=model.inductionScreenBounds(ss,pp,seed,safe);
        candidate={...seed,offsetX:seed.offsetX+(safe.left+safe.right-bounds.left-bounds.right)/2,
          offsetY:seed.offsetY+(safe.top+safe.bottom-bounds.top-bounds.bottom)/2};
      }
      if(narrowReframe||referenceReframe||portraitReframe||!model.inductionBoundsFit(ss,pp,v,safe)){
        // Do not abruptly re-center an untouched, already running stock lesson
        // when only one edge reaches the lane. Manual, authored and fresh
        // layout camera ownership retain their existing behavior.
        const passiveUnequal=pp.rodMode==='double'&&pp.circuitLoad==='resistor'&&
          pp.railWidth===1.2&&pp.railWidth2===.6&&pp.magneticB===1.5&&pp.mass1===2&&pp.mass2===1&&
          pp.resistorR===1.5&&pp.rodResistance1===.5&&pp.rodResistance2===.5&&pp.externalForce===0&&
          pp.frictionMu===0&&pp.inclineDeg===0&&pp.v1Initial===4&&pp.v2Initial===0;
        const edgeFollow=!fresh&&!inductionStoryAutomatic&&ss.t>0&&(passiveUnequal||isStockConstantForceTwoRod(pp));
        let next=model.fitInductionViewport(ss,pp,candidate,safe,edgeFollow);
        if(next&&referenceReframe){
          // Match the upper apparatus lane as closely as the complete,
          // connected battery circuit and its real annotations permit.
          const bounds=model.inductionScreenBounds(ss,pp,next,safe);
          const rise=Math.max(0,Math.min(v.height*.03,bounds.top-safe.top-10));
          const raised={...next,offsetY:next.offsetY-rise};
          if(model.inductionBoundsFit(ss,pp,raised,safe))next=raised;
        }
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));}
      }
    }
    // M05 generated preset Story has no authored camera. Keep the physical
    // moving apparatus in the measured safe lane; never take over a teacher
    // camera, custom authored deck, or a non-ground reference frame.
    const contactDeck=p.meta.id==='mech-block-conveyor'?requestedStoryDeckRef.current:undefined;
    const contactBeat=contactDeck&&contactDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const contactStockStory=Boolean(contactDeck&&contactBeat&&latestRef.current.presentationMode&&
      contactDeck.id==='mech-block-conveyor:presets'&&contactDeck.modelId===p.meta.id&&
      contactDeck.beats.length===p.presets.length&&contactDeck.beats.every((item,i)=>
        item.id===p.presets[i]?.id&&item.title===p.presets[i]?.name&&item.caption===item.title&&
        !item.camera&&item.simAction==='reset-pause'&&item.paramTweenMs===0));
    const contactAutomatic=p.meta.id==='mech-block-conveyor'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||contactStockStory)&&!storyCameraTweenRef.current&&
      latestRef.current.activeFrameId==='ground'&&!dragModeRef.current&&(!contactStockStory||scrub===null);
    if(contactAutomatic&&drawState!==null){
      const model=p as unknown as ContactStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as BlockConveyorParams,ss=drawState as BlockConveyorState;
      const baseKey=JSON.stringify([cur.resetNonce,pp.systemMode,pp.carrierLengthM,pp.inclineDeg,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,contactStockStory?contactBeat?.id:null]);
      let key=baseKey;
      let safe=contactSafeRef.current?.safe;
      if(contactStockStory||contactSafeRef.current?.key!==baseKey||!safe){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const bottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        if(contactStockStory){
          const title=document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect();
          const hud=document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect();
          safe={left:30,right:Math.min(right,v.width-26),top:Math.max(28,title?title.bottom-box.top+16:90),bottom:Math.min(bottom,hud?hud.top-box.top-14:v.height-18)};
          key=JSON.stringify([baseKey,Math.round(safe.right),Math.round(safe.top),Math.round(safe.bottom)]);
        }else safe={left:30,right,top:cur.presentationMode?90:28,bottom};
      }
      if(!safe)throw new Error('M05 camera safe lane unavailable');
      const fresh=contactSafeRef.current?.key!==key;
      if(fresh)contactSafeRef.current={key,safe};
      // Retain the explicitly qualified built-in story camera and compact
      // layout. In reference-sized direct views remove only unused padding.
      const tightHorizontal=!contactDeck&&v.width>=900&&v.height>=360;
      if(fresh||!model.contactBoundsFit(ss,pp,v,safe,tightHorizontal)){
        const next=model.fitContactViewport(ss,pp,v,safe,!fresh,tightHorizontal);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;
          // Native Canvas and pointer handlers read viewportRef. Only a visible ruler
          // needs React overlay updates during the continuous pan.
          if(fresh||cur.measureTool!=='none')setOverlayViewport(next);
          if(fresh||next.scale!==v.scale)setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));
        }
      }
    }
    // Only the exact built-in M06 threshold deck uses responsive auto-fit.
    // User-authored/lesson decks and their explicit camera commands retain ownership.
    const verticalDeck=p.meta.id==='mech-vertical-circular'?requestedStoryDeckRef.current:undefined;
    const verticalBeat=verticalDeck&&verticalDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const verticalBuiltinStory=Boolean(verticalDeck&&verticalBeat&&!verticalBeat.camera&&latestRef.current.presentationMode&&
      verticalDeck.id==='m06-loop-threshold'&&isSimulationPluginV3(p)&&p.storyDecks?.some(deck=>deck===verticalDeck));
    const verticalAutomatic=p.meta.id==='mech-vertical-circular'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||verticalBuiltinStory)&&!storyCameraTweenRef.current&&
      latestRef.current.activeFrameId==='ground'&&!dragModeRef.current&&(!verticalBuiltinStory||scrub===null);
    if(verticalAutomatic&&drawState!==null){
      const model=p as unknown as VerticalStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as VerticalCircularParams,ss=drawState as VerticalCircularState;
      const baseKey=JSON.stringify([cur.resetNonce,pp.trackMode,pp.radius,pp.vLaunch,pp.startAngleDeg,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,verticalBuiltinStory?verticalBeat?.id:null]);
      let key=baseKey;
      let safe=verticalSafeRef.current?.safe;
      if(verticalBuiltinStory||verticalSafeRef.current?.key!==baseKey||!safe){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const bottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        if(verticalBuiltinStory){
          const title=document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect();
          const hud=document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect();
          safe={left:30,right:Math.min(right,v.width-26),top:Math.max(28,title?title.bottom-box.top+16:90),bottom:Math.min(bottom,hud?hud.top-box.top-14:v.height-18)};
          key=JSON.stringify([baseKey,Math.round(safe.right),Math.round(safe.top),Math.round(safe.bottom)]);
        }else safe=actualLane();
      }
      if(safe){
        const fresh=verticalSafeRef.current?.key!==key;
        if(fresh)verticalSafeRef.current={key,safe};
        if(fresh||!model.verticalBoundsFit(ss,pp,v,safe)){
          const next=model.fitVerticalViewport(ss,pp,v,safe,!fresh);
          if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;
            if(fresh||cur.measureTool!=='none')setOverlayViewport(next);
            const percent=Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100);
            if(fresh||percent!==Math.round(v.scale/Math.max(1e-6,baseScaleRef.current)*100))setZoomPercent(percent);
          }
        }
      }
    }
    const turntableAutomatic=p.meta.id==='mech-conical-turntable'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(turntableAutomatic&&drawState!==null){
      const model=p as unknown as TurntableStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as ConicalTurntableParams,ss=drawState as ConicalTurntableState;
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.radiusA,pp.radiusB,pp.pendulumLength,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=turntableSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const bottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        turntableSafeRef.current={key,safe:{left:30,right,top:cur.presentationMode?90:28,bottom}};
      }
      const safe=turntableSafeRef.current!.safe;
      if(fresh||!model.turntableBoundsFit(ss,pp,v,safe)){
        const next=model.fitTurntableViewport(ss,pp,v,safe);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));}
      }
    }
    const springDeck=p.meta.id==='mech-spring-separation'?requestedStoryDeckRef.current:null;
    const springBeat=springDeck&&springDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const stockHorizontalSpring=p.meta.id==='mech-spring-separation'&&pm.mass1===1&&pm.mass2===2&&
      pm.springK===30&&pm.inclineDeg===0&&pm.initialComp===1&&pm.externalForce===0;
    const springHorizontalStory=stockHorizontalSpring&&!!springDeck&&springDeck.id==='mech-spring-separation:presets'&&
      springBeat?.id==='horizontal-natural-length-sep'&&springBeat.simAction==='reset-pause'&&!springBeat.camera&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&
      !userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const springInclineStory=p.meta.id==='mech-spring-separation'&&pm.mass1===1&&pm.mass2===2&&pm.springK===40&&
      pm.inclineDeg===30&&pm.initialComp===1.2&&pm.externalForce===0&&
      springDeck?.id==='mech-spring-separation:presets'&&springBeat?.id==='incline-spring-sep'&&
      springBeat.simAction==='reset-pause'&&!springBeat.camera&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const exactRecontact=p.meta.id==='mech-spring-separation'&&pm.mass1===1&&pm.mass2===2&&pm.springK===30&&
      pm.inclineDeg===30&&pm.initialComp===1.2&&pm.externalForce===0;
    const springRecontactStory=exactRecontact&&springDeck?.id==='mech-spring-separation:presets'&&springBeat?.id==='spring-recontact'&&
      springBeat.simAction==='reset-pause'&&!springBeat.camera&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const exactEarlySeparation=p.meta.id==='mech-spring-separation'&&pm.mass1===1&&pm.mass2===2&&pm.springK===30&&
      pm.inclineDeg===0&&pm.initialComp===1&&pm.externalForce===12;
    const springEarlyStory=exactEarlySeparation&&springDeck?.id==='mech-spring-separation:presets'&&springBeat?.id==='external-pull-early-sep'&&
      springBeat.simAction==='reset-pause'&&!springBeat.camera&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const exactTangentSpring=p.meta.id==='mech-spring-separation'&&pm.mass1===1&&pm.mass2===2&&pm.springK===30&&
      pm.inclineDeg===30&&pm.initialComp===.98&&pm.externalForce===0;
    const springTangentStory=exactTangentSpring&&springDeck?.id==='mech-spring-separation:presets'&&springBeat?.id==='spring-zero-tangent'&&
      springBeat.simAction==='reset-pause'&&!springBeat.camera&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const exactImmediateRelease=p.meta.id==='mech-spring-separation'&&pm.mass1===1&&pm.mass2===2&&pm.springK===30&&
      pm.inclineDeg===30&&pm.initialComp===.4&&pm.externalForce===30;
    const springImmediateStory=exactImmediateRelease&&springDeck?.id==='mech-spring-separation:presets'&&springBeat?.id==='spring-initial-release'&&
      springBeat.simAction==='reset-pause'&&!springBeat.camera&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const springNamedStory=springHorizontalStory||springInclineStory||springRecontactStory||springEarlyStory||springTangentStory||springImmediateStory;
    const oldSpringStory=springStockStoryCameraRef.current;
    if(oldSpringStory&&(!springNamedStory||cameraRef.current!==oldSpringStory.applied)){
      springStockStoryCameraRef.current=null;
      if(p.meta.id==='mech-spring-separation'&&cameraRef.current===oldSpringStory.applied&&
          !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldSpringStory.original;baseScaleRef.current=oldSpringStory.zoomBase;
        viewportRef.current={...viewportRef.current,...oldSpringStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*oldSpringStory.original.scale/Math.max(1e-6,oldSpringStory.zoomBase)));
      }
    }
    const springAutomatic=p.meta.id==='mech-spring-separation'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||springNamedStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(springAutomatic&&drawState!==null){
      const model=p as unknown as SpringStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as SpringSepParams,ss=drawState as SpringSepState;
      const key=JSON.stringify([cur.resetNonce,pp.mass1,pp.mass2,pp.springK,pp.inclineDeg,pp.initialComp,pp.externalForce,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,springNamedStory,springInclineStory,springRecontactStory,springEarlyStory,springTangentStory,springImmediateStory]);
      const fresh=springSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const docked=cur.presentationMode&&panelNode?.dataset.layout==='docked';
        const right=docked?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const directBottom=docked?v.height-28:cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        const hud=springNamedStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const title=springNamedStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        const bottom=springNamedStory?Math.min(directBottom,v.height-16,hud?.height?hud.top-box.top-16:v.height-16):directBottom;
        const top=title?.height?Math.max(90,title.bottom-box.top+1):docked?28:cur.presentationMode?90:28;
        springSafeRef.current={key,safe:{left:30,right,top,bottom}};
      }
      const safe=springSafeRef.current!.safe;
      if(fresh||(springEarlyStory||springImmediateStory)&&ss.t>=1.10||!model.springBoundsFit(ss,pp,v,safe)){
        // Reserve the proven educational interval through 1.73 s, not
        // an invented terminal position of the indefinitely coasting block.
        // An authored stock story reserves its complete finite lesson interval.
        // Direct presentation instead starts centered on the real apparatus;
        // as the physical gap grows the existing bounds guard refits the view.
        // Do not reserve future empty space at t=0 on the reference desktop.
        const referenceDirect=!springDeck&&v.width>=900&&v.height>=360;
        const plannedHorizon=stockHorizontalSpring&&cur.presentationMode&&(springHorizontalStory||(!springDeck&&!referenceDirect));
        const finiteStory=springInclineStory||springRecontactStory;
        const next=springImmediateStory?fitImmediateReleaseStory(ss,pp,v,safe):springTangentStory?(fresh?fitTangentSpringStory(pp,v,safe):null):springEarlyStory?fitEarlySeparationStory(ss,pp,v,safe):finiteStory&&fresh?fitInclineSpringStory(pp,v,safe):finiteStory?null:model.fitSpringViewport(ss,pp,v,safe,plannedHorizon?5.35:undefined);
        if(next){
          if(springNamedStory){const owner=springStockStoryCameraRef.current;springStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));}
      }
    }
    const collisionAutomatic=p.meta.id==='mech-collision-recoil'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(collisionAutomatic&&drawState!==null){
      const model=p as unknown as CollisionStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as CollisionRecoilParams,ss=drawState as CollisionRecoilState;
      // The portrait formula is a bottom-docked sibling, not a full-height
      // side inspector. A one-pixel boundary intersection must not destroy
      // the entire usable width. Re-read the actual lane when its geometry
      // changes, including lazy formula sizing and fullscreen transitions.
      const measuredSafe=cur.presentationMode&&v.width<=500
        ?measuredInductionPortraitLane(v.width,v.height,readMeasuredObstacles()):actualLane();
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.mass1,pp.mass2,pp.radius1,pp.radius2,pp.impactParamB,pp.blockLength,pp.v10,pp.v20,pp.restitutionE,pp.dragForceF,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,measuredSafe]);
      const fresh=collisionSafeRef.current?.key!==key;
      if(fresh){
        collisionSafeRef.current={key,safe:measuredSafe};
      }
      const safe=collisionSafeRef.current!.safe;
      if(fresh||!model.collisionBoundsFit(ss,pp,v,safe)){
        const next=model.fitCollisionViewport(ss,pp,v,safe);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));}
      }
    }
    const rollingAutomatic=p.meta.id==='comp-rigid-rolling-slip'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(rollingAutomatic&&drawState!==null){
      const model=p as unknown as RollingStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as RigidRollingParams;
      const key=JSON.stringify([cur.resetNonce,pp.scenario,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      if(rollingFitKeyRef.current!==key){
        const next=model.fitRollingViewport(pp,v,actualLane());
        if(next){rollingFitKeyRef.current=key;cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(100);}
      }
    }
    // Only the generated portrait lessons may borrow the measured model fit.
    // Authored cameras, manual takeover, replay and non-ground frames remain teacher-owned.
    const p04View=viewportRef.current;
    const p04IsAdvanced=p.meta.id==='comp-chaos-normal-coriolis';
    const p04IsRelativity=p.meta.id==='comp-relativity-quantum-tunneling';
    const p04Deck=p04IsAdvanced||p04IsRelativity?requestedStoryDeckRef.current:null;
    const p04Beat=p04Deck&&p04Deck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const p04Stock=!!p04Beat&&p04Deck?.modelId===p.meta.id&&p04Deck.id===p.meta.id+':presets'&&
      p04Deck.beats.length===p.presets.length&&p04Deck.beats.every((beat,i)=>beat.id===p.presets[i]?.id&&
        beat.title===p.presets[i]?.name&&beat.caption===beat.title&&!beat.camera&&beat.simAction==='reset-pause'&&beat.paramTweenMs===0)&&
      latestRef.current.presentationMode&&p04View.width>0&&p04View.height>0&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&
      !storyCameraTweenRef.current&&scrub===null&&!dragModeRef.current;
    const p04Prior=p04StockStoryCameraRef.current;
    if(p04Prior&&(!p04Stock||p04Prior.model!==p.meta.id||cameraRef.current!==p04Prior.applied)){
      p04StockStoryCameraRef.current=null;
      if(p04Prior.model===p.meta.id&&cameraRef.current===p04Prior.applied&&
          !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=p04Prior.original;baseScaleRef.current=p04Prior.zoomBase;
        viewportRef.current={...viewportRef.current,...p04Prior.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*p04Prior.original.scale/Math.max(1e-6,p04Prior.zoomBase)));
      }
    }
    if(p04Stock&&drawState!==null){
      const v=viewportRef.current,box=canvas.getBoundingClientRect(),obstacles=readMeasuredObstacles();
      const hud=canvas.ownerDocument.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect();
      if(hud&&hud.width>0&&hud.height>0)obstacles.push({role:'dock',rect:{
        left:hud.left-box.left,right:hud.right-box.left,top:hud.top-box.top,bottom:hud.bottom-box.top
      }});
      const corrected=obstacles.map(o=>o.role==='panel'&&o.docked&&o.rect.top>=v.height*.5&&
        o.rect.right-o.rect.left>=v.width*.5?{...o,role:'dock' as const}:o);
      const safe=measuredFiniteDiagramLane(v.width,v.height,corrected,true);
      const key=JSON.stringify([p04Beat?.id,latestRef.current.resetNonce,pm.mode,pm.l1M,pm.l2M,v.width,v.height,v.dpr,safe]);
      if(p04StockStoryCameraRef.current?.key!==key){
        const next=p04IsAdvanced
          ?(p as unknown as AdvancedStagePlugin).fitAdvancedViewport(drawState as ChaosNormalCoriolisState,pm as ChaosNormalCoriolisParams,v,safe)
          :(p as unknown as RelativityStagePlugin).fitRelativityViewport(pm as RelativityQuantumParams,v,safe);
        if(next){
          const prior=p04StockStoryCameraRef.current;
          p04StockStoryCameraRef.current={model:p.meta.id,key,original:prior?.original??cameraRef.current,applied:next,zoomBase:prior?.zoomBase??baseScaleRef.current};
          cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(100);
        }
      }
    }
    const advancedAutomatic=p.meta.id==='comp-chaos-normal-coriolis'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&!dragModeRef.current;
    if(advancedAutomatic&&drawState!==null){
      const model=p as unknown as AdvancedStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as ChaosNormalCoriolisParams,ss=drawState as ChaosNormalCoriolisState;
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.l1M,pp.l2M,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=advancedSafeRef.current?.key!==key;
      if(fresh)advancedSafeRef.current={key,safe:actualLane()};
      const safe=advancedSafeRef.current!.safe,b=model.advancedViewBounds(ss,pp,v);
      if(fresh||b.left<safe.left-.5||b.right>safe.right+.5||b.top<safe.top-.5||b.bottom>safe.bottom+.5){
        const next=model.fitAdvancedViewport(ss,pp,v,safe);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100));}
      }
    }
    const relativityAutomatic=p.meta.id==='comp-relativity-quantum-tunneling'&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current&&!dragModeRef.current;
    if(relativityAutomatic&&drawState!==null){
      const model=p as unknown as RelativityStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as RelativityQuantumParams;
      const key=JSON.stringify([cur.resetNonce,pp.mode,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      if(relativityFitKeyRef.current!==key){
        const next=model.fitRelativityViewport(pp,v,relativityLane());
        if(next){relativityFitKeyRef.current=key;cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(100);}
      }
    }
    const capDeck=p.meta.id==='em-capacitor-millikan'?requestedStoryDeckRef.current:null;
    const capBeat=capDeck&&capDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const capDistanceStockStory=!!capDeck&&capDeck.id==='em-capacitor-millikan:presets'&&
      ((capBeat?.id==='open-switch-distance-invariant'&&pm.switchMode==='open-const-q')||
       (capBeat?.id==='closed-switch-const-u'&&pm.switchMode==='closed-const-u'&&pm.groundMode==='bottom'))&&
      capBeat.simAction==='reset-pause'&&!capBeat.camera&&
      pm.oilDropEnabled===false&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    // Only the six remaining generated stock beats may borrow the automatic fit.
    // Explicit authored cameras, manual transforms and non-ground frames retain ownership.
    const capGeneratedStockStory=capDistanceStockStory||(
      !!capDeck&&capDeck.id==='em-capacitor-millikan:presets'&&!!capBeat&&
      ['millikan-oil-drop-balance','top-plate-grounded-potential','millikan-free-fall','millikan-rise-contact','capacitor-reversed-polarity','capacitor-reference-double-gap'].includes(capBeat.id)&&
      capBeat.simAction==='reset-pause'&&!capBeat.camera&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null);
    const oldCapStory=capDistanceStockStoryCameraRef.current;
    if(oldCapStory&&(!capGeneratedStockStory||cameraRef.current!==oldCapStory.applied)){
      capDistanceStockStoryCameraRef.current=null;
      if(p.meta.id==='em-capacitor-millikan'&&cameraRef.current===oldCapStory.applied&&
          !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldCapStory.original;baseScaleRef.current=oldCapStory.zoomBase;
        viewportRef.current={...viewportRef.current,...oldCapStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*oldCapStory.original.scale/Math.max(1e-6,oldCapStory.zoomBase)));
      }
    }
    const capacitorAutomatic=p.meta.id==='em-capacitor-millikan'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||capGeneratedStockStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(capacitorAutomatic&&drawState!==null){
      const model=p as unknown as CapacitorStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const pp=pm as CapacitorMillikanParams;
      const portrait=v.width<=500&&v.height>=.90*v.width;
      const portraitSafe=portrait?(()=>{
        const box=canvas.getBoundingClientRect(),os=readMeasuredObstacles();
        for(const id of ['stage-tool-dock',...(capGeneratedStockStory?['story-hud']:[])]){
          const el=document.querySelector<HTMLElement>('[data-testid="'+id+'"]'),r=el?.getBoundingClientRect();
          if(r&&r.width>0&&r.height>0&&getComputedStyle(el!).visibility!=='hidden')os.push({role:'dock',rect:{left:r.left-box.left,right:r.right-box.left,top:r.top-box.top,bottom:r.bottom-box.top}});
        }
        return measuredInductionPortraitLane(v.width,v.height,os);
      })():null;
      const capTitleRect=cur.presentationMode?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
      const capTitleBottom=capTitleRect?.height?Math.ceil(capTitleRect.bottom-canvas.getBoundingClientRect().top+12):0;
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const directBottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        const hud=capGeneratedStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const bottom=capGeneratedStockStory?Math.min(directBottom,v.height-16,hud?.height?hud.top-box.top-16:v.height-16):directBottom;
        const top=cur.presentationMode?Math.max(90,capTitleBottom):28;
        const safe=portraitSafe??{left:30,right,top,bottom};
      const key=JSON.stringify([cur.resetNonce,pp.distanceMm,pp.areaRatioS,pp.sourceVoltageU0,pp.switchMode,pp.groundMode,pp.dielectricEr,pp.refDistanceMm,pp.refAreaRatioS,pp.refDielectricEr,pp.probeFracP,pp.oilDropEnabled,pp.dropChargeSteps,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,capGeneratedStockStory,capGeneratedStockStory?capBeat?.id:null,capTitleBottom,Object.values(safe).map(Math.round)]);
      if(capacitorSafeRef.current?.key!==key){
        capacitorSafeRef.current={key,safe};
        ctx.save();const next=model.fitCapacitorViewport(pp,v,safe,(text,font)=>{ctx.font=font;return ctx.measureText(text).width;});ctx.restore();
        if(next){
          if(capGeneratedStockStory){const owner=capDistanceStockStoryCameraRef.current;capDistanceStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(100);}
      }
    }
    const b5Automatic=p.meta.id==='builder-custom-ode-lab'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current&&scrub===null;
    if(b5Automatic&&drawState!==null){
      const model=p as unknown as B5StagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as CustomOdeParams,ss=drawState as CustomOdeState;
      const key=JSON.stringify([cur.resetNonce,pp,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=b5SafeRef.current?.key!==key;
      if(fresh)b5SafeRef.current={key,safe:actualLane()};
      const safe=b5SafeRef.current!.safe;
      if(fresh||!model.b5BoundsFit(pp,ss,v,safe)){
        const next=model.fitB5Viewport(pp,ss,v,safe);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));}
      }
    }
    const acAutomatic=p.meta.id==='em-ac-field-oscilloscope'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(acAutomatic&&drawState!==null){
      const model=p as unknown as AcStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as AcScopeParams,ss=drawState as AcScopeState;
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.pendulumLengthL,pp.eqFieldAccelX,pp.eqFieldAccelY,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=acSafeRef.current?.key!==key;
      if(fresh){
        acSafeRef.current={key,safe:actualLane()};
      }
      const safe=acSafeRef.current!.safe;
      if(fresh||!model.acScopeBoundsFit(ss,pp,v,safe)){
        const next=model.fitAcScopeViewport(ss,pp,v,safe);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));}
      }
    }
    const wireAutomatic=p.meta.id==='em-wireframe-rotation'&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(wireAutomatic&&drawState!==null){
      const model=p as unknown as WireStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as WireframeParams,ss=drawState as WireframeState;
      const portraitLane=v.width<=500?q02Lane():null;
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.loopSizeL,pp.zoneHeightH,pp.fieldProfile,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,portraitLane&&Object.values(portraitLane).map(x=>Math.round(x*4)/4)]);
      const fresh=wireSafeRef.current?.key!==key;
      if(fresh){
        wireSafeRef.current={key,safe:portraitLane??actualLane()};
      }
      const safe=wireSafeRef.current!.safe;
      if(fresh||!model.wireBoundsFit(ss,pp,v,safe)){
        const next=model.fitWireViewport(ss,pp,v,safe);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));}
      }
    }
    const eddyDeck=p.meta.id==='em-eddy-vortex-field'?requestedStoryDeckRef.current:null;
    const eddyBeat=eddyDeck&&eddyDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    // All seven exact generated E06 stock beats may use the measured lane.
    // An authored camera, manual transform, non-ground view or scrub owns its camera.
    const eddyPreset=eddyBeat&&['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping'].includes(eddyBeat.id)
      ?p.presets.find(x=>x.id===eddyBeat.id):null;
    const eddyStockStory=!!eddyDeck&&eddyDeck.id==='em-eddy-vortex-field:presets'&&!!eddyPreset&&
      eddyBeat?.simAction==='reset-pause'&&!eddyBeat.camera&&
      Object.entries(eddyPreset.params).every(([key,value])=>pm[key]===value)&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null;
    const oldEddyStory=eddyStockStoryCameraRef.current;
    if(oldEddyStory&&(!eddyStockStory||cameraRef.current!==oldEddyStory.applied)){
      eddyStockStoryCameraRef.current=null;
      if(p.meta.id==='em-eddy-vortex-field'&&cameraRef.current===oldEddyStory.applied&&
          !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldEddyStory.original;baseScaleRef.current=oldEddyStory.zoomBase;
        viewportRef.current={...viewportRef.current,...oldEddyStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*oldEddyStory.original.scale/Math.max(1e-6,oldEddyStory.zoomBase)));
      }
    }
    const eddyAutomatic=p.meta.id==='em-eddy-vortex-field'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||eddyStockStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(eddyAutomatic&&drawState!==null){
      const model=p as unknown as EddyStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as EddyVortexParams,ss=drawState as EddyVortexState;
      const portraitLane=v.width<=500?q02Lane():null;
      const storySafe=eddyStockStory?(()=>{
        const box=canvas.getBoundingClientRect(),os=readMeasuredObstacles();
        const hud=document.querySelector<HTMLElement>('[data-testid="story-hud"]'),r=hud?.getBoundingClientRect();
        if(r&&r.width>0&&r.height>0&&getComputedStyle(hud!).visibility!=='hidden')os.push({role:'dock',rect:{left:r.left-box.left,right:r.right-box.left,top:r.top-box.top,bottom:r.bottom-box.top}});
        if(v.width<=500)return measuredInductionPortraitLane(v.width,v.height,os);
        // Actual rectangles only; keep a positive CSS clearance rather than
        // sacrificing a second oversized margin on an already docked Story.
        const pad=Math.max(12,.02*Math.min(v.width,v.height)),safe={left:pad,right:v.width-pad,top:pad,bottom:v.height-pad};
        for(const {role,rect} of intersectingLaneObstacles(v.width,v.height,os)){
          if(role==='panel')safe.right=Math.min(safe.right,rect.left-pad);
          else if(role==='dock')safe.bottom=Math.min(safe.bottom,rect.top-pad);
          else safe.top=Math.max(safe.top,rect.bottom+pad);
        }
        return safe;
      })():null;
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.cylinderRadiusR,pp.pendulumLengthL,pp.particleInitRadius,pp.bDotRate,pp.bField0,pp.particleChargeRatio,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,portraitLane&&Object.values(portraitLane).map(x=>Math.round(x*4)/4),eddyStockStory,eddyStockStory?eddyBeat?.id:null,storySafe&&Object.values(storySafe).map(x=>Math.round(x*4)/4)]);
      const fresh=eddySafeRef.current?.key!==key;
      if(fresh){eddySafeRef.current={key,safe:storySafe??portraitLane??actualLane()};}
      const safe=eddySafeRef.current!.safe;
      if(fresh||!model.eddyBoundsFit(ss,pp,v,safe)){
        const next=model.fitEddyViewport(ss,pp,v,safe);
        if(next){
          if(eddyStockStory){const owner=eddyStockStoryCameraRef.current;eddyStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    const generatorDeck=p.meta.id==='em-ac-generator-rms'?requestedStoryDeckRef.current:null;
    const generatorBeat=generatorDeck&&generatorDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const exactHalfWave=pm.waveform==='half-wave'&&pm.turnsN===10&&pm.magneticB===.5&&pm.coilAreaS===.2&&
      pm.freqHz===2&&pm.loadR===10&&pm.dcOffsetV===0&&pm.dutyCycleD===.5;
    const generatorStockStory=!!generatorDeck&&generatorDeck.id==='em-ac-generator-rms:presets'&&
      ((generatorBeat?.id==='sine-ac-neutral-plane'&&pm.waveform==='sine')||
       (generatorBeat?.id==='full-wave-rectifier-rms'&&pm.waveform==='full-wave')||
       (generatorBeat?.id==='half-wave-rectifier-rms'&&exactHalfWave)||
       (generatorBeat!==null&&generatorBeat!==undefined&&generatorBeat.id===stockSyntheticGeneratorBeat(pm)))&&
      generatorBeat.simAction==='reset-pause'&&!generatorBeat.camera&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const oldGeneratorStory=generatorStockStoryCameraRef.current;
    if(oldGeneratorStory&&(!generatorStockStory||cameraRef.current!==oldGeneratorStory.applied)){
      generatorStockStoryCameraRef.current=null;
      if(p.meta.id==='em-ac-generator-rms'&&cameraRef.current===oldGeneratorStory.applied&&
        !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldGeneratorStory.original;baseScaleRef.current=oldGeneratorStory.zoomBase;
        viewportRef.current={...viewportRef.current,...oldGeneratorStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*oldGeneratorStory.original.scale/Math.max(1e-6,oldGeneratorStory.zoomBase)));
      }
    }
    const generatorCoilRoom=p.meta.id==='em-ac-generator-rms'&&(pm.waveform==='sine'||pm.waveform==='full-wave'||exactHalfWave)&&!latestRef.current.presentationMode&&
      !generatorDeck&&(latestRef.current.activeFrameId==='ground'||latestRef.current.activeFrameId==='coil-frame');
    const generatorAutomatic=p.meta.id==='em-ac-generator-rms'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||generatorStockStory)&&
      (latestRef.current.activeFrameId==='ground'||generatorCoilRoom)&&!dragModeRef.current;
    if(generatorAutomatic&&drawState!==null){
      const model=p as unknown as GeneratorStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as AcGeneratorParams;
      const box=canvas.getBoundingClientRect();
      const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
      const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const portraitDock=cur.presentationMode&&v.width<=500&&!!panel&&panel.top>=box.bottom-2;
      const right=portraitDock?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
      const directBottom=portraitDock?v.height-24:cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
      const hud=generatorStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
      const title=generatorStockStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
      const bottom=portraitDock?directBottom:generatorStockStory?Math.min(directBottom,v.height-16,hud?.height?hud.top-box.top-16:v.height-16):directBottom;
      const top=portraitDock?24:cur.presentationMode?Math.max(90,title?.height?title.bottom-box.top+1:90):28;
      const key=JSON.stringify([cur.resetNonce,pp.waveform,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,generatorStockStory,generatorCoilRoom,portraitDock,portraitDock?[right,top,bottom].map(x=>Math.round(x*10)/10):null]);
      const fresh=generatorSafeRef.current?.key!==key;
      if(fresh)generatorSafeRef.current={key,safe:{left:30,right,top,bottom}};
      const safe=generatorSafeRef.current!.safe;
      // Ground and coil share one genuine base camera. Reserve both
      // effective coordinate ranges, rather than cancelling reference motion.
      const origin=generatorCoilRoom?(p as SimulationPluginV2<ParamRecord,unknown>).referenceFrames?.find(f=>f.id==='coil-frame')?.getOrigin(drawState,pm,readDisplayedLayers()):null;
      const shift=origin?.y===0&&Number.isFinite(origin.x)?-origin.x:0;
      const shifted=shift?{...v,offsetX:v.offsetX+shift*getPixelsPerMeter(v)}:v;
      if(fresh||!model.generatorBoundsFit(pp,v,safe)||!model.generatorBoundsFit(pp,shifted,safe)){
        let next=model.fitGeneratorViewport(pp,v,safe);
        if(next&&shift){
          const bounds=model.generatorDiagramBounds(pp,v.width/Math.max(1,v.height)<.82||(v.width<=500&&v.height>=.8*v.width)),left=bounds.minX+Math.min(0,shift),right=bounds.maxX+Math.max(0,shift);
          const ppm=Math.min(getPixelsPerMeter(next),(safe.right-safe.left-54)/(right-left));
          next={...next,scale:ppm/(.24*Math.min(v.width,v.height)),
            offsetX:(safe.left+safe.right)/2-(left+right)*ppm/2-.45*v.width,
            offsetY:(safe.top+safe.bottom)/2+(bounds.minY+bounds.maxY)*ppm/2-.5*v.height};
        }
        if(next){
          if(generatorStockStory){const owner=generatorStockStoryCameraRef.current;generatorStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));}
      }
    }
    const x01Deck=p.meta.id==='exp-mechanics-error-lab'?requestedStoryDeckRef.current:null;
    const x01Beat=x01Deck&&x01Deck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const x01PaperStockStory=x01Deck?.id==='exp-mechanics-error-lab:presets'&&!!x01Beat&&
      x01Beat.simAction==='reset-pause'&&!x01Beat.camera&&pm.cartMassKg===.4&&
      ((x01Beat.id==='af-under-compensated-f-intercept'&&pm.scenario==='under-compensated'&&
        pm.trackTiltDeg===0&&pm.frictionForceN===.06&&pm.readingNoiseMm===0)||
       (x01Beat.id==='af-over-compensated-a-intercept'&&pm.scenario==='over-compensated'&&
        pm.trackTiltDeg===4&&pm.frictionForceN===.05&&pm.readingNoiseMm===.15&&pm.seed===20261122&&pm.phyphoxOverlayCsv==='')||
       (x01Beat.id==='af-heavy-hanger-bend'&&pm.scenario==='heavy-hanger-bend'&&
        pm.trackTiltDeg===0&&pm.frictionForceN===0&&pm.readingNoiseMm===0&&pm.seed===20261122&&pm.phyphoxOverlayCsv===''))&&latestRef.current.presentationMode&&
      latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const previousX01=x01PaperStockStoryCameraRef.current;
    if(previousX01&&(!x01PaperStockStory||cameraRef.current!==previousX01.applied)){
      x01PaperStockStoryCameraRef.current=null;
      if(p.meta.id==='exp-mechanics-error-lab'&&cameraRef.current===previousX01.applied&&!userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=previousX01.original;baseScaleRef.current=previousX01.zoomBase;
        viewportRef.current={...viewportRef.current,...previousX01.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*previousX01.original.scale/Math.max(1e-6,previousX01.zoomBase)));
      }
    }
    if(x01PaperStockStory&&drawState!==null&&!dragModeRef.current){
      const vp=viewportRef.current,box=canvas.getBoundingClientRect();
      const read=(id:string)=>document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
      const title=read('fullscreen-title'),panel=read('fullscreen-formula'),hud=read('story-hud'),controls=read('fullscreen-controls');
      const mark=classroomMarkScale(vp.width,vp.height);
      const compactX01=vp.width<800;
      const upperPad=compactX01?60:50+Math.min(58,Math.max(0,(vp.width-690)*.045));
      const lowerPad=compactX01?98:Math.max(108,110*mark);
      const right=Math.min(vp.width-20,panel&&panel.left>box.left?panel.left-box.left-15:vp.width-20);
      const bottom=Math.min(vp.height-lowerPad,hud?.height?hud.top-box.top-14:vp.height-lowerPad,controls?.height?controls.top-box.top-14:vp.height-lowerPad);
      const top=Math.max(upperPad,title?.height?title.bottom-box.top+12:upperPad);
      const key=JSON.stringify([x01Beat?.id,vp.width,vp.height,vp.dpr,right,bottom,top,latestRef.current.resetNonce]);
      const prior=x01PaperStockStoryCameraRef.current;
      if(prior?.key!==key&&right>265&&bottom-top>=155&&box.width>0){
        const original=prior?.original??cameraRef.current,zoomBase=prior?.zoomBase??baseScaleRef.current;
        // The paper strip and a-F diagram share an immutable world fit.
        // Leave the surrounding CSS text lanes to their native labels.
        const fitted=fitAtomicCamera({...vp,scale:3.4},
          {minX:-1.75,maxX:1.75,minY:-1.10,maxY:1.34},[],{left:24,right,top,bottom});
        if(fitted){
          const next=fitted.camera;x01PaperStockStoryCameraRef.current={key,original,applied:next,zoomBase};
          cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(100);
        }
      }
    }
    const lcDeck=p.meta.id==='em-lc-rlc-oscillation'?requestedStoryDeckRef.current:null;
    const lcBeat=lcDeck&&lcDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const lcStockStory=!!lcDeck&&lcDeck.id==='em-lc-rlc-oscillation:presets'&&
      ((lcBeat?.id==='lc-free-energy-exchange'&&pm.mode==='lc-undamped')||
       (lcBeat?.id==='rlc-damped-decay'&&pm.mode==='rlc-damped'&&pm.inductanceH===.25&&pm.capacitanceF===.1&&
        pm.resistanceR===.8&&pm.initialChargeC===.5&&pm.driveVoltAmpUm===0)||
       (lcBeat?.id==='rlc-overdamped-decay'&&pm.mode==='rlc-damped'&&pm.inductanceH===.25&&pm.capacitanceF===.25&&
        pm.resistanceR===3&&pm.initialChargeC===.5)||
       (lcBeat?.id==='rlc-critical-decay'&&pm.mode==='rlc-damped'&&pm.inductanceH===.25&&pm.capacitanceF===.25&&
        pm.resistanceR===2&&pm.initialChargeC===.5)||
       (lcBeat?.id==='rlc-series-resonance-peak'&&isExactE09SeriesPeak(pm))||
       (lcBeat?.id==='rlc-detuned-driven'&&isExactE09DetunedDrive(pm))||
       (lcBeat?.id==='lc-zero-excitation'&&isExactE09ZeroExcitation(pm))||
       (lcBeat?.id==='lc-lossless-resonance'&&isExactE09LosslessPeak(pm))||
       (lcBeat?.id==='lc-lossless-detuned'&&isExactE09LosslessDetunedDrive(pm)))&&lcBeat.simAction==='reset-pause'&&!lcBeat.camera&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const oldLcStockCamera=lcStockStoryCameraRef.current;
    if(oldLcStockCamera&&(!lcStockStory||cameraRef.current!==oldLcStockCamera.applied)){
      lcStockStoryCameraRef.current=null;
      if(p.meta.id==='em-lc-rlc-oscillation'&&cameraRef.current===oldLcStockCamera.applied&&
        !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldLcStockCamera.original;baseScaleRef.current=oldLcStockCamera.zoomBase;
        viewportRef.current={...viewportRef.current,...oldLcStockCamera.original};
        setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*oldLcStockCamera.original.scale/Math.max(1e-6,oldLcStockCamera.zoomBase)));
      }
    }
    const lcAutomatic=p.meta.id==='em-lc-rlc-oscillation'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||lcStockStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(lcAutomatic&&drawState!==null){
      const model=p as unknown as LcStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as LcRlcParams;
      const key=JSON.stringify([cur.resetNonce,pp.mode,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,lcStockStory]);
      const fresh=lcSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const directBottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        const hud=lcStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const bottom=lcStockStory?Math.min(directBottom,v.height-16,hud?.height?hud.top-box.top-16:v.height-16):directBottom;
        const title=lcStockStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        const top=cur.presentationMode?Math.max(90,title?.height?title.bottom-box.top+1:90):28;
        lcSafeRef.current={key,safe:{left:30,right,top,bottom}};
      }
      const safe=lcSafeRef.current!.safe;
      if(fresh||!model.lcBoundsFit(v,safe)){
        const next=model.fitLcViewport(v,safe);
        if(next){
          if(lcStockStory){const owner=lcStockStoryCameraRef.current;lcStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));}
      }
    }
    // Exact stock generated Story takes a real dock lane. At UHD the
    // legacy 45%-anchored camera cropped the left wave endpoint, so fit
    // its authored world bounds to the measured large stage only.
    const w01WideStoryStock=p.meta.id==='wave-vibration-coupling'&&!!requestedStoryDeckRef.current&&
      viewportRef.current.height>=1200&&!!canvas.closest('[data-w01-stock-story="true"]');
    const hemiDeck=p.meta.id==='mech-dynamic-equilibrium'?requestedStoryDeckRef.current:null;
    const hemiBeat=hemiDeck&&hemiDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const hemiV=viewportRef.current;
    const hemiLane=hemiDeck?.id==='mech-dynamic-equilibrium:presets'&&hemiBeat?.id==='hemisphere-suspended-rope'&&
      hemiBeat.simAction==='reset-pause'&&!hemiBeat.camera&&hemiV.width<=1060&&hemiV.height>=390&&
      pm.mode==='hemisphere-suspension'&&pm.radiusM===1&&pm.anchorHeightM===.6&&pm.sweepAngleDeg===35&&pm.mass===2&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&
      !userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null&&!dragModeRef.current;
    const oldHemiLane=hemisphereStoryLaneRef.current;
    if(oldHemiLane&&(!hemiLane||oldHemiLane.applied!==cameraRef.current)){
      hemisphereStoryLaneRef.current=null;
      if(p.meta.id==='mech-dynamic-equilibrium'&&cameraRef.current===oldHemiLane.applied&&
        !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=oldHemiLane.original;baseScaleRef.current=oldHemiLane.zoomBase;
        viewportRef.current={...viewportRef.current,...oldHemiLane.original};setOverlayViewport(viewportRef.current);
      }
    }
    if(hemiLane&&!hemisphereStoryLaneRef.current){
      // Keep the fixed upper support and the actual ink above it below
      // the real host title while preserving horizontal/physical scale.
      const shell=canvas.getBoundingClientRect();
      const title=document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect();
      if(title?.height&&shell.height){
        const v=viewportRef.current,ppm=getPixelsPerMeter(v),anchorY=.5*v.height+v.offsetY-1.6*ppm;
        const target=title.bottom-shell.top+46;
        const allowed=v.height-49-(.5*v.height+v.offsetY+.65*ppm);
        const shift=Math.max(0,Math.min(target-anchorY,allowed));
        if(shift>0.5){
          const original=cameraRef.current,applied={...original,offsetY:original.offsetY+shift};
          hemisphereStoryLaneRef.current={original,applied,zoomBase:baseScaleRef.current};
          cameraRef.current=applied;viewportRef.current={...v,...applied};setOverlayViewport(viewportRef.current);
        }
      }
    }
    const waveDeck=p.meta.id==='wave-vibration-coupling'?requestedStoryDeckRef.current:null;
    const waveBeat=waveDeck&&waveDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const waveCausalStory=waveDeck?.id==='wave-vibration-coupling:presets'&&
      (waveBeat?.id==='causal-wavefront-startup'&&pm.direction==='right'||waveBeat?.id==='causal-wavefront-left'&&pm.direction==='left')&&
      waveBeat.simAction==='reset-pause'&&!waveBeat.camera&&isStockCausalWaveTeaching(pm)&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&
      !userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const waveInterferenceStory=waveDeck?.id==='wave-vibration-coupling:presets'&&waveBeat!=null&&waveBeat.id===stockInterferenceBeat(pm)&&
      waveBeat.simAction==='reset-pause'&&!waveBeat.camera&&latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null;
    const waveStandingStory=waveDeck?.id==='wave-vibration-coupling:presets'&&waveBeat!=null&&waveBeat.id===stockStandingBeat(pm)&&
      waveBeat.simAction==='reset-pause'&&!waveBeat.camera&&latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null;
    const waveDopplerStory=waveDeck?.id==='wave-vibration-coupling:presets'&&waveBeat!=null&&waveBeat.id===stockDopplerBeat(pm)&&
      waveBeat.simAction==='reset-pause'&&!waveBeat.camera&&latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null;
    const waveBoundedStory=waveCausalStory||waveInterferenceStory||waveStandingStory||waveDopplerStory;
    const priorCausal=waveCausalStoryCameraRef.current;
    if(priorCausal&&(!waveBoundedStory||cameraRef.current!==priorCausal.applied)){
      waveCausalStoryCameraRef.current=null;
      if(p.meta.id==='wave-vibration-coupling'&&cameraRef.current===priorCausal.applied&&
         !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=priorCausal.original;baseScaleRef.current=priorCausal.zoomBase;
        viewportRef.current={...viewportRef.current,...priorCausal.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*priorCausal.original.scale/Math.max(1e-6,baseScaleRef.current)));
      }
    }
    const waveAutomatic=p.meta.id==='wave-vibration-coupling'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||w01WideStoryStock||waveBoundedStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(waveAutomatic&&drawState!==null){
      const model=p as unknown as WaveStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as WaveCouplingParams;
      const key=JSON.stringify([cur.resetNonce,pp.mode,pp.amplitude,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,w01WideStoryStock,waveCausalStory,waveInterferenceStory||waveStandingStory||waveDopplerStory?waveBeat?.id:null]);
      const fresh=waveSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const bottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        const hud=waveBoundedStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const title=waveInterferenceStory||waveStandingStory||waveDopplerStory?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        waveSafeRef.current={key,safe:{left:30,right,top:cur.presentationMode?Math.max(90,title?.height?title.bottom-box.top+11:90):28,
          bottom:hud?.height?Math.min(bottom,hud.top-box.top-14):bottom}};
      }
      const safe=waveSafeRef.current!.safe;
      if(fresh||!model.waveBoundsFit(pp,v,safe)){
        const next=model.fitWaveViewport(pp,v,safe);
        if(next){
          if(waveBoundedStory){const owner=waveCausalStoryCameraRef.current;waveCausalStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    const rippleDeck=p.meta.id==='wave-2d-ripple-fdtd'?requestedStoryDeckRef.current:null;
    const rippleBeat=rippleDeck&&rippleDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const rippleInvalidStockStory=rippleBeat?.id==='fdtd-overlap-invalid'&&pm.mode==='double-slit'&&pm.slitWidthCells===20&&pm.slitSepCells===14;
    const rippleSingleStockStory=rippleBeat?.id==='fdtd-single-slit-diffraction'&&pm.mode==='single-slit';
    const rippleRefractionStockStory=rippleBeat?.id==='fdtd-refraction-snell'&&pm.mode==='refraction-prism'&&
      pm.waveSpeed===1&&pm.refractiveIndexN===1.75&&pm.wavelengthCells===11&&pm.amplitude===1;
    const exactRippleDouble=pm.mode==='double-slit'&&pm.waveSpeed===1&&pm.wavelengthCells===10&&
      pm.slitWidthCells===5&&pm.slitSepCells===30&&pm.amplitude===1;
    const rippleDoubleStockStory=rippleBeat?.id==='fdtd-double-slit-interference'&&exactRippleDouble;
    const rippleFastStockStory=rippleBeat?.id==='fdtd-double-slit-fast'&&pm.mode==='double-slit'&&pm.waveSpeed===2&&
      pm.wavelengthCells===10&&pm.slitWidthCells===5&&pm.slitSepCells===30&&pm.amplitude===1;
    const rippleObstacleStockStory=rippleBeat?.id==='fdtd-obstacle-shadow-bend'&&pm.mode==='obstacle-diffraction'&&pm.waveSpeed===1&&
      pm.wavelengthCells===12&&pm.slitWidthCells===5&&pm.slitSepCells===28&&pm.amplitude===1;
    const rippleStockStory=!!rippleDeck&&rippleDeck.id==='wave-2d-ripple-fdtd:presets'&&
      (rippleSingleStockStory||rippleInvalidStockStory||rippleRefractionStockStory||rippleDoubleStockStory||rippleFastStockStory||rippleObstacleStockStory)&&rippleBeat?.simAction==='reset-pause'&&!rippleBeat.camera&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current;
    const priorRippleStory=rippleStockStoryCameraRef.current;
    if(priorRippleStory&&(!rippleStockStory||cameraRef.current!==priorRippleStory.applied)){
      rippleStockStoryCameraRef.current=null;
      if(p.meta.id==='wave-2d-ripple-fdtd'&&cameraRef.current===priorRippleStory.applied&&
          !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=priorRippleStory.original;
        baseScaleRef.current=priorRippleStory.zoomBase;
        viewportRef.current={...viewportRef.current,...priorRippleStory.original};
        setOverlayViewport(viewportRef.current);setZoomPercent(Math.round(100*priorRippleStory.original.scale/Math.max(1e-6,priorRippleStory.zoomBase)));
      }
    }
    const rippleAutomatic=p.meta.id==='wave-2d-ripple-fdtd'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||rippleStockStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(p.meta.id==='wave-2d-ripple-fdtd'&&drawState!==null){
      const model=p as unknown as RippleStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const key=JSON.stringify([cur.resetNonce,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,rippleStockStory,rippleInvalidStockStory,rippleRefractionStockStory,rippleDoubleStockStory,rippleFastStockStory,rippleObstacleStockStory]);
      const fresh=rippleSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const hud=rippleStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const baselineBottom=cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
        const bottom=rippleStockStory?Math.min(baselineBottom,v.height-16,hud&&hud.height>0?hud.top-box.top-16:v.height-16):baselineBottom;
        const title=rippleStockStory&&(rippleInvalidStockStory||rippleRefractionStockStory||rippleDoubleStockStory||rippleFastStockStory||rippleObstacleStockStory)?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        // W02 direct wide stage: measure the actual title instead of always
        // reserving 90px. Preserve the exact previously qualified Story lane.
        const directTitle=cur.presentationMode&&!requestedStoryDeckRef.current&&v.width>=1000&&v.height>=500&&v.width>v.height
          ?document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect():null;
        const top=directTitle&&directTitle.height>0
          ?Math.max(24,directTitle.bottom-box.top+Math.max(2,2*v.height/571))
          :cur.presentationMode?Math.max(90,title?.height?title.bottom-box.top+1:90):28;
        rippleSafeRef.current={key,safe:{left:30,right,top,bottom}};
      }
      const safe=rippleSafeRef.current!.safe;
      if(rippleAutomatic&&(fresh||!model.rippleBoundsFit(v,safe))){
        const next=model.fitRippleViewport(v,safe);
        if(next){
          if(rippleStockStory){
            const owner=rippleStockStoryCameraRef.current;
            rippleStockStoryCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};
          }
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    const rippleCrop=p.meta.id==='wave-2d-ripple-fdtd'&&drawState!==null&&userTransformedViewRef.current&&!latestRef.current.presentationMode&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&!!rippleSafeRef.current&&
      !(p as unknown as RippleStagePlugin).rippleBoundsFit(viewportRef.current,rippleSafeRef.current.safe);
    if(rippleCrop!==rippleManualCropRef.current){rippleManualCropRef.current=rippleCrop;setRippleManualCrop(rippleCrop);}
    const transformerDeck=p.meta.id==='em-transformer-grid'?requestedStoryDeckRef.current:null;
    const transformerBeat=transformerDeck&&transformerDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const transformerStockStory=!!transformerDeck&&!!transformerBeat&&transformerDeck.id==='em-transformer-grid:presets'&&
      viewportRef.current.width<=500&&latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&scrub===null&&!storyCameraTweenRef.current&&!userTransformedViewRef.current&&
      transformerDeck.beats.length===p.presets.length&&transformerDeck.beats.every((beat,i)=>
        beat.id===p.presets[i]?.id&&beat.title===p.presets[i]?.name&&beat.caption===beat.title&&
        !beat.camera&&beat.simAction==='reset-pause'&&beat.paramTweenMs===0);
    const previousTransformerStory=transformerStockCameraRef.current;
    if(previousTransformerStory&&(!transformerStockStory||cameraRef.current!==previousTransformerStory.applied)){
      transformerStockCameraRef.current=null;
      if(!userTransformedViewRef.current&&!storyCameraTweenRef.current&&cameraRef.current===previousTransformerStory.applied){
        cameraRef.current=previousTransformerStory.original;baseScaleRef.current=previousTransformerStory.zoomBase;
        viewportRef.current={...viewportRef.current,...previousTransformerStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*previousTransformerStory.original.scale/Math.max(1e-6,baseScaleRef.current)));
      }
    }
    const transformerAutomatic=p.meta.id==='em-transformer-grid'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||transformerStockStory)&&latestRef.current.activeFrameId==='ground'&&!dragModeRef.current;
    if(transformerAutomatic&&drawState!==null){
      const model=p as unknown as TransformerStagePlugin,cur=latestRef.current,v=viewportRef.current,pp=pm as TransformerGridParams;
      const box=canvas.getBoundingClientRect();
      const panel=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]')?.getBoundingClientRect();
      const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const portraitDock=cur.presentationMode&&v.width<=500&&!!panel&&panel.top>=box.bottom-2;
      // The inspector is a separate row on narrow touch hosts. Its *left*
      // edge is not an obstacle in the circuit. Reserve the four control rows
      // above the winding and ledger, with the full diagram still inside fit.
      const shelf=!cur.presentationMode&&matchMedia('(max-width:999px) and (orientation:portrait)').matches;
      const below=shelf&&panel&&panel.top>=box.bottom-2;
      const right=portraitDock||below?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
      const bottom=portraitDock?v.height-24:cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-14:v.height-180):v.height-76;
      const top=shelf?184:portraitDock?18:cur.presentationMode?90:28;
      // The studio keeps a 320 CSS-pixel backing surface. On a 320px
      // phone it is the child's visible aperture, not the backing extent,
      // that must contain the coil and the rightmost subscript. This changes
      // the fitted camera only (not resolution, readout type or circuit).
      const inner=shelf&&v.width<=500&&(below||!cur.rightSidebarOpen)
        ? Math.min(v.width,canvas.parentElement?.clientWidth??v.width) : 0;
      const compact=inner>=264&&bottom-top>275;
      const key=JSON.stringify([cur.resetNonce,pp.mode,v.width,v.height,inner,compact,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,transformerStockStory,shelf,!!below,portraitDock,portraitDock?[right,top,bottom].map(Math.round):null]);
      const fresh=transformerSafeRef.current?.key!==key;
      if(fresh)transformerSafeRef.current={key,safe:{left:portraitDock?26:30,right,top,bottom}};
      const safe=transformerSafeRef.current!.safe;
      if(fresh||(!compact&&!model.transformerBoundsFit(v,safe,pp))){
        let next=model.fitTransformerViewport(v,safe,pp);
        if(next&&compact){
          // Winding: left edge at -5.69 m, longest secondary caption
          // centred at +1.93 m with 101px half ink. Grid: left ledger caption
          // -3.72 m and bar to 5.35 m. A measured leading gap is retained.
          const grid=pp.mode==='long-distance-grid',cx=inner/2-(grid?3:10);
          const maxPX=grid?Math.min((cx-33)/3.72,(inner-cx-4)/5.35):
            Math.min((cx-4)/5.69,(inner-cx-105)/1.93);
          const ppm=Math.min((bottom-top-36)/13.9,maxPX,(inner-12)/12);
          next={...v,scale:ppm/(.24*Math.min(v.width,v.height)),offsetX:cx-.45*v.width,
            offsetY:(top+bottom)/2-.5*v.height+4.25*ppm};
        }
        if(next){
          if(transformerStockStory){const owner=transformerStockCameraRef.current;transformerStockCameraRef.current={original:owner?.original??cameraRef.current,applied:next,zoomBase:owner?.zoomBase??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    // M10's finite Roche teaching geometry must not disappear under the
    // normal workbench dock. Fullscreen/morph and manual/replay views retain
    // their previous ownership; the physical state and contour data are untouched.
    const m10BinaryAutomatic=p.meta.id==='astro-orbital-mechanics'&&pm.mode==='binary-lagrange'&&
      !latestRef.current.presentationMode&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current&&
      latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current&&readDisplayedLayers().has('rocheIsolines');
    let m10BinaryRadius:number|null=null;
    if(m10BinaryAutomatic&&drawState!==null){
      const model=p as unknown as OrbitStagePlugin,cur=latestRef.current,v=viewportRef.current;
      const key=JSON.stringify([cur.resetNonce,pm.massRatioQ,v.width,v.height,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=m10BinarySafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const dock=document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const right=cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-300):v.width-26;
        const bottom=dock&&dock.height>0?dock.top-box.top-16:cur.oscilloscopeCollapsed?v.height-76:v.height-180;
        m10BinarySafeRef.current={key,safe:{left:30,right,top:112,bottom}};
      }
      const safe=m10BinarySafeRef.current!.safe;
      m10BinaryRadius=model.binaryRocheFrameRadius(drawState as AstroOrbitalState,pm as AstroOrbitalParams,readDisplayedLayers());
      if(fresh||!model.binaryRocheViewportFits(v,m10BinaryRadius,safe)){
        const next=model.fitBinaryRocheViewport(v,m10BinaryRadius,safe);
        if(next){
          cameraRef.current=next;viewportRef.current=next;
          if(fresh)baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    // The two circular reference orbits are finite teaching geometry. Fit
    // them to the real unobscured 2D stage, without changing physical radii,
    // reference frames, replay, authored story or manual camera ownership.
    const m10HohmannAutomatic=p.meta.id==='astro-orbital-mechanics'&&pm.mode==='hohmann-transfer'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current&&
      latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current&&readDisplayedLayers().has('orbit');
    if(m10HohmannAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current,radius=Number(pm.r2OverR1);
      const key=JSON.stringify([cur.resetNonce,radius,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=m10HohmannSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const docked=cur.presentationMode&&panelNode?.dataset.layout==='docked';
        const right=docked?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-340):v.width-26;
        const bottom=docked?v.height-28:dock&&dock.height>0?dock.top-box.top-16:cur.presentationMode||cur.oscilloscopeCollapsed?v.height-84:v.height-220;
        m10HohmannSafeRef.current={key,safe:{left:30,right,top:112,bottom}};
      }
      const safe=m10HohmannSafeRef.current!.safe,margin=28;
      const first=worldToScreen(-radius,radius,v),last=worldToScreen(radius,-radius,v);
      const fits=first.x>=safe.left+margin-1e-6&&first.y>=safe.top+margin-1e-6&&last.x<=safe.right-margin+1e-6&&last.y<=safe.bottom-margin+1e-6;
      const width=safe.right-safe.left-2*margin,height=safe.bottom-safe.top-2*margin;
      if((fresh||!fits)&&radius>0&&Number.isFinite(radius)&&width>=72&&height>=72){
        const unit={...v,scale:1,offsetX:0,offsetY:0},unitPpm=getPixelsPerMeter(unit);
        const ppm=Math.min(width/(2*radius),height/(2*radius),unitPpm*(.42/.24)/(radius+.6));
        if(Number.isFinite(ppm)&&ppm>0&&unitPpm>0){
          const anchor=worldToScreen(0,0,unit);
          const next={...v,scale:ppm/unitPpm,offsetX:(safe.left+safe.right)/2-anchor.x,offsetY:(safe.top+safe.bottom)/2-anchor.y};
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }


    // Open and analytically clipped Kepler trajectories need live following.
    // Keep the original closed-orbit, binary and Hohmann fits independent.
    const m10ClosedGuide = p.meta.id === 'astro-orbital-mechanics' && pm.mode === 'kepler-ellipse' &&
      readDisplayedLayers().has('orbit')
      ? (p as unknown as OrbitStagePlugin).orbitAnalyticalGuide(pm as AstroOrbitalParams)
      : null;
    const m10ClosedPresentationAutomatic = Boolean(
      m10ClosedGuide?.closed &&
      m10ClosedGuide.points.length &&
      latestRef.current.presentationMode &&
      !showThreeRef.current &&
      !userTransformedViewRef.current &&
      !requestedStoryDeckRef.current &&
      latestRef.current.activeFrameId === 'ground' &&
      scrub === null &&
      !dragModeRef.current
    );
    if (m10ClosedPresentationAutomatic && drawState !== null) {
      const cur = latestRef.current, v = viewportRef.current;
      const bounds = {
        minX: Math.min(0, ...m10ClosedGuide!.points.map((q) => q.x)),
        maxX: Math.max(1, ...m10ClosedGuide!.points.map((q) => q.x)),
        minY: Math.min(-0.2, ...m10ClosedGuide!.points.map((q) => q.y)),
        maxY: Math.max(0.45, ...m10ClosedGuide!.points.map((q) => q.y))
      };
      const box = canvas.getBoundingClientRect();
      const shell = canvas.closest('[data-testid="app-shell"]');
      const title = shell?.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect();
      const panelNode = shell?.querySelector<HTMLElement>('[data-testid="fullscreen-formula"]');
      const panel = panelNode?.getBoundingClientRect();
      const controls = shell?.querySelector('[data-testid="fullscreen-controls"]')?.getBoundingClientRect();
      const docked = panelNode?.dataset.layout === 'docked';
      const mark = classroomMarkScale(v.width, v.height);
      const fontPx = Math.round(14 * mark);
      const readout = orbitReadoutLaneRef.current;
      const legendTop = Math.max(94 - fontPx, readout?.top ?? 12);
      const legendX = Math.max(18, readout?.left ?? 18);
      const maxLegendWidth = Math.max(180, (readout?.right ?? v.width - 18) - legendX);
      ctx.save();
      ctx.font = `${fontPx}px sans-serif`;
      const legendLines = ctx.measureText('虚线：解析轨道 · 实线：真实积分轨迹').width <= maxLegendWidth ? 1 : 2;
      ctx.restore();
      const legendBottom = legendTop + fontPx + (legendLines - 1) * (fontPx + 6) + 12;
      const titleBottom = !docked && title && title.height > 0 ? title.bottom - box.top + 12 : 24;
      const right = docked ? v.width - 24 : panel && panel.width > 0 ? panel.left - box.left - 20 : v.width - 340;
      const bottom = docked ? v.height - 24 : controls && controls.height > 0 ? controls.top - box.top - 16 : v.height - 88;
      const safe = { left: 24, right, top: Math.max(24, titleBottom, legendBottom), bottom };
      const key = JSON.stringify([cur.resetNonce, pm.v0Ratio, v.width, v.height, docked,
        Math.round(safe.left), Math.round(safe.right), Math.round(safe.top), Math.round(safe.bottom)]);
      if (m10ClosedSafeRef.current?.key !== key && safe.right - safe.left >= 180 && safe.bottom - safe.top >= 140) {
        const handles = (p as SimulationPluginV2<ParamRecord, unknown>).getControlHandles?.(drawState, pm) ?? [];
        ctx.save();
        ctx.font = 'bold 12px sans-serif';
        const content: AtomicCameraContent[] = handles.map((h) => {
          const w = ctx.measureText(h.label).width;
          return {
            x: h.position.x,
            y: h.position.y,
            leftPx: -15,
            rightPx: w + 18,
            topPx: -28,
            bottomPx: 16
          };
        });
        ctx.restore();
        content.push({ x: 0, y: 0, leftPx: -20 * mark, rightPx: 20 * mark, topPx: -20 * mark, bottomPx: 48 * mark });
        const natural = { ...v, ...resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord, unknown>, pm, v.width, v.height) };
        const fit = fitAtomicCamera(natural, bounds, content, safe);
        if (fit) {
          m10ClosedSafeRef.current = { key, safe };
          cameraRef.current = fit.camera;
          viewportRef.current = fit.camera;
          baseScaleRef.current = fit.camera.scale;
          setOverlayViewport(fit.camera);
          setZoomPercent(100);
        }
      }
    }

    const m10OpenAutomatic=p.meta.id==='astro-orbital-mechanics'&&pm.mode==='kepler-ellipse'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current&&
      latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current&&readDisplayedLayers().has('orbit')&&
      !(p as unknown as OrbitStagePlugin).orbitAnalyticalGuide(pm as AstroOrbitalParams)?.closed;
    if(m10OpenAutomatic&&drawState!==null){
      const model=p as unknown as OrbitStagePlugin,cur=latestRef.current,v=viewportRef.current,ss=drawState as AstroOrbitalState;
      const key=JSON.stringify([cur.resetNonce,pm.v0Ratio,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed]);
      const fresh=m10OpenSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect(),panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect(),dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const docked=cur.presentationMode&&panelNode?.dataset.layout==='docked';
        const right=docked?v.width-26:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-16:v.width-340):v.width-26;
        const bottom=docked?v.height-28:dock&&dock.height>0?dock.top-box.top-16:cur.presentationMode||cur.oscilloscopeCollapsed?v.height-84:v.height-220;
        m10OpenSafeRef.current={key,safe:{left:30,right,top:112,bottom}};
      }
      const safe=m10OpenSafeRef.current!.safe;
      if(fresh||!model.openOrbitViewportFits(ss,v,safe)){
        const next=model.fitOpenOrbitViewport(ss,v,safe,!fresh);
        if(next){cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;
          if(fresh||cur.measureTool!=='none')setOverlayViewport(next);
          const percent=Math.round(next.scale/Math.max(1e-6,baseScaleRef.current)*100);
          if(fresh||percent!==Math.round(v.scale/Math.max(1e-6,baseScaleRef.current)*100))setZoomPercent(percent);
        }
      }
    }

    // O01's direct Newton presentation reserves the actual classroom chrome.
    // Compact generated Newton story inherits the measured classroom lanes.
    // Workbench, authored Story and manual movement retain camera authority.
    const o01Deck=p.meta.id==='optics-wave-interference'?requestedStoryDeckRef.current:null;
    const o01Beat=o01Deck&&o01Deck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const o01StockNewtonStory=o01Deck?.id==='optics-wave-interference:presets'&&
      (o01Beat?.id==='newtons-rings-standard'||o01Beat?.id==='newton-bright-center')&&
      o01Beat.simAction==='reset-pause'&&!o01Beat.camera;
    const o01NewtonDirect=p.meta.id==='optics-wave-interference'&&pm.mode==='newtons-rings'&&
      latestRef.current.presentationMode&&(!o01Deck||o01StockNewtonStory)&&latestRef.current.activeFrameId==='ground'&&
      !showThreeRef.current&&scrub===null;
    const o01Saved=o01NewtonPresentationRef.current;
    if(o01Saved&&(!o01NewtonDirect||userTransformedViewRef.current||cameraRef.current!==o01Saved.applied)){
      o01NewtonPresentationRef.current=null;
      if(p.meta.id==='optics-wave-interference'&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&
          cameraRef.current===o01Saved.applied&&o01Saved.applied!==o01Saved.original){
        cameraRef.current=o01Saved.original;baseScaleRef.current=o01Saved.baseScale;
        viewportRef.current={...viewportRef.current,...o01Saved.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*o01Saved.original.scale/Math.max(1e-6,o01Saved.baseScale)));
      }
    }
    let o01NewtonClassroom: (NonNullable<ReturnType<typeof newtonPresentationChrome>>['style'] & { tightStoryRail?:boolean; stockStoryAxes?:boolean }) | undefined;
    if(o01NewtonDirect&&drawState!==null){
      const v=viewportRef.current, box=canvas.getBoundingClientRect(), shell=canvas.closest('[data-testid="app-shell"]');
      const read=(id:string)=>shell?.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
      const title=read('fullscreen-title'),formula=read('fullscreen-formula'),controls=read('fullscreen-controls');
      const storyHud=o01StockNewtonStory?read('story-hud'):undefined;
      const lane=title&&formula&&controls?newtonPresentationChrome(v,window.innerWidth,window.innerHeight,box,title,formula,controls,storyHud):null;
      if(lane){
        o01NewtonClassroom=o01StockNewtonStory?{...lane.style,stockStoryAxes:true,tightStoryRail:v.width<=710}:lane.style;
        if(!userTransformedViewRef.current&&!storyCameraTweenRef.current&&!dragModeRef.current){
          const key=JSON.stringify([v.width,v.height,v.dpr,lane.safe,lane.style.fontPx]);
          const previous=o01NewtonPresentationRef.current;
          if(previous?.key!==key){
            const original=previous?.original??cameraRef.current,baseScale=previous?.baseScale??baseScaleRef.current;
            const next=fitNewtonPresentation({...v,...original},lane)?.camera;
            const applied=next&&[next.scale-original.scale,next.offsetX-original.offsetX,next.offsetY-original.offsetY]
              .some(n=>Math.abs(n)>1e-7)?next:original;
            o01NewtonPresentationRef.current={key,original,baseScale,applied};
            if(cameraRef.current!==applied){
              cameraRef.current=applied;baseScaleRef.current=applied===original?baseScale:applied.scale;
              viewportRef.current={...viewportRef.current,...applied};setOverlayViewport(viewportRef.current);
              setZoomPercent(Math.round(100*applied.scale/Math.max(1e-6,baseScaleRef.current)));
            }
          }
        }
      }
    }

    // O01's apparatus, fringe image, curve and wavelength rail occupy a
    // fixed teaching-world rectangle. Keep the default normal-workbench
    // camera if it fits; otherwise minimally translate or reduce its scale.
    // Never mutate the experiment, offline renderer, story or manual camera.
    const o01Automatic=p.meta.id==='optics-wave-interference'&&
      !latestRef.current.presentationMode&&!showThreeRef.current&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(o01Automatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current;
      const key=JSON.stringify([cur.resetNonce,v.width,v.height,cur.rightSidebarOpen,pm.mode]);
      if(o01FitKeyRef.current!==key){
        const box=canvas.getBoundingClientRect();
        const panel=document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
        // At panel mount/transition use the conservative known workbench width.
        const edge=cur.rightSidebarOpen?Math.min(v.width-284,panel&&panel.width>0?panel.left-box.left:v.width-300):v.width;
        const left=40,right=edge-28,top=32,bottom=v.height-82;
        const minX=-2.18,maxX=2.17,minY=-1.47,maxY=2.04;
        const initial={...v,...resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord,unknown>,pm,v.width,v.height)};
        const unit={...v,scale:1,offsetX:0,offsetY:0},unitPpm=getPixelsPerMeter(unit);
        const ppm=Math.min(getPixelsPerMeter(initial),(right-left)/(maxX-minX),(bottom-top)/(maxY-minY));
        if(right-left>=100&&bottom-top>=100&&Number.isFinite(ppm)&&ppm>0&&unitPpm>0){
          const anchor=worldToScreen(0,0,unit);
          const clamp=(x:number,lo:number,hi:number)=>lo<=hi?Math.min(hi,Math.max(lo,x)):(lo+hi)/2;
          const next={...v,scale:ppm/unitPpm,
            offsetX:clamp(initial.offsetX,left-anchor.x-minX*ppm,right-anchor.x-maxX*ppm),
            offsetY:clamp(initial.offsetY,top-anchor.y+maxY*ppm,bottom-anchor.y+minY*ppm)};
          o01FitKeyRef.current=key;cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(100);
        }
      }
    }
    // N01/N02 only: fit actual generated preset Story (no authored camera).
    // Preserve teacher-authored cameras, reference frames and manual takeover.
    const qaModel=p.meta.id==='modern-photoelectric-compton'||p.meta.id==='modern-rutherford-bohr';
    const qaDeck=qaModel?requestedStoryDeckRef.current:null;
    const qaBeat=qaDeck&&qaDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const qaStock=qaModel&&!!qaBeat&&qaDeck?.modelId===p.meta.id&&qaDeck.id===p.meta.id+':presets'&&
      qaDeck.beats.length===p.presets.length&&qaDeck.beats.every((beat,i)=>beat.id===p.presets[i]?.id&&
        beat.title===p.presets[i]?.name&&beat.caption===beat.title&&!beat.camera&&beat.simAction==='reset-pause'&&beat.paramTweenMs===0)&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&
      !userTransformedViewRef.current&&!storyCameraTweenRef.current&&scrub===null&&!dragModeRef.current;
    const qaPrior=quantumAtomicStockRef.current;
    if(qaPrior&&(!qaStock||cameraRef.current!==qaPrior.applied||qaPrior.model!==p.meta.id)){
      quantumAtomicStockRef.current=null;
      if(qaPrior.model===p.meta.id&&cameraRef.current===qaPrior.applied&&!userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=qaPrior.original;baseScaleRef.current=qaPrior.zoomBase;
        viewportRef.current={...viewportRef.current,...qaPrior.original};setOverlayViewport(viewportRef.current);setZoomPercent(100);
      }
    }
    const qaLane=()=>{
      const v=viewportRef.current,box=canvas.getBoundingClientRect(),os=readMeasuredObstacles();
      if(qaStock){
        const hud=document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect();
        if(hud&&hud.width>0&&hud.height>0)os.push({role:'dock',rect:{left:hud.left-box.left,right:hud.right-box.left,top:hud.top-box.top,bottom:hud.bottom-box.top}});
      }
      // A bottom-docked formula is not an inspector at x=0.
      const corrected=os.map(o=>o.role==='panel'&&o.docked&&o.rect.top>=v.height*.5&&o.rect.right-o.rect.left>=v.width*.5?{...o,role:'dock' as const}:o);
      return measuredFiniteDiagramLane(v.width,v.height,corrected,latestRef.current.presentationMode);
    };
    const rememberQaStock=(next:CameraTransform,key:string)=>{
      if(qaStock){const prior=quantumAtomicStockRef.current;quantumAtomicStockRef.current={model:p.meta.id,key,original:prior?.original??cameraRef.current,applied:next,zoomBase:prior?.zoomBase??baseScaleRef.current};}
    };
    if(p.meta.id==='modern-photoelectric-compton'&&qaStock&&drawState!==null){
      const v=viewportRef.current,safe=qaLane(),bounds=presentationDiagramBounds(p.meta.id,pm,v);
      const key=JSON.stringify([qaBeat?.id,pm.mode,v.width,v.height,v.dpr,safe]);
      if(bounds&&quantumAtomicStockRef.current?.key!==key){
        const fit=fitAtomicCamera({...v,scale:4},bounds,[],safe);
        if(fit){rememberQaStock(fit.camera,key);cameraRef.current=fit.camera;viewportRef.current=fit.camera;baseScaleRef.current=fit.camera.scale;setOverlayViewport(fit.camera);setZoomPercent(100);}
      }
    }
    // F04's static Bohr lesson has fixed-pixel labels and a draggable probe
    // rail. Fit the full diagram and handle into the uncovered stage while
    // leaving manual, story, replay, and non-ground-frame views teacher-owned.
    const bohrAutomatic=p.meta.id==='modern-rutherford-bohr'&&pm.mode==='bohr'&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&
      (!requestedStoryDeckRef.current||qaStock)&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(bohrAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current,box=canvas.getBoundingClientRect();
      const panel=document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
      const dock=document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const panelEdge=cur.rightSidebarOpen?Math.min(v.width-284,panel&&panel.width>0?panel.left-box.left:v.width-284):v.width;
      const dockEdge=Math.min(v.height-84,dock&&dock.height>0?dock.top-box.top:v.height);
      const safe:AtomicCameraSafeRect=cur.presentationMode?qaLane():{left:24,right:Math.floor(panelEdge)-16,top:24,bottom:Math.floor(dockEdge)-12};
      const state=drawState as RutherfordBohrState,params=pm as RutherfordBohrParams;
      const content:AtomicCameraContent[]=[];
      ctx.save();
      const labelPx=Math.round(12*classroomMarkScale(v.width,v.height));
      ctx.font=labelPx+'px sans-serif';
      for(const {primitive} of atomicGeometry(state,params).marks){
        if(primitive.kind!=='text')continue;
        const metrics=ctx.measureText(atomicCanvasText(primitive.text,v.width)),width=metrics.width,height=Math.max(labelPx+4,metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent);
        const align=primitive.align??'middle';
        content.push({x:primitive.x,y:primitive.y,leftPx:align==='start'?0:align==='end'?-width:-width/2,
          rightPx:align==='start'?width:align==='end'?0:width/2,topPx:-height/2,bottomPx:height/2});
      }
      const atomicPlugin=p as SimulationPluginV2<ParamRecord,unknown>;
      ctx.font='bold 11px sans-serif';
      for(const handle of atomicPlugin.getControlHandles?.(state,params)??[]){
        const width=ctx.measureText(handle.label).width;
        content.push({x:handle.position.x,y:handle.position.y,leftPx:-15,rightPx:10+width,topPx:-15,bottomPx:15});
      }
        for(const energy of [PROBE_RAIL.min,PROBE_RAIL.max]){
          const label=`E=${energy.toFixed(2)} eV`,width=ctx.measureText(label).width;
          const x=PROBE_RAIL.x+(energy-PROBE_RAIL.min)/(PROBE_RAIL.max-PROBE_RAIL.min)*PROBE_RAIL.w;
          content.push({x,y:PROBE_RAIL.y,leftPx:-15,rightPx:10+width,topPx:-15,bottomPx:15});
        }
      ctx.restore();
      const initial=resolveInitialCameraTransform(atomicPlugin,params,v.width,v.height);
      const fitted=fitAtomicCamera({...v,scale:cur.presentationMode?4:initial.scale},ATOMIC_BOUNDS,content,safe);
      const key=JSON.stringify([cur.resetNonce,v.width,v.height,v.dpr,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,cur.presentationMode,safe,content]);
      if(atomicFitKeyRef.current!==key){
        if(fitted){rememberQaStock(fitted.camera,key);cameraRef.current=fitted.camera;viewportRef.current=fitted.camera;baseScaleRef.current=fitted.camera.scale;setOverlayViewport(fitted.camera);setZoomPercent(100);}
        atomicFitKeyRef.current=key;
      }
      canvas.dataset.atomicFit=JSON.stringify({automatic:true,status:fitted?'fit':'unavailable',safe,scale:fitted?.camera.scale??null,contentBounds:fitted?.contentBounds??null});
    }
    // F04 scattering has a finite reference circle, physical trajectory,
    // rail and numerical ledger. Reserve the normal workbench's actual panel
    // and dock; never fit the teacher's manual/replay/story/reference view.
    const rutherfordPortraitAutomatic=p.meta.id==='modern-rutherford-bohr'&&pm.mode==='rutherford'&&
      rutherfordPortrait(viewportRef.current.width,viewportRef.current.height)&&
      !showThreeRef.current&&!userTransformedViewRef.current&&!storyCameraTweenRef.current&&
      (!requestedStoryDeckRef.current||qaStock)&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(rutherfordPortraitAutomatic&&drawState!==null){
      const v=viewportRef.current,cur=latestRef.current;
      const obstacles=intersectingLaneObstacles(v.width,v.height,readMeasuredObstacles()).map(({rect:r})=>{
        const left=Math.max(0,r.left),right=Math.min(v.width,r.right),top=Math.max(0,r.top),bottom=Math.min(v.height,r.bottom);
        return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top};
      });
      const {safe}=rutherfordPortraitLayout(v.width,v.height,obstacles);
      const key=JSON.stringify(['portrait',qaBeat?.id,cur.resetNonce,v.width,v.height,cur.presentationMode,safe]);
      if(rutherfordFitKeyRef.current!==key&&safe.bottom-safe.top>=80){
        const fit=fitAtomicCamera({...v,scale:4},RUTHERFORD_PORTRAIT_BODY,[],safe);
        if(fit){rememberQaStock(fit.camera,key);cameraRef.current=fit.camera;viewportRef.current=fit.camera;baseScaleRef.current=fit.camera.scale;setOverlayViewport(fit.camera);setZoomPercent(100);rutherfordFitKeyRef.current=key;}
      }
    }
    const rutherfordAutomatic=!rutherfordPortraitAutomatic&&p.meta.id==='modern-rutherford-bohr'&&pm.mode==='rutherford'&&
      !latestRef.current.presentationMode&&!showThreeRef.current&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null&&!dragModeRef.current;
    if(rutherfordAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current,box=canvas.getBoundingClientRect();
      const panel=document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
      const dock=document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const panelEdge=cur.rightSidebarOpen?Math.min(v.width-284,panel&&panel.width>0?panel.left-box.left:v.width-284):v.width;
      // Reserve the expanded dock before its first samples arrive, preventing
      // the camera from jumping when the initially empty chart fills.
      const dockEdge=Math.min(v.height-(cur.oscilloscopeCollapsed?76:166),
        dock&&dock.height>0?dock.top-box.top:v.height);
      const safe={left:22,right:Math.floor(panelEdge)-16,top:24,bottom:Math.floor(dockEdge)-12};
      const key=JSON.stringify([cur.resetNonce,v.width,v.height,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,safe]);
      if(rutherfordFitKeyRef.current!==key){
        const {minX,maxX,minY,maxY}=RUTHERFORD_BOUNDS;
        const initial={...v,...resolveInitialCameraTransform(p as SimulationPluginV2<ParamRecord,unknown>,pm,v.width,v.height)};
        const unit={...v,scale:1,offsetX:0,offsetY:0},unitPpm=getPixelsPerMeter(unit);
        const ppm=Math.min(getPixelsPerMeter(initial),(safe.right-safe.left)/(maxX-minX),(safe.bottom-safe.top)/(maxY-minY));
        if(safe.right-safe.left>=120&&safe.bottom-safe.top>=120&&Number.isFinite(ppm)&&ppm>0&&unitPpm>0){
          const anchor=worldToScreen(0,0,unit);
          const clamp=(x:number,lo:number,hi:number)=>lo<=hi?Math.min(hi,Math.max(lo,x)):(lo+hi)/2;
          const next={...v,scale:ppm/unitPpm,
            offsetX:clamp(initial.offsetX,safe.left-anchor.x-minX*ppm,safe.right-anchor.x-maxX*ppm),
            offsetY:clamp(initial.offsetY,safe.top-anchor.y+maxY*ppm,safe.bottom-anchor.y+minY*ppm)};
          rutherfordFitKeyRef.current=key;cameraRef.current=next;viewportRef.current=next;baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(100);
        }
      }
    }
    // Keep real teaching geometry in the uncovered stage, without altering
    // state, story camera ownership or a teacher's manual pan/zoom.
    const orbitDeck=p.meta.id==='stse-gravity-assist-rendezvous'?requestedStoryDeckRef.current:null;
    const orbitBeat=orbitDeck&&orbitDeck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
    const orbitStockStory=orbitDeck?.id==='stse-gravity-assist-rendezvous:presets'&&orbitBeat?.id==='rendezvous-prograde-paradox'&&
      orbitBeat.simAction==='reset-pause'&&!orbitBeat.camera&&pm.mode==='rendezvous'&&pm.rendezvousBurn==='prograde-boost'&&
      latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&!userTransformedViewRef.current&&
      !storyCameraTweenRef.current&&!showThreeRef.current;
    const previousOrbitStory=orbitCompareStockCameraRef.current;
    if(previousOrbitStory&&(!orbitStockStory||cameraRef.current!==previousOrbitStory.applied)){
      orbitCompareStockCameraRef.current=null;
      if(p.meta.id==='stse-gravity-assist-rendezvous'&&cameraRef.current===previousOrbitStory.applied&&
          !userTransformedViewRef.current&&!storyCameraTweenRef.current){
        cameraRef.current=previousOrbitStory.original;baseScaleRef.current=previousOrbitStory.base;
        viewportRef.current={...viewportRef.current,...previousOrbitStory.original};setOverlayViewport(viewportRef.current);
        setZoomPercent(Math.round(100*previousOrbitStory.original.scale/Math.max(1e-6,previousOrbitStory.base)));
      }
    }
    const orbitCompareAutomatic=p.meta.id==='stse-gravity-assist-rendezvous'&&!userTransformedViewRef.current&&
      (!requestedStoryDeckRef.current||orbitStockStory)&&!dragModeRef.current;
    if(orbitCompareAutomatic&&drawState!==null){
      const cur=latestRef.current,v=viewportRef.current,s=drawState as GravityAssistRendezvousState;
      const relative=pm.mode==='gravity-assist'&&cur.activeFrameId==='planet-frame';
      const origin=relative?s.planetPos:{x:0,y:0};
      const key=JSON.stringify([cur.resetNonce,pm.mode,cur.activeFrameId,v.width,v.height,cur.presentationMode,cur.rightSidebarOpen,cur.oscilloscopeCollapsed,orbitStockStory,...(!requestedStoryDeckRef.current?Object.values(finiteLane()).map(Math.round):[])]);
      const fresh=orbitCompareSafeRef.current?.key!==key;
      if(fresh){
        const box=canvas.getBoundingClientRect();
        const panelNode=document.querySelector<HTMLElement>(cur.presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
        const panel=panelNode?.getBoundingClientRect();
        const dock=document.querySelector(cur.presentationMode?'[data-testid="fullscreen-controls"]':'[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
        const docked=cur.presentationMode&&panelNode?.dataset.layout==='docked';
        const right=docked?v.width-48:cur.presentationMode||cur.rightSidebarOpen?(panel&&panel.width>0?panel.left-box.left-72:v.width-356):v.width-72;
        const directBottom=docked?v.height-36:cur.presentationMode||!cur.oscilloscopeCollapsed?(dock&&dock.height>0?dock.top-box.top-48:v.height-210):v.height-80;
        const hud=orbitStockStory?document.querySelector('[data-testid="story-hud"]')?.getBoundingClientRect():null;
        const bottom=orbitStockStory?Math.min(directBottom,v.height-24,hud?.height?hud.top-box.top-14:v.height-24):directBottom;
        const readout=orbitReadoutLaneRef.current;
        const inset=readout ? readout.top + Math.max(12,Math.min(25,v.height*.016))*4+18 : 104;
        const lane=finiteLane();
        const direct=!requestedStoryDeckRef.current;
        orbitCompareSafeRef.current={key,safe:direct?{left:lane.left+24,right:lane.right-24,top:Math.max(lane.top+Math.max(12,Math.min(25,v.height*.016))*2.3+16,inset),bottom:lane.bottom-24}:{left:docked?48:72,right,top:Math.max(72,inset),bottom}};
      }
      const safe=orbitCompareSafeRef.current!.safe;
      const velocity=relative?{x:s.vel.x-s.planetVel.x,y:s.vel.y-s.planetVel.y}:s.vel;
      const points=[{x:s.pos.x-origin.x,y:s.pos.y-origin.y},{x:s.planetPos.x-origin.x,y:s.planetPos.y-origin.y},
        {x:s.pos.x-origin.x+.42*velocity.x,y:s.pos.y-origin.y+.42*velocity.y},
        ...s.trail.map(q=>({x:relative?q.x-q.px:q.x,y:relative?q.y-q.py:q.y}))];
      if(pm.mode==='rendezvous'){const horizon=orbitStockStory?1.48:1;points.push({x:-horizon,y:-horizon},{x:horizon,y:horizon});}
      for(const h of (p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState,pm)??[])points.push({x:h.position.x-origin.x,y:h.position.y-origin.y});
      const minX=Math.min(...points.map(q=>q.x)),maxX=Math.max(...points.map(q=>q.x)),minY=Math.min(...points.map(q=>q.y)),maxY=Math.max(...points.map(q=>q.y));
      const effective=computeEffectiveViewport(v,drawState).effectiveVp;
      const first=worldToScreen(minX+origin.x,maxY+origin.y,effective),last=worldToScreen(maxX+origin.x,minY+origin.y,effective);
      const fits=first.x>=safe.left&&first.y>=safe.top&&last.x<=safe.right&&last.y<=safe.bottom;
      if((fresh||!fits)&&safe.right-safe.left>128&&safe.bottom-safe.top>128){
        const unitPpm=getPixelsPerMeter({...v,scale:1});
        const ppm=Math.min((safe.right-safe.left-24)/Math.max(2.4,maxX-minX),(safe.bottom-safe.top-24)/Math.max(2.4,maxY-minY),(orbitStockStory||!requestedStoryDeckRef.current?2.05:1.25)*unitPpm);
        if(Number.isFinite(ppm)&&ppm>0&&unitPpm>0){
          const anchor=worldToScreen(0,0,{...v,scale:1,offsetX:0,offsetY:0});
          const next={...v,scale:ppm/unitPpm,offsetX:(safe.left+safe.right)/2-(minX+maxX)*ppm/2-anchor.x,offsetY:(safe.top+safe.bottom)/2+(minY+maxY)*ppm/2-anchor.y};
          if(orbitStockStory){const owner=orbitCompareStockCameraRef.current;orbitCompareStockCameraRef.current={original:owner?.original??cameraRef.current,applied:next,base:owner?.base??baseScaleRef.current};}
          cameraRef.current=next;viewportRef.current=next;if(fresh)baseScaleRef.current=next.scale;
          setOverlayViewport(next);setZoomPercent(Math.round(100*next.scale/Math.max(1e-6,baseScaleRef.current)));
        }
      }
    }
    // Scoped Bob studio camera ownership. Only the static viewport basis can
    // change; computeEffectiveViewport still uses the engine's true frame
    // origin for each paint, hit test, and pointer sample.
    const m11BobStudio=p.meta.id==='mech-shm-resonance'&&pm.mode==='pendulum-compare'&&
      latestRef.current.activeFrameId==='shm-bob'&&!latestRef.current.presentationMode&&!userTransformedViewRef.current&&
      !requestedStoryDeckRef.current&&!showThreeRef.current&&!masked&&!showFbd&&!strobe&&scrub===null&&measureTool==='none'&&drawState!==null;
    const previousBob=m11BobStudioCameraRef.current;
    const applyBobCamera=(camera:CameraTransform)=>{
      cameraRef.current=camera;
      viewportRef.current={...viewportRef.current,...camera};
      setOverlayViewport(viewportRef.current);
      setZoomPercent(Math.round(100*camera.scale/Math.max(1e-6,baseScaleRef.current)));
    };
    if(previousBob&&(!m11BobStudio||cameraRef.current!==previousBob.applied)){
      m11BobStudioCameraRef.current=null;
      if(!userTransformedViewRef.current&&cameraRef.current===previousBob.applied&&previousBob.applied!==previousBob.original)
        applyBobCamera(previousBob.original);
    }
    const m11Host=m11BobStudio?readM11BobStudioHost(canvas,viewportRef.current):undefined;
    if(m11BobStudio){
      const saved=m11BobStudioCameraRef.current;
      if(!m11Host){
        m11BobStudioCameraRef.current=null;
        if(saved&&cameraRef.current===saved.applied&&saved.applied!==saved.original)applyBobCamera(saved.original);
      }else{
        const v=viewportRef.current,original=saved?.original??cameraRef.current;
        const measureHost={...m11Host,obstacles:m11Host.obstacles.filter(o=>o.id!=='tools-menu')};
        const L=Number(pm.lengthL),q=Math.abs(Number(pm.initialAngleDeg))*Math.PI/180;
        const mark=classroomMarkScale(v.width,v.height);
        const key=JSON.stringify([v.width,v.height,v.dpr,L,q,original,measureHost,document.fonts.status]);
        if(saved?.key!==key){
          ctx.save();
          ctx.font=(13*mark)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';
          const label=ctx.measureText('理想刚性杆 · 无阻尼自由摆');
          ctx.font='bold 12px monospace';ctx.textAlign='left';
          // Include the longest signed release displacement and vertical coordinate.
          const badgeText='随动参考系锁定: ('+(-L*Math.sin(q)).toFixed(2)+', '+(-L).toFixed(2)+') m';
          const lockRight=12+14+ctx.measureText(badgeText).width;
          ctx.restore();
          const origin=worldToScreen(0,0,{...v,...original});
          const fit=fitPendulumBobStudio({host:measureHost,base:{...origin,ppm:getPixelsPerMeter({...v,...original})},
            length:L,release:q,ink:{left:label.actualBoundingBoxLeft,right:label.actualBoundingBoxRight,
              above:16*mark+label.actualBoundingBoxAscent,lockRight}});
          const applied=fit.status==='FIT'?{scale:fit.ppm/getPixelsPerMeter({...v,scale:1}),
            offsetX:fit.x-.45*v.width,offsetY:fit.y-.5*v.height}:original;
          m11BobStudioCameraRef.current={key,original,applied,fit};
          if(cameraRef.current!==applied)applyBobCamera(applied);
        }
      }
    }
    const baseVp = viewportRef.current;
    ctx.save();
    ctx.setTransform(baseVp.dpr, 0, 0, baseVp.dpr, 0, 0);

    // 清空背景（高对比投影白底或黑板深蓝）
    ctx.fillStyle = currentTheme === 'projector' ? '#ffffff' : getHeroBackground(ctx, baseVp.width, baseVp.height, baseVp.dpr);
    ctx.fillRect(0, 0, baseVp.width, baseVp.height);
    if (currentTheme === 'chalkboard') {
      const dotPattern = getDotPattern(ctx);
      if (dotPattern) {
        ctx.fillStyle = dotPattern;
        ctx.fillRect(0, 0, baseVp.width, baseVp.height);
      }
    }

    const { effectiveVp, frameOrigin, projectionOrigin } = computeEffectiveViewport(baseVp, drawState);
    const generatorFrozen=p.meta.id==='em-ac-generator-rms'&&b1Drag?.kind==='handle'?b1Drag.frozen:undefined;
    // Keep both the painted bob and its inverse on the same camera through
    // parameter-driven default-camera recalculation while this handle is held.
    const pendulumFrozen=p.meta.id==='mech-shm-resonance'&&b1Drag?.kind==='handle'&&b1Drag.handle.id==='initial-bob-pose'?b1Drag.frozen:undefined;
    const thermalFrozen=p.meta.id==='thermo-cycles-kinetic-md'&&b1Drag?.kind==='handle'&&b1Drag.handle.id==='carnot-t-hot'?b1Drag.frozen:undefined;
    const vp=b1Frozen??generatorFrozen??pendulumFrozen??thermalFrozen??effectiveVp;
    // B3's object panel remounts after playback; keep the latest editability
    // in the ref while it is unmounted so a late pause cannot reuse t=0.
    if (directScalarRoot.current||p.meta.id==='builder-optics-ray') {
      const source = p as SimulationPluginV2<ParamRecord, unknown>;
      const cur = latestRef.current;
      const layers=readDisplayedLayers();
      const editable=frame !== null && frame.t === 0 && !cur.isPlaying && scrub === null && !masked && !requestedStoryDeckRef.current;
      const panel=editable?readMeasuredObstacles().find(o=>o.role==='panel'&&o.rect.left>vp.width*.45&&o.rect.right>vp.width*.7):undefined;
      const handles=editable&&drawState!==null ? visibleControlHandles(source.getControlHandles?.(drawState,pm,vp)??[],layers) : [];
      const layoutContext=editable&&p.meta.id==='em-capacitor-millikan'&&userTransformedViewRef.current
        ? source.getManualDirectScalarLayout?.(pm,vp,canvas,'web',handles,panel?.rect.left)
        : undefined;
      directScalarSurface.current = {source, params:pm, viewport:vp, layers, editable, right:panel?.rect.left, handles, layoutContext};
      positionDirectScalarControls(directScalarRoot.current, directScalarSurface.current);
    }
    if (canvas.dataset.m11FollowCardLayout && (drawState === null || p.meta.id !== 'mech-shm-resonance' || pm.mode !== 'pendulum-compare' ||
        latestRef.current.activeFrameId !== 'shm-bob' || latestRef.current.presentationMode)) delete canvas.dataset.m11FollowCardLayout;
    let atwoodHud: ReturnType<typeof b4AtwoodStudioHudLanes> | undefined;
    const presentationBounds=latestRef.current.presentationMode?presentationDiagramBounds(p.meta.id,pm,vp):null;
    if(presentationBounds){
      const a=worldToScreen(presentationBounds.minX,presentationBounds.maxY,vp),b=worldToScreen(presentationBounds.maxX,presentationBounds.minY,vp);
      canvas.dataset.presentationFit=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,left:a.x,top:a.y,right:b.x,bottom:b.y,manual:userTransformedViewRef.current});
    }else delete canvas.dataset.presentationFit;
    if(p.meta.id==='modern-rutherford-bohr'){
      const atomicPlugin=p as SimulationPluginV2<ParamRecord,unknown>;
      const handles=drawState===null?[]:atomicPlugin.getControlHandles?.(drawState,pm)??[];
      canvas.dataset.atomicView=JSON.stringify({mode:pm.mode,width:vp.width,height:vp.height,dpr:vp.dpr,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
      canvas.dataset.atomicHandles=JSON.stringify(handles.map(handle=>({id:handle.id,label:handle.label,position:handle.position,screen:worldToScreen(handle.position.x,handle.position.y,vp)})));
      if(pm.mode!=='bohr')delete canvas.dataset.atomicFit;
    }else{
      delete canvas.dataset.atomicView;delete canvas.dataset.atomicHandles;delete canvas.dataset.atomicFit;
    }

    if (drawState !== null) {
      const layerSet = readDisplayedLayers();
      const contactSharedLabels: CanvasLabel[] | undefined = p.meta.id === 'mech-block-conveyor' && showFbd && !masked ? [] : undefined;
      const contactFbdObstacles: LabelObstacle[] | undefined = contactSharedLabels ? [] : undefined;
      // M02's model labels must avoid the angle annotation painted below by
      // the host. Keep both idle and hover slots free for visible handles so
      // a hover does not cause the surrounding labels to jump.
      const hostLabelObstacles: LabelObstacle[] = [];
      const measuredCaptionViewport=vp.width>=600&&vp.height>=300;
      const measuredAtomicCaption=p.meta.id==='modern-rutherford-bohr'&&measuredCaptionViewport;
      // S04 moving probe labels must also reserve the fixed impact handle on portrait canvases.
      const measuredOrbitCaption=p.meta.id==='stse-gravity-assist-rendezvous'&&pm.mode==='gravity-assist'&&vp.width>=300&&vp.height>=300;
      const measuredAdvancedCaption=p.meta.id==='comp-chaos-normal-coriolis'&&pm.mode==='double-pendulum'&&measuredCaptionViewport&&!masked;
      const measuredPaperCaption=p.meta.id==='exp-mechanics-error-lab'&&pm.scenario!=='synthetic-tape'&&measuredCaptionViewport&&!masked;
      const measuredPaintedInk:LabelObstacle[]=[];
      if(measuredLaneModels.includes(p.meta.id)||measuredAdvancedCaption||measuredOrbitCaption)for(const {rect:r} of intersectingLaneObstacles(vp.width,vp.height,readMeasuredObstacles())){
        const left=Math.max(0,r.left),right=Math.min(vp.width,r.right),top=Math.max(0,r.top),bottom=Math.min(vp.height,r.bottom);
        hostLabelObstacles.push({x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top});
      }
      const useMeasuredInk=measuredCaptionViewport&&!masked&&frame?.t===0&&
        !latestRef.current.isPlaying&&!requestedStoryDeckRef.current&&(
        p.meta.id==='mech-block-conveyor'||p.meta.id==='mech-constrained-velocity'&&pm.mode==='wedge-rod'||p.meta.id==='mech-spring-separation'||
        p.meta.id==='thermo-piston-gas-laws'&&pm.mode==='stop-pin-cylinder'||p.meta.id==='thermo-cycles-kinetic-md'&&pm.mode==='cycle-carnot'||
        p.meta.id==='wave-vibration-coupling'&&pm.mode==='interference');
      const waveLane=p.meta.id==='wave-vibration-coupling'&&pm.mode==='interference';
      if(useMeasuredInk||waveLane||p.meta.id==='mech-dynamic-equilibrium'&&pm.mode==='hemisphere-suspension'){
        const base=canvas.getBoundingClientRect();
        const tools=latestRef.current.presentationMode
          ? '[data-testid="fullscreen-controls"],[data-testid="fullscreen-formula"]'
          : '[data-testid="stage-tool-dock"],[data-testid="floating-scope-dock"],[data-testid="right-control-panel"]';
        for(const el of document.querySelectorAll(tools)){
          const b=el.getBoundingClientRect();
          if(b.width&&b.height)hostLabelObstacles.push({x:b.left-base.left+b.width/2,y:b.top-base.top+b.height/2,width:b.width+8,height:b.height+8});
        }
      }
      // B5, N02 and S04 captions have their own screen-space reserve. The model resolver
      // sees the exact same idle/hover rectangle; picking still uses hm only.
      const measuredCaptionLayouts=new Map<string,B5HandleCaption>();
      if((p.meta.id==='builder-custom-ode-lab'||measuredAtomicCaption||measuredOrbitCaption)&&!masked){
        const plugin=p as SimulationPluginV2<ParamRecord,unknown>;
        for(const h of visibleControlHandles(plugin.getControlHandles?.(drawState,pm,vp)??[],layerSet)){
          if((measuredAtomicCaption?!['impact-param-b','probe-energy'].includes(h.id):measuredOrbitCaption?h.id!=='impact-parameter':h.id!=='initial-pos')||(h.showWhenIdle===false&&h.id!==hoveredHandleIdRef.current))continue;
          const point=worldToScreen(h.position.x,h.position.y,vp);
          const compactOrbit=measuredOrbitCaption&&vp.width<600;
          let captionObstacles = hostLabelObstacles;
          let rings = compactOrbit ? 8 : 1;
          if (measuredAtomicCaption && h.id === 'impact-param-b') {
            const cCenter = worldToScreen(-0.64, 0, vp);
            const cLeft = worldToScreen(-2.01, 0, vp);
            const rPx = Math.max(24, Math.abs(cCenter.x - cLeft.x));
            // Reserve the scattering circle & incoming alpha beam so b=... never lands across the arrow/circle.
            captionObstacles = [
              ...hostLabelObstacles,
              { x: cCenter.x, y: cCenter.y, width: rPx * 2 + 12, height: rPx * 2 + 12 },
              { x: point.x + 36, y: point.y, width: 72, height: 28 },
            ];
            rings = 2;
          }
          const layout=layoutB5HandleCaption(ctx,vp,point,h.label,classroomHandleMark(p.meta.id,vp,h.id),captionObstacles,rings,compactOrbit?300:600);
          if(layout){measuredCaptionLayouts.set(h.id,layout);hostLabelObstacles.push(layout.obstacle);}
        }
      }
      if((p.meta.id==='mech-dynamic-equilibrium'||p.meta.id==='mech-spring-separation')&&!masked){
        const hm=classroomHandleMark(p.meta.id,vp),springHandle=p.meta.id==='mech-spring-separation';
        const box=(left:number,top:number,right:number,bottom:number)=>hostLabelObstacles.push({x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top});
        ctx.save();
        for(const h of (p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState,pm)??[]){
          const idle=h.showWhenIdle!==false;
          if(!idle&&h.id!==hoveredHandleIdRef.current)continue;
          const s=worldToScreen(h.position.x,h.position.y,vp);
          box(s.x-18*hm,s.y-18*hm,s.x+18*hm,s.y+18*hm);
          if(idle){
            ctx.font='bold '+Math.round(11*hm)+'px sans-serif';
            const tw=ctx.measureText(h.label).width;
            const lx=springHandle?Math.max(6,Math.min(vp.width-tw-6,s.x-tw/2)):s.x+10*hm;
            const ly=s.y+(springHandle?-12:4)*hm;
            box(lx-4*hm,ly-14*hm,lx+tw+4*hm,ly+4*hm);
          }
          ctx.font='bold '+Math.round(12*hm)+'px sans-serif';
          const width=ctx.measureText(h.label).width+14*hm;
          const x=Math.max(6*hm,Math.min(vp.width-width-6*hm,s.x+14*hm));
          const y=Math.max(18*hm,Math.min(vp.height-8*hm,s.y-16*hm));
          box(x-4*hm,y-17*hm,x+width+4*hm,y+13*hm);
        }
        ctx.restore();
      }
      // M07 reserves the same enlarged handle/tooltip geometry the stage
      // actually paints, but only for non-compact M07. The model owns labels.
      const m07HandleLayout = p.meta.id==='mech-conical-turntable'&&!masked ? classroomHandleMark(p.meta.id,vp) : 1;
      if(m07HandleLayout>1){
        const hm=m07HandleLayout, mask=(x:number,y:number,width:number,height:number)=>hostLabelObstacles.push({x,y,width,height});
        ctx.save();
        for(const h of (p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState,pm)??[]){
          const idle=h.showWhenIdle!==false;
          if(!idle&&h.id!==hoveredHandleIdRef.current)continue;
          const s=worldToScreen(h.position.x,h.position.y,vp);
          mask(s.x,s.y,36*hm,36*hm);
          ctx.font='bold '+Math.round(12*hm)+'px sans-serif';
          const w=ctx.measureText(h.label).width+14*hm;
          const tipX=Math.max(6*hm, Math.min(vp.width-w-6*hm, s.x+14*hm));
          const tipY=Math.max(18*hm,Math.min(vp.height-8*hm,s.y-16*hm))-2*hm;
          mask(tipX+w/2,tipY,w+6*hm,28*hm);
          if(idle&&(h.id==='length'||!layerSet.has('turntable'))){
            ctx.font='bold '+Math.round(11*hm)+'px sans-serif';
            const tw=ctx.measureText(h.label).width;
            const pos=h.id==='length'?turntableLengthCaption(s.x,s.y,vp.width,vp.height,tw,Number(pm.pendulumLength)*getPixelsPerMeter(vp),hm):{x:s.x+10*hm,y:s.y+4*hm};
            mask(pos.x+tw/2,pos.y-4*hm,tw+6*hm,16*hm);
          }
        }
        ctx.restore();
      }
      // Default compact keeps its established inboard lane. In the wide
      // stock e=0 lesson the target stays on the right, so a stable left cue
      // avoids the right plate without flipping sides during playback.
      const b4StockInelasticCue=pm.restitution===0&&pm.massRatio===2&&pm.friction===0;
      const b4WideInelasticCue=p.meta.id==='builder-mechanics-lab'&&pm.scenario==='elastic-collision'&&
        b4StockInelasticCue&&vp.width>=1700&&vp.height>=900&&!showThreeRef.current&&scrub===null;
      // Medium classroom canvases can also bring either stock handle right
      // up to a wall. Stay on the old ink path unless the true plate intrudes.
      const b4AdaptiveRailCue=p.meta.id==='builder-mechanics-lab'&&pm.scenario==='elastic-collision'&&
        (b4StockInelasticCue||(pm.restitution===1&&pm.massRatio===1&&pm.friction===0))&&
        vp.width>=1400&&vp.height>=800&&!showThreeRef.current&&scrub===null;
      const collisionReadoutLane=(()=>{
        if(p.meta.id!=='builder-mechanics-lab'||pm.scenario!=='elastic-collision'||!cradleAutomatic||
          !drawState||(!cradleSafeRef.current?.collisionFixed&&!b4WideInelasticCue&&!b4AdaptiveRailCue)||!latestRef.current.presentationMode)return undefined;
        const bodies=(drawState as SandboxState).bodies;
        const left=bodies.find(b=>b.id==='left-wall'&&!b.dynamic&&b.shape==='box');
        const right=bodies.find(b=>b.id==='right-wall'&&!b.dynamic&&b.shape==='box');
        if(!left||!right)return undefined;
        return b4CollisionInboardLane(vp.width,worldToScreen(left.x+left.halfW,left.y,vp).x,
          worldToScreen(right.x-right.halfW,right.y,vp).x);
      })();
      const collisionMassCaption=(()=>{
        if(!collisionReadoutLane||masked)return null;
        const mass=(p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState,pm)?.find(h=>h.id==='mass-ratio');
        if(!mass)return null;
        const anchor=worldToScreen(mass.position.x,mass.position.y,vp),ppm=getPixelsPerMeter(vp);
        const balls=(drawState as SandboxState).bodies.filter(b=>b.dynamic&&b.shape==='ball').map(ball=>{
          const center=worldToScreen(ball.x,ball.y,vp);
          return b4PaintedBlockBox(center.x,center.y,ball.halfW*ppm,ball.halfH*ppm,0);
        });
        ctx.save();ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font='bold 11px sans-serif';
        const idle=ctx.measureText(mass.label);
        ctx.textBaseline='middle';ctx.font='bold 12px sans-serif';
        const hover=ctx.measureText(mass.label);
        ctx.restore();
        if (b4AdaptiveRailCue&&!cradleSafeRef.current?.collisionFixed&&!b4WideInelasticCue) {
          const {left,right}=collisionReadoutLane;
          const idleLeft=anchor.x+10-idle.actualBoundingBoxLeft;
          const idleRight=anchor.x+10+Math.max(idle.width,idle.actualBoundingBoxRight);
          const hoverWidth=hover.width+14;
          const hoverLeft=Math.max(6,Math.min(vp.width-hoverWidth-6,anchor.x+14));
          if(idleLeft>=left&&idleRight<=right&&hoverLeft>=left&&hoverLeft+hoverWidth<=right)return null;
        }
        return layoutB4CollisionMassCaption(collisionReadoutLane,anchor.x,anchor.y,vp.height,idle,hover,balls,b4StockInelasticCue&&(b4WideInelasticCue||b4AdaptiveRailCue)?"left":"right");
      })();
      const collisionHostObstacles=collisionMassCaption?.obstacles.map(b=>({x:b.left,y:b.top,width:b.right-b.left,height:b.bottom-b.top}));
      // The S02 readout is screen-space, not world-space. Keep it below the
      // fullscreen title and left of the formula card using the shell's layout
      // (left 68px, top 24px, formula width min(320px,38vw), right 24px).
      // S04's title uses the real overlapping header/panel lane. A portrait
      // docked formula sibling can briefly intersect the canvas by a border pixel;
      // it must not collapse the readout's horizontal allocation to the left edge.
      const directOrbitCandidate=p.meta.id==='stse-gravity-assist-rendezvous'&&!requestedStoryDeckRef.current?finiteLane():undefined;
      const directOrbitReadout=directOrbitCandidate&&directOrbitCandidate.right-directOrbitCandidate.left>=Math.min(220,vp.width*.6)
        ? directOrbitCandidate
        : directOrbitCandidate?orbitReadoutLaneRef.current??{left:16,right:Math.max(16,vp.width-16),top:12}:undefined;
      const presentationReadoutArea = (directOrbitReadout?{left:directOrbitReadout.left,right:directOrbitReadout.right,top:directOrbitReadout.top}:undefined) ?? deviceReadoutArea ?? (p.meta.id === 'stse-em-devices-suite' && latestRef.current.presentationMode
        ? {left: 68, right: Math.max(69, vp.width - Math.min(320, vp.width * 0.38) - 40), top: 88}
        : (p.meta.id === 'stse-gravity-assist-rendezvous' || p.meta.id === 'astro-orbital-mechanics') ? orbitReadoutLaneRef.current : collisionReadoutLane);
      // The normalized M11 reference circle is not physical apparatus. In
      // Bob-follow studio only, offer a measured, unobstructed HUD lane.
      // The effective world transform above still owns every physical point.
      const m11Follow = p.meta.id === 'mech-shm-resonance' && pm.mode === 'pendulum-compare' &&
        latestRef.current.activeFrameId === 'shm-bob' && !latestRef.current.presentationMode && layerSet.has('referenceCircle');
      const m11BobLayout=m11Follow?m11BobStudioCameraRef.current?.fit:undefined;
      const m11LegacyHost=m11Follow&&!m11BobLayout&&!masked&&!showFbd&&!strobe&&scrub===null&&measureTool==='none'
        ? readM11BobStudioHost(canvas,vp):undefined;
      const m11FollowHost=m11LegacyHost?{area:{left:12,right:m11LegacyHost.visible.right-12,top:72},
        obstacles:m11LegacyHost.obstacles.map(r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,width:r.right-r.left,height:r.bottom-r.top}))}:undefined;
      // W01 named slope-rule and its proven probe-only classroom lineage.
      // The preset selector remains custom after editing. No camera, SVG,
      // workbench, other preset or authored/manual/reference view is changed.
      const w01SlopePresentation=p.meta.id==='wave-vibration-coupling'&&pm.mode==='transverse'&&
        latestRef.current.presentationMode&&latestRef.current.activeFrameId==='ground'&&scrub===null&&
        !userTransformedViewRef.current&&!showThreeRef.current&&
        ((!requestedStoryDeckRef.current&&w01SlopeLineageRef.current)||w01WideStoryStock) ? (() => {
          const box=canvas.getBoundingClientRect(),shell=canvas.closest('[data-testid="app-shell"]');
          if(!shell||box.width<=0||box.height<=0)return undefined;
          const sx=vp.width/box.width,sy=vp.height/box.height,obstacles:LabelObstacle[]=[];
          for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls']){
            const r=shell.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
            if(!r||r.width<=0||r.height<=0||r.left>=box.right||r.right<=box.left||r.top>=box.bottom||r.bottom<=box.top)continue;
            obstacles.push({x:((r.left+r.right)/2-box.left)*sx,y:((r.top+r.bottom)/2-box.top)*sy,
              width:r.width*sx+4,height:r.height*sy+4});
          }
          return {markScale:classroomMarkScale(window.innerWidth,window.innerHeight),obstacles};
        })() : undefined;
      // A flat O01 contact keeps its physical camera. Only its compact direct
      // header captions see measured title/panel/controls rectangles.
      const o01DirectFlatContact=p.meta.id==='optics-wave-interference'&&pm.mode==='thin-film-wedge'&&
        pm.wedgeAngleDeg===0&&pm.defectMode==='flat'&&latestRef.current.presentationMode&&
        latestRef.current.activeFrameId==='ground'&&!requestedStoryDeckRef.current&&!userTransformedViewRef.current&&
        !showThreeRef.current&&scrub===null&&window.innerWidth>window.innerHeight;
      // Generated flat-contact Story uses a different Canvas lane from the
      // direct fullscreen lesson; only forward this flag to its own renderer.
      const o01FlatContactStoryRail=p.meta.id==='optics-wave-interference'&&pm.mode==='thin-film-wedge'&&
        pm.wedgeAngleDeg===0&&pm.defectMode==='flat'&&latestRef.current.presentationMode&&!!requestedStoryDeckRef.current&&
        latestRef.current.activeFrameId==='ground'&&!userTransformedViewRef.current&&!showThreeRef.current&&
        !masked&&scrub===null&&window.innerWidth<=1280&&window.innerHeight<=720;
      const o01FlatContactWideFont=o01DirectFlatContact&&!masked
        ? wideFlatContactCaptionFont(window.innerWidth,window.innerHeight):undefined;
      const o01FlatContactChrome=o01DirectFlatContact&&window.innerWidth<=1280&&window.innerHeight<=720
        ? (() => {
          const b=canvas.getBoundingClientRect(),shell=canvas.closest<HTMLElement>('[data-testid="app-shell"]');
          if(!shell||shell.dataset.appMode!=='stage'||shell.dataset.lessonSegment!==undefined||b.width<=0||b.height<=0)return undefined;
          const sx=vp.width/b.width,sy=vp.height/b.height;
          const read=(id:string)=>{
            const node=shell.querySelector<HTMLElement>('[data-testid="'+id+'"]');
            if(!node)return undefined;
            const style=getComputedStyle(node),r=node.getBoundingClientRect();
            if(style.visibility!=='visible'||Number(style.opacity)<=0||r.width<=0||r.height<=0)return undefined;
            return {left:(r.left-b.left)*sx,right:(r.right-b.left)*sx,top:(r.top-b.top)*sy,bottom:(r.bottom-b.top)*sy};
          };
          const title=read('fullscreen-title');
          if(!title)return undefined;
          const other=['fullscreen-formula','fullscreen-controls','right-control-panel','stage-tool-dock'].flatMap(id=>{
            const rect=read(id);return rect?[rect]:[];
          });
          return {title,other};
        })()
        : undefined;
      // Share only this paint's labels with the two witnessed E04 fallbacks.
      // If native forces are enabled the native path still owns all arrows.
      const inductionDrivenIdeal = p.meta.id === 'em-induction-double-rod' && isDrivenIdealSingleCapacitor(pm as InductionParams);
      const inductionFallbackLabelOptIn = p.meta.id === 'em-induction-double-rod' &&
        ((pm.rodMode === 'single' && pm.circuitLoad === 'battery') || inductionDrivenIdeal);
      const inductionIdealForceConnector = inductionDrivenIdeal && !masked && vp.width >= 1700 && vp.height >= 900 ? (() => {
        const h = (p as SimulationPluginV2<ParamRecord,unknown>).getControlHandles?.(drawState, pm)
          ?.find(x => x.id === 'external-force-rod1' && x.showWhenIdle !== false);
        if (!h?.origin) return undefined;
        const start = worldToScreen(h.origin.x,h.origin.y,vp);
        const end = worldToScreen(h.position.x,h.position.y,vp);
        const hm = classroomHandleMark(p.meta.id,vp),g = 3*hm,r = 16*hm;
        return [
          {left:Math.min(start.x,end.x)-g,right:Math.max(start.x,end.x)+g,top:Math.min(start.y,end.y)-g,bottom:Math.max(start.y,end.y)+g},
          {left:end.x-r,right:end.x+r,top:end.y-r,bottom:end.y+r}
        ];
      })():undefined;
      const inductionFallbackLabels: import('../stage/autoFbdLabelAvoidance.js').FbdLabelRect[] | undefined =
        inductionFallbackLabelOptIn && showFbd && !masked && !layerSet.has('forceVectors') ? [] : undefined;
      const finishCaptionPass = beginDirectCaptionPass(ctx, directScalarRoot.current, directScalarSurface.current);
      // The inner probe owns one synchronous t=0 paint on these surfaces.
      // It restores the outer scalar probe before any pointer label is drawn.
      let finishLabels=useMeasuredInk?reserveCaptionInk(ctx,vp.width,vp.height,boxes=>{
        for(const b of boxes)measuredPaintedInk.push({x:(b.l+b.r)/2,y:(b.t+b.b)/2,width:b.r-b.l,height:b.b-b.t});
      }):undefined;
      try {
      if (contactSharedLabels) {
        // Preserve the velocity and ground-friction layers; only the block
        // friction vector is already owned by the generic FBD overlay.
        (p as unknown as ContactStagePlugin).renderContactCanvas(ctx, drawState as BlockConveyorState, pm as BlockConveyorParams, { ...vp, theme: currentTheme }, layerSet, true, contactSharedLabels, contactFbdObstacles);
      } else if(p.meta.id==='mech-vertical-circular'&&!masked&&(showFbd||verticalBuiltinStory)){
        // The built-in Story may have a compact title/formula lane. The
        // apparatus camera and the text resolver need the same real host
        // occlusions; fitting physical bounds alone cannot constrain text.
        const verticalHostObstacles=verticalBuiltinStory?(()=>{
          const b=canvas.getBoundingClientRect();
          return Array.from(document.querySelectorAll('[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="story-hud"]'))
            .filter(el=>el.getClientRects().length).map(el=>{
              const r=el.getBoundingClientRect();
              const left=Math.max(0,r.left-b.left-6),right=Math.min(vp.width,r.right-b.left+6);
              const top=Math.max(0,r.top-b.top-6),bottom=Math.min(vp.height,r.bottom-b.top+6);
              return {x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top};
            }).filter(r=>r.width>0&&r.height>0);
        })():hostLabelObstacles;
        (p as unknown as VerticalStagePlugin).renderVerticalCanvas(ctx,drawState as VerticalCircularState,pm as VerticalCircularParams,{...vp,theme:currentTheme,hostLabelObstacles:verticalHostObstacles},layerSet,showFbd,showFbd&&showFbdComp);
      } else if(p.meta.id==='mech-conical-turntable'&&showFbd&&!masked){
        (p as unknown as TurntableStagePlugin).renderTurntableCanvas(ctx,drawState as ConicalTurntableState,pm as ConicalTurntableParams,{...vp,theme:currentTheme,...(m07HandleLayout>1?{hostLabelObstacles}:{})},layerSet,true,showFbdComp);
      } else {
        const m11ForcedGroundTheoryCard=p.meta.id==='mech-shm-resonance'&&(isExactM11Forced(pm)||isExactM11Undamped(pm))&&
          !latestRef.current.presentationMode&&!requestedStoryDeckRef.current&&
          latestRef.current.activeFrameId==='ground'&&!showThreeRef.current&&!userTransformedViewRef.current&&
          !masked&&!showFbd&&!strobe&&scrub===null&&measureTool==='none'&&!dragModeRef.current;
        const referenceChartLane = p.meta.id==='exp-mechanics-error-lab'&&!latestRef.current.presentationMode&&
          !requestedStoryDeckRef.current&&vp.width>=900
          ? (()=>{const r=canvas.getBoundingClientRect();const panel=latestRef.current.rightSidebarOpen?document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect():null;
             const right=panel&&panel.width>0?panel.left-r.left-20:vp.width-20;
             const native={left:Math.max(55,vp.width*.055),right:Math.min(vp.width-20,right)};
             const originX=worldToScreen(0,0,vp).x,ppm=getPixelsPerMeter(vp);
             if(!userTransformedViewRef.current&&scrub===null){
               x01ReferenceLaneRef.current={width:vp.width,height:vp.height,ppm,originX,lane:native};
               return native;
             }
             const base=x01ReferenceLaneRef.current;
             // A pan or zoom changes the same data-axis projection continuously,
             // instead of abruptly dropping the wide chart back to its old aspect.
             if(base&&base.width===vp.width&&base.height===vp.height&&base.ppm>0){
               const project=(x:number)=>originX+(x-base.originX)*ppm/base.ppm;
               return {left:project(base.lane.left),right:project(base.lane.right)};
             }
             return native;})():p.meta.id==='builder-circuit-mna'&&pm.topology==='divider-lamp'&&workbenchAutomatic&&
              !latestRef.current.presentationMode&&vp.width>=600&&latestRef.current.oscilloscopeCollapsed&&workbenchLaneRef.current!==null
                ? {left:0,right:workbenchLaneRef.current}:undefined;
        p.renderCanvas(ctx, drawState, pm, { ...vp, theme: currentTheme, canvasControlHandles: !masked, referenceChartLane, presentationReadoutArea: m11Follow ? m11FollowHost?.area : presentationReadoutArea,
          ...(hostOverlayOcclusionsRef.current.length > 0 ? { overlayOcclusions: hostOverlayOcclusionsRef.current } : {}),
          ...((measuredAdvancedCaption||measuredPaperCaption) ? { reportHostCaptionObstacle:(box:LabelObstacle)=>measuredPaintedInk.push(box) } : {}),
          ...(m11ForcedGroundTheoryCard ? { m11ForcedGroundTheoryCard:true } : {}),
          ...(m11StockView&&m11ForcedStory&&m11StockStoryCameraRef.current?.theoryCard
            ? { m11ForcedStoryTheoryCard:m11StockStoryCameraRef.current.theoryCard } : {}),
          ...(m11Follow ? { observationFrameId: 'shm-bob', hostLabelObstacles: m11FollowHost?.obstacles, m11BobStudioLayout: m11BobLayout } : {}),
          ...((p.meta.id==='mech-kinematics-chase'||p.meta.id==='stse-gravity-assist-rendezvous')&&!requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'&&scrub===null ? {directApparatusMarks:true}:{}),
          ...(orbitStockStory && vp.width<=1500 ? { orbitProgradeStoryClearance: true } : {}),
          ...((chaseStockStory||chaseBothLockCaption) && vp.width<=1150 ? { chaseCompactStockCaptionLane:true } : {}),
          ...(o01NewtonClassroom ? { o01NewtonClassroom } : {}),
          ...(o01FlatContactChrome ? { o01FlatContactChrome } : {}),
          ...(o01FlatContactWideFont ? { o01FlatContactWideFont } : {}),
          ...(o01FlatContactStoryRail ? { o01FlatContactStoryRail } : {}),
          ...(inductionFallbackLabels ? { inductionFallbackLabels } : {}),
          ...(inductionIdealForceConnector ? { inductionIdealForceConnector } : {}),
          ...(w01SlopePresentation ? { w01SlopePresentation } : {}), ...(waveLane?{hostLabelObstacles}:{}),
          ...(p.meta.id === B4_CLASSROOM_HAN_MODEL ? { b4StatusFontFamily: B4_CLASSROOM_HAN_FAMILY } : {}), ...(p.meta.id==='stse-gravity-assist-rendezvous'?{observationFrameId:latestRef.current.activeFrameId}:{}), ...(inductionAutomatic?{inductionLabelSafe:inductionSafeRef.current?.safe}:{}), ...(p.meta.id==='builder-optics-ray'&&pm.sceneMode==='tir-interface'&&workbenchAutomatic&&!latestRef.current.presentationMode?{opticalLabelRight:workbenchLaneRef.current??vp.width}:{}), ...(p.meta.id==='builder-composite-em-field'?{backgroundSymbolOcclusions:b1BackgroundOcclusionsRef.current}:{}), ...((p.meta.id==='mech-dynamic-equilibrium'||p.meta.id==='mech-spring-separation'||m07HandleLayout>1||measuredLaneModels.includes(p.meta.id))?{hostLabelObstacles}:{}), ...(collisionHostObstacles?{hostLabelObstacles:collisionHostObstacles}:{}) }, layerSet);
      }

      if (inductionFallbackLabels && inductionDrivenIdeal) {
        // This numeric handle is painted by the host *after* Auto-FBD.
        // Reserve its actual idle ink and hover plate, not just the plugin's
        // own labels. Both poses are reserved to prevent hover reflow.
        const handle = (p as SimulationPluginV2<ParamRecord, unknown>).getControlHandles?.(drawState, pm)
          ?.find(h => h.id === 'external-force-rod1');
        if (handle) {
          const anchor = worldToScreen(handle.position.x, handle.position.y, vp);
          const hm = classroomHandleMark(p.meta.id, vp);
          const layout = inductionForceReadoutLayout(pm as InductionParams, vp);
          ctx.save();
          ctx.font = `bold ${layout.fontSize}px sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          const ink = ctx.measureText(handle.label);
          const x = anchor.x + 10*hm;
          const y = anchor.y - layout.bottomRise - Math.max(0, ink.actualBoundingBoxDescent ?? layout.fontSize/4);
          inductionFallbackLabels.push({ left: x-ink.actualBoundingBoxLeft, right: x+ink.actualBoundingBoxRight,
            top: y-ink.actualBoundingBoxAscent, bottom: y+ink.actualBoundingBoxDescent });
          ctx.textBaseline = 'middle';
          const w = ctx.measureText(handle.label).width + 14*hm;
          const left = Math.max(6*hm, Math.min(vp.width-w-6*hm, anchor.x+14*hm));
          const cy = Math.max(6+layout.hoverHeight/2, Math.min(vp.height-6-layout.hoverHeight/2,
            anchor.y-layout.bottomRise-layout.hoverHeight/2));
          inductionFallbackLabels.push({ left, right: left+w, top: cy-layout.hoverHeight/2, bottom: cy+layout.hoverHeight/2 });
          inductionFallbackLabels.push({ left: anchor.x-16*hm, right: anchor.x+16*hm,
            top: anchor.y-16*hm, bottom: anchor.y+16*hm });
          ctx.restore();
        }
      }

      // An acknowledgement is produced only after the real selector drawing call.
      if (p.meta.id === 'stse-em-devices-suite' && pm.device === 'velocity-selector' &&
          typeof pm.eFieldVPerM === 'number' && typeof pm.bFieldT === 'number') {
        paintedSelectorRef.current = { canvas, state: drawState, params: pm, values: { eFieldVPerM: pm.eFieldVPerM, bFieldT: pm.bFieldT } };
      }

      // 壳层统一 Strobe 频闪打点叠加
      if (strobe && !masked && snapshotsRef.current.length > 2) {
        const currentT = frame ? frame.t : 0;
        const pxPerMeter = getPixelsPerMeter(vp);
        let lastMarkT = -1;
        ctx.save();
        for (const snap of snapshotsRef.current) {
          if (snap.t > currentT) break;
          if (snap.t - lastMarkT < 0.08) continue;
          lastMarkT = snap.t;
          const sxVal = snap.observables.x;
          const syVal = snap.observables.y;
          if (typeof sxVal === 'number' && typeof syVal === 'number') {
            ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
            ctx.beginPath();
            const point = worldToScreen(sxVal, syVal, vp);
            ctx.arc(point.x, point.y, 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      const v2 = p as SimulationPluginV2<ParamRecord, unknown>;
      // V2 Auto-FBD 受力矢量与正交分解叠绘
      if (showFbd && !masked && v2.getForceVectors) {
        const vectors = v2.getForceVectors(drawState, pm, layerSet);
        // E04 already draws these same collinear forces with its local
        // collision-aware labels. Keep the independent Auto-FBD control as
        // a fallback when the model's own force layer is hidden, not a duplicate.
        if(p.meta.id!=='mech-vertical-circular'&&p.meta.id!=='mech-conical-turntable'&&(p.meta.id!=='em-induction-double-rod'||!layerSet.has('forceVectors'))){
          renderAutoFbdToCanvas(ctx, {
            vectors,
            viewport: contactSharedLabels || p.meta.id==='mech-projectile-coupling' ? { ...vp, theme: currentTheme } : vp,
            paperContrast: p.meta.id==='mech-projectile-coupling',
            clampLabelToViewport:p.meta.id==='stse-tokamak-magnetic-mirror',
            frameOrigin: { x: 0, y: 0 },
            showComponents: showFbdComp,
            ...(inductionFallbackLabels?.length ? { nativeLabelObstacles: inductionFallbackLabels,
              labelBounds: (inductionAutomatic ? inductionSafeRef.current?.safe : undefined) } : {}),
            ...(contactSharedLabels ? { sharedLabels: contactSharedLabels, sharedObstacles: contactFbdObstacles } : {})
          });
        }
        if (vectors.length !== fbdCountRef.current) {
          fbdCountRef.current = vectors.length;
          setFbdCount(vectors.length);
        }
      } else if (fbdCountRef.current !== 0) {
        fbdCountRef.current = 0;
        setFbdCount(0);
      }

      if (contactSharedLabels) resolveAndDrawLabels(ctx, contactSharedLabels, vp.width, vp.height, contactFbdObstacles);

      finishLabels?.();finishLabels=undefined;
      // V2 画布直操手柄渲染
      if(p.meta.id==='stse-em-devices-suite')delete canvas.dataset.s02PaintedHandles;
      if (!masked && v2.getControlHandles) {
        const handles = visibleControlHandles(v2.getControlHandles(drawState, pm, vp),readDisplayedLayers());
        const visiblePfHandles = handles
          .map(h=>{const pt=worldToScreen(h.position.x,h.position.y,vp);return {id:h.id,label:h.label,x:Math.round(pt.x*10)/10,y:Math.round(pt.y*10)/10,idleVisible:h.showWhenIdle!==false};});
        if (visiblePfHandles.length > 0) {
          canvas.dataset.pfHandles = JSON.stringify(visiblePfHandles);
        } else {
          delete canvas.dataset.pfHandles;
        }
        if(p.meta.id==='stse-em-devices-suite'){
          const base=worldToScreen(0,0,vp),up=worldToScreen(0,1,vp);
          canvas.dataset.s02PaintedHandles=JSON.stringify({width:vp.width,height:vp.height,pixelsPerMeter:Math.abs(up.y-base.y),
            rows:handles.filter(h=>h.showWhenIdle!==false||h.id===hoveredHandleIdRef.current)
              .map(h=>({id:h.id,label:h.label,screen:worldToScreen(h.position.x,h.position.y,vp)}))});
        }
        // C02 paints anchored model labels rather than using the shared
        // resolver. Use their actual ink report, then place the two captions.
        // Do not feed the caption dimensions into pointer hit detection.
        if(measuredAdvancedCaption||measuredPaperCaption||useMeasuredInk){
          const markers=new Map(handles.map(h=>{
            const point=worldToScreen(h.position.x,h.position.y,vp);
            return [h.id,{x:point.x,y:point.y,width:32,height:32}] as const;
          }));
          const reserved:LabelObstacle[]=[...hostLabelObstacles,...measuredPaintedInk];
          for(const h of handles){
            if(useMeasuredInk){
              if(h.showWhenIdle===false&&h.id!==hoveredHandleIdRef.current)continue;
              if(!['carrier-initial-velocity','block-initial-velocity','initial-compression','pin-volume','carnot-t-hot','wave-probe','prescribed-speed'].includes(h.id))continue;
            }else if(measuredPaperCaption?h.id!=='tape-ruler-origin':!['double-pendulum-bob1','double-pendulum-bob2'].includes(h.id))continue;
            const point=worldToScreen(h.position.x,h.position.y,vp);
            // Own marker already has the helper's explicit radial gap.
            // Its redundant 32px square incorrectly rejected every 1.35x
            // position at 1733px; other markers remain reserved.
            const otherMarkers=[...markers].filter(([id])=>id!==h.id).map(([,box])=>box);
            const layout=layoutB5HandleCaption(ctx,vp,point,h.label,classroomHandleMark(p.meta.id,vp,h.id),[...reserved,...otherMarkers],measuredPaperCaption||useMeasuredInk?8:1);
            if(layout){measuredCaptionLayouts.set(h.id,layout);reserved.push(layout.obstacle);}
          }
        }
        ctx.save();
        for (const h of handles) {
          const hm=classroomHandleMark(p.meta.id,vp,h.id);
          const sPos = worldToScreen(h.position.x, h.position.y, vp);
          const hovered = h.id === hoveredHandleIdRef.current;
          // The stock E10 projection is a fixed comparison of the actual
          // v, B and a_L directions. Its vPerp parameter rail happens to end
          // exactly on the B arrowhead. Keep the same hit target and hover
          // control, but don't paint the idle rail over that teaching vector.
          const deck=requestedStoryDeckRef.current;
          const e10ProjectionHandle=p.meta.id==='em-3d-magnetic-fields'&&h.id==='particle-vperp'&&
            deck?.id==='e10-field-and-helix'&&(p as unknown as E10StagePlugin).storyDecks.includes(deck)&&
            pm.geometryType==='uniform-helix'&&pm.qOverM===1&&pm.uniformBz===2&&pm.vPerp===1.5&&pm.vParallel===1;
          const showHandle = (h.showWhenIdle !== false && !e10ProjectionHandle) || hovered;
          const dampedAngleInk=p.meta.id==='mech-shm-resonance'&&h.id==='initial-angle'&&isExactM11Damped(pm);
          const angleCaptionPx=dampedAngleInk?Math.max(13,Math.round(13*classroomMarkScale(vp.width,vp.height))):0;
          const angleClearance=dampedAngleInk ? .082*getPixelsPerMeter(vp)+12 : 0;
          const inboardCaption=h.id==='mass-ratio'?collisionMassCaption:null;
          // E04's shell handle shows the force magnitude, not the in-scene
          // arrow label. Match the scene typography and preserve its paper color.
          const inductionForceHandle = p.meta.id === 'em-induction-double-rod' && h.id === 'external-force-rod1';
          const inductionForceReadout = inductionForceHandle ? inductionForceReadoutLayout(pm as InductionParams, vp) : null;
          const atwoodMassText = p.meta.id === 'builder-mechanics-lab' && pm.scenario === 'atwood-constrained' && h.id === 'mass-ratio'
            ? b4AtwoodTypography(vp.width, vp.height) : null;
          // Incline mass typography is visual only. Use scenario, not the live
          // mass value, so the tooltip does not jump during a legitimate drag.
          const inclineMassText = p.meta.id === 'builder-mechanics-lab' && pm.scenario === 'incline-slide' &&
            h.id === 'mass-ratio' && vp.width >= 1400 && vp.height >= 850
            ? b4AtwoodTypography(vp.width, vp.height) : null;
          const paperHandleColor = currentTheme === 'projector'
            ? p.meta.id==='builder-composite-em-field' && h.id==='launch-velocity' ? '#166534'
              : p.meta.id==='builder-composite-em-field' && h.id==='field-scale' ? '#075985'
              : inductionForceHandle
              ? '#166534'
              : p.meta.id === 'stse-em-devices-suite' && h.id === 'device-b-field'
                ? '#075985'
                : p.meta.id === 'stse-em-devices-suite' && h.id === 'device-e-field'
                  ? '#92400e'
                  : p.meta.id === 'astro-orbital-mechanics' && h.id === 'periapsis-speed'
                    ? '#166534'
                    : p.meta.id === 'mech-spring-separation' && h.id === 'initial-compression'
                      ? '#075985'
                      : p.meta.id === 'modern-photoelectric-compton' && h.id === 'anode-voltage-point'
                        ? '#92400e'
                        : p.meta.id === 'modern-photoelectric-compton' && h.id === 'compton-scatter-angle'
                          ? '#7e22ce'
                          : p.meta.id === 'thermo-cycles-kinetic-md' && h.id === 'md-speed-scale'
                            ? '#92400e'
                            : p.meta.id === 'thermo-cycles-kinetic-md' && h.id === 'carnot-t-hot'
                              ? '#b91c1c'
                              : undefined
            : undefined;
          // S02 uses matching magnetic/electric cue colors on white Canvas.
          // The hover tooltip retains its bright semantic text on its dark card.
          const handleColor = currentTheme === 'projector' && atwoodMassText ? B4_ATWOOD_MASS_PAPER_INK : paperHandleColor ?? h.color ?? '#38bdf8';
          if (showHandle && hovered) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
            ctx.shadowColor = h.color ?? '#38bdf8';
            ctx.shadowBlur = 18*hm;
            ctx.beginPath();
            ctx.arc(sPos.x, sPos.y, 15*hm, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
          }
          if (showHandle && h.origin) {
            const sOrig = worldToScreen(h.origin.x, h.origin.y, vp);
            ctx.setLineDash([4*hm, 3*hm]);
            ctx.strokeStyle = handleColor;
            ctx.lineWidth = 1.6*hm;
            ctx.beginPath();
            ctx.moveTo(sOrig.x, sOrig.y);
            ctx.lineTo(sPos.x, sPos.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          if (showHandle) {
            ctx.fillStyle = handleColor;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2*hm;
            ctx.beginPath();
            const compactQuantumSample=p.meta.id==='modern-photoelectric-compton'&&h.id==='anode-voltage-point'&&getPixelsPerMeter(vp)<95&&getPixelsPerMeter(vp)>=40;
            // Keep the 14px pointer hit radius; the sampled point itself is smaller in the dense graph.
            ctx.arc(sPos.x, sPos.y, (compactQuantumSample&&!hovered?4: hovered ? 9 : 7)*hm, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (inductionForceReadout) {
              ctx.font = `bold ${inductionForceReadout.fontSize}px sans-serif`;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'alphabetic';
            } else if (atwoodMassText || inclineMassText) {
              const type = atwoodMassText ?? inclineMassText!;
              ctx.font = `bold ${hovered ? type.massHoverPx : type.massIdlePx}px sans-serif`;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'alphabetic';
            } else if(dampedAngleInk){
              ctx.font='bold '+angleCaptionPx+'px sans-serif';ctx.textAlign='left';ctx.textBaseline='alphabetic';
            } else {
              ctx.font = 'bold '+Math.round((hovered?12:11)*hm)+'px sans-serif';
              if(inboardCaption){ctx.textAlign='left';ctx.textBaseline='alphabetic';}
            }
          }
          const measuredCaption=measuredCaptionLayouts.get(h.id);
          if(showHandle&&measuredCaption&&(hovered||h.showLabelWhenIdle!==false)){
            const c=measuredCaption;
            ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';
            ctx.font=hovered?c.hoverFont:c.idleFont;
            if(hovered){
              ctx.fillStyle='rgba(11,15,23,.92)';ctx.beginPath();
              ctx.roundRect(c.x,c.y,c.width,c.height,c.radius);ctx.fill();
            }
            ctx.fillStyle=hovered?(h.color??'#7dd3fc'):currentTheme==='projector'?(measuredOrbitCaption?'#166534':(measuredAtomicCaption&&h.id==='probe-energy')||(measuredAdvancedCaption&&h.id==='double-pendulum-bob2')?'#92400e':'#075985'):handleColor;
            ctx.fillText(h.label,c.x+c.padding,c.y+c.height/2);ctx.restore();
            continue;
          }
          // S02's electric handle lies to the left of the chamber. Put its
          // label outside the field region, without changing the drag anchor.
          const sonicStockProbe = p.meta.id === 'wave-vibration-coupling' && h.id === 'wave-probe' &&
            Number(pm.sourceSpeedRatio) >= 1 && stockDopplerBeat(pm) !== null && readDisplayedLayers().has('probeParticle');
          const halfLifeControl=p.meta.id==='modern-nuclear-recoil-decay'&&h.id==='half-life-slider';
          const deviceFieldHandle=p.meta.id==='stse-em-devices-suite'&&(h.id==='device-b-field'||h.id==='device-e-field');
          const compactFusionHandle=p.meta.id==='stse-tokamak-magnetic-mirror'&&vp.width<=500&&latestRef.current.presentationMode;
          // Keep the angle annotation out of the Poincaré plot without moving the draggable bob.
          const pendulumSecondLabel = p.meta.id==='comp-chaos-normal-coriolis' && h.id==='double-pendulum-bob2' &&
            (vp.width<=500 || sPos.x + ctx.measureText(h.label).width + (hovered?28:10)*hm + 10 >=
              worldToScreen(Number(pm.l1M)+Number(pm.l2M)+.28,0,vp).x);
          // Fullscreen Bohr at 720p reserves the lower-right area for the
          // native presentation controls. The probe anchor stays unchanged.
          const bohrCompactHover=p.meta.id==='modern-rutherford-bohr'&&pm.mode==='bohr'&&h.id==='probe-energy'&&
            vp.width<=1300&&vp.height<=760&&latestRef.current.presentationMode;
          const e03CompactTiltedHover=p.meta.id==='em-ac-field-oscilloscope'&&pm.mode==='equivalent-gravity'&&
            h.id==='eq-bob'&&vp.width<=1240&&!latestRef.current.presentationMode&&Math.abs(Number(pm.eqFieldAccelX))>1e-9;
          // Keep the idle value by its true origin, but on the quiet side
          // of the friction arrow / off the pressure-axis 100 kPa tick.
          const compactCaption=vp.width<=1250&&vp.height<=700;
          const stillBlock=compactCaption&&p.meta.id==='mech-block-conveyor'&&h.id==='block-initial-velocity'&&
            pm.systemMode==='conveyor'&&Number(pm.blockInitialV)===0;
          const levelTube=compactCaption&&p.meta.id==='thermo-piston-gas-laws'&&h.id==='tube-tilt'&&Number(pm.tubeTiltDeg)===0;
          const labelOutsideLeft = stillBlock || bohrCompactHover || pendulumSecondLabel || compactFusionHandle || (p.meta.id === 'stse-em-devices-suite' && h.id === 'device-e-field') || (halfLifeControl && h.position.x>(halfLifeRail(vp).left+halfLifeRail(vp).right)/2);
          const springCompressionLabel = p.meta.id === 'mech-spring-separation' && h.id === 'initial-compression';
          // These diagrams already show the same values in dedicated anchored readouts.
          // Preserve the marker and full hover tooltip, not the duplicate label.
          const redundantAnchoredLabel = (
            // P has a separate causal-status label above the dot. Keep coordinates
            // available on hover without the idle green line over the envelope.
            sonicStockProbe ||
            (p.meta.id === 'comp-rigid-rolling-slip' && vp.width<=500 && ['initial-velocity','initial-omega'].includes(h.id) && readDisplayedLayers().has('main')) ||
            (p.meta.id === 'modern-photoelectric-compton' && ['anode-voltage-point','incident-wavelength','compton-scatter-angle'].includes(h.id) && readDisplayedLayers().has('apparatus')) ||
            (p.meta.id === 'thermo-cycles-kinetic-md' && ['md-speed-scale','carnot-t-hot'].includes(h.id) && readDisplayedLayers().has('mainView')) ||
            (p.meta.id === 'thermo-piston-gas-laws' && h.id === 'thermo-control') ||
            (p.meta.id === 'em-electrostatic-field' && pm.mode === 'dipole-point-charges' && ['q1-pos','q2-pos'].includes(h.id)) ||
            (p.meta.id === 'wave-vibration-coupling' && h.id === 'wave-probe' && ['transverse','standing'].includes(String(pm.mode)) && readDisplayedLayers().has('probeParticle')) ||
            (p.meta.id === 'mech-conical-turntable' && ['radius-a','radius-b'].includes(h.id) && readDisplayedLayers().has('turntable')) ||
            (p.meta.id === 'mech-collision-recoil' && h.id === 'impact-b' && readDisplayedLayers().has('construction')) ||
            (p.meta.id === 'exp-electrical-error-lab' && pm.mode==='caliper-micrometer' && ['vernier-jaw','micrometer-thimble'].includes(h.id) && readDisplayedLayers().has('main')) ||
            (p.meta.id === 'wave-2d-ripple-fdtd' && h.id === 'slit-sep' && readDisplayedLayers().has('waveField')) ||
            (p.meta.id === 'optics-wave-interference' && h.id === 'wavelength-tune')
          );
          if (showHandle && hovered) {
            const labelWidth = inboardCaption?.hover.width ?? (ctx.measureText(h.label).width + 14*hm);
            const preferredLabelX = sonicStockProbe ? sPos.x - labelWidth - 14*hm : labelOutsideLeft ? sPos.x - labelWidth - (halfLifeControl||deviceFieldHandle?14*hm:14) : sPos.x + 14*hm;
            const labelX = inboardCaption?.hover.left ?? Math.max(6*hm, Math.min(vp.width - labelWidth - 6*hm, preferredLabelX));
            const labelHeight = inboardCaption?.hover.height ?? inductionForceReadout?.hoverHeight ?? (atwoodMassText ?? inclineMassText)?.massHoverHeight ?? 22*hm;
            const labelCenterY = halfLifeControl ? Math.max(labelHeight/2+6,Math.min(vp.height-labelHeight/2-6,sPos.y)) : inboardCaption ? inboardCaption.hover.centerY : inductionForceReadout
              ? Math.max(6 + labelHeight / 2, Math.min(vp.height - 6 - labelHeight / 2,
                sPos.y - inductionForceReadout.bottomRise - labelHeight / 2))
              : atwoodMassText || inclineMassText
                ? Math.max(6 + labelHeight / 2, Math.min(vp.height - 6 - labelHeight / 2, sPos.y - 18))
                : sonicStockProbe
                  ? Math.max(labelHeight/2+6, Math.min(vp.height-labelHeight/2-6,sPos.y+18*hm+labelHeight/2))
                  : e03CompactTiltedHover ? Math.max(labelHeight/2+6,Math.min(vp.height-labelHeight/2-6,sPos.y+27*hm))
                  : Math.max(18*hm, Math.min(vp.height - 8*hm, sPos.y - 16*hm)) - 2*hm;
            ctx.fillStyle = 'rgba(11, 15, 23, 0.9)';
            ctx.beginPath();
            ctx.roundRect(labelX, labelCenterY - labelHeight / 2, labelWidth, labelHeight, 6*hm);
            ctx.fill();
            ctx.fillStyle = h.color ?? '#7dd3fc';
            if(halfLifeControl||deviceFieldHandle)ctx.textAlign='left';
            ctx.textBaseline = 'middle';
            ctx.fillText(h.label, inboardCaption?.hover.textX ?? labelX + 7*hm, labelCenterY);
            ctx.textBaseline = 'alphabetic';
          } else if(showHandle&&compactDeviceHandles&&deviceSafe&&deviceLane&&(h.id==='device-e-field'||h.id==='device-b-field')){
            // Both adjustable fields retain their full value/unit below the
            // compact apparatus instead of reserving two wide side gutters.
            // Only the idle caption moves; the real draggable rail and hover
            // tooltip retain their original positions and full text.
            const mark=classroomMarkScale(vp.width,vp.height);
            ctx.textAlign='center';ctx.textBaseline='alphabetic';
            ctx.fillStyle=currentTheme==='projector'?(h.id==='device-e-field'?'#92400e':'#075985'):(h.color??'#7dd3fc');
            ctx.fillText(h.label,(deviceLane.left+deviceLane.right)/2,deviceSafe.bottom+(h.id==='device-e-field'?16:34)*mark,deviceLane.right-deviceLane.left-8);
            ctx.textAlign='left';
          } else if (showHandle && h.showLabelWhenIdle!==false && !redundantAnchoredLabel) {
            // Keep the sampled voltage annotation off the I-U curve and axis.
            const isPhotoelectricSample = plugin.meta.id === 'modern-photoelectric-compton' && h.id === 'anode-voltage-point';
            const textMetrics = ctx.measureText(h.label);
            const textWidth = textMetrics.width;
            const launchHandleLabel = p.meta.id==='builder-composite-em-field'&&h.id==='launch-velocity';
            // E10's planar velocity handle sits on the axial field line.
            // Offset only the idle text, never the draggable point or vector.
            const magneticVelocityLabel = p.meta.id==='em-3d-magnetic-fields' && h.id==='particle-vperp';
            // S01 mirror spacing handle also lies on the horizontal magnetic axis.
            const mirrorSpacingLabel = p.meta.id==='stse-tokamak-magnetic-mirror' && h.id==='mirror-coil-span';
            const axisHandleLabel = magneticVelocityLabel || mirrorSpacingLabel;
            const turntableLengthLabel=p.meta.id==='mech-conical-turntable'&&h.id==='length';
            const lengthCaption=turntableLengthLabel?turntableLengthCaption(sPos.x,sPos.y,vp.width,vp.height,textWidth,Number(pm.pendulumLength)*getPixelsPerMeter(vp),hm):null;
            const odeInitialLabel=p.meta.id==='builder-custom-ode-lab'&&h.id==='initial-pos';
            const verticalStartLabel=p.meta.id==='mech-vertical-circular'&&h.id==='start-angle';
            const labelX = levelTube ? Math.max(6,sPos.x-textWidth-10*hm)
              : stillBlock ? Math.max(6,sPos.x-textWidth-22*hm)
              : odeInitialLabel?Math.max(6,Math.min(vp.width-textWidth-6,sPos.x+10+textWidth<=vp.width-6?sPos.x+10:sPos.x-10-textWidth)):dampedAngleInk
              ? Math.max(6,Math.min(vp.width-textWidth-6,sPos.x+angleClearance+textWidth<vp.width-6?sPos.x+angleClearance:sPos.x-angleClearance-textWidth))
              : lengthCaption?lengthCaption.x:axisHandleLabel ? Math.max(6, Math.min(vp.width-textWidth-6,compactFusionHandle?sPos.x-textWidth-10:sPos.x+10)) :
              (springCompressionLabel || launchHandleLabel) ? Math.max(6, Math.min(vp.width-textWidth-6,sPos.x-textWidth/2)) :
              verticalStartLabel ? sPos.x + 14*hm :
              labelOutsideLeft ? Math.max(6, sPos.x - (halfLifeControl||deviceFieldHandle?10*hm:10) - textWidth) : sPos.x + 10*hm;
            const labelY = levelTube ? Math.min(vp.height-6,sPos.y+36*hm)
              : compactFusionHandle&&fusionModel&&fusionPoints
              ? Math.max(14,Math.min(vp.height-6,fusionModel.fusionFlatScreenBounds(fusionPoints,vp).bottom+16))
              : lengthCaption?lengthCaption.y:inductionForceReadout
              ? sPos.y - inductionForceReadout.bottomRise - Math.max(0, textMetrics.actualBoundingBoxDescent ?? inductionForceReadout.fontSize / 4)
              : axisHandleLabel
                ? Math.max(14, Math.min(vp.height-6, sPos.y+22 <= vp.height-6 ? sPos.y+22 : sPos.y-14))
                : verticalStartLabel ? Math.max(16*hm, sPos.y - 11*hm)
                : sPos.y + ((atwoodMassText ?? inclineMassText)?.massBaseline ?? (launchHandleLabel ? 22 : isPhotoelectricSample || springCompressionLabel ? -12*hm : 4*hm));
            if(dampedAngleInk)ctx.fillStyle=currentTheme==='projector'?'#075985':'#bae6fd';
            if (inclineMassText && currentTheme === 'projector') ctx.fillStyle='#9d174d';
            if (magneticVelocityLabel && currentTheme === 'projector') ctx.fillStyle='#075985';
            if (mirrorSpacingLabel && currentTheme === 'projector') ctx.fillStyle='#92400e';
            if (turntableLengthLabel && hm>1 && currentTheme==='projector') ctx.fillStyle='#92400e';
            if(halfLifeControl||deviceFieldHandle){ctx.textAlign='left';ctx.textBaseline='alphabetic';if(halfLifeControl&&currentTheme==='projector')ctx.fillStyle='#92400e';}
            ctx.fillText(h.label, inboardCaption?.idle.x ?? labelX, inboardCaption?.idle.y ?? labelY);
          }
        }
        ctx.restore();
      }

      } finally { finishLabels?.();finishCaptionPass?.(); }
      // Atwood's engine caption is already in the first left lane. In the
      // compact studio keep COM/replay in later lanes rather than on top of
      // it or behind the floating inspector. These are screen-space only.
      const hasAutoFbdBadge = !latestRef.current.presentationMode && latestRef.current.autoFbdEnabled && !latestRef.current.poeMasked && fbdCountRef.current > 0;
      if (isB4AtwoodNarrowStudio(p.meta.id, pm.scenario, latestRef.current.presentationMode, window.innerWidth)) {
        atwoodHud = b4AtwoodStudioHudLanes(b4AtwoodTypography(vp.width, vp.height).statusBaseline,
          latestRef.current.activeFrameId !== 'ground', hasAutoFbdBadge);
      }
      // 若锁定在运动随动参考系，标注无遮挡角标提示
      if (latestRef.current.activeFrameId !== 'ground') {
        const scale=p.meta.id==='em-capacitor-millikan'?(p as unknown as CapacitorStagePlugin).displayLengthPerM:1;
        const text=p.meta.id==='em-capacitor-millikan'?
          '随动参考系 · 相对板间中面 y='+(frameOrigin.y/scale*1000).toFixed(3)+' mm（水平位置仅示意）':
          (p.meta.id==='stse-gravity-assist-rendezvous'||p.meta.id==='astro-orbital-mechanics')?`观察参考系 · 归一化坐标 (${frameOrigin.x.toFixed(2)}, ${frameOrigin.y.toFixed(2)})`:`随动参考系锁定: (${frameOrigin.x.toFixed(2)}, ${frameOrigin.y.toFixed(2)}) m`;
        const badgeY = atwoodHud?.referenceBaseline ?? (latestRef.current.presentationMode ? vp.height - 20 : (hasAutoFbdBadge ? 56 : 24));
        ctx.save();
        ctx.font = 'bold 12px monospace';
        const textWidth = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(11, 15, 23, 0.84)';
        ctx.beginPath();
        ctx.roundRect(12, badgeY - 14, textWidth + 14, 22, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.95)';
        ctx.fillText(text, 19, badgeY + 1);
        ctx.restore();
      }
    }

    // 回放时间游标提示
    if (scrub !== null && frame) {
      ctx.save();
      ctx.fillStyle = atwoodHud && currentTheme === 'projector' ? '#92400e' : 'rgba(251, 191, 36, 0.92)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      const replayText = isDemoTimeModel(p.meta.id)
        ? `演示回放 ${frame.t.toFixed(3)} s`
        : isReducedTimeModel(p.meta.id)
          ? `时间轴回放 t* = ${frame.t.toFixed(3)}（约化）`
          : `时间轴回放 t = ${frame.t.toFixed(3)} s`;
      let replayX = atwoodHud?.replay.x ?? vp.width - 210;
      if (!atwoodHud && !latestRef.current.presentationMode && latestRef.current.rightSidebarOpen) {
        const panel = canvas.closest('[data-testid="app-shell"]')?.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
        const box = canvas.getBoundingClientRect();
        if (panel?.width && box.width && panel.left < box.right && panel.bottom > box.top) {
          const ink = ctx.measureText(replayText);
          const right = (panel.left - box.left) * vp.width / box.width;
          replayX = Math.max(12, Math.min(replayX, right - ink.width - 14));
        }
      }
      ctx.fillText(replayText, replayX, atwoodHud?.replay.y ?? 28);
      ctx.restore();
    }

    ctx.restore();
    if (storyCameraCaptureRef) {
      const view = cameraToStoryView(cameraRef.current, baseVp, baseScaleRef.current);
      paintedFlatCameraRef.current = drawState !== null && validStoryView2D(view) && view.zoom >= 0.0001 && view.zoom <= 20
        ? { modelId: p.meta.id, frameId: latestRef.current.activeFrameId, params: pm, canvas, view } : null;
    }
    if(p.meta.id==='builder-optics-ray'&&frame&&drawState!==null){
      canvas.dataset.b3Rendered=JSON.stringify({t:frame.t,mode:pm.sceneMode,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.b3View=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,automatic:workbenchAutomatic,usableWidth:workbenchLaneRef.current});
    }
    else delete canvas.dataset.b3View;
    if(p.meta.id==='mech-kinematics-chase'&&frame&&drawState!==null){canvas.dataset.chaseRendered=JSON.stringify({t:frame.t,...p.engine.computeObservables(drawState,pm)});canvas.dataset.chaseViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,stockStory:chaseStockStory,safe:chaseSafeRef.current?.safe});canvas.dataset.chaseAutoFit=String(chaseAutomatic);}
    if(p.meta.id==='mech-dynamic-equilibrium'&&frame&&drawState!==null){const layers=readDisplayedLayers();canvas.dataset.equilibriumRendered=JSON.stringify({t:frame.t,...p.engine.computeObservables(drawState,pm)});canvas.dataset.equilibriumView=layers.has('angle-curve')?'angle-curve':layers.has('aux-circle')?'aux-circle':layers.has('triangle')?'triangle':'none';canvas.dataset.equilibriumViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});}
    // Exact canvas pose and simulation time for measured mechanics evidence.
    if(frame&&drawState!==null&&['mech-projectile-coupling','mech-vertical-circular','mech-collision-recoil','comp-rigid-rolling-slip'].includes(p.meta.id)){
      const automatic=projectileAutomatic||verticalAutomatic||collisionAutomatic||rollingAutomatic;
      canvas.dataset.measuredMechanics=JSON.stringify({model:p.meta.id,t:frame.t,physics:p.engine.computeObservables(drawState,pm),
        width:vp.width,height:vp.height,dpr:vp.dpr,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,automatic,lane:actualLane()});
    }
    if(p.meta.id==='mech-projectile-coupling'&&frame&&drawState!==null){canvas.dataset.projectileRendered=JSON.stringify({t:frame.t,mode:pm.mode,...p.engine.computeObservables(drawState,pm)});canvas.dataset.projectileViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.projectileAutoFit=String(projectileAutomatic);}
    if(p.meta.id==='em-induction-double-rod'&&frame&&drawState!==null){const model=p as unknown as InductionStagePlugin,ss=drawState as InductionState,pp=pm as InductionParams;
      canvas.dataset.inductionRendered=JSON.stringify({t:frame.t,rodMode:pp.rodMode,x1:ss.x1,x2:ss.x2,v1:ss.v1,v2:ss.v2,current:ss.current,railWidth:pp.railWidth,railWidth2:pp.railWidth2,magneticB:pp.magneticB});
      canvas.dataset.inductionView=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,bounds:model.inductionScreenBounds(ss,pp,vp,inductionAutomatic?inductionSafeRef.current?.safe:undefined),safe:inductionSafeRef.current?.safe});canvas.dataset.inductionAutoFit=String(inductionAutomatic);}
    if(p.meta.id==='mech-block-conveyor'&&frame&&drawState!==null){canvas.dataset.contactRendered=JSON.stringify({t:frame.t,mode:pm.systemMode,...p.engine.computeObservables(drawState,pm)});canvas.dataset.contactViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.contactAutoFit=String(contactAutomatic);}
    if(p.meta.id==='mech-vertical-circular'&&frame&&drawState!==null){canvas.dataset.verticalRendered=JSON.stringify({t:frame.t,mode:pm.trackMode,...p.engine.computeObservables(drawState,pm)});canvas.dataset.verticalViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.verticalAutoFit=String(verticalAutomatic);}
    if(p.meta.id==='mech-conical-turntable'&&frame&&drawState!==null){canvas.dataset.turntableRendered=JSON.stringify({t:frame.t,mode:pm.mode,...p.engine.computeObservables(drawState,pm)});canvas.dataset.turntableViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.turntableAutoFit=String(turntableAutomatic);}
    if(p.meta.id==='mech-spring-separation'&&frame&&drawState!==null){canvas.dataset.springRendered=JSON.stringify({t:frame.t,inclineDeg:pm.inclineDeg,initialComp:pm.initialComp,externalForce:pm.externalForce,...p.engine.computeObservables(drawState,pm)});canvas.dataset.springViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,stockStory:springHorizontalStory,inclineStockStory:springInclineStory,recontactStockStory:springRecontactStory,earlyStockStory:springEarlyStory,tangentStockStory:springTangentStory,immediateStockStory:springImmediateStory,safe:springSafeRef.current?.safe});canvas.dataset.springAutoFit=String(springAutomatic);}
    if(p.meta.id==='em-3d-magnetic-fields'&&frame&&drawState!==null){
      const s=drawState as Magnetic3dState,pp=pm as Magnetic3dParams,point=worldToScreen(s.position.z,s.position.y,vp);
      canvas.dataset.magneticRendered=JSON.stringify({t:s.t,geometryType:pp.geometryType,uniformBz:pp.uniformBz,qOverM:pp.qOverM,currentI:pp.currentI,vPerp:pp.vPerp,vParallel:pp.vParallel,radiusR:pp.radiusR,position:s.position,velocity:s.velocity,B:s.fieldDefined?s.bAtParticle:null,a:s.fieldDefined?s.lorentzForce:null,fieldDefined:s.fieldDefined,domainHalted:s.domainHalted,trailCount:s.trail.length});
      canvas.dataset.e10FlatProjection=JSON.stringify({point,radiusPx:Math.max(.033,.04*Math.max(.2,pp.radiusR))*getPixelsPerMeter(vp),width:vp.width,height:vp.height});
    }else{delete canvas.dataset.magneticRendered;delete canvas.dataset.e10FlatProjection;}
    if(p.meta.id==='em-wireframe-rotation'&&frame&&drawState!==null){
      const model=p as unknown as WireStagePlugin,st=drawState as WireframeState,b=model.wireDiagramBounds(st,pm as WireframeParams);
      canvas.dataset.wireRendered=JSON.stringify({t:frame.t,mode:pm.mode,loopShape:pm.loopShape,fieldProfile:pm.fieldProfile,magneticB:pm.magneticB,loopSizeL:pm.loopSizeL,omegaRadS:pm.omegaRadS,eventCount:st.events.length,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.wireView=JSON.stringify({bounds:b,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:wireSafeRef.current?.safe});
    }
    if(p.meta.id==='em-eddy-vortex-field'&&frame&&drawState!==null){
      const model=p as unknown as EddyStagePlugin,st=drawState as EddyVortexState,b=model.eddyDiagramBounds(st,pm as EddyVortexParams,vp);
      canvas.dataset.eddyRendered=JSON.stringify({t:frame.t,mode:pm.mode,cylinderRadiusR:pm.cylinderRadiusR,bDotRate:pm.bDotRate,particleChargeRatio:pm.particleChargeRatio,pendulumLengthL:pm.pendulumLengthL,eventCount:st.events.length,eventTime:st.events.at(-1)?.time,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.eddyView=JSON.stringify({bounds:b,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:eddySafeRef.current?.safe,stockStory:eddyStockStory,automatic:eddyAutomatic});
    }
    if(p.meta.id==='em-ac-generator-rms'&&frame&&drawState!==null){
      const model=p as unknown as GeneratorStagePlugin,b=model.generatorDiagramBounds(pm as AcGeneratorParams,vp.width/Math.max(1,vp.height)<.82||(vp.width<=500&&vp.height>=.8*vp.width));
      canvas.dataset.generatorRendered=JSON.stringify({t:frame.t,waveform:pm.waveform,freqHz:pm.freqHz,dutyCycleD:pm.dutyCycleD,loadR:pm.loadR,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.generatorView=JSON.stringify({bounds:b,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:generatorSafeRef.current?.safe,stockStory:generatorStockStory,automatic:generatorAutomatic});
    }
    if(p.meta.id==='wave-2d-ripple-fdtd'&&frame&&drawState!==null){
      const st=drawState as WaveFdtdState,model=p as unknown as RippleStagePlugin;
      canvas.dataset.rippleRendered=JSON.stringify({outerTime:frame.t,mode:pm.mode,waveSpeed:pm.waveSpeed,amplitude:pm.amplitude,wavelengthCells:pm.wavelengthCells,slitWidthCells:pm.slitWidthCells,slitSepCells:pm.slitSepCells,refractiveIndexN:pm.refractiveIndexN,geometry:st.geometry,nx:st.nx,ny:st.ny,wallI:st.wallI,screenI:st.screenI,screenIntensity:Array.from(st.screenIntensity),screenField:Array.from({length:st.ny},(_,j)=>st.fieldSnapshot[j*st.nx+st.screenI]),...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.rippleView=JSON.stringify({bounds:model.rippleDiagramBounds(),width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:rippleSafeRef.current?.safe,automatic:rippleAutomatic});
    }
    if(p.meta.id==='wave-vibration-coupling'&&frame&&drawState!==null){
      const st=drawState as WaveCouplingState,model=p as unknown as WaveStagePlugin;
      canvas.dataset.waveRendered=JSON.stringify({t:frame.t,mode:pm.mode,amplitude:pm.amplitude,frequency:pm.frequency,wavelength:pm.wavelength,direction:pm.direction,causalFront:pm.causalFront,probeX:pm.probeX,receiverY:pm.probeY,sourceSeparation:pm.sourceSeparation,phaseDiffDeg:pm.phaseDiffDeg,sourceSpeedRatio:pm.sourceSpeedRatio,retardedTimes:st.retardedTimes,wavefronts:st.wavefronts,historyLast:st.probeHistory.at(-1),...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.waveView=JSON.stringify({bounds:model.waveDiagramBounds(pm as WaveCouplingParams),width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:waveSafeRef.current?.safe,automatic:waveAutomatic});
    }
    if(p.meta.id==='em-lc-rlc-oscillation'&&frame&&drawState!==null){
      const model=p as unknown as LcStagePlugin,b=model.lcDiagramBounds();
      canvas.dataset.lcRendered=JSON.stringify({t:frame.t,mode:pm.mode,inductanceH:pm.inductanceH,capacitanceF:pm.capacitanceF,resistanceR:pm.resistanceR,initialChargeC:pm.initialChargeC,driveVoltAmpUm:pm.driveVoltAmpUm,driveOmega:pm.driveOmega,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.lcView=JSON.stringify({bounds:b,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:lcSafeRef.current?.safe,automatic:lcAutomatic,stockStory:lcStockStory});
    }
    if(p.meta.id==='stse-gravity-assist-rendezvous'&&frame&&drawState!==null){canvas.dataset.orbitCompareRendered=JSON.stringify({mode:pm.mode,flybySide:pm.flybySide,rendezvousBurn:pm.rendezvousBurn,outerTime:frame.t,observationFrame:latestRef.current.activeFrameId,frameOrigin,
      trailCount:(drawState as GravityAssistRendezvousState).trail.length,
      trailStart:(drawState as GravityAssistRendezvousState).trail[0]?.t,
      readoutLane:orbitReadoutLaneRef.current,...p.engine.computeObservables(drawState,pm)});canvas.dataset.orbitCompareViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,stockStory:orbitStockStory,observationFrame:latestRef.current.activeFrameId,frameOrigin,projectionOrigin});}
    if(p.meta.id==='stse-em-launch-regen-brake'&&pm.mode==='regen-brake'&&frame&&drawState!==null){canvas.dataset.regenRendered=JSON.stringify({mode:pm.mode,v0Mps:pm.v0Mps,loadResOhm:pm.loadResOhm,mechBrakeN:pm.mechBrakeN,aeroDragCoeff:pm.aeroDragCoeff,outerTime:frame.t,...p.engine.computeObservables(drawState,pm)});}
    if(p.meta.id==='stse-em-devices-suite'&&frame&&drawState!==null){canvas.dataset.deviceRendered=JSON.stringify({device:pm.device,demoTime:frame.t,...p.engine.computeObservables(drawState,pm),...(pm.device==='cyclotron'?{cyclotronAnalyticalEnergyJ:(drawState as EmDevicesState).cyclotronAnalyticalEnergyJ}:{})});if(deviceFrame&&deviceSafe){const b=deviceFrame.bounds,a=worldToScreen(b.minX,b.maxY,vp),z=worldToScreen(b.maxX,b.minY,vp);canvas.dataset.deviceFraming=JSON.stringify({automatic:deviceAutomatic,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,bounds:{left:a.x,right:z.x,top:a.y,bottom:z.y},lane:deviceSafe,readout:deviceReadoutArea});}else delete canvas.dataset.deviceFraming;}else delete canvas.dataset.deviceFraming;
    if(p.meta.id==='modern-nuclear-recoil-decay'&&frame&&drawState!==null){canvas.dataset.nuclearRendered=JSON.stringify({...pm,outerTime:frame.t,...p.engine.computeObservables(drawState,pm)});const b=nuclearClassroomBounds(pm.mode,vp),a=worldToScreen(b.minX,b.maxY,vp),z=worldToScreen(b.maxX,b.minY,vp);canvas.dataset.nuclearFraming=JSON.stringify({automatic:nuclearAutomatic,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,bounds:{left:a.x,right:z.x,top:a.y,bottom:z.y},lane:nuclearLane(),stockStory:nuclearStockStory});}else delete canvas.dataset.nuclearFraming;
    if(p.meta.id==='modern-rutherford-bohr'&&frame&&drawState!==null){canvas.dataset.atomicRendered=JSON.stringify({...pm,outerTime:frame.t,...p.engine.computeObservables(drawState,pm)});}
    if(p.meta.id==='modern-photoelectric-compton'&&frame&&drawState!==null){
      const s=drawState as PhotoelectricComptonState;canvas.dataset.quantumRendered=JSON.stringify({...pm,outerTime:frame.t,...p.engine.computeObservables(s,pm)});
      canvas.dataset.quantumView=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,bounds:presentationDiagramBounds(p.meta.id,pm,vp)});
    }
    if(p.meta.id==='exp-mechanics-error-lab'){
      canvas.dataset.x01DirectViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
    }else if(canvas.dataset.x01DirectViewport){
      delete canvas.dataset.x01DirectViewport;
    }
    if(p.meta.id==='thermo-cycles-kinetic-md'&&frame&&drawState!==null){
      const s=drawState as ThermoCycleMdState;
      canvas.dataset.thermalView=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,bounds:thermalReferenceAutomatic?thermalReferenceBounds(pm.mode):presentationDiagramBounds(p.meta.id,pm,vp),automatic:thermalReferenceAutomatic||denseWorkbenchAutomatic});
      const layers=readDisplayedLayers(),active=!masked&&!latestRef.current.isPlaying&&scrub===null&&frame.t===0;
      const thermal=p as SimulationPluginV2<ParamRecord,unknown>;
      const liveHandles=active?visibleControlHandles(thermal.getControlHandles?.(drawState,pm,vp)??[],layers):[];
      canvas.dataset.thermalDirectViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
      canvas.dataset.thermalDirectTargets=JSON.stringify({time:frame.t,playing:latestRef.current.isPlaying,scrub,masked,layers:[...layers],
        handles:liveHandles.map(h=>({id:h.id,world:h.position,screen:worldToScreen(h.position.x,h.position.y,vp)}))});
      canvas.dataset.thermalRendered=JSON.stringify({...pm,outerTime:frame.t,cycle:s.cycle,initialKineticEnergy:s.initialKineticEnergy,boxSize:s.boxSize,gasSpeeds:s.particles.filter(q=>q.mass===1).map(q=>Math.hypot(q.vx,q.vy)),pollenCount:s.particles.filter(q=>q.mass>2).length,wallGap:s.particles.reduce((m,q)=>Math.min(m,q.x-q.radius,q.y-q.radius,s.boxSize-q.x-q.radius,s.boxSize-q.y-q.radius),s.boxSize),trailCount:s.brownianTrail.length,...p.engine.computeObservables(drawState,pm)});
    }
    if(p.meta.id==='thermo-piston-gas-laws'&&frame&&drawState!==null){
      const s=drawState as ThermoGasState;
      const layers=readDisplayedLayers(),active=!masked&&!latestRef.current.isPlaying&&scrub===null&&frame.t===0;
      const thermodynamics=p as SimulationPluginV2<ParamRecord,unknown>;
      const handles=active?visibleControlHandles(thermodynamics.getControlHandles?.(drawState,pm,vp)??[],layers):[];
      canvas.dataset.thermoDirectViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
      canvas.dataset.thermoDirectTargets=JSON.stringify({time:frame.t,playing:latestRef.current.isPlaying,scrub,masked,layers:[...layers],
        handles:handles.map(h=>({id:h.id,world:h.position,screen:worldToScreen(h.position.x,h.position.y,vp)}))});
      canvas.dataset.thermoRendered=JSON.stringify({...pm,outerTime:frame.t,pvHistory:s.pvHistory,pumpStages:s.pumpStages,events:s.events,...p.engine.computeObservables(drawState,pm)});
    }
    if(p.meta.id==='optics-wave-interference'&&frame&&drawState!==null){
      if(pm.mode==='single-slit-grating')canvas.dataset.o01GratingViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,dpr:vp.dpr});
      else if(canvas.dataset.o01GratingViewport)delete canvas.dataset.o01GratingViewport;
      canvas.dataset.waveOpticsRendered=JSON.stringify({...pm,outerTime:frame.t,...p.engine.computeObservables(drawState,pm)});
      const optics=p as SimulationPluginV2<ParamRecord,unknown>,layers=readDisplayedLayers();
      const direct=frame.t===0&&!masked&&!latestRef.current.isPlaying&&scrub===null;
      const handles=direct?visibleControlHandles(optics.getControlHandles?.(drawState,pm,vp)??[],layers):[];
      canvas.dataset.o01DirectTargets=JSON.stringify({mode:pm.mode,time:frame.t,masked,layers:[...layers],
        viewport:{width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY},
        handles:handles.map(h=>({id:h.id,world:h.position,screen:worldToScreen(h.position.x,h.position.y,vp)}))});
    }
    if(p.meta.id==='em-transformer-grid'&&frame&&drawState!==null){
      const model=p as unknown as TransformerStagePlugin,b=model.transformerDiagramBounds(vp,pm as TransformerGridParams);
      canvas.dataset.transformerRendered=JSON.stringify({t:frame.t,mode:pm.mode,sourceU0:pm.sourceU0,primaryR0:pm.primaryR0,n1Ratio:pm.n1Ratio,n2Ratio:pm.n2Ratio,n3Ratio:pm.n3Ratio,loadR2:pm.loadR2,loadR3:pm.loadR3,baselineParallelUsers:pm.baselineParallelUsers,parallelUsersCount:pm.parallelUsersCount,branch3Closed:pm.branch3Closed,genPowerKw:pm.genPowerKw,stepUpRatioK1:pm.stepUpRatioK1,lineResistanceR:pm.lineResistanceR,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.transformerView=JSON.stringify({bounds:b,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:transformerSafeRef.current?.safe});
    }
    if(p.meta.id==='em-ac-field-oscilloscope'&&frame&&drawState!==null){
      const model=p as unknown as AcStagePlugin,st=drawState as AcScopeState,b=model.acDiagramBounds(st,pm as AcScopeParams);
      canvas.dataset.acRendered=JSON.stringify({t:frame.t,mode:pm.mode,periodT:pm.periodT,accelA0:pm.accelA0,uAccelV:pm.uAccelV,phaseDeltaDeg:pm.phaseDeltaDeg,eqFieldAccelX:pm.eqFieldAccelX,eqFieldAccelY:pm.eqFieldAccelY,trailCount:st.scopeTrail.length,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.acView=JSON.stringify({bounds:b,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:acSafeRef.current?.safe});
    }
    if(p.meta.id==='em-capacitor-millikan'&&frame&&drawState!==null){
      const model=p as unknown as CapacitorStagePlugin;
      ctx.save();const layout=model.capacitorLayout(drawState as CapacitorMillikanState,pm as CapacitorMillikanParams,vp,readDisplayedLayers(),(text,font)=>{ctx.font=font;return ctx.measureText(text).width;});ctx.restore();
      canvas.dataset.capacitorView=JSON.stringify({scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,width:vp.width,height:vp.height,boxes:layout.boxes,automatic:capacitorAutomatic,stockStory:capGeneratedStockStory,safe:capacitorSafeRef.current?.safe});
      canvas.dataset.capacitorRendered=JSON.stringify({t:frame.t,switchMode:pm.switchMode,groundMode:pm.groundMode,sourceVoltageU0:pm.sourceVoltageU0,distanceMm:pm.distanceMm,areaRatioS:pm.areaRatioS,dielectricEr:pm.dielectricEr,oilDropEnabled:pm.oilDropEnabled,dropChargeSteps:pm.dropChargeSteps,...p.engine.computeObservables(drawState,pm)});}
    if(p.meta.id==='em-electrostatic-field'&&frame&&drawState!==null){canvas.dataset.electroView=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.electroRendered=JSON.stringify({t:frame.t,mode:pm.mode,q1MicroC:pm.q1MicroC,q2MicroC:pm.q2MicroC,phiA:pm.phiA,phiB:pm.phiB,phiC:pm.phiC,testChargeRatio:pm.testChargeRatio,uAccelV:pm.uAccelV,uDeflectV:pm.uDeflectV,...p.engine.computeObservables(drawState,pm)});}
    if(p.meta.id==='mech-shm-resonance'&&frame&&drawState!==null){const b=pendulumDirectBounds(Number(pm.lengthL),String(pm.mode),Number(pm.initialAngleDeg)),l=worldToScreen(b.minX,b.maxY,vp),r=worldToScreen(b.maxX,b.minY,vp);canvas.dataset.pendulumFraming=JSON.stringify({automatic:pendulumAutomatic,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,width:vp.width,height:vp.height,bounds:{left:l.x,top:l.y,right:r.x,bottom:r.y},lane:pendulumLane()});}else delete canvas.dataset.pendulumFraming;
    if(p.meta.id==='mech-shm-resonance'&&frame&&drawState!==null)canvas.dataset.shmRendered=JSON.stringify({t:frame.t,mode:pm.mode,lengthL:pm.lengthL,initialAngleDeg:pm.initialAngleDeg,gravityG:pm.gravityG,massM:pm.massM,dampingGamma:pm.dampingGamma,driveAccelAmp:pm.driveAccelAmp,driveOmega:pm.driveOmega,...p.engine.computeObservables(drawState,pm)});
    if(p.meta.id==='mech-collision-recoil'&&frame&&drawState!==null){canvas.dataset.collisionRendered=JSON.stringify({t:frame.t,mode:pm.mode,impactParamB:pm.impactParamB,blockLength:pm.blockLength,v10:pm.v10,dragForceF:pm.dragForceF,...p.engine.computeObservables(drawState,pm)});canvas.dataset.collisionViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.collisionAutoFit=String(collisionAutomatic);canvas.dataset.collisionSafe=JSON.stringify(collisionSafeRef.current?.safe??null);canvas.dataset.collisionBoundsFit=String(collisionAutomatic&&!!collisionSafeRef.current&& (p as unknown as CollisionStagePlugin).collisionBoundsFit(drawState as CollisionRecoilState,pm as CollisionRecoilParams,vp,collisionSafeRef.current.safe));}
    if(p.meta.id==='mech-constrained-velocity'&&frame&&drawState!==null){canvas.dataset.constrainedRendered=JSON.stringify({t:frame.t,mode:pm.mode,...p.engine.computeObservables(drawState,pm)});canvas.dataset.constrainedViewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.constrainedAutoFit=String(constrainedAutomatic);}
    if(frame&&drawState!==null&&(p.meta.id==='comp-chaos-normal-coriolis'||p.meta.id==='comp-relativity-quantum-tunneling')){
      const advanced=p.meta.id==='comp-chaos-normal-coriolis';
      const bounds=advanced?(p as unknown as AdvancedStagePlugin).advancedViewBounds(drawState as ChaosNormalCoriolisState,pm as ChaosNormalCoriolisParams,vp):(p as unknown as RelativityStagePlugin).relativityViewBounds(pm as RelativityQuantumParams,vp);
      canvas.dataset.referenceLane=JSON.stringify({model:p.meta.id,t:frame.t,mode:pm.mode,bounds,lane:actualLane(),automatic:advanced?advancedAutomatic:relativityAutomatic,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
    }else delete canvas.dataset.referenceLane;
    if(p.meta.id==='builder-custom-ode-lab'&&frame&&drawState!==null){
      canvas.dataset.odeRendered=JSON.stringify({t:frame.t,template:pm.template,...p.engine.computeObservables(drawState,pm)});
      const model=p as unknown as B5StagePlugin,pp=pm as CustomOdeParams,ss=drawState as CustomOdeState;
      const bounds=model.b5DisplayBounds(pp,ss),chartBounds=model.b5ChartBounds(pp,ss),ordinateScale=model.b5ChartOrdinateScale(pp);
      canvas.dataset.odeView=JSON.stringify({bounds,chartBounds,ordinateScale,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,safe:b5SafeRef.current?.safe,automatic:b5Automatic});
      const a=worldToScreen(chartBounds.minX,chartBounds.maxY,vp),b=worldToScreen(chartBounds.maxX,chartBounds.minY,vp);
      canvas.dataset.referenceLane=JSON.stringify({model:p.meta.id,t:frame.t,mode:pp.template,bounds:{left:a.x,right:b.x,top:a.y,bottom:b.y},lane:actualLane(),automatic:b5Automatic,width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,ordinateScale,physics:p.engine.computeObservables(drawState,pm)});
    }
    if(p.meta.id==='builder-mechanics-lab'&&frame&&drawState!==null){
      canvas.dataset.b4Rendered=JSON.stringify({t:frame.t,scenario:pm.scenario,...p.engine.computeObservables(drawState,pm)});canvas.dataset.b4Viewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});canvas.dataset.b4AutoFit=String(cradleAutomatic);
    }
    if(p.meta.id==='builder-circuit-mna'&&frame&&drawState!==null){
      canvas.dataset.b2Rendered=JSON.stringify({t:frame.t,topology:pm.topology,...p.engine.computeObservables(drawState,pm)});
      canvas.dataset.b2View=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,automatic:workbenchAutomatic,usableWidth:workbenchLaneRef.current});
    }
    else delete canvas.dataset.b2View;
    if(p.meta.id==='astro-orbital-mechanics'&&frame&&drawState!==null){
      const model=p as unknown as OrbitStagePlugin;
      canvas.dataset.m10Rendered=JSON.stringify(model.orbitRenderSnapshot(drawState as AstroOrbitalState,pm as AstroOrbitalParams,readDisplayedLayers()));
      canvas.dataset.m10Viewport=JSON.stringify({width:vp.width,height:vp.height,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY,openAutomatic:m10OpenAutomatic,safe:m10OpenAutomatic?m10OpenSafeRef.current?.safe:undefined});
      if(pm.mode==='binary-lagrange')canvas.dataset.m10BinaryView=JSON.stringify({automatic:m10BinaryAutomatic,radius:m10BinaryRadius,safe:m10BinarySafeRef.current?.safe,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
      else delete canvas.dataset.m10BinaryView;
      if(pm.mode==='hohmann-transfer')canvas.dataset.m10HohmannView=JSON.stringify({automatic:m10HohmannAutomatic,safe:m10HohmannSafeRef.current?.safe,scale:vp.scale,offsetX:vp.offsetX,offsetY:vp.offsetY});
      else delete canvas.dataset.m10HohmannView;
    }
    if(fusionModel&&fusionPoints&&frame){
      canvas.dataset.s01ScreenBounds=JSON.stringify(fusionModel.fusionFlatScreenBounds(fusionPoints,viewportRef.current));
      canvas.dataset.s01AutoFit=String(fusionAutomatic);
      canvas.dataset.s01Time=String(frame.t);
      const f=drawState as TokamakMirrorState;
      canvas.dataset.s01Rendered=JSON.stringify({t:f.t,position:f.position,velocity:f.velocity,bField:f.bField,escaped:f.escaped,reflectionCount:f.reflectionCount,escapeEvent:f.escapeEvent,lastReflection:f.lastReflection,trailLength:f.trail.length,muDev:f.maxMuRelDev,vParallel:(f.velocity.x*f.bField.x+f.velocity.y*f.bField.y+f.velocity.z*f.bField.z)/Math.max(1e-12,Math.hypot(f.bField.x,f.bField.y,f.bField.z)),mode:pm.mode});
    }
    if(p.meta.id==='builder-composite-em-field'&&frame){
      const v=vp;
      canvas.dataset.b1AutoFit=String(b1Automatic);
      canvas.dataset.b1Viewport=JSON.stringify({scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY,width:v.width,height:v.height});
      canvas.dataset.b1Time=String(frame.t);
    }
  };

  const syncingPlotRef = useRef(false);
  const syncUPlotData = (force = false, liveTail?: SnapshotFrame) => {
    const plot = uplotInstanceRef.current;
    if (!plot || latestRef.current.oscilloscopeCollapsed) return;
    const now = performance.now();
    if (!force && !liveTail && now - lastPlotSyncMsRef.current < 50) return;
    const recorded = snapshotsRef.current;
    // The display may pin the current render sample without adding it to export/history.
    const snaps = withDisplayTail(recorded, liveTail);
    const { channelA: chA, channelB: chB } = latestRef.current;
    const ts: number[] = new Array(snaps.length);
    const circuit=latestRef.current.plugin.meta.id==='builder-circuit-mna';
    const x01Scope=latestRef.current.plugin.meta.id==='exp-mechanics-error-lab'&&latestRef.current.params.scenario!=='synthetic-tape';
    const mechanics=x01Scope||['comp-relativity-quantum-tunneling','comp-chaos-normal-coriolis','comp-rigid-rolling-slip','builder-mechanics-lab','mech-kinematics-chase','mech-dynamic-equilibrium','mech-constrained-velocity','mech-projectile-coupling','mech-block-conveyor','mech-vertical-circular','mech-conical-turntable','mech-spring-separation','mech-collision-recoil','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-lc-rlc-oscillation','em-3d-magnetic-fields','wave-vibration-coupling','wave-2d-ripple-fdtd','thermo-piston-gas-laws','thermo-cycles-kinetic-md','modern-rutherford-bohr','modern-nuclear-recoil-decay'].includes(latestRef.current.plugin.meta.id)||latestRef.current.plugin.meta.id==='builder-custom-ode-lab'||latestRef.current.plugin.meta.id==='stse-gravity-assist-rendezvous'||(latestRef.current.plugin.meta.id==='stse-em-launch-regen-brake'&&latestRef.current.params.mode==='regen-brake');
    const seriesA: (number|null)[] = new Array(snaps.length);
    const seriesB: (number|null)[] = new Array(snaps.length);
    for (let i = 0; i < snaps.length; i++) {
      const s = snaps[i]!;
      ts[i] = s.t;
      seriesA[i] = chA ? (s.observables[chA] ?? (circuit||mechanics?null:0)) : (circuit||mechanics?null:0);
      seriesB[i] = chB ? (s.observables[chB] ?? (circuit||mechanics?null:0)) : (circuit||mechanics?null:0);
    }
    syncingPlotRef.current = true;
    try { plot.setData([ts, seriesA, seriesB]); }
    finally { syncingPlotRef.current = false; }
    // Update only the instrument DOM, not React state on every animation frame.
    if (uplotWrapRef.current) {
      uplotWrapRef.current.dataset.sampleCount = String(plot.data[0].length);
      uplotWrapRef.current.dataset.plotChannelA = chA;
      uplotWrapRef.current.dataset.plotChannelB = chB;
      if(x01Scope)uplotWrapRef.current.dataset.x01LastSample=JSON.stringify({t:plot.data[0].at(-1)??null,a:plot.data[1]?.at(-1)??null,b:plot.data[2]?.at(-1)??null});
      // Read the actual chart data, not the latest engine state, for the E04 sampling gate.
      if(latestRef.current.plugin.meta.id==='em-induction-double-rod'){
        uplotWrapRef.current.dataset.e04LastSample=JSON.stringify({t:plot.data[0].at(-1)??null,a:plot.data[1]?.at(-1)??null,b:plot.data[2]?.at(-1)??null});
      }else delete uplotWrapRef.current.dataset.e04LastSample;
      if(latestRef.current.plugin.meta.id==='mech-dynamic-equilibrium'&&latestRef.current.params.mode==='active-pulley-knot'){
        uplotWrapRef.current.dataset.pulleyLiveSample=JSON.stringify({t:plot.data[0].at(-1)??null,a:plot.data[1]?.at(-1)??null,b:plot.data[2]?.at(-1)??null});
      }else delete uplotWrapRef.current.dataset.pulleyLiveSample;
      const idNow = latestRef.current.plugin.meta.id;
      const isHeroScope = idNow === 'em-induction-double-rod' || idNow === 'stse-em-devices-suite' || idNow === 'builder-composite-em-field' || idNow === 'stse-tokamak-magnetic-mirror' || idNow === 'astro-orbital-mechanics';
      const emptyCircuit = (mechanics || (circuit && latestRef.current.params.topology !== 'divider-lamp') || (!isHeroScope && !circuit && !mechanics)) && snaps.length < 2;
      uplotWrapRef.current.style.visibility = emptyCircuit ? 'hidden' : '';
      if (circuitScopeEmptyRef.current) circuitScopeEmptyRef.current.style.display = emptyCircuit ? 'grid' : 'none';
      if (circuit||mechanics) {
        uplotWrapRef.current.dataset.lastSampleT = String(snaps.at(-1)?.t ?? '');
      }
    }
    lastPlotSyncMsRef.current = now;
  };

  const emitTelemetrySummary = (force = false) => {
    const now = performance.now();
    if (!force && now - lastUiSyncMsRef.current < 90) return;
    lastUiSyncMsRef.current = now;

    const { plugin: p, params: pm, onTelemetryUpdate: notify } = latestRef.current;
    const activeSnap = readDisplayedFrame(p.meta.id);

    if (!activeSnap || initialStateRef.current === null) return;
    const invariants = p.engine.checkInvariants
      ? p.engine.checkInvariants(activeSnap.state, initialStateRef.current, pm)
      : [];
    const formulaItems = p.formatFormulas ? p.formatFormulas(activeSnap.state, pm) : [];
    const painted = paintedSelectorRef.current;
    const paintedSelector = painted && painted.canvas === canvasRef.current && painted.state === activeSnap.state && painted.params === pm &&
      p.meta.id === 'stse-em-devices-suite' && pm.device === 'velocity-selector' ? painted.values : undefined;

    notify({
      t: activeSnap.t,
      observables: p.meta.id==='em-capacitor-millikan'&&latestRef.current.scrubTime===null
        ? p.engine.computeObservables(activeSnap.state, pm) : activeSnap.observables ?? p.engine.computeObservables(activeSnap.state, pm),
      events: eventsRef.current,
      invariants,
      formulaItems,
      paintedSelector
    });
  };

  // 初始化 / 重置引擎状态（分镜复位复用同一入口）。
  const resetEngine = () => {
    const { plugin: p, params: pm } = latestRef.current;
    if(simStateRef.current!==null)disposeStateRef.current?.(simStateRef.current);
    disposeStateRef.current=p.engine.disposeState;
    const init = p.engine.createInitialState(pm);
    const obs0 = p.engine.computeObservables(init, pm);
    simStateRef.current = init;
    initialStateRef.current = init;
    simStateModelIdRef.current = p.meta.id;
    simStateResetNonceRef.current = latestRef.current.resetNonce;
    simStateParamsRef.current = pm;
    eventsRef.current = [];
    snapshotsRef.current = [{ t: 0, state: init, observables: obs0, context:captureSampleContext(p,pm) }];
    lastSnapshotTRef.current = 0;
    simulationTimeRef.current = 0;
    accumulatorRef.current = 0;
    lastFrameMsRef.current = null;
    if(p.meta.id==='mech-shm-resonance'){
      const key=JSON.stringify([pm.mode,pm.lengthL]);
      if(key!==shmCameraKeyRef.current&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current)applyDefaultCameraView(viewportRef.current.width,viewportRef.current.height);
      shmCameraKeyRef.current=key;
    }else shmCameraKeyRef.current='';

    renderFrameToCanvas();
    syncUPlotData(true);
    emitTelemetrySummary(true);
  };
  // Decide reuse vs reset BEFORE disposing existing state. Runs in useLayoutEffect
  // so any adjacent actionCommand always observes the latest applied parameters.
  useLayoutEffect(() => {
    const { plugin: p, params: pm, lastParamEdit: editMeta, resetNonce: curNonce } = latestRef.current;
    // Store-driven resets are manual interventions; never let an old pending tween reset again.
    storyRunnerRef.current?.cancelTween();
    if (
      simStateModelIdRef.current === p.meta.id &&
      simStateRef.current !== null &&
      simStateParamsRef.current !== null &&
      editMeta &&
      editMeta.modelId === p.meta.id &&
      editMeta.resetNonce === curNonce
    ) {
      const changedKeys = computeChangedParamKeys(simStateParamsRef.current, pm, p.paramSchema);
      const decision = dispatchParamEdit(
        p as unknown as Parameters<typeof dispatchParamEdit>[0],
        simStateRef.current,
        simStateParamsRef.current,
        pm,
        changedKeys,
        editMeta.source
      );
      if (decision.mode === 'reuse') {
        const nextState = decision.nextState;
        const obs = p.engine.computeObservables(nextState, pm);
        simStateRef.current = nextState;
        simStateParamsRef.current = pm;
        simStateResetNonceRef.current = curNonce;
        retainSample(
          snapshotsRef.current,
          { t: simulationTimeRef.current, state: nextState, observables: obs, context: captureSampleContext(p, pm) },
          MAX_SNAPSHOTS
        );
        lastSnapshotTRef.current = simulationTimeRef.current;
        renderFrameToCanvas();
        syncUPlotData(true);
        emitTelemetrySummary(true);
        return;
      }
    }
    resetEngine();
  }, [plugin.meta.id, resetNonce]);
  useLayoutEffect(()=>{
    const cur=latestRef.current;
    if(cur.plugin.meta.id!=='em-capacitor-millikan'||cur.scrubTime!==null||simStateResetNonceRef.current!==cur.resetNonce)return;
    // Re-label the current probe reading without rewriting recorded historical samples or resetting the droplet.
    renderFrameToCanvas();emitTelemetrySummary(true);
  },[plugin.meta.id,params.probeFracP,params.groundMode]);
  useEffect(()=>()=>{if(simStateRef.current!==null)disposeStateRef.current?.(simStateRef.current);},[]);

  const flushStoryParams = (modelId: string, nowMs: number, force = false) => {
    if (!storyDirtyRef.current || !storyParamsRef.current) return;
    if (!force && nowMs - storyLastSyncRef.current < 1000 / 15) return;
    const current = storyParamsRef.current;
    publishedStoryParamsRef.current = current;
    storyCallbacksRef.current.onStoryParams?.(modelId, current);
    storyDirtyRef.current = false;
    storyLastSyncRef.current = nowMs;
  };

  useEffect(() => {
    if (!storyDeck || storyDeck.modelId !== plugin.meta.id) return;
    let disposed = false;
    const isCurrent = () => !disposed && requestedStoryDeckRef.current === storyDeck && latestRef.current.plugin.meta.id === storyDeck.modelId;
    storyOwnerRef.current = storyDeck;
    storyParamsRef.current = latestRef.current.params;
    storyLastSyncRef.current = -Infinity;
    const navigate = (action: (runner: StoryRunner, now: number) => boolean) => {
      const runner = storyRunnerRef.current;
      if (!runner || !isCurrent()) return false;
      const now = performance.now();
      const changed = action(runner, now);
      if (changed) {
        flushStoryParams(storyDeck.modelId, now, true);
        renderFrameToCanvas();
        emitTelemetrySummary(true);
      }
      return changed;
    };
    void import('../presentation/StoryStageHud.js').then(({ createStoryRunner }) => {
      if (!isCurrent()) return;
      const runner = createStoryRunner(storyDeck, {
        getCurrentParams: () => latestRef.current.params,
        applyParamsImperative: (patch) => {
          const { plugin: p, params: pm } = latestRef.current;
          if (!isCurrent() || p.meta.id !== storyDeck.modelId) return;
          const merged: ParamRecord = { ...pm };
          for (const [key, value] of Object.entries(patch)) {
            if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') merged[key] = value;
          }
          const resolved = resolvePluginParams(p.paramSchema, merged);
          storyParamsRef.current = resolved;
          latestRef.current.params = resolved;
          latestRef.current.scrubTime = null;
          storyDirtyRef.current = true;
        },
        controlSimulation: (action) => {
          const current=latestRef.current;
          const playing = (action === 'play' || action === 'reset-play') &&
            !clockLockedFor(current.plugin,current.params);
          latestRef.current.isPlaying = playing;
          latestRef.current.scrubTime = null;
          storyCallbacksRef.current.onStoryPlaying?.(playing);
          if (action === 'reset-play' || action === 'reset-pause') resetEngine();
        },
        applyCameraKeyframe: (camera) => {
          const now = performance.now();
          advanceStoryCamera2D(now);
          storyCameraTweenRef.current = null;
          storySpatialCommandRef.current = null;
          const currentPlugin = latestRef.current.plugin;
          const spec = isSimulationPluginV3(currentPlugin) ? currentPlugin.spatial3D : undefined;
          const duration = storyCameraDuration(camera.durationMs);
          let view = camera.view2D && validStoryView2D(camera.view2D) ? camera.view2D : undefined;
          let spatialView = camera.view3D && validStoryView3D(camera.view3D) ? camera.view3D : undefined;
          const stockE10=currentPlugin.meta.id==='em-3d-magnetic-fields'&&storyDeck.id==='e10-field-and-helix'&&
            !!(currentPlugin as unknown as E10StagePlugin).storyDecks.includes(storyDeck);
          // Preserve the authored azimuth and polar angle. Only the exact
          // stock portrait coil/circle beats need a lower subject to clear the
          // measured title + vector legend, not a general camera override.
          const e10StageWidth=stageBoxRef.current?.clientWidth??viewportRef.current.width;
          if(stockE10&&spatialView?.morphT===0&&e10StageWidth<600&&latestRef.current.params.vParallel===0){
            spatialView={...spatialView,target:[spatialView.target[0],spatialView.target[1]+.65,spatialView.target[2]]};
          }
          const stockDevice=isStockS02Story(currentPlugin,requestedStoryDeckRef.current);
          const stockB1=currentPlugin.meta.id==='builder-composite-em-field'&&requestedStoryDeckRef.current===(currentPlugin as unknown as B1StagePlugin).storyDecks[0]&&viewportRef.current.width>=2300&&viewportRef.current.height>=1100;
          b1StockFlatMorphPendingRef.current=!!(stockB1&&spatialView?.morphT===1&&showThreeRef.current);
          if(stockB1&&spatialView?.morphT===1&&!showThreeRef.current){
            userTransformedViewRef.current=false;b1FitKeyRef.current='';b1FitAtRef.current=-Infinity;
            storyCallbacksRef.current.onStoryView3d?.(false);return;
          }
          s02FlatMorphPendingRef.current=!!(stockDevice&&spatialView?.morphT===1&&showThreeRef.current);
          if(stockDevice&&spatialView?.morphT===1&&!showThreeRef.current){
            // In stock flat beats the apparatus, not a stale viewport pose, owns fit.
            userTransformedViewRef.current=false;workbenchFitKeyRef.current='';
            storyCallbacksRef.current.onStoryView3d?.(false);return;
          }
          if (spec && spatialView) {
            if (spatialView.morphT < 1 || showThreeRef.current) {
              storySpatialCommandRef.current = { modelId: currentPlugin.meta.id, view: spatialView, durationMs: duration };
              storyCallbacksRef.current.onStoryView3d?.(spatialView.morphT < 1);
              return;
            }
            view = flatStoryView(spatialView, spec, viewportRef.current, baseScaleRef.current);
          }
          if (!view) return;
          if (spec && showThreeRef.current) {
            const box = stageBoxRef.current?.getBoundingClientRect();
            const vp = box ? { ...viewportRef.current, width: Math.max(320, box.width), height: Math.max(240, box.height) } : viewportRef.current;
            storySpatialCommandRef.current = { modelId: currentPlugin.meta.id,
              view: spatialStoryView(view, spec, vp, baseScaleRef.current), durationMs: duration };
            storyCallbacksRef.current.onStoryView3d?.(false);
            return;
          }
          storyCallbacksRef.current.onStoryView3d?.(false);
          storyCameraTweenRef.current = { from: cameraToStoryView(cameraRef.current, viewportRef.current, baseScaleRef.current),
            to: view, start: now, duration };
          advanceStoryCamera2D(now);
        },
        applyLayerOverrides: (overrides) => {
          const currentPlugin = latestRef.current.plugin;
          if (overrides.visibleLayerIds) {
            const allowed = new Set(currentPlugin.layers.map((layer) => layer.id));
            const layers = [...new Set(overrides.visibleLayerIds.filter((id) => allowed.has(id)))];
            latestRef.current.activeLayers = layers;
            storyCallbacksRef.current.onStoryLayers?.(currentPlugin.meta.id, layers);
          }
          if (overrides.showFbd !== undefined) {
            latestRef.current.autoFbdEnabled = overrides.showFbd;
            storyCallbacksRef.current.onStoryFbd?.(overrides.showFbd);
          }
          if (overrides.referenceFrameId !== undefined) {
            const v2 = currentPlugin as SimulationPluginV2<ParamRecord, unknown>;
            const frame = overrides.referenceFrameId;
            if (frame === 'ground' || v2.referenceFrames?.some((item) => item.id === frame)) {
              latestRef.current.activeFrameId = frame;
              storyCallbacksRef.current.onStoryFrame?.(frame);
            }
          }
        },
        onBeatChanged: (index,beat) => {
          inductionStoryFollowRef.current=storyDeck.id==='e04-double-rod-energy'&&
            (beat.id==='e04-common-speed'||beat.id==='e04-energy');
          inductionStoryMorphPendingRef.current=inductionStoryFollowRef.current&&storySpatialCommandRef.current?.view.morphT===1;
          if(inductionStoryFollowRef.current){
            inductionSafeRef.current=null;
            if(!inductionStoryMorphPendingRef.current&&!storyCameraTweenRef.current)userTransformedViewRef.current=false;
          }
          if(isStockS02Story(latestRef.current.plugin,storyDeck)){
            workbenchFitKeyRef.current='';
            if(!s02FlatMorphPendingRef.current&&!storyCameraTweenRef.current)userTransformedViewRef.current=false;
          }
          if(latestRef.current.plugin.meta.id==='builder-composite-em-field'&&storyDeck===(latestRef.current.plugin as unknown as B1StagePlugin).storyDecks[0]&&
            viewportRef.current.width>=2300&&viewportRef.current.height>=1100&&(beat.id==='b1-focus'||beat.id==='b1-scale')&&!b1StockFlatMorphPendingRef.current&&!storyCameraTweenRef.current){
            userTransformedViewRef.current=false;b1FitKeyRef.current='';b1FitAtRef.current=-Infinity;
          }
          storyCallbacksRef.current.onStoryBeat?.(index);
        },
        onAutoFreezeTriggered: (badge) => storyCallbacksRef.current.onStoryFreeze?.(badge)
      });
      storyRunnerRef.current = runner;
      if (storyNavigationRef) storyNavigationRef.current = {
        next: () => navigate((r, now) => r.next(now)),
        prev: () => navigate((r, now) => r.prev(now)),
        goTo: (index) => navigate((r, now) => r.goTo(index, now))
      };
      navigate((r, now) => r.next(now));
    }).catch(() => {
      if (isCurrent()) storyCallbacksRef.current.onStoryFreeze?.('分镜模块加载失败，请重新进入分镜模式');
    });
    return () => {
      disposed = true;
      // Never publish the departing deck's pending patch into a newly selected context.
      // Navigation and the rAF already flush while this deck is current.
      if (requestedStoryDeckRef.current === storyDeck && latestRef.current.plugin.meta.id === storyDeck.modelId)
        flushStoryParams(storyDeck.modelId, performance.now(), true);
      storyRunnerRef.current = null;
      storyCameraTweenRef.current = null;
      storySpatialCommandRef.current = null;
      inductionStoryFollowRef.current=false;inductionStoryMorphPendingRef.current=false;inductionStoryHudTopRef.current=null;
      s02FlatMorphPendingRef.current=false;
      b1StockFlatMorphPendingRef.current=false;
      storyOwnerRef.current = undefined;
      storyParamsRef.current = null;
      storyDirtyRef.current = false;
      if (storyNavigationRef) storyNavigationRef.current = null;
    };
  }, [storyDeck, plugin.meta.id, storyNavigationRef]);

  // M03 and X01 use the same measured-sample contract as the other analytical models.
  // Publish its paused frame before paint, without changing continuous cadence.
  useLayoutEffect(()=>{
    const current=latestRef.current;
    if(!['builder-optics-ray','em-induction-double-rod','comp-relativity-quantum-tunneling','comp-chaos-normal-coriolis','comp-rigid-rolling-slip','mech-kinematics-chase','mech-dynamic-equilibrium','mech-constrained-velocity','mech-projectile-coupling','mech-block-conveyor','mech-vertical-circular','mech-conical-turntable','mech-spring-separation','mech-collision-recoil','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-lc-rlc-oscillation','em-3d-magnetic-fields','wave-vibration-coupling','wave-2d-ripple-fdtd','thermo-piston-gas-laws','thermo-cycles-kinetic-md','modern-rutherford-bohr','modern-nuclear-recoil-decay'].includes(current.plugin.meta.id)&&current.plugin.meta.id!=='stse-gravity-assist-rendezvous'&&!(current.plugin.meta.id==='stse-em-launch-regen-brake'&&current.params.mode==='regen-brake')&&!(current.plugin.meta.id==='exp-mechanics-error-lab'&&current.params.scenario!=='synthetic-tape')||isPlaying)return;
    if(current.scrubTime===null&&simStateModelIdRef.current===current.plugin.meta.id&&
      simStateResetNonceRef.current===current.resetNonce&&simStateRef.current!==null&&simulationTimeRef.current>lastSnapshotTRef.current){
      const state=simStateRef.current,t=simulationTimeRef.current;
      snapshotsRef.current.push({t,state,observables:current.plugin.engine.computeObservables(state,current.params),context:captureSampleContext(current.plugin,current.params)});
      if(snapshotsRef.current.length>snapshotLimit(latestRef.current.plugin.meta.id))snapshotsRef.current.shift();
      lastSnapshotTRef.current=t;
    }
    renderFrameToCanvas();syncUPlotData(true);emitTelemetrySummary(true);
  },[isPlaying,plugin.meta.id]);
  useEffect(() => {
    if (isPlaying) {
      lastFrameMsRef.current = null;
      emitTelemetrySummary(true);
    } else if(['builder-composite-em-field','stse-tokamak-magnetic-mirror','builder-circuit-mna','builder-mechanics-lab','builder-custom-ode-lab','mech-kinematics-chase','mech-dynamic-equilibrium','tb-b1-friction-transition'].includes(latestRef.current.plugin.meta.id)){
      // The final displayed physical sample and chart must agree after pause.
      const current = latestRef.current;
      if (['builder-circuit-mna','builder-mechanics-lab','builder-custom-ode-lab','mech-kinematics-chase','mech-dynamic-equilibrium','tb-b1-friction-transition'].includes(current.plugin.meta.id) &&
          current.scrubTime === null && simStateModelIdRef.current === current.plugin.meta.id &&
          simStateResetNonceRef.current === current.resetNonce && simStateRef.current !== null &&
          simulationTimeRef.current > lastSnapshotTRef.current) {
        const state = simStateRef.current, t = simulationTimeRef.current;
        snapshotsRef.current.push({ t, state, observables: current.plugin.engine.computeObservables(state, current.params), context:captureSampleContext(current.plugin,current.params) });
        if (snapshotsRef.current.length > snapshotLimit(latestRef.current.plugin.meta.id)) snapshotsRef.current.shift();
        lastSnapshotTRef.current = t;
      }
      renderFrameToCanvas();syncUPlotData(true);emitTelemetrySummary(true);
    }
  }, [isPlaying]);

  // The SDK owns time and critical-event ordering. The workbench supplies
  // immutable teaching context and storage only; no React state per quantum.
  const integrate = (quanta: number, recordEnd: boolean, runner: StoryRunner | null = null) => {
    const current = latestRef.current;
    const { plugin: owner, params: pm } = current;
    const state = simStateRef.current;
    if (state === null || quanta === 0) return null;
    if (clockLockedFor(owner,pm)) {
      if (current.isPlaying) {
        current.isPlaying = false;
        lastFrameMsRef.current = null; accumulatorRef.current = 0;
        storyCallbacksRef.current.onStoryPlaying?.(false);
      }
      return null;
    }
    const result = advancePhysicalTime({
      engine: owner.engine, params: pm, state, time: simulationTimeRef.current, quanta,
      lastRecorded: lastSnapshotTRef.current, interval: snapshotInterval(owner.meta.id), recordEnd,
      emit: sample => retainSample(snapshotsRef.current,
        { ...sample, context: captureSampleContext(owner, pm) }, snapshotLimit(owner.meta.id)),
      freeze: runner?.hasArmedFreeze ? obs => runner.checkAutoFreeze(obs) : undefined
    });
    if (result.events.length) eventsRef.current = [...eventsRef.current, ...result.events];
    simStateRef.current = result.state;
    simulationTimeRef.current = result.time;
    lastSnapshotTRef.current = result.lastRecorded;
    if (result.reason) {
      accumulatorRef.current = 0;
      lastFrameMsRef.current = null;
      if ((result.reason === 'terminal' || result.reason === 'no-advance') && current.isPlaying) {
        current.isPlaying = false;
        storyCallbacksRef.current.onStoryPlaying?.(false);
      }
    }
    return result;
  };

  // Single-step commits the precise end even after a partially advanced event.
  useLayoutEffect(() => {
    if (stepOnceNonce === 0 || simStateModelIdRef.current !== plugin.meta.id ||
        simStateResetNonceRef.current !== resetNonce) return;
    if (!integrate(SINGLE_STEP_QUANTA, true)) return;
    renderFrameToCanvas();
    syncUPlotData(true);
    emitTelemetrySummary(true);
  }, [stepOnceNonce]);

  const lastActionNonceRef = useRef<number>(actionCommand?.nonce ?? 0);
  useLayoutEffect(() => {
    if (!actionCommand || actionCommand.nonce === lastActionNonceRef.current) return;
    lastActionNonceRef.current = actionCommand.nonce;
    if (actionCommand.modelId !== undefined && actionCommand.modelId !== plugin.meta.id) return;
    if (actionCommand.epoch !== undefined && paramContextEpoch !== undefined && actionCommand.epoch !== paramContextEpoch) return;
    if (simStateModelIdRef.current !== plugin.meta.id || simStateResetNonceRef.current !== resetNonce) return;
    const currentState = simStateRef.current;
    if (currentState === null || !plugin.applyAction) return;
    const resolved = resolvePluginParams(plugin.paramSchema, params);
    const res = plugin.applyAction(currentState, resolved, actionCommand.id);
    if (!res.handled) return;
    simStateRef.current = res.nextState;
    if (res.events.length > 0) eventsRef.current = [...eventsRef.current, ...res.events];
    const obs = plugin.engine.computeObservables(res.nextState, resolved);
    retainSample(
      snapshotsRef.current,
      { t: simulationTimeRef.current, state: res.nextState, observables: obs, context: captureSampleContext(plugin, resolved) },
      MAX_SNAPSHOTS
    );
    lastSnapshotTRef.current = simulationTimeRef.current;
    renderFrameToCanvas();
    syncUPlotData(true);
    emitTelemetrySummary(true);
  }, [actionCommand, plugin, params, resetNonce, paramContextEpoch]);

  // 响应图层、主题、回放指针、FBD、参考系等非物理步进重绘
  useEffect(() => {
    renderFrameToCanvas();
    emitTelemetrySummary(true);
  }, [activeLayers, strobeEnabled, poeMasked, theme, scrubTime, autoFbdEnabled, fbdComponentsEnabled, activeFrameId]);

  useEffect(()=>{
    if(!capacitorStage)return;
    const update=()=>{if(userTransformedViewRef.current)renderFrameToCanvas();};
    addEventListener('scroll',update,true);visualViewport?.addEventListener('resize',update);visualViewport?.addEventListener('scroll',update);
    return()=>{removeEventListener('scroll',update,true);visualViewport?.removeEventListener('resize',update);visualViewport?.removeEventListener('scroll',update);};
  },[capacitorStage]);

  useEffect(()=>{if(cradleStage){cradleSafeRef.current=null;renderFrameToCanvas();}else if(chaseStage){chaseSafeRef.current=null;renderFrameToCanvas();}else if(plugin.meta.id==='mech-constrained-velocity'){constrainedFitKeyRef.current='';renderFrameToCanvas();}else if(plugin.meta.id==='mech-projectile-coupling'){projectileSafeRef.current=null;renderFrameToCanvas();}else if(inductionStage){inductionSafeRef.current=null;renderFrameToCanvas();}else if(contactStage){contactSafeRef.current=null;renderFrameToCanvas();}else if(verticalStage){verticalSafeRef.current=null;renderFrameToCanvas();}else if(turntableStage){turntableSafeRef.current=null;renderFrameToCanvas();}else if(springStage){springSafeRef.current=null;renderFrameToCanvas();}else if(collisionStage){collisionSafeRef.current=null;renderFrameToCanvas();}else if(rollingStage){rollingFitKeyRef.current='';renderFrameToCanvas();}else if(advancedStage){advancedSafeRef.current=null;renderFrameToCanvas();}else if(relativityStage){relativityFitKeyRef.current='';renderFrameToCanvas();}else if(capacitorStage){capacitorSafeRef.current=null;renderFrameToCanvas();}else if(plugin.meta.id==='builder-custom-ode-lab'){b5SafeRef.current=null;renderFrameToCanvas();}else if(acStage){acSafeRef.current=null;renderFrameToCanvas();}else if(wireStage){wireSafeRef.current=null;renderFrameToCanvas();}else if(eddyStage){eddySafeRef.current=null;renderFrameToCanvas();}else if(generatorStage){generatorSafeRef.current=null;renderFrameToCanvas();}else if(lcStage){lcSafeRef.current=null;renderFrameToCanvas();}else if(waveStage){waveSafeRef.current=null;renderFrameToCanvas();}else if(rippleStage){rippleSafeRef.current=null;renderFrameToCanvas();}else if(transformerStage){transformerSafeRef.current=null;renderFrameToCanvas();}else if(orbitCompareStage){orbitCompareSafeRef.current=null;renderFrameToCanvas();}},[orbitCompareStage,chaseStage,cradleStage,inductionStage,contactStage,verticalStage,turntableStage,springStage,collisionStage,rollingStage,advancedStage,relativityStage,capacitorStage,acStage,wireStage,eddyStage,generatorStage,lcStage,waveStage,rippleStage,transformerStage,plugin.meta.id,rightSidebarOpen,oscilloscopeCollapsed,presentationMode]);

  useEffect(()=>{if(['builder-circuit-mna','builder-optics-ray'].includes(plugin.meta.id)){workbenchFitKeyRef.current='';renderFrameToCanvas();}},[plugin.meta.id,rightSidebarOpen,presentationMode]);
  useEffect(()=>{if(thermalCycleStage||quantumStaticStage||shmStage||electroStage||plugin.meta.id==='stse-em-devices-suite'||workbenchDiagramBounds(plugin.meta.id,params)||plugin.meta.id==='astro-orbital-mechanics'||plugin.meta.id==='builder-circuit-mna'){workbenchFitKeyRef.current='';renderFrameToCanvas();}},[thermalCycleStage,quantumStaticStage,electroStage,plugin.meta.id,params.mode,params.device,params.scenario,rightSidebarOpen,presentationMode,oscilloscopeCollapsed]);
  useEffect(()=>{
    if(inductionStage&&!presentationMode&&window.matchMedia('(max-height: 440px)').matches&&!userTransformedViewRef.current&&!requestedStoryDeckRef.current&&latestRef.current.activeFrameId==='ground'){
      // A mutually exclusive instrument can free substantial vertical space.
      // Refit from the plugin's natural scale, not from a previously shrunken view.
      applyDefaultCameraView(viewportRef.current.width,viewportRef.current.height);
      renderFrameToCanvas();
    }
  },[inductionStage,presentationMode,rightSidebarOpen,oscilloscopeCollapsed]);
  useEffect(()=>{if(m10BinaryStage||m10HohmannStage||m10KeplerStage){m10BinarySafeRef.current=null;m10HohmannSafeRef.current=null;m10OpenSafeRef.current=null;m10ClosedSafeRef.current=null;renderFrameToCanvas();}},[m10BinaryStage,m10HohmannStage,m10KeplerStage,rightSidebarOpen,oscilloscopeCollapsed,presentationMode,activeLayers]);

  useEffect(()=>{if(waveOpticsStage){o01FitKeyRef.current='';renderFrameToCanvas();}},[waveOpticsStage,rightSidebarOpen,presentationMode]);

  useEffect(()=>{if(atomicStage){rutherfordFitKeyRef.current='';atomicFitKeyRef.current='';renderFrameToCanvas();}},[atomicStage,atomicStaticStage,rightSidebarOpen,oscilloscopeCollapsed,presentationMode]);

  // 模型切换、预设切换和手动复位统一回到插件声明的初始取景
  useEffect(() => {
    storyCameraTweenRef.current = null;
    storySpatialCommandRef.current = null;
    applyDefaultCameraView(viewportRef.current.width, viewportRef.current.height);
    renderFrameToCanvas();
  }, [plugin.meta.id, resetViewNonce, plugin.meta.id==='builder-circuit-mna'?params.topology:undefined, plugin.meta.id==='builder-optics-ray'?params.sceneMode:undefined, plugin.meta.id==='builder-mechanics-lab'?params.scenario:undefined,atomicStage?params.mode:undefined]);

  // 鼠标滚轮以指针为锚点缩放 (0.1x ~ 20x)
  useEffect(() => {
    const box = stageBoxRef.current;
    if (!box) return;
    const handleWheel = (e: WheelEvent) => {
      if (!canvasRef.current) return; // OrbitControls owns the wheel in 3D.
      // Models with a tested prediction mask must intercept background wheel as they do pointer input.
      // Do not cancel the current camera or change any viewport state while this mask owns the gesture.
      if ((latestRef.current.plugin.meta.id==='exp-electrical-error-lab'||latestRef.current.plugin.meta.id==='mech-kinematics-chase'||latestRef.current.plugin.meta.id==='builder-circuit-mna'||latestRef.current.plugin.meta.id==='em-lc-rlc-oscillation'||latestRef.current.plugin.meta.id==='thermo-piston-gas-laws'||latestRef.current.plugin.meta.id==='mech-block-conveyor'||latestRef.current.plugin.meta.id==='em-induction-double-rod'||latestRef.current.plugin.meta.id==='builder-mechanics-lab'||latestRef.current.plugin.meta.id==='builder-custom-ode-lab'||latestRef.current.plugin.meta.id==='mech-constrained-velocity'||latestRef.current.plugin.meta.id==='comp-chaos-normal-coriolis'||latestRef.current.plugin.meta.id==='mech-dynamic-equilibrium'||latestRef.current.plugin.meta.id==='mech-vertical-circular'||latestRef.current.plugin.meta.id==='em-ac-generator-rms'||latestRef.current.plugin.meta.id==='mech-spring-separation'||latestRef.current.plugin.meta.id==='em-wireframe-rotation'||latestRef.current.plugin.meta.id==='mech-conical-turntable'||(latestRef.current.plugin.meta.id==='mech-collision-recoil'&&['collision-1d','collision-2d-oblique','boat-recoil'].includes(String(latestRef.current.params.mode))))&&latestRef.current.poeMasked) {
        e.preventDefault();
        return;
      }
      storyCameraTweenRef.current = null;
      e.preventDefault();
      const id = latestRef.current.plugin.meta.id;
      const canvasAnchored = id==='exp-mechanics-error-lab'||id==='optics-wave-interference'||id==='mech-kinematics-chase'||id==='em-lc-rlc-oscillation'||id==='mech-block-conveyor';
      const rect = (canvasAnchored?canvasRef.current:box).getBoundingClientRect();
      // Keep native cursors aligned to the real painted surface, not the
      // outer stage inset for these scoped classroom models.
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const next = zoomViewportAtCursor(
        cameraRef.current,
        cx,
        cy,
        viewportRef.current.width,
        viewportRef.current.height,
        factor,
        (latestRef.current.plugin as SimulationPluginV2<ParamRecord,unknown>).defaultView?.minScale
      );
      userTransformedViewRef.current = true;
      cameraRef.current = next;
      viewportRef.current = {
        ...viewportRef.current,
        scale: next.scale,
        offsetX: next.offsetX,
        offsetY: next.offsetY
      };
      setZoomPercent(Math.round((next.scale / Math.max(1e-6, baseScaleRef.current)) * 100));
      setOverlayViewport(viewportRef.current);
      renderFrameToCanvas();
    };
    box.addEventListener('wheel', handleWheel, { passive: false });
    return () => box.removeEventListener('wheel', handleWheel);
  }, []);

  // 响应通道切换更新示波器曲线
  useEffect(() => {
    syncUPlotData(true);
  }, [channelA, channelB]);

  // 监控 Canvas 容器尺寸变化 (High DPR)
  useEffect(() => {
    const box = stageBoxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;

    const updateSize = () => {
      const rect = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(320, Math.floor(rect.width));
      const height = Math.max(240, Math.floor(rect.height));
      const changedSize=viewportRef.current.width!==width||viewportRef.current.height!==height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      viewportRef.current = {
        ...viewportRef.current,
        width,
        height,
        dpr
      };
      // A duplicate ResizeObserver notification is not a change of camera.
      // Preserve the exact B1 orthographic transfer when CSS size is unchanged.
      if(!userTransformedViewRef.current&&(!['builder-composite-em-field','stse-tokamak-magnetic-mirror','em-induction-double-rod'].includes(latestRef.current.plugin.meta.id)||changedSize)){
        applyDefaultCameraView(width,height);
      }
      setOverlayViewport(viewportRef.current);
      renderFrameToCanvas();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(box);
    return () => ro.disconnect();
  }, [showThree]);

  // Recompute the readout lane when the real classroom chrome moves or
  // changes size, not during the animation loop.
  useEffect(() => {
    if ((!orbitCompareStage && plugin.meta.id !== 'astro-orbital-mechanics') || showThree) return;
    const canvas=canvasRef.current;
    const shell=canvas?.closest('[data-testid="app-shell"]');
    if(!canvas||!shell)return;
    const title=shell.querySelector('[data-testid="fullscreen-title"]');
    const panel=shell.querySelector(presentationMode?'[data-testid="fullscreen-formula"]':'[data-testid="right-control-panel"]');
    const update=()=>{
      const next=resolveCanvasReadoutLane(canvas.getBoundingClientRect(),title?.getBoundingClientRect()??null,panel?.getBoundingClientRect()??null);
      const previous=orbitReadoutLaneRef.current;
      if(previous&&next.left===previous.left&&next.right===previous.right&&next.top===previous.top)return;
      orbitReadoutLaneRef.current=next;
      orbitCompareSafeRef.current=null;
      renderFrameToCanvas();
    };
    const observer=new ResizeObserver(update);
    observer.observe(canvas);
    if(title)observer.observe(title);
    if(panel)observer.observe(panel);
    update();
    return ()=>{observer.disconnect();orbitReadoutLaneRef.current=undefined;};
  },[orbitCompareStage,plugin.meta.id,showThree,presentationMode,rightSidebarOpen]);

  // Only B1's decorative field marks use these measured host-control rectangles.
  // Observe layout changes, not the physics/render loop; a paused canvas also redraws.
  useEffect(() => {
    if (plugin.meta.id !== 'builder-composite-em-field' || showThree) return;
    const canvas = canvasRef.current;
    const shell = canvas?.closest('[data-testid="app-shell"]');
    if (!canvas || !shell) return;
    const selectors = presentationMode
      ? ['fullscreen-title', 'fullscreen-formula', 'fullscreen-controls']
      : ['right-control-panel', 'floating-scope-dock', 'btn-expand-oscilloscope', 'stage-tool-dock'];
    const controls = selectors.flatMap(id => {
      const node = shell.querySelector('[data-testid="'+id+'"]');
      return node ? [node] : [];
    });
    const update = () => {
      if (canvasRef.current !== canvas || latestRef.current.plugin.meta.id !== 'builder-composite-em-field') return;
      const box = canvas.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const vp = viewportRef.current;
      const sx = vp.width / box.width, sy = vp.height / box.height;
      const next = controls.flatMap(node => {
        const r = node.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || r.right <= box.left ||
            r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom) return [];
        return [{
          left: Math.max(0,(r.left-box.left-2)*sx),
          right: Math.min(vp.width,(r.right-box.left+2)*sx),
          top: Math.max(0,(r.top-box.top-2)*sy),
          bottom: Math.min(vp.height,(r.bottom-box.top+2)*sy)
        }];
      });
      const prev = b1BackgroundOcclusionsRef.current;
      if (prev.length === next.length && next.every((r,i) => {
        const p = prev[i];
        return p && r.left===p.left && r.right===p.right && r.top===p.top && r.bottom===p.bottom;
      })) return;
      b1BackgroundOcclusionsRef.current = next;
      renderFrameToCanvas();
    };
    const ro = new ResizeObserver(update);
    ro.observe(canvas);
    controls.forEach(node => ro.observe(node));
    update();
    return () => {
      ro.disconnect();
      b1BackgroundOcclusionsRef.current = [];
    };
  }, [plugin.meta.id, showThree, presentationMode, rightSidebarOpen, oscilloscopeCollapsed]);

  // Shared floating overlay occlusion tracker (task banner & presentation overlays).
  // Converts visible DOMRects into canvas-local CSS pixels via ResizeObserver/MutationObserver
  // without reading DOM layout inside the animation frame loop.
  useEffect(() => {
    if (showThree) {
      hostOverlayOcclusionsRef.current = [];
      return;
    }
    const canvas = canvasRef.current;
    const shell = canvas?.closest('[data-testid="app-shell"]');
    if (!canvas || !shell) return;
    const selectors = presentationMode
      ? ['experiment-task-banner', 'fullscreen-title', 'fullscreen-formula']
      : ['experiment-task-banner'];
    let observedNodes: Element[] = [];
    let rafId = 0;
    let disposed = false;

    const measure = () => {
      rafId = 0;
      if (disposed || canvasRef.current !== canvas) return;
      const box = canvas.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return;
      const nodes = selectors.flatMap((id) => {
        const el = shell.querySelector(`[data-testid="${id}"]`);
        return el ? [el] : [];
      });
      if (nodes.length !== observedNodes.length || nodes.some((el, i) => el !== observedNodes[i])) {
        observedNodes.forEach((el) => ro.unobserve(el));
        observedNodes = nodes;
        observedNodes.forEach((el) => ro.observe(el));
      }
      const vp = viewportRef.current;
      const sx = vp.width > 0 ? vp.width / box.width : 1;
      const sy = vp.height > 0 ? vp.height / box.height : 1;
      const pad = 2;
      const next = nodes.flatMap((node) => {
        const st = window.getComputedStyle(node);
        if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return [];
        const r = node.getBoundingClientRect();
        if (
          r.width <= 0 ||
          r.height <= 0 ||
          r.right <= box.left ||
          r.left >= box.right ||
          r.bottom <= box.top ||
          r.top >= box.bottom
        ) {
          return [];
        }
        return [
          {
            left: Math.max(0, (r.left - box.left - pad) * sx),
            right: Math.min(vp.width || box.width, (r.right - box.left + pad) * sx),
            top: Math.max(0, (r.top - box.top - pad) * sy),
            bottom: Math.min(vp.height || box.height, (r.bottom - box.top + pad) * sy),
          },
        ];
      });
      const prev = hostOverlayOcclusionsRef.current;
      if (
        prev.length === next.length &&
        next.every((r, i) => {
          const p = prev[i];
          return (
            p &&
            Math.abs(r.left - p.left) < 0.5 &&
            Math.abs(r.right - p.right) < 0.5 &&
            Math.abs(r.top - p.top) < 0.5 &&
            Math.abs(r.bottom - p.bottom) < 0.5
          );
        })
      ) {
        return;
      }
      hostOverlayOcclusionsRef.current = next;
      if (
        simStateModelIdRef.current === latestRef.current.plugin.meta.id &&
        simStateResetNonceRef.current === latestRef.current.resetNonce
      ) {
        renderFrameToCanvas();
      }
    };

    const schedule = () => {
      if (disposed || rafId) return;
      rafId = requestAnimationFrame(measure);
    };

    const ro = new ResizeObserver(schedule);
    ro.observe(canvas);
    const mo = new MutationObserver(schedule);
    mo.observe(shell, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-experiment-id', 'aria-expanded', 'class', 'style'],
    });
    measure();
    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      mo.disconnect();
      hostOverlayOcclusionsRef.current = [];
    };
  }, [plugin.meta.id, showThree, presentationMode, rightSidebarOpen, oscilloscopeCollapsed, theme, resetNonce]);

  // Actual formula chrome may resize without resizing the canvas. Repaint
  // the same committed state for direct S02 and the generated N03 Story;
  // authored camera poses and other models retain their existing ownership.
  useEffect(()=>{
    if(!['stse-em-devices-suite','modern-nuclear-recoil-decay'].includes(plugin.meta.id)||showThree||!presentationMode)return;
    const canvas=canvasRef.current,shell=canvas?.closest('[data-testid="app-shell"]');
    if(!canvas||!shell)return;
    const selectors=['fullscreen-title','fullscreen-formula','fullscreen-controls'];
    let nodes:Element[]=[],signature='',pending=0,disposed=false;
    const update=()=>{
      pending=0;
      if(disposed||canvasRef.current!==canvas)return;
      const current=latestRef.current;
      const deck=requestedStoryDeckRef.current;
      const beat=deck&&deck===storyOwnerRef.current?storyRunnerRef.current?.getCurrentBeat():null;
      const allowed=current.plugin.meta.id==='stse-em-devices-suite'&&(!deck||isStockS02Story(current.plugin,deck))||
        current.plugin.meta.id==='modern-nuclear-recoil-decay'&&deck?.id==='modern-nuclear-recoil-decay:presets'&&beat&&
        current.plugin.presets.some(p=>p.id===beat.id)&&beat.simAction==='reset-pause'&&!beat.camera;
      if(!allowed||!current.presentationMode)return;
      const next=selectors.flatMap(id=>{const e=shell.querySelector('[data-testid="'+id+'"]');return e?[e]:[];});
      if(next.length!==nodes.length||next.some((e,i)=>e!==nodes[i])){
        nodes.forEach(e=>observer.unobserve(e));nodes=next;nodes.forEach(e=>observer.observe(e));
      }
      const box=canvas.getBoundingClientRect();
      const key=JSON.stringify([box.width,box.height,...nodes.map(e=>{const r=e.getBoundingClientRect();return [r.left-box.left,r.top-box.top,r.width,r.height].map(x=>Math.round(x*10)/10);})]);
      if(key===signature)return;
      signature=key;
      if(!current.isPlaying&&simStateModelIdRef.current===current.plugin.meta.id&&simStateResetNonceRef.current===current.resetNonce)renderFrameToCanvas();
    };
    const schedule=()=>{if(!pending&&!disposed)pending=requestAnimationFrame(update);};
    const observer=new ResizeObserver(schedule);
    observer.observe(canvas);
    const mounts=new MutationObserver(schedule);
    for(const id of ['presentation-stage-area','presentation-stage-layout']){
      const e=shell.querySelector('[data-testid="'+id+'"]');if(e)mounts.observe(e,{childList:true});
    }
    schedule();
    return ()=>{disposed=true;if(pending)cancelAnimationFrame(pending);observer.disconnect();mounts.disconnect();};
  },[plugin.meta.id,showThree,presentationMode,storyDeck?.id]);

  // A paused Canvas is not repainted by browser text layout. Redraw the
  // current committed view once the actual B4 web face has finished loading.
  useLayoutEffect(() => {
    b4StatusRepaintRef.current = plugin.meta.id === B4_CLASSROOM_HAN_MODEL ? renderFrameToCanvas : null;
  });
  useEffect(() => {
    if (plugin.meta.id !== B4_CLASSROOM_HAN_MODEL || typeof document === 'undefined') return;
    const repaint = () => {
      const current = latestRef.current;
      if (current.plugin.meta.id === B4_CLASSROOM_HAN_MODEL && !current.isPlaying &&
          simStateModelIdRef.current === current.plugin.meta.id &&
          simStateResetNonceRef.current === current.resetNonce) {
        b4StatusRepaintRef.current?.();
      }
    };
    const stop = onB4ClassroomHanReady(document.fonts, repaint);
    window.addEventListener('pf-rigid-status', repaint);
    repaint(); // resolve a cold load which completed before this effect mounted
    return () => { window.removeEventListener('pf-rigid-status', repaint); stop?.(); };
  }, [plugin.meta.id]);

  // 主 60fps requestAnimationFrame 固定物理步长循环
  useEffect(() => {
    let rafId = 0;

    const loop = (nowMs: number) => {
      rafId = requestAnimationFrame(loop);
      if (document.hidden) { lastFrameMsRef.current = null; return; }
      if (simStateModelIdRef.current !== latestRef.current.plugin.meta.id ||
          simStateResetNonceRef.current !== latestRef.current.resetNonce) return;
      if (advanceStoryCamera2D(nowMs)) renderFrameToCanvas();
      const runner = requestedStoryDeckRef.current === storyOwnerRef.current &&
        storyOwnerRef.current?.modelId === latestRef.current.plugin.meta.id ? storyRunnerRef.current : null;
      if (runner) {
        const current = latestRef.current;
        // The tween may reset the physical state; sample only after applying its new params.
        runner.tick(nowMs);
        if (runner.hasArmedFreeze && simStateRef.current !== null &&
            runner.checkAutoFreeze(current.plugin.engine.computeObservables(simStateRef.current, current.params))) {
          accumulatorRef.current = 0;
          renderFrameToCanvas();
          emitTelemetrySummary(true);
        }
        if (storyDirtyRef.current) {
          if (!latestRef.current.isPlaying) renderFrameToCanvas();
          emitTelemetrySummary(false);
          flushStoryParams(current.plugin.meta.id, nowMs);
        }
      }
      const { isPlaying: playing, playbackSpeed: speed, plugin: p, params: pm } = latestRef.current;
      if (!playing) {
        // The freeze badge can enlarge the HUD after the physical clock stops.
        // Refit only on an actual HUD-layout change, never restart physics.
        if(p.meta.id==='em-induction-double-rod'&&inductionStoryFollowRef.current&&!userTransformedViewRef.current&&canvasRef.current&&
          readInductionStoryHudTop()!==inductionStoryHudTopRef.current)renderFrameToCanvas();
        lastFrameMsRef.current = null;
        return;
      }

      if (lastFrameMsRef.current === null) {
        lastFrameMsRef.current = nowMs;
        return;
      }

      const start=lastFrameMsRef.current;
      lastFrameMsRef.current = nowMs;
      const {result,carry}=settleFrame(start,nowMs,speed,accumulatorRef.current,
        q=>integrate(q,false,runner),()=>performance.now());
      accumulatorRef.current=carry;
      if (!result) return;
      renderFrameToCanvas();

      // Commit each interactive instrument as a single clock domain. The
      // previous exact-preset value probes lost sync as soon as a pupil made
      // their own experiment. No coupling to the recorded archive cadence.
      if (coherentInstruments.has(p.meta.id) && latestRef.current.scrubTime === null) {
        const sample = result.tail ?? { t: result.time, state: result.state,
          observables: p.engine.computeObservables(result.state, pm) };
        syncUPlotData(true, sample);
        flushSync(() => emitTelemetrySummary(true));
      } else {
        const stopped = result.reason !== null;
        syncUPlotData(stopped);
        emitTelemetrySummary(stopped);
      }
    };
    // Time spent on a different tab is not part of a classroom experiment.
    const rebase = () => { lastFrameMsRef.current = null; };
    document.addEventListener('visibilitychange', rebase);
    rafId = requestAnimationFrame(loop);
    return () => { document.removeEventListener('visibilitychange', rebase); cancelAnimationFrame(rafId); };
  }, []);

  // 初始化 uPlot 示波器实例（支持悬停/点击时间轴双向联动回放）
  const specA = useMemo(
    () => channels.find((c) => c.key === channelA) ?? channels[0],
    [channels, channelA]
  );
  const specB = useMemo(
    () => channels.find((c) => c.key === channelB) ?? channels[1] ?? channels[0],
    [channels, channelB]
  );

  const deviceScope = plugin.meta.id === 'stse-em-devices-suite';
  const orbitScope=plugin.meta.id==='astro-orbital-mechanics';
  const threeBodyStage=plugin.meta.id==='comp-three-body-gravity';
  const reducedTimeScope = isReducedTimeModel(plugin.meta.id);
  const hasDemoAxisLabel = isDemoTimeModel(plugin.meta.id);
  const heroScope = plugin.meta.id === 'em-induction-double-rod' || deviceScope || plugin.meta.id==='builder-composite-em-field'||plugin.meta.id==='stse-tokamak-magnetic-mirror'||orbitScope;
  const circuitScope=plugin.meta.id==='builder-circuit-mna'&&params.topology!=='divider-lamp';
  const mechanicsScope=plugin.meta.id==='builder-mechanics-lab';
  const odeScope=plugin.meta.id==='builder-custom-ode-lab';
  const chaseScope=plugin.meta.id==='mech-kinematics-chase';
  const equilibriumScope=plugin.meta.id==='mech-dynamic-equilibrium';
  const constrainedScope=plugin.meta.id==='mech-constrained-velocity';
  const projectileScope=plugin.meta.id==='mech-projectile-coupling';
  const x01Scope=plugin.meta.id==='exp-mechanics-error-lab'&&!mechanicsTapeStaticStage;
  const measuredScope=x01Scope||circuitScope||mechanicsScope||odeScope||chaseScope||equilibriumScope||constrainedScope||projectileScope||contactStage||verticalStage||turntableStage||springStage||collisionStage||rollingStage||advancedStage||relativityStage||shmStage||electroStage||capacitorStage||acStage||wireStage||eddyStage||generatorStage||lcStage||magneticStage||waveStage||rippleStage||thermoStage||thermalCycleStage||atomicStage||nuclearStage||orbitCompareStage;
  const contactPair=contactStage&&((channelA==='vBlock'&&channelB==='vCarrier')||(channelA==='vCarrier'&&channelB==='vBlock'));
  const semanticScope=heroScope||measuredScope;
  const splitScopeUnits = semanticScope && !!specA && !!specB && (specA.unit !== specB.unit||(orbitScope&&params.mode==='binary-lagrange'&&specA.key!==specB.key));
  // Same semantic channel colors on paper, with sufficient contrast on white.
  const paperColors: Readonly<Record<string, string>> = {
    '#38bdf8': '#0369a1', '#fbbf24': '#92400e', '#f472b6': '#9d174d',
    '#4ade80': '#166534', '#fb7185': '#be123c'
  };
  const scopeColor = (color: string) => theme === 'projector' && semanticScope ? paperColors[color] ?? '#334155' : color;
  const m07MixedScope = m07TensionEnergyScopeStyle(turntableStage,params.mode,theme,channelA,channelB);
  const scopeColorA = m07MixedScope?.a ?? scopeColor(specA?.color ?? '#38bdf8');
  const scopeColorB = m07MixedScope?.b ?? scopeColor(specB?.color ?? '#f472b6');

  useEffect(() => {
    const wrap = uplotWrapRef.current;
    if (!wrap || oscilloscopeCollapsed || presentationMode) return;

    const density = window.matchMedia('(min-width: 1000px) and (min-height: 500px) and (orientation: landscape)');
    const measureHeight = () => (heroScope || density.matches)
      ? (wrap.parentElement?.clientHeight || (heroScope ? 152 : hasDemoAxisLabel ? 98 : 72))
      : hasDemoAxisLabel ? 98 : measuredScope ? 104 : 84;
    // uPlot has no public API to update the axis font metrics in place.
    // Reuse its instance for geometry-only resizes; rebind the chart view (not
    // the physics or sampling state) when the actual CSS font size changes.
    const axisPixels = () => density.matches ? Math.round(parseFloat(getComputedStyle(wrap).fontSize)) : 0;
    const textColor = theme === 'projector' ? '#0f172a' : '#cbd5e1';
    const gridColor = theme === 'projector' ? 'rgba(15, 23, 42, 0.12)' : 'rgba(148, 163, 184, 0.16)';
    const zeroStandingOrInterference=plugin.meta.id==='wave-vibration-coupling'&&[channelA,channelB].every(k=>k==='probeY'||k==='analyticalAmplitude');
    const waveNodeSpan=zeroStandingOrInterference&&stockInterferenceBeat(params)==='interference-anti-phase-misconception'?1:
      zeroStandingOrInterference&&stockStandingBeat(params)==='standing-wave-node'?1.2:0;
    const antiPhaseNodeScale=waveNodeSpan>0;
    delete wrap.dataset.waveNodeTicks;
    const zeroExcitationScope=plugin.meta.id==='em-lc-rlc-oscillation'&&isExactE09ZeroExcitation(params);
    const zeroSignedRails=zeroExcitationScope&&splitScopeUnits&&[channelA,channelB].includes('currentI')&&[channelA,channelB].includes('uDriveV');
    const zeroEnergyRail=zeroExcitationScope&&!splitScopeUnits&&[channelA,channelB].every(k=>k==='totalEmEnergyJ'||k==='jouleHeatJ');
    const makeZeroRange=(signed:boolean)=>(_u:uPlot,min:number,max:number):[number,number]=>[
      Math.min(signed?-1:0,Number.isFinite(min)?min:0),Math.max(1,Number.isFinite(max)?max:0)];
    const createPlot = (width: number, height: number, axisPx: number) => {
      const axisFont = axisPx > 0 ? {
        font: axisPx + 'px system-ui, "Noto Sans CJK SC", sans-serif',
        labelFont: axisPx + 'px system-ui, "Noto Sans CJK SC", sans-serif'
      } : {};
      const effectiveAxisPx = axisPx > 0 ? axisPx : 11;
      const xAxisSize = Math.max(22, effectiveAxisPx + 11);
      const xLabelSize = hasDemoAxisLabel ? Math.max(13, effectiveAxisPx + 3) : 0;
      const topPad = Math.max(7, Math.ceil(effectiveAxisPx * 0.65));
      const bottomPad = 2;
      const rightPad = splitScopeUnits ? 0 : Math.max(10, Math.ceil(effectiveAxisPx * 1.1));
      const yAxisSize = Math.max(58, Math.ceil(effectiveAxisPx * 5.2));
      // The compact ideal LC charge/current example needs a readable
      // numerical scale on both true axes; uPlot's default 50px value
      // spacing leaves only zero in this shallow teaching dock.
      const stockSeriesPair = splitScopeUnits&&
        ((channelA==='currentI'&&channelB==='uDriveV')||(channelB==='currentI'&&channelA==='uDriveV'))&&
        plugin.meta.id==='em-lc-rlc-oscillation'&&(isExactE09SeriesPeak(params)||isExactE09DetunedDrive(params)||isExactE09LosslessPeak(params)||isExactE09LosslessDetunedDrive(params));
      const quantitativeLcPair = stockSeriesPair || (plugin.meta.id==='em-lc-rlc-oscillation'&&params.mode==='lc-undamped'&&splitScopeUnits&&
        ((channelA==='chargeQ'&&channelB==='currentI')||(channelB==='chargeQ'&&channelA==='currentI')));
      const lcAxisSpacing = quantitativeLcPair||zeroSignedRails||zeroEnergyRail ? {space:Math.max(16,axisPx+9)} : {};

      const opts: uPlot.Options = {
        width,
        height,
        padding: [topPad, rightPad, bottomPad, 0],
        cursor: {
          drag: { x: false, y: false },
          points: { size: 7 }
        },
        legend: { show: false },
        scales: {
          x: { time: false, ...(measuredScope ? { range: (_u: uPlot, min: number, max: number): [number,number] => {
            const lo = Number.isFinite(min) ? min : 0;
            return [lo, Math.max(lo + .1, Number.isFinite(max) ? max : lo)];
          }} : {}) },
          y: { auto: true, ...(antiPhaseNodeScale?{range:(_u:uPlot,min:number,max:number):[number,number]=>[
            Math.min(-waveNodeSpan,Number.isFinite(min)?min:0),Math.max(waveNodeSpan,Number.isFinite(max)?max:0)]}:zeroSignedRails||zeroEnergyRail?{range:makeZeroRange(zeroSignedRails)}:{}) },
          ...(splitScopeUnits ? { y2: { auto: true,...(zeroSignedRails?{range:makeZeroRange(true)}:{}) } } : {})
        },
        axes: [
          {
            stroke: textColor,
            grid: { stroke: gridColor, width: 1 },
            values: (_u, splits) => {
            if(measuredScope)return splits.map(v=>Number(v.toPrecision(4))+(reducedTimeScope?'*':'s'));
            // uPlot may choose sub-tenth-second ticks after expanding the instrument.
            // Formatting them all to tenths made different x positions look identical.
            let spacing=Infinity;
            for(let i=1;i<splits.length;i++){
              const step=Math.abs(splits[i]!-splits[i-1]!);
              if(step>0)spacing=Math.min(spacing,step);
            }
            const decimals=Number.isFinite(spacing)?Math.max(1,Math.min(6,Math.ceil(-Math.log10(spacing)-1e-8))):1;
            return splits.map(v=>v.toFixed(decimals)+(reducedTimeScope?'*':'s'));
          },
            ...(hasDemoAxisLabel ? { label: orbitScope ? '演示时间（非物理秒或 τ）' : '演示时间（非物理飞行时间）', labelSize: xLabelSize } : {}),
            ticks: { stroke: gridColor, width: 1, size: 5 },
            gap: 3,
            ...axisFont,
            size: xAxisSize
          },
          {
            stroke: semanticScope ? scopeColorA : textColor,
            grid: { stroke: gridColor, width: 1 },
            ...axisFont,
            ...lcAxisSpacing,
            ...(semanticScope ? { size: yAxisSize, values: (_u: uPlot, splits: number[]) => splits.map(v => Number(v.toPrecision(3)).toString()) } : {}),
            ...(antiPhaseNodeScale?{space:20,values:(_u:uPlot,splits:number[])=>{
              wrap.dataset.waveNodeTicks=JSON.stringify(splits);
              return splits.map(x=>String(Number(x.toPrecision(3))));
            }}:{})
          },
          ...(splitScopeUnits ? [{
            scale: 'y2', side: 1 as const, stroke: scopeColorB, size: yAxisSize, ...axisFont, ...lcAxisSpacing,
            grid: { show: false },
            values: (_u: uPlot, splits: number[]) => splits.map(v => Number(v.toPrecision(3)).toString())
          }] : [])
        ],
        series: [
          { label: hasDemoAxisLabel ? '演示时间 (s)' : reducedTimeScope ? '约化时间 t*' : '时间 t (s)' },
          {
            label: specA ? `${specA.label} (${specA.unit})` : '通道 A',
            stroke: scopeColorA,
            width: 2.2,
            fill: contactPair || m07MixedScope ? undefined : (plot) => {
              const gradient = plot.ctx.createLinearGradient(0, plot.bbox.top, 0, plot.bbox.top + plot.bbox.height);
              const color = semanticScope ? scopeColorA : '#38bdf8';
              gradient.addColorStop(0, color + '40');
              gradient.addColorStop(1, color + '02');
              return gradient;
            }
          },
          {
            label: specB ? `${specB.label} (${specB.unit})` : '通道 B',
            ...(splitScopeUnits ? { scale: 'y2' } : {}),
            stroke: scopeColorB,
            width: 2.0,
            dash: m07MixedScope?.dashB ?? (channelA === channelB ? [4, 4] : undefined),
            fill: contactPair || m07MixedScope ? undefined : (plot) => {
              const gradient = plot.ctx.createLinearGradient(0, plot.bbox.top, 0, plot.bbox.top + plot.bbox.height);
              const color = semanticScope ? scopeColorB : '#fb923c';
              gradient.addColorStop(0, color + '32');
              gradient.addColorStop(1, color + '02');
              return gradient;
            }
          }
        ],
        hooks: {
          draw: [(u) => { if (measuredScope) {wrap.dataset.scopeMax = String(u.scales.x?.max ?? '');wrap.dataset.scopeTimeType=String(u.scales.x?.time===false?'elapsed':'calendar');} if(contactPair){const model=plugin as unknown as ContactStagePlugin;wrap.dataset.sampledRelativeSlip=String(model.drawRelativeVelocityBand(u.ctx,u.data[0],u.data[1]!,u.data[2]!,t=>u.valToPos(t,'x',true),v=>u.valToPos(v,'y',true),u.bbox,theme==='projector'));}else delete wrap.dataset.sampledRelativeSlip; }],
          setCursor: [
            (u) => {
              const idx = u.cursor.idx;
              if (idx === null || idx === undefined) return;
              if (latestRef.current.isPlaying || syncingPlotRef.current) return;
              const tVal = u.data[0]?.[idx];
              if (typeof tVal === 'number' && Number.isFinite(tVal)) {
                latestRef.current.onScrubTime(tVal);
              }
            }
          ]
        }
      };

      return new uPlot(opts, [[0], [0], [0]], wrap);
    };

    let plot: uPlot | null = null;
    let previous = { width: 0, height: 0, axisPx: -1 };
    let pending = 0;
    const reconcile = () => {
      pending = 0;
      const width = wrap.clientWidth;
      const height = measureHeight();
      if (uplotWrapRef.current !== wrap || width < 1 || height < 1) return;
      const axisPx = axisPixels();
      if (!plot || axisPx !== previous.axisPx) {
        plot?.destroy();
        // A presentation resize does not reset the source history, simulation
        // clock, channels, or the inspected playback sample.
        plot = createPlot(width, height, axisPx);
        uplotInstanceRef.current = plot;
        syncUPlotData(true);
      } else if (width !== previous.width || height !== previous.height) {
        plot.setSize({ width, height });
      }
      wrap.dataset.scopeAxisCssPx = axisPx ? String(axisPx) : 'uplot-default';
      wrap.dataset.scopePlotSize = [width, height].join('x');
      previous = { width, height, axisPx };
    };
    const schedule = () => {
      if (!pending) pending = requestAnimationFrame(reconcile);
    };
    reconcile();
    const ro = new ResizeObserver(schedule);
    ro.observe(wrap);
    if (wrap.parentElement) ro.observe(wrap.parentElement);
    density.addEventListener('change', schedule);
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (pending) cancelAnimationFrame(pending);
      ro.disconnect();
      density.removeEventListener('change', schedule);
      window.removeEventListener('resize', schedule);
      plot?.destroy();
      uplotInstanceRef.current = null;
    };
  }, [plugin.meta.id, channelA, channelB, theme, oscilloscopeCollapsed, presentationMode, heroScope, hasDemoAxisLabel, reducedTimeScope, splitScopeUnits, deviceScope,semanticScope,circuitScope,mechanicsScope,measuredScope,odeScope,chaseScope,(turntableStage||plugin.meta.id==='em-lc-rlc-oscillation')?params.mode:undefined,plugin.meta.id==='em-lc-rlc-oscillation'&&(isExactE09SeriesPeak(params)||isExactE09DetunedDrive(params)||isExactE09LosslessPeak(params)||isExactE09LosslessDetunedDrive(params)),plugin.meta.id==='wave-vibration-coupling'&&(stockInterferenceBeat(params)==='interference-anti-phase-misconception'||stockStandingBeat(params)==='standing-wave-node'),plugin.meta.id==='wave-vibration-coupling'&&stockStandingBeat(params),plugin.meta.id==='em-lc-rlc-oscillation'&&isExactE09ZeroExcitation(params)]);

  return (
    <div className="relative flex flex-1 min-h-0" data-b4-atwood-studio={atwoodStudio ? 'true' : undefined}>
      {/* 主 Canvas 画布容器 */}
      <div
        ref={stageBoxRef}
        data-testid="stage-canvas-box"
        data-viewport-zoom-percent={zoomPercent}
        className="absolute inset-0 min-h-0 rounded-xl overflow-hidden border"
        style={{
          borderColor: 'var(--pf-border)',
          backgroundColor: 'var(--pf-canvas-bg)'
        }}
      >
        {showThree ? (
          <Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-sky-300 text-sm">
                正在按需加载 Vanilla Three.js 3D 舞台...
              </div>
            }
          >
            <LazyThreeStage
              key={plugin.meta.id}
              plugin={plugin as SimulationPluginV2<ParamRecord, unknown>}
              simState={readDisplayedFrame(plugin.meta.id)?.state ?? null}
              getFrameState={() => readDisplayedFrame(plugin.meta.id)?.state ?? null}
              params={params}
              getFrameParams={() => latestRef.current.params}
              storyCameraCommandRef={storySpatialCommandRef}
              paintedCameraRef={paintedSpatialCameraRef}
              activeLayers={threeLayers}
              getFrameLayers={readDisplayedLayers}
              presentationMode={presentationMode}
              theme={theme}
              morphTarget={view3dEnabled ? 0 : 1}
              initialFlatViewport={initialFlatViewportRef.current}
              initialB1AutoFit={!userTransformedViewRef.current}
              b1AutoFitAllowed={(!storyDeck||(plugin.meta.id==='stse-tokamak-magnetic-mirror'&&storyDeck===(plugin as unknown as FusionStagePlugin).storyDecks[0]))&&activeFrameId==='ground'&&scrubTime===null}
              stockDeviceStory={isStockS02Story(plugin,storyDeck)&&activeFrameId==='ground'&&scrubTime===null}
              b1ResetViewNonce={resetViewNonce}
              b1ScopeCollapsed={oscilloscopeCollapsed}
              onMorphProgress={onMorphProgress}
              onMorphFlat={completeFlatMorph}
              allowDirectInitialEdit={!isPlaying&&scrubTime===null&&!poeMasked&&!storyDeck&&
                (plugin.meta.id==='em-3d-magnetic-fields'||plugin.meta.id==='stse-tokamak-magnetic-mirror')}
              onDirectInitialEdit={(key,value,label)=>{
                const cur=latestRef.current;
                const eligible=cur.plugin.meta.id==='em-3d-magnetic-fields'||
                  (cur.plugin.meta.id==='stse-tokamak-magnetic-mirror'&&(key==='pitchAngleDeg'||key==='speed0'));
                if(eligible&&!cur.isPlaying&&!cur.poeMasked&&cur.scrubTime===null&&
                   !requestedStoryDeckRef.current&&readDisplayedFrame(plugin.meta.id)?.t===0)onUpdateParamsBatch({[key]:value},label);
              }}
              onWebGLFallback={() => { setHeldThreeId(null); onWebGLFallback?.(); }}
            />
          </Suspense>
        ) : (
          <canvas
            ref={canvasRef}
            data-testid="simulation-canvas"
            className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
            onDoubleClick={onResetView}
            onPointerDown={(e) => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              storyCameraTweenRef.current = null;
              const rect = canvas.getBoundingClientRect();
              const sx = e.clientX - rect.left;
              const sy = e.clientY - rect.top;
              if (e.pointerType === 'touch') {
                activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
                canvas.setPointerCapture?.(e.pointerId);
                if (activePointersRef.current.size === 2) {
                  const [first, second] = [...activePointersRef.current.values()];
                  if (!first || !second) return;
                  const startX = (first.x + second.x) * 0.5;
                  const startY = (first.y + second.y) * 0.5;
                  pinchGestureRef.current = {
                    initialDistance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
                    startX,
                    startY,
                    camera: { ...cameraRef.current }
                  };
                  dragModeRef.current = null;
                  hoveredHandleIdRef.current = null;
                  if(autoFrameStage||nuclearStage||plugin.meta.id==='stse-em-devices-suite'||plugin.meta.id==='builder-custom-ode-lab'||chaseStage||cradleStage||inductionStage||contactStage||verticalStage||turntableStage||springStage||collisionStage||rollingStage||advancedStage||relativityStage||shmStage||capacitorStage||acStage||wireStage||eddyStage||generatorStage||lcStage||waveStage||rippleStage||transformerStage||orbitCompareStage||m10HohmannStage||m10KeplerStage||m10BinaryStage||waveOpticsStage||(atomicStage&&!atomicStaticStage)){userTransformedViewRef.current=true;renderFrameToCanvas();}
                  canvas.style.cursor = 'grabbing';
                  return;
                }
              }
              const v2 = plugin as SimulationPluginV2<ParamRecord, unknown>;
              const state = readDisplayedFrame(plugin.meta.id)?.state ?? null;
              const { effectiveVp } = computeEffectiveViewport(viewportRef.current, state);
              if (state !== null && !latestRef.current.poeMasked && v2.getControlHandles && e.button === 0 && (!capacitorStage||latestRef.current.scrubTime===null) && (plugin.meta.id!=='builder-optics-ray'||(!latestRef.current.isPlaying&&latestRef.current.scrubTime===null))) {
                const h=pickControlHandle(v2.getControlHandles(state, latestRef.current.params, effectiveVp),effectiveVp,{x:sx,y:sy},readDisplayedLayers(),
                  handle=>Math.max(e.pointerType==='touch'&&(handle.requiredLayer||
                    // E01 dipole source markers are always painted, independent of optional layers.
                    // Match the audited 22px native touch target in standalone without widening other controls.
                    (plugin.meta.id==='em-electrostatic-field'&&(handle.id==='q1-pos'||handle.id==='q2-pos')))?22:0,
                    14*classroomHandleMark(plugin.meta.id,effectiveVp,handle.id)));
                if(h){
                  canvas.setPointerCapture?.(e.pointerId);
                  dragModeRef.current = { kind: 'handle', handle: h, pointerId:e.pointerId,
                    frozen:plugin.meta.id==='builder-composite-em-field'||(plugin.meta.id==='em-ac-generator-rms'&&(h.id==='duty-cycle'||h.id==='resistive-load'))||(plugin.meta.id==='mech-shm-resonance'&&h.id==='initial-bob-pose')||(plugin.meta.id==='thermo-cycles-kinetic-md'&&h.id==='carnot-t-hot')||(plugin.meta.id==='em-wireframe-rotation'&&latestRef.current.params.mode==='faraday-disk'&&h.id==='loop-size')?{...effectiveVp}:undefined };
                  hoveredHandleIdRef.current = h.id;
                  canvas.style.cursor = 'grabbing';
                  if(h.requiredLayer)renderFrameToCanvas();
                  return;
                }
              }
              canvas.setPointerCapture?.(e.pointerId);
              dragModeRef.current = { kind: 'pan', lastX: e.clientX, lastY: e.clientY };
              // Like OrbitControls' start, pointer-down establishes camera
              // ownership before the first movement; a resize/fit cannot race
              // the teacher between gesture start and its first delta.
              if(autoFrameStage||nuclearStage||plugin.meta.id==='stse-em-devices-suite'||plugin.meta.id==='builder-custom-ode-lab'||chaseStage||cradleStage||inductionStage||contactStage||verticalStage||turntableStage||springStage||collisionStage||rollingStage||advancedStage||relativityStage||shmStage||capacitorStage||acStage||wireStage||eddyStage||generatorStage||lcStage||waveStage||rippleStage||transformerStage||orbitCompareStage||m10HohmannStage||m10KeplerStage||m10BinaryStage||waveOpticsStage||(atomicStage&&!atomicStaticStage)){userTransformedViewRef.current=true;renderFrameToCanvas();}
              canvas.style.cursor = 'grabbing';
            }}
            onPointerMove={(e) => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const rect = canvas.getBoundingClientRect();
              const sx = e.clientX - rect.left;
              const sy = e.clientY - rect.top;
              if (e.pointerType === 'touch' && activePointersRef.current.has(e.pointerId)) {
                activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
              }

              const pinch = pinchGestureRef.current;
              if (pinch && activePointersRef.current.size >= 2) {
                const [first, second] = [...activePointersRef.current.values()];
                if (!first || !second) return;
                const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
                const centerX = (first.x + second.x) * 0.5;
                const centerY = (first.y + second.y) * 0.5;
                const zoomed = zoomViewportAtCursor(
                  pinch.camera,
                  pinch.startX,
                  pinch.startY,
                  viewportRef.current.width,
                  viewportRef.current.height,
                  distance / pinch.initialDistance,
                  (latestRef.current.plugin as SimulationPluginV2<ParamRecord,unknown>).defaultView?.minScale
                );
                const next = {
                  ...zoomed,
                  offsetX: zoomed.offsetX + centerX - pinch.startX,
                  offsetY: zoomed.offsetY + centerY - pinch.startY
                };
                userTransformedViewRef.current = true;
                cameraRef.current = next;
                viewportRef.current = { ...viewportRef.current, ...next };
                setZoomPercent(Math.round((next.scale / Math.max(1e-6, baseScaleRef.current)) * 100));
                setOverlayViewport(viewportRef.current);
                renderFrameToCanvas();
                return;
              }

              const mode = dragModeRef.current;
              if (!mode) {
                if (e.pointerType === 'touch') return;
                const v2 = plugin as SimulationPluginV2<ParamRecord, unknown>;
                const state = readDisplayedFrame(plugin.meta.id)?.state ?? null;
                const { effectiveVp } = computeEffectiveViewport(viewportRef.current, state);
                let nearestId: string | null = null;
                if (state !== null && !latestRef.current.poeMasked && v2.getControlHandles) {
                  nearestId = pickControlHandle(v2.getControlHandles(state, latestRef.current.params, effectiveVp),effectiveVp,
                    {x:sx,y:sy},readDisplayedLayers(),h=>14*classroomHandleMark(plugin.meta.id,effectiveVp,h.id))?.id??null;
                }
                if (nearestId !== hoveredHandleIdRef.current) {
                  hoveredHandleIdRef.current = nearestId;
                  renderFrameToCanvas();
                }
                canvas.style.cursor = nearestId ? 'pointer' : 'grab';
                return;
              }
              if (mode.kind === 'handle') {
                const frame = readDisplayedFrame(plugin.meta.id);
                if (mode.pointerId!==e.pointerId || !frame || latestRef.current.poeMasked || (mode.handle.requiredLayer&&!readDisplayedLayers().has(mode.handle.requiredLayer))) return;
                if(plugin.meta.id==='builder-optics-ray'&&(latestRef.current.isPlaying||latestRef.current.scrubTime!==null||frame.t!==0))return;
                if(mode.frozen&&(latestRef.current.isPlaying||latestRef.current.scrubTime!==null||frame.t!==0||mode.frozen.width!==viewportRef.current.width||mode.frozen.height!==viewportRef.current.height))return;
                const { effectiveVp } = computeEffectiveViewport(viewportRef.current, frame.state);
                const world = screenToWorld(sx, sy, mode.frozen??effectiveVp);
                onUpdateParamsBatch(mode.handle.onDrag(world), `拖拽手柄 ${mode.handle.label}`);
              } else {
                const dx = e.clientX - mode.lastX;
                const dy = e.clientY - mode.lastY;
                mode.lastX = e.clientX;
                mode.lastY = e.clientY;
                const next = panViewport(cameraRef.current, dx, dy);
                userTransformedViewRef.current = true;
                cameraRef.current = next;
                viewportRef.current = {
                  ...viewportRef.current,
                  offsetX: next.offsetX,
                  offsetY: next.offsetY
                };
                setOverlayViewport(viewportRef.current);
                renderFrameToCanvas();
              }
            }}
            onPointerUp={(e) => {
              const held=dragModeRef.current;
              if(held?.kind==='handle'&&held.pointerId!==e.pointerId)return;
              if(held?.kind==='handle'&&held.frozen){b1FitKeyRef.current='';b1FitAtRef.current=-Infinity;}

              activePointersRef.current.delete(e.pointerId);
              if (activePointersRef.current.size < 2) pinchGestureRef.current = null;
              dragModeRef.current = null;
              if (e.pointerType === 'touch') hoveredHandleIdRef.current = null;
              const canvas = canvasRef.current;
              if (canvas) canvas.style.cursor = hoveredHandleIdRef.current ? 'pointer' : 'grab';
              if(plugin.meta.id==='builder-optics-ray'||(held?.kind==='handle'&&held.frozen))renderFrameToCanvas();
              if((chaseStage||cradleStage||contactStage||verticalStage||turntableStage||springStage||collisionStage||rollingStage||advancedStage||relativityStage||capacitorStage||acStage||wireStage||eddyStage||generatorStage||lcStage||waveStage||rippleStage||transformerStage||orbitCompareStage||m10KeplerStage||m10HohmannStage||plugin.meta.id==='mech-constrained-velocity'||plugin.meta.id==='mech-projectile-coupling')&&!userTransformedViewRef.current)renderFrameToCanvas();
            }}
            onPointerCancel={(e) => {
              const held=dragModeRef.current;
              if(held?.kind==='handle'&&held.pointerId!==e.pointerId)return;
              if(held?.kind==='handle'&&held.frozen){b1FitKeyRef.current='';b1FitAtRef.current=-Infinity;}

              activePointersRef.current.clear();
              pinchGestureRef.current = null;
              dragModeRef.current = null;
              hoveredHandleIdRef.current = null;
              const canvas = canvasRef.current;
              if (canvas) canvas.style.cursor = 'grab';
              if(plugin.meta.id==='builder-optics-ray'||(held?.kind==='handle'&&held.frozen))renderFrameToCanvas();
              if((chaseStage||cradleStage||contactStage||verticalStage||turntableStage||springStage||collisionStage||rollingStage||advancedStage||relativityStage||capacitorStage||acStage||wireStage||eddyStage||generatorStage||lcStage||waveStage||rippleStage||transformerStage||orbitCompareStage||m10KeplerStage||m10HohmannStage||plugin.meta.id==='mech-constrained-velocity'||plugin.meta.id==='mech-projectile-coupling')&&!userTransformedViewRef.current)renderFrameToCanvas();
            }}
            onLostPointerCapture={(e) => {
              const held=dragModeRef.current;
              if(plugin.meta.id!=='mech-shm-resonance'||held?.kind!=='handle'||held.pointerId!==e.pointerId||held.handle.id!=='initial-bob-pose')return;
              activePointersRef.current.delete(e.pointerId);
              if(activePointersRef.current.size<2)pinchGestureRef.current=null;
              dragModeRef.current=null;hoveredHandleIdRef.current=null;
              e.currentTarget.style.cursor='grab';
              renderFrameToCanvas();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'touch' || dragModeRef.current) return;
              if (hoveredHandleIdRef.current) {
                hoveredHandleIdRef.current = null;
                renderFrameToCanvas();
              }
              const canvas = canvasRef.current;
              if (canvas) canvas.style.cursor = 'grab';
            }}
          />
        )}

        {!showThree && !isPlaying && scrubTime === null && !poeMasked && !storyDeck && (plugin as SimulationPluginV2).getDirectScalarGroups && (
          <DirectScalarControls key={plugin.meta.id+':'+String(params.mode??params.sceneMode??'')} source={plugin as SimulationPluginV2}
            params={params} rootRef={directScalarRoot} surfaceRef={directScalarSurface}
            renderEditor={element=>{
              const id=atomicStaticStage&&presentationMode&&window.matchMedia('(max-width:500px) and (max-height:720px) and (orientation:portrait)').matches?'pf-bohr-direct-editor-dock':
                plugin.meta.id==='thermo-cycles-kinetic-md'&&!presentationMode&&rightSidebarOpen&&window.matchMedia('(max-width:1100px)').matches?'pf-thermal-direct-editor-dock':null;
              const dock=id?document.getElementById(id):null;
              return dock?createPortal(element,dock):element;
            }}
            onCommit={(key,value,label)=>{if (!latestRef.current.isPlaying && latestRef.current.scrubTime===null && readDisplayedFrame(plugin.meta.id)?.t===0)
              onUpdateParamsBatch({[key]:value}, label);}} />
        )}

        {/* V2 实测工具箱叠加层（虚拟直尺 / 0.1° 量角器 / 三点圆规） */}
        {(rulerMounted || measureTool !== 'none') && <Suspense fallback={null}><RulerToolboxOverlay
          activeTool={measureTool}
          rulerRecoveryBounds={contactStage?contactSafeRef.current?.safe:verticalStage?verticalSafeRef.current?.safe:orbitCompareStage?orbitCompareSafeRef.current?.safe:
            constrainedScope&&params.mode==='dual-rope-pull'&&!presentationMode ? {
              left:18, top:18,
              right:overlayViewport.width-(rightSidebarOpen?Math.min(320,overlayViewport.width/3):18),
              bottom:overlayViewport.height-(oscilloscopeCollapsed?18:Math.min(170,overlayViewport.height/4))
            } : undefined}
          measurementSpace={chaseScope?{kind:'horizontal',factor:1,unit:'m'}:orbitCompareStage?{kind:'metric',factor:1,unit:'LU'}:orbitScope?{kind:'metric',factor:1,unit:params.mode==='binary-lagrange'?'a':'r₁'}:capacitorStage?{kind:'vertical',factor:1000/DISPLAY_LENGTH_PER_M,unit:'mm'}:acStage&&params.mode==='oscilloscope-lissajous'?{kind:'metric',factor:CRT_CM_PER_DRAW_UNIT,unit:'cm'}:acStage&&(params.mode==='ac-square-wave'||params.mode==='ac-sine-wave')?{kind:'horizontal',factor:1,unit:'m'}:undefined}
          viewport={(contactStage||verticalStage)?viewportRef.current:overlayViewport}
          frameOrigin={computeEffectiveViewport((contactStage||verticalStage)?viewportRef.current:overlayViewport, readDisplayedFrame(plugin.meta.id)?.state ?? null).projectionOrigin}
        /></Suspense>}

        {!presentationMode && (atwoodStudio
          ? <div data-b4-atwood-force-hud style={{ '--pf-atwood-force-hud-top':
              b4AtwoodStudioHudLanes(b4AtwoodTypography(overlayViewport.width, overlayViewport.height).statusBaseline, false, false).forceTop + 'px'
            } as React.CSSProperties}><AutoFbdBadge active={autoFbdEnabled && !poeMasked} count={fbdCount} /></div>
          : <AutoFbdBadge active={autoFbdEnabled && !poeMasked} count={fbdCount} />)}

        {!presentationMode && (
          <>
            <div
              ref={toolDockRef}
              data-testid="stage-tool-dock"
              style={toolDockWidget.modified ? toolDockWidget.style : undefined}
              className="absolute bottom-3 left-3 z-10 flex flex-col items-start gap-1.5"
            >
              {(plugin.meta.id === 'builder-circuit-mna' || plugin.meta.id === 'circuit-dc-capacitor-mna') && (
                <div data-testid="b2-potential-scale" className="pf-floating-glass flex items-center gap-2.5 rounded-xl border border-white/10 px-3 py-1.5 font-mono text-[10px] text-slate-300 shadow-xl">
                  <span>0V / {Number(params.emf ?? 12).toFixed(0)}V</span>
                  <span data-divider-palette={params.topology==='divider-lamp'?(params.emf===0?'zero':'range'):undefined} className="h-1.5 w-20 rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-rose-400" />
                </div>
              )}
              <div className="pf-floating-glass flex items-center gap-1 rounded-2xl border border-white/10 p-1.5 shadow-xl">
              {(plugin.meta.id === 'builder-circuit-mna' || plugin.meta.id === 'circuit-dc-capacitor-mna') && (
                <div data-testid="b2-component-toolbar" className="mr-1 flex items-center gap-0.5 border-r border-white/10 pr-1">
                  {[
                    { topology: 'closed-power', title: '闭合电路', testId: 'b2-topology-closed-power', glyph: 'M2 12h3l2-5 4 10 4-10 2 5h5' },
                    { topology: 'rc-transient', title: 'RC 暂态', testId: 'b2-topology-rc-transient', glyph: 'M2 12h7m0-7v14m6-14v14m0-7h7' },
                    { topology: 'divider-lamp', title: '分压测小灯泡', testId: 'b2-topology-divider-lamp', glyph: 'M2 12h3m14 0h3M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0m3-4 8 8m0-8-8 8' },
                    { topology: 'rc-bridge-charge', title: '含容电桥', testId: 'b2-topology-rc-bridge-charge', glyph: 'M12 2 22 12 12 22 2 12Zm-10 10h7m0-4v8m6-8v8m0-4h7' }
                  ].map((tool) => (
                    <button
                      key={tool.topology}
                      type="button"
                      data-testid={tool.testId}
                      aria-label={tool.title}
                      title={tool.title}
                      aria-pressed={params.topology === tool.topology}
                      onClick={() => onUpdateParamsBatch({ topology: tool.topology }, `切换电路：${tool.title}`)}
                      className={`grid h-9 min-w-9 place-items-center rounded-lg border px-2 text-[11px] font-semibold transition cursor-pointer ${params.topology === tool.topology ? 'border-sky-400/70 bg-sky-400/15 text-sky-200' : 'border-transparent text-slate-300 hover:bg-white/10'}`}
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d={tool.glyph} /></svg>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                data-testid="btn-tool-ruler"
                aria-label="直尺"
                title="虚拟直尺"
                onClick={() => onToggleMeasureTool('ruler')}
                className={`pf-touch-target grid place-items-center rounded-xl border px-2 transition ${measureTool === 'ruler' ? 'border-sky-400 bg-sky-400/20 text-sky-200' : 'border-transparent text-slate-300 hover:bg-white/10'}`}
              >
                <Ruler className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="btn-tool-protractor"
                aria-label="量角器"
                title="0.1° 量角器"
                onClick={() => onToggleMeasureTool('protractor')}
                className={`pf-touch-target grid place-items-center rounded-xl border px-2 transition ${measureTool === 'protractor' ? 'border-amber-400 bg-amber-400/20 text-amber-200' : 'border-transparent text-slate-300 hover:bg-white/10'}`}
              >
                <MoveDiagonal2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="btn-reset-view"
                aria-label="居中复位"
                title={rippleStage&&rippleManualCrop?'手动取景超出完整安全区，点击恢复完整图':'居中复位视口'}
                data-ripple-manual-crop={rippleStage?String(rippleManualCrop):undefined}
                style={rippleStage&&rippleManualCrop?{color:theme==='projector'?'#92400e':'#fbbf24'}:undefined}
                onClick={onResetView}
                className="pf-touch-target grid place-items-center rounded-xl border border-transparent px-2 text-slate-300 transition hover:bg-white/10 hover:text-sky-200"
              >
                {rippleStage&&rippleManualCrop?<span className="whitespace-nowrap text-[11px]">完整取景</span>:<RotateCcw className="h-4 w-4" />}
              </button>
              <span data-testid="viewport-zoom-badge" className="pr-1 font-mono text-[11px] text-slate-400">
                {zoomPercent}%
              </span>
            </div>
              <WidgetControls
                id="stage-tool-dock"
                label="测量工具栏"
                corner="ne"
                movePosition="top-left"
                targetRef={toolDockRef}
              />
            </div>


          </>
        )}

        {/* POE 预测遮罩层 */}
        {poeMasked && (
          <div
            data-testid="poe-mask-overlay"
            className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 backdrop-blur-sm text-center p-6 z-10"
          >
            <div className="max-w-lg rounded-2xl border border-amber-400/50 bg-slate-900/95 p-6 shadow-2xl">
              <div className="text-amber-300 font-bold text-lg mb-2">
                POE 课堂预测遮罩已启用（Predict）
              </div>
              <p className="text-slate-200 text-sm leading-relaxed mb-4">
                轨迹预测、动态包络线与实时示波器曲线已隐藏。请引导学生先根据已知条件口头预测运动轨迹、临界状态与图像斜率变化，再点击下方按钮揭晓观察。
              </p>
              <button
                type="button"
                onClick={onTogglePoeMask}
                className="pf-touch-target px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold hover:bg-amber-300 transition cursor-pointer"
              >
                揭晓观察（Observe）
              </button>
            </div>
          </div>
        )}
      </div>

      {!presentationMode && !oscilloscopeCollapsed && !transformerStage && !waveOpticsStage && !thermoStaticStage && !mechanicsTapeStaticStage && (
        <div
          ref={scopeDockRef}
          data-testid="floating-scope-dock"
          style={scopeDockWidget.modified ? scopeDockWidget.style : undefined}
          data-b4-atwood-replay={atwoodStudio && scrubTime !== null ? 'true' : undefined}
          data-replay={scrubTime !== null ? 'true' : undefined}
          data-scope-units={splitScopeUnits ? 'separate' : 'shared'}
          className={`pf-floating-glass pf-compact-scope absolute bottom-3 left-1/2 z-10 w-[min(410px,calc(100%-24px))] -translate-x-1/2 overflow-hidden rounded-2xl border border-white/10 px-3 pt-2 shadow-2xl ${heroScope ? 'pf-hero-scope' : ''} ${thermalCycleStage ? 'min-[768px]:max-[1023px]:left-auto min-[768px]:max-[1023px]:right-3 min-[768px]:max-[1023px]:translate-x-0' : ''}`}>
          <div className="mb-1 flex min-h-7 items-center justify-between gap-1.5 py-0.5 text-xs">
            <span className="shrink-0 font-semibold" style={{color:equilibriumScope?'var(--pf-text-muted)':undefined}} title={x01Scope?'运行采样时间，不是纸带各测点的打点时刻':equilibriumScope?'准静态参数扫描时间，不是物体运动时间':orbitScope?'横轴为演示时间 tSim，非实际物理秒或归一化时间 τ':undefined}>{x01Scope||equilibriumScope||orbitScope?'示波器 · 演示':'示波器'}</span>
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
              <button
                type="button"
                data-testid="scope-channel-a" data-channel-key={channelA}
                aria-label="切换示波器通道 A"
                title={`${specA?.label ?? '通道 A'} (${specA?.unit ?? ''}) · 点击切换`}
                style={semanticScope ? {color:scopeColorA, borderColor:scopeColorA, backgroundColor:scopeColorA+'20'} : undefined}
                onClick={() => {
                  const index = channels.findIndex((channel) => channel.key === channelA);
                  setChannelA(channels[(index + 1) % Math.max(1, channels.length)]?.key ?? channelA);
                }}
                className="min-w-0 max-w-full flex-initial truncate rounded-full border border-sky-300/30 bg-sky-400/15 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-400/25 cursor-pointer"
              >
                {channelA === 'v1' ? 'v-t' : channelA === 'current' ? 'I-t' : `${specA?.label ?? 'A'}-t`}{semanticScope && specA?.unit ? ` · ${specA.unit}` : ''}
              </button>
              <button
                type="button"
                data-testid="scope-channel-b" data-channel-key={channelB}
                aria-label="切换示波器通道 B"
                title={`${specB?.label ?? '通道 B'} (${specB?.unit ?? ''}) · 点击切换`}
                style={semanticScope ? {color:scopeColorB, borderColor:scopeColorB, backgroundColor:scopeColorB+'20'} : undefined}
                onClick={() => {
                  const index = channels.findIndex((channel) => channel.key === channelB);
                  setChannelB(channels[(index + 1) % Math.max(1, channels.length)]?.key ?? channelB);
                }}
                className="min-w-0 max-w-full flex-initial truncate rounded-full border border-amber-300/30 bg-amber-400/15 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
              >
                {channelB === 'v1' ? 'v-t' : channelB === 'current' ? 'I-t' : `${specB?.label ?? 'B'}-t`}{semanticScope && specB?.unit ? ` · ${specB.unit}` : ''}
              </button>
            </div>
            {scrubTime !== null && (
              <button type="button" data-testid={atwoodStudio ? 'btn-b4-atwood-return-latest' : 'btn-scope-return-latest'}
                onClick={() => onScrubTime(null)} className="min-w-0 max-w-[168px] shrink truncate whitespace-nowrap text-[11px] text-amber-300">
                回放 {reducedTimeScope ? `t*=${scrubTime.toFixed(3)}` : `${scrubTime.toFixed(2)}s`} · 回到最新
              </button>
            )}
            <button
              type="button"
              data-testid="btn-toggle-oscilloscope"
              onClick={onToggleOscilloscope}
              aria-label="收起示波器"
              title="收起示波器"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-300 hover:bg-white/10"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
          <div data-has-axis-label={hasDemoAxisLabel ? 'true' : undefined} className={`pf-scope-plot-frame relative overflow-hidden ${heroScope ? 'pf-hero-scope-chart' : measuredScope ? 'h-[104px]' : 'h-[82px]'}`}>
            <div ref={uplotWrapRef} data-testid="uplot-container" className="w-full" />
            {heroScope && <div data-testid="scope-empty" className="pf-scope-empty absolute inset-0 place-items-center text-xs" style={{color:'var(--pf-text-muted)'}}>运行或单步后显示真实采样曲线</div>}
            {!heroScope && !measuredScope && <div ref={circuitScopeEmptyRef} data-testid="scope-empty" className="absolute inset-0 place-items-center text-xs" style={{display:'grid',color:'var(--pf-text-muted)'}}>运行或单步后显示真实采样曲线</div>}
            {measuredScope && <div ref={circuitScopeEmptyRef} data-testid={x01Scope?'x01-scope-empty':relativityStage?'f12-scope-empty':advancedStage?'f11-scope-empty':rollingStage?'f10-scope-empty':atomicStage?'f04-scope-empty':thermalCycleStage?'f02-scope-empty':thermoStage?'f01-scope-empty':rippleStage?'ripple-scope-empty':waveStage?'wave-scope-empty':magneticStage?'magnetic-scope-empty':lcStage?'lc-scope-empty':generatorStage?'generator-scope-empty':eddyStage?'eddy-scope-empty':wireStage?'wire-scope-empty':acStage?'ac-scope-empty':capacitorStage?'capacitor-scope-empty':electroStage?'electro-scope-empty':shmStage?'shm-scope-empty':collisionStage?'collision-scope-empty':springStage?'spring-scope-empty':turntableStage?'turntable-scope-empty':verticalStage?'vertical-scope-empty':contactStage?'contact-scope-empty':equilibriumScope?'equilibrium-scope-empty':constrainedScope?'constrained-scope-empty':projectileScope?'projectile-scope-empty':chaseScope?'chase-scope-empty':odeScope?'ode-scope-empty':mechanicsScope?'b4-scope-empty':'b2-scope-empty'} className="absolute inset-0 place-items-center text-xs" style={{display:'grid',color:'var(--pf-text-muted)'}}>运行或单步后显示真实采样曲线</div>}
            {poeMasked && (
              <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-slate-950/85 text-xs font-semibold text-amber-300">
                示波器曲线已在 POE 预测阶段遮蔽
              </div>
            )}
          </div>
          <WidgetControls
            id="floating-scope-dock"
            label="示波器"
            corner="nw"
            movePosition="top-center"
            targetRef={scopeDockRef}
          />
        </div>
      )}
      {!presentationMode && oscilloscopeCollapsed && !transformerStage && !waveOpticsStage && !thermoStaticStage && !mechanicsTapeStaticStage && (
        <button
          type="button"
          data-testid="btn-expand-oscilloscope"
          onClick={onToggleOscilloscope}
          className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/10 bg-slate-900/75 px-4 py-2 text-xs font-medium text-slate-200 shadow-xl backdrop-blur-xl transition hover:text-sky-200"
        >
          <Crosshair className="h-3.5 w-3.5" /> 展开示波器
        </button>
      )}
    </div>
  );
};
