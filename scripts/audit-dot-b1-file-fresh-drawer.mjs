import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser} from './visual-audit.mjs';
const source=process.env.GITHUB_SHA, fixture='artifacts/direct-offline-html/b1-lorentz-work.html', out='artifacts/dot-b1-file-fresh-drawer';
assert.match(source??'',/^[a-f0-9]{40}$/);fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex'),bytes=fs.readFileSync(fixture),report={source,baseline:'7c15d83a0d898798d590fa0aa914c2d84d22672d',scope:'One authored static B1 classroom stock, fresh file:// at 390x640; actual drawer open/closed focus and hit; no input change',fixture:{bytes:bytes.length,sha256:hash(bytes)},steps:[],images:[],errors:[]};
const browser=await launchBrowser(),ctx=await browser.newContext({viewport:{width:390,height:640},deviceScaleFactor:1,offline:true,serviceWorkers:'block',locale:'zh-CN'}),page=await ctx.newPage();
page.setDefaultTimeout(10000);
page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push('unexpected network '+r.url());});
const shot=async n=>{let b=await page.screenshot({path:path.join(out,n+'.png')});report.images.push({name:n+'.png',sha256:hash(b)});};
const toggle=page.getByTestId('sf-toggle-parameters'),owner=page.getByTestId('direct-scalar-field-settings'),canvas=page.getByTestId('sf-canvas');
const state=async()=>({scene:await canvas.evaluate(e=>({t:Number(e.dataset.b1Time),viewport:JSON.parse(e.dataset.b1Viewport||'null')})),fieldScale:Number(await page.getByTestId('sf-param-fieldScale').inputValue()),magneticFieldZ:Number(await page.getByTestId('sf-param-magneticFieldZ').inputValue())});
async function sample(label){
 await owner.waitFor({state:'visible'});
 // Move focus to the real drawer toggle and traverse the browser's own tab order.
 await toggle.focus();let reached=false,n=0;
 for(;n<100;n++){await page.keyboard.press('Tab');if(await owner.evaluate(e=>e===document.activeElement)){reached=true;break;}}
 const box=await owner.boundingBox();assert.ok(box,'owner box exists');
 const center={x:box.x+box.width/2,y:box.y+box.height/2};
 const hit=await page.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return {id:e?.closest('[data-testid]')?.getAttribute('data-testid')||null,tag:e?.tagName||null,html:e?.outerHTML.slice(0,300)||null};},center);
 const row={label,expanded:await toggle.getAttribute('aria-expanded'),ownerFocused:reached,tabs:reached?n+1:null,box,center,hit};report.steps.push(row);await shot(label);
 return row;
}
try{
 await page.goto(pathToFileURL(path.resolve(fixture)).href,{waitUntil:'domcontentloaded'});
 assert.equal(new URL(page.url()).protocol,'file:');assert.equal(await page.locator('[data-preset-id="misconception-lorentz-work"]').getAttribute('aria-pressed'),'true');
 await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="sf-canvas"]');return !!c?.dataset.b1Viewport&&Number(c.dataset.b1Time)===0;});
 const before=await state();report.before=before;
 assert.equal(await toggle.getAttribute('aria-expanded'),'false','fresh 390 initial default closed');
 const fresh=await sample('fresh-closed');assert.equal(fresh.ownerFocused,true);assert.equal(fresh.hit.id,'direct-scalar-field-settings');
 await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 const open=await sample('user-opened');assert.equal(open.ownerFocused,true);assert.notEqual(open.hit.id,'direct-scalar-field-settings','open drawer actually covers focus target');
 await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 const closed=await sample('user-closed');assert.equal(closed.ownerFocused,true);assert.equal(closed.hit.id,'direct-scalar-field-settings');
 const after=await state();report.after=after;assert.deepEqual(after,before,'drawer and tab actions preserve initial physical inputs, t and camera');
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.status='HOLD';report.error=String(e.stack??e);try{await shot('HOLD')}catch{}}
finally{const b=Buffer.from(JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(out,'report.json'),b);console.log('B1_FRESH_REPORT_SHA256 '+hash(b));console.log('B1_FRESH_REPORT '+b);await ctx.close();await browser.close();if(report.status!=='PASS_SCOPED')process.exitCode=1;}
