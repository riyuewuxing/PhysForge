declare module 'virtual:physforge-target-v5-scene' {
  import type { ParamRecord } from '@physforge/sim-sdk';
  import type { DeclarativeSceneDefinition } from '../../web/src/v5-scene/DeclarativeSceneRegistry.js';
  const scene: DeclarativeSceneDefinition<ParamRecord, unknown> | undefined;
  export default scene;
}

declare const __PF_IS_V5_SVG__: boolean;
