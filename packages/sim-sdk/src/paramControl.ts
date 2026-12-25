import type { NumberParamSpec, ParamRecord } from './index.js';
import { formatNumericParamWithUnit } from './paramFormat.js';

export interface ExactConstantAction {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly description: string;
}

export interface CriticalStatusInfo {
  readonly kind: 'exact' | 'near-below' | 'near-above';
  readonly badge: string;
  readonly deltaText: string;
}

export interface ResolvedParamControl {
  readonly min: number;
  readonly max: number;
  readonly step: number | 'any';
  readonly numericStep: number;
  readonly value: number;
  readonly label: string;
  readonly formattedValue: string;
  readonly criticalStatus?: CriticalStatusInfo;
  readonly exactActions?: readonly ExactConstantAction[];
}

const DEFAULT_G = 9.8;

/**
 * Shared parameter-control specification consumed by both `RightControlPanel`
 * and `SingleFileApp`. Uses schema/param capability checks (never foreign
 * model ID literals) so isolated single-file bundles never leak unrelated IDs.
 */
export function resolveParamControl(
  field: NumberParamSpec<string>,
  params: Readonly<ParamRecord>,
  rawValue: number,
  options?: {
    /** Optional per-model dynamic step override (e.g. classroomCompressionStep). */
    stepOverride?: number;
    /** Optional value transform (e.g. m -> mm for Hall thickness). */
    transform?: (value: number) => number;
    displayUnit?: string;
    fixedDecimals?: number;
  }
): ResolvedParamControl {
  const min = field.min ?? 0;
  const max = field.max ?? 100;
  const numericStep = options?.stepOverride ?? field.step;
  const value = Number.isFinite(rawValue) ? rawValue : field.defaultValue;

  const isDeviceSuite = typeof params.device === 'string';
  const exactPhysicalConstant = isDeviceSuite && (field.key === 'massKg' || field.key === 'chargeC');
  const scientific = exactPhysicalConstant || (isDeviceSuite && field.key === 'hallDensityPerM3');
  const showForcedDriveFrequency = params.mode === 'forced-resonance' && field.key === 'driveOmega';
  const capacitorSci = typeof params.topology === 'string' && field.key === 'capacitance' && value < 0.01;

  let requiredDecimals: number | undefined;
  if (field.key === 'massDefectU') {
    requiredDecimals = 6;
  } else if (field.key === 'parentMassU') {
    requiredDecimals = 4;
  } else if (
    showForcedDriveFrequency ||
    field.key === 'xrayWavelengthNm' ||
    field.key === 'targetVernierMm' ||
    field.key === 'targetMicrometerMm'
  ) {
    requiredDecimals = 3;
  }

  let label = field.label;
  let criticalStatus: CriticalStatusInfo | undefined;
  let exactActions: ExactConstantAction[] | undefined;

  // Vertical circular motion inner loop: distinguish exact √(5gR) / √(2gR) from nearby grid values
  if (params.trackMode === 'inner-loop' && field.key === 'vLaunch' && typeof params.radius === 'number' && params.radius > 0) {
    const radius = params.radius;
    const v5 = Math.sqrt(5 * DEFAULT_G * radius);
    const v2 = Math.sqrt(2 * DEFAULT_G * radius);
    const rel5 = Math.abs((value * value) / (DEFAULT_G * radius) - 5);
    const rel2 = Math.abs((value * value) / (DEFAULT_G * radius) - 2);
    requiredDecimals = 6;

    if (rel5 < 1e-12) {
      label = '初始速率 v₀ = √(5gR)';
      criticalStatus = {
        kind: 'exact',
        badge: '精确临界 · 最高点 N=0 可过圈',
        deltaText: `= ${v5.toFixed(6)} m/s`,
      };
    } else if (rel2 < 1e-12) {
      label = '初始速率 v₀ = √(2gR)';
      criticalStatus = {
        kind: 'exact',
        badge: '精确侧点零力折返',
        deltaText: `= ${v2.toFixed(6)} m/s`,
      };
    } else if (Math.abs(value - v5) < 0.08) {
      const diff = value - v5;
      label = '初始速率 v₀';
      criticalStatus = {
        kind: diff < 0 ? 'near-below' : 'near-above',
        badge: diff < 0 ? '偏离临界（低于 √5gR · 将脱轨）' : '高于临界（可完整过圈）',
        deltaText: `${diff >= 0 ? '+' : ''}${diff.toFixed(6)} m/s`,
      };
      exactActions = [
        {
          id: 'restore-v5',
          label: '恢复精确 √(5gR)',
          value: v5,
          description: `将初始速率精确设为 √(5gR) = ${v5.toFixed(6)} m/s`,
        },
      ];
    } else if (Math.abs(value - v2) < 0.08) {
      const diff = value - v2;
      label = '初始速率 v₀';
      criticalStatus = {
        kind: diff < 0 ? 'near-below' : 'near-above',
        badge: diff < 0 ? '偏离折返点（低于 √2gR）' : '高于折返点（将越过圆心等高线）',
        deltaText: `${diff >= 0 ? '+' : ''}${diff.toFixed(6)} m/s`,
      };
      exactActions = [
        {
          id: 'restore-v2',
          label: '恢复精确 √(2gR)',
          value: v2,
          description: `将初始速率精确设为 √(2gR) = ${v2.toFixed(6)} m/s`,
        },
      ];
    } else {
      label = '初始速率 v₀';
      exactActions = [
        {
          id: 'restore-v5',
          label: '设为 √(5gR)',
          value: v5,
          description: `设为内轨过最高点临界初速 ${v5.toFixed(6)} m/s`,
        },
      ];
    }
  }

  // Orbital escape velocity √2
  if (typeof params.scaleRegime === 'string' && field.key === 'v0Ratio') {
    const vEsc = Math.SQRT2;
    const isExact = Math.abs(value - vEsc) < 1e-10;
    if (isExact || Math.abs(value - vEsc) < 0.03) {
      requiredDecimals = 6;
      const diff = value - vEsc;
      criticalStatus = isExact
        ? { kind: 'exact', badge: '精确逃逸速度 √2', deltaText: `= ${vEsc.toFixed(6)}` }
        : {
            kind: diff < 0 ? 'near-below' : 'near-above',
            badge: diff < 0 ? '低于逃逸速度（椭圆束缚）' : '高于逃逸速度（双曲线逃逸）',
            deltaText: `${diff >= 0 ? '+' : ''}${diff.toFixed(6)}`,
          };
      if (!isExact) {
        exactActions = [
          {
            id: 'restore-v-esc',
            label: '恢复精确 √2',
            value: vEsc,
            description: `设为逃逸临界比值 √2 = ${vEsc.toFixed(6)}`,
          },
        ];
      }
    }
  }

  // Three-stage composite EM field: distinguish exact B_min right-boundary tangency from nearby grid values
  if (
    field.key === 'bFieldT' &&
    typeof params.uAccelV === 'number' &&
    typeof params.uDeflectV === 'number' &&
    typeof params.bWidthM === 'number' &&
    typeof params.chargeC === 'number' &&
    typeof params.massKg === 'number' &&
    Math.abs(params.chargeC) >= 1e-6 &&
    params.uAccelV > 0
  ) {
    const m = Math.max(0.2, params.massKg);
    const q = params.chargeC;
    const wb = Math.max(0.8, Math.min(5.0, params.bWidthM));
    const v0 = Math.sqrt((2 * Math.abs(q) * params.uAccelV) / m);
    const t2 = 2.4 / v0;
    const vy = (q * (-params.uDeflectV / 2.6)) / m * t2;
    const exitY = 0.5 * ((q * (-params.uDeflectV / 2.6)) / m) * t2 * t2;
    const v1 = Math.hypot(v0, vy);
    const sinTheta = v1 > 1e-9 ? vy / v1 : 0;
    const sgnQB = Math.sign(q * (value || 1)) || 1;
    const bMin = Math.max(0, (m * v1 * (1 - sgnQB * sinTheta)) / (Math.abs(q) * wb));
    if (Math.abs(exitY) < 1.3 && bMin > 0) {
      const absB = Math.abs(value);
      const bSigned = (value < 0 ? -1 : 1) * bMin;
      const bErr = Math.abs(absB - bMin);
      const isExact = bErr <= 1e-9 * Math.max(1, bMin);
      if (isExact || Math.abs(absB - bMin) < 0.08) {
        requiredDecimals = Math.max(requiredDecimals ?? 0, isExact ? 6 : 3);
        const diff = absB - bMin;
        criticalStatus = isExact
          ? {
              kind: 'exact',
              badge: '精确临界相切（触右边界折返，不穿出）',
              deltaText: `= ${bMin.toFixed(6)} T`,
            }
          : {
              kind: diff < 0 ? 'near-below' : 'near-above',
              badge: diff < 0 ? '偏离临界（低于 B_临 · 将穿出右边界）' : '偏离临界（高于 B_临 · 提前折返）',
              deltaText: `${diff >= 0 ? '+' : ''}${diff.toFixed(6)} T`,
            };
        if (!isExact) {
          exactActions = [
            {
              id: 'restore-bmin',
              label: '恢复精确 B_临',
              value: bSigned,
              description: `将磁感应强度精确设为相切临界值 ${bSigned.toFixed(6)} T`,
            },
          ];
        }
      }
    }
  }

  const formattedValue = formatNumericParamWithUnit(value, {
    step: numericStep,
    min,
    unit: field.unit,
    requiredDecimals,
    ...(options?.transform ? { transform: options.transform } : {}),
    ...(options?.displayUnit !== undefined ? { displayUnit: options.displayUnit } : {}),
    ...(options?.fixedDecimals !== undefined ? { fixedDecimals: options.fixedDecimals } : {}),
    ...(scientific ? { scientificDigits: exactPhysicalConstant ? 12 : 6 } : capacitorSci ? { scientificDigits: 6 } : {}),
  });

  return {
    min,
    max,
    step: exactPhysicalConstant ? 'any' : numericStep,
    numericStep,
    value,
    label,
    formattedValue,
    ...(criticalStatus ? { criticalStatus } : {}),
    ...(exactActions ? { exactActions } : {}),
  };
}
