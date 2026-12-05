import type { ImpedanceSummary, LcRlcParams } from './engine.js';

// This classroom experiment starts in capacitive detuning and allows a
// frequency-rail sweep. The engine zeros actual q and i for driven starts;
// initialChargeC belongs to free motion and can be a hidden file default.
export function isDetunedRlcClassroom(p:LcRlcParams):boolean{
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&
    p.resistanceR===.8&&p.driveVoltAmpUm===10&&Number.isFinite(p.driveOmega)&&
    p.driveOmega>=1&&p.driveOmega<=35;
}

export function detunedRlcReferenceValues(ref:ImpedanceSummary):string|null{
  if(ref.responseKind!==1||ref.phaseRad===undefined||ref.referenceCurrentPeak===undefined)return null;
  return '\\begin{gathered}X_L-X_C='+(ref.xl-ref.xc).toFixed(3)+'\\,\\Omega,\\;\\varphi='+ref.phaseRad.toFixed(3)+
    '\\,\\mathrm{rad}\\\\|Z|='+ref.zMag.toFixed(3)+'\\,\\Omega,\\;I_m='+ref.referenceCurrentPeak.toFixed(3)+'\\,\\mathrm A\\end{gathered}';
}
