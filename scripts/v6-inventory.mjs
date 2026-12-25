import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { out: null, checkBaseline: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--check-baseline') args.checkBaseline = true;
  }
  return args;
}

function readText(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

function extractQuotedList(src, regex) {
  const m = src.match(regex);
  if (!m) return [];
  return [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
}

function diffSets(expected, actual) {
  const e = new Set(expected);
  const a = new Set(actual);
  return {
    missing: [...e].filter((x) => !a.has(x)).sort(),
    extra: [...a].filter((x) => !e.has(x)).sort(),
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const baselinePath = path.join(repoRoot, 'docs/v6/BASELINE_99786679d.json');
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));

  const simsRoot = path.join(repoRoot, 'simulations');
  const simDirs = fs
    .readdirSync(simsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(simsRoot, d.name, 'plugin.ts')))
    .map((d) => d.name)
    .sort();

  const aliasToDir = {
    'builder-composite-em-field': 'em-bounded-magnetic-field',
    'builder-circuit-mna': 'circuit-dc-capacitor-mna',
    'builder-optics-ray': 'optics-ray-studio',
    'builder-mechanics-lab': 'mech-free-sandbox',
  };
  const dirToCanonical = Object.fromEntries(
    Object.entries(aliasToDir).map(([canonical, dir]) => [dir, canonical])
  );

  const nativeCanonicalFromFs = simDirs.map((d) => dirToCanonical[d] ?? d).sort();
  const baselineNativeIds = baseline.native.map((n) => n.id).sort();
  const nativeDiff = diffSets(baselineNativeIds, nativeCanonicalFromFs);

  const specMissing = [];
  const specPresent = [];
  const testMissing = [];
  for (const dir of simDirs) {
    const canonical = dirToCanonical[dir] ?? dir;
    if (fs.existsSync(path.join(simsRoot, dir, 'PHYSICS_SPEC.md'))) {
      specPresent.push(canonical);
    } else {
      specMissing.push(canonical);
    }
    if (!fs.existsSync(path.join(simsRoot, dir, 'engine.test.ts'))) {
      testMissing.push(canonical);
    }
  }

  const declarativeIdsSrc = readText('apps/web/src/v5-scene/declarativeIds.ts');
  const declarativeIds = extractQuotedList(
    declarativeIdsSrc,
    /DECLARATIVE_SVG_MODEL_IDS[\s\S]*?new Set\(\[([\s\S]*?)\]\)/
  ).sort();

  const sceneRegSrc = readText('apps/web/src/v5-scene/DeclarativeSceneRegistry.ts');
  const registrySvgIds = [
    ...sceneRegSrc.matchAll(/['"]([a-z0-9-]+)['"]:\s*async\s*\(\)/g),
  ]
    .map((m) => m[1])
    .sort();

  const exportSrc = readText('apps/singlefile-exporter/export.mjs');
  const exportSvgIds = [
    ...exportSrc.matchAll(/^\s*['"]([a-z0-9-]+)['"]:\s*\{\s*\r?\n\s*file:\s*path\.resolve/gm),
  ]
    .map((m) => m[1])
    .sort();

  const knownModelsMatch = exportSrc.match(/const KNOWN_MODELS = \[([\s\S]*?)\];/);
  const exportKnownDynamic = /const KNOWN_MODELS = \(\(\) =>/.test(exportSrc);
  const exportKnownModels = exportKnownDynamic
    ? [...new Set([...nativeCanonicalFromFs, ...Object.keys(aliasToDir)])].sort()
    : knownModelsMatch
      ? [...knownModelsMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1])
      : [];
  const exportMissingNative = baselineNativeIds.filter(
    (id) => !exportKnownModels.includes(id)
  );

  let indexCssBlob = '';
  let head = '';
  try {
    indexCssBlob = execSync('git hash-object apps/web/src/index.css', {
      cwd: repoRoot,
      encoding: 'utf8',
    }).trim();
    head = execSync('git rev-parse HEAD', {
      cwd: repoRoot,
      encoding: 'utf8',
    }).trim();
  } catch {
    // ignore if git unavailable
  }

  const report = {
    generatedAtUtc: new Date().toISOString(),
    head,
    baselineCommit: baseline.commit,
    indexCssBlob,
    indexCssBlobMatch: indexCssBlob === '26790f989ced6018e1541347b59ad3a13c541674',
    counts: {
      simDirs: simDirs.length,
      baselineNative: baselineNativeIds.length,
      baselineAliases: Object.keys(baseline.legacyAliases).length,
      baselinePresets: baseline.native.reduce((s, n) => s + n.presetIds.length, 0),
      baselineExternal: baseline.external.length,
      specPresent: specPresent.length,
      specMissing: specMissing.length,
      testMissing: testMissing.length,
      declarativeIds: declarativeIds.length,
      registrySvgIds: registrySvgIds.length,
      exportSvgIds: exportSvgIds.length,
      exportKnownModels: exportKnownModels.length,
      exportMissingNative: exportMissingNative.length,
    },
    diffs: {
      nativeVsBaseline: nativeDiff,
      declarativeVsRegistry: diffSets(declarativeIds, registrySvgIds),
      declarativeVsExportSvg: diffSets(declarativeIds, exportSvgIds),
      exportMissingNative,
    },
    specMissing: specMissing.sort(),
    testMissing: testMissing.sort(),
    declarativeIds,
  };

  const json = JSON.stringify(report, null, 2);
  if (args.out) {
    const outPath = path.resolve(repoRoot, args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, json + '\n', 'utf8');
  }
  console.log(json);

  if (args.checkBaseline) {
    // Baseline 84 IDs must remain 100% present (missing === 0); verified V6 additions are reported in diffs.nativeVsBaseline.extra.
    const ok =
      nativeDiff.missing.length === 0 &&
      report.diffs.declarativeVsRegistry.missing.length === 0 &&
      report.diffs.declarativeVsRegistry.extra.length === 0 &&
      report.diffs.declarativeVsExportSvg.missing.length === 0 &&
      report.diffs.declarativeVsExportSvg.extra.length === 0 &&
      report.indexCssBlobMatch;
    if (!ok) {
      process.exitCode = 1;
    }
  }
}

main();
