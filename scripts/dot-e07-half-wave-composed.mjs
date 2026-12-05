import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e07-half-wave-composed',model='em-ac-generator-rms',preset='half-wave-rectifier-rms';
fs.mkdirSync(out,{recursive:true});const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),cases:[],errors:[],status:'HOLD'};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<5;n++)await new Promise(requestAnimationFrame)});
const cap=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(c.dataset.generatorRendered),v=JSON.parse(c.dataset.generatorView),b=c.getBoundingClientRect(),ppm=.24*Math.min(v.width,v.height)*v.scale;
 const r=id=>{const a=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return a?{l:a.left,r:a.right,t:a.top,b:a.bottom}:null;};
 const x=x=>b.left+(.45*v.width+v.offsetX+x*ppm)*b.width/v.width,y=y=>b.top+(.5*v.height+v.offsetY-y*ppm)*b.height/v.height;
 return {s,v,ppm,body:{l:x(v.bounds.minX),r:x(v.bounds.maxX),t:y(v.bounds.maxY),b:y(v.bounds.minY)},canvas:r('simulation-canvas'),formula:r('fullscreen-formula'),title:r('fullscreen-title'),right:r('right-control-panel'),controls:r('fullscreen-controls'),hud:r('story-hud')};
});
const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.t-b.b,b.t-a.b);
const snap=async(p,n)=>{const file=n+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(out,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
let b,server;
try{
 const s=await startDistServer();server=s.server;b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1}),p=await c.newPage(),cdp=await c.newCDPSession(p);
 const id=k=>p.getByTestId(k);p.on('pageerror',e=>report.errors.push(e.message));
 await p.goto(s.origin+'/PhysForge/?model='+model);await id('preset-select').selectOption(preset);await settle(p);
 const more=id('btn-expand-oscilloscope');if(await more.isVisible())await more.click();
 const val=id('btn-toggle-formula-values');if(await val.getAttribute('aria-pressed')!=='true')await val.click();
 const top=id('topbar-transport'),play=top.getByTestId('btn-play-pause');
 report.frames=[];
 cdp.on('Page.screencastFrame',async ({sessionId,data,metadata})=>{
  await cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  const b=Buffer.from(data,'base64'),f='raw-'+String(report.frames.length+1).padStart(3,'0')+'.jpg';
  fs.writeFileSync(path.join(out,f),b);report.frames.push({f,sha256:createHash('sha256').update(b).digest('hex'),epoch:metadata.timestamp});
 });
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:90,maxWidth:1280,maxHeight:720,everyNthFrame:1});await play.click();
 const samples=await p.evaluate(()=>new Promise((ok,no)=>{
   let last=-1,out=[],ttl=performance.now()+6500;
   const q=k=>document.querySelector('[data-testid="'+k+'"]');
   const V=k=>parseFloat(q('generator-'+k)?.innerText??'');
   function run(x){
    const s=JSON.parse(q('simulation-canvas')?.dataset.generatorRendered??'null');
    if(s&&s.t>last){last=s.t;out.push({s,clock:Number(q('generator-readouts')?.dataset.sampleTime),plot:Number(q('uplot-container')?.dataset.lastSampleT),u:V('uInstV'),p:V('pInstW'),ms:x});}
    if(last>=1.078)ok(out);else if(x>=ttl)no(new Error('actual voltage did not complete two source periods'));else requestAnimationFrame(run);
   }requestAnimationFrame(run);
 }));
 await cdp.send('Page.stopScreencast');await play.click();await settle(p);
 fs.writeFileSync(path.join(out,'real-native-cycle-controls.json'),JSON.stringify(samples));
 let geometryError=0,negative=0,positive=0;
 for(const q of samples){const s=q.s,e=4*Math.PI*Math.sin(4*Math.PI*s.t),v=Math.max(0,e);geometryError=Math.max(geometryError,Math.abs(s.sourceEmfV-e),Math.abs(s.uInstV-v),Math.abs(s.pInstW-v*v/10));
  if(e<-.1){negative++;assert.equal(s.uInstV,0);}if(e>.1)positive++;
 }
 report.cycle={n:samples.length,range:[samples[0].s.t,samples.at(-1).s.t],negative,positive,geometryError,uniqueNative:new Set(report.frames.map(v=>v.sha256)).size,
  plotLag:Math.max(...samples.map(v=>Math.abs(v.s.t-v.plot))),
  domLag:Math.max(...samples.map(v=>Math.abs(v.s.t-v.clock)))};
 assert.ok(samples.length>=52&&negative>=20&&positive>=20&&geometryError<1e-8&&report.cycle.uniqueNative>=35);
 await id('preset-select').selectOption('sine-ac-neutral-plane');await id('preset-select').selectOption(preset);await settle(p);
 await play.click();await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.generatorRendered??'null');return s?.t>=.32&&s.t<=.44;});await play.click();await settle(p);
 const a=await cap(p);assert.ok(a.s.sourceEmfV<0);assert.equal(a.s.uInstV,0);
 const menu=id('btn-tools-menu'),sel=id('select-reference-frame'),tools=id('tools-menu');
 await menu.click();await sel.selectOption('coil-frame');if(await tools.isVisible())await menu.click();await settle(p);
 const k=await cap(p);report.coil={ground:a,coil:k,original:await snap(p,'01-final-coil-native-true')};
 assert.deepEqual(k.s,a.s);assert.equal(k.v.scale,a.v.scale);assert.ok(Math.abs((k.v.offsetX-a.v.offsetX)-1.45*a.ppm)<.2);
 assert.ok(gap(k.body,k.right)>=40);
 await menu.click();await sel.selectOption('ground');if(await tools.isVisible())await menu.click();await settle(p);
 const ret=await cap(p);assert.deepEqual(ret.v,a.v);assert.deepEqual(ret.s,a.s);
 await p.setViewportSize({width:1024,height:576});await id('btn-fullscreen-speech').click();await id('btn-toggle-story').click();
 const hud=id('story-hud');await hud.getByRole('button',{name:/第 2 镜/}).click();await settle(p);
 const phase=await cap(p);assert.equal(phase.v.stockStory,true);assert.ok(gap(phase.body,phase.formula)>12);
 const form=id('fullscreen-formula');report.formula=await form.locator('annotation').allTextContents();
 assert.ok(report.formula.some(x=>x.includes('max')&&x.includes('T_u')));
 report.story={phase,file:await snap(p,'02-final-composed-real-1024-story')};
 await c.close();assert.deepEqual(report.errors,[]);report.status='ACTUAL_COMPOSED_PARTIAL_REQUIRES_ORIGINAL_REVIEW';
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
