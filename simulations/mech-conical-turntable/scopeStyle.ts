/** Keep independent units recognizable even when their normalized traces lie
 * on exactly the same pixels. Dashed B is drawn over solid A by uPlot.
 * Do not restyle other selections, cone lessons or other simulators. */
export function m07TensionEnergyScopeStyle(
  modelId: string, mode: unknown, theme: string, channelA: string, channelB: string
): { a: string; b: string; dashB: number[] } | undefined {
  if (modelId !== 'mech-conical-turntable' || mode !== 'turntable-dual' ||
      !((channelA==='tensionN'&&channelB==='kineticEnergy')||
        (channelB==='tensionN'&&channelA==='kineticEnergy'))) return undefined;
  const tension = theme==='projector' ? '#0369a1' : '#38bdf8';
  const energy = theme==='projector' ? '#6b21a8' : '#c084fc';
  return {a:channelA==='tensionN'?tension:energy,b:channelB==='tensionN'?tension:energy,dashB:[7,4]};
}
