import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='em-ac-generator-rms',out='artifacts/v4-e07-synthetic-family';
fs.mkdirSync(out,{recursive:true});
const targets=[['duty-square-wave-rms','duty-square',3,/占空比可调方波有效值/],['dc-ac-superposition','dc-plus-sine',4,/直流偏置叠加正弦波有效值/],['sawtooth-wave-rms','sawtooth',6,/锯齿波.*周期端点跳变/]];
const assertClose=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const close=assertClose;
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

const rows=[],sums={};let browser,server;
const t=(p,k)=>p.getByTestId(k),settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const native=p=>p.evaluate(()=>{
 const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas');
 const box=k=>{const z=q(k)?.getBoundingClientRect();return z?.width&&z?.height?[z.left,z.top,z.right,z.bottom]:null;};
 return {s:JSON.parse(c.dataset.generatorRendered??'null'),view:JSON.parse(c.dataset.generatorView??'null'),dom:Number(q('generator-readouts')?.dataset.sampleTime??NaN),plot:Number(q('uplot-container')?.dataset.lastSampleT??NaN),ink:window.genInk??[],
  boxes:Object.fromEntries(['simulation-canvas','fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock'].map(k=>[k,box(k)]))};
});
const capture=async(p,n)=>{const f=n+'.png';sums[f]=createHash('sha256').update(await p.screenshot({path:path.join(out,f)})).digest('hex');};
const ix=(a,b)=>b?Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1])):0;
function ink(){
 const ctx=CanvasRenderingContext2D.prototype,a=ctx.fillText,b=ctx.fillRect,c=ctx.clearRect;
 const is=x=>x.canvas.dataset.testid==='simulation-canvas';
 const reset=(x,q)=>{const z=x.canvas.getBoundingClientRect();if(is(x)&&q[0]===0&&q[1]===0&&q[2]>=z.width-1&&q[3]>=z.height-1)window.genInk=[];};
 ctx.fillRect=function(...q){reset(this,q);return b.apply(this,q);};
 ctx.clearRect=function(...q){reset(this,q);return c.apply(this,q);};
 ctx.fillText=function(text,x,y,...extra){
  if(is(this)&&typeof text==='string'&&text.trim()){
   const z=this.canvas.getBoundingClientRect(),m=this.getTransform(),q=this.measureText(text),sx=z.width/this.canvas.width,sy=z.height/this.canvas.height;
   const yy=z.top+(m.b*x+m.d*y+m.f)*sy,xx=z.left+(m.a*x+m.c*y+m.e)*sx;
   (window.genInk??=[]).push({text,px:Number(this.font.match(/([\d.]+)px/)?.[1])*m.d*sy,rect:[xx-q.actualBoundingBoxLeft*m.a*sx,yy-q.actualBoundingBoxAscent*m.d*sy,xx+q.actualBoundingBoxRight*m.a*sx,yy+q.actualBoundingBoxDescent*m.d*sy]});
  }return a.call(this,text,x,y,...extra);
 };
}
const readInk=o=>o.ink.map(q=>({...q,over:Object.entries(o.boxes).filter(([k])=>['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud'].includes(k)).map(([k,b])=>[k,ix(q.rect,b)]).filter(([,x])=>x>.5)}));
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:process.env.GITHUB_SHA,rows,sums,directedOld:[47067855050,15700760540]},null,2));
try {
 const h=await startDistServer();server=h.server;browser=await launchBrowser();
 for(const width of [1024,3840]){
  const ctx=await browser.newContext({viewport:{width,height:width*9/16},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  await ctx.addInitScript(ink);
  for(const [id,mode,story,caption] of targets){
   const p=await ctx.newPage(),r={id,mode,story,width,failures:[],outside:[],errors:[]};rows.push(r);p.setDefaultTimeout(10000);
   p.on('pageerror',e=>r.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&!q.url().startsWith(h.origin+'/'))r.outside.push(q.url());});
   try{
    await p.goto(h.origin+'/PhysForge/?model='+model);await t(p,'preset-select').selectOption(id);await settle(p);
    if(width===1024){
     const button=t(p,'btn-expand-oscilloscope');if(await button.isVisible())await button.click();
     const play=t(p,'topbar-transport').getByTestId('btn-play-pause');await play.click();
     r.active=await p.evaluate(async()=>{
      const q=k=>document.querySelector('[data-testid="'+k+'"]'),a=[];let last=-1,start=performance.now();
      for(;;){const s=JSON.parse(q('simulation-canvas')?.dataset.generatorRendered??'null');
       if(s&&s.t>last){last=s.t;a.push([s,Number(q('generator-readouts')?.dataset.sampleTime??NaN),Number(q('uplot-container')?.dataset.lastSampleT??NaN)]);}
       if(last>=.57)return a;
       if(performance.now()-start>4500)throw Error('actual active window timed out');
       await new Promise(requestAnimationFrame);
      }
     });await play.click();await settle(p);r.active.forEach(([z])=>expected(z,mode));
     r.clockLag=Math.max(...r.active.filter(x=>x[0].t>0).flatMap(([s,d,u])=>[Math.abs(s.t-d),Math.abs(s.t-u)]));
     await capture(p,width+'-'+id+'-actual-ordinary');await t(p,'preset-select').selectOption(targets.find(x=>x[0]!==id)[0]);await t(p,'preset-select').selectOption(id);
    }
    const full=t(p,'btn-fullscreen-speech');if(!await full.isVisible())await t(p,'btn-tools-menu').click();await full.click();
    await t(p,'btn-toggle-story').click();await t(p,'story-hud').getByRole('button',{name:caption}).click();await settle(p);
    r.initial=await native(p);r.initial.ink=readInk(r.initial);
    assert.equal((await t(p,'story-progress').innerText()).trim(),story+'/6');
    assert.equal(r.initial.s.waveform,mode);expected(r.initial.s,mode);
    r.formula=await t(p,'fullscreen-formula').locator('annotation').allTextContents();
    await capture(p,width+'-'+id+'-actual-story-initial');
    const play=t(p,'fullscreen-controls').getByTestId('btn-play-pause');await play.click();
    await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.generatorRendered).t>.295);
    await play.click();await settle(p);r.held=await native(p);r.held.ink=readInk(r.held);expected(r.held.s,mode);
    await capture(p,width+'-'+id+'-actual-story-held');
    assert.deepEqual(r.errors,[]);assert.deepEqual(r.outside,[]);
    assert.ok(r.initial.ink.length>=4&&r.held.ink.length>=4);
    if(r.initial.ink.some(x=>x.over.length)||r.held.ink.some(x=>x.over.length))r.failures.push('TRUE_HOST_INK_OVERLAP');
    if(width===3840&&r.held.ink.some(x=>x.px>0&&x.px<20))r.failures.push('UHD_NATIVE_INK_SMALL');
    if(width===1024&&(!(r.active.length>=20)||!(r.clockLag<1e-9)))r.failures.push('TRUE_ACTIVE_CLOCK_GAP');
   }catch(e){r.error=String(e.stack??e);await capture(p,width+'-'+id+'-red').catch(()=>null);}
   finally{await p.close();save();}
  }await ctx.close();
 }
}finally{save();await browser?.close();if(server)await new Promise(r=>server.close(r));if(rows.some(x=>x.error||x.failures.length))process.exitCode=1;}
