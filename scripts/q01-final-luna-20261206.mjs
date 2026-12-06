import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const REPO='riyuewuxing/PhysForge';
const BRANCH='assist/v4-final-20261206-q01';
const BASE='5bcb02b5e8deba05eeeb9695e6283d8534f5cabc';
const OUT=path.resolve('artifacts/q01');
const CASES=[
  ['em-capacitor-millikan','millikan-oil-drop-balance'],
  ['em-capacitor-millikan','top-plate-grounded-potential'],
  ['em-capacitor-millikan','millikan-free-fall'],
  ['em-capacitor-millikan','millikan-rise-contact'],
  ['em-capacitor-millikan','capacitor-reversed-polarity'],
  ['em-capacitor-millikan','capacitor-reference-double-gap'],
  ['em-electrostatic-field','equal-same-sign-charges'],
  ['em-electrostatic-field','uniform-three-point-trisection'],
  ['em-electrostatic-field','deflection-capacitor-tube'],
  ['em-electrostatic-field','uniform-reordered-potential'],
  ['em-electrostatic-field','uniform-equal-potential'],
  ['em-electrostatic-field','deflection-plate-contact'],
  ['em-electrostatic-field','deflection-negative-charge'],
  ['em-electrostatic-field','deflection-neutral']
].map(([model,preset])=>({model,preset}));
const VIEWS=[
  {name:'1280x720',width:1280,height:720,dpr:1,full:true},
  {name:'1920x1080',width:1920,height:1080,dpr:1,full:true},
  {name:'2560x1440',width:2560,height:1440,dpr:1,full:true},
  {name:'3840x2160',width:3840,height:2160,dpr:1,full:true},
  {name:'1024x571',width:1024,height:571,dpr:1,full:false},
  {name:'390x844-dpr2',width:390,height:844,dpr:2,full:false}
];
const THEMES=['chalkboard','projector'];
const keyOf=(row)=>row.model+'::'+row.preset;
const attrOf=(model)=>model==='em-capacitor-millikan'?'capacitorRendered':'electroRendered';
const git=(args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha256=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const fileInfo=(file)=>{const b=fs.readFileSync(file);return{path:path.relative(process.cwd(),file),bytes:b.length,sha256:sha256(b)};};
const source=git(['rev-parse','HEAD']);
assert.equal(process.env.GITHUB_REF,'refs/heads/'+BRANCH);
assert.equal(process.env.GITHUB_SHA,source);
assert.equal(git(['merge-base',BASE,source]),BASE);
const changes=git(['diff','--name-only',BASE+'..'+source]).split('\n').filter(Boolean);
const allowed=p=>p==='.github/workflows/v4-final-luna-q01-20261206.yml'||
  p==='scripts/q01-final-luna-20261206.mjs'||
  p.startsWith('docs/ui-reference-replica/final-luna-20261206/Q01-')||
  (p.startsWith('simulations/em-capacitor-millikan/')&&/\.(tsx?|test\.tsx?)$/.test(p)&&!/(^|\/)(engine|presets)\.ts$/.test(p))||
  (p.startsWith('simulations/em-electrostatic-field/')&&/\.(tsx?|test\.tsx?)$/.test(p)&&!/(^|\/)(engine|presets)\.ts$/.test(p));
for(const p of changes)assert.ok(allowed(p),'Q01 scope violation: '+p);
assert.equal(CASES.length,14);
assert.equal(new Set(CASES.map(keyOf)).size,14);
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
assert.equal(build.source,source);
assert.equal(build.productBaseSha,BASE);
assert.equal(build.branch,BRANCH);
const e01=JSON.parse(fs.readFileSync('artifacts/requalification-e01-field-events/report.json','utf8'));
const e02=JSON.parse(fs.readFileSync('artifacts/requalification-e02-capacitor-events/report.json','utf8'));
assert.equal(e01.source,source);
assert.equal(e02.source,source);
const e01Rows=['dipole-opposite-charges','equal-same-sign-charges','uniform-three-point-trisection','uniform-reordered-potential','uniform-equal-potential','deflection-capacitor-tube','deflection-negative-charge','deflection-plate-contact','deflection-neutral'];
const e02Rows=['open-switch-distance-invariant','closed-switch-const-u','millikan-oil-drop-balance','top-plate-grounded-potential','millikan-free-fall','millikan-rise-contact','capacitor-reversed-polarity','capacitor-reference-double-gap'];
for(const id of e01Rows)assert.ok(e01.result[id],'missing exact-source E01 oracle: '+id);
for(const id of e02Rows)assert.ok(e02.results[id],'missing exact-source E02 oracle: '+id);
const strictRegressionOnly=[
  {model:'em-capacitor-millikan',preset:'open-switch-distance-invariant'},
  {model:'em-capacitor-millikan',preset:'closed-switch-const-u'},
  {model:'em-electrostatic-field',preset:'dipole-opposite-charges'}
];
fs.mkdirSync(OUT,{recursive:true});
fs.mkdirSync(path.join(OUT,'images'),{recursive:true});
fs.mkdirSync(path.join(OUT,'svg'),{recursive:true});
fs.mkdirSync(path.join(OUT,'offline'),{recursive:true});
const start= new Date().toISOString();
const result={schema:'physforge-final-luna-q01-browser-evidence/v1',taskId:'PF-V4-FINAL-Q01-20261206',
  repository:REPO,branch:BRANCH,runner:process.env.RUNNER_OS||'unknown',runId:process.env.GITHUB_RUN_ID||null,
  productBaseSha:BASE,testedSourceSha:source,build,startedAt:start,finishedAt:null,browser:null,status:'RUNNING',
  assignedCount:CASES.length,assigned:CASES,strictRegressionOnly,
  reusablePhysics:{e01Source:e01.source,e01ResultPresets:e01Rows,e02Source:e02.source,e02ResultPresets:e02Rows,
    e01Report:'artifacts/requalification-e01-field-events/report.json',e02Report:'artifacts/requalification-e02-capacitor-events/report.json'},
  visual:{viewports:VIEWS,themes:THEMES,rows:{}},svg:[],offline:[],interactions:[],
  errors:[],externalRequests:[],notStrict:true};

function installCanvasObserver(){
  const proto=CanvasRenderingContext2D.prototype;
  const original=proto.fillText,clear=proto.clearRect,frameByCanvas=new WeakMap();
  window.__q01Paint=[];
  window.__q01ResetPaint=()=>{window.__q01Paint.length=0;};
  proto.clearRect=function(x,y,w,h){
    if(this.canvas&&x===0&&y===0)frameByCanvas.set(this.canvas,(frameByCanvas.get(this.canvas)||0)+1);
    return clear.apply(this,arguments);
  };
  proto.fillText=function(text,x,y,maxWidth){
    const c=this.canvas,tid=c?.dataset?.testid;
    if(c&&['simulation-canvas','sf-canvas'].includes(tid)){
      const r=c.getBoundingClientRect(),t=this.getTransform(),m=this.measureText(String(text));
      const sx=Math.abs((r.width/(c.width||1))*t.a),sy=Math.abs((r.height/(c.height||1))*t.d);
      const px=(t.a*x+t.c*y+t.e)*r.width/(c.width||1),py=(t.b*x+t.d*y+t.f)*r.height/(c.height||1);
      const w=m.width*sx,h=Math.max(1,(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)*sy);
      const left=this.textAlign==='center'?px-w/2:this.textAlign==='right'||this.textAlign==='end'?px-w:px;
      const size=Number((this.font.match(/([0-9.]+)px/)||[])[1]||13)*sy;
      const top=this.textBaseline==='top'?py:this.textBaseline==='middle'?py-size/2:this.textBaseline==='bottom'?py-size:py-m.actualBoundingBoxAscent*sy;
      const list=window.__q01Paint;
      if(list.length>=10000)list.splice(0,5000);
      list.push({frame:frameByCanvas.get(c)||0,canvas:tid,text:String(text),x,y,font:this.font,
        align:this.textAlign,baseline:this.textBaseline,fillStyle:String(this.fillStyle),
        canvasPx:[c.width,c.height],rectCss:[r.width,r.height],
        boxCss:[left,top,left+w,top+h]});
    }
    if(maxWidth===undefined)return original.call(this,text,x,y);
    return original.call(this,text,x,y,maxWidth);
  };
}
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
async function readState(page,model,canvasId='simulation-canvas'){
  return page.locator('[data-testid="'+canvasId+'"]').evaluate((c,key)=>JSON.parse(c.dataset[key]||'null'),attrOf(model));
}
async function setTheme(page,wanted){
  const current=await page.locator('html').getAttribute('data-theme');
  if(current===wanted)return;
  const menu=page.getByTestId('tools-menu');
  if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction((w)=>document.documentElement.dataset.theme===w,wanted);
  if(await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
}
async function openWeb(page,model,origin){
  await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'load',timeout:30000});
  await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const c=page.getByTestId('simulation-canvas');
  await c.waitFor({state:'visible'});
  await page.waitForFunction((key)=>{const c=document.querySelector('[data-testid="simulation-canvas"]');const s=JSON.parse(c?.dataset[key]||'null');return !!s&&s.t===0;},attrOf(model));
  await settle(page);
}
async function selectReadyPreset(page,preset,force=true){
  const picker=page.getByTestId('preset-select');
  let openedForSetup=false;
  if(!await picker.isVisible()){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
    const panelToggle=page.getByTestId('btn-tools-parameter-panel');
    await panelToggle.waitFor({state:'visible'});
    const wasOpen=await panelToggle.getAttribute('aria-expanded')==='true';
    if(!wasOpen){await panelToggle.click();openedForSetup=true;}
    await picker.waitFor({state:'visible'});
  }
  await selectPreset(page,preset,force);
  if(openedForSetup){
    await page.getByTestId('btn-close-parameter-panel').click();
    await page.waitForFunction(()=>!document.querySelector('[data-testid="right-control-panel"]'));
  }
  return preset;
}
async function shot(page,name){
  const file=path.join(OUT,'images',name+'.png');
  await page.screenshot({path:file,fullPage:true,animations:'disabled'});
  const paint=await page.evaluate(()=>{
    const all=window.__q01Paint||[];
    const sim=all.filter(x=>x.canvas==='simulation-canvas');
    if(!sim.length)return[];
    const f=Math.max(...sim.map(x=>x.frame));
    return sim.filter(x=>x.frame===f).slice(-350);
  });
  return {...fileInfo(file),paintCount:paint.length,paint,
    layout:await page.evaluate(()=>{
      const c=document.querySelector('[data-testid="simulation-canvas"]');
      const r=c?.getBoundingClientRect(),s=c?.dataset?.modelState;
      return{viewport:[innerWidth,innerHeight,devicePixelRatio],canvasVisible:!!c&&!!r&&r.width>0&&r.height>0,
        canvasRect:r?[r.x,r.y,r.width,r.height]:null,backing:c?[c.width,c.height]:null,
        body:[document.documentElement.scrollWidth,document.documentElement.scrollHeight]};
    })};
}
async function captureVisualRow(browser,origin,row){
  const values=[];
  for(const v of VIEWS){
    const context=await browser.newContext({viewport:{width:v.width,height:v.height},deviceScaleFactor:v.dpr,
      locale:'zh-CN',serviceWorkers:'block'});
    await context.addInitScript(installCanvasObserver);
    const page=await context.newPage();page.setDefaultTimeout(12000);
    page.on('pageerror',e=>result.errors.push(String(e?.message||e)));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))result.externalRequests.push(r.url());});
    try{
      await openWeb(page,row.model,origin);
      await selectReadyPreset(page,row.preset,true);
      await page.waitForFunction(key=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null');return s&&s.t===0;},attrOf(row.model));
      await settle(page);
      const selectedState=await readState(page,row.model);
      for(const theme of THEMES){
        await setTheme(page,theme);
        await settle(page);
        const state=await readState(page,row.model);
        assert.deepEqual(state,selectedState,'theme switch changed selected preset physics state '+keyOf(row));
        const filePrefix=row.model+'__'+row.preset+'__'+v.name+'__'+theme;
        const bench=await shot(page,filePrefix+'__workbench');
        assert.ok(bench.layout.canvasVisible,'visible stage canvas missing for '+filePrefix);
        assert.ok(bench.paintCount>0,'actual Canvas text instrumentation empty for '+filePrefix);
        values.push({viewport:v.name,dpr:v.dpr,theme,mode:'workbench',state,shot:bench});
        if(v.full){
          const enter=page.getByTestId('btn-fullscreen-speech');
          if(await enter.isVisible()){
            await enter.click();
            const exit=page.getByTestId('btn-exit-fullscreen-speech');
            await exit.waitFor({state:'visible'});
            await settle(page);
            assert.deepEqual(await readState(page,row.model),state,'fullscreen changed physics state '+filePrefix);
            const full=await shot(page,filePrefix+'__fullscreen');
            assert.ok(full.paintCount>0,'fullscreen Canvas paint missing for '+filePrefix);
            values.push({viewport:v.name,dpr:v.dpr,theme,mode:'fullscreen',state,shot:full});
            await exit.click();await settle(page);
            assert.deepEqual(await readState(page,row.model),state,'fullscreen exit changed physics state '+filePrefix);
          }else values.push({viewport:v.name,dpr:v.dpr,theme,mode:'fullscreen',status:'NOT_RUN',reason:'fullscreen button not exposed in this viewport'});
        }else values.push({viewport:v.name,dpr:v.dpr,theme,mode:'fullscreen',status:'N_A',reason:'compact or phone full-screen path is not a required separate mode for this 2D classroom capture'});
      }
    }finally{await context.close();}
  }
  return values;
}
async function dragOneControl(page,row,origin){
  await openWeb(page,row.model,origin);
  await selectReadyPreset(page,row.preset,true);await settle(page);
  const before=await readState(page,row.model);
  const key=row.model==='em-capacitor-millikan'?'distanceMm':'testChargeRatio';
  const summary=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
  const slider=page.getByTestId('param-slider-'+key);
  if(!await slider.isVisible()&&(await summary.getAttribute('open'))===null)await summary.locator('summary').click();
  await slider.waitFor({state:'visible'});
  await slider.scrollIntoViewIfNeeded();
  const spec=await slider.evaluate(el=>({value:Number(el.value),min:Number(el.min),max:Number(el.max),box:(()=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()}));
  const target=spec.value===spec.min?spec.max:spec.min;
  const ratio=(target-spec.min)/(spec.max-spec.min);
  const x0=spec.box.x+8+(spec.box.width-16)*(spec.value-spec.min)/(spec.max-spec.min);
  const x1=spec.box.x+8+(spec.box.width-16)*ratio;
  const y=spec.box.y+spec.box.height/2;
  await page.mouse.move(x0,y);await page.mouse.down();await page.mouse.move(x1,y,{steps:8});await page.mouse.up();
  try{
    await page.waitForFunction(([attr,k,old])=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[attr]||'null');return s&&s[k]!==old;},[attrOf(row.model),key,before[key]]);
  }catch(error){
    const diagnostic={row:keyOf(row),key,before:before[key],after:await readState(page,row.model),
      slider:await slider.evaluate(el=>({value:el.value,min:el.min,max:el.max,rect:(()=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()}))};
    throw new Error('Q01 parameter pointer did not alter rendered state '+JSON.stringify(diagnostic)+'; '+error.message);
  }
  const after=await readState(page,row.model);
  assert.notEqual(after[key],before[key],'real slider drag did not alter rendered parameter '+key+' '+keyOf(row));
  console.log('Q01 pointer control',keyOf(row),before[key],'->',after[key]);
  const alternate=CASES.find(x=>x.model===row.model&&x.preset!==row.preset);
  await selectReadyPreset(page,alternate.preset,true);await selectReadyPreset(page,row.preset,true);await settle(page);
  const restored=await readState(page,row.model);
  assert.deepEqual(restored,before,'stock preset selection must restore exact state after drag '+keyOf(row));
  return{row:keyOf(row),control:key,before:before[key],after:after[key],restored:true,interaction:'real pointer drag'};
}
async function exportSvg(browser,origin,row,late){
  const context=await browser.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await context.addInitScript(installCanvasObserver);
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>result.errors.push(String(e?.message||e)));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))result.externalRequests.push(r.url());});
  try{
    await openWeb(page,row.model,origin);
    await selectReadyPreset(page,row.preset,true);await settle(page);
    let lateState=null;
    if(late){
      const play=page.getByTestId('btn-play-pause');
      await play.click();
      await page.waitForFunction(key=>{const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null');return s&&(s.t>=.45||s.terminal===1);},attrOf(row.model),{timeout:12000});
      const playing=await readState(page,row.model);
      if(!playing.terminal)await play.click();
      await settle(page);lateState=await readState(page,row.model);
      assert.ok(lateState.t>=.45||lateState.terminal===1,'dynamic print capture did not reach a late physical state '+keyOf(row));
    }
    const direct=page.getByTestId('btn-export-studio');
    if(await direct.isVisible())await direct.click();
    else{
      const menu=page.getByTestId('tools-menu');
      if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-export-studio-menu').click();
    }
    await page.getByTestId('svg-preview-box').waitFor({state:'visible'});
    const outFile=path.join(OUT,'svg',row.model+'__'+row.preset+(late?'__late':'__initial')+'.svg');
    const [download]=await Promise.all([page.waitForEvent('download'),page.getByTestId('btn-download-svg').click()]);
    await download.saveAs(outFile);
    const svg=fs.readFileSync(outFile,'utf8');
    const info=await page.evaluate(source=>{
      const d=new DOMParser().parseFromString(source,'image/svg+xml'),e=d.documentElement;
      return{root:e.localName,parseError:!!d.querySelector('parsererror'),viewBox:e.getAttribute('viewBox'),
        primitiveCount:e.querySelectorAll('path,line,rect,circle,ellipse,polygon,polyline,text').length,
        text:[...e.querySelectorAll('text')].map(x=>x.textContent).filter(Boolean).slice(0,80)};
    },svg);
    assert.equal(info.root,'svg','invalid SVG root '+keyOf(row));
    assert.equal(info.parseError,false,'invalid exported SVG XML '+keyOf(row));
    assert.ok(info.viewBox&&info.primitiveCount>3,'empty SVG export '+keyOf(row));
    assert.ok(!/NaN|Infinity/.test(svg),'non-finite SVG content '+keyOf(row));
    if(lateState)assert.deepEqual(await readState(page,row.model),lateState,'SVG export altered physical state '+keyOf(row));
    await page.getByTestId('btn-close-export-studio').click();
    return{row:keyOf(row),late:!!lateState,lateState,info,file:fileInfo(outFile)};
  }finally{await context.close();}
}
async function exportOfflineModels(browser){
  for(const model of ['em-capacitor-millikan','em-electrostatic-field']){
    const html=path.join(OUT,'offline',model+'.html');
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--out',html],{stdio:'inherit',timeout:180000});
    const bytes=fs.readFileSync(html);
    assert.ok(bytes.length>100000,'standalone bundle unexpectedly small '+model);
    const digest=sha256(bytes);
    const context=await browser.newContext({viewport:{width:1024,height:571},deviceScaleFactor:1,
      locale:'zh-CN',serviceWorkers:'block',offline:true});
    await context.addInitScript(installCanvasObserver);
    const page=await context.newPage();page.setDefaultTimeout(15000);
    const external=[];
    page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
    page.on('pageerror',e=>result.errors.push(String(e?.message||e)));
    try{
      await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
      assert.equal(new URL(page.url()).protocol,'file:');
      await page.getByTestId('sf-canvas').waitFor({state:'visible'});
      const parameterToggle=page.getByTestId('sf-toggle-parameters');
      if(await parameterToggle.getAttribute('aria-expanded')!=='true')await parameterToggle.click();
      await page.waitForFunction(()=>document.querySelector('[data-testid="sf-parameter-panel"]')?.hidden===false);
      const rows=CASES.filter(x=>x.model===model),perPreset=[];
      const layerInputs=page.locator('[data-testid^="sf-layer-"]');
      const layerCount=await layerInputs.count();
      assert.ok(layerCount>=2,'offline layer controls absent '+model);
      for(const row of rows){
        const button=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+row.preset+'"]');
        await button.waitFor({state:'visible'});
        await button.click();await settle(page);
        assert.equal(await button.getAttribute('aria-pressed'),'true','offline stock preset not selected '+keyOf(row));
        const initial=await readState(page,row.model,'sf-canvas');
        assert.ok(initial&&initial.t===0,'offline preset did not reset to t=0 '+keyOf(row));
        const initialShot=path.join(OUT,'images','offline__'+row.model+'__'+row.preset+'__initial.png');
        await page.screenshot({path:initialShot,fullPage:true,animations:'disabled'});
        const step=page.getByRole('button',{name:'单步',exact:true});
        await step.click();
        await page.waitForFunction(key=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset[key]||'null');return s&&s.t>0;},attrOf(row.model));
        const stepped=await readState(page,row.model,'sf-canvas');
        assert.ok(stepped.t>initial.t,'offline step did not advance '+keyOf(row));
        await page.getByRole('button',{name:'复位',exact:true}).click();
        await page.waitForFunction(key=>{const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset[key]||'null');return s&&s.t===0;},attrOf(row.model));
        const reset=await readState(page,row.model,'sf-canvas');
        assert.deepEqual(reset,initial,'offline reset did not restore exact model state '+keyOf(row));
        const layerResults=[];
        for(let i=0;i<layerCount;i++){
          const layer=layerInputs.nth(i),tid=await layer.getAttribute('data-testid');
          const was=await layer.isChecked();
          if(was)await layer.uncheck();else await layer.check();
          await settle(page);
          assert.deepEqual(await readState(page,row.model,'sf-canvas'),initial,'offline layer change altered physical state '+keyOf(row)+' '+tid);
          if(i===0)await page.screenshot({path:path.join(OUT,'images','offline__'+row.model+'__'+row.preset+'__layer-off.png'),fullPage:true,animations:'disabled'});
          if(was)await layer.check();else await layer.uncheck();
          await settle(page);
          assert.deepEqual(await readState(page,row.model,'sf-canvas'),initial,'offline layer restore altered physical state '+keyOf(row)+' '+tid);
          layerResults.push({id:tid,restored:true});
        }
        perPreset.push({row:keyOf(row),initial,stepped,resetExactly:true,layers:layerResults,
          screenshot:fileInfo(initialShot),offlineUrl:page.url()});
      }
      assert.deepEqual(external,[],'file:// package made external HTTP requests '+model);
      assert.equal(await page.evaluate(()=>navigator.onLine),false,'browser context was not offline '+model);
      result.offline.push({model,file:{path:path.relative(process.cwd(),html),bytes:bytes.length,sha256:digest},
        sourceSha:source,fileProtocol:true,navigatorOnLine:false,externalRequests:external,layerCount,presets:perPreset});
    }finally{await context.close();}
  }
}
function writeChecksums(root){
  const files=[];
  const visit=dir=>{for(const e of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
    const p=path.join(dir,e.name);if(e.isDirectory())visit(p);else if(path.relative(root,p)!=='SHA256SUMS')files.push(path.relative(root,p));}};
  visit(root);
  fs.writeFileSync(path.join(root,'SHA256SUMS'),files.map(f=>sha256(fs.readFileSync(path.join(root,f)))+'  '+f).join('\n')+'\n');
}

let browser,server;
try{
  browser=await launchBrowser();result.browser=browser.version();
  const started=await startDistServer();server=started.server;
  for(const row of CASES)result.visual.rows[keyOf(row)]=await captureVisualRow(browser,started.origin,row);
  const interactionContext=await browser.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  try{
    const page=await interactionContext.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',e=>result.errors.push(String(e?.message||e)));
    for(const row of CASES)result.interactions.push(await dragOneControl(page,row,started.origin));
  }finally{await interactionContext.close();}
  const dynamic=CASES.filter(x=>x.model==='em-electrostatic-field'||['millikan-oil-drop-balance','millikan-free-fall','millikan-rise-contact'].includes(x.preset));
  for(const row of CASES){
    const isDynamic=dynamic.some(x=>keyOf(x)===keyOf(row));
    result.svg.push(await exportSvg(browser,started.origin,row,isDynamic));
  }
  await exportOfflineModels(browser);
  assert.deepEqual(result.errors,[],'browser page errors occurred');
  assert.deepEqual(result.externalRequests,[],'unexpected external requests during public browser audit');
  for(const row of CASES){
    const shots=result.visual.rows[keyOf(row)];
    assert.equal(shots.length,VIEWS.length*THEMES.length*2,'visual matrix must include both themes, all viewports, and applicable modes '+keyOf(row));
    assert.equal(result.svg.filter(x=>x.row===keyOf(row)).length,1,'one actual SVG export required for every row');
  }
  assert.equal(result.interactions.length,14);
  assert.equal(result.offline.reduce((n,x)=>n+x.presets.length,0),14);
  result.status='PASS_SCOPED';
  result.finishedAt=new Date().toISOString();
  result.strictReview='NOT_SIGNED; A-G engineering evidence only; global ledger remains unchanged';
  writeChecksums(OUT);
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({status:result.status,source,rows:CASES.length,visualViewports:VIEWS.length,themes:THEMES.length,
    screenshots:Object.values(result.visual.rows).reduce((n,x)=>n+x.filter(y=>y.shot).length,0),svg:result.svg.length,
    offline:result.offline.reduce((n,x)=>n+x.presets.length,0),interactions:result.interactions.length}));
}finally{
  await browser?.close();
  if(server)await new Promise(resolve=>server.close(resolve));
}
