// Actual E01 dipole source-caption / marker audit. Educational point charge presets only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA, model='em-electrostatic-field',vp={width:1024,height:768};
const opposite='dipole-opposite-charges',equal='equal-same-sign-charges';
const cases=[{id:'opposite',preset:opposite,q:[3,-3],idle:false},{id:'equal',preset:equal,q:[3,3],idle:false},{id:'equal-nonstock',preset:equal,q:[2,2],idle:true}];
const fixtures={'opposite':'artifacts/e01-dipole-fixtures/opposite.html','equal':'artifacts/e01-dipole-fixtures/equal.html'};
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.match(source??'',/^[0-9a-f]{40}$/);
const out='artifacts/e01-dipole-contract';
fs.mkdirSync(out,{recursive:true});
const report={source,run:process.env.GITHUB_RUN_ID,viewport:vp,rows:[],images:{},errors:[],
  fixtures:Object.fromEntries(Object.entries(fixtures).map(([k,f])=>{const b=fs.readFileSync(f);return [k,{bytes:b.length,sha256:sha(b)}];})),
  scope:'two authored classroom stocks and same-positive magnitudes only; native Canvas source glyphs, cursor/layer gates, normalized analytic field; no time advancement'};
const server=await startDistServer(),browser=await launchBrowser();
report.browser=browser.version();
const near=(a,b,t=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t;
const paint=async page=>{await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.waitForTimeout(65);};

async function install(ctx,id){
 await ctx.addInitScript(id=>{
  const p=CanvasRenderingContext2D.prototype,frames=new WeakMap(),state=c=>{
   if(!frames.has(c))frames.set(c,{glyphs:[],arcs:[],last:[]});
   return frames.get(c);
  };
  const yes=c=>c.canvas.dataset.testid===id;
  const methods=Object.fromEntries(['clearRect','fillRect','beginPath','arc','fill','stroke','fillText'].map(k=>[k,p[k]]));
  window.e01DipoleContracts=c=>{
   const f=frames.get(c);
   return f?{glyphs:f.glyphs,arcs:f.arcs,clearedFrame:f.clearedFrame}:null;
  };
  p.clearRect=function(...xs){
   const val=methods.clearRect.apply(this,xs);
   if(yes(this))state(this.canvas).glyphs=[],state(this.canvas).arcs=[],state(this.canvas).last=[];
   return val;
  };
  p.fillRect=function(x,y,w,h,...rest){
   const val=methods.fillRect.call(this,x,y,w,h,...rest);
   if(yes(this)&&Math.abs(x)<1e-6&&Math.abs(y)<1e-6){
    const t=this.getTransform();
    if(w*Math.abs(t.a)>=this.canvas.width*.96&&h*Math.abs(t.d)>=this.canvas.height*.96){
     const f=state(this.canvas);
     f.glyphs=[];f.arcs=[];f.last=[];f.clearedFrame=(f.clearedFrame??0)+1;
    }
   }
   return val;
  };
  p.beginPath=function(...xs){if(yes(this))state(this.canvas).last=[];return methods.beginPath.apply(this,xs);};
  p.arc=function(x,y,r,start,end,...rest){
   const val=methods.arc.call(this,x,y,r,start,end,...rest);
   if(yes(this)&&Math.abs(end-start)>=2*Math.PI-.03){
    const t=this.getTransform(),p0=t.transformPoint(new DOMPoint(x,y)),pr=t.transformPoint(new DOMPoint(x+r,y));
    state(this.canvas).last.push({x:p0.x,y:p0.y,rad:Math.hypot(pr.x-p0.x,pr.y-p0.y)});
   }
   return val;
  };
  for(const kind of ['fill','stroke'])p[kind]=function(...args){
   const val=methods[kind].apply(this,args);
   if(yes(this)){
    const f=state(this.canvas),style=kind==='fill'?this.fillStyle:this.strokeStyle;
    if(typeof style==='string')for(const arc of f.last)f.arcs.push({...arc,kind,style});
    if(f.arcs.length>400)f.arcs.splice(0,f.arcs.length-200);
   }
   return val;
  };
  p.fillText=function(text,x,y,...args){
   const val=methods.fillText.call(this,text,x,y,...args);
   if(yes(this)){
    const t=this.getTransform(),at=t.transformPoint(new DOMPoint(x,y));
    const m=this.measureText(text);
    const extent=[new DOMPoint(x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),
      new DOMPoint(x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent)].map(q=>t.transformPoint(q));
    const f=state(this.canvas);f.glyphs.push({text,x:at.x,y:at.y,font:this.font,fill:this.fillStyle,
      bounds:{l:Math.min(extent[0].x,extent[1].x),r:Math.max(extent[0].x,extent[1].x),
        t:Math.min(extent[0].y,extent[1].y),b:Math.max(extent[0].y,extent[1].y)}});
    if(f.glyphs.length>300)f.glyphs.splice(0,f.glyphs.length-150);
   }
   return val;
  };
 },id);
}
async function parameterPanel(r,open){
 if(r.file){
  const t=r.page.getByTestId('sf-toggle-parameters');
  if((await t.getAttribute('aria-expanded')==='true')!==open)await t.click();
  return;
 }
 const p=r.page.getByTestId('right-control-panel');
 if(!open){
  if(await p.isVisible())await r.page.getByTestId('btn-close-parameter-panel').click();
  return;
 }
 if(!await p.isVisible()){await r.page.getByTestId('btn-tools-menu').click();await r.page.getByTestId('btn-tools-parameter-panel').click();}
 const d=p.locator('details').filter({hasText:'更多参数与图层'}).first();
 if(!(await d.evaluate(el=>el.open)))await d.locator('summary').click();
}
async function toggleParticle(r,want){
 await parameterPanel(r,true);
 const c=r.file?r.page.getByTestId('sf-layer-particle'):
   r.page.locator('label').filter({hasText:'试探粒子及轨迹'}).first().locator('input[type=checkbox]');
 if(await c.isChecked()!==want)await c.click();
 assert.equal(await c.isChecked(),want);
 await parameterPanel(r,false);await r.canvas.scrollIntoViewIfNeeded();await paint(r.page);
}
async function setNonstock(r){
 await parameterPanel(r,true);
 for(const key of ['q1MicroC','q2MicroC']){
  const c=r.page.getByTestId((r.file?'sf-param-':'param-slider-')+key);
  await c.scrollIntoViewIfNeeded();await c.focus();await c.press('ArrowLeft');await c.press('ArrowLeft');
  assert.ok(near(Number(await c.inputValue()),2),key+' exact +2 classroom scale');
 }
 await parameterPanel(r,false);
}
async function evidence(r){
 await paint(r.page);
 const out=await r.canvas.evaluate(canvas=>{
  const frame=JSON.parse(canvas.dataset.electroRendered),view=JSON.parse(canvas.dataset.electroView),rect=canvas.getBoundingClientRect();
  const m=Math.min(view.width,view.height)*.24*view.scale;
  const draw=window.e01DipoleContracts(canvas);
  const pt=(x,y)=>({x:(.45*view.width+view.offsetX+x*m)*canvas.width/view.width,
    y:(.5*view.height+view.offsetY-y*m)*canvas.height/view.height});
  const direct=[-1.2,1.2].map(x=>pt(x,0));
  const glyph=direct.map(p=>{
   const local=q=>Math.hypot(q.x-p.x,q.y-p.y)<1.7;
   const g=draw.glyphs.findLast(q=>local(q)&&['+','−'].includes(q.text));
   const shapes=draw.arcs.filter(q=>local(q)&&q.rad>4);
   const intrinsic=shapes.findLast(a=>a.kind==='fill'&&(a.style==='#fb7185'||a.style==='#38bdf8'));
   const overlay=shapes.some(a=>a.kind==='stroke'&&a.style==='#ffffff');
   const screen={x:rect.left+p.x*rect.width/canvas.width,y:rect.top+p.y*rect.height/canvas.height};
   return {sign:g?.text,g,shapes,intrinsic,overlay,screen,topIsCanvas:document.elementFromPoint(screen.x,screen.y)===canvas};
  });
  const captions=draw.glyphs.filter(g=>/^q[₁₂]=/.test(g.text)).map(g=>g.text);
  const v0=draw.glyphs.find(g=>g.text==='v₀ (0.18 s scale)');
  const velocity=!!v0;
  const {bounds:b}=v0??{};
  const left=b?rect.left+b.l*rect.width/canvas.width:null,right=b?rect.left+b.r*rect.width/canvas.width:null;
  const top=b?rect.top+b.t*rect.height/canvas.height:null,bottom=b?rect.top+b.b*rect.height/canvas.height:null;
  const velocityOnTop=velocity&&[[left,top],[left,bottom],[right,top],[right,bottom],[(left+right)/2,(top+bottom)/2]]
    .every(([x,y])=>document.elementFromPoint(x,y)===canvas);
  const origin=pt(frame.px,frame.py);
  const particle=draw.arcs.some(q=>q.kind==='fill'&&q.style==='#4ade80'&&Math.hypot(q.x-origin.x,q.y-origin.y)<1.7);
  return {frame,view,glyph,captions:[...new Set(captions)],velocity,particle,clearedFrame:draw.clearedFrame,v0,velocityOnTop};
 });
 return out;
}
function oracle(frame,values){
 assert.equal(frame.mode,'dipole-point-charges');assert.equal(frame.t,0);
 assert.deepEqual([frame.q1MicroC,frame.q2MicroC],values);
 let phi=0,Ex=0,Ey=0;
 for(const [i,x] of [-1.2,1.2].entries()){
  const dx=frame.px-x,dy=frame.py,r2=dx*dx+dy*dy+.01**2,q=values[i];
  phi+=q/Math.sqrt(r2);Ex+=q*dx/(r2**1.5);Ey+=q*dy/(r2**1.5);
 }
 const expected={phi,Ex,Ey,eMag:Math.hypot(Ex,Ey),ek:.5*(frame.vx**2+frame.vy**2)};
 for(const k of Object.keys(expected))assert.ok(near(expected[k],frame[k],1e-7),k+' independent normalization differed');
 return expected;
}
function check(s,c,particle){
 assert.equal(s.glyph.length,2);
 for(const [i,g] of s.glyph.entries()){
  assert.equal(g.sign,c.q[i]>0?'+':'−','native mathematical sign glyph at source '+i);
  assert.equal(g.intrinsic?.style,c.q[i]>0?'#fb7185':'#38bdf8','actual painted source circle '+i);
  assert.ok(g.topIsCanvas,'actual source is covered by another DOM node '+i);
  assert.equal(g.overlay,c.idle,'idle host ring is group-specific '+i);
  const caption='q'+['₁','₂'][i]+'='+(c.q[i]>0?'+':'')+c.q[i]+' μC';
  assert.ok(s.captions.includes(caption),'actual signed source caption absent: '+caption);
 }
 assert.ok(s.clearedFrame>0,'must compare a fresh background frame, not earlier draw calls');
 assert.equal(s.velocity,particle,'actual independent initial velocity annotation/layer');
 if(particle)assert.ok(s.velocityOnTop&&s.v0.fill==='#4ade80','actual green velocity scale is fully inside exposed Canvas');
 assert.equal(s.particle,particle,'actual green initial particle/layer');
}
async function shot(r,stem){
 const file=r.host+'-'+stem+'.png',png=await r.page.screenshot({path:path.join(out,file),animations:'disabled'});
 assert.equal(png.readUInt32BE(16),vp.width);assert.equal(png.readUInt32BE(20),vp.height);
 report.images[file]={sha256:sha(png),bytes:png.length};
 return file;
}
try{
 for(const host of ['web','file'])for(const c of cases){
  const file=host==='file',id=file?'sf-canvas':'simulation-canvas';
  const row={host,case:c.id,preset:c.preset,images:[],errors:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:vp,deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
  try{
   await install(ctx,id);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   const r={host,page,file,canvas:page.getByTestId(id)};
   page.on('pageerror',e=>row.errors.push(e.message));
   page.on('request',q=>{if(/^https?:/.test(q.url())&&(file||!q.url().startsWith(server.origin+'/')))row.errors.push('external '+q.url());});
   await page.goto(file?pathToFileURL(path.resolve(fixtures[c.id==='opposite'?'opposite':'equal'])).href:
      server.origin+'/PhysForge/?model='+model+'&preset='+c.preset,{waitUntil:'domcontentloaded'});
   if(file)await page.waitForFunction(p=>document.querySelector('[data-preset-id="'+p+'"]')?.getAttribute('aria-pressed')==='true',c.preset);
   await page.waitForFunction(id=>{const x=document.querySelector('[data-testid="'+id+'"]');const f=JSON.parse(x?.dataset.electroRendered??'null');
      return f?.t===0&&f?.mode==='dipole-point-charges'&&!!window.e01DipoleContracts(x);},id);
   row.ua=await page.evaluate(()=>navigator.userAgent);
   await parameterPanel(r,false);
   if(c.id==='equal-nonstock')await setNonstock(r);
   await r.canvas.scrollIntoViewIfNeeded();
   await page.mouse.move(2,2);
   const shown=await evidence(r);row.shown=shown;row.oracle=oracle(shown.frame,c.q);
   row.images.push(await shot(r,c.id+'-idle'));
   check(shown,c,true);
   // Only toggle the layer on the two exact stocks; independent current state must not reset or move.
   if(c.id!=='equal-nonstock'){
    await toggleParticle(r,false);await page.mouse.move(2,2);
    const hidden=await evidence(r);row.particleHidden=hidden;row.images.push(await shot(r,c.id+'-particle-hidden'));
    check(hidden,c,false);assert.deepEqual(hidden.frame,shown.frame);
    await toggleParticle(r,true);await page.mouse.move(2,2);
    const back=await evidence(r);row.particleRestored=back;check(back,c,true);assert.deepEqual(back.frame,shown.frame);
   }
   assert.deepEqual(row.errors,[]);
   row.status='PASS_VISUAL_AND_FIELD';
  }catch(e){row.error=String(e.stack??e);row.status='HOLD';report.errors.push(host+'/'+c.id+': '+String(e.message??e));}
  finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
report.status=report.rows.length===6&&report.errors.length===0?'PASS_VISUAL_AND_FIELD':'HOLD';
const bytes=JSON.stringify(report,null,2)+'\n';
fs.writeFileSync(path.join(out,'report.json'),bytes);
console.log('E01_DIPOLE_REPORT_SHA256 '+sha(bytes));
const chunks=Buffer.from(bytes).toString('base64').match(/.{1,3000}/g);
chunks.forEach((b,i)=>console.log('E01_DIPOLE_REPORT '+i+' '+chunks.length+' '+b));
for(const name of ['web-equal-idle.png','file-equal-idle.png']){
 if(!report.images[name])continue;
 const pieces=fs.readFileSync(path.join(out,name)).toString('base64').match(/.{1,3000}/g);
 pieces.forEach((b,i)=>console.log('E01_DIPOLE_ORIGINAL '+name+' '+i+' '+pieces.length+' '+b));
}
if(report.errors.length)process.exitCode=1;
