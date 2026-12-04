import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const model='builder-mechanics-lab',preset='ideal-spring-oscillator',out=path.resolve(process.env.PHYSFORGE_B4_SPRING_OUT||'artifacts/v4-b4-spring-current');
fs.mkdirSync(out,{recursive:true});
const hash=x=>createHash('sha256').update(x).digest('hex');
const head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const proof={head,status:'INCOMPLETE',visual:[],errors:[],priorPeriod:'https://github.com/riyuewuxing/PhysForge/actions/runs/47200938010/artifacts/15771497389'};
function attachWitness(){
 const paints=new WeakMap(),menu=[];
 for(const name of ['clearRect','fillRect','fillText']){
  const original=CanvasRenderingContext2D.prototype[name];
  CanvasRenderingContext2D.prototype[name]=function(...args){
   const c=this.canvas,[text,x,y]=args;
   if(c.dataset?.testid==='simulation-canvas'){
    if(name==='clearRect'||(name==='fillRect'&&text===0&&x===0&&y>=c.width-2&&args[3]>=c.height-2))paints.set(c,[]);
    if(name==='fillText'&&/^(?:引擎状态：|弹簧振子 vₓ=)/u.test(text)){
     const q=this.measureText(text),m=this.getTransform();
     (paints.get(c)??(paints.set(c,[]),paints.get(c))).push({text,font:this.font,
      l:(x-q.actualBoundingBoxLeft)*m.a+m.e,r:(x+q.actualBoundingBoxRight)*m.a+m.e,
      t:(y-q.actualBoundingBoxAscent)*m.d+m.f,b:(y+q.actualBoundingBoxDescent)*m.d+m.f});
    }
   }
   return original.apply(this,args);
  };
 }
 document.addEventListener('input',e=>{if(e.target?.dataset?.testid==='param-slider-springK')menu.push({trusted:e.isTrusted,value:Number(e.target.value)});},true);
 window.springMeasure=()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]');
  if(!c?.dataset.b4Rendered)return null;
  const z=c.getBoundingClientRect(),sx=z.width/c.width,sy=z.height/c.height;
  const css=(b)=>({l:z.left+b.l*sx,r:z.left+b.r*sx,t:z.top+b.t*sy,b:z.top+b.b*sy});
  const chrome=Object.fromEntries(['fullscreen-title','fullscreen-controls','fullscreen-formula'].map(k=>[k,document.querySelector('[data-testid='+k+']')]).filter(([,e])=>e?.getClientRects().length).map(([k,e])=>{const b=e.getBoundingClientRect();return [k,{l:b.left,r:b.right,t:b.top,b:b.bottom}];}));
  return {state:JSON.parse(c.dataset.b4Rendered),viewport:[innerWidth,innerHeight],theme:document.documentElement.dataset.theme,
   canvas:{l:z.left,r:z.right,t:z.top,b:z.bottom},chrome,type:(paints.get(c)??[]).map(q=>({...q,...css(q)})),
   events:menu.slice(),formula:Array.from(document.querySelectorAll('[data-testid=formula-card] .katex-html')).map(e=>e.textContent)};
 };
}
let browser,server;
const fail=(v,msg)=>assert.ok(v,msg);
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const overlap=(a,b)=>Math.min(a.r,b.r)>Math.max(a.l,b.l)&&Math.min(a.b,b.b)>Math.max(a.t,b.t);
const close=(a,b,e,m)=>fail(Number.isFinite(a)&&Math.abs(a-b)<=e,m+' '+a+' versus '+b);
const read=p=>p.evaluate(()=>window.springMeasure());
async function enter(p,theme){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&!!window.springMeasure(),model);
 const sel=p.getByTestId('preset-select');await sel.selectOption(preset);
 await p.waitForFunction(()=>window.springMeasure()?.state?.scenario==='spring-oscillator'&&window.springMeasure()?.state?.t===0);
 if(await p.locator('html').getAttribute('data-theme')!==theme){
  await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();
  await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  if(await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
 }
 await settle(p);
}
let origin;
try{
 const serverInfo=await startDistServer();origin=serverInfo.origin;server=serverInfo.server;browser=await launchBrowser();proof.browser=browser.version();
 const dist='apps/web/dist';
 function walk(d){return fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):[[path.relative(dist,p),hash(fs.readFileSync(p))]]});}
 proof.distSHA256=hash(JSON.stringify(walk(dist)));proof.indexSHA256=hash(fs.readFileSync(path.join(dist,'index.html')));
 for(const [width,height,theme] of [[1280,720,'chalkboard'],[1920,1080,'projector'],[2560,1440,'chalkboard'],[3840,2160,'projector']]){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await context.addInitScript(attachWitness);const p=await context.newPage();
  p.on('pageerror',e=>proof.errors.push(e.message));
  try{
   await enter(p,theme);const before=await read(p),top=p.getByTestId('topbar');
   if(width===1280){
    const slider=p.getByTestId('param-slider-springK');
    assert.equal(Number(await slider.inputValue()),20);
    const box=await slider.boundingBox();fail(box&&box.width>20,'visible stiffness control');
    await p.mouse.click(box.x+box.width*.72,box.y+box.height/2);await settle(p);
    const value=Number(await slider.inputValue()),now=await read(p);
    fail(value>0&&value!==20&&now.events.some(x=>x.trusted&&x.value===value),'trusted stiffness input modifies k');
    if(!now.formula.join('').includes(Math.sqrt(value).toFixed(3)))await p.getByTestId('btn-toggle-formula-values').click();
    await p.waitForFunction(n=>window.springMeasure()?.formula.some(x=>x.includes(n)),Math.sqrt(value).toFixed(3));
    assert.equal((await read(p)).state.t,0);
    const oldX=now.state.primaryX;
    await top.getByTestId('btn-step').click();await p.waitForFunction(()=>window.springMeasure()?.state.t>0);await settle(p);
    const after=(await read(p)).state;
    close(after.t,1/60,1e-8,'trusted one frame step');
    const x0=oldX+Math.sign(after.primaryVx)*Math.sqrt(2*now.state.springPotentialEnergy/value);
    close(after.primaryX,x0+(oldX-x0)*Math.cos(Math.sqrt(value)*after.t),.002,'analytic spring x');
    close(after.primaryVx,-(oldX-x0)*Math.sqrt(value)*Math.sin(Math.sqrt(value)*after.t),.002,'analytic spring v');
    await top.getByTestId('btn-reset').click();
    await p.waitForFunction(()=>window.springMeasure()?.state.t===0);
    proof.control={value,paint:after,events:now.events,formula:Math.sqrt(value).toFixed(3)};
    await p.getByTestId('preset-select').selectOption(preset);
    if(Number(await slider.inputValue())!==20)await enter(p,theme);
   }
   await p.getByTestId('btn-fullscreen-speech').click();
   await p.getByTestId('fullscreen-controls').waitFor();await settle(p);
   const v=await read(p);
   const png=await p.screenshot({type:'png'});
   const file=width+'x'+height+'-'+theme+'.png';fs.writeFileSync(path.join(out,file),png);
   proof.visual.push({file,sha256:hash(png),...v});
   assert.deepEqual(v.viewport,[width,height]);assert.equal(v.theme,theme);
   assert.equal(v.state.t,0);assert.equal(v.state.rapierActive,0);
   if(width!==1280)assert.deepEqual(v.state,before.state);
   const speed=v.type.find(q=>q.text.startsWith('弹簧振子')),status=v.type.find(q=>q.text.startsWith('引擎状态：'));
   fail(speed&&status,'native speed and engine status must be painted');
   for(const label of [speed,status]){
    fail(label.r>label.l&&label.b>label.t&&label.l>=v.canvas.l-1&&label.r<=v.canvas.r+1&&label.t>=v.canvas.t-1&&label.b<=v.canvas.b+1,'native ink in viewport '+JSON.stringify(label));
    for(const [key,rect] of Object.entries(v.chrome))fail(!overlap(label,rect),key+' collides with '+label.text);
   }
   if(width===3840){assert.match(speed.font,/22px/);assert.match(status.font,/20px/);}
  }finally{await context.close();}
 }
 assert.deepEqual(proof.errors,[]);proof.status='PASS_CURRENT_STOCK_RENDER_AND_INTERACTION_NOT_STRICT';
}catch(e){proof.error=e.stack;process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(proof,null,2)+'\n');
 console.log(JSON.stringify({status:proof.status,error:proof.error,visual:proof.visual.length}));
}
