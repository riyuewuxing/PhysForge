import { computeLcNaturalOmega, type LcRlcParams } from './engine.js';

// Preserve the stock zero-source singular case, not all circuits that
// happen to be paused at i=0. initialChargeC is a hidden free-mode parameter;
// the actual driven epoch starts with q=i=0 regardless of that input.
export function isZeroExcitationClassroom(p:LcRlcParams):boolean {
  return p.mode==='rlc-ac-resonance'&&p.inductanceH===.25&&p.capacitanceF===.1&&
    p.resistanceR===0&&p.driveVoltAmpUm===0&&Number.isFinite(p.driveOmega)&&
    Math.abs(p.driveOmega-computeLcNaturalOmega(p))<=1e-12;
}

export const zeroExcitationPeriodCaption='无可测周期 · 零信号未发生过零';
export const zeroExcitationSvgTitle='理想 LC · 零初态与零驱动，无激发';
