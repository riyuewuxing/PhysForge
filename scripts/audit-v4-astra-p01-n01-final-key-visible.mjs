import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {launchBrowser, startDistServer, selectPreset} from './visual-audit.mjs';

const model = 'modern-photoelectric-compton';
const expectedTitle = '光电效应与康普顿散射 (N01)';
const fixtures = [
  {preset:'photoelectric-same-frequency-bright', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal','n01-photo-reference':'refIntensityRel'}},
  {preset:'photoelectric-sodium-violet', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal','n01-photo-reference':'refIntensityRel'}},
  {preset:'photoelectric-red-below-cutoff', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal'}},
  {preset:'photoelectric-shutter-closed', groups:{'n01-photo-source':'intensityRel','n01-photo-cathode':'cathodeMetal','n01-photo-reference':'refIntensityRel'}}
];
const source = process.env.P01_VERIFIED_BUILD_SHA;
const actualCheckout = spawnSync('git',['rev-parse','HEAD'],{encoding:'utf8'});
assert.equal(actualCheckout.stdout.trim(),source,'actual joint product checkout');
const productCommit = process.env.DOT_N01_PRODUCT_COMMIT;
const productBlob = process.env.DOT_N01_PRODUCT_BLOB;
assert.match(source ?? '', /^[a-f0-9]{40}$/);
assert.match(productCommit ?? '', /^[a-f0-9]{40}$/);
const productSha = spawnSync('git',['rev-parse',productCommit+':simulations/modern-photoelectric-compton/plugin.ts'],{encoding:'utf8'});
assert.equal(productSha.stdout.trim(),productBlob,'exact approved N01 plugin blob');
const width = 390, height = 640;
const out = path.resolve(process.env.DOT_N01_OUTPUT_DIR);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
async function fullTitleVisibility(page, offline) {
  const titleElement = offline
    ? page.locator('[data-testid="singlefile-shell"] header').getByText(expectedTitle, {exact:true}).first()
    : page.getByTestId('fullscreen-title').getByText(expectedTitle, {exact:true}).first();
  await titleElement.waitFor({state:'visible',timeout:5000});
  return titleElement.evaluate((element,expected) => {
    const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
    const range=document.createRange();range.selectNodeContents(element);
    const textRects=[...range.getClientRects()].map(r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom}))
      .filter(r=>r.right>r.left&&r.bottom>r.top);
    const parent=element.parentElement,parentRect=parent?.getBoundingClientRect();
    const inViewport=rect.left>=-.5&&rect.top>=-.5&&rect.right<=innerWidth+.5&&rect.bottom<=innerHeight+.5;
    const allTextInBounds=textRects.length>0&&textRects.every(r=>
      r.left>=rect.left-1&&r.right<=rect.right+1&&r.top>=rect.top-1&&r.bottom<=rect.bottom+1&&
      r.left>=-.5&&r.top>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&
      (!parentRect||(r.left>=parentRect.left-1&&r.right<=parentRect.right+1&&
        r.top>=parentRect.top-1&&r.bottom<=parentRect.bottom+1)));
    const clipped=(style.textOverflow==='ellipsis'||style.whiteSpace==='nowrap')&&element.scrollWidth>element.clientWidth+1;
    const text=element.textContent?.trim()??'';
    return {expected,text,fullTextVisible:text===expected&&rect.width>0&&rect.height>0&&inViewport&&allTextInBounds&&!clipped,
      rect:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom},
      textRects,whiteSpace:style.whiteSpace,textOverflow:style.textOverflow,scrollWidth:element.scrollWidth,clientWidth:element.clientWidth};
  },expectedTitle);
}

const report = {
  source, validationSource:process.env.GITHUB_SHA, productCommit, productBlob, status:'HOLD',
  scope:'P01 exact four visible N01 classroom stocks: independent threshold/controlled nonemission invariants, compact native controls, disconnected HTML, retained raw originals; authored fixed initial state, no parameter or source changes.',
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
        const row = {preset:fixture.preset,host,width,height,status:'HOLD',pinnedSameFrequencyPredicate:null,title:null,groups:{},errors:[],screenshots:[]};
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
          const expected = {
            'photoelectric-sodium-violet': [405, 'Na'],
            'photoelectric-same-frequency-bright': [405, 'Na'],
            'photoelectric-red-below-cutoff': [650, 'Zn'],
            'photoelectric-shutter-closed': [405, 'Na']
          }[fixture.preset];
          assert.deepEqual([before.wavelengthNm,before.cathodeMetal],expected,'exact authored visible classroom fixture');
          const photonEv = 6.62607015e-34 * 299792458 / 1.602176634e-19 * 1e9 / expected[0];
          const workFunction = expected[1] === 'Na' ? 2.36 : 4.31;
          const emitting = photonEv > workFunction && before.intensityRel > 0;
          row.fixedClassroomPhysics = {wavelengthNm:before.wavelengthNm,cathodeMetal:before.cathodeMetal,intensityRel:before.intensityRel,photonEv,workFunction,excessEv:photonEv-workFunction,emitting,stoppingDefined:before.stoppingDefined,currentMa:before.currentMa,stoppingVoltageV:before.stoppingVoltageV,maxKineticEv:before.maxKineticEv};
          assert.equal(before.outerTime,0);
          assert.equal(Number(before.stoppingDefined),emitting ? 1 : 0,'measurable stopping potential only for an emitting, illuminated surface');
          if (emitting) {
            assert.ok(before.currentMa>0,'positive authored collecting bias and visible above-threshold light');
            assert.ok(Math.abs(before.maxKineticEv-(photonEv-workFunction))<1e-5,'Einstein maximum photoelectron kinetic energy');
            assert.ok(Math.abs(before.stoppingVoltageV-(photonEv-workFunction))<1e-5,'stopping voltage magnitude in volts');
          } else {
            assert.equal(before.currentMa,0,'below threshold and closed shutter have no photocurrent');
            assert.equal(before.intensityRel===0,fixture.preset==='photoelectric-shutter-closed','separate dark surface from illuminated below-threshold surface');
          }
          assert.ok(before.wavelengthNm >= 380 && before.wavelengthNm <= 780,'visible wavelength only');
          row.pinnedSameFrequencyPredicate = before.mode==='photoelectric' && before.cathodeMetal==='Na' &&
            before.wavelengthNm===405 && before.intensityRel===3 && before.anodeVoltageV===2 &&
            before.freezeRefEnabled===true && before.refWavelengthNm===405 && before.refIntensityRel===1;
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
          row.title = await fullTitleVisibility(page,offline);
          assert.ok(row.title.fullTextVisible,'full N01 title must remain visible at 390x640: '+JSON.stringify(row.title));
          const canvasBox = await canvas.boundingBox();
          row.canvasBox=canvasBox;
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
            const width=u-l,height=v-t,d=g.getImageData(l,t,width,height).data;
            let bright=0,colored=0,max=0;const brightSamples=[],coloredSamples=[];
            for(let py=t;py<v;py++)for(let px=l;px<u;px++){
              const i=((py-t)*width+(px-l))*4;
              if(d[i+3]<32)continue;
              const hi=Math.max(d[i],d[i+1],d[i+2]),lo=Math.min(d[i],d[i+1],d[i+2]);
              max=Math.max(max,hi);
              const point={x:px,y:py,canvasX:(px+.5)/sx,canvasY:(py+.5)/sy,
                pageX:r.x+(px+.5)/sx,pageY:r.y+(py+.5)/sy,rgb:[d[i],d[i+1],d[i+2]]};
              if(hi>=70){bright++;if(brightSamples.length<8)brightSamples.push(point);}
              if(hi>=46&&hi-lo>=26){colored++;if(coloredSamples.length<8)coloredSamples.push(point);}
            }
            return {sampleCount:width*height,bright,colored,max,bounds:{l,t,u,v},brightSamples,coloredSamples};
          },box);

          const residualGroups=Object.entries(fixture.groups);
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
            const field = page.getByTestId('direct-scalar-value-' + inputKey);
            const keyboardEvidence=await group.evaluateHandle(el=>{const events=[];for(const t of ['keydown','click'])el.addEventListener(t,e=>events.push([e.type,e.key??'',e.isTrusted]),{once:true});return events;});
            await group.focus();await group.press('Space');await field.waitFor({state:'visible'});
            await page.evaluate(async()=>{for(let i=0;i<10;i++)await new Promise(requestAnimationFrame);});
            assert.equal((await read()).outerTime,0,'Space on the focused native owner must not start global playback');
            const trustedNative=await keyboardEvidence.jsonValue();await keyboardEvidence.dispose();
            assert.ok(trustedNative.some(e=>e[0]==='keydown'&&e[1]===' '&&e[2]===true)&&trustedNative.some(e=>e[0]==='click'&&e[2]===true),'actual button Space default activation is required');
            await field.press('Escape');await field.waitFor({state:'hidden'});
            await group.click();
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
            assert.ok(popupBox && popupBox.x >= 0 && popupBox.y >= 0 &&
              popupBox.x + popupBox.width <= width + 1 && popupBox.y + popupBox.height <= height + 1,
              inputKey + ' native editor popover must fit compact viewport: ' + JSON.stringify(popupBox));
            const rawEditor=await rawInk(popupBox);
            const nativeFieldHit=await field.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el});
            if(!nativeFieldHit)row.errors.push(inputKey+' actual field hidden after scrolling');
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
            row.groups[groupId]={box,value,inputKey,fieldBox,popupBox,rawClosed,rawEditor,nativeFieldHit,fullNativeLabels,keyboardSpace:{trustedNative,afterTenRafClock:0}};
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
          row.status=row.errors.length===0&&row.title?.fullTextVisible&&Object.values(row.groups).every(g=>[g.rawClosed,g.rawEditor].every(r=>r&&r.bright===0&&r.colored===0))?'PASS_SCOPED_VISIBLE_OWNER_AND_EDITOR_CLEAR':'HOLD_SCOPED_VISIBLE_OWNER_OVERLAP';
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
  console.log(JSON.stringify(report.rows.map(row=>({preset:row.preset,host:row.host,status:row.status,error:row.error,pinnedSameFrequencyPredicate:row.pinnedSameFrequencyPredicate,titleVisible:row.title?.fullTextVisible,canvasBox:row.canvasBox,errors:row.errors,groups:Object.fromEntries(Object.entries(row.groups).map(([id,g])=>[id,{box:g.box,fieldBox:g.fieldBox,popupBox:g.popupBox,rawClosed:g.rawClosed&&{bright:g.rawClosed.bright,colored:g.rawClosed.colored,max:g.rawClosed.max,brightSamples:g.rawClosed.brightSamples?.slice(0,4),coloredSamples:g.rawClosed.coloredSamples?.slice(0,4)},rawEditor:g.rawEditor&&{bright:g.rawEditor.bright,colored:g.rawEditor.colored,max:g.rawEditor.max,brightSamples:g.rawEditor.brightSamples?.slice(0,4),coloredSamples:g.rawEditor.coloredSamples?.slice(0,4)},nativeFieldHit:g.nativeFieldHit,labels:g.fullNativeLabels?.map(m=>({key:m?.key,label:m?.label,visible:m?.visible}))}]))}))));
  if (report.status !== 'PASS_SCOPED_VISIBLE_OWNER_AND_EDITOR_CLEAR') process.exitCode = 1;
}
main().catch(error => {console.error(error);process.exitCode = 1;});
