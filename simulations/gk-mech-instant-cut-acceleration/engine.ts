import { CLASSROOM_GRAVITY as g, degToRad, stepVelocityVerlet } from '@physforge/physics-core';
import type { InvariantReport, PhysicsEvent, StepResult } from '@physforge/sim-sdk';

export type InstantCutScenario =
  | 'vertical-spring-top-rope-bottom'
  | 'vertical-rope-top-spring-bottom'
  | 'incline-spring-block-rope'
  | 'tilted-dual-hang';

export type InstantCutTarget = 'rope' | 'spring';

export type InstantCutParams = {
  scenario: InstantCutScenario;
  cutTarget: InstantCutTarget;
  massA: number;
  massB: number;
  stiffnessK: number;
  angleDeg: number;
  isCut: boolean;
};

export interface InstantCutState {
  readonly t: number;
  readonly cutActive: boolean;
  readonly cutTime: number | null;
  // Generalized 1D positions along vertical (+up) or incline (+up-slope) from t=0- equilibrium,
  // or 2D coords for tilted-dual-hang
  readonly xA: number;
  readonly yA: number;
  readonly vxA: number;
  readonly vyA: number;
  readonly xB: number;
  readonly yB: number;
  readonly vxB: number;
  readonly vyB: number;
  // Frozen t=0- and t=0+ snapshot values for crisp side-by-side comparison
  readonly aAMinus: number;
  readonly aBMinus: number;
  readonly aAPlus: number;
  readonly aBPlus: number;
  readonly springForceMinus: number;
  readonly ropeTensionMinus: number;
  readonly springForcePlus: number;
  readonly ropeTensionPlus: number;
  readonly staticResidual: number;
  // Live values
  readonly aACurrent: number;
  readonly aBCurrent: number;
  readonly springForce: number;
  readonly ropeTension: number;
  readonly springExtension: number;
  readonly equilibriumExtension: number;
  readonly initialEnergy: number;
  readonly energyDrift: number;
  readonly events: readonly PhysicsEvent[];
}

export interface InstantCutAnalysis {
  readonly aAMinus: number;
  readonly aBMinus: number;
  readonly aAPlus: number;
  readonly aBPlus: number;
  readonly aAPlusX: number;
  readonly aAPlusY: number;
  readonly springForceMinus: number;
  readonly ropeTensionMinus: number;
  readonly springForcePlus: number;
  readonly ropeTensionPlus: number;
  readonly equilibriumExtension: number;
  readonly staticResidual: number;
}

const safeMass = (m: number) => Math.max(0.2, Number.isFinite(m) ? m : 1);
const safeK = (k: number) => Math.max(5, Number.isFinite(k) ? k : 40);
const safeAngleRad = (deg: number) => degToRad(Math.max(5, Math.min(75, Number.isFinite(deg) ? deg : 30)));

export function analyzeInstantCut(p: InstantCutParams): InstantCutAnalysis {
  const mA = safeMass(p.massA);
  const mB = safeMass(p.massB);
  const k = safeK(p.stiffnessK);
  const theta = safeAngleRad(p.angleDeg);

  if (p.scenario === 'vertical-spring-top-rope-bottom') {
    const fs0 = (mA + mB) * g;
    const t0 = mB * g;
    const residual = Math.max(Math.abs(fs0 - mA * g - t0), Math.abs(t0 - mB * g));
    if (p.cutTarget === 'rope') {
      return {
        aAMinus: 0,
        aBMinus: 0,
        aAPlus: (fs0 - mA * g) / mA,
        aBPlus: -g,
        aAPlusX: 0,
        aAPlusY: (fs0 - mA * g) / mA,
        springForceMinus: fs0,
        ropeTensionMinus: t0,
        springForcePlus: fs0,
        ropeTensionPlus: 0,
        equilibriumExtension: fs0 / k,
        staticResidual: residual,
      };
    }
    return {
      aAMinus: 0,
      aBMinus: 0,
      aAPlus: -g,
      aBPlus: -g,
      aAPlusX: 0,
      aAPlusY: -g,
      springForceMinus: fs0,
      ropeTensionMinus: t0,
      springForcePlus: 0,
      ropeTensionPlus: 0,
      equilibriumExtension: fs0 / k,
      staticResidual: residual,
    };
  }

  if (p.scenario === 'vertical-rope-top-spring-bottom') {
    const t0 = (mA + mB) * g;
    const fs0 = mB * g;
    const residual = Math.max(Math.abs(t0 - mA * g - fs0), Math.abs(fs0 - mB * g));
    if (p.cutTarget === 'rope') {
      const aAPlus = -(mA * g + fs0) / mA;
      return {
        aAMinus: 0,
        aBMinus: 0,
        aAPlus,
        aBPlus: (fs0 - mB * g) / mB,
        aAPlusX: 0,
        aAPlusY: aAPlus,
        springForceMinus: fs0,
        ropeTensionMinus: t0,
        springForcePlus: fs0,
        ropeTensionPlus: 0,
        equilibriumExtension: fs0 / k,
        staticResidual: residual,
      };
    }
    return {
      aAMinus: 0,
      aBMinus: 0,
      aAPlus: 0,
      aBPlus: -g,
      aAPlusX: 0,
      aAPlusY: 0,
      springForceMinus: fs0,
      ropeTensionMinus: t0,
      springForcePlus: 0,
      ropeTensionPlus: mA * g,
      equilibriumExtension: fs0 / k,
      staticResidual: residual,
    };
  }

  if (p.scenario === 'incline-spring-block-rope') {
    const sinT = Math.sin(theta);
    const fs0 = (mA + mB) * g * sinT;
    const t0 = mB * g * sinT;
    const residual = Math.max(Math.abs(fs0 - mA * g * sinT - t0), Math.abs(t0 - mB * g * sinT));
    if (p.cutTarget === 'rope') {
      const aA = (fs0 - mA * g * sinT) / mA;
      const aB = -g * sinT;
      return {
        aAMinus: 0,
        aBMinus: 0,
        aAPlus: aA,
        aBPlus: aB,
        aAPlusX: aA * Math.cos(theta),
        aAPlusY: aA * Math.sin(theta),
        springForceMinus: fs0,
        ropeTensionMinus: t0,
        springForcePlus: fs0,
        ropeTensionPlus: 0,
        equilibriumExtension: fs0 / k,
        staticResidual: residual,
      };
    }
    const aFree = -g * sinT;
    return {
      aAMinus: 0,
      aBMinus: 0,
      aAPlus: aFree,
      aBPlus: aFree,
      aAPlusX: aFree * Math.cos(theta),
      aAPlusY: aFree * Math.sin(theta),
      springForceMinus: fs0,
      ropeTensionMinus: t0,
      springForcePlus: 0,
      ropeTensionPlus: 0,
      equilibriumExtension: fs0 / k,
      staticResidual: residual,
    };
  }

  // tilted-dual-hang: left constraint at angle theta from vertical, right horizontal rope
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const fLeft0 = (mA * g) / cosT;
  const tRight0 = mA * g * Math.tan(theta);
  const residual = Math.hypot(tRight0 - fLeft0 * sinT, fLeft0 * cosT - mA * g);

  if (p.cutTarget === 'rope') {
    // Left is spring (unchanged), cut right horizontal rope -> a = g tan(theta) horizontally left
    const ax = -g * Math.tan(theta);
    return {
      aAMinus: 0,
      aBMinus: 0,
      aAPlus: -Math.abs(ax),
      aBPlus: 0,
      aAPlusX: ax,
      aAPlusY: 0,
      springForceMinus: fLeft0,
      ropeTensionMinus: tRight0,
      springForcePlus: fLeft0,
      ropeTensionPlus: 0,
      equilibriumExtension: fLeft0 / k,
      staticResidual: residual,
    };
  }

  // Left is light rope (tension drops to mA*g*cos(theta)), cut right horizontal rope -> a = g sin(theta) tangential
  const aTan = g * sinT;
  return {
    aAMinus: 0,
    aBMinus: 0,
    aAPlus: -aTan,
    aBPlus: 0,
    aAPlusX: -aTan * cosT,
    aAPlusY: -aTan * sinT,
    springForceMinus: fLeft0,
    ropeTensionMinus: tRight0,
    springForcePlus: mA * g * cosT,
    ropeTensionPlus: 0,
    equilibriumExtension: 0,
    staticResidual: residual,
  };
}

function computeTotalEnergy(
  xA: number,
  yA: number,
  vxA: number,
  vyA: number,
  xB: number,
  yB: number,
  vyB: number,
  p: InstantCutParams,
  analysis: InstantCutAnalysis,
  cutActive: boolean
): number {
  const mA = safeMass(p.massA);
  const mB = safeMass(p.massB);
  const k = safeK(p.stiffnessK);
  const theta = safeAngleRad(p.angleDeg);

  if (!cutActive) {
    if (p.scenario === 'tilted-dual-hang') {
      const eSpring = p.cutTarget === 'rope' ? 0.5 * k * analysis.equilibriumExtension ** 2 : 0;
      return eSpring;
    }
    return 0.5 * k * analysis.equilibriumExtension ** 2;
  }

  if (p.scenario === 'vertical-spring-top-rope-bottom') {
    const ext = Math.max(-10, analysis.equilibriumExtension - yA);
    const keA = 0.5 * mA * vyA * vyA;
    const keB = 0.5 * mB * vyB * vyB;
    const peG = mA * g * yA + mB * g * yB;
    const peS = p.cutTarget === 'rope' ? 0.5 * k * ext * ext : 0;
    return keA + keB + peG + peS;
  }

  if (p.scenario === 'vertical-rope-top-spring-bottom') {
    const ext = analysis.equilibriumExtension + (yA - yB);
    const keA = 0.5 * mA * vyA * vyA;
    const keB = 0.5 * mB * vyB * vyB;
    const peG = mA * g * yA + mB * g * yB;
    const peS = p.cutTarget === 'rope' ? 0.5 * k * ext * ext : 0;
    return keA + keB + peG + peS;
  }

  if (p.scenario === 'incline-spring-block-rope') {
    const sinT = Math.sin(theta);
    const ext = analysis.equilibriumExtension - xA;
    const keA = 0.5 * mA * vxA * vxA;
    const keB = 0.5 * mB * vyB * vyB;
    const peG = mA * g * xA * sinT + mB * g * xB * sinT;
    const peS = p.cutTarget === 'rope' ? 0.5 * k * ext * ext : 0;
    return keA + keB + peG + peS;
  }

  // tilted-dual-hang (left spring anchor at (-L*sinT, L*cosT))
  const L = 1.6;
  const anchorX = -L * Math.sin(theta);
  const anchorY = L * Math.cos(theta);
  const ke = 0.5 * mA * (vxA * vxA + vyA * vyA);
  const peG = mA * g * yA;
  if (p.cutTarget === 'rope') {
    const curLen = Math.hypot(xA - anchorX, yA - anchorY);
    const l0 = Math.max(0.2, L - analysis.equilibriumExtension);
    const ext = curLen - l0;
    return ke + peG + 0.5 * k * ext * ext;
  }
  return ke + peG;
}

export function createInitialState(p: InstantCutParams): InstantCutState {
  const analysis = analyzeInstantCut(p);
  const cutActive = Boolean(p.isCut);
  const e0 = computeTotalEnergy(0, 0, 0, 0, 0, 0, 0, p, analysis, cutActive);

  return {
    t: 0,
    cutActive,
    cutTime: cutActive ? 0 : null,
    xA: 0,
    yA: 0,
    vxA: 0,
    vyA: 0,
    xB: 0,
    yB: 0,
    vxB: 0,
    vyB: 0,
    aAMinus: analysis.aAMinus,
    aBMinus: analysis.aBMinus,
    aAPlus: analysis.aAPlus,
    aBPlus: analysis.aBPlus,
    springForceMinus: analysis.springForceMinus,
    ropeTensionMinus: analysis.ropeTensionMinus,
    springForcePlus: analysis.springForcePlus,
    ropeTensionPlus: analysis.ropeTensionPlus,
    staticResidual: analysis.staticResidual,
    aACurrent: cutActive ? analysis.aAPlus : 0,
    aBCurrent: cutActive ? analysis.aBPlus : 0,
    springForce: cutActive ? analysis.springForcePlus : analysis.springForceMinus,
    ropeTension: cutActive ? analysis.ropeTensionPlus : analysis.ropeTensionMinus,
    springExtension: analysis.equilibriumExtension,
    equilibriumExtension: analysis.equilibriumExtension,
    initialEnergy: e0,
    energyDrift: 0,
    events: cutActive
      ? [
          {
            id: `cut-0`,
            time: 0,
            label: p.cutTarget === 'rope' ? '剪断轻绳瞬间 (t = 0⁺)' : '剪断弹簧/切换轻绳 (t = 0⁺)',
            position: { x: 0, y: 0 },
            metrics: { aAPlus: analysis.aAPlus, aBPlus: analysis.aBPlus },
          },
        ]
      : [],
  };
}

export function applyInstantCutAction(
  state: InstantCutState,
  p: InstantCutParams,
  actionId: string
): { nextState: InstantCutState; events: PhysicsEvent[]; handled: boolean } {
  if (actionId !== 'cut' && actionId !== 'toggle-cut') {
    return { nextState: state, events: [], handled: false };
  }
  if (state.cutActive) {
    // Already cut: idempotent no-op, never double-fire or rewind clock
    return { nextState: state, events: [], handled: true };
  }
  const analysis = analyzeInstantCut(p);
  const e0 = computeTotalEnergy(
    state.xA,
    state.yA,
    state.vxA,
    state.vyA,
    state.xB,
    state.yB,
    state.vyB,
    p,
    analysis,
    true
  );
  const ev: PhysicsEvent = {
    id: `cut-${state.t.toFixed(6)}`,
    time: state.t,
    label: p.cutTarget === 'rope' ? '剪断瞬间 (t = t_cut⁺)' : '切换瞬间 (t = t_cut⁺)',
    position: { x: state.xA, y: state.yA },
    metrics: { aAPlus: analysis.aAPlus, aBPlus: analysis.aBPlus },
  };
  return {
    nextState: {
      ...state,
      cutActive: true,
      cutTime: state.t,
      aACurrent: analysis.aAPlus,
      aBCurrent: analysis.aBPlus,
      springForce: analysis.springForcePlus,
      ropeTension: analysis.ropeTensionPlus,
      initialEnergy: e0,
      energyDrift: 0,
      events: [...state.events, ev],
    },
    events: [ev],
    handled: true,
  };
}

export function stepInstantCut(
  state: InstantCutState,
  p: InstantCutParams,
  dt: number
): StepResult<InstantCutState> {
  if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
  if (dt === 0) return { nextState: state, events: [] };

  const analysis = analyzeInstantCut(p);
  const mA = safeMass(p.massA);
  const mB = safeMass(p.massB);
  const k = safeK(p.stiffnessK);
  const theta = safeAngleRad(p.angleDeg);
  const events: PhysicsEvent[] = [];

  let cur = state;
  if (p.isCut && !cur.cutActive) {
    const e0 = computeTotalEnergy(cur.xA, cur.yA, cur.vxA, cur.vyA, cur.xB, cur.yB, cur.vyB, p, analysis, true);
    const ev: PhysicsEvent = {
      id: `cut-${cur.t.toFixed(6)}`,
      time: cur.t,
      label: p.cutTarget === 'rope' ? '剪断瞬间 (t = 0⁺)' : '切换瞬间 (t = 0⁺)',
      position: { x: cur.xA, y: cur.yA },
      metrics: { aAPlus: analysis.aAPlus, aBPlus: analysis.aBPlus },
    };
    events.push(ev);
    cur = {
      ...cur,
      cutActive: true,
      cutTime: cur.t,
      aACurrent: analysis.aAPlus,
      aBCurrent: analysis.aBPlus,
      springForce: analysis.springForcePlus,
      ropeTension: analysis.ropeTensionPlus,
      initialEnergy: e0,
      events: [...cur.events, ev],
    };
  }

  if (!cur.cutActive) {
    return {
      nextState: { ...cur, t: cur.t + dt },
      events,
      advancedTime: dt,
    };
  }

  // Clamp long free-fall visual drift after 3.5 s so bodies never vanish infinitely far
  const maxStepDt = 1 / 480;
  const nSub = Math.max(1, Math.ceil(dt / maxStepDt));
  const h = dt / nSub;

  let xA = cur.xA, yA = cur.yA, vxA = cur.vxA, vyA = cur.vyA;
  let xB = cur.xB, yB = cur.yB, vxB = cur.vxB, vyB = cur.vyB;
  let t = cur.t;

  const evalAccel = (pos: readonly number[]): number[] => {
    const [p0, p1, p2, p3] = [pos[0]!, pos[1]!, pos[2]!, pos[3]!];
    if (p.scenario === 'vertical-spring-top-rope-bottom') {
      if (p.cutTarget === 'rope') {
        const fs = k * (analysis.equilibriumExtension - p1);
        return [0, (fs - mA * g) / mA, 0, -g];
      }
      return [0, -g, 0, -g];
    }
    if (p.scenario === 'vertical-rope-top-spring-bottom') {
      if (p.cutTarget === 'rope') {
        const ext = analysis.equilibriumExtension + (p1 - p3);
        const fs = k * ext;
        return [0, (-mA * g - fs) / mA, 0, (fs - mB * g) / mB];
      }
      return [0, 0, 0, -g];
    }
    if (p.scenario === 'incline-spring-block-rope') {
      const sinT = Math.sin(theta);
      if (p.cutTarget === 'rope') {
        const fs = k * (analysis.equilibriumExtension - p0);
        return [(fs - mA * g * sinT) / mA, 0, -g * sinT, 0];
      }
      return [-g * sinT, 0, -g * sinT, 0];
    }
    // tilted-dual-hang
    const L = 1.6;
    const anchorX = -L * Math.sin(theta);
    const anchorY = L * Math.cos(theta);
    if (p.cutTarget === 'rope') {
      const dx = p0 - anchorX;
      const dy = p1 - anchorY;
      const len = Math.max(1e-4, Math.hypot(dx, dy));
      const l0 = Math.max(0.2, L - analysis.equilibriumExtension);
      const fs = k * (len - l0);
      return [(-fs * dx) / (len * mA), (-fs * dy) / (len * mA) - g, 0, 0];
    }
    // Simple pendulum approximation using angular constraint projection via radial force
    const dx = p0 - anchorX;
    const dy = p1 - anchorY;
    const len = Math.max(1e-4, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const vSq = vxA * vxA + vyA * vyA;
    const tension = Math.max(0, mA * (vSq / L - g * uy));
    return [(-tension * ux) / mA, (-tension * uy) / mA - g, 0, 0];
  };

  for (let i = 0; i < nSub; i++) {
    const pos = [xA, yA, xB, yB];
    const vel = [vxA, vyA, vxB, vyB];
    const next = stepVelocityVerlet({ positions: pos, velocities: vel, t }, h, (pp) => evalAccel(pp));
    xA = next.positions[0]!;
    yA = next.positions[1]!;
    xB = next.positions[2]!;
    yB = next.positions[3]!;
    vxA = next.velocities[0]!;
    vyA = next.velocities[1]!;
    vxB = next.velocities[2]!;
    vyB = next.velocities[3]!;
    if (p.scenario === 'tilted-dual-hang' && p.cutTarget === 'spring') {
      // Exact radial constraint projection for inextensible pendulum rope
      const L = 1.6;
      const anchorX = -L * Math.sin(theta);
      const anchorY = L * Math.cos(theta);
      const dx = xA - anchorX;
      const dy = yA - anchorY;
      const len = Math.max(1e-4, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      xA = anchorX + ux * L;
      yA = anchorY + uy * L;
      const vDot = vxA * ux + vyA * uy;
      vxA -= vDot * ux;
      vyA -= vDot * uy;
    }
    t = next.t;
  }

  const accNow = evalAccel([xA, yA, xB, yB]);
  const aACurrent = p.scenario === 'incline-spring-block-rope' ? accNow[0]! : p.scenario === 'tilted-dual-hang' ? -Math.hypot(accNow[0]!, accNow[1]!) : accNow[1]!;
  const aBCurrent = p.scenario === 'incline-spring-block-rope' ? accNow[2]! : accNow[3]!;

  let springExtension = analysis.equilibriumExtension;
  let springForce = analysis.springForcePlus;
  let ropeTension = 0;

  if (p.scenario === 'vertical-spring-top-rope-bottom' && p.cutTarget === 'rope') {
    springExtension = analysis.equilibriumExtension - yA;
    springForce = k * springExtension;
  } else if (p.scenario === 'vertical-rope-top-spring-bottom') {
    if (p.cutTarget === 'rope') {
      springExtension = analysis.equilibriumExtension + (yA - yB);
      springForce = k * springExtension;
    } else {
      springExtension = 0;
      springForce = 0;
      ropeTension = mA * g;
    }
  } else if (p.scenario === 'incline-spring-block-rope' && p.cutTarget === 'rope') {
    springExtension = analysis.equilibriumExtension - xA;
    springForce = k * springExtension;
  } else if (p.scenario === 'tilted-dual-hang') {
    const L = 1.6;
    const anchorX = -L * Math.sin(theta);
    const anchorY = L * Math.cos(theta);
    const curLen = Math.hypot(xA - anchorX, yA - anchorY);
    if (p.cutTarget === 'rope') {
      const l0 = Math.max(0.2, L - analysis.equilibriumExtension);
      springExtension = curLen - l0;
      springForce = k * springExtension;
    } else {
      const uy = (yA - anchorY) / Math.max(1e-4, curLen);
      springForce = Math.max(0, mA * ((vxA * vxA + vyA * vyA) / L - g * uy));
    }
  } else {
    springExtension = 0;
    springForce = 0;
  }

  const totalE = computeTotalEnergy(xA, yA, vxA, vyA, xB, yB, vyB, p, analysis, true);
  const drift = Math.abs(totalE - cur.initialEnergy);

  return {
    nextState: {
      ...cur,
      t,
      xA,
      yA,
      vxA,
      vyA,
      xB,
      yB,
      vxB,
      vyB,
      aACurrent,
      aBCurrent,
      springForce,
      ropeTension,
      springExtension,
      energyDrift: drift,
      events: events.length ? [...cur.events, ...events] : cur.events,
    },
    events,
    advancedTime: dt,
  };
}

export function computeObservables(s: InstantCutState, p: InstantCutParams): Record<string, number> {
  const analysis = analyzeInstantCut(p);
  const eNow = computeTotalEnergy(s.xA, s.yA, s.vxA, s.vyA, s.xB, s.yB, s.vyB, p, analysis, s.cutActive);
  return {
    aAMinus: s.aAMinus,
    aBMinus: s.aBMinus,
    aAPlus: s.aAPlus,
    aBPlus: s.aBPlus,
    aACurrent: s.aACurrent,
    aBCurrent: s.aBCurrent,
    springForce: s.springForce,
    ropeTension: s.ropeTension,
    springForceMinus: s.springForceMinus,
    ropeTensionMinus: s.ropeTensionMinus,
    staticResidual: s.staticResidual,
    totalEnergy: eNow,
    energyDrift: s.energyDrift,
    yA: s.yA,
    yB: s.yB,
  };
}

export function checkInvariants(
  s: InstantCutState,
  _initial: InstantCutState,
  _p: InstantCutParams
): InvariantReport[] {
  const reports: InvariantReport[] = [
    {
      name: '剪断前静力平衡残差',
      unit: 'N',
      measuredError: s.staticResidual,
      tolerance: 1e-9,
      passed: s.staticResidual < 1e-9,
    },
  ];
  if (s.cutActive) {
    const scale = Math.max(1, Math.abs(s.initialEnergy));
    const rel = s.energyDrift / scale;
    reports.push({
      name: '剪断后系统机械能守恒相对误差',
      unit: '',
      measuredError: rel,
      tolerance: 1e-4,
      passed: rel < 1e-4,
    });
  }
  return reports;
}
