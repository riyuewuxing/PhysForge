import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const c3Path = path.join(root, 'content', 'benchmarks', 'l6-c3-independent-v1.json');
const extensionPath = path.join(root, 'content', 'benchmarks', 'l6-cloud-template-extension-v1.json');
const l3Path = path.join(root, 'content', 'benchmarks', 'l3-physics-intent-v1.json');
const c3 = JSON.parse(fs.readFileSync(c3Path, 'utf8'));
const extension = JSON.parse(fs.readFileSync(extensionPath, 'utf8'));
const l3 = JSON.parse(fs.readFileSync(l3Path, 'utf8'));
let assertions = 0;
const latestCloudIntentKinds = new Set([
  'horizontal-conveyor', 'rc-charge', 'rc-discharge', 'small-angle-pendulum',
  'photoelectric', 'two-car-kinematics', 'incline-projectile-impact',
  'ac-sine-resistive', 'ac-half-wave-resistive', 'compton-free-electron',
  'lc-undamped', 'pendulum-period', 'pendulum-first-upward', 'rc-lab-charge',
  'rc-lab-equivalent-charge', 'rc-lab-discharge'
]);

function assert(condition, message) {
  assertions++;
  if (!condition) throw new Error(message);
}

function close(actual, expected, label) {
  const tolerance = 2e-12 * Math.max(1, Math.abs(expected));
  assert(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${label}: ${actual} differs from independent reference ${expected} (tol ${tolerance}).`);
}

function exactKeys(value, keys, label) {
  assert(value && typeof value === 'object' && !Array.isArray(value), `${label} must be an object.`);
  assert(Object.keys(value).sort().join('|') === [...keys].sort().join('|'), `${label} has unexpected or missing keys.`);
}

function validateSuite(suite, expectedCount, label) {
  exactKeys(suite, ['schemaVersion', 'suiteId', 'source', 'cases'], label);
  assert(suite.schemaVersion === '1.0' && suite.source === 'independent-declared', `${label} metadata is invalid.`);
  assert(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(suite.suiteId), `${label} suite ID does not meet the C3 pattern.`);
  assert(suite.cases.length === expectedCount && suite.cases.length <= 50, `${label} case count is invalid.`);
  assert(new Set(suite.cases.map(item => item.id)).size === suite.cases.length, `${label} IDs must be unique.`);
  for (const item of suite.cases) {
    exactKeys(item, ['id', 'reference', 'mode', 'input', 'expected'], `${item.id} case`);
    assert(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(item.id), `${item.id} does not meet the C3 ID pattern.`);
    assert(item.reference.length > 0 && item.reference.length <= 6000, `${item.id} needs a bounded reference note.`);
    assert(item.mode === 'confirmed-intent', `${item.id} must exercise confirmed-intent.`);
    exactKeys(item.input, ['schemaVersion', 'kind', 'confirmed', 'quantities'], `${item.id} input`);
    assert(item.input.schemaVersion === '1.0' && item.input.confirmed === true, `${item.id} input contract is invalid.`);
    assert(latestCloudIntentKinds.has(item.input.kind), `${item.id} kind is not supported by the latest inspected Cloud template set.`);
    for (const [key, quantity] of Object.entries(item.input.quantities)) {
      assert(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(key), `${item.id} quantity key is invalid.`);
      exactKeys(quantity, ['value', 'unit'], `${item.id}/${key} quantity`);
      assert(Number.isFinite(quantity.value) && quantity.unit.length > 0 && quantity.unit.length <= 32,
        `${item.id}/${key} quantity value or unit is invalid.`);
    }
    if (item.expected.status === 'verified') {
      exactKeys(item.expected, ['status', 'physics'], `${item.id} expected verified result`);
      exactKeys(item.expected.physics, ['modelId', 'target', 'references'], `${item.id} physics result`);
      const target = item.expected.physics.target;
      if (target.kind === 'static') exactKeys(target, ['kind'], `${item.id} static target`);
      else if (target.kind === 'time') exactKeys(target, ['kind', 'seconds', 'absTolerance'], `${item.id} time target`);
      else if (target.kind === 'event') exactKeys(target, ['kind', 'idPrefix', 'seconds', 'absTolerance'], `${item.id} event target`);
      else assert(false, `${item.id} has an unsupported target kind.`);
      if (target.kind !== 'static') assert(Number.isFinite(target.seconds) && target.seconds > 0 && target.absTolerance >= 0,
        `${item.id} target time or tolerance is invalid.`);
      if (target.kind === 'event') assert(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(target.idPrefix), `${item.id} event prefix is invalid.`);
      assert(item.expected.physics.references.length > 0 && item.expected.physics.references.length <= 32,
        `${item.id} reference count is invalid.`);
      assert(new Set(item.expected.physics.references.map(ref => ref.observable)).size === item.expected.physics.references.length,
        `${item.id} observables must be unique.`);
      for (const ref of item.expected.physics.references) {
        exactKeys(ref, ['observable', 'unit', 'value', 'absTolerance'], `${item.id}/${ref.observable} reference`);
        assert(ref.unit.length > 0 && ref.unit.length <= 32 && (ref.value === null || Number.isFinite(ref.value)) &&
          Number.isFinite(ref.absTolerance) && ref.absTolerance >= 0,
        `${item.id}/${ref.observable} reference value, unit, or tolerance is invalid.`);
      }
    } else {
      exactKeys(item.expected, ['status', 'reasonIncludes'], `${item.id} expected rejection`);
      assert(item.expected.status === 'compile-rejected' && item.expected.reasonIncludes.length > 0 &&
        item.expected.reasonIncludes.length <= 120, `${item.id} rejection contract is invalid.`);
    }
  }
}

function q(caseId, key) {
  const c = c3.cases.find(item => item.id === caseId);
  if (!c) throw new Error(`Missing ${caseId}.`);
  const value = c.input.quantities[key];
  if (!value) throw new Error(`${caseId} missing quantity ${key}.`);
  return value;
}

function inUnit(caseId, key, unit) {
  const value = q(caseId, key);
  const factor = value.unit === unit ? 1 : ({
    'km/h->m/s': 1 / 3.6,
    'ms->s': 1e-3,
    'mT->T': 1e-3,
    'cm²->m²': 1e-4,
    'mH->H': 1e-3,
    'mF->F': 1e-3,
    'mC->C': 1e-3
  })[`${value.unit}->${unit}`];
  if (factor === undefined) throw new Error(`Independent converter has no ${value.unit} -> ${unit} rule (${caseId}/${key}).`);
  return value.value * factor;
}

function extensionQ(caseId, key) {
  const item = extension.cases.find(value => value.id === caseId);
  const quantity = item?.input?.quantities?.[key];
  if (!quantity) throw new Error(`${caseId} missing quantity ${key}.`);
  return quantity;
}

function extensionInUnit(caseId, key, unit) {
  const value = extensionQ(caseId, key);
  const factor = value.unit === unit ? 1 : ({
    'km/h->m/s': 1 / 3.6,
    'ms->s': 1e-3,
    'kΩ->Ω': 1e3,
    'μF->F': 1e-6
  })[`${value.unit}->${unit}`];
  if (factor === undefined) throw new Error(`Independent converter has no ${value.unit} -> ${unit} rule (${caseId}/${key}).`);
  return value.value * factor;
}

function refs(caseId) {
  const item = c3.cases.find(value => value.id === caseId);
  if (item.expected.status !== 'verified') throw new Error(`${caseId} is not a verified-reference case.`);
  return item.expected.physics.references;
}

function verifyRefs(caseId, calculated) {
  const actual = refs(caseId);
  assert(actual.length === calculated.length, `${caseId} reference count differs.`);
  const names = new Set();
  for (const [name, unit, value] of calculated) {
    assert(!names.has(name), `${caseId} duplicate calculated observable ${name}.`);
    names.add(name);
    const reference = actual.find(row => row.observable === name);
    assert(reference, `${caseId} missing ${name}.`);
    assert(reference.unit === unit, `${caseId}/${name} unit ${reference.unit} != ${unit}.`);
    if (value === null) assert(reference.value === null, `${caseId}/${name} must be undefined (null).`);
    else close(reference.value, value, `${caseId}/${name}`);
  }
  assert(actual.every(row => names.has(row.observable)), `${caseId} has an uncalculated extra observable.`);
}

function verifyTarget(caseId, kind, seconds = null, idPrefix = null) {
  const target = c3.cases.find(item => item.id === caseId).expected.physics.target;
  assert(target.kind === kind, `${caseId} target kind differs.`);
  if (kind === 'time' || kind === 'event') close(target.seconds, seconds, `${caseId} target time`);
  if (kind === 'event') assert(target.idPrefix === idPrefix, `${caseId} event prefix differs.`);
}

function extensionRefs(caseId, calculated) {
  const actual = extension.cases.find(item => item.id === caseId).expected.physics.references;
  assert(actual.length === calculated.length, `${caseId} reference count differs.`);
  const names = new Set();
  for (const [name, unit, value] of calculated) {
    names.add(name);
    const reference = actual.find(row => row.observable === name);
    assert(reference, `${caseId} missing ${name}.`);
    assert(reference.unit === unit, `${caseId}/${name} unit differs.`);
    close(reference.value, value, `${caseId}/${name}`);
  }
  assert(actual.every(row => names.has(row.observable)), `${caseId} has an uncalculated extra observable.`);
}

function extensionTarget(caseId, seconds, prefix) {
  const target = extension.cases.find(item => item.id === caseId).expected.physics.target;
  assert(target.kind === 'event' && target.idPrefix === prefix, `${caseId} event target differs.`);
  close(target.seconds, seconds, `${caseId} target time`);
}

// Independently compute complete elliptic K through the arithmetic-geometric mean.
function ellipticKAgm(thetaDegrees) {
  const k = Math.sin(thetaDegrees * Math.PI / 360);
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let iteration = 0; iteration < 50; iteration++) {
    const nextA = (a + b) / 2;
    const nextB = Math.sqrt(a * b);
    if (Math.abs(nextA - nextB) <= 4 * Number.EPSILON * Math.max(nextA, nextB)) {
      return Math.PI / (2 * nextA);
    }
    a = nextA;
    b = nextB;
  }
  throw new Error('Elliptic AGM did not converge within 50 iterations.');
}

// L6-C3X-01 and 02: nonlinear pendulum references use AGM, independently of the candidate Simpson integral.
for (const [id, prefix, eventFraction, angle] of [
  ['L6-C3X-01', 'period-', 1.75, 90],
  ['L6-C3X-02', 'first-upward-zero', 0.75, 30]
]) {
  const length = extensionInUnit(id, 'lengthL', 'm');
  const gravity = extensionQ(id, 'gravityG').value;
  const kIntegral = ellipticKAgm(angle);
  const period = 4 * Math.sqrt(length / gravity) * kIntegral;
  const observable = id.endsWith('01') ? 'measuredPeriod' : 'upwardZeroCrossingTime';
  const reference = observable === 'measuredPeriod' ? period : 0.75 * period;
  extensionTarget(id, eventFraction * period, prefix);
  extensionRefs(id, [[observable, 's', reference]]);
}

// L6-C3X-03..05: lab-range RC cases use closed-form exponentials and explicit disconnected-source state.
for (const [id, charge, disconnected] of [
  ['L6-C3X-03', true, false],
  ['L6-C3X-04', true, false],
  ['L6-C3X-05', false, true]
]) {
  const qmap = Object.fromEntries(Object.keys(extension.cases.find(item => item.id === id).input.quantities)
    .map(key => [key, extension.cases.find(item => item.id === id).input.quantities[key]]));
  const emf = extensionInUnit(id, charge ? 'emf' : 'initialCapVoltage', 'V');
  const resistance = extensionInUnit(id, charge && id === 'L6-C3X-04' ? 'totalResistance' : 'r1', 'Ω');
  const internal = id === 'L6-C3X-03' ? extensionInUnit(id, 'internalR', 'Ω') : 0;
  const capacitance = extensionInUnit(id, 'capacitance', 'F');
  const time = extensionInUnit(id, 'time', 's');
  const tau = (resistance + internal) * capacitance;
  const decay = Math.exp(-time / tau);
  const voltage = charge ? emf * -Math.expm1(-time / tau) : emf * decay;
  const current = (charge ? 1 : -1) * emf * decay / (resistance + internal);
  const expected = [
    ['timeConstant', 's', tau], ['capVoltage', 'V', voltage],
    ['capCurrent', 'A', current], ['capCharge', 'C', capacitance * voltage]
  ];
  if (disconnected) expected.push(['sourceCurrent', 'A', 0]);
  extensionRefs(id, expected);
  const target = extension.cases.find(item => item.id === id).expected.physics.target;
  assert(target.kind === 'time', `${id} must use a specified-time target.`);
  close(target.seconds, time, `${id} target time`);
  assert(qmap.time.value > 0, `${id} must provide a positive target time.`);
}

// L6-C3-01: v=at until first catch; displacement is integrated over that segment.
{
  const id = 'L6-C3-01';
  const mu = q(id, 'muBlockCarrier').value;
  const belt = inUnit(id, 'beltVelocity', 'm/s');
  const v0 = inUnit(id, 'blockInitialV', 'm/s');
  const t = inUnit(id, 'time', 's');
  const a = mu * 9.8 * Math.sign(belt - v0);
  const tc = a === 0 ? t : Math.abs((belt - v0) / a);
  const sliding = Math.min(t, tc);
  const v = v0 + a * sliding;
  const x = v0 * sliding + 0.5 * a * sliding ** 2 + v * (t - sliding);
  verifyTarget(id, 'time', t);
  verifyRefs(id, [['vBlock', 'm/s', v], ['xBlock', 'm', x]]);
}

// L6-C3-02 and 09: photon energy and threshold; sub-threshold final energies are undefined.
{
  const hcOverE = 6.62607015e-34 * 299792458 / 1.602176634e-19;
  for (const [id, above] of [['L6-C3-02', true], ['L6-C3-09', false]]) {
    const lambda = q(id, 'wavelengthNm').value;
    const work = q(id, 'customWorkFunctionEv').value;
    const photon = hcOverE * 1e9 / lambda;
    const excess = photon - work;
    const passed = excess > 0;
    assert(passed === above, `${id} threshold side differs.`);
    verifyTarget(id, 'static');
    verifyRefs(id, [
      ['photonEnergyEv', 'eV', photon],
      ['thresholdPassed', '1', passed ? 1 : 0],
      ['stoppingVoltageV', 'V', passed ? excess : null],
      ['maxKineticEv', 'eV', passed ? excess : null]
    ]);
  }
}

// L6-C3-03: piecewise one-dimensional braking with a reaction interval and stop lock.
{
  const id = 'L6-C3-03';
  const vA0 = inUnit(id, 'vA0', 'm/s');
  const aA = q(id, 'aA').value;
  const delay = inUnit(id, 'reactionTime', 's');
  const xB0 = q(id, 'xB0').value;
  const vB0 = inUnit(id, 'vB0', 'm/s');
  const aB = q(id, 'aB').value;
  const t = inUnit(id, 'time', 's');
  const duration = (v, a, d) => a < 0 ? Math.min(d, v / -a) : d;
  const dA = duration(vA0, aA, Math.max(0, t - delay));
  const dB = duration(vB0, aB, t);
  const vA = Math.max(0, vA0 + aA * dA);
  const vB = Math.max(0, vB0 + aB * dB);
  const xA = vA0 * Math.min(t, delay) + (vA0 + vA) * dA / 2;
  const xB = xB0 + (vB0 + vB) * dB / 2;
  verifyTarget(id, 'time', t);
  verifyRefs(id, [['xA', 'm', xA], ['xB', 'm', xB], ['vA', 'm/s', vA], ['vB', 'm/s', vB], ['gap', 'm', Math.abs(xB - xA)]]);
}

// L6-C3-04: first nonzero intersection of y=-gt²/2 and y=-x tan(theta).
{
  const id = 'L6-C3-04';
  const v0 = inUnit(id, 'v0', 'm/s');
  const theta = q(id, 'inclineDeg').value * Math.PI / 180;
  const g = 9.8;
  const t = 2 * v0 * Math.tan(theta) / g;
  const x = v0 * t;
  const y = -0.5 * g * t * t;
  verifyTarget(id, 'event', t, 'm04-impact');
  verifyRefs(id, [['impactTime', 's', t], ['x', 'm', x], ['y', 'm', y], ['speed', 'm/s', Math.hypot(v0, g * t)]]);
}

// L6-C3-05, 06 and 10: Faraday EMF, resistive current/power, and analytic sin² integrals.
{
  const e = 6.62607015e-34;
  for (const [id, half] of [['L6-C3-05', false], ['L6-C3-06', true], ['L6-C3-10', false]]) {
    const n = q(id, 'turnsN').value;
    const b = inUnit(id, 'magneticB', 'T');
    const area = inUnit(id, 'coilAreaS', 'm²');
    const f = q(id, 'freqHz').value;
    const resistance = q(id, 'loadR').value;
    const t = inUnit(id, 'time', 's');
    const omega = 2 * Math.PI * f;
    const amplitude = n * b * area * omega;
    const emf = amplitude * Math.sin(omega * t);
    const voltage = half ? Math.max(0, emf) : emf;
    const rms = amplitude / (half ? 2 : Math.SQRT2);
    const squareIntegral = duration => duration / 2 - Math.sin(2 * omega * duration) / (4 * omega);
    const cycles = Math.floor(t * f);
    const tail = t - cycles / f;
    const activeIntegral = half
      ? cycles / (4 * f) + squareIntegral(Math.min(Math.max(0, tail), 0.5 / f))
      : squareIntegral(t);
    const heat = amplitude * amplitude / resistance * activeIntegral;
    verifyTarget(id, 'time', t);
    verifyRefs(id, [
      ['sourceEmfV', 'V', emf], ['uInstV', 'V', voltage], ['currentA', 'A', voltage / resistance],
      ['uRmsV', 'V', rms], ['pAvgW', 'W', rms * rms / resistance], ['jouleHeatJ', 'J', heat]
    ]);
  }
}

// L6-C3-07 and 11: use direct photon-vector subtraction, not the app's half-angle recoil form.
{
  const h = 6.62607015e-34;
  const c = 299792458;
  const e = 1.602176634e-19;
  const me = 9.1093837139e-31; // NIST CODATA 2022; tested engine remains pinned to CODATA 2018.
  for (const [id, degrees] of [['L6-C3-07', 90], ['L6-C3-11', 0]]) {
    const lambdaM = q(id, 'xrayWavelengthNm').value * 1e-9;
    const theta = q(id, 'scatterAngleDeg').value * Math.PI / 180;
    const lambdaPrimeM = lambdaM + h / (me * c) * (1 - Math.cos(theta));
    const p0 = h / lambdaM;
    const p1 = h / lambdaPrimeM;
    const px = p0 - p1 * Math.cos(theta);
    const py = -p1 * Math.sin(theta);
    const energy0 = h * c / lambdaM / e / 1000;
    const energy1 = h * c / lambdaPrimeM / e / 1000;
    const recoilAngle = degrees === 0 ? null : Math.atan2(py, px) * 180 / Math.PI;
    verifyTarget(id, 'static');
    verifyRefs(id, [
      ['scatteredWavelengthNm', 'nm', lambdaPrimeM * 1e9],
      ['deltaLambdaPm', 'pm', (lambdaPrimeM - lambdaM) * 1e12],
      ['incidentEnergyKev', 'keV', energy0], ['scatteredEnergyKev', 'keV', energy1],
      ['electronKineticKev', 'keV', energy0 - energy1],
      ['pElectronX', 'kg·m/s', px], ['pElectronY', 'kg·m/s', py],
      ['pElectron', 'kg·m/s', Math.hypot(px, py)],
      ['recoilAngleDefined', '1', degrees === 0 ? 0 : 1], ['recoilAngleDeg', '°', recoilAngle]
    ]);
  }
}

// L6-C3-08: closed-form LC state and conservation from component energies.
{
  const id = 'L6-C3-08';
  const L = inUnit(id, 'inductanceH', 'H');
  const C = inUnit(id, 'capacitanceF', 'F');
  const q0 = inUnit(id, 'initialChargeC', 'C');
  const t = inUnit(id, 'time', 's');
  const omega = 1 / Math.sqrt(L * C);
  const charge = q0 * Math.cos(omega * t);
  const current = -q0 * omega * Math.sin(omega * t);
  const initialEnergy = q0 * q0 / (2 * C);
  verifyTarget(id, 'time', t);
  verifyRefs(id, [
    ['chargeQ', 'C', charge], ['currentI', 'A', current], ['uCapV', 'V', charge / C],
    ['uIndV', 'V', -charge / C], ['energyElectricJ', 'J', charge * charge / (2 * C)],
    ['energyMagneticJ', 'J', L * current * current / 2], ['totalEmEnergyJ', 'J', initialEnergy],
    ['naturalPeriod', 's', 2 * Math.PI * Math.sqrt(L * C)], ['jouleHeatJ', 'J', 0], ['sourceWorkJ', 'J', 0]
  ]);
}

// Rejection gates are checked against explicit malformed/contradictory inputs, not app output.
const rejected = new Map([
  ['L6-C3-12', '缺少必要条件'],
  ['L6-C3-13', '单位不兼容'],
  ['L6-C3-14', '线圈匝数必须为整数']
]);
for (const [id, reason] of rejected) {
  const item = c3.cases.find(value => value.id === id);
  assert(item?.mode === 'confirmed-intent', `${id} must exercise confirmed-intent validation.`);
  assert(item.expected.status === 'compile-rejected' && item.expected.reasonIncludes === reason,
    `${id} must preserve rejection reason ${reason}.`);
}

validateSuite(c3, 14, 'L6 C3 suite');

const c3Ids = new Set(c3.cases.map(item => item.id));
assert(l3.cases.length === 36, 'The frozen L3 base must remain at 36 cases.');
assert(l3.cases.every(item => !c3Ids.has(item.id)), 'L3 and L6 case IDs must not collide.');
assert(l3.cases.length + c3.cases.length === 50, 'The composed independent AI answer inventory must contain 50 unique cases.');
validateSuite(extension, 5, 'Cloud template extension');
assert(extension.cases.every(item => item.mode === 'confirmed-intent' && item.expected.status === 'verified'),
  'Cloud extension cases must provide independently verified references.');
assert([...extension.cases.map(item => item.id)].every(id => !c3Ids.has(id) && !l3.cases.some(item => item.id === id)),
  'Cloud extension IDs must not collide with frozen suites.');

console.log(`PASS: ${c3.cases.length} core and ${extension.cases.length} Cloud-extension cases independently recalculated; ${l3.cases.length}+${c3.cases.length}=50 core benchmark IDs plus ${extension.cases.length} non-duplicate extension IDs; ${assertions} assertions.`);
