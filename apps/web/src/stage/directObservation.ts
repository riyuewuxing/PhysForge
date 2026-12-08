import type { ParamRecord } from '@physforge/sim-sdk';

/** E02's ideal probe and reference ground change only potential readback.
 * A mixed patch (including geometry, source, mass or topology) always resets. */
export function isDirectObservationPatch(modelId:string,before:ParamRecord,after:ParamRecord):boolean{
  if(modelId!=='em-capacitor-millikan')return false;
  const keys=[...new Set([...Object.keys(before),...Object.keys(after)])].filter(k=>before[k]!==after[k]);
  return keys.length>0&&keys.every(k=>k==='probeFracP'||k==='groundMode');
}
