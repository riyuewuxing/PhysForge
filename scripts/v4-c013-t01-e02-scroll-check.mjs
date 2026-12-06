import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';
const origin='artifacts/c013-t01-e02-offline-fit',out='artifacts/c013-t01-e02-scroll-check';
const prev=JSON.parse(fs.readFileSync(origin+'/report.json','utf8'));
assert.equal(prev.source,'389d9f22118f8bb25e094aa40e64db9af19dfde5');assert.equal(prev.status,'PASS_SCOPED');assert.equal(prev.rows.length,24);
const html=path.resolve(origin,'em-capacitor-millikan.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const ids=[...new Set(prev.rows.map(x=>x.id))];
const report={testedHtmlSource:prev.source,htmlSha256:sha(fs.readFileSync(html)),auditSource:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,rows:[],errors:[],external:[],status:'RUNNING'};
fs.mkdirSync(out,{recursive:true});
const b=await launchBrowser();
try{
for(const viewport of [{width:1024,height:571},{width:1280,height:720},{width:390,height:844}]){
 const ctx=await b.newContext({viewport,deviceScaleFactor:viewport.width===390?2:1,offline:true,locale:'zh-CN',serviceWorkers:'block'});
 const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.external.push(r.url())});
 try{
 await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
 const canvas=page.getByTestId('sf-canvas'),toggle=page.getByTestId('sf-toggle-parameters');
 await page.getByRole('button',{name:'黑板深蓝',exact:true}).click();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
 for(const id of ids){
 if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
 await page.getByTestId('sf-parameter-panel').locator('[data-preset-id="'+id+'"]').click();
 if(viewport.width===390)await toggle.click();
 await canvas.scrollIntoViewIfNeeded();
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const v=await canvas.evaluate(c=>JSON.parse(c.dataset.capacitorView)),top=v.boxes.find(x=>x.id==='top-plate');
 const topWidth=top.right-top.left-4;assert.ok(topWidth>=80,id+' projector plate width');
 for(const x of v.boxes)assert.ok(x.left>=v.safe.left-1&&x.right<=v.safe.right+1&&x.top>=v.safe.top-1&&x.bottom<=v.safe.bottom+1,JSON.stringify({id,viewport,x}));
 await page.screenshot({path:path.join(out,viewport.width+'-'+id+'-projector.png'),animations:'disabled'});
 await page.getByRole('button',{name:'单步',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset.capacitorRendered).t>0);
 const plot=page.getByTestId('sf-uplot');await plot.scrollIntoViewIfNeeded();
 const q=await plot.evaluate(c=>({rect:c.getBoundingClientRect().toJSON(),scroll:c.closest('section').scrollTop,t:Number(c.dataset.lastSampleT),samples:Number(c.dataset.sampleCount)}));
 assert.ok(q.rect.top>=-1&&q.rect.bottom<=viewport.height+1&&q.samples>=2&&q.t>0,JSON.stringify({id,viewport,q}));
 await page.screenshot({path:path.join(out,viewport.width+'-'+id+'-plot.png'),animations:'disabled'});
 report.rows.push({id,viewport,topWidth,plot:q});
 await page.getByRole('button',{name:'复位',exact:true}).click();
 }
 }finally{await ctx.close();}
}
assert.equal(report.rows.length,24);assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);report.status='PASS_SCOPED';
}finally{await b.close();fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
