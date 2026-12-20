/**
 * Lightweight zero-dependency ID list so App.tsx can detect V5 declarative SVG
 * models without pulling Camera2D/SvgPrimitives into the initial entry bundle.
 */
export const DECLARATIVE_SVG_MODEL_IDS: ReadonlySet<string> = new Set([
  'gk-mech-instant-cut-acceleration',
  'gk-em-three-stage-combo-field',
  'gk-mech-collision-spring-energy',
  'mech-block-conveyor',
  'gk-em-particle-magnetic-boundary',
]);

export function isDeclarativeSvgModel(modelId: string): boolean {
  return DECLARATIVE_SVG_MODEL_IDS.has(modelId);
}
