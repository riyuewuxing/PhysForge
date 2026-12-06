import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-spring-separation';
const allCases=[
  {id:'horizontal-natural-length-sep',initialComp:1,externalForce:0},
  {id:'incline-spring-sep',initialComp:1.2,externalForce:0},
  {id:'external-pull-early-sep',initialComp:1,externalForce:12},
  {id:'spring-recontact',initialComp:1.2,externalForce:0},
  {id:'spring-zero-tangent',initialComp:.98,externalForce:0},
  {id:'spring-initial-release',initialComp:.4,externalForce:30}
];
const cases=allCases.filter(c=>c.id===process.argv[2]);assert.equal(cases.length,1,'unknown M08 preset');
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const themes=['chalkboard','projector'];
const out='artifacts/chat-m08-matrix/'+cases[0].id;
const dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.source,source);
assert.equal(build.run,process.env.GITHUB_RUN_ID);
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(path.join(dist,'index.html'))));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});

const {server,origin}=await startDistServer();
const rows=[],photos={},pageErrors=[],consoleErrors=[],external=[];
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
let browser,context;
const attach=page=>{
  page.on('pageerror',e=>pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
};
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const theme=async(page,target)=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target,{timeout:6000});
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
  await settle(page);
};
const canvas=page=>page.getByTestId('simulation-canvas');
const read=page=>canvas(page).evaluate(c=>JSON.parse(c.dataset.springRendered||'null'));
const shot=async(page,file)=>{
  const bytes=await page.screenshot({path:path.join(out,file)});
  photos[file]=digest(bytes);
};
const waitPreset=async(page,item)=>{
  await selectPreset(page,item.id,true);
  await page.waitForFunction(([id,comp,force])=>{
    const app=document.querySelector('[data-testid="app-shell"]');
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
    return app?.dataset.modelId==='mech-spring-separation'&&s?.t===0&&s.initialComp===comp&&s.externalForce===force;
  },[item.id,item.initialComp,item.externalForce],{timeout:7000});
};
const presentationBoxes=async(page,id,w,h)=>{
  const boxes=await page.evaluate(()=>[...document.querySelectorAll('[data-testid^="fullscreen-"]')].flatMap(e=>{
    const r=e.getBoundingClientRect();
    if(!r.width||!r.height||getComputedStyle(e).visibility==='hidden')return [];
    return [{name:e.getAttribute('data-testid'),left:r.left,top:r.top,right:r.right,bottom:r.bottom}];
  }));
  const names=new Set(boxes.map(b=>b.name)),details=JSON.stringify({id,w,h,boxes});
  for(const name of ['fullscreen-title','fullscreen-formula','fullscreen-controls'])assert.ok(names.has(name),details);
  for(const b of boxes)assert.ok(b.left>=-1&&b.top>=-1&&b.right<=w+1&&b.bottom<=h+1,details);
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)assert.ok(!overlap(boxes[i],boxes[j]),details);
  return boxes;
};

try{
  browser=await launchBrowser();
  context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  await context.addInitScript(()=>{
    const orig=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(value,...args){
      if(this.canvas.dataset.testid==='simulation-canvas'&&String(value).startsWith('x₀='))window.pfCompressionText=String(value);
      return orig.call(this,value,...args);
    };
  });
  const page=await context.newPage();attach(page);
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-spring-separation'
    &&document.querySelector('[data-testid="preset-select"] option[value="spring-initial-release"]'));
  for(const [w,h] of sizes){
    await page.setViewportSize({width:w,height:h});
    for(const t of themes){
      await theme(page,t);
      for(const item of cases){
        await waitPreset(page,item);await settle(page);
        const state=await read(page);
        assert.ok(state&&Number.isFinite(state.s1)&&Number.isFinite(state.s2)&&Number.isFinite(state.gap),JSON.stringify({id:item.id,state}));
        assert.ok(state.gap>=-1e-9,JSON.stringify({id:item.id,state}));
        const workbench=item.id+'-'+w+'x'+h+'-'+t+'-workbench.png';
        await shot(page,workbench);
        await page.getByTestId('btn-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' changed state entering presentation');
        const boxes=await presentationBoxes(page,item.id,w,h);
        const expected='x₀='+String(item.initialComp)+' m';
        await page.waitForFunction(v=>window.pfCompressionText===v,expected,{timeout:3000});
        const actualLabel=await page.evaluate(()=>window.pfCompressionText);
        const formula=page.getByTestId('fullscreen-formula');
        const expectedPhase=state.separated===1?'初始即分离':'共同运动';
        await page.waitForFunction(v=>document.querySelector('[data-testid="fullscreen-formula"]')?.textContent?.includes(v),expectedPhase,{timeout:3000});
        const liveText=await formula.innerText();
        assert.ok(liveText.includes(expectedPhase));
        if(state.separated===1)assert.ok(liveText.includes('−2.000')||liveText.includes('-2.000'),'missing negative required contact force');
        const presentation=item.id+'-'+w+'x'+h+'-'+t+'-presentation.png';
        await shot(page,presentation);
        rows.push({id:item.id,width:w,height:h,theme:t,state,workbench,presentation,boxes,actualLabel,expectedPhase,liveText});
        await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' changed state leaving presentation');
      }
    }
  }
  assert.equal(rows.length,cases.length*sizes.length*themes.length);
  assert.equal(Object.keys(photos).length,rows.length*2);
  const item=cases[0],checks={};
  await page.setViewportSize({width:1920,height:1080});await theme(page,'projector');
  await waitPreset(page,item);await settle(page);
  const initial=await read(page),formula=page.getByTestId('formula-card'),valueToggle=page.getByTestId('btn-toggle-formula-values');
  if(await valueToggle.getAttribute('aria-pressed')!=='true')await valueToggle.click();
  await settle(page);const before=await formula.innerText();
  const slider=page.getByTestId('param-slider-initialComp');const target=item.initialComp===.6?.8:.6;
  // Initial compression is under the collapsed advanced parameter group.
  if(!await slider.isVisible()){
    const group=slider.locator('xpath=ancestor::details[1]');
    assert.equal(await group.count(),1,'compression slider missing its real details group');
    if(await group.getAttribute('open')===null)await group.locator('summary').click();
  }
  await slider.fill(String(target),{timeout:5000});
  await page.waitForFunction(x=>{
    const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
    return s?.t===0&&Math.abs(s.initialComp-x)<1e-9;
  },target,{timeout:6000});
  await settle(page);const changed=await read(page),after=await formula.innerText();
  assert.notEqual(before,after,'numeric formulas stale');
  assert.ok(Math.abs(changed.s1+target)<1e-9);
  checks.parameter={initial,changed,before,after};
  await waitPreset(page,item);await settle(page);
  const view=()=>canvas(page).evaluate(c=>JSON.parse(c.dataset.springViewport||'null'));
  const initialView=await view(),rect=await canvas(page).boundingBox();assert.ok(rect);
  await page.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.35);await page.mouse.wheel(0,-120);await settle(page);
  const zoomed=await view();assert.ok(zoomed.scale>initialView.scale);
  await page.mouse.move(rect.x+rect.width*.65,rect.y+rect.height*.50);await page.mouse.down();await page.mouse.move(rect.x+rect.width*.65+34,rect.y+rect.height*.5+18,{steps:6});await page.mouse.up();await settle(page);
  const panned=await view();assert.ok(Math.abs(panned.offsetX-zoomed.offsetX)>10||Math.abs(panned.offsetY-zoomed.offsetY)>10);
  await page.getByTestId('btn-reset-view').click();await settle(page);
  const restored=await view();assert.equal(await canvas(page).getAttribute('data-spring-auto-fit'),'true');
  assert.ok(Math.abs(restored.scale-initialView.scale)<1e-6);
  checks.camera={initialView,zoomed,panned,restored};
  const details=page.locator('[data-testid="right-control-panel"] details').first();
  if(await details.getAttribute('open')===null)await details.locator('summary').click();
  const layer=page.getByRole('checkbox',{name:'实际受力矢量（同力标尺）',exact:true});
  if(await layer.isChecked())await layer.uncheck();
  await settle(page);
  const stable=await read(page),pixels=await canvas(page).evaluate(c=>c.toDataURL());
  await layer.check();await settle(page);assert.deepEqual(await read(page),stable);
  assert.notEqual(await canvas(page).evaluate(c=>c.toDataURL()),pixels);
  await shot(page,'actual-force-layer.png');await layer.uncheck();await settle(page);checks.forceLayer=true;
  const transport=page.getByTestId('topbar-transport'),scope=page.getByTestId('uplot-container');
  for(const n of [1,2]){
    await transport.getByTestId('btn-step').click();
    await page.waitForFunction(t=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null');
      return s&&Math.abs(s.t-t)<1e-9;
    },n/60,{timeout:3000});
    await page.waitForFunction(({n,t})=>{
      const q=document.querySelector('[data-testid="uplot-container"]');
      return q&&Number(q.dataset.sampleCount)===n+1&&Math.abs(Number(q.dataset.lastSampleT)-t)<1e-9;
    },{n,t:n/60},{timeout:3000});
  }
  checks.step={state:await read(page),chart:await scope.evaluate(n=>({samples:Number(n.dataset.sampleCount),t:Number(n.dataset.lastSampleT)}))};
  const paused=await read(page);await page.waitForTimeout(120);assert.deepEqual(await read(page),paused);
  await transport.getByTestId('btn-reset').click();
  await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.springRendered||'null')?.t===0);
  await settle(page);assert.deepEqual(await read(page),stable);checks.reset=true;
  assert.deepEqual(pageErrors,[]);
  assert.deepEqual(consoleErrors,[]);
  assert.deepEqual(external,[]);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,build,browser:browser.version(),rows,photos,checks,pageErrors,consoleErrors,external},null,2)+'\n');
}finally{
  await context?.close();await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
