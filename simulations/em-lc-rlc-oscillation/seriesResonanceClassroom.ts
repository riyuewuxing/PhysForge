import type { ImpedanceSummary, LcRlcParams } from './engine.js';

// One classroom circuit with an editable drive-frequency rail. Do not
// promote the unrelated detuned or lossless stock regimes to this lane.
export function isSeriesResonanceClassroom(p:LcRlcParams):boolean {
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&
    p.resistanceR===2&&p.initialChargeC===0&&p.driveVoltAmpUm===10&&
    Number.isFinite(p.driveOmega)&&p.driveOmega>=1&&p.driveOmega<=35;
}

export function stockSeriesReferenceValues(ref:ImpedanceSummary):string {
  return 'X_L-X_C='+(ref.xl-ref.xc).toFixed(3)+'\\,\\Omega,\\;|Z|='+ref.zMag.toFixed(3)+'\\,\\Omega'+
    (ref.referenceCurrentPeak===undefined?'':',\\;I_m='+ref.referenceCurrentPeak.toFixed(3)+'\\,\\mathrm A');
}
