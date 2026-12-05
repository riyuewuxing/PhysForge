import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='wave-vibration-coupling',out=path.resolve('artifacts/v4-w01-sonic-final-file-ink');
const ids=['supersonic-mach-cone','doppler-sonic-boundary','doppler-two-branches'];
const report={source:process.env.GITHUB_SHA,distSource:process.env.DIST_SOURCE,run:process.env.GITHUB_RUN_ID,phases:[],failure:[]};
fs.mkdirSync(out,{recursive:true});const file=n=>path.join(out,n),sha=b=>createHash('sha256').update(b).digest('hex');
const save=()=>fs.writeFileSync(file('report.json'),JSON.stringify(report,null,2)+'\n');
const T=(p,n)=>p.getByTestId(n),settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const state=(p,k)=>T(p,k).evaluate(c=>JSON.parse(c.dataset.waveRendered??'null'));
const wait=(p,k,t)=>p.waitForFunction(({k,t})=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t>=t,{k,t});
const shot=async(p,n)=>({name:n,sha:sha(await p.screenshot({path:file(n)}))});
function getArrival(s){return Math.hypot(s.probeX+2,s.receiverY)/s.waveSpeed;}
function check(s){
 assert.ok(s?.mode==='doppler'&&s.sourceSpeedRatio>=1&&s.receiverY===0);
 const close=(x,y,e=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,x+' vs '+y);
 const {t,frequency,wavelength,sourceSpeedRatio:beta,amplitude}=s;
 const c=frequency*wavelength,u=beta*c,x=s.probeX+2,pass=x/u,first=x/c;
 close(s.sourceX,-2+u*t);
 // Solve the unsquared 1D retarded equation separately on either side of the receiver.
 if(Math.abs(t-pass)<1e-7){assert.equal(Boolean(s.probeSampleDefined),false);assert.equal(s.localFrequencyHz??null,null);return;}
 const known=[];
 if(beta>1){const front=(t-first)/(1-beta);if(front>=-1e-9&&front<pass-1e-9&&front<=t)known.push({tau:Math.max(front,0),frequency:frequency/(beta-1)});}
 const back=(t+first)/(1+beta);if(back>pass+1e-9&&back<=t+1e-9)known.push({tau:back,frequency:frequency/(1+beta)});
 known.sort((a,b)=>a.tau-b.tau);
 assert.equal(s.retardedTimes.length,known.length);
 for(let i=0;i<known.length;i++){
  close(s.retardedTimes[i],known[i].tau);
  close(c*(t-known[i].tau),Math.abs(x-u*known[i].tau));
 }
 close(s.probeY,known.reduce((v,q)=>v+amplitude*Math.sin(2*Math.PI*frequency*q.tau),0),1e-6);
 if(known.length===1)close(s.localFrequencyHz,known[0].frequency,1e-6);else assert.equal(s.localFrequencyHz??null,null);
}
function timed(p,k,d,u){
 return p.evaluate(({k,d,u})=>{const q=x=>document.querySelector('[data-testid="'+x+'"]');const s=JSON.parse(q(k)?.dataset.waveRendered??'null');
 return {s,dom:Number(q(d)?.dataset.sampleTime??NaN),chart:Number(q(u)?.dataset.lastSampleT??NaN)};},{k,d,u});
}
let browser,server,origin;
async function phase(id,name,fn,offline=false){
 const q={id,name,errors:[],network:[]};report.phases.push(q);
 const c=await browser.newContext({viewport:{width:1024,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline,acceptDownloads:true});
 const p=await c.newPage();p.setDefaultTimeout(11000);
 p.on('pageerror',e=>q.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))q.network.push(r.url());});
 try{await fn(p,c,q);assert.deepEqual(q.errors,[]);assert.deepEqual(q.network,[]);q.status='REAL_WITNESS';}
 catch(e){q.status='HOLD';q.error=String(e.stack||e);report.failure.push([id,name,q.error]);q.red=await shot(p,id+'-'+name+'-red.png').catch(()=>null);}
 finally{await c.close();save();}
}
async function offline(p,c,r){
 const k='sf-canvas',n=r.id+'-stock.html',target=file(n);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',r.id,'--out',target],{stdio:'inherit',timeout:120000});
 const z=fs.readFileSync(target);r.bundle={name:n,bytes:z.length,sha:sha(z)};
 await p.addInitScript(()=>{
  const pr=CanvasRenderingContext2D.prototype,a=pr.fillText;
  pr.fillText=function(text,x,y,...rest){
   if(this.canvas.dataset.testid==='sf-canvas'&&(/^(P ·|S$)/.test(text))){
    const b=this.canvas.getBoundingClientRect(),m=this.getTransform(),g=this.measureText(text);
    const lx=(x*m.a+y*m.c+m.e)*b.width/this.canvas.width+b.left,ly=(x*m.b+y*m.d+m.f)*b.height/this.canvas.height+b.top;
    const sx=Math.abs(m.a)*b.width/this.canvas.width,sy=Math.abs(m.d)*b.height/this.canvas.height;
    const s=JSON.parse(this.canvas.dataset.waveRendered??'null'),key=JSON.stringify([s?.t,s?.sourceX]);
    if(window.inkNow?.key!==key)window.inkNow={key,glyphs:{}};
    window.inkNow.glyphs[text]={box:[lx-g.actualBoundingBoxLeft*sx,ly-g.actualBoundingBoxAscent*sy,lx+g.actualBoundingBoxRight*sx,ly+g.actualBoundingBoxDescent*sy],css:size(this.font,sy)};
   }return a.call(this,text,x,y,...rest);
  };
  const size=(font,sy)=>Number(font.match(/([\d.]+)px/)?.[1])*sy;
 });
 await p.goto(pathToFileURL(target).href);assert.equal(new URL(p.url()).protocol,'file:');await wait(p,k,0);await settle(p);
 const first=await state(p,k);check(first);assert.equal(first.t,0);
 r.preArrival={s:first,png:await shot(p,r.id+'-before-any-signal-file.png')};
 await p.getByRole('button',{name:'单步',exact:true}).press('Enter');await wait(p,k,1/60-1e-9);
 assert.ok(Math.abs((await state(p,k)).t-1/60)<1e-9);
 const t=getArrival(first)+.112,play=T(p,'sf-play-pause');await play.click();
 if(first.sourceSpeedRatio>1){
  const mid=(getArrival(first)+getArrival(first)/first.sourceSpeedRatio)/2;
  await wait(p,k,mid);await play.click();await settle(p);
  const m=await timed(p,k,'sf-wave-readouts','sf-uplot');check(m.s);
  assert.equal(m.s.retardedTimes.length,2);assert.equal(m.s.localFrequencyHz??null,null);
  assert.ok(Math.abs(m.s.t-m.dom)<1e-9&&Math.abs(m.s.t-m.chart)<1e-9);
  r.two={...m,ink:await p.evaluate(()=>window.inkNow?.glyphs),png:await shot(p,r.id+'-two-native-file.png')};
  await play.click();
 }
 await wait(p,k,t);await play.click();await settle(p);
 const x=await timed(p,k,'sf-wave-readouts','sf-uplot');check(x.s);assert.ok(Math.abs(x.s.t-x.dom)<1e-9&&Math.abs(x.s.t-x.chart)<1e-9);
  assert.equal(x.s.retardedTimes.length,1);r.after={...x,ink:await p.evaluate(()=>window.inkNow?.glyphs),png:await shot(p,r.id+'-true-offline.png')};
 const glyphs=(r.two??r.after).ink;const pInk=Object.entries(glyphs??{}).find(([k])=>k.startsWith('P ·'))?.[1],sInk=glyphs?.S;
 assert.ok(pInk&&sInk&&pInk.css>=10&&sInk.css>=10&&sInk.box[1]-pInk.box[3]>=12,'native file caption lanes exist, physically separate and readable');
 await p.getByRole('button',{name:'复位',exact:true}).press('Enter');
 await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.waveRendered??'null')?.t===0,k);await settle(p);assert.deepEqual(await state(p,k),first);
}
try{browser=await launchBrowser();
 for(const id of ids)await phase(id,'zero-network-file',offline,true);
}finally{save();await browser?.close();if(server)await new Promise(y=>server.close(y));if(report.failure.length)process.exitCode=1;}
