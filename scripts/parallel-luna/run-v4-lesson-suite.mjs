import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const outputRoot = path.join(repositoryRoot, 'artifacts', 'local-delivery', 'L1');
const requestedOutput = process.env.PHYSFORGE_LESSON_OUTPUT ?? 'artifacts/local-delivery/L1/lesson-suite';
const outputDirectory = path.resolve(repositoryRoot, requestedOutput);
const relativeOutput = path.relative(outputRoot, outputDirectory);
const withinOutputRoot = relativeOutput !== '' && relativeOutput !== '..' && !relativeOutput.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeOutput);
if (!withinOutputRoot) throw new Error(`Lesson evidence must be under ${outputRoot}`);
const browserExecutable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim() || [
  process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe')
].find(candidate => candidate && fs.existsSync(candidate));
if (!browserExecutable || !fs.existsSync(browserExecutable)) throw new Error('Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to the installed Chrome executable.');

const runs = [
  { name: 'lesson-browser', source: 'scripts/v4-lesson-browser.mjs', command: 'dev' },
  { name: 'lesson-advanced-offline', source: 'scripts/v4-lesson-advanced-offline.mjs', command: 'preview' }
];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
fs.mkdirSync(outputDirectory, { recursive: true });
if (fs.readdirSync(outputDirectory).length !== 0) throw new Error(`Refusing to overwrite ${outputDirectory}`);

const temporaryDirectory = fs.mkdtempSync(path.join(scriptDirectory, '.parallel-luna-lesson-suite-'));
const results = [];
try {
  for (const run of runs) {
    const sourcePath = path.join(repositoryRoot, run.source);
    const source = fs.readFileSync(sourcePath, 'utf8');
    const sourceSha256 = hash(source);
    const pnpmInvocation = run.command === 'dev'
      ? "spawn('pnpm', ['--filter', '@physforge/web', 'dev',"
      : "spawn('pnpm',['--filter','@physforge/web','preview',";
    const localViteInvocation = run.command === 'dev'
      ? "spawn(process.execPath, [process.cwd() + '/apps/web/node_modules/vite/bin/vite.js', 'dev',"
      : "spawn(process.execPath,[process.cwd()+'/apps/web/node_modules/vite/bin/vite.js','preview',";
    const artifactsDeclaration = run.command === 'dev'
      ? "const artifacts = 'artifacts/lesson-impact';"
      : "const artifacts='artifacts/lesson-impact';";
    const browserLaunch = run.command === 'dev' ? 'chromium.launch({ headless: true })' : 'chromium.launch({headless:true})';
    const localBrowserLaunch = `chromium.launch({ headless: true, executablePath: ${JSON.stringify(browserExecutable)} })`;
    const isolatedArtifacts = path.relative(repositoryRoot, path.join(outputDirectory, run.name)).replaceAll('\\', '/');
    if (source.split(pnpmInvocation).length !== 2 || source.split(artifactsDeclaration).length !== 2 || source.split(browserLaunch).length !== 2) {
      throw new Error(`Expected one package-manager call, output declaration, and browser launch in ${run.source}`);
    }
    let isolatedSource = source
      .replace(pnpmInvocation, localViteInvocation)
      .replace(artifactsDeclaration, `const artifacts = ${JSON.stringify(isolatedArtifacts)};`)
      .replace(browserLaunch, localBrowserLaunch);
    const spawnOptions = run.command === 'dev'
      ? "{ stdio: 'inherit', detached: process.platform !== 'win32' }"
      : "{stdio:'inherit',detached:process.platform!=='win32',env:";
    const localSpawnOptions = run.command === 'dev'
      ? "{ cwd: process.cwd() + '/apps/web', stdio: 'inherit', detached: process.platform !== 'win32' }"
      : "{cwd:process.cwd()+'/apps/web',stdio:'inherit',detached:process.platform!=='win32',env:";
    if (isolatedSource.split(spawnOptions).length !== 2) throw new Error(`Expected one Vite spawn-options object in ${run.source}`);
    isolatedSource = isolatedSource.replace(spawnOptions, localSpawnOptions);
    const isolatedPath = path.join(temporaryDirectory, `${run.name}.mjs`);
    fs.writeFileSync(isolatedPath, isolatedSource, 'utf8');
    const startedAt = new Date().toISOString();
    console.log(JSON.stringify({ run: run.name, source: run.source, sourceSha256, command: `node apps/web/node_modules/vite/bin/vite.js ${run.command}`, browserExecutable, startedAt }));
    const child = spawnSync(process.execPath, [isolatedPath], {
      cwd: repositoryRoot,
      env: process.env,
      stdio: 'inherit',
      timeout: 20 * 60 * 1000
    });
    const result = {
      run: run.name,
      source: run.source,
      sourceSha256,
      command: `node apps/web/node_modules/vite/bin/vite.js ${run.command}`,
      startedAt,
      completedAt: new Date().toISOString(),
      exitCode: child.status,
      signal: child.signal,
      error: child.error?.message
    };
    results.push(result);
    console.log(JSON.stringify(result));
    if (child.error || child.status !== 0) break;
  }

  const outputs = [];
  const visit = directory => {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile()) {
        const bytes = fs.readFileSync(file);
        outputs.push({ path: path.relative(outputDirectory, file).replaceAll('\\', '/'), bytes: bytes.length, sha256: hash(bytes) });
      }
    }
  };
  visit(outputDirectory);
  const manifest = {
    sourceHead: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim(),
    branch: execFileSync('git', ['branch', '--show-current'], { cwd: repositoryRoot, encoding: 'utf8' }).trim(),
    host: { platform: process.platform, release: os.release(), arch: process.arch, node: process.version },
    browser: 'Playwright Chromium launched by the repository lesson scripts',
    localPackageManagerEquivalent: 'Direct local Vite CLI; Corepack pnpm network bootstrap was unavailable.',
    browserExecutable,
    runs: results,
    outputs
  };
  fs.writeFileSync(path.join(outputDirectory, 'l1-lesson-run-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(JSON.stringify({ results, outputCount: outputs.length, screenshotCount: outputs.filter(item => item.path.toLowerCase().endsWith('.png')).length }));
  if (results.length !== runs.length || results.some(result => result.exitCode !== 0)) process.exitCode = 1;
} finally {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}
