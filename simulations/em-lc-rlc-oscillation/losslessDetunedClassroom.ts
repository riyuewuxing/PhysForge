import type { ImpedanceSummary, LcRlcParams } from './engine.js';

// The driven solver starts from q=i=0 for this classroom case. Do not reuse
// the attracting RLC response, true zero drive or exact-resonance envelope.
export function isLosslessDetunedClassroom(p:LcRlcParams):boolean{
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&
    p.resistanceR===0&&p.driveVoltAmpUm===10&&p.driveOmega===4;
}

export const losslessDetunedStatus='无损失谐 · 特解不吸引';
export const losslessDetunedSuperposition='实际＝特解＋不衰减自由项';
export const losslessDetunedSvgTitle='理想 LC 无损失谐：实际响应与非吸引特解';
export const losslessDetunedReferenceCaption=(i:number)=>'特解 '+i.toFixed(3)+' A · 非实际峰值';

export function losslessDetunedFormula(r:ImpedanceSummary){
  const current=r.referenceCurrentPeak,phase=r.phaseRad;
  if(r.responseKind!==2||current===undefined||phase===undefined)return null;
  const reactance=r.xl-r.xc;
  return {id:'lc-reference',label:'零初态实际电荷 · 特解与自由项',
    latex:'\\begin{gathered}A_q=\\frac{U_m}{L(\\omega_0^2-\\omega^2)}\\\\q=A_q[\\cos(\\omega t)-\\cos(\\omega_0 t)]\\end{gathered}',
    substitutedLatex:'\\begin{gathered}\\Delta X='+reactance.toFixed(3)+'\\,\\Omega'+
      '\\\\I_{p,m}='+current.toFixed(3)+'\\,\\mathrm A'+
      '\\\\\\arg Z='+phase.toFixed(3)+'\\,\\mathrm{rad}\\end{gathered}'};
}
