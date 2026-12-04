import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

export const model='em-induction-double-rod',preset='single-rod-ideal-cap-constant-force';
export const sourceBase='7d2f04bac48b16d831a234be076daf82af4c82ea';
export const canonicalScope='571c4995be195b85bb59d6e139b528036975744e';
export const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
export const near=(actual,expected,tol,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol,
  label+': '+actual+' vs '+expected+' ± '+tol);
export function exactBuild(report){
  const dist='apps/web/dist',build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
  const source=git(['rev-parse','HEAD']);
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);
    return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
  });
  assert.equal(git(['merge-base',sourceBase,source]),sourceBase);
  assert.equal(git(['merge-base',canonicalScope,source]),canonicalScope);
  const unrelated=git(['diff','--name-only',sourceBase,canonicalScope]).split('\n').filter(Boolean)
    .filter(p=>!p.startsWith('docs/')).sort();
  assert.deepEqual(unrelated,['simulations/mech-constrained-velocity/V4_M03_DUAL_LUNA_A_RECEIPT.md',
    'simulations/mech-constrained-velocity/engine.test.ts','simulations/mech-constrained-velocity/plugin.ts']);
  const delta=git(['diff','--name-only',canonicalScope,source]).split('\n').filter(Boolean);
  assert.ok(delta.every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),'No production changes relative to the pinned canonical E04 scope');
  assert.equal(build.source,sourceBase);
  assert.equal(build.distSha256,'1b17d87959f7f8349bf854ec6ea8f9ee945a9cb7d2c115000d65a87670d724c4');
  assert.equal(build.indexSha256,'eab6a348161dc91ab210531aceafe91ae293fa9fd1ce3372e96538a6c20cf7cd');
  assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
  assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
  const deps={};
  for(const p of ['apps/web/src/App.tsx','apps/web/src/components/SimulationStage.tsx','apps/web/src/components/RightControlPanel.tsx',
    'apps/web/src/stage/ThreeStage.tsx','apps/web/src/stage/planarFlagshipScenes.ts','pnpm-lock.yaml',
    ...['plugin.ts','engine.ts','viewport.ts','diagramGeometry.ts','visualStyle.ts','labelLayout.ts','storyDecks.ts']
      .map(f=>'simulations/em-induction-double-rod/'+f)]){
    const b=git(['rev-parse',sourceBase+':'+p]);
    assert.equal(git(['rev-parse',source+':'+p]),b,p+' must match the archived ideal-cap candidate');
    deps[p]=b;
  }
  Object.assign(report,{source,build,canonicalScope,productDiffOutsideE04:unrelated,closureBlobs:deps,
    archive:{run:47401529206,artifact:15878021633,sha256:'c1b2b7f7bb696b53794b69372f56371a99aa79279504696ba5288c257401693f'},
    story:{status:'NOT_APPLICABLE',id:'e04-double-rod-energy',reason:'This unique authored E04 deck changes to double-rod/resistor in every beat, not this preset.'}});
}
export const readState=page=>page.getByTestId('simulation-canvas').getAttribute('data-induction-rendered').then(JSON.parse);
export const readView=page=>page.getByTestId('simulation-canvas').getAttribute('data-induction-view').then(JSON.parse);
export const settle=page=>page.evaluate(async()=>{await document.fonts.ready;
  await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
export function instrument(page,origin,report){
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
}
export const noErrors=r=>{
  assert.deepEqual(r.pageErrors,[]);assert.deepEqual(r.consoleErrors,[]);assert.deepEqual(r.external,[]);
};
export async function selectPreset(page){
  const field=page.getByTestId('preset-select');
  await field.waitFor({state:'visible'});
  await field.selectOption(preset);
  assert.equal(await field.inputValue(),preset);
  await page.waitForFunction(()=>{
    const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
    return s?.t===0&&s?.x1===1&&s?.rodMode==='single'&&s?.v1===0&&s?.current===1&&s?.magneticB===2&&s?.railWidth===1;
  },undefined,{timeout:12000});
  await settle(page);
  assert.equal(Number(await page.getByTestId('param-slider-resistorR').inputValue()),0);
  assert.equal(Number(await page.getByTestId('param-slider-capacitance').inputValue()),.25);
  return readState(page);
}
export async function shot(page,out,report,name){
  const file=name+'.png',b=await page.screenshot({path:path.join(out,file)});
  report.images.push({file,bytes:b.length,sha256:digest(b),source:'Native ordinary composited Chromium screenshot; not a raw canvas dump'});
  return file;
}
export async function tools(page,open){
  const menu=page.getByTestId('tools-menu'),button=page.getByTestId('btn-tools-menu');
  if(Boolean(await menu.count())!==open)await button.click();
  await menu.waitFor({state:open?'visible':'detached'});
}
export async function changeTheme(page,target){
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await tools(page,true);await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target,{timeout:8000});
  await tools(page,false);await settle(page);
}
export const modelUrl=origin=>origin+'/PhysForge/?model='+model;
export function law(t,C=.25,F=4){
  const mEff=1+C*2**2,a=F/mEff,v=a*t,q=C*2*v;
  return {t,x1:1+.5*a*t*t,v1:v,current:C*2*a,qCap:q,kinetic:.5*v*v,capacitor:.5*q*q/C,externalWork:F*.5*a*t*t,joule:0};
}