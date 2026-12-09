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
const out = path.resolve('artifacts/dot-direct-n01-visible-residual-native-r693');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  source, status:'HOLD',
  scope:'Compact 390x844 raw graphic overlap and opened/closed owner positions on one already paired visible-light classroom stock; no physics replay or parameter edits. No non-visible presets are selected, rendered, or tested.',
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

          const rawInk = async box => canvas.evaluate((c,b) => {
            if(!b)return null;
            const g=c.getContext('2d'),r=c.getBoundingClientRect(),sx=c.width/r.width,sy=c.height/r.height;
            const l=Math.max(0,Math.ceil((b.x-r.x)*sx)),t=Math.max(0,Math.ceil((b.y-r.y)*sy));
            const u=Math.min(c.width,Math.floor((b.x+b.width-r.x)*sx)),v=Math.min(c.height,Math.floor((b.y+b.height-r.y)*sy));
            if(!g||u<=l||v<=t)return null;
            const d=g.getImageData(l,t,u-l,v-t).data;let bright=0,colored=0,max=0;
            for(let i=0;i<d.length;i+=4){if(d[i+3]<32)continue;const hi=Math.max(d[i],d[i+1],d[i+2]),lo=Math.min(d[i],d[i+1],d[i+2]);max=Math.max(max,hi);if(hi>=70)bright++;if(hi>=46&&hi-lo>=26)colored++;}
            return {sampleCount:(u-l)*(v-t), bright,colored,max, bounds:{l,t,u,v}};
          },box);

          const residualGroups=Object.entries(fixture.groups).filter(([g])=>
            (!offline||g!=='n01-photo-cathode')&&
            (fixture.preset!=='photoelectric-same-frequency-bright'||g==='n01-photo-reference'));
          assert.ok(residualGroups.length,'empty residual group');
          for (const [groupId, inputKey] of residualGroups) {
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

            const rawClosed=await rawInk(box);
            await group.click();
            const field = page.getByTestId('direct-scalar-value-' + inputKey);
            await field.waitFor({state:'visible'});
            const value = await field.inputValue();
            assert.ok(value.trim() !== '',inputKey + ' native value must be readable');
            if (inputKey === 'cathodeMetal') assert.equal(value,before.cathodeMetal);
            else assert.ok(Number.isFinite(Number(value)),inputKey + ' must expose a finite native physical value');
            await field.scrollIntoViewIfNeeded();
            const fieldBox = await field.boundingBox();
            assert.ok(fieldBox && fieldBox.x >= 0 && fieldBox.y >= 0 &&
              fieldBox.x + fieldBox.width <= width + 1 && fieldBox.y + fieldBox.height <= height + 1,
              inputKey + ' native editor must fit compact viewport: ' + JSON.stringify(fieldBox));
            const id=await group.getAttribute('aria-controls');
            const popup=page.locator('[id='+JSON.stringify(id)+']');
            const popupBox=await popup.boundingBox();
            const rawEditor=await rawInk(popupBox);
            const nativeFieldHit=await field.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el});
            assert.ok(nativeFieldHit,inputKey+' actual field hidden after scrolling');
            const actualFields=popup.locator('input,select');
            const fieldCount=await actualFields.count(),fullNativeLabels=[];
            for(let i=0;i<fieldCount;i++){
              const item=actualFields.nth(i);
              const metric=await item.evaluate(el=>{
                const f=el.closest('form'),label=el.labels?.[0],scroll=f?.parentElement;
                if(!f||!label||!scroll)return null;
                const a=scroll.getBoundingClientRect(),fr=f.getBoundingClientRect();
                scroll.scrollTop+=fr.top-a.top-4;
                const b=scroll.getBoundingClientRect(),c=el.getBoundingClientRect(),l=label.getBoundingClientRect();
                const hit=document.elementFromPoint(c.x+c.width/2,c.y+c.height/2)===el;
                return {key:el.dataset.testid,label:label.textContent?.trim(),scrollTop:scroll.scrollTop,visible:hit&&l.top>=b.top-.5&&l.bottom<=b.bottom+.5&&c.top>=b.top-.5&&c.bottom<=b.bottom+.5};
              });
              if(!metric?.visible||!metric.label)row.errors.push(groupId+' full field/label not simultaneously visible after scroll: '+JSON.stringify(metric));
              fullNativeLabels.push(metric);
            }
            row.groups[groupId]={box,value,inputKey,fieldBox,popupBox,rawClosed,rawEditor,nativeFieldHit,fullNativeLabels};
            await capture(groupId+'-opened');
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
          row.status=Object.values(row.groups).every(g=>[g.rawClosed,g.rawEditor].every(r=>r&&r.bright===0&&r.colored===0))?'PASS_SCOPED_VISIBLE_OWNER_AND_EDITOR_CLEAR':'HOLD_SCOPED_VISIBLE_OWNER_OVERLAP';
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
    if (report.rows.length === 8 && report.rows.every(row => row.status === 'PASS_SCOPED_VISIBLE_OWNER_AND_EDITOR_CLEAR') &&
        report.errors.length === 0) report.status = 'PASS_SCOPED_VISIBLE_OWNER_AND_EDITOR_CLEAR';
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2) + '\n');
  } finally {
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
  console.log(JSON.stringify(report.rows.map(({preset,host,status,error})=>({preset,host,status,error}))));
  if (report.status !== 'PASS_SCOPED_VISIBLE_OWNER_AND_EDITOR_CLEAR') process.exitCode = 1;
}
main().catch(error => {console.error(error);process.exitCode = 1;});
