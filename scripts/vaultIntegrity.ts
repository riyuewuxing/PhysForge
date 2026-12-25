/**
 * Pure integrity checks shared by scripts/verify-vault.ts and unit tests.
 * Validates catalog/registry set equality, duplicate IDs, textbookRef presence,
 * legacy alias resolution, immutable historical 43-unit coverage, and the
 * immutable 84-model V6 baseline subset (allowing verified V6 additions).
 */

export const HISTORICAL_43_CORE_IDS: readonly string[] = [
  'builder-composite-em-field',
  'wave-vibration-coupling',
  'em-induction-double-rod',
  'mech-block-conveyor',
  'builder-optics-ray',
  'builder-mechanics-lab',
  'builder-circuit-mna',
  'builder-custom-ode-lab',
  'mech-kinematics-chase',
  'mech-dynamic-equilibrium',
  'mech-constrained-velocity',
  'mech-projectile-coupling',
  'mech-vertical-circular',
  'mech-conical-turntable',
  'mech-spring-separation',
  'mech-collision-recoil',
  'astro-orbital-mechanics',
  'mech-shm-resonance',
  'em-electrostatic-field',
  'em-capacitor-millikan',
  'em-ac-field-oscilloscope',
  'em-wireframe-rotation',
  'em-eddy-vortex-field',
  'em-ac-generator-rms',
  'em-transformer-grid',
  'em-lc-rlc-oscillation',
  'em-3d-magnetic-fields',
  'wave-2d-ripple-fdtd',
  'optics-wave-interference',
  'thermo-piston-gas-laws',
  'thermo-cycles-kinetic-md',
  'modern-photoelectric-compton',
  'modern-rutherford-bohr',
  'modern-nuclear-recoil-decay',
  'stse-tokamak-magnetic-mirror',
  'stse-em-devices-suite',
  'stse-em-launch-regen-brake',
  'stse-gravity-assist-rendezvous',
  'exp-mechanics-error-lab',
  'exp-electrical-error-lab',
  'comp-rigid-rolling-slip',
  'comp-chaos-normal-coriolis',
  'comp-relativity-quantum-tunneling',
];

export interface CatalogMetaLike {
  readonly meta: {
    readonly id: string;
    readonly title: string;
    readonly textbookRef: string;
  };
}

export interface IntegrityInput {
  readonly catalog: readonly CatalogMetaLike[];
  readonly registryIds: readonly string[];
  readonly legacyAliases: Readonly<Record<string, string>>;
  readonly resolveCanonical: (id: string) => string;
  readonly baselineNativeIds: readonly string[];
  readonly historicalCoreIds?: readonly string[];
}

export interface IntegrityReport {
  readonly catalogCount: number;
  readonly registryCount: number;
  readonly baselineCovered: number;
  readonly historical43Covered: number;
  readonly addedSinceBaseline: readonly string[];
  readonly aliasCount: number;
}

function findDuplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) dups.add(id);
    seen.add(id);
  }
  return [...dups].sort();
}

export function assertCatalogIntegrity(input: IntegrityInput): IntegrityReport {
  const coreIds = input.historicalCoreIds ?? HISTORICAL_43_CORE_IDS;
  const catalogIds = input.catalog.map((c) => c.meta.id);
  const registryIds = [...input.registryIds];

  const dupCatalog = findDuplicates(catalogIds);
  if (dupCatalog.length > 0) {
    throw new Error(`Duplicate canonical IDs in simulationCatalog: ${dupCatalog.join(', ')}`);
  }

  const dupRegistry = findDuplicates(registryIds);
  if (dupRegistry.length > 0) {
    throw new Error(`Duplicate canonical IDs in simulationPlugins: ${dupRegistry.join(', ')}`);
  }

  const catalogSet = new Set(catalogIds);
  const registrySet = new Set(registryIds);

  const missingInRegistry = [...catalogSet].filter((id) => !registrySet.has(id)).sort();
  const missingInCatalog = [...registrySet].filter((id) => !catalogSet.has(id)).sort();
  if (missingInRegistry.length > 0 || missingInCatalog.length > 0) {
    throw new Error(
      `Catalog/registry canonical ID set mismatch: missingInRegistry=[${missingInRegistry.join(', ')}], missingInCatalog=[${missingInCatalog.join(', ')}]`
    );
  }

  const emptyRefs = input.catalog
    .filter((entry) => !entry.meta.textbookRef.trim())
    .map((entry) => entry.meta.id)
    .sort();
  if (emptyRefs.length > 0) {
    throw new Error(`Catalog entries have empty textbookRef: ${emptyRefs.join(', ')}`);
  }

  const aliasEntries = Object.entries(input.legacyAliases);
  for (const [alias, target] of aliasEntries) {
    if (catalogSet.has(alias)) {
      throw new Error(`Legacy alias collides with canonical model ID: ${alias}`);
    }
    const resolved = input.resolveCanonical(alias);
    if (resolved !== target) {
      throw new Error(`Alias resolver mismatch for ${alias}: expected ${target}, got ${resolved}`);
    }
    if (!catalogSet.has(resolved) || !registrySet.has(resolved)) {
      throw new Error(`Legacy alias ${alias} resolves to missing canonical model ID: ${resolved}`);
    }
  }

  const dupCore = findDuplicates(coreIds);
  if (coreIds.length !== 43 || dupCore.length > 0) {
    throw new Error(`Historical core ID list must contain 43 unique IDs, got length=${coreIds.length}, dups=[${dupCore.join(', ')}]`);
  }
  const missingCore = coreIds.filter((id) => !catalogSet.has(id)).sort();
  if (missingCore.length > 0) {
    throw new Error(`Missing historical 43-unit core models: ${missingCore.join(', ')}`);
  }

  const baselineSet = new Set(input.baselineNativeIds);
  const missingBaseline = [...baselineSet].filter((id) => !catalogSet.has(id)).sort();
  if (missingBaseline.length > 0) {
    throw new Error(`Missing baseline V6 canonical models: ${missingBaseline.join(', ')}`);
  }

  const addedSinceBaseline = [...catalogSet].filter((id) => !baselineSet.has(id)).sort();

  return {
    catalogCount: catalogIds.length,
    registryCount: registryIds.length,
    baselineCovered: baselineSet.size,
    historical43Covered: coreIds.length,
    addedSinceBaseline,
    aliasCount: aliasEntries.length,
  };
}
