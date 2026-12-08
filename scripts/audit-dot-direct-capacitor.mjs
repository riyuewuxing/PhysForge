import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const offline=process.argv[2]==='offline',out='artifacts/dot-direct-capacitor-'+(offline?'offline':'web');
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],errors:[],images:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block',hasTouch:offline});
const page=await ctx.newPage();page.setDefaultTimeout(12000);
const id=offline?'sf-canvas':'simulation-canvas';
page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
const read=async()=>await page.getByTestId(id).evaluate(e=>({v:JSON.parse(e.dataset.capacitorView||'null'),p:JSON.parse(e.dataset.capacitorRendered||'null'),b:e.getBoundingClientRect().toJSON()}));
async function capture(file){const b=await page.screenshot({path:out+'/'+file});report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});}
try{
 await page.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/capacitor.html').href:site.origin+'/PhysForge/?model=em-capacitor-millikan');
 const preset='millikan-oil-drop-balance';
 if(offline)await page.locator('[data-preset-id="'+preset+'"]').click();
 else{
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-capacitor-millikan');
  await page.getByTestId('preset-select').selectOption(preset);
 }
 const play=page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();await play.click();
 await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorRendered||'null')?.t>.10,id);
 await play.click();
 await page.evaluate(()=>new Promise(requestAnimationFrame));
 const before=await read(),{v,p,b}=before;assert.ok(p.t>.1&&p.oilDropEnabled);
 const ppm=.24*Math.min(v.width,v.height)*v.scale;
 const to=(x,y)=>({x:b.x+(.45*v.width+v.offsetX+x*ppm)*b.width/v.width,y:b.y+(.5*v.height+v.offsetY-y*ppm)*b.height/v.height});
 const halfD=p.distanceMm*.001*70/2,left=-1.5+3*(1-p.areaRatioS),x=left+.25*(1.5-left);
 const a=to(x,0),z=to(x,.50*halfD),targetPhi=.75*p.voltageV+p.phiBottomV;
 assert.equal(await page.evaluate(o=>document.elementFromPoint(o.x,o.y)?.getAttribute('data-testid'),a),id);
 if(offline){
  const cd=await ctx.newCDPSession(page);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
  for(let i=1;i<=8;i++)await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(z.x-a.x)*i/8,y:a.y+(z.y-a.y)*i/8}]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }else{
  await page.mouse.move(a.x,a.y);await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
  await page.mouse.down();try{await page.mouse.move(z.x,z.y,{steps:8});}finally{await page.mouse.up();}
 }
 await page.waitForFunction(({id,pot})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorRendered||'null')?.phiPV-pot)<1e-8,{id,pot:targetPhi});
 const after=await read();
 for(const key of ['t','dropHeightMm','dropVyMmS','fieldEy','chargeNC'])assert.equal(after.p[key],p[key],key+' must not restart or change the droplet dynamics');
 assert.equal(after.p.phiPV,targetPhi);
 report.rows.push({key:'probeFracP',scope:'spatial observation on a paused noninitial state',time:p.t,
  voltage:p.voltageV,fromPhi:p.phiPV,toPhi:after.p.phiPV,fieldUnchanged:true,dropUnchanged:true});
 await capture('capacitor-probe-live.png');
 assert.deepEqual(report.errors,[]);
}catch(e){report.error=String(e.stack??e);try{await capture('capacitor-HOLD.png');}catch{}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));}
