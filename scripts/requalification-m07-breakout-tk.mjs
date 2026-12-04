import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const out='artifacts/v4-m07-breakout-tk', file=path.resolve('artifacts/m07-stock-file/turntable-friction-flip.html');
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,fileSha256:hash(fs.readFileSync(file)),scope:'same native mixed-unit T/K current data, no changing solver or scale',cases:[],errors:[],external:[]};
assert.equal(report.fileSha256,'fdce69b65784a338fe3a3aac84edfc7db6afe50ad546bb4b04ff1565737d3fdf');
const exact=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));assert.equal(exact.source,'596baac1f91a10de91cf0d2e9ece86efd6a617f8');assert.equal(hash(fs.readFileSync('apps/web/dist/index.html')),exact.indexSha256);
report.reused=exact;
const {origin,server}=await startDistServer();let browser;
const T='tensionN',K='kineticEnergy';
function actual(el,colours){
 const root=el.querySelector('.uplot'),k=Object.getOwnPropertyNames(el).find(a=>a.startsWith('__reactFiber$'));
 for(let p=el[k],i=0;p&&i<45;p=p.return,i++)for(const f of [p,p.alternate])
 for(let h=f?.memoizedState,j=0;h&&j<380;h=h.next,j++){
  const u=h.memoizedState?.current;
  if(root&&u?.root===root&&typeof u.setData==='function'){
   const c=root.querySelector('canvas'),box=u.bbox,ctx=c.getContext('2d');
   const x=Math.max(0,Math.ceil(box.left+4)),y=Math.max(0,Math.ceil(box.top+4));
   const w=Math.min(c.width-x-1,Math.floor(box.width-8)),b=Math.min(c.height-y-1,Math.floor(box.height-8));
   const rgba=ctx.getImageData(x,y,w,b).data;
   const counts=colours.map(hex=>{
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));let pixels=0,xs=new Set();
    for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>=180&&rgb.every((v,j)=>Math.abs(v-rgba[i+j])<=3)){pixels++;xs.add((i/4)%w);}
    return {pixels,occupiedColumns:xs.size};
   });
   return {rows:u.data.map(row=>Array.from(row)),series:u.series.slice(1).map(s=>({scale:s.scale,dash:s.dash??null})),axes:u.axes.map(a=>[a.scale,a.side]),counts,canvas:[c.width,c.height]};
  }
 }
 return null;
}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const tstate=p=>p.evaluate(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]')?.dataset.turntableRendered||'null'));
try{
 browser=await launchBrowser();report.browser=browser.version();
 for(const offline of [true,false]){
  const mode=offline?'file':'web',ctx=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
  try{
   await page.goto(offline?pathToFileURL(file).href:origin+'/PhysForge/?model=mech-conical-turntable&preset=turntable-breakout');
   if(offline){
    const target=page.locator('[data-preset-id=turntable-breakout]');
    if(!await target.isVisible())await page.getByTestId('sf-toggle-parameters').click();
    await target.click();
   }else await page.getByTestId('preset-select').selectOption('turntable-breakout');
   const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
   await settle(page);const timeline=[await tstate(page)];
   for(let k=1;k<=3;k++){await step.click();await page.waitForFunction(t=>Math.abs((JSON.parse(document.querySelector('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]')?.dataset.turntableRendered||'null')?.t??-1)-t)<1e-9,k/60);await settle(page);timeline.push(await tstate(page));}
   const stock=await tstate(page);
   assert.ok(timeline[0].t===0&&stock.t>0&&stock.slippingOut===1&&stock.terminal===0);
   const scope=page.getByTestId(offline?'sf-uplot':'uplot-container');
   const choose=async(side,key)=>{
    const loc=page.getByTestId((offline?'sf-':'')+'scope-channel-'+side);
    if(offline){await loc.selectOption(key);return;}
    for(let i=0;i<7;i++){if(await loc.getAttribute('data-channel-key')===key)return;await loc.click();}
    assert.equal(await loc.getAttribute('data-channel-key'),key);
   };
   for(const [name,a,b,colours] of [
    ['chalkboard',T,K,['#38bdf8','#c084fc']],
    ['projector',K,T,['#6b21a8','#0369a1']]
   ]){
    if(name==='projector'){
     if(offline)await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();
     else {await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();}
    }
    await choose('a',a);await choose('b',b);await settle(page);
    const measured=await scope.evaluate(actual,colours);
    const filename=mode+'-'+name+'.png',png=await page.screenshot({path:path.join(out,filename)});
    report.cases.push({mode,name,a,b,stock,measured,filename,sha256:hash(png)});
    assert.deepEqual(await tstate(page),stock);
    assert.ok(measured&&measured.rows.every(x=>x.length===4),JSON.stringify(measured));
    assert.deepEqual(measured.series.map(x=>x.scale),['y','y2']);
    assert.deepEqual(measured.series[1].dash,[7,4]);
    assert.ok(measured.rows[1].every((x,i)=>Math.abs(x-timeline[i][a])<1e-9));
    assert.ok(measured.rows[2].every((x,i)=>Math.abs(x-timeline[i][b])<1e-9));
    assert.ok(measured.counts.every(x=>x.pixels>=12&&x.occupiedColumns>=8),JSON.stringify(measured.counts));
   }
  }finally{await ctx.close();}
 }
 assert.equal(report.errors.length,0);assert.equal(report.external.length,0);
 report.status='PASS_M07_BREAKOUT_REAL_DYNAMIC_TK_SCOPED';
}catch(e){report.error=e.stack;throw e}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(browser)await browser.close();await new Promise(r=>server.close(r));}
