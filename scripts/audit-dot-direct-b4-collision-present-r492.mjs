import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA,model='builder-mechanics-lab',out=path.resolve('artifacts/dot-direct-b4-collision-present');
assert.match(source??'',/^[a-f0-9]{40}$/);
const ids=['elastic-equal-mass','inelastic-collision'];
const report={source,model,scope:'Only actual presentation and collision mass-ratio point reachability. Existing drag dynamics, layer cancellation and camera proof are reused, not replayed.',status:'HOLD',rows:[],exports:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const preset of ids){
  const html=path.join(out,preset+'.html'),ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-2200));
  const buf=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:buf.length,sha256:sha(buf)});assert.ok(buf.length<=2500000,'raw HTML cap maintained');
  for(const [width,height] of [[1024,768],[1280,720],[1920,1080],[3840,2160]])for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={preset,host,width,height,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(9000);
   p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const cv=p.getByTestId(id),read=()=>cv.evaluate(c=>({r:c.getBoundingClientRect().toJSON(),v:JSON.parse(c.dataset.b4Viewport||'null'),s:JSON.parse(c.dataset.b4Rendered||'null')}));
   const physical=s=>Object.fromEntries(['t','scenario','totalMomentumX','kineticEnergy','primaryVx','secondaryVx'].map(k=>[k,s[k]]));
   const delay=()=>p.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
   async function pic(tag){const file=[preset,host,width,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sha(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
    await p.waitForFunction(id=>{const c=document.querySelector('[data-testid="'+id+'"]');const d=JSON.parse(c?.dataset.b4Rendered||'null');return d?.scenario==='elastic-collision'&&d.t===0&&d.primaryVx===2.6&&!!c?.dataset.b4Viewport;},id);
    const before=await read();
    const big=offline?p.getByRole('button',{name:'大屏模式',exact:true}):p.getByTestId('btn-fullscreen-speech');
    await big.click();
    if(offline)await p.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    else await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
    await delay();
    const after=await read(),{r,v}=after;
    assert.deepEqual(physical(after.s),physical(before.s));
    const ppm=Math.min(v.width,v.height)*.24*v.scale,pt={x:r.left+(.45*v.width+v.offsetX+.6*ppm)*r.width/v.width,y:r.top+(.50*v.height+v.offsetY+.2*ppm)*r.height/v.height};
    assert.ok(pt.x>=0&&pt.x<width&&pt.y>=0&&pt.y<height,'real handle is in the approved viewport');
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),pt),id,'real point is not occluded');
    await p.mouse.move(pt.x,pt.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:3500});
    row.handle={pt,canvas:r,view:v};await pic('real-point-present');
    if(offline){await big.click();await p.waitForFunction(()=>!document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));}
    else {await p.getByTestId('btn-exit-fullscreen-speech').click();await p.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');}
    assert.deepEqual(physical((await read()).s),physical(before.s));await pic('returned-without-physics-edit');
    assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===16&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.preset,r.host,r.width,r.status,r.error])));
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD')process.exitCode=1;
}
