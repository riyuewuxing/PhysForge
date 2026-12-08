import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const offline=process.argv[2]==='offline',out='artifacts/dot-direct-classroom-trough-'+(offline?'offline':'web');
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]};
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},offline,hasTouch:offline,serviceWorkers:'block',locale:'zh-CN'});
const page=await ctx.newPage();page.setDefaultTimeout(10000);
const canvasId=offline?'sf-canvas':'simulation-canvas',canvas=page.getByTestId(canvasId);
const near=(a,b,e=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,`${a} != ${b}`);
page.on('pageerror',e=>report.errors.push(e.message));
page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
async function image(file){
 const b=await page.screenshot({path:out+'/'+file});report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});
}
async function rendered(radius){
 return await (await page.waitForFunction(({canvasId,radius})=>{
  const c=document.querySelector('[data-testid="'+canvasId+'"]');
  const d=JSON.parse(c?.dataset.classroomTrough||'null');
  return d?.t===0&&d.arc.r===radius?{d,rect:c.getBoundingClientRect().toJSON()}:false;
 },{canvasId,radius})).jsonValue();
}
function mapped(s,stroke){
 const {d:{viewport:v},rect:r}=s,ppm=.24*Math.min(v.width,v.height)*v.scale;
 return {x:r.left+(.45*v.width+v.offsetX+stroke.x*ppm)*r.width/v.width,y:r.top+(.50*v.height+v.offsetY-stroke.y*ppm)*r.height/v.height};
}
try{
 const preset='semicircle-trough-hit';
 await page.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/m04-trough.html').href:site.origin+'/PhysForge/?model=mech-projectile-coupling');
 if(!offline){
  await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='mech-projectile-coupling');
  await page.getByTestId('preset-select').selectOption(preset);
 }
 const before=await rendered(2.5);
 const a=mapped(before,{x:before.d.arc.cx+before.d.arc.r,y:before.d.arc.cy}),b=mapped(before,{x:4,y:0});
 near(before.d.arc.cx-before.d.arc.r,0);
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.dataset.testid,a),canvasId);
 await image('before.png');
 if(offline){
  const cd=await ctx.newCDPSession(page);
  await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
  for(let n=1;n<=9;n++)await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:a.x+(b.x-a.x)*n/9,y:a.y+(b.y-a.y)*n/9}]});
  await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }else{
  await page.mouse.move(a.x,a.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
  await page.mouse.down();try{await page.mouse.move(b.x,b.y,{steps:9});}finally{await page.mouse.up();}
 }
 const after=await rendered(2),r=after.d.arc;
 near(r.cx-r.r,0);near(r.cx+r.r,4);near(r.cy,0);near(r.cy-r.r,-2);
 assert.deepEqual(after.d.state,before.d.state,'an initial trough-only edit must not alter the mass initial position, speed or energy');
 const id=(offline?'sf-param-':'param-slider-')+'troughRadius';
 const field=page.getByTestId(id);
 await field.waitFor({state:'attached'});near(Number(await field.inputValue()),2);
 await image('after.png');
 report.rows.push({preset,status:'PASS_SCOPED',input:offline?'browser-native touch':'mouse',radiusBefore:before.d.arc.r,radiusAfter:r.r,leftRim:r.cx-r.r,rightRim:r.cx+r.r,lowestY:r.cy-r.r,initialPhysicsUnchanged:true});
 assert.deepEqual(report.errors,[]);
}catch(e){report.error=String(e.stack??e);try{await image('HOLD.png');}catch{}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));}
