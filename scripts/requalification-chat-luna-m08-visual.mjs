import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='mech-spring-separation';
const cases=[
  {id:'horizontal-natural-length-sep',initialComp:1,externalForce:0},
  {id:'incline-spring-sep',initialComp:1.2,externalForce:0},
  {id:'external-pull-early-sep',initialComp:1,externalForce:12},
  {id:'spring-recontact',initialComp:1.2,externalForce:0},
  {id:'spring-zero-tangent',initialComp:.98,externalForce:0},
  {id:'spring-initial-release',initialComp:.4,externalForce:30}
];
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const themes=['chalkboard','projector'];
const out='artifacts/requalification-chat-luna-m08-baseline';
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
        const presentation=item.id+'-'+w+'x'+h+'-'+t+'-presentation.png';
        await shot(page,presentation);
        rows.push({id:item.id,width:w,height:h,theme:t,state,workbench,presentation,boxes});
        await page.getByTestId('btn-exit-fullscreen-speech').click();await settle(page);
        assert.deepEqual(await read(page),state,item.id+' changed state leaving presentation');
      }
    }
  }
  assert.equal(rows.length,cases.length*sizes.length*themes.length);
  assert.equal(Object.keys(photos).length,rows.length*2);
  assert.deepEqual(pageErrors,[]);
  assert.deepEqual(consoleErrors,[]);
  assert.deepEqual(external,[]);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,build,browser:browser.version(),rows,photos,pageErrors,consoleErrors,external},null,2)+'\n');
}finally{
  await context?.close();await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
