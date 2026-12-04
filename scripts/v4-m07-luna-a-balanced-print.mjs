import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const DIST='apps/web/dist',OUT='artifacts/v4-m07-luna-a-balanced-print';
const BEFORE='artifacts/m07-balanced-old-print/turntable-balanced-actual-export.svg';
const P='turntable-balanced',M='mech-conical-turntable';
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const p=path.join(d,e.name);return e.isDirectory()?walk(p):[[path.relative(DIST,p),hash(fs.readFileSync(p))]];
});
const R={status:'STARTED',phase:'exact artwork preflight',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  dist:hash(JSON.stringify(walk(DIST))),entry:hash(fs.readFileSync(path.join(DIST,'index.html'))),
  beforeRun:47395886214,beforeArtifact:15871873819,photos:{},errors:[],outside:[]};
fs.mkdirSync(OUT,{recursive:true});
const {server,origin}=await startDistServer();let b,c,p;
async function picture(name){
  const buf=await p.screenshot({path:path.join(OUT,name),timeout:11000});
  R.photos[name]={sha:hash(buf),size:[buf.readUInt32BE(16),buf.readUInt32BE(20)]};
}
try{
  const old=fs.readFileSync(BEFORE,'utf8');R.before={sha:hash(old),bytes:Buffer.byteLength(old)};
  assert.deepEqual(R.before,{sha:'2a1b45280529a632f05d672875a8e5b6f06c8a0c597cd93a47d2cfb8956d5e96',bytes:6154});
  const remove=new Map([['A','192.229'],['B','333.458']]);
  const removed=[];
  const expected=old.split('\n').filter(line=>{
    for(const [letter,x] of remove)if(line.includes('<text x="'+x+'" y="255.149"')&&line.includes('>'+letter+'</text>')){
      removed.push({letter,x,baselineY:'255.149',wholeLine:line});return false;
    }
    return true;
  }).join('\n');
  R.removed=removed;assert.deepEqual(removed.map(x=>x.letter),['A','B']);
  R.phase='trusted choice of default stock breakout';
  b=await launchBrowser();R.browser=b.version();
  c=await b.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  p=await c.newPage();p.setDefaultTimeout(11000);
  p.on('pageerror',e=>R.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))R.outside.push(r.url());});
  const t=x=>p.getByTestId(x),canvas=t('simulation-canvas');
  const settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  const openTools=async()=>{if(!await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const closeTools=async()=>{if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();};
  const state=()=>canvas.evaluate(e=>JSON.parse(e.dataset.turntableRendered));
  await p.addInitScript(()=>{
    const a=[];
    document.addEventListener('click',e=>{
      const b=e.target?.closest?.('button'),key=b?.dataset.testid;
      if(key==='btn-download-svg'||key==='btn-export-studio'||key==='btn-export-studio-menu')a.push([key,e.isTrusted]);
    },true);
    window.__m07ExactPrint=a;
  });
  await p.goto(origin+'/PhysForge/?model='+M);
  await p.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]')?.dataset.turntableRendered));
  if(!await t('preset-select').isVisible()){await openTools();await t('btn-tools-parameter-panel').click();await closeTools();}
  await selectPreset(p,P,true);await settle();R.stateBefore=await state();
  assert.equal(R.stateBefore.mode,'turntable-dual');assert.equal(R.stateBefore.t,0);
  assert.equal(R.stateBefore.slippingOut,0);assert.equal(R.stateBefore.terminal,0);
  assert.ok(Math.abs(R.stateBefore.tensionN-21.06)<1e-9&&R.stateBefore.staticTMin<R.stateBefore.staticTMax&&Math.abs(R.stateBefore.frictionAN-R.stateBefore.frictionBN)<1e-12&&R.stateBefore.omega2===undefined&&R.stateBefore.omega3===undefined);
  R.phase='actual Export Studio monochrome native SVG';
  if(await t('btn-export-studio').isVisible())await t('btn-export-studio').click();
  else{await openTools();await t('btn-export-studio-menu').click();}
  const box=t('svg-preview-box'),svg=box.locator('svg');
  await svg.waitFor({state:'visible'});await settle();
  R.metrics=await svg.evaluate(e=>{
    const texts=[...e.querySelectorAll('text')].map(x=>{
      const b=x.getBBox();return {text:x.textContent,x:b.x,y:b.y,w:b.width,h:b.height};
    });
    const strokes=[...e.querySelectorAll('line[marker-end]')].map(x=>['x1','y1','x2','y2'].map(a=>Number(x.getAttribute(a))));
    const rect=e.getBoundingClientRect();
    return {viewBox:e.getAttribute('viewBox'),texts,strokes,nativePreview:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}};
  });
  const wait=p.waitForEvent('download');await t('btn-download-svg').click();const download=await wait;
  const n='turntable-balanced-after-actual-export.svg';
  await download.saveAs(path.join(OUT,n));const result=fs.readFileSync(path.join(OUT,n),'utf8');
  R.after={sha:hash(result),bytes:Buffer.byteLength(result),suggestedFile:download.suggestedFilename()};
  await picture('turntable-balanced-after-vector-studio.png');
  R.svgExactlyTwoLines=expected===result;
  assert.equal(result,expected,'Only two redundant inner name nodes may change, including all bytes of physical marks and outer labels');
  assert.equal(R.metrics.viewBox,'0 0 960 560');
  assert.equal(R.metrics.strokes.length,4);
  const names=R.metrics.texts.filter(q=>/^[AB]$/.test(q.text));assert.deepEqual(names.map(q=>q.text),['A','B']);
  const below=Math.min(...R.metrics.strokes.map(v=>Math.min(v[1],v[3])));
  assert.ok(names.every(q=>q.y+q.h<below-20),'retained external labels are more than 20 SVG units clear of the original shaft');
  R.outerLabelForceGap=names.map(q=>below-q.y-q.h);
  R.stateAfter=await state();assert.deepEqual(R.stateAfter,R.stateBefore);
  R.inputs=await p.evaluate(()=>window.__m07ExactPrint);
  assert.equal(R.inputs.length,2);assert.ok(R.inputs[0][0].startsWith('btn-export-studio')&&R.inputs.every(x=>x[1]));assert.equal(R.inputs[1][0],'btn-download-svg');
  assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);
  R.status='ACTUAL_M07_BALANCED_PRINT_ONLY_TWO_LABELS_REMOVED_NOT_STRICT';
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(p)try{await picture('turntable-balanced-print-first-failure.png');}catch{}
}finally{
  fs.writeFileSync(path.join(OUT,'print-report.json'),JSON.stringify(R,null,2)+'\n');
  console.log(R.status,R.failure??'');
  await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));
}
