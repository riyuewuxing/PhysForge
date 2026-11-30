import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const canonicalScriptDirectory = path.join(repositoryRoot, 'scripts');
const canonicalScriptPath = path.join(canonicalScriptDirectory, 'visual-audit.mjs');
const allowedOutputRoot = path.join(repositoryRoot, 'artifacts', 'local-delivery', 'L1');
const requestedOutput = process.env.PHYSFORGE_VISUAL_OUTPUT ?? 'artifacts/local-delivery/L1';
const outputDirectory = path.resolve(repositoryRoot, requestedOutput);
const outputRelative = path.relative(allowedOutputRoot, outputDirectory);

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

if (!isWithin(allowedOutputRoot, outputDirectory) || outputDirectory === allowedOutputRoot) {
  throw new Error(`Visual audit output must be a per-candidate child of ${allowedOutputRoot}`);
}

const phase = process.env.PHYSFORGE_VISUAL_PHASE ?? 'online';
const focus = process.env.PHYSFORGE_VISUAL_FOCUS ?? '';
const source = fs.readFileSync(canonicalScriptPath, 'utf8');
const scriptDirectoryDeclaration = 'const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));';
const outputDirectoryDeclaration = "const OUT_DIR = path.resolve(SCRIPT_DIR, '../artifacts/ui-audit');";
if (source.split(scriptDirectoryDeclaration).length !== 2 || source.split(outputDirectoryDeclaration).length !== 2) {
  throw new Error('The visual audit path declarations changed; update this wrapper after review.');
}

fs.mkdirSync(outputDirectory, { recursive: true });
if (fs.readdirSync(outputDirectory).length !== 0) {
  throw new Error(`Refusing to overwrite non-empty evidence directory: ${outputDirectory}`);
}

const scriptHash = (value) => createHash('sha256').update(value).digest('hex');
const originalScriptSha256 = scriptHash(source);
let isolatedSource = source
  .replace(scriptDirectoryDeclaration, `const SCRIPT_DIR = ${JSON.stringify(canonicalScriptDirectory)};`)
  .replace(outputDirectoryDeclaration, `const OUT_DIR = ${JSON.stringify(outputDirectory)};`);
let focusExtension = null;
if (['B1', 'E02'].includes(focus)) {
  const allowedFocus = "if(focus&&!['F10','F11','F12','P0','FORMULA','V4VISUAL'].includes(focus))throw Error('Unknown visual focus '+focus);";
  const f12Branch = "    if(focus==='F12'){";
  const b1FocusBranch = `    if(focus==='B1'){
      if(phase==='offline')throw Error('B1 focus requires online local-browser scenarios');
      const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,serviceWorkers:'block'});
      const page=await context.newPage();
      page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
      page.on('pageerror',e=>pageErrors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)failedResponses.push(r.status()+' '+r.url());});
      page.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(origin))externalRequests.push(r.url());});
      try{
        const b1PhysicsReport=await auditB1Physics(page,origin,name=>page.screenshot({path:path.join(OUT_DIR,'V3_'+name+'.png')}));
        if(consoleErrors.length||pageErrors.length||failedResponses.length||externalRequests.length)throw Error('B1 browser errors '+JSON.stringify({consoleErrors,pageErrors,failedResponses,externalRequests}));
        const result={phase:'online',focus:'B1',browserVersion:browser.version(),b1PhysicsReport,consoleErrors,pageErrors,failedResponses,externalRequests};
        fs.writeFileSync(path.join(OUT_DIR,'summary-b1-focus.json'),JSON.stringify(result,null,2));
        console.log(JSON.stringify(result,null,2));
        console.log('VISUAL_B1_FOCUS: PASS');
      }finally{await context.close();}
      return;
    }
`;
  const e02FocusBranch = `    if(focus==='E02'){
      if(phase==='offline')throw Error('E02 focus requires online local-browser scenarios');
      const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,serviceWorkers:'block'});
      const page=await context.newPage();
      page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
      page.on('pageerror',e=>pageErrors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)failedResponses.push(r.status()+' '+r.url());});
      page.on('request',r=>{if(/^https?:/i.test(r.url())&&!r.url().startsWith(origin))externalRequests.push(r.url());});
      try{
        const e02Report=await auditE02Capacitor(page,origin);
        await selectPreset(page,'millikan-oil-drop-balance',true);
        await page.setViewportSize({width:1024,height:768});
        await page.waitForTimeout(250);
        if(await page.evaluate(()=>document.documentElement.getAttribute('data-theme'))!=='projector'){
          if(!await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
          await page.getByTestId('btn-theme').click();
          await page.waitForFunction(()=>document.documentElement.getAttribute('data-theme')==='projector');
          if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
        }
        const oilDropPanel=await auditDensePanelReachability(page,'capacitor-readouts','data-capacitor-rendered','V3_E02_oil_projector');
        const measureFormulaWidths=()=>page.evaluate(()=>Array.from(document.querySelectorAll('[data-testid="formula-card"] [data-formula-id]')).flatMap(formula=>Array.from(formula.querySelectorAll(':scope > .overflow-x-auto')).map(row=>({
          id:formula.getAttribute('data-formula-id'),clientWidth:row.clientWidth,scrollWidth:row.scrollWidth
        }))));
        const symbolicWidths=await measureFormulaWidths();
        const symbolicOverflow=symbolicWidths.filter(row=>row.scrollWidth>row.clientWidth+1);
        if(symbolicOverflow.length)throw Error('E02 projector symbolic formula overflow '+JSON.stringify(symbolicOverflow));
        await page.getByTestId('btn-toggle-formula-values').click();
        await page.waitForFunction(()=>document.querySelector('[data-testid="btn-toggle-formula-values"]')?.getAttribute('aria-pressed')==='true');
        const oilDropNumericPanel=await auditDensePanelReachability(page,'capacitor-readouts','data-capacitor-rendered','V3_E02_oil_projector_numeric');
        const numericWidths=await measureFormulaWidths();
        const numericOverflow=numericWidths.filter(row=>row.scrollWidth>row.clientWidth+1);
        if(numericOverflow.length)throw Error('E02 projector numeric formula overflow '+JSON.stringify(numericOverflow));
        if(consoleErrors.length||pageErrors.length||failedResponses.length||externalRequests.length)throw Error('E02 browser errors '+JSON.stringify({consoleErrors,pageErrors,failedResponses,externalRequests}));
        const result={phase:'online',focus:'E02',browserVersion:browser.version(),e02Report,oilDropPanel,oilDropNumericPanel,symbolicWidths,numericWidths,consoleErrors,pageErrors,failedResponses,externalRequests};
        fs.writeFileSync(path.join(OUT_DIR,'summary-e02-focus.json'),JSON.stringify(result,null,2));
        console.log(JSON.stringify(result,null,2));
        console.log('VISUAL_E02_FOCUS: PASS');
      }finally{await context.close();}
      return;
    }
`;
  if (isolatedSource.split(allowedFocus).length !== 2 || isolatedSource.split(f12Branch).length !== 2) {
    throw new Error('The visual focus dispatch changed; update the isolated model entry point after review.');
  }
  isolatedSource = isolatedSource
    .replace(allowedFocus, "if(focus&&!['F10','F11','F12','P0','FORMULA','V4VISUAL','B1','E02'].includes(focus))throw Error('Unknown visual focus '+focus);")
    .replace(f12Branch, `${b1FocusBranch}${e02FocusBranch}${f12Branch}`);
  focusExtension = `isolated ${focus} entry point invoking the canonical ${focus === 'B1' ? 'auditB1Physics' : 'auditE02Capacitor'} helper`;
}
const isolatedScriptSha256 = scriptHash(isolatedSource);
const temporaryDirectory = fs.mkdtempSync(path.join(scriptDirectory, '.parallel-luna-visual-audit-'));
const temporaryScript = path.join(temporaryDirectory, 'visual-audit.mjs');
const startedAt = new Date().toISOString();
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repositoryRoot, encoding: 'utf8' }).trim();

try {
  fs.writeFileSync(temporaryScript, isolatedSource, 'utf8');
  console.log(JSON.stringify({
    head,
    phase,
    output: path.relative(repositoryRoot, outputDirectory).replaceAll('\\', '/'),
    sourceScript: 'scripts/visual-audit.mjs',
    originalScriptSha256,
    isolatedScriptSha256,
    focusExtension,
    headful: process.env.PHYSFORGE_VISUAL_HEADFUL === '1',
    startedAt
  }, null, 2));

  const child = spawnSync(process.execPath, [temporaryScript], {
    cwd: repositoryRoot,
    env: process.env,
    stdio: 'inherit'
  });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exitCode = child.status ?? 1;

  const outputs = [];
  const visit = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (entry.isFile()) {
        const bytes = fs.readFileSync(fullPath);
        outputs.push({
          path: path.relative(outputDirectory, fullPath).replaceAll('\\', '/'),
          bytes: bytes.length,
          sha256: scriptHash(bytes)
        });
      }
    }
  };
  visit(outputDirectory);
  const manifest = {
    sourceHead: head,
    phase,
    browser: 'Playwright Chromium launcher from scripts/visual-audit.mjs',
    host: { platform: process.platform, release: os.release(), arch: process.arch, node: process.version },
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    headful: process.env.PHYSFORGE_VISUAL_HEADFUL === '1',
    sourceScript: 'scripts/visual-audit.mjs',
    originalScriptSha256,
    isolatedScriptSha256,
    focusExtension,
    startedAt,
    completedAt: new Date().toISOString(),
    exitCode: process.exitCode ?? 0,
    outputs
  };
  fs.writeFileSync(path.join(outputDirectory, 'l1-run-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({
    exitCode: manifest.exitCode,
    outputCount: outputs.length,
    screenshotCount: outputs.filter((item) => item.path.toLowerCase().endsWith('.png')).length,
    outputBytes: outputs.reduce((sum, item) => sum + item.bytes, 0),
    manifest: path.join(path.relative(repositoryRoot, outputDirectory).replaceAll('\\', '/'), 'l1-run-manifest.json')
  }, null, 2));
} finally {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}
