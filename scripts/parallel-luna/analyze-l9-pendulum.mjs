import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dataPath = path.join(root, 'content/benchmarks/l9-real-pendulum-v1/source-air-only-len1-rep1.csv');
const raw = fs.readFileSync(dataPath, 'utf8').replace(/^\uFEFF/, '').trimEnd();
const lines = raw.split(/\r?\n/);
if (lines[0] !== 'time,angle,angular_velocity,is_peak') throw new Error('Unexpected source columns.');
const rows = lines.slice(1).map((line, sourceIndex) => {
  const [time, angle, angularVelocity, isPeak] = line.split(',');
  const record = { time: Number(time), angle: Number(angle), angularVelocity: Number(angularVelocity), isPeak };
  if (!Object.values(record).slice(0, 3).every(Number.isFinite)) throw new Error(`Non-finite row ${sourceIndex + 1}.`);
  return { ...record, sourceIndex: sourceIndex + 1 };
});
if (rows.length !== 6000) throw new Error(`Expected 6000 source observations, found ${rows.length}.`);

const fitWindowSeconds = 20;
const maxima = [];
for (let i = 0; i + 1 < rows.length && rows[i].time < fitWindowSeconds; i += 1) {
  const a = rows[i];
  const b = rows[i + 1];
  if (a.angularVelocity >= 0 && b.angularVelocity < 0 && a.angle > 0) {
    const fraction = a.angularVelocity / (a.angularVelocity - b.angularVelocity);
    maxima.push({
      sourceIndex: a.sourceIndex,
      time: a.time + fraction * (b.time - a.time),
      angle: a.angle + fraction * (b.angle - a.angle),
    });
  }
}
if (maxima.length < 3) throw new Error('Not enough positive turning points for a period fit.');

const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const xMean = (maxima.length - 1) / 2;
const yMean = mean(maxima.map(point => point.time));
const sxx = maxima.reduce((sum, _, index) => sum + (index - xMean) ** 2, 0);
const slope = maxima.reduce((sum, point, index) => sum + (index - xMean) * (point.time - yMean), 0) / sxx;
const intercept = yMean - slope * xMean;
const residuals = maxima.map((point, index) => point.time - (intercept + slope * index));
const residualRms = Math.sqrt(mean(residuals.map(value => value * value)));
const slopeStandardError = Math.sqrt(
  residuals.reduce((sum, value) => sum + value * value, 0) / (maxima.length - 2) / sxx,
);

const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const angularLocalMaxima = [];
for (let i = 1; i + 1 < rows.length && rows[i].time < fitWindowSeconds; i += 1) {
  if (rows[i].angle > 0.5 && rows[i].angle >= rows[i - 1].angle && rows[i].angle > rows[i + 1].angle) {
    const nearest = maxima.reduce((best, point) => Math.abs(point.time - rows[i].time) < Math.abs(best.time - rows[i].time) ? point : best, maxima[0]);
    const offset = Math.abs(nearest.time - rows[i].time);
    if (offset > 0.015 + 1e-9) angularLocalMaxima.push({ sourceRow: rows[i].sourceIndex, timeSeconds: rows[i].time, angleRad: rows[i].angle, nearestVelocityCrossingOffsetSeconds: offset, review: 'flag only; original observation retained' });
  }
}

const firstAmplitude = maxima[0].angle;
const lengthMeters = 0.236;
const gravityMetersPerSecondSquared = 9.799;
const smallAnglePeriod = 2 * Math.PI * Math.sqrt(lengthMeters / gravityMetersPerSecondSquared);
const modulus = Math.sin(firstAmplitude / 2);
let agmA = 1;
let agmB = Math.sqrt(1 - modulus * modulus);
for (let iteration = 0; iteration < 64; iteration += 1) {
  const nextA = (agmA + agmB) / 2;
  const nextB = Math.sqrt(agmA * agmB);
  agmA = nextA;
  agmB = nextB;
  if (Math.abs(agmA - agmB) < 1e-15) break;
}
const completeEllipticK = Math.PI / (2 * agmA);
const finiteAmplitudePeriod = 4 * Math.sqrt(lengthMeters / gravityMetersPerSecondSquared) * completeEllipticK;
const periodDifference = slope - finiteAmplitudePeriod;
const apparentGravity = (4 * Math.sqrt(lengthMeters) * completeEllipticK / slope) ** 2;
const sampleSteps = rows.slice(1).map((point, index) => point.time - rows[index].time);

const result = JSON.stringify({
  schemaVersion: 'physforge-l9-independent-fit/v1',
  dataset: {
    sourceFile: 'content/benchmarks/l9-real-pendulum-v1/source-air-only-len1-rep1.csv',
    sourceRows: rows.length,
    inputColumns: ['time (s)', 'angle (rad)', 'angular velocity (rad/s)', 'upstream-derived is_peak'],
    sourceLengthMeters: lengthMeters,
    dampingCondition: 'air only',
    fitWindowSeconds: [0, fitWindowSeconds],
    sampleIntervalSeconds: median(sampleSteps),
  },
  method: {
    turningPoint: 'linearly interpolate measured angular-velocity crossings from >=0 to <0 while angle > 0',
    fit: 'ordinary least-squares t_n = intercept + n * period over all detected positive turning points in the window',
    upstreamIsPeakUsed: false,
    originalObservationsRemoved: false,
  },
  fit: {
    positiveTurningPoints: maxima.length,
    initialPositiveAmplitudeRad: firstAmplitude,
    initialPositiveAmplitudeDeg: firstAmplitude * 180 / Math.PI,
    periodSeconds: slope,
    periodRegressionStandardErrorSeconds: slopeStandardError,
    residualRmsSeconds: residualRms,
    interceptSeconds: intercept,
  },
  theory: {
    referenceGravityMetersPerSecondSquared: gravityMetersPerSecondSquared,
    smallAnglePeriodSeconds: smallAnglePeriod,
    finiteAmplitudeFormula: 'T = 4 sqrt(L/g) K(sin(theta0/2)); K computed independently by AGM',
    finiteAmplitudePeriodSeconds: finiteAmplitudePeriod,
    measuredMinusTheorySeconds: periodDifference,
    relativeDifference: periodDifference / finiteAmplitudePeriod,
    apparentGravityFromMeasuredPeriodMetersPerSecondSquared: apparentGravity,
    applicability: 'ideal planar pendulum, fixed length, gravity only, amplitude held constant; the measured air-only trial damps slowly, so this is a reference comparison rather than an exact dissipative fit',
  },
  metrology: {
    angleResolutionDegrees: 0.18,
    angleResolutionSource: 'PASCO PS-3220 product specification; resolution is not accuracy',
    samplingIntervalSeconds: median(sampleSteps),
    timingAccuracy: 'not reported by dataset or sensor page reviewed',
    lengthUncertainty: 'not reported',
    totalMeasurementUncertainty: 'not reported; regression standard error is not a total uncertainty budget',
  },
  flaggedObservations: {
    policy: 'flag only; do not delete source rows',
    angularPeaksNotCorroboratedByMeasuredVelocityCrossing: angularLocalMaxima,
  },
}, null, 2);
if (process.argv[2]) fs.writeFileSync(path.resolve(root, process.argv[2]), `${result}\n`, 'utf8');
else console.log(result);
