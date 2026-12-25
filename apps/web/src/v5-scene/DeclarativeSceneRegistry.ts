import type React from 'react';
import type { ParamRecord, ParamValue } from '@physforge/sim-sdk';
import type { Point2D, WorldBounds2D } from './Camera2D.js';
import type { V5Theme } from './SvgPrimitives.js';

export interface DeclarativeSceneProps<TParams extends ParamRecord = ParamRecord, TState = unknown> {
  readonly state: TState;
  readonly params: TParams;
  readonly theme: V5Theme;
  readonly activeLayers: ReadonlySet<string>;
  readonly autoFbdEnabled: boolean;
  readonly poeMasked: boolean;
  readonly presentationMode?: boolean;
  readonly viewBox: { minX: number; minY: number; width: number; height: number; pixelsPerUnit: number };
  readonly clientToWorld: (clientX: number, clientY: number) => Point2D;
  readonly onUpdateParams: (patch: Record<string, ParamValue>) => void;
  readonly onTriggerAction?: (actionId: string) => void;
}

export interface DeclarativeSceneDefinition<TParams extends ParamRecord = ParamRecord, TState = unknown> {
  readonly modelId: string;
  readonly defaultBounds: (params: TParams) => WorldBounds2D;
  /** Optional dynamic fit-all bounds for multi-body separation (keeps all bodies inside view). */
  readonly getDynamicBounds?: (state: TState, params: TParams) => WorldBounds2D | null;
  /** Optional world-space point to track with dead-zone follow camera. */
  readonly getFollowTarget?: (state: TState, params: TParams) => Point2D | null;
  /** Whether the floating bottom oscilloscope is expanded by default. */
  readonly showOscilloscopeByDefault?: boolean;
  readonly renderScene: (props: DeclarativeSceneProps<TParams, TState>) => React.ReactNode;
}

type AnyDeclarativeScene = DeclarativeSceneDefinition<ParamRecord, unknown>;

const DECLARATIVE_MODEL_LOADERS: Readonly<Record<string, () => Promise<AnyDeclarativeScene>>> = {
  'gk-mech-instant-cut-acceleration': async () =>
    (await import('./scenes/InstantCutAccelerationScene.js')).instantCutAccelerationScene as unknown as AnyDeclarativeScene,
  'gk-em-three-stage-combo-field': async () =>
    (await import('./scenes/ThreeStageComboFieldScene.js')).threeStageComboFieldScene as unknown as AnyDeclarativeScene,
  'gk-mech-collision-spring-energy': async () =>
    (await import('./scenes/CollisionSpringEnergyScene.js')).collisionSpringEnergyScene as unknown as AnyDeclarativeScene,
  'mech-block-conveyor': async () =>
    (await import('./scenes/BlockConveyorScene.js')).blockConveyorScene as unknown as AnyDeclarativeScene,
  'gk-em-particle-magnetic-boundary': async () =>
    (await import('./scenes/MagneticBoundaryDynamicCircleScene.js')).magneticBoundaryDynamicCircleScene as unknown as AnyDeclarativeScene,
};

export function hasDeclarativeScene(modelId: string): boolean {
  return Object.prototype.hasOwnProperty.call(DECLARATIVE_MODEL_LOADERS, modelId);
}

export async function loadDeclarativeScene(modelId: string): Promise<AnyDeclarativeScene | undefined> {
  const loader = DECLARATIVE_MODEL_LOADERS[modelId];
  if (!loader) return undefined;
  return loader();
}
