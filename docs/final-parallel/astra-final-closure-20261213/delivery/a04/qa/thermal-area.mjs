// MIT. T02: explicitly separate stage area from viewport, chrome and
// actual presentation. No arbitrary DOM changes or injected styles.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,launchBrowser,basePrefix,isAllowedRequest} from './server.mjs';
const { PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host }=process.env;
const out='artifacts/focus';fs.mkdirSync(out,{recursive:true});
assert.equal(product,'465538eb9fafb229af0cedaf04566d06e9a52065');
assert.equal(build,'169841aae402cfc269276a394e0bd9d734af0c31');
const report={product,build,runner,host,rows:[]},save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startSubpathServer(),browser=await launchBrowser();

const model='thermo-cycles-kinetic-md',presets=["carnot-crossed-reservoirs","carnot-ideal-cycle","kinetic-md-300-maxwell","md-400-pollen","md-fast-sample","rect-pv-thermo-cycle","rect-pv-wide"];
const wait=async p=>{await p.waitForTimeout(320);await p.evaluate(()=>document.fonts.ready.then(()=>true))};
try{
 report.version=browser.version();
 for (let i=0;i<presets.length;i++){
  const width=1024,height=571,hasTouch=i%2===0,preset=presets[i];
  const row={model,preset,hasTouch,width,height,errors:[],outside:[],shots:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},hasTouch,deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(9000);
   p.on('pageerror',err=>row.errors.push(err.message));
   await p.route('**/*',route=>{const u=route.request().url();if(isAllowedRequest(u,origin))return route.continue();row.outside.push(u);return route.abort();});
   const visible=name=>p.getByTestId(name).filter({visible:true}).first();
   const tap=name=>hasTouch?visible(name).tap():visible(name).click();
   const tools=async name=>{if(!await visible(name).isVisible())await tap('btn-tools-menu');await tap(name);if(await visible('tools-menu').isVisible())await tap('btn-tools-menu')};
   await p.goto(origin+basePrefix+'?model='+model+'&preset='+preset);
   await p.locator('[data-testid=app-shell][data-model-id="'+model+'"][data-active-preset="'+preset+'"]').waitFor();
   await visible('simulation-canvas').waitFor();await visible('right-control-panel').waitFor();
   if(i%2)await tools('btn-theme');
   const shot=async phase=>{
    await wait(p);
    const data=await p.getByTestId('simulation-canvas').evaluate(cv=>{
     const box=el=>{if(!el)return null;const b=el.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
     const get=id=>document.querySelector('[data-testid="'+id+'"]');
     const b=box(cv),w=innerWidth,h=innerHeight;
     return {theme:document.documentElement.dataset.theme,preset:get('app-shell').dataset.activePreset,fullscreen:!!document.fullscreenElement,
      box:b,actualBuffer:[cv.width,cv.height],fraction:b[2]*b[3]/(w*h),
      panel:box(get('right-control-panel')),scope:box(get('floating-scope-dock')),formula:box(get('fullscreen-formula')),
      host:box(get('stage-canvas-box')),overflow:[document.documentElement.scrollWidth-w,document.documentElement.scrollHeight-h],
      values:[...document.querySelectorAll('[data-testid=right-control-panel] input')].map(e=>[e.type,e.value]),broken:document.querySelectorAll('.katex-error').length};
    });
    const file=i+'-'+phase+'.png',bytes=await p.screenshot({path:out+'/'+file});row.shots.push({file,phase,...data,sha256:createHash('sha256').update(bytes).digest('hex')});
    assert.equal(data.preset,preset);assert.equal(data.broken,0);assert.deepEqual(data.overflow,[0,0]);assert.equal(data.fullscreen,phase==='speech');
    return data;
   };
   const before=await shot('open');assert.ok(before.panel);
   await tools('btn-tools-parameter-panel');await p.getByTestId('right-control-panel').waitFor({state:'hidden'});
   const focus=await shot('closed');
   assert.ok(focus.box[2]>before.box[2]&&focus.box[3]>=before.box[3]&&focus.actualBuffer[0]>before.actualBuffer[0]);
   await tap('btn-fullscreen-speech');await p.waitForFunction(()=>!!document.fullscreenElement);
   await shot('speech');
   await tap('btn-exit-fullscreen-speech');await p.waitForFunction(()=>!document.fullscreenElement);
   await visible('topbar').waitFor();
   const after=await shot('return');
   if(!await visible('right-control-panel').isVisible())await tools('btn-tools-parameter-panel');
   await visible('right-control-panel').waitFor();
   const restored=await shot('restored');
   assert.deepEqual(restored.values,before.values);assert.deepEqual(restored.box,before.box);
   row.afterExit=after.panel?'OPEN':'CLOSED';
   assert.deepEqual(row.errors,[]);assert.deepEqual(row.outside,[]);
   row.status='RESTORED';
  }catch(err){row.status='HOLD';row.reason=String(err.stack).slice(0,670);}
  finally{save();await ctx.close();}
 }
}finally{save();await browser.close();await new Promise(r=>server.close(r))}
console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.status,r.reason,r.shots.map(s=>[s.phase,s.fraction])])));
assert.ok(report.rows.length===7&&report.rows.every(r=>r.status==='RESTORED'));
