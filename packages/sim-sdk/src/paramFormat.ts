export interface NumericParamFormatOptions {
  step?: number;
  min?: number;
  unit?: string;
  /** Minimum decimal places for fixed-point output (defaults to 1 to match existing slider labels). */
  minDecimals?: number;
  /** Additional minimum precision required by specific physical fields (never truncates finer step/min). */
  requiredDecimals?: number;
  /** Override fixed-point decimal count explicitly (used after unit conversion). */
  fixedDecimals?: number;
  /** Format with significant digits instead of fixed decimals (used for scientific constants/scales). */
  scientificDigits?: number;
  /** Optional unit conversion applied before formatting. */
  transform?: (value: number) => number;
  /** Display unit string override after conversion. */
  displayUnit?: string;
}

/**
 * Compute decimal places represented by a finite number, including exponential notation
 * such as `1e-4`, `2.5e-6`, or `1.2e3`.
 */
export function decimalPlacesOf(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) return 0;
  const text = Math.abs(value).toString().toLowerCase();
  const expIdx = text.indexOf('e');
  if (expIdx >= 0) {
    const mantissa = text.slice(0, expIdx);
    const exp = Number(text.slice(expIdx + 1));
    if (!Number.isFinite(exp)) return 0;
    const fracLen = mantissa.split('.')[1]?.length ?? 0;
    return Math.max(0, fracLen - exp);
  }
  return text.split('.')[1]?.length ?? 0;
}

/**
 * Derive required fixed-point decimals from both parameter `step` and `min`.
 */
export function inferNumericParamDecimals(
  step: number | undefined,
  min: number | undefined,
  minDecimals = 1
): number {
  const floor = Math.max(0, Math.floor(minDecimals));
  return Math.max(decimalPlacesOf(step), decimalPlacesOf(min), floor);
}

/**
 * Format a numeric parameter value without silently rounding away step/min resolution.
 */
export function formatNumericParamValue(
  value: number,
  options: NumericParamFormatOptions = {}
): string {
  const raw = options.transform ? options.transform(value) : value;
  if (!Number.isFinite(raw)) return '—';
  const normalized = raw === 0 ? 0 : raw;

  if (options.scientificDigits !== undefined) {
    return normalized.toPrecision(options.scientificDigits);
  }

  if (options.fixedDecimals !== undefined) {
    const digits = Math.max(0, Math.min(12, Math.floor(options.fixedDecimals)));
    return normalized.toFixed(digits);
  }

  const inferred = inferNumericParamDecimals(options.step, options.min, options.minDecimals ?? 1);
  const decimals = Math.max(inferred, Math.max(0, Math.floor(options.requiredDecimals ?? 0)));
  if (decimals > 10 && normalized !== 0) {
    return normalized.toPrecision(6);
  }
  return normalized.toFixed(Math.min(decimals, 10));
}

/**
 * Format a numeric parameter value together with its display unit (if non-empty).
 */
export function formatNumericParamWithUnit(
  value: number,
  options: NumericParamFormatOptions = {}
): string {
  const num = formatNumericParamValue(value, options);
  const unit = options.displayUnit ?? options.unit ?? '';
  return unit ? `${num} ${unit}` : num;
}
