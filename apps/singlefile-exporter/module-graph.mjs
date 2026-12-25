/**
 * Formal Rollup/Vite module-graph analyzer & isolation gate for single-file slices.
 * Shared by apps/singlefile-exporter/export.mjs, batch exporters, and Vitest regression tests.
 */
export const SVG_5_MODELS = new Set([
  'gk-mech-instant-cut-acceleration',
  'gk-em-three-stage-combo-field',
  'gk-mech-collision-spring-energy',
  'mech-block-conveyor',
  'gk-em-particle-magnetic-boundary',
]);

export const DEFAULT_ALIAS_TO_DIR = {
  'builder-composite-em-field': 'em-bounded-magnetic-field',
  'builder-circuit-mna': 'circuit-dc-capacitor-mna',
  'builder-optics-ray': 'optics-ray-studio',
  'builder-mechanics-lab': 'mech-free-sandbox',
};

export function budgetForModel(modelId) {
  return SVG_5_MODELS.has(modelId) ? 1_800_000 : 2_500_000;
}

/**
 * Validates captured Rollup chunk module IDs against strict single-file isolation rules.
 * Rejects empty module graphs, cross-model simulation imports, disallowed heavy dependencies,
 * and oversize HTML payloads.
 */
export function analyzeModuleGraph({
  modelId,
  moduleIds,
  bytes,
  budget = budgetForModel(modelId),
  aliasToDir = DEFAULT_ALIAS_TO_DIR,
}) {
  const expectedDir = aliasToDir[modelId] ?? modelId;
  const rawList = Array.isArray(moduleIds) ? moduleIds : [];
  const normalized = Array.from(
    new Set(
      rawList
        .filter((id) => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.replace(/\\/g, '/').replace(/^\0/, ''))
    )
  ).sort();

  const simDirs = Array.from(
    new Set(
      normalized
        .map((id) => id.match(/\/simulations\/([^/]+)\//)?.[1] ?? null)
        .filter((dir) => Boolean(dir) && dir !== 'node_modules')
    )
  ).sort();

  const dedicatedDeps = [];
  const leaks = [];

  if (normalized.length === 0) {
    leaks.push('empty-module-graph');
  }

  for (const dir of simDirs) {
    if (dir !== expectedDir) {
      leaks.push(`cross-model-sim:${dir}`);
    }
  }

  if (normalized.some((m) => m.includes('/node_modules/three/'))) {
    leaks.push('three');
  }
  if (normalized.some((m) => m.includes('@excalidraw'))) {
    leaks.push('excalidraw');
  }
  if (normalized.some((m) => /\/node_modules\/papaparse\/|\/papaparse(?:\.|\/|$)/i.test(m))) {
    leaks.push('papaparse');
  }
  if (normalized.some((m) => m.includes('rapier2d'))) {
    if (modelId === 'builder-mechanics-lab' || expectedDir === 'mech-free-sandbox') {
      dedicatedDeps.push('rapier2d-compat');
    } else {
      leaks.push('rapier2d-compat');
    }
  }
  if (normalized.some((m) => m.includes('/node_modules/mathjs/'))) {
    if (modelId === 'builder-custom-ode-lab' || expectedDir === 'builder-custom-ode-lab') {
      dedicatedDeps.push('mathjs');
    } else {
      leaks.push('mathjs');
    }
  }

  if (typeof bytes === 'number' && Number.isFinite(bytes)) {
    if (bytes <= 0) {
      leaks.push(`invalid-bytes:${bytes}`);
    } else if (bytes >= budget) {
      leaks.push(`oversize:${bytes}>=${budget}`);
    }
  }

  const modules = normalized.filter(
    (m) =>
      m.includes('/simulations/') ||
      m.includes('/packages/') ||
      m.includes('/apps/singlefile-exporter/') ||
      m.includes('/node_modules/mathjs/') ||
      m.includes('/node_modules/@dimforge/') ||
      m.includes('/node_modules/three/') ||
      m.includes('@excalidraw') ||
      /papaparse/i.test(m)
  );

  return {
    modelId,
    expectedDir,
    moduleCount: normalized.length,
    simDirs,
    dedicatedDeps,
    leaks,
    bytes: typeof bytes === 'number' ? bytes : null,
    budget,
    modules,
  };
}
