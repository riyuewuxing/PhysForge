import fs from 'node:fs';
import { nativeFamily } from './nativeFamily.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { wavePupilProjectionPlugin } from './wave-pupil-projection.mjs';
import { licensedPupilProjectionPlugin } from './licensed-pupil-projection.mjs';
import { b4CompressionPlugin, finalizeB4Html } from './b4-compression.mjs';
import { assertB4StandaloneHanHtmlLimit, embedB4StandaloneHan } from './b4-standalone-han.mjs';
import { analyzeModuleGraph, budgetForModel } from './module-graph.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

function parseCliArgs(argv) {
  const args = { model: 'em-bounded-magnetic-field', preset: null, presetFile: null, out: null, moduleGraphOut: null };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--') continue;
    if (token.startsWith('--model=')) args.model = token.slice('--model='.length);
    else if (token === '--model' && argv[i + 1]) args.model = argv[++i];
    else if (token.startsWith('--preset=')) args.preset = token.slice('--preset='.length);
    else if (token === '--preset' && argv[i + 1]) args.preset = argv[++i];
    else if (token.startsWith('--preset-file='))
      args.presetFile = token.slice('--preset-file='.length);
    else if (token === '--preset-file' && argv[i + 1]) args.presetFile = argv[++i];
    else if (token.startsWith('--out=')) args.out = token.slice('--out='.length);
    else if (token === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (token.startsWith('--module-graph-out='))
      args.moduleGraphOut = token.slice('--module-graph-out='.length);
    else if (token === '--module-graph-out' && argv[i + 1]) args.moduleGraphOut = argv[++i];
  }
  return args;
}

const MODEL_ALIAS_TO_DIR = {
  'builder-composite-em-field': 'em-bounded-magnetic-field',
  'builder-circuit-mna': 'circuit-dc-capacitor-mna',
  'builder-optics-ray': 'optics-ray-studio',
  'builder-mechanics-lab': 'mech-free-sandbox'
};

const V5_SVG_SCENE_MAP = {
  'gk-mech-instant-cut-acceleration': {
    file: path.resolve(repoRoot, 'apps/web/src/v5-scene/scenes/InstantCutAccelerationScene.tsx'),
    exportName: 'instantCutAccelerationScene',
  },
  'gk-em-three-stage-combo-field': {
    file: path.resolve(repoRoot, 'apps/web/src/v5-scene/scenes/ThreeStageComboFieldScene.tsx'),
    exportName: 'threeStageComboFieldScene',
  },
  'gk-mech-collision-spring-energy': {
    file: path.resolve(repoRoot, 'apps/web/src/v5-scene/scenes/CollisionSpringEnergyScene.tsx'),
    exportName: 'collisionSpringEnergyScene',
  },
  'mech-block-conveyor': {
    file: path.resolve(repoRoot, 'apps/web/src/v5-scene/scenes/BlockConveyorScene.tsx'),
    exportName: 'blockConveyorScene',
  },
  'gk-em-particle-magnetic-boundary': {
    file: path.resolve(repoRoot, 'apps/web/src/v5-scene/scenes/MagneticBoundaryDynamicCircleScene.tsx'),
    exportName: 'magneticBoundaryDynamicCircleScene',
  },
};

function v5TargetScenePlugin(sceneSpec) {
  const virtualId = 'virtual:physforge-target-v5-scene';
  const resolvedId = '\0' + virtualId;
  return {
    name: 'physforge-v5-target-scene',
    resolveId(id) {
      if (id === virtualId) return resolvedId;
      return null;
    },
    load(id) {
      if (id !== resolvedId) return null;
      if (!sceneSpec) return 'export default undefined;\n';
      const normalized = sceneSpec.file.replace(/\\/g, '/');
      return `import { ${sceneSpec.exportName} } from ${JSON.stringify(normalized)};\nexport default ${sceneSpec.exportName};\n`;
    },
  };
}

const KNOWN_MODELS = (() => {
  const simsRoot = path.resolve(repoRoot, 'simulations');
  const dirIds = fs
    .readdirSync(simsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(simsRoot, d.name, 'plugin.ts')))
    .map((d) => d.name);
  const canonicalAliases = Object.keys(MODEL_ALIAS_TO_DIR);
  return Array.from(new Set([...dirIds, ...canonicalAliases])).sort();
})();

function isSameModelGroup(a, b) {
  if (a === b) return true;
  const da = MODEL_ALIAS_TO_DIR[a] ?? a;
  const db = MODEL_ALIAS_TO_DIR[b] ?? b;
  return da === db;
}

async function main() {
  const parsedArgs = parseCliArgs(process.argv.slice(2));
  let model = parsedArgs.model;
  const preset = parsedArgs.preset;
  const out = parsedArgs.out;

  let presetData = null;
  if (parsedArgs.presetFile) {
    const candCwd = path.resolve(process.cwd(), parsedArgs.presetFile);
    const candRoot = path.resolve(repoRoot, parsedArgs.presetFile);
    const absPresetPath = fs.existsSync(candCwd) ? candCwd : candRoot;
    if (!fs.existsSync(absPresetPath)) {
      throw new Error(`Preset JSON file not found: ${candCwd} (also checked ${candRoot})`);
    }
    const rawJson = JSON.parse(fs.readFileSync(absPresetPath, 'utf8'));
    if (typeof rawJson.modelId === 'string' && rawJson.modelId.trim()) {
      model = rawJson.modelId;
    }
    if (rawJson.preset && typeof rawJson.preset === 'object') {
      presetData = {
        presetId: rawJson.preset.id,
        name: rawJson.preset.name,
        params: rawJson.preset.params,
        visibleLayers: rawJson.preset.visibleLayers
      };
    } else if (rawJson.params && typeof rawJson.params === 'object') {
      presetData = {
        presetId: rawJson.presetId,
        name: rawJson.title,
        params: rawJson.params,
        visibleLayers: rawJson.visibleLayers
      };
    } else {
      throw new Error(`Invalid preset file format in ${absPresetPath}`);
    }
  }

  const pluginDirName = MODEL_ALIAS_TO_DIR[model] ?? model;
  const v5SceneSpec = V5_SVG_SCENE_MAP[pluginDirName] ?? null;
  const pluginEntry = path.resolve(repoRoot, 'simulations', pluginDirName, 'plugin.ts');
  if (!fs.existsSync(pluginEntry)) {
    throw new Error(`Target simulation plugin not found: ${pluginEntry}`);
  }

  const tempOutDir = path.resolve(__dirname, '.tmp-build', pluginDirName);
  fs.rmSync(tempOutDir, { recursive: true, force: true });
  const capturedModuleIds = [];

  await build({
    root: __dirname,
    configFile: false,
    logLevel: 'warn',
    plugins: [
      v5TargetScenePlugin(v5SceneSpec),
      ...wavePupilProjectionPlugin(pluginDirName),
      ...licensedPupilProjectionPlugin(pluginDirName,preset,Boolean(presetData)),
      ...(pluginDirName === "mech-free-sandbox" ? [b4CompressionPlugin()] : []),
      react(),
      tailwindcss(),
      {
        name: 'physforge-module-graph-and-leak-gate',
        generateBundle(_options, bundle) {
          for (const item of Object.values(bundle)) {
            if (item && item.type === 'chunk' && item.modules) {
              capturedModuleIds.push(...Object.keys(item.modules));
            }
          }
        },
        renderChunk(_code, chunk) {
          const leaked = Object.keys(chunk.modules).filter(id =>
            id.replace(/\\/g, '/').includes('/node_modules/three/')
          );
          if (leaked.length) this.error('Singlefile bundle contains Three.js modules: ' + leaked.join(', '));
          return null;
        }
      },
      viteSingleFile({ removeViteModuleLoader: false })
    ],
    resolve: {
      alias: {
        '@physforge/target-plugin': pluginDirName === 'em-3d-magnetic-fields'
          ? path.resolve(repoRoot, 'simulations', pluginDirName, 'sideLesson.ts')
          : pluginEntry
      }
    },
    define: {
      __PF_IS_V5_SVG__: JSON.stringify(Boolean(v5SceneSpec)),
      __PF_NATIVE_FAMILY__: JSON.stringify(nativeFamily(pluginDirName)),
      // Only these engines use verified seconds-based channels in the interval tool.
      __PF_INTERVAL_LENS__: JSON.stringify(["em-induction-double-rod","mech-shm-resonance","mech-kinematics-chase","mech-block-conveyor","mech-conical-turntable","mech-spring-separation","mech-vertical-circular","comp-rigid-rolling-slip","em-ac-generator-rms","em-lc-rlc-oscillation","em-wireframe-rotation","wave-vibration-coupling"].includes(pluginDirName)),
      __INITIAL_PRESET_ID__: JSON.stringify(preset),
      __INITIAL_PRESET_DATA__: JSON.stringify(presetData),
      // Do not add E02 host measurement code to unrelated offline HTMLs, especially B4's capped outputs.
      __PHYSFORGE_E02_OWNER_VIEWPORT__: JSON.stringify(pluginDirName === 'em-capacitor-millikan')
    },
    build: {
      outDir: tempOutDir,
      emptyOutDir: true,
      assetsInlineLimit: 100 * 1024 * 1024,
      cssCodeSplit: false
    }
  });

  const builtHtmlPath = path.join(tempOutDir, 'index.html');
  if (!fs.existsSync(builtHtmlPath)) {
    throw new Error(`Expected singlefile output missing at ${builtHtmlPath}`);
  }

  let builtHtml = fs.readFileSync(builtHtmlPath, 'utf8');
  // Native 1024×571 pupil plots were only 220px high; their real labels hit
  // each other despite smoke tests passing. The scope stays uncut and reachable
  // by scrolling this pane; no stored curve, physics sample or editor is hidden.
  // Model-scoped final HTML: B4 and all unaffected distributions stay byte exact.
  if (['builder-custom-ode-lab','comp-rigid-rolling-slip','comp-chaos-normal-coriolis','thermo-cycles-kinetic-md','exp-electrical-error-lab'].includes(pluginDirName)) {
    const scope = 'main>section:has(>div:not([hidden]) [data-testid=sf-uplot])';
    const rule = '@media(min-width:900px) and (max-height:800px){'+scope+'{min-height:0;overflow-y:auto}'+scope+'>div:first-child{flex-shrink:0;min-height:min(100%,430px)}}';
    const head = /<\/head>(?=\s*<body\b)/i;
    if (!head.test(builtHtml)) throw new Error('Missing standalone document head/body boundary');
    builtHtml = builtHtml.replace(head, '<style data-pupil-readable-plot>'+rule+'</style></head>');
  }
  let html = pluginDirName === 'mech-free-sandbox'
    ? assertB4StandaloneHanHtmlLimit(finalizeB4Html(embedB4StandaloneHan(builtHtml))) : builtHtml;
  if (v5SceneSpec) {
    // Keep 100% lossless KaTeX WOFF2 fonts inline while dropping duplicate woff/ttf fallbacks
    // so V5 declarative SVG slices stay comfortably under the 1.8 MB offline PPT budget.
    html = html.replace(/@font-face\{[^}]*\}/g, (face) => {
      if (!face.includes('font-family:KaTeX_') || !face.includes('data:font/woff2;base64,')) return face;
      const woff2 = face.match(/url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\)\s*format\(["']woff2["']\)/);
      if (!woff2) return face;
      return face.replace(/src:url\([\s\S]*?(?=;font-|\})/, `src:${woff2[0]}`);
    });
  }
  const distDir = path.resolve(__dirname, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const finalOutPath = out
    ? path.isAbsolute(out)
      ? out
      : out.replace(/\\/g, '/').startsWith('apps/singlefile-exporter/')
        ? path.resolve(repoRoot, out)
        : path.resolve(process.cwd(), out)
    : path.join(distDir, `${model}.html`);
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  // 严格安全与轻量化自检
  const leakedExternalCdn = /(https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|esm\.sh))/i.test(html);
  if (leakedExternalCdn) {
    throw new Error(`Singlefile bundle ${finalOutPath} contains disallowed external CDN references!`);
  }
  const otherModels = KNOWN_MODELS.filter((m) => !isSameModelGroup(m, model) && html.includes(m));
  if (otherModels.length > 0) {
    throw new Error(
      `Singlefile bundle ${finalOutPath} leaked unrelated simulation models: ${otherModels.join(', ')}`
    );
  }
  if (html.includes('EXCALIDRAW_ASSET_PATH') || html.includes('@excalidraw/excalidraw')) {
    throw new Error(`Singlefile bundle ${finalOutPath} must not include Excalidraw!`);
  }
  if (!isSameModelGroup(model, 'mech-free-sandbox') && html.includes('rapier_wasm2d')) {
    throw new Error(`Singlefile bundle ${finalOutPath} must not include Rapier2D WASM!`);
  }
  if (html.includes('papaparse') || html.includes('PapaParse')) {
    throw new Error(`Singlefile bundle ${finalOutPath} must not include papaparse!`);
  }
  if (html.includes('fflate') && html.includes('physforge-workspace-vault')) {
    throw new Error(`Singlefile bundle ${finalOutPath} must not include workspace-vault/fflate!`);
  }
  if (html.includes('OrbitControls') || html.includes('THREE.WebGLRenderer')) {
    throw new Error(`Singlefile bundle ${finalOutPath} must not include Three.js!`);
  }
  if (model !== 'builder-custom-ode-lab' && html.includes('mathjs')) {
    throw new Error(`Singlefile bundle ${finalOutPath} must not include mathjs!`);
  }

  const bytes = Buffer.byteLength(html, 'utf8');
  const budget = budgetForModel(model);
  const graphReport = analyzeModuleGraph({
    modelId: model,
    moduleIds: capturedModuleIds,
    bytes,
    budget,
    aliasToDir: MODEL_ALIAS_TO_DIR,
  });
  if (graphReport.leaks.length > 0) {
    throw new Error(
      `Singlefile module-graph gate failed for "${model}": ${graphReport.leaks.join(', ')} (moduleCount=${graphReport.moduleCount}, simDirs=${graphReport.simDirs.join(',')})`
    );
  }
  if (v5SceneSpec && bytes >= 1_800_000) {
    throw new Error(`V6 SVG singlefile exceeds 1.8 MB: ${finalOutPath} (${bytes} bytes)`);
  }
  if (bytes >= 2_500_000) {
    throw new Error(`Singlefile exceeds 2.5 MB: ${finalOutPath} (${bytes} bytes)`);
  }
  // Publish only after every isolation and size gate succeeds; a rejected build must not overwrite a previous valid export.
  fs.mkdirSync(path.dirname(finalOutPath), { recursive: true });
  fs.writeFileSync(finalOutPath, html, 'utf8');
  if (parsedArgs.moduleGraphOut) {
    const graphOutPath = path.isAbsolute(parsedArgs.moduleGraphOut)
      ? parsedArgs.moduleGraphOut
      : path.resolve(process.cwd(), parsedArgs.moduleGraphOut);
    fs.mkdirSync(path.dirname(graphOutPath), { recursive: true });
    fs.writeFileSync(graphOutPath, JSON.stringify({ ...graphReport, outPath: finalOutPath }, null, 2) + '\n', 'utf8');
  }
  const sizeKb = (bytes / 1024).toFixed(1);
  console.log(`Exported singlefile HTML for "${model}" -> ${finalOutPath} (${sizeKb} KB, modules=${graphReport.moduleCount})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
