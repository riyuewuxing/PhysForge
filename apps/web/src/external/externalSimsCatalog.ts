import {
  EDUCATION_STAGE_LABELS,
  EXTERNAL_SOURCES,
  EXTERNAL_SOURCE_ORDER,
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_DOMAIN_ORDER,
  TEXTBOOK_BOOKS,
  type EducationStage,
  type ExternalSimEntry,
  type ExternalSourceId,
  type PhysicsDomain,
} from './types.js';
import { PHET_SIMS } from './phetCatalog.js';
import { MYPHYSICSLAB_SIMS } from './myPhysicsLabCatalog.js';
import { RAY_OPTICS_SIMS } from './rayOpticsCatalog.js';
import { FALSTAD_SIMS } from './falstadCatalog.js';
import { GEOGEBRA_SIMS } from './geogebraCatalog.js';
import {
  NATIVE_OVERRIDE_MAP,
  NATIVE_OVERRIDE_RECORDS,
  OVERRIDDEN_NATIVE_COUNT,
  getOverridingExternalSimId,
  getReplacedNativeIdsForExternal,
  isNativeOverridden,
} from './nativeOverrideMap.js';

export type {
  EducationStage,
  ExternalRenderMode,
  ExternalSimEntry,
  ExternalSimLanguage,
  ExternalSourceId,
  ExternalSourceMeta,
  PhysicsDomain,
  TextbookBookMeta,
} from './types.js';

export {
  EDUCATION_STAGE_LABELS,
  EXTERNAL_SOURCES,
  EXTERNAL_SOURCE_ORDER,
  NATIVE_OVERRIDE_MAP,
  NATIVE_OVERRIDE_RECORDS,
  OVERRIDDEN_NATIVE_COUNT,
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_DOMAIN_ORDER,
  TEXTBOOK_BOOKS,
  getOverridingExternalSimId,
  getReplacedNativeIdsForExternal,
  isNativeOverridden,
};

export const EXTERNAL_SIMS_CATALOG: readonly ExternalSimEntry[] = [
  ...PHET_SIMS,
  ...RAY_OPTICS_SIMS,
  ...FALSTAD_SIMS,
  ...MYPHYSICSLAB_SIMS,
  ...GEOGEBRA_SIMS,
];

const EXTERNAL_SIM_BY_ID: ReadonlyMap<string, ExternalSimEntry> = new Map(
  EXTERNAL_SIMS_CATALOG.map((entry) => [entry.id, entry])
);

export function getExternalSimById(id: string): ExternalSimEntry | undefined {
  return EXTERNAL_SIM_BY_ID.get(id);
}

/**
 * Resolves the effective URL for an external simulation.
 * Prefers `localPath` when explicitly provided (for offline classroom mirrors),
 * falling back to the verified upstream HTTPS URL.
 */
export function resolveExternalSimUrl(entry: ExternalSimEntry, preferLocal = false): string {
  if (preferLocal && entry.localPath) {
    return entry.localPath;
  }
  return entry.url;
}

export function getExternalSourceCounts(): Readonly<Record<ExternalSourceId, number>> {
  return {
    phet: PHET_SIMS.length,
    myphysicslab: MYPHYSICSLAB_SIMS.length,
    'ray-optics': RAY_OPTICS_SIMS.length,
    falstad: FALSTAD_SIMS.length,
    geogebra: GEOGEBRA_SIMS.length,
  };
}

/**
 * Infers the 8-domain physics category for a native PhysForge simulation ID.
 * Keeps `simulations/` metadata completely untouched.
 */
export function getNativePhysicsDomain(nativeId: string): PhysicsDomain {
  if (
    nativeId.startsWith('astro-') ||
    nativeId === 'stse-gravity-assist-rendezvous' ||
    nativeId === 'tb-b2-kepler-satellites' ||
    nativeId === 'comp-three-body-gravity'
  ) {
    return 'astrophysics';
  }
  if (
    nativeId === 'builder-optics-ray' ||
    nativeId === 'optics-wave-interference' ||
    nativeId === 'gk-optics-thin-lens-mirror-combo' ||
    nativeId === 'tb-x1-polarization-fiber' ||
    nativeId === 'junior-plane-mirror'
  ) {
    return 'optics';
  }
  if (
    nativeId === 'wave-vibration-coupling' ||
    nativeId === 'wave-2d-ripple-fdtd' ||
    nativeId === 'mech-shm-resonance' ||
    nativeId === 'tb-x1-spring-oscillator' ||
    nativeId === 'tb-x1-wave-formation'
  ) {
    return 'waves';
  }
  if (
    nativeId.startsWith('thermo-') ||
    nativeId === 'gk-thermo-pv-cycle-work' ||
    nativeId === 'tb-x3-oil-film-molecular-force' ||
    nativeId === 'tb-x3-boyle-gas-basic'
  ) {
    return 'thermodynamics';
  }
  if (
    nativeId.startsWith('modern-') ||
    nativeId === 'comp-relativity-quantum-tunneling' ||
    nativeId === 'tb-x3-blackbody-debroglie' ||
    nativeId === 'tb-x3-nuclear-fission-fusion' ||
    nativeId === 'stse-tokamak-magnetic-mirror'
  ) {
    return 'modern';
  }
  if (
    nativeId === 'builder-circuit-mna' ||
    nativeId === 'gk-em-dynamic-circuit-bridge' ||
    nativeId === 'exp-electrical-error-lab' ||
    nativeId === 'tb-b3-meter-conversion' ||
    nativeId === 'tb-b3-closed-circuit-ui' ||
    nativeId === 'tb-x2-sensors-lab'
  ) {
    return 'circuits';
  }
  if (
    nativeId.startsWith('em-') ||
    nativeId === 'builder-composite-em-field' ||
    nativeId === 'gk-em-particle-magnetic-boundary' ||
    nativeId === 'gk-em-three-stage-combo-field' ||
    nativeId === 'stse-em-devices-suite' ||
    nativeId === 'stse-em-launch-regen-brake' ||
    nativeId.startsWith('tb-b3-') ||
    nativeId.startsWith('tb-x2-')
  ) {
    return 'electromagnetism';
  }
  return 'mechanics';
}

export function getExternalSourceMeta(id: ExternalSourceId) {
  return EXTERNAL_SOURCES[id];
}
