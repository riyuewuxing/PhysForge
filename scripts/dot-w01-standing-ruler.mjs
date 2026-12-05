import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='wave-vibration-coupling',node='standing-wave-node',anti='standing-wave-nodes';
const out='artifacts/v4-w01-standing-ruler',f=n=>path.join(out,n);fs.mkdirSync(out,{recursive:true});
const r={source:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,cases:[],errors:[]};const T=(p,k)=>p.getByTestId(k);
const save=()=>fs.writeFileSync(f('report.json'),JSON.stringify(r,null,2)+'\n');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const snap=async(p,name)=>{const b=await p.screenshot({path:f(name+'.png')});return {name,sha256:createHash('sha256').update(b).digest('hex')};};
const state=async(p,k)=>JSON.parse(await T(p,k).getAttribute('data-wave-rendered'));
const waitTime=(p,k,t)=>p.waitForFunction(({k,t})=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t>=t,{k,t});
const nodeTicks=async(p,id)=>{const chart=T(p,id);await chart.waitFor({state:'visible'});const z=JSON.parse((await chart.getAttribute('data-wave-node-ticks'))??'[]');
 assert.ok(z.some(x=>x<0)&&z.includes(0)&&z.some(x=>x>0)&&z.every(x=>Math.abs(x)<=1.2),'actual painted y ticks cover a signed physical range '+JSON.stringify(z));return z;};
const zero=s=>{assert.equal(s.probeX,1);assert.ok(Math.abs(s.probeY)+Math.abs(s.probeVy)+Math.abs(s.analyticalAmplitude)<1e-8);};
let browser,server,origin;
const page=async(name,size,offline,fn)=>{
 const c=await browser.newContext({viewport:size,locale:'zh-CN',serviceWorkers:'block',offline});
 const p=await c.newPage(),q={name,net:[],errors:[]};r.cases.push(q);p.setDefaultTimeout(10000);
 p.on('pageerror',e=>q.errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url())&&(offline||!x.url().startsWith(origin+'/')))q.net.push(x.url());});
 try{await fn(p,q);assert.deepEqual(q.errors,[]);assert.deepEqual(q.net,[]);q.status='TRUE_WITNESS';}
 catch(e){q.error=String(e.stack||e);r.errors.push([name,q.error]);await snap(p,name+'-red').catch(()=>{});}
 finally{await c.close();save();}
};
async function fileProof(p,q){
 const k='sf-canvas',plot='sf-uplot';await p.goto(pathToFileURL(path.resolve(f('standalone-node.html'))).href);await waitTime(p,k,0);zero(await state(p,k));
 const play=T(p,'sf-play-pause');await play.click();await waitTime(p,k,.41);await play.click();await settle(p);
 zero(await state(p,k));q.first={ticks:await nodeTicks(p,plot),png:await snap(p,'actual-file-node-signed')};
 await p.locator('[data-preset-id="'+anti+'"]').click();await settle(p);
 assert.equal((await state(p,k)).probeX,.5);
 await play.click();await waitTime(p,k,.35);await play.click();await settle(p);
 const active=await state(p,k);
 assert.equal(active.probeX,.5);assert.ok(Math.abs(active.probeY)>.38&&Math.abs(active.analyticalAmplitude-.9)<1e-8);
 assert.equal(await T(p,plot).getAttribute('data-wave-node-ticks'),null);
 q.sameModeAntinode={t:active.t,y:active.probeY,amplitude:active.analyticalAmplitude,png:await snap(p,'actual-same-mode-antinode')};
 await p.locator('[data-preset-id="'+node+'"]').click();await play.click();await waitTime(p,k,.30);await play.click();await settle(p);
 zero(await state(p,k));q.back=await nodeTicks(p,plot);
}
async function ordinary(p,q){
 const k='simulation-canvas',play=T(p,'topbar-transport').getByTestId('btn-play-pause');
 await p.goto(origin+'/PhysForge/?model='+model);await T(p,'preset-select').selectOption(node);await settle(p);
 const expand=T(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();
 await play.click();await waitTime(p,k,.40);await play.click();await settle(p);zero(await state(p,k));
 q.ticks=await nodeTicks(p,'uplot-container');q.png=await snap(p,'actual-web-node-signed');
}
async function story(p,q,id,step){
 await p.goto(origin+'/PhysForge/?model='+model);await T(p,'preset-select').selectOption(id);await settle(p);
 const full=T(p,'btn-fullscreen-speech');if(!await full.isVisible())await T(p,'btn-tools-menu').click();await full.click();
 await T(p,'btn-toggle-story').click();const hud=T(p,'story-hud');
 await hud.getByRole('button',{name:step===6?/等幅相向行波叠加形成驻波/:/驻波波节.*始终静止/}).click();
 const panel=T(p,'fullscreen-formula');await panel.getByText('驻波位移 · 等幅相向',{exact:true}).waitFor();await settle(p);
 q.actual=await panel.evaluate(x=>[...x.querySelectorAll('annotation')].map(n=>n.textContent));
 q.scroll=await panel.evaluate(x=>({client:x.clientWidth,scroll:x.scrollWidth}));
 assert.ok(q.actual.some(x=>x.includes('2')&&x.includes('sin(kx)')&&x.includes('cos(')));assert.ok(q.scroll.scroll<=q.scroll.client+1);
 const geometry=await p.evaluate(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.waveView??'null'));
 assert.ok(geometry?.automatic&&geometry.safe&&geometry.safe.right>geometry.safe.left);
 const actual=(await T(p,'story-progress').innerText()).trim();assert.equal(actual,step+'/13');
 q.png=await snap(p,'actual-story-law-'+step+'-'+p.viewportSize().width);
}
try{
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',node,'--out',path.resolve(f('standalone-node.html'))],{stdio:'inherit',timeout:120000});
 browser=await launchBrowser();
 await page('actual-file-node',{width:1280,height:800},true,fileProof);
}finally{save();await browser?.close();if(server)await new Promise(k=>server.close(k));if(r.errors.length)process.exitCode=1;}
