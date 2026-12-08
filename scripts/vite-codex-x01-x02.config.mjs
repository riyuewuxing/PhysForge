import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeConfig } from 'vite';
import baseConfig from '../apps/web/vite.config.ts';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');
const webRoot = path.join(repoRoot, 'apps/web');
const simulationsRoot = path.join(repoRoot, 'simulations');
const virtualPrefix = '\0physforge-codex-x01-x02:';
const initialPluginId = `${virtualPrefix}initial-plugin`;
const specialInitialImport = '@physforge/simulations/em-induction-double-rod';
const importedNames = new Map();

function sourceFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (entry.isFile() && /\.(?:ts|tsx|js|jsx)$/.test(entry.name) && !/\.(?:test|spec)\./.test(entry.name)) files.push(full);
  }
  return files;
}

function importedBindings(clause) {
  const names = new Set();
  const trimmed = clause.trim();
  const braces = trimmed.match(/\{([\s\S]*?)\}/)?.[1];
  if (braces !== undefined) {
    for (const part of braces.split(',')) {
      const item = part.trim().replace(/^type\s+/, '');
      if (!item) continue;
      const imported = item.split(/\s+as\s+/)[0].trim();
      if (/^[A-Za-z_$][\w$]*$/.test(imported) && imported !== 'type') names.add(imported);
    }
  }
  if (/^[A-Za-z_$][\w$]*\s*,/.test(trimmed) || (/^[A-Za-z_$][\w$]*$/.test(trimmed) && !trimmed.startsWith('type '))) {
    const first = trimmed.split(/[,{\s]/)[0];
    if (first && first !== 'type') names.add('default');
  }
  if (/\*\s+as\s+[A-Za-z_$][\w$]*/.test(trimmed)) names.add('*');
  return names;
}

function addBindings(key, clause) {
  const names = importedNames.get(key) ?? new Set();
  for (const name of importedBindings(clause)) names.add(name);
  importedNames.set(key, names);
}

for (const file of sourceFiles(path.join(webRoot, 'src'))) {
  const code = fs.readFileSync(file, 'utf8');
  const importPattern = /\bimport\s+(?!\s*\()([\s\S]*?)\s+from\s+(['"])([^'"]+)\2\s*;?/g;
  for (const match of code.matchAll(importPattern)) {
    const [, clause, , specifier] = match;
    const key = specifier.startsWith('.') ? path.resolve(path.dirname(file), specifier) : specifier;
    addBindings(key, clause);
  }
}

function isTargetSimulationPath(filePath) {
  const rel = path.relative(simulationsRoot, filePath).replaceAll(path.sep, '/');
  return rel.startsWith('exp-mechanics-error-lab/') || rel.startsWith('exp-electrical-error-lab/');
}

function missingSimulationKey(source, importer) {
  if (source === specialInitialImport) return source;
  if (source === '@physforge/simulations/catalog' || source === '@physforge/simulations/registry') return null;
  if (source.startsWith('@physforge/simulations/')) {
    if (source.includes('stse-em-launch-regen-brake')) return null;
    if (source.includes('exp-mechanics-error-lab') || source.includes('exp-electrical-error-lab')) return null;
    return source;
  }
  if (!importer || !source.startsWith('.')) return null;
  const absolute = path.resolve(path.dirname(importer.split('?')[0]), source);
  const relative = path.relative(simulationsRoot, absolute);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  if (isTargetSimulationPath(absolute)) return null;
  if (relative.includes('stse-em-launch-regen-brake')) return null;
  return absolute;
}

const isolatedImportPlugin = {
  name: 'physforge-codex-x01-x02-runner-only-module-stubs',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === specialInitialImport) return initialPluginId;
    const key = missingSimulationKey(source, importer);
    if (!key) return null;
    return `${virtualPrefix}${encodeURIComponent(key)}`;
  },
  load(id) {
    if (id === initialPluginId) {
      return `export { expMechanicsErrorLabPlugin as emInductionDoubleRodPlugin } from '@physforge/simulations/exp-mechanics-error-lab';`;
    }
    if (!id.startsWith(virtualPrefix)) return null;
    const key = decodeURIComponent(id.slice(virtualPrefix.length));
    const names = importedNames.get(key) ?? new Set();
    const named = [...names].filter(name => name !== 'default' && name !== '*');
    const declarations = named.map(name => `export const ${name} = undefined;`).join('\n');
    const defaultExport = names.has('default') ? '\nexport default undefined;' : '';
    return `${declarations}${defaultExport}\n`;
  }
};

export default mergeConfig(baseConfig, {
  root: webRoot,
  plugins: [isolatedImportPlugin]
});
