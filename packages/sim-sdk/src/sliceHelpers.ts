/**
 * Shared slice UI helpers extracted out of individual simulation directories
 * so singlefile exports do not carry cross-model dependency edges.
 */

/** Keep independent units recognizable even when their normalized traces lie
 * on exactly the same pixels. Dashed B is drawn over solid A by uPlot. */
export function m07TensionEnergyScopeStyle(
  isTurntable: boolean,
  mode: unknown,
  theme: string,
  channelA: string,
  channelB: string
): { a: string; b: string; dashB: number[] } | undefined {
  if (
    !isTurntable ||
    mode !== 'turntable-dual' ||
    !(
      (channelA === 'tensionN' && channelB === 'kineticEnergy') ||
      (channelB === 'tensionN' && channelA === 'kineticEnergy')
    )
  ) {
    return undefined;
  }
  const tension = theme === 'projector' ? '#0369a1' : '#38bdf8';
  const energy = theme === 'projector' ? '#6b21a8' : '#c084fc';
  return {
    a: channelA === 'tensionN' ? tension : energy,
    b: channelB === 'tensionN' ? tension : energy,
    dashB: [7, 4],
  };
}

/** Preserve true off-grid centimetres in the existing compression control.
 * Mouse/keyboard stay native, limits and model schema stay unchanged. */
export function classroomCompressionStep(
  springControls: boolean,
  key: string,
  params: Readonly<Record<string, unknown>>,
  value: number,
  legacy: number | undefined
): number | undefined {
  if (
    !springControls ||
    key !== 'initialComp' ||
    legacy !== 0.1 ||
    params.mass1 !== 1 ||
    params.mass2 !== 2 ||
    params.springK !== 30 ||
    params.inclineDeg !== 30 ||
    params.externalForce !== 0
  ) {
    return legacy;
  }
  const on = (n: number) => Math.abs(n - Math.round(n)) < 1e-8;
  // The stock tangent is .98 m. Keep .01 across the nearby decimal
  // boundary (1.00 m), so one step above it can be undone with one step.
  const tangentClassroomRange = value >= 0.9 - 1e-8 && value <= 1.1 + 1e-8;
  return Number.isFinite(value) && on(value * 100) && (tangentClassroomRange || !on(value * 10))
    ? 0.01
    : legacy;
}
