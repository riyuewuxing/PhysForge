import { computeLcNaturalOmega, type LcRlcParams } from './engine.js';

// Presentation scope only. The engine already treats exact lossless resonance
// independently of the stock control values, and starts driven mode at q=i=0.
export function isLosslessResonanceClassroom(p:LcRlcParams):boolean{
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&
    p.resistanceR===0&&p.driveVoltAmpUm===10&&Math.abs(p.driveOmega-computeLcNaturalOmega(p))<=1e-12;
}

export const losslessCurrentCaption='电流换向 · 无稳态峰值';
export const losslessEnvelopeCaption='零初态：电荷包络 ∝ t';
export const losslessResonanceSvgTitle='理想 LC 无损谐振：有限时刻与解析参考';

export function losslessResonanceFormula(t:number,p:LcRlcParams,z:number){
  // q(t)=Q_env(t)sin(ω₀t) for the engine's cos source and zero initial state.
  // This finite-time charge envelope is not a current peak or a readout of q.
  const envelope=p.driveVoltAmpUm*t/(2*p.inductanceH*computeLcNaturalOmega(p));
  return {id:'lc-reference',label:'解析电荷包络 · 非瞬时读数',
    latex:'\\begin{gathered}Q_{\\rm env}=\\frac{U_m t}{2L\\omega_0}\\\\q=Q_{\\rm env}\\sin(\\omega_0t)\\end{gathered}',
    substitutedLatex:'\\begin{gathered}Q_{\\rm env}='+envelope.toFixed(3)+'\\,\\mathrm C\\\\|Z|='+z.toFixed(3)+'\\,\\Omega\\end{gathered}'};
}
