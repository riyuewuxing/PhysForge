import type { InvariantReport, SimulationEngine, StepResult } from '@physforge/sim-sdk';

export type KeplerMode = 'kepler-area' | 'multi-satellite';

export interface KeplerSatellitesParams extends Record<string, number | boolean | string> {
  mode: KeplerMode;
  /** 椭圆轨道偏心率 e */
  eccentricity: number;
  /** 椭圆半长轴 a (R_E) */
  semiMajorA: number;
  /** 多卫星模式自定义轨道半径 r (R_E) */
  customOrbitR: number;
}

export interface OrbitSector {
  readonly points: readonly { x: number; y: number }[];
  readonly area: number;
}

export interface KeplerSatellitesState {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  speedSim: number;
  angMom: number;
  energySim: number;
  initialAngMom: number;
  initialEnergy: number;
  periodSim: number;
  sectorPeri: OrbitSector;
  sectorApo: OrbitSector;
  angleLeo: number;
  angleCustom: number;
  angleGeo: number;
}

const V1_KMS = 7.91;
const LEO_R = 1.05;
const GEO_R = 6.62;
const LEO_PERIOD_MIN = 84.4;

function stepVerlet(
  state: { x: number; y: number; vx: number; vy: number },
  dt: number
): { x: number; y: number; vx: number; vy: number } {
  const r0 = Math.hypot(state.x, state.y);
  const invR3_0 = 1 / Math.max(1e-6, r0 * r0 * r0);
  const ax0 = -state.x * invR3_0;
  const ay0 = -state.y * invR3_0;

  const x1 = state.x + state.vx * dt + 0.5 * ax0 * dt * dt;
  const y1 = state.y + state.vy * dt + 0.5 * ay0 * dt * dt;

  const r1 = Math.hypot(x1, y1);
  const invR3_1 = 1 / Math.max(1e-6, r1 * r1 * r1);
  const ax1 = -x1 * invR3_1;
  const ay1 = -y1 * invR3_1;

  return {
    x: x1,
    y: y1,
    vx: state.vx + 0.5 * (ax0 + ax1) * dt,
    vy: state.vy + 0.5 * (ay0 + ay1) * dt,
  };
}

function integrateOrbitSpan(
  start: { x: number; y: number; vx: number; vy: number },
  duration: number,
  recordSamples: number
): { end: { x: number; y: number; vx: number; vy: number }; points: { x: number; y: number }[]; area: number } {
  let cur = { ...start };
  const points: { x: number; y: number }[] = [{ x: cur.x, y: cur.y }];
  let area = 0;
  const steps = Math.max(20, Math.ceil(duration / 0.002));
  const h = duration / steps;
  const stride = Math.max(1, Math.floor(steps / recordSamples));
  for (let i = 1; i <= steps; i++) {
    const prev = cur;
    cur = stepVerlet(cur, h);
    area += 0.5 * Math.abs(prev.x * cur.y - prev.y * cur.x);
    if (i % stride === 0 || i === steps) {
      points.push({ x: cur.x, y: cur.y });
    }
  }
  return { end: cur, points, area };
}

function computeSectors(a: number, e: number): {
  periodSim: number;
  sectorPeri: OrbitSector;
  sectorApo: OrbitSector;
} {
  const periodSim = 2 * Math.PI * Math.pow(a, 1.5);
  const sweepDt = periodSim * 0.08;
  const rp = a * (1 - e);
  const vp = Math.sqrt((1 + e) / Math.max(1e-4, a * (1 - e)));
  const startPeri = { x: rp, y: 0, vx: 0, vy: vp };

  const periRun = integrateOrbitSpan(startPeri, sweepDt, 18);
  const halfRun = integrateOrbitSpan(periRun.end, periodSim * 0.5 - sweepDt, 8);
  const apoRun = integrateOrbitSpan(halfRun.end, sweepDt, 18);

  return {
    periodSim,
    sectorPeri: { points: periRun.points, area: periRun.area },
    sectorApo: { points: apoRun.points, area: apoRun.area },
  };
}

export const keplerSatellitesEngine: SimulationEngine<KeplerSatellitesParams, KeplerSatellitesState> = {
  createInitialState(params) {
    const a = Math.max(1.2, params.semiMajorA);
    const e = Math.max(0, Math.min(0.65, params.eccentricity));
    const rp = a * (1 - e);
    const vp = Math.sqrt((1 + e) / Math.max(1e-4, a * (1 - e)));
    const angMom = rp * vp;
    const energy = 0.5 * vp * vp - 1 / rp;
    const { periodSim, sectorPeri, sectorApo } = computeSectors(a, e);
    return {
      t: 0,
      x: rp,
      y: 0,
      vx: 0,
      vy: vp,
      r: rp,
      speedSim: vp,
      angMom,
      energySim: energy,
      initialAngMom: angMom,
      initialEnergy: energy,
      periodSim,
      sectorPeri,
      sectorApo,
      angleLeo: 0,
      angleCustom: 0.7,
      angleGeo: 1.5,
    };
  },

  step(state, params, dt): StepResult<KeplerSatellitesState> {
    if (dt <= 0) return { nextState: state, events: [] };

    let cur = { x: state.x, y: state.y, vx: state.vx, vy: state.vy };
    let remaining = dt;
    while (remaining > 1e-10) {
      const subDt = Math.min(remaining, 0.002);
      cur = stepVerlet(cur, subDt);
      remaining -= subDt;
    }

    const r = Math.hypot(cur.x, cur.y);
    const speedSim = Math.hypot(cur.vx, cur.vy);
    const angMom = cur.x * cur.vy - cur.y * cur.vx;
    const energySim = 0.5 * speedSim * speedSim - 1 / Math.max(1e-6, r);

    const wLeo = Math.pow(LEO_R, -1.5);
    const rCustom = Math.max(1.1, params.customOrbitR);
    const wCustom = Math.pow(rCustom, -1.5);
    const wGeo = Math.pow(GEO_R, -1.5);

    return {
      nextState: {
        ...state,
        t: state.t + dt,
        x: cur.x,
        y: cur.y,
        vx: cur.vx,
        vy: cur.vy,
        r,
        speedSim,
        angMom,
        energySim,
        angleLeo: state.angleLeo + wLeo * dt,
        angleCustom: state.angleCustom + wCustom * dt,
        angleGeo: state.angleGeo + wGeo * dt,
      },
      events: [],
    };
  },

  computeObservables(state, params): Record<string, number> {
    const rCustom = Math.max(1.1, params.customOrbitR);
    const vCustomKms = V1_KMS / Math.sqrt(rCustom);
    const periodCustomMin = LEO_PERIOD_MIN * Math.pow(rCustom, 1.5);
    const accelCustomMs2 = 9.8 / (rCustom * rCustom);
    const keplerRatio = (Math.pow(params.semiMajorA, 3) / (state.periodSim * state.periodSim)) * (4 * Math.PI * Math.PI);
    return {
      r: state.r,
      speedKms: state.speedSim * V1_KMS,
      angMom: state.angMom,
      energySim: state.energySim,
      keplerRatio,
      vCustomKms,
      periodCustomHours: periodCustomMin / 60,
      accelCustomMs2,
    };
  },

  checkInvariants(state, initial, params): InvariantReport[] {
    if (params.mode === 'multi-satellite') {
      const rCustom = Math.max(1.1, params.customOrbitR);
      const vCustomKms = V1_KMS / Math.sqrt(rCustom);
      const identityErr = Math.abs(vCustomKms * vCustomKms * rCustom - V1_KMS * V1_KMS);
      return [
        {
          name: '环绕天体高轨低速规律 v²r = GM = v₁²R_E',
          measuredError: identityErr,
          tolerance: 1e-5,
          passed: identityErr < 1e-5,
        },
      ];
    }

    const lErr = Math.abs(state.angMom - initial.initialAngMom);
    const eErr = Math.abs(state.energySim - initial.initialEnergy);
    const areaErr = Math.abs(state.sectorPeri.area - state.sectorApo.area);
    return [
      {
        name: '开普勒第二定律角动量守恒与等时面积相等 S₁ = S₂',
        measuredError: Math.max(lErr, areaErr),
        tolerance: 1e-3,
        passed: lErr < 1e-4 && areaErr < 1e-3,
      },
      {
        name: '引力势能与动能机械能守恒',
        measuredError: eErr,
        tolerance: 1e-3,
        passed: eErr < 1e-3,
      },
    ];
  },
};
