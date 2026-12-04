import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e04-ideal-wide-connector';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const stamp=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
assert.equal(stamp.source,process.env.GITHUB_SHA);
const report={source:stamp,scope:'E04 ideal capacitor unchanged handle geometry and wide velocity paint only',rows:[],errors:[],external:[]};
const {server,origin}=await startDistServer();
let browser;
try{
 browser=await launchBrowser();report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
 await page.addInitScript(()=>{
  const p=CanvasRenderingContext2D.prototype, fill=p.fillRect,text=p.fillText,stroke=p.stroke,move=p.moveTo,line=p.lineTo,begin=p.beginPath;
  const is=c=>c.canvas.dataset.testid==='simulation-canvas';
  window.__cue={lines:[],labels:[],path:[]};
  p.fillRect=function(x,y,w,h){const t=this.getTransform();if(is(this)&&x===0&&y===0&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2){window.__cue.lines=[];window.__cue.labels=[];}return fill.apply(this,arguments);};
  p.beginPath=function(){if(is(this))window.__cue.path=[];return begin.apply(this,arguments);};
  p.moveTo=function(x,y){if(is(this))window.__cue.path.push([x,y]);return move.apply(this,arguments);};
  p.lineTo=function(x,y){if(is(this))window.__cue.path.push([x,y]);return line.apply(this,arguments);};
  p.stroke=function(){if(is(this)&&Math.abs(this.lineWidth-1.6)<1e-4&&this.getLineDash().length===2&&['#166534','#4ade80'].includes(this.strokeStyle)){
   window.__cue.lines.push({points:window.__cue.path.slice(),color:this.strokeStyle,dash:this.getLineDash(),width:this.lineWidth});
  }return stroke.apply(this,arguments);};
  p.fillText=function(t,x,y,...a){if(is(this)&&/^(v =|F外=)/.test(t)){
   const m=this.measureText(t);window.__cue.labels.push({text:t,x,y,font:this.font,box:{left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent}});
  }return text.call(this,t,x,y,...a);};
 });
 await page.goto(origin+'/PhysForge/?model=em-induction-double-rod');
 await page.getByTestId('preset-select').selectOption('single-rod-ideal-cap-constant-force');
 const canvas=page.getByTestId('simulation-canvas'),step=page.getByTestId('btn-step');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered'));
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.current===1);
 for(let i=1;i<=30;i++){await step.click();await page.waitForFunction(n=>Math.abs((JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t??-1)-n/60)<1e-9,i);}
 const state=await read();
 assert.ok(Math.abs(state.t-.5)<1e-9&&Math.abs(state.x1-1.25)<1e-9);
 const selectTheme=async target=>{if(await page.locator('html').getAttribute('data-theme')!==target){
  await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,target);
  if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
 }};
 const verify=async(name,minimum)=>{
  await settle(); const v=await page.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]');const b=c.getBoundingClientRect();
   return {x:b.x,y:b.y,labels:window.__cue.labels,lines:window.__cue.lines,view:JSON.parse(c.dataset.inductionView||'null')};
  });
  assert.deepEqual(await read(),state);
  const n=v.labels.find(l=>l.text==='F外=4.0N'),s=v.labels.find(l=>l.text==='v = 1.00 m/s');
  assert.ok(n&&s&&v.lines.length===1,JSON.stringify(v));
  assert.equal(v.lines[0].points.length,2);const [a,b]=v.lines[0].points;
  const w=v.lines[0].width/2, box={left:Math.min(a[0],b[0])-w,right:Math.max(a[0],b[0])+w,top:Math.min(a[1],b[1])-w,bottom:Math.max(a[1],b[1])+w};
  const gap=Math.max(s.box.left-box.right,box.left-s.box.right,s.box.top-box.bottom,box.top-s.box.bottom);
  const image=name+'.png',png=await page.screenshot({path:path.join(out,image)});
  report.rows.push({name,image,sha256:sha(png),gap,s,n,lines:v.lines,canvas:[v.x,v.y],view:v.view});
  assert.ok(gap>=minimum,JSON.stringify({gap,name,s,box}));
  return {x:v.x+b[0],y:v.y+b[1],connector:v.lines[0],speed:s};
 };
 await page.setViewportSize({width:3840,height:2160});
 for(const theme of ['chalkboard','projector']){
  await selectTheme(theme);await page.getByTestId('btn-fullscreen-speech').click();
  const idle=await verify(theme+'-idle',4);
  await page.mouse.move(idle.x,idle.y);const hover=await verify(theme+'-hover',4);
  assert.deepEqual(hover.connector,idle.connector);assert.deepEqual(hover.speed,idle.speed);
  await page.getByTestId('btn-exit-fullscreen-speech').click();
 }
 assert.equal(report.errors.length,0);assert.equal(report.external.length,0);
 report.status='PASS_STOCK_IDEAL_WIDE_CONNECTOR_NOT_STRICT';
}catch(e){report.error=e.stack;throw e}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(browser)await browser.close();await new Promise(r=>server.close(r));}
