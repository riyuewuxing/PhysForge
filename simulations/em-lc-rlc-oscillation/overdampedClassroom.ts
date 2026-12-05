import type { LcRlcParams, LcRlcState } from './engine.js';

/** One passive stock classroom family. The hidden drive knob is inactive in this mode. */
export function stockOverdampedRates(s:LcRlcState,p:LcRlcParams) {
  if(p.mode!=='rlc-damped'||p.inductanceH!==.25||p.capacitanceF!==.25||
    p.initialChargeC!==.5||s.initialEnergyJ!==.5||!(s.t===0?s.currentI===0:s.t>0)||
    s.reference.responseKind!==0||s.uDriveV!==0||s.sourceWorkJ!==0||
    s.dampingRegime!==3||s.dampedPeriod!==undefined||s.measuredPeriod!==null) return null;
  const alpha=p.resistanceR/(2*p.inductanceH),omegaSquared=1/(p.inductanceH*p.capacitanceF);
  const discriminant=alpha*alpha-omegaSquared;
  if(!(alpha>0&&Number.isFinite(discriminant)&&discriminant>0)) return null;
  const fast=-alpha-Math.sqrt(discriminant);
  // Use the product of roots to avoid cancellation in the slower rate.
  return {slow:omegaSquared/fast,fast};
}

export const stockOverdampedCaption='过阻尼衰减 · 无振荡周期';

export function stockOverdampedFormula(rates:NonNullable<ReturnType<typeof stockOverdampedRates>>) {
  return {id:'lc-overdamped-roots',label:'过阻尼 · 两个负实根 · 无振荡周期',
    latex:'\\lambda_{\\pm}=-\\frac{R}{2L}\\pm\\sqrt{\\left(\\frac{R}{2L}\\right)^2-\\frac{1}{LC}}',
    substitutedLatex:'\\lambda_+='+
      rates.slow.toFixed(3)+'\\,\\mathrm{s}^{-1},\\;\\lambda_-='+rates.fast.toFixed(3)+'\\,\\mathrm{s}^{-1}'};
}
