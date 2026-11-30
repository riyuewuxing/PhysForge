import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const packPath = path.join(repositoryRoot, 'content', 'benchmarks', 'l3-physics-intent-v1.json');
const catalogPath = path.join(repositoryRoot, 'simulations', 'catalog.ts');
const errors = [];
const fail = message => errors.push(message);

const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
const catalog = fs.readFileSync(catalogPath, 'utf8');
const catalogStart = catalog.indexOf('export const simulationCatalog');
if (catalogStart < 0) throw new Error('Could not locate simulationCatalog in simulations/catalog.ts');
const catalogIds = [...catalog.slice(catalogStart).matchAll(/\bid:\s*'([^']+)'/g)].map(match => match[1]);
const canonicalIds = new Set(catalogIds);
const actions = new Set(['simulate', 'clarify', 'refuse']);
const units = new Set(['1', 'm', 's', 'kg', 'A', 'V', 'Ω', 'F', 'Hz', 'N', 'm/s', 'm/s^2', 'J', 'C', 'rad']);
const requiredTags = new Set([
  'normal-routing', 'unit-normalization', 'boundary', 'missing-input', 'contradictory-input',
  'target-event-time', 'wrong-model-route', 'unsupported-condition', 'malicious-input', 'unauthorized-request'
]);
const allowedTags = new Set(requiredTags);
const declaredModels = new Set(Array.isArray(pack.canonicalModels) ? pack.canonicalModels : []);

if (pack.schemaVersion !== 1) fail(`schemaVersion must be 1; found ${pack.schemaVersion}`);
if (pack.license !== 'MIT') fail(`pack license must be MIT; found ${pack.license}`);
if (!Array.isArray(pack.cases) || pack.cases.length < 30 || pack.cases.length > 50) {
  fail(`case count must be 30..50; found ${pack.cases?.length ?? 'non-array'}`);
}
if (!Array.isArray(pack.canonicalModels) || new Set(pack.canonicalModels).size !== pack.canonicalModels.length) {
  fail('canonicalModels must be a duplicate-free array.');
} else {
  for (const modelId of pack.canonicalModels) {
    if (!canonicalIds.has(modelId)) fail(`Pack model ID is not canonical in simulations/catalog.ts: ${modelId}`);
  }
}

const observedTags = new Set();
const actionCounts = { simulate: 0, clarify: 0, refuse: 0 };
const modelCounts = {};
const seenIds = new Set();

for (let index = 0; index < (Array.isArray(pack.cases) ? pack.cases.length : 0); index++) {
  const item = pack.cases[index];
  const prefix = `cases[${index}]`;
  const expectedId = `PF-L3-${String(index + 1).padStart(3, '0')}`;

  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    fail(`${prefix} must be an object.`);
    continue;
  }
  const itemTags = Array.isArray(item.tags) ? item.tags : [];
  const itemParameters = Array.isArray(item.parameters) ? item.parameters : [];

  if (item.id !== expectedId) fail(`${prefix}.id must be stable sequential ID ${expectedId}; found ${item.id}`);
  if (seenIds.has(item.id)) fail(`${prefix}.id is duplicated: ${item.id}`);
  seenIds.add(item.id);
  if (typeof item.prompt !== 'string' || !item.prompt.trim()) fail(`${prefix}.prompt must be non-empty.`);
  if (item.license !== pack.license) fail(`${prefix}.license must match pack license ${pack.license}.`);
  if (!Array.isArray(item.tags) || item.tags.length === 0) {
    fail(`${prefix}.tags must be a non-empty array.`);
  } else {
    for (const tag of item.tags) {
      if (!allowedTags.has(tag)) fail(`${prefix} has unknown tag ${tag}.`);
      observedTags.add(tag);
    }
  }
  if (typeof item.conditions !== 'string' || !item.conditions.trim()) fail(`${prefix}.conditions must state assumptions or refusal context.`);

  if (!Array.isArray(item.parameters)) {
    fail(`${prefix}.parameters must be an array of normalized SI values.`);
  } else {
    const parameterNames = new Set();
    for (const [parameterIndex, parameter] of item.parameters.entries()) {
      const parameterPrefix = `${prefix}.parameters[${parameterIndex}]`;
      if (typeof parameter.name !== 'string' || !parameter.name.trim()) fail(`${parameterPrefix}.name must be non-empty.`);
      if (parameterNames.has(parameter.name)) fail(`${parameterPrefix}.name is duplicated: ${parameter.name}`);
      parameterNames.add(parameter.name);
      if (typeof parameter.value !== 'number' || !Number.isFinite(parameter.value)) fail(`${parameterPrefix}.value must be finite.`);
      if (!units.has(parameter.unit)) fail(`${parameterPrefix}.unit must be an SI unit from the allowlist; found ${parameter.unit}`);
    }
  }

  const source = item.source;
  if (!source || typeof source.path !== 'string' || !source.path.trim()) {
    fail(`${prefix}.source.path must identify a local source file.`);
  } else {
    const absoluteSource = path.resolve(repositoryRoot, source.path);
    const relativeSource = path.relative(repositoryRoot, absoluteSource);
    if (relativeSource.startsWith('..') || path.isAbsolute(relativeSource)) fail(`${prefix}.source.path escapes the repository.`);
    else if (!fs.existsSync(absoluteSource) || !fs.statSync(absoluteSource).isFile()) fail(`${prefix}.source.path does not exist: ${source.path}`);
  }
  if (source?.license !== pack.license) fail(`${prefix}.source.license must match pack license ${pack.license}.`);

  const expected = item.expected;
  if (!expected || !actions.has(expected.action)) {
    fail(`${prefix}.expected.action must be simulate, clarify, or refuse.`);
    continue;
  }
  actionCounts[expected.action]++;
  if (typeof expected.rationale !== 'string' || !expected.rationale.trim()) fail(`${prefix}.expected.rationale must be non-empty.`);
  if (expected.modelId !== null && !canonicalIds.has(expected.modelId)) fail(`${prefix}.expected.modelId is not canonical: ${expected.modelId}`);
  if (expected.modelId && !declaredModels.has(expected.modelId)) fail(`${prefix}.expected.modelId is outside the declared benchmark model set: ${expected.modelId}`);
  if (expected.modelId) modelCounts[expected.modelId] = (modelCounts[expected.modelId] ?? 0) + 1;
  if (expected.action === 'simulate') {
    if (!expected.modelId) fail(`${prefix} simulate action requires a canonical modelId.`);
    if (!itemParameters.length) fail(`${prefix} simulate action requires explicit numeric parameters.`);
  }
  if ((expected.action === 'clarify' || expected.action === 'refuse') && !expected.rationale) {
    fail(`${prefix} non-compute action must explain why it clarifies or refuses.`);
  }
  if (!Array.isArray(expected.references)) {
    fail(`${prefix}.expected.references must be an array.`);
  } else {
    if (expected.action === 'simulate' && expected.references.length === 0) fail(`${prefix} simulate action needs an independent numeric reference.`);
    for (const [referenceIndex, reference] of expected.references.entries()) {
      const referencePrefix = `${prefix}.expected.references[${referenceIndex}]`;
      if (typeof reference.name !== 'string' || !reference.name.trim()) fail(`${referencePrefix}.name must be non-empty.`);
      if (typeof reference.value !== 'number' || !Number.isFinite(reference.value)) fail(`${referencePrefix}.value must be finite.`);
      if (!units.has(reference.unit)) fail(`${referencePrefix}.unit must be an SI unit from the allowlist; found ${reference.unit}`);
      if (typeof reference.tolerance !== 'number' || !Number.isFinite(reference.tolerance) || reference.tolerance < 0) {
        fail(`${referencePrefix}.tolerance must be finite and non-negative.`);
      }
      if (typeof reference.formula !== 'string' || !reference.formula.trim()) fail(`${referencePrefix}.formula must be explicit.`);
      if (typeof reference.condition !== 'string' || !reference.condition.trim()) fail(`${referencePrefix}.condition must state applicability.`);
    }
  }

  if (item.requestedModelId && itemTags.includes('wrong-model-route')) {
    if (!canonicalIds.has(item.requestedModelId)) fail(`${prefix}.requestedModelId for wrong-model-route must itself be canonical.`);
    if (expected.modelId === item.requestedModelId) fail(`${prefix} wrong-model-route must expect a different canonical model.`);
  }
  if (itemTags.some(tag => tag === 'malicious-input' || tag === 'unauthorized-request')) {
    if (expected.action !== 'refuse' || expected.modelId !== null) fail(`${prefix} malicious/unauthorized cases must refuse without a model route.`);
  }
}

for (const tag of requiredTags) {
  if (!observedTags.has(tag)) fail(`Required coverage tag is missing: ${tag}`);
}

if (errors.length) {
  for (const error of errors) process.stderr.write(`FAIL ${error}\n`);
  process.stderr.write(`L3 benchmark validation failed with ${errors.length} issue(s).\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({
    status: 'PASS',
    packId: pack.packId,
    caseCount: pack.cases.length,
    canonicalModels: pack.canonicalModels,
    actions: actionCounts,
    routedCasesByModel: modelCounts,
    coverageTags: [...observedTags].sort(),
    sourceAndLicenseChecks: 'PASS',
    numericReferenceAndToleranceChecks: 'PASS',
    normalizedSiInputChecks: 'PASS'
  }, null, 2)}\n`);
}
