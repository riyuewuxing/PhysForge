import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='em-ac-generator-rms',out='artifacts/v4-e07-synthetic-files',targets=[['duty-square-wave-rms','duty-square'],['dc-ac-superposition','dc-plus-sine'],['sawtooth-wave-rms','sawtooth']];
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex'),file=n=>path.join(out,n),T=(p,k)=>p.getByTestId(k);
const shot=async(p,n)=>({n,sha:sha(await p.screenshot({path:file(n)}))});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const close=(x,y,e)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<e,x+' vs '+y);
const volts=4*Math.PI,f=2,R=10,T=1/f,w=2*Math.PI*f;

function expected(s,mode){
 const {t}=s,n=Math.floor(f*t),p=f*t-n,v=volts*Math.sin(w*t),sinInt=t/2-Math.sin(2*w*t)/(4*w);
 let u,rms,q;
 switch(mode){
  case 'sine':case 'full-wave':u=mode==='sine'?v:Math.abs(v);rms=volts/Math.SQRT2;q=volts**2*sinInt/R;break;
  case 'half-wave':{
   const a=Math.min(p,.5);u=Math.max(0,v);rms=volts/2;q=volts**2/(R*f)*(n/4+a/2-Math.sin(4*Math.PI*a)/(8*Math.PI));break;
  }
  case 'duty-square':u=p<.25?volts:0;rms=volts/2;q=volts**2/(R*f)*(n*.25+Math.min(p,.25));break;
  case 'sawtooth':u=volts*(2*p-1);rms=volts/Math.sqrt(3);q=volts**2/(R*f)*(n/3+4*p**3/3-2*p**2+p);break;
  case 'dc-plus-sine':u=10+v;rms=Math.hypot(10,volts/Math.SQRT2);q=(100*t+20*volts*(1-Math.cos(w*t))/w+volts**2*sinInt)/R;break;
  default:throw Error(mode);
 }
 const flux=.1*Math.cos(w*t);
 for(const [k,a] of Object.entries({referencePhase:p,uInstV:u,uRmsV:rms,currentA:u/R,pInstW:u*u/R,pAvgW:rms*rms/R,jouleHeatJ:q,
  sourceEmfV:v,fluxWb:flux,fluxLinkageWbTurn:10*flux,freqHz:f,loadR:R}))close(s[k],a,1e-6);
}

const read=(p,offline)=>p.evaluate(f=>{const q=k=>document.querySelector('[data-testid="'+k+'"]');return {s:JSON.parse(q(f?'sf-canvas':'simulation-canvas')?.dataset.generatorRendered??'null'),
 dom:Number(q(f?'sf-generator-readouts':'generator-readouts')?.dataset.sampleTime??NaN),
 t:Number(q(f?'sf-uplot':'uplot-container')?.dataset.lastSampleT??NaN)}},offline);
const wait=(p,offline,t)=>p.waitForFunction(({f,t})=>JSON.parse(document.querySelector('[data-testid="'+(f?'sf-canvas':'simulation-canvas')+'"]')?.dataset.generatorRendered??'null')?.t>=t,{f:offline,t});
const report={source:process.env.GITHUB_SHA,distSource:process.env.DIST_SOURCE,rows:[]};let browser,server,origin;
async function phase(id,mode,offline,fn){
 const c=await browser.newContext({viewport:{width:offline?1024:1280,height:offline?800:720},offline,acceptDownloads:true,locale:'zh-CN',serviceWorkers:'block'});
 const p=await c.newPage(),r={id,mode,offline,net:[],errors:[]};report.rows.push(r);
 p.setDefaultTimeout(10000);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{if(/^https?:/.test(q.url())&&(offline||!q.url().startsWith(origin+'/')))r.net.push(q.url());});
 try{await fn(p,c,r);assert.deepEqual(r.net,[]);assert.deepEqual(r.errors,[]);r.status='NATIVE_WITNESSED';}
 catch(e){r.error=String(e.stack||e);r.red=await shot(p,id+(offline?'-file':'-web')+'-red.png').catch(()=>null);process.exitCode=1;}
 finally{await c.close();fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2));}
}
async function online(p,c,r){
 await p.goto(origin+'/PhysForge/?model='+model);await T(p,'preset-select').selectOption(r.id);await settle(p);
 const first=(await read(p,false)).s;assert.equal(first.waveform,r.mode);expected(first,r.mode);
 const d=await c.newCDPSession(p),dir=file(r.id+'-native');fs.mkdirSync(dir,{recursive:true});r.frames=[];
 d.on('Page.screencastFrame',({data,metadata,sessionId})=>{void d.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});const z=Buffer.from(data,'base64'),n=String(r.frames.length).padStart(3,'0')+'.jpg';fs.writeFileSync(path.join(dir,n),z);r.frames.push([n,metadata.timestamp,sha(z)]);});
 const run=T(p,'topbar-transport').getByTestId('btn-play-pause');
 await d.send('Page.startScreencast',{format:'jpeg',quality:79,maxWidth:1280,maxHeight:720,everyNthFrame:1});
 try{await run.click();await wait(p,false,.58);await run.click();}
 finally{await d.send('Page.stopScreencast').catch(()=>{});await d.detach().catch(()=>{});}
 await settle(p);const held=(await read(p,false)).s;expected(held,r.mode);
 assert.ok(held.t>=.58&&new Set(r.frames.map(v=>v[2])).size>=20);
 const layer=p.getByRole('checkbox',{name:'实际电压/功率与等面积平均功率'});
 if(!await layer.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
 const raster=async()=>{await p.mouse.move(17,18);await settle(p);return sha(await T(p,'simulation-canvas').evaluate(c=>c.toDataURL('image/png')));};
 const a=await raster();await layer.uncheck();const b=await raster();await layer.check();const z=await raster();r.layer=[a,b,z];
 assert.notEqual(a,b);assert.equal(a,z);assert.deepEqual((await read(p,false)).s,held);
 if(r.mode==='duty-square'){
  const d=T(p,'param-slider-dutyCycleD');if(!await d.isVisible())await p.locator('[data-testid="right-control-panel"] summary').filter({hasText:'更多参数与图层'}).first().click();
  await d.press('ArrowRight');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.generatorRendered)?.dutyCycleD===.3);await settle(p);
  r.trustedD=(await read(p,false)).s;close(r.trustedD.uRmsV,volts*Math.sqrt(.3),1e-7);
  await d.press('ArrowLeft');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.generatorRendered)?.dutyCycleD===.25);await settle(p);
 }
 if(await T(p,'btn-export-studio').isVisible())await T(p,'btn-export-studio').click();
 else{await T(p,'btn-tools-menu').click();await T(p,'btn-export-studio-menu').click();}
 await T(p,'tab-export-svg').click();await T(p,'svg-preview-box').locator('svg').first().waitFor({state:'visible'});
 const [svg]=await Promise.all([p.waitForEvent('download'),T(p,'btn-download-svg').click()]),pathName=file(r.id+'.svg');
 await svg.saveAs(pathName);const q=await c.newPage();await q.setViewportSize({width:900,height:520});await q.goto(pathToFileURL(path.resolve(pathName)).href);await settle(q);
 r.svg={sha:sha(fs.readFileSync(pathName)),original:await shot(q,r.id+'-native-worksheet.png'),mark:await q.evaluate(()=>{
  const s=document.querySelector('svg');return {text:[...s.querySelectorAll('text')].map(t=>t.textContent),lines:s.querySelectorAll('polyline').length,bitmap:s.querySelectorAll('image').length,dashes:s.querySelectorAll('line[stroke-dasharray]').length};})};
 assert.ok(r.svg.mark.lines>=2&&!r.svg.mark.bitmap&&r.svg.mark.dashes>=1);
 assert.ok(!r.svg.mark.text.some(t=>/线圈|源 e =/.test(t)));
}
async function offline(p,c,r){
 const fn=path.resolve(file(r.id+'-actual.html'));
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',r.id,'--out',fn],{stdio:'inherit',timeout:120000});
 const b=fs.readFileSync(fn);r.html={sha:sha(b),bytes:b.length};
 await p.goto(pathToFileURL(fn).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,true,0);await settle(p);
 const first=(await read(p,true)).s;assert.equal(first.waveform,r.mode);expected(first,r.mode);assert.equal(first.t,0);
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await wait(p,true,.016);await settle(p);
 const next=await read(p,true);close(next.s.t,1/60,1e-9);expected(next.s,r.mode);close(next.s.t,next.t,1e-9);close(next.s.t,next.dom,1e-9);
 assert.equal(await T(p,'sf-generator-sourceEmfV').count(),0);
 r.visible=await T(p,'sf-generator-readouts').innerText();assert.ok(r.visible.includes('不是该线圈直接输出'));
 r.original=await shot(p,r.id+'-actual-offline.png');
 await p.getByRole('button',{name:'复位',exact:true}).press('Enter');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset.generatorRendered)?.t===0);await settle(p);assert.deepEqual((await read(p,true)).s,first);
}
try{
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();
 for(const [id,mode] of targets)await phase(id,mode,false,online);
 for(const [id,mode] of targets)await phase(id,mode,true,offline);
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));}
