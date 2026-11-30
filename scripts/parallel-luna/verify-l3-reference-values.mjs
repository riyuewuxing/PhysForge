import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const packPath = path.join(repositoryRoot, 'content', 'benchmarks', 'l3-physics-intent-v1.json');
const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
const failures = [];
const checked = [];

function parametersByName(item) {
  return Object.fromEntries(item.parameters.map(({ name, value }) => [name, value]));
}

function completeEllipticK(modulus) {
  let arithmetic = 1;
  let geometric = Math.sqrt(1 - modulus * modulus);
  for (let iteration = 0; iteration < 100; iteration++) {
    const nextArithmetic = (arithmetic + geometric) / 2;
    const nextGeometric = Math.sqrt(arithmetic * geometric);
    if (Math.abs(nextArithmetic - nextGeometric) <= Number.EPSILON * nextArithmetic) {
      return Math.PI / (2 * nextArithmetic);
    }
    arithmetic = nextArithmetic;
    geometric = nextGeometric;
  }
  throw new Error('AGM did not converge for the elliptic-integral reference.');
}

function nonlinearPendulumPeriod(length, gravity, initialAngle) {
  const modulus = Math.sin(initialAngle / 2);
  return 4 * Math.sqrt(length / gravity) * completeEllipticK(modulus);
}

function calculate(item) {
  const p = parametersByName(item);
  const smallAnglePeriod = (length = p.lengthL, gravity = p.gravityG) => 2 * Math.PI * Math.sqrt(length / gravity);
  switch (item.id) {
    case 'PF-L3-001':
    case 'PF-L3-031':
      return { period: smallAnglePeriod() };
    case 'PF-L3-002':
      return { firstUpwardZeroCrossing: 3 * smallAnglePeriod() / 4 };
    case 'PF-L3-003':
      return { period: nonlinearPendulumPeriod(p.lengthL, p.gravityG, p.initialAngle) };
    case 'PF-L3-006': {
      const resistance = p.internalR + p.r1;
      const timeConstant = resistance * p.capacitance;
      const decay = Math.exp(-p.time / timeConstant);
      return {
        timeConstant,
        capVoltage: p.emf * (1 - decay),
        capCurrent: p.emf / resistance * decay
      };
    }
    case 'PF-L3-007': {
      const timeConstant = p.totalResistance * p.capacitance;
      return { timeConstant, capVoltage: p.emf * (1 - Math.exp(-p.time / timeConstant)) };
    }
    case 'PF-L3-008': {
      const decay = Math.exp(-p.time / (p.r1 * p.capacitance));
      return { capVoltage: p.initialCapVoltage * decay, capCurrent: -p.initialCapVoltage / p.r1 * decay };
    }
    case 'PF-L3-011': {
      const firstOrderQ = p.wavelength / p.gratingPitch;
      const beta = Math.PI * p.slitWidth / p.gratingPitch;
      const sinc = Math.sin(beta) / beta;
      return { firstOrderQ, normalizedIntensity: sinc * sinc };
    }
    case 'PF-L3-012':
      return { fringeSpacing: p.wavelength / (2 * p.refractiveIndex * Math.tan(p.wedgeAngle)) };
    case 'PF-L3-013': {
      const filmThickness = p.wavelength / (2 * p.refractiveIndex);
      return { firstDarkRadius: Math.sqrt(2 * p.lensRadius * filmThickness - filmThickness * filmThickness) };
    }
    case 'PF-L3-016': {
      const wavelength = p.wavelengthCells * p.gridSpacing;
      return {
        incidentWavelength: wavelength,
        frequency: p.waveSpeed / wavelength,
        screenDistance: (178 - 68) * p.gridSpacing
      };
    }
    case 'PF-L3-017':
      return { frequency: p.waveSpeed / p.wavelength };
    case 'PF-L3-018': {
      const stepsRun = Math.round(p.requestedTime / p.outerTick);
      return { stepsRun, fieldTime: stepsRun * p.outerTick };
    }
    case 'PF-L3-019':
      return {
        wavelengthToSeparation: p.wavelength / p.slitSeparation,
        separationFresnelNumber: p.slitSeparation ** 2 / (p.wavelength * p.screenDistance)
      };
    case 'PF-L3-021':
    case 'PF-L3-022':
    case 'PF-L3-025':
      return {
        acceleration: (
          p.hangerMass * p.gravity
          + p.cartMass * p.gravity * Math.sin(p.trackTilt)
          - p.frictionForce
        ) / (p.cartMass + p.hangerMass)
      };
    case 'PF-L3-023': {
      const position = time => p.initialSpeed * time + 0.5 * p.acceleration * time * time;
      const intervals = Array.from({ length: 6 }, (_, index) =>
        position((index + 1) * p.interval) - position(index * p.interval)
      );
      const differenceAcceleration = (
        intervals[3] + intervals[4] + intervals[5] - intervals[0] - intervals[1] - intervals[2]
      ) / (9 * p.interval * p.interval);
      return { differenceAcceleration, positionAt0p6s: position(p.targetTime) };
    }
    case 'PF-L3-026':
      return {
        measuredEmf: p.emf * p.voltmeterResistance / (p.voltmeterResistance + p.internalResistance),
        measuredInternalResistance: p.internalResistance * p.voltmeterResistance / (p.voltmeterResistance + p.internalResistance)
      };
    case 'PF-L3-027':
      return { measuredEmf: p.emf, measuredInternalResistance: p.internalResistance + p.ammeterResistance };
    case 'PF-L3-028': {
      const seriesResistanceR1 = p.supplyVoltage / p.fullScaleCurrent - p.galvanometerResistance;
      return {
        seriesResistanceR1,
        halfBiasShuntR2: seriesResistanceR1 * p.galvanometerResistance / (seriesResistanceR1 + p.galvanometerResistance)
      };
    }
    case 'PF-L3-032': {
      const filmThickness = p.wavelength / (2 * p.refractiveIndex);
      return { firstDarkRadius: Math.sqrt(2 * p.lensRadius * filmThickness - filmThickness * filmThickness) };
    }
    default:
      throw new Error(`No independent arithmetic rule is defined for ${item.id}.`);
  }
}

for (const item of pack.cases) {
  if (item.expected.action !== 'simulate' && item.expected.references.length === 0) continue;
  let calculated;
  try {
    calculated = calculate(item);
  } catch (error) {
    failures.push(`${item.id}: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }

  const referenceNames = new Set(item.expected.references.map(reference => reference.name));
  const calculatedNames = new Set(Object.keys(calculated));
  for (const name of referenceNames) if (!calculatedNames.has(name)) failures.push(`${item.id}: no computed value for ${name}.`);
  for (const name of calculatedNames) if (!referenceNames.has(name)) failures.push(`${item.id}: calculated ${name} has no benchmark reference.`);

  for (const reference of item.expected.references) {
    const value = calculated[reference.name];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      failures.push(`${item.id}.${reference.name}: calculated value is not finite.`);
      continue;
    }
    const error = Math.abs(value - reference.value);
    checked.push({ id: item.id, name: reference.name, absoluteError: error });
    if (error > reference.tolerance) {
      failures.push(`${item.id}.${reference.name}: calculated ${value} differs from reference ${reference.value} by ${error}, tolerance ${reference.tolerance}.`);
    }
  }

  if (item.id === 'PF-L3-001' || item.id === 'PF-L3-002') {
    const p = parametersByName(item);
    const exactPeriod = nonlinearPendulumPeriod(p.lengthL, p.gravityG, p.initialAngle);
    const referenceValue = item.expected.references[0].value;
    const actualModelObservable = item.id === 'PF-L3-001' ? exactPeriod : 3 * exactPeriod / 4;
    const tolerance = item.expected.references[0].tolerance;
    if (Math.abs(actualModelObservable - referenceValue) > tolerance) {
      failures.push(`${item.id}: the full nonlinear pendulum observable exceeds the declared small-angle tolerance.`);
    }
  }
}

if (failures.length > 0) {
  for (const failure of failures) process.stderr.write(`FAIL ${failure}\n`);
  process.stderr.write(`Checked ${checked.length} reference values; ${failures.length} failure(s).\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({
    status: 'PASS',
    packId: pack.packId,
    independentlyCalculatedCases: [...new Set(checked.map(item => item.id))].length,
    referenceValuesChecked: checked.length,
    nonlinearPendulumSmallAngleTolerance: 'PASS'
  }, null, 2)}\n`);
}
