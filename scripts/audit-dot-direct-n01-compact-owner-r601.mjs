import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {launchBrowser, startDistServer, selectPreset} from './visual-audit.mjs';

const model = 'modern-photoelectric-compton';
const fixtures = [
  {preset:'photoelectric-sodium-violet', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal','n01-photo-reference':'refIntensityRel'}},
  {preset:'photoelectric-red-below-cutoff', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal'}},
  {preset:'photoelectric-shutter-closed', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal','n01-photo-reference':'refIntensityRel'}},
  {preset:'photoelectric-same-frequency-bright', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal','n01-photo-reference':'refIntensityRel'}}
];
const source = process.env.GITHUB_SHA;
assert.match(source ?? '', /^[a-f0-9]{40}$/);
const width = 390, height = 844;
const out = path.resolve('artifacts/dot-direct-n01-compact-owner');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  source, status:'HOLD',
  scope:'Compact 390x844 object-local owner reachability only. Four previously paired visible-light photoelectric classroom stocks; no physics replay or parameter edits. No non-visible presets are selected, rendered, or tested.',
  viewport:{width,height,deviceScaleFactor:2},
  exports:[], rows:[], errors:[], external:[]
};
fs.mkdirSync(out,{recursive:true});
const invariants = state => Object.fromEntries([
  'outerTime','mode','wavelengthNm','currentMa','cathodeMetal','intensityRel',
  'photonEnergyEv','maxKineticEv','stoppingVoltageV','refWavelengthNm','refIntensityRel'
].map(key => [key,state[key]]));

async function main() {
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const fixture of fixtures) {
      const html = path.join(out, fixture.preset + '.html');
      const generated = spawnSync(process.execPath, [
        'apps/singlefile-exporter/export.mjs','--model',model,'--preset',fixture.preset,'--out',html
      ], {encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
      assert.ok(!generated.error && generated.status === 0,
        String(generated.error || generated.stderr || generated.stdout).slice(-2400));
      const htmlBytes = fs.readFileSync(html);
      assert.ok(htmlBytes.length <= 2500000, 'safe visible-light standalone HTML size ' + htmlBytes.length);
      report.exports.push({file:path.basename(html),bytes:htmlBytes.length,sha256:sha256(htmlBytes)});

      for (const offline of [false,true]) {
        const host = offline ? 'file' : 'web';
        const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
        const row = {preset:fixture.preset,host,width,height,status:'HOLD',groups:{},errors:[],screenshots:[]};
        report.rows.push(row);
        const context = await browser.newContext({
          viewport:offline?{width,height}:{width:1440,height:900},deviceScaleFactor:2,locale:'zh-CN',
          offline,serviceWorkers:'block'
        });
        const page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', error => row.errors.push(error.message));
        page.on('request', request => {
          if (/^https?:/.test(request.url()) && (offline || !request.url().startsWith(site.origin + '/')))
            row.errors.push(request.url());
        });
        const capture = async tag => {
          const file = fixture.preset + '-' + host + '-' + tag + '.png';
          const bytes = await page.screenshot({path:path.join(out,file)});
          row.screenshots.push({file,bytes:bytes.length,sha256:sha256(bytes)});
        };
        try {
          await page.goto(offline ? pathToFileURL(html).href : site.origin + '/PhysForge/?model=' + model + '&preset=' + fixture.preset);
          if (!offline) {
            await page.waitForFunction(id => document.querySelector('[data-testid=app-shell]')?.dataset.modelId === id, model);
            await page.locator('[data-testid="preset-select"] option[value="'+fixture.preset+'"]').waitFor({state:'attached'});
            await selectPreset(page,fixture.preset,true);
            await page.setViewportSize({width,height});
            const close=page.getByTestId('btn-close-parameter-panel');
            if(await close.isVisible())await close.click();
            await close.waitFor({state:'hidden'});
          }
          const canvas = page.getByTestId(canvasId);
          const read = () => canvas.evaluate(element => JSON.parse(element.dataset.quantumRendered || 'null'));
          await page.waitForFunction(({id}) => {
            const state = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.quantumRendered || 'null');
            return state?.mode === 'photoelectric' && state.outerTime === 0 &&
              state.wavelengthNm >= 380 && state.wavelengthNm <= 780;
          },{id:canvasId});
          const before = await read();
          assert.ok(before.wavelengthNm >= 380 && before.wavelengthNm <= 780,'visible wavelength only');
          assert.equal(await page.getByTestId('direct-scalar-n01-compton-input').count(),0,
            'no non-visible-mode direct control is mounted in this visible-light case');

          if (offline) {
            const bigScreen = page.getByRole('button',{name:'大屏模式',exact:true});
            await bigScreen.click();
            await page.waitForFunction(() => document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
          } else {
            await page.getByTestId('btn-fullscreen-speech').click();
            await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
            await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.dataset.appMode === 'stage');
          }

          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
          });
          const canvasBox = await canvas.boundingBox();
          assert.ok(canvasBox && canvasBox.width > 200 && canvasBox.height > 250,
            'compact presentation contains a genuinely visible physics canvas: ' + JSON.stringify(canvasBox));
          assert.ok(canvasBox.x >= 0 && canvasBox.y >= 0 &&
            canvasBox.x + canvasBox.width <= width + 1 && canvasBox.y + canvasBox.height <= height + 1,
            'canvas fits compact viewport: ' + JSON.stringify(canvasBox));

          for (const [groupId, inputKey] of Object.entries(fixture.groups)) {
            const testId = 'direct-scalar-' + groupId;
            const group = page.getByTestId(testId);
            await group.waitFor({state:'visible'});
            const box = await group.boundingBox();
            assert.ok(box && box.x >= 0 && box.y >= 0 &&
              box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
              testId + ' compact owner must remain on-screen: ' + JSON.stringify(box));
            const actualHit = await page.evaluate(({x,y}) =>
              document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),
              {x:box.x + box.width/2,y:box.y + box.height/2});
            assert.equal(actualHit,testId,'actual center hit must reach the visible physical owner');

            await group.click();
            const field = page.getByTestId('direct-scalar-value-' + inputKey);
            await field.waitFor({state:'visible'});
            const value = await field.inputValue();
            assert.ok(value.trim() !== '',inputKey + ' native value must be readable');
            if (inputKey === 'cathodeMetal') assert.equal(value,before.cathodeMetal);
            else assert.ok(Number.isFinite(Number(value)),inputKey + ' must expose a finite native physical value');
            const fieldBox = await field.boundingBox();
            assert.ok(fieldBox && fieldBox.x >= 0 && fieldBox.y >= 0 &&
              fieldBox.x + fieldBox.width <= width + 1 && fieldBox.y + fieldBox.height <= height + 1,
              inputKey + ' native editor must fit compact viewport: ' + JSON.stringify(fieldBox));
            row.groups[groupId] = {box,value,inputKey,fieldBox};
            await field.press('Escape');
            await field.waitFor({state:'hidden'});
            assert.deepEqual(invariants(await read()),invariants(before),
              'opening/closing an owner-local editor is read-only');
          }

          await capture('stage-owner');
          if (offline) {
            await page.getByRole('button',{name:'大屏模式',exact:true}).click();
            await page.waitForFunction(() => !document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
          } else {
            await page.getByTestId('btn-exit-fullscreen-speech').click();
            await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.dataset.appMode === 'studio');
          }
          assert.deepEqual(invariants(await read()),invariants(before),'presentation exit preserves authored physical state');
          assert.deepEqual(row.errors,[]);
          row.status = 'PASS_SCOPED';
        } catch (error) {
          row.error = String(error.stack ?? error);
          await capture('HOLD').catch(() => {});
        } finally {
          await context.close();
          report.errors.push(...row.errors.map(message => ({host,preset:fixture.preset,message})));
          fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2) + '\n');
        }
      }
    }
    if (report.rows.length === 8 && report.rows.every(row => row.status === 'PASS_SCOPED') &&
        report.errors.length === 0) report.status = 'PASS_SCOPED';
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2) + '\n');
  } finally {
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
  console.log(JSON.stringify(report.rows.map(({preset,host,status,error})=>({preset,host,status,error}))));
  if (report.status !== 'PASS_SCOPED') process.exitCode = 1;
}
main().catch(error => {console.error(error);process.exitCode = 1;});
