import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const site=await startDistServer(),browser=await launchBrowser();
const out='artifacts/dot-direct-b1-web';fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]};
const close=(a,b)=>Math.abs(a-b)<1e-6;
const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',locale:'zh-CN'});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push(r.url());});
const c=p.getByTestId('simulation-canvas');
const waitParam=async(k,w)=>await p.waitForFunction(({k,w})=>Math.abs(Number(document.querySelector('[data-testid="param-slider-'+k+'"]')?.value)-w)<1e-6,{k,w});
async function capture(file){const b=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});}
async function read(){
 return c.evaluate(el=>({v:JSON.parse(el.dataset.b1Viewport||'null'),r:el.getBoundingClientRect().toJSON(),t:Number(el.dataset.b1Time)}));
}
const to=(s,x,y)=>{const k=Math.min(s.v.width,s.v.height)*.24*s.v.scale;return {x:s.r.x+.45*s.v.width+s.v.offsetX+x*k,y:s.r.y+.5*s.v.height+s.v.offsetY-y*k};};
const between=(a,b,x,y)=>({x:a.x*(1-x)+b.x*x,y:a.y*(1-y)+b.y*y});
try{
 await p.goto(site.origin+'/PhysForge/?model=builder-composite-em-field');
 await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-composite-em-field');
 await p.getByTestId('preset-select').selectOption('misconception-lorentz-work');
 await waitParam('fieldScale',1.5);
 await p.waitForFunction(()=>!!document.querySelector('[data-testid="simulation-canvas"]')?.dataset.b1Viewport);
 const s=await read(),a=to(s,1.5,.65),b=to(s,1.9,.85);
 assert.ok(close(s.t,0));
 const hit=await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),a);
 assert.equal(hit,'simulation-canvas','the painted boundary must remain hittable under the actual overlays');
 await p.mouse.move(a.x,a.y);await p.waitForFunction(()=>getComputedStyle(document.querySelector('[data-testid="simulation-canvas"]')).cursor==='pointer');
 await p.mouse.down();
 try{
   for(let i=1;i<=8;i++){const q=between(a,b,i/8,i/8);await p.mouse.move(q.x,q.y);}
   const held=await read();report.held={from:a,to:b,initial:s,held,
     fieldValue:await p.getByTestId('param-slider-fieldScale').inputValue()};
   await capture('b1-while-dragged.png');
   for(const k of ['scale','offsetX','offsetY'])assert.ok(close(s.v[k],held.v[k]),'camera must not move during a field-width drag: '+k);
   await waitParam('fieldScale',1.9);
 }finally{await p.mouse.up();}
 const post=await read();assert.ok(close(post.t,0));
 report.rows.push({gesture:'actual right boundary, not midpoint',previous:1.5,final:1.9,rejectedRadialResult:Math.hypot(1.9,.85),initialEpoch:true});
 await capture('b1-width-drag.png');
 const trigger=p.getByTestId('direct-scalar-field-settings');await trigger.click();
 const field=p.getByTestId('direct-scalar-value-magneticFieldZ');await field.fill('3.2');await field.press('Enter');
 await waitParam('magneticFieldZ',3.2);
 report.rows.push({gesture:'physical field-local independent scalar',B:3.2,unchangedWidth:1.9});
 await waitParam('fieldScale',1.9);await capture('b1-local-field.png');
 assert.equal(report.rows.length,2);assert.deepEqual(report.errors,[]);
}catch(e){report.error=String(e.stack??e);try{await capture('b1-HOLD.png');}catch{}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await ctx.close();await browser.close();await new Promise(r=>site.server.close(r));}
