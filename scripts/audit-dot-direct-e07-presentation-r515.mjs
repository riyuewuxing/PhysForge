import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='em-ac-generator-rms';
const fixtures=[
  {preset:'sine-ac-neutral-plane',scenario:'sine',groups:{'generator-source':'magneticB'}},
  {preset:'half-wave-rectifier-rms',scenario:'half-wave',groups:{'generator-source':'magneticB'}},
  {preset:'full-wave-rectifier-rms',scenario:'full-wave',groups:{'generator-source':'magneticB'}},
  {preset:'duty-square-wave-rms',scenario:'duty-square',groups:{}},
  {preset:'dc-ac-superposition',scenario:'dc-plus-sine',groups:{'generator-synthetic-offset':'dcOffsetV'}},
  {preset:'sawtooth-wave-rms',scenario:'sawtooth',groups:{}}
];
const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const out=path.resolve('artifacts/dot-direct-e07-presentation'), hashes=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,status:'HOLD',scope:'Independent visual and native scalar affordance reachability. Dual native host, six authored E07 classroom waveforms; synthetic chart controls do not impersonate physical coil controls; no replay of stock physics.',exports:[],rows:[]};

async function main(){
 const site=await startDistServer(),browser=await launchBrowser();
 try{
  for(const f of fixtures){
   const html=path.join(out,f.preset+'.html');
   const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',f.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
   assert.ok(!result.error&&result.status===0,String(result.error||result.stderr||result.stdout).slice(-2400));
   const bytes=fs.readFileSync(html);assert.ok(bytes.length<=2500000,'exact E07 raw HTML cap '+bytes.length);report.exports.push({file:path.basename(html),bytes:bytes.length,sha256:hashes(bytes)});
   for(const [width,height] of [[1024,768],[1280,720],[1920,1080],[3840,2160]])for(const offline of [false,true]){
    const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas';
    const row={preset:f.preset,host,width,height,status:'HOLD',groups:{},images:[],errors:[]};
    report.rows.push(row);
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
    const page=await ctx.newPage();page.setDefaultTimeout(10000);
    page.on('pageerror',e=>row.errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
    async function screen(tag){const file=f.preset+'-'+host+'-'+width+'-'+tag+'.png';const buf=await page.screenshot({path:path.join(out,file)});row.images.push({file,bytes:buf.length,sha256:hashes(buf)});}
    try{
     await page.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
     if(!offline){
      await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
      await selectPreset(page,f.preset,true);
     }
     const cv=page.getByTestId(id),read=()=>cv.evaluate(e=>JSON.parse(e.dataset.generatorRendered||'null'));
     await page.waitForFunction(({id,mode})=>{const x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.generatorRendered||'null');return x?.waveform===mode&&x.t===0;},{id,mode:f.scenario});
     const before=await read();
     const big=offline?page.getByRole('button',{name:'大屏模式',exact:true}):null;
     if(offline){
      await big.click();
      await page.waitForFunction(()=>document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
     }
     if(!offline){
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
      await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='stage');
     }
     const invariants=s=>Object.fromEntries(['t','waveform','sourceEmfV','uInstV','uRmsV','fluxWb','referencePhase','pAvgW','jouleHeatJ','dutyCycleD'].map(k=>[k,s[k]]));
     assert.deepEqual(invariants(await read()),invariants(before),'entering real presentation retains physics');
     const bounded=(b,l)=>assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,l+' on screen: '+JSON.stringify(b));
     if(!offline) for(const tag of ['fullscreen-title','fullscreen-controls']) bounded(await page.getByTestId(tag).boundingBox(),tag);
     await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
     if(f.scenario==='duty-square'){
      const {v,r,s}=await cv.evaluate(c=>({v:JSON.parse(c.dataset.generatorView),r:c.getBoundingClientRect().toJSON(),s:JSON.parse(c.dataset.generatorRendered)}));
      const ppm=.24*Math.min(v.width,v.height)*v.scale;
      const x=-2.25+4.5*s.dutyCycleD,y=-1.12,point={x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.50*v.height+v.offsetY-y*ppm)*r.height/v.height};
      assert.ok(point.x>=0&&point.x<width&&point.y>=0&&point.y<height);
      assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),point),id,'actual duty locus unobscured');
      await page.mouse.move(point.x,point.y);
      await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:3700});
      row.nativePoint=point;
     }
     if(!['sine','half-wave','full-wave'].includes(f.scenario))
      assert.equal(await page.getByTestId('direct-scalar-generator-source').count(),0,'no physical coil control on a synthetic waveform');
     for(const [key,input] of Object.entries(f.groups)){
      const trigger='direct-scalar-'+key,group=page.getByTestId(trigger);
      await group.waitFor({state:'visible'});
      const b=await group.boundingBox();bounded(b,trigger);
      const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:b.x+b.width/2,y:b.y+b.height/2});
      assert.equal(hit,trigger,'browser hit surface must really reach the independent physical item');
      await group.click();
      const field=page.getByTestId('direct-scalar-value-'+input);await field.waitFor({state:'visible'});
      const value=await field.inputValue();
      assert.ok(value.trim()!==''&&Number.isFinite(Number(value)),'native numeric form exposes actual local value');
      bounded(await field.boundingBox(),input);
      row.groups[key]={box:b,value,input};
      await field.press('Escape');
      await field.waitFor({state:'hidden'});
     }
     assert.deepEqual(invariants(await read()),invariants(before),'opening and escaping physical controls cannot change parameters');
     await screen(offline?'standalone-big-screen':'stage');
     if(offline){
      await big.click();
      await page.waitForFunction(()=>!document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
      assert.deepEqual(invariants(await read()),invariants(before));
     }
     if(!offline){
      await page.getByTestId('btn-exit-fullscreen-speech').click();
      await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.appMode==='studio');
      assert.deepEqual(invariants(await read()),invariants(before),'return to studio retains parameters and initial state');
      await screen('studio-return');
     }
     assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
    }catch(e){row.error=String(e.stack??e);try{await screen('hold')}catch{}}
    finally{await ctx.close();}
   }
  }
  if(report.rows.length===48&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
 }finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();await new Promise(r=>site.server.close(r));
 }
 console.log(JSON.stringify(report.rows.map(({preset,host,width,status,error})=>({preset,host,width,status,error}))));
 if(report.status==='HOLD')process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
