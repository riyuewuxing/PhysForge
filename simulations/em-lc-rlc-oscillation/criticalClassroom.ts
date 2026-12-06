import type { LcRlcParams, LcRlcState } from './engine.js';

/** One critical passive lesson. The engine disables even a preset's hidden drive knob. */
export function stockCriticalRate(s:LcRlcState,p:LcRlcParams):number|null {
  if(p.mode!=='rlc-damped'||p.inductanceH!==.25||p.capacitanceF!==.25||p.resistanceR!==2||
    p.initialChargeC!==.5||s.initialEnergyJ!==.5||!(s.t===0?s.currentI===0:s.t>0)||
    s.reference.responseKind!==0||s.uDriveV!==0||s.sourceWorkJ!==0||
    s.dampingRegime!==2||s.dampedPeriod!==undefined||s.measuredPeriod!==null) return null;
  return -p.resistanceR/(2*p.inductanceH);
}

export const stockCriticalCaption='临界阻尼 · 无振荡周期';

export function stockCriticalFormula(rate:number) {
  return {id:'lc-critical-repeated-root',label:'临界阻尼 · 重根与初值响应 · 无振荡周期',
    latex:'\\lambda_1=\\lambda_2=-\\frac{R}{2L},\\quad q(t)=q_0(1-\\lambda t)e^{\\lambda t}',
    substitutedLatex:'\\lambda_1=\\lambda_2='+rate.toFixed(3)+'\\,\\mathrm{s}^{-1},\\quad i_0=0\\,\\mathrm A'};
}
