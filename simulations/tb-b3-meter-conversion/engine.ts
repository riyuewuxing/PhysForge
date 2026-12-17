import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type MeterConversionMode = 'ammeter' | 'voltmeter' | 'ohmmeter';

export interface MeterConversionParams extends Record<string, number | boolean | string> {
  mode: MeterConversionMode;
  /** 表头满偏电流 I_g (μA) */
  igMicroA: number;
  /** 表头内阻 R_g (Ω) */
  rgOhm: number;
  /** 目标量程：电流表(mA) / 电压表(V) / 欧姆表电池电动势 E(V) */
  targetRange: number;
  /** 被测量输入：电流表(mA) / 电压表(V) / 欧姆表待测电阻 R_x(kΩ) */
  measuredInput: number;
}

export interface MeterConversionState {
  t: number;
  /** 所需改装电阻（并联分流 R_分 或串联分压 R_串 或欧姆表调零电阻 R_调，单位 Ω） */
  addedResistorOhm: number;
  /** 改装后整表等效内阻（欧姆表即中值电阻 R_中，单位 Ω） */
  equivalentROhm: number;
  /** 当前流过表头的真实电流 I_meter (μA) */
  meterCurrentMicroA: number;
  /** 指针偏转比例 deflection ∈ [0, 1.15]（1.0 为满偏） */
  deflectionRatio: number;
  /** 表盘读数值（单位随模式：mA / V / kΩ） */
  scaleReading: number;
  /** 并联分流电流 I_shunt (mA) 或串联分压 U_series (V) */
  branchValue: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeMeterState(
  t: number,
  params: MeterConversionParams,
  prevDeflection?: number
): MeterConversionState {
  const igA = Math.max(1e-5, params.igMicroA * 1e-6);
  const rg = Math.max(1, params.rgOhm);

  let addedResistorOhm = 0;
  let equivalentROhm = rg;
  let meterCurrentA = 0;
  let scaleReading = 0;
  let branchValue = 0;

  if (params.mode === 'ammeter') {
    const iMaxA = Math.max(igA * 1.5, params.targetRange * 1e-3);
    addedResistorOhm = (igA * rg) / (iMaxA - igA);
    equivalentROhm = (rg * addedResistorOhm) / (rg + addedResistorOhm);
    const iInA = Math.max(0, params.measuredInput * 1e-3);
    meterCurrentA = iInA * (addedResistorOhm / (rg + addedResistorOhm));
    branchValue = (iInA - meterCurrentA) * 1e3; // mA
    scaleReading = params.measuredInput;
  } else if (params.mode === 'voltmeter') {
    const uMaxV = Math.max(igA * rg * 1.5, params.targetRange);
    addedResistorOhm = uMaxV / igA - rg;
    equivalentROhm = rg + addedResistorOhm;
    const uInV = Math.max(0, params.measuredInput);
    meterCurrentA = uInV / equivalentROhm;
    branchValue = meterCurrentA * addedResistorOhm; // V
    scaleReading = uInV;
  } else {
    // 欧姆表：R_中 = E / I_g，I = E / (R_中 + R_x)
    const emfV = Math.max(0.5, params.targetRange);
    const rMid = emfV / igA;
    equivalentROhm = rMid;
    addedResistorOhm = Math.max(0, rMid - rg);
    const rxOhm = Math.max(0, params.measuredInput * 1e3);
    meterCurrentA = emfV / (rMid + rxOhm);
    branchValue = rMid * 1e-3; // 中值电阻 kΩ
    scaleReading = rxOhm * 1e-3; // kΩ
  }

  const targetDef = clamp(meterCurrentA / igA, 0, 1.15);
  const deflectionRatio =
    prevDeflection === undefined ? targetDef : prevDeflection + (targetDef - prevDeflection) * 0.35;

  return {
    t,
    addedResistorOhm,
    equivalentROhm,
    meterCurrentMicroA: meterCurrentA * 1e6,
    deflectionRatio,
    scaleReading,
    branchValue,
  };
}

export const meterConversionEngine: SimulationEngine<MeterConversionParams, MeterConversionState> = {
  createInitialState(params) {
    return computeMeterState(0, params);
  },

  step(state, params, dt): StepResult<MeterConversionState> {
    if (dt <= 0) return { nextState: state, events: [] };
    return {
      nextState: computeMeterState(state.t + dt, params, state.deflectionRatio),
      events: [],
    };
  },

  computeObservables(state) {
    return {
      addedResistorOhm: state.addedResistorOhm,
      equivalentROhm: state.equivalentROhm,
      meterCurrentMicroA: state.meterCurrentMicroA,
      deflectionRatio: state.deflectionRatio,
      scaleReading: state.scaleReading,
    };
  },

  checkInvariants(state, _initial, params): InvariantReport[] {
    const igA = Math.max(1e-5, params.igMicroA * 1e-6);
    if (params.mode === 'ammeter') {
      const iMaxA = Math.max(igA * 1.5, params.targetRange * 1e-3);
      const uBranchErr = Math.abs(igA * params.rgOhm - (iMaxA - igA) * state.addedResistorOhm);
      return [
        {
          name: '并联分流等压条件 I_g R_g = (I - I_g) R_分',
          measuredError: uBranchErr,
          tolerance: 1e-5,
          passed: uBranchErr < 1e-5,
          unit: 'V',
        },
      ];
    }
    if (params.mode === 'voltmeter') {
      const uMaxV = Math.max(igA * params.rgOhm * 1.5, params.targetRange);
      const uErr = Math.abs(igA * (params.rgOhm + state.addedResistorOhm) - uMaxV);
      return [
        {
          name: '串联分压满偏条件 I_g(R_g + R_串) = U',
          measuredError: uErr,
          tolerance: 1e-5,
          passed: uErr < 1e-5,
          unit: 'V',
        },
      ];
    }
    const rMid = Math.max(0.5, params.targetRange) / igA;
    const midErr = Math.abs(state.equivalentROhm - rMid);
    return [
      {
        name: '欧姆表中值电阻条件 R_中 = E / I_g',
        measuredError: midErr,
        tolerance: 1e-3,
        passed: midErr < 1e-3,
        unit: 'Ω',
      },
    ];
  },
};
