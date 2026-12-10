// P02 late canvas/scene evidence for original generic classroom presets only.
// This doesn't sign a previously blocked mode or a formal project gate.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),out=path.resolve('artifacts/p02-closure-geometry');
fs.mkdirSync(out,{recursive:true});
const owner={
 C01:['comp-rigid-rolling-slip','rigidRollingRendered',['solid-sphere-slip-to-roll','bowling-backspin-return','four-rigid-bodies-incline-race']],
 C02:['comp-chaos-normal-coriolis','advancedMechanicsRendered',['chaos-double-pendulum','coupled-normal-modes-beat','coriolis-rotating-disk']],
 B5:['builder-custom-ode-lab','odeRendered',['harmonic-undamped','nonlinear-duffing-expr','lagrangian-driven-pendulum','kepler-elliptical-orbit']],
 M04:['mech-projectile-coupling','', ['flat-throw-onto-37deg','semicircle-trough-hit']]
};
const kind=process.env.PF_TARGET, [model,key,fixtures]=owner[kind];
const actualProduct=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(actualProduct,process.env.PF_PRODUCT_SHA);
const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.equal(entry,'/PhysForge/assets/index-DWV17n8T.js');
const report={product:actualProduct,source:process.env.GITHUB_SHA,kind,model,entry,scope:'Stock classroom formulas and late label ink, no alternate presets or unsafe test objects',rows:[]};
function checkData(s,z,current) {
 const near=(a,b,e)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<e,JSON.stringify([a,b,e]));
 assert.ok(Number.isFinite(s.t)); if(!z)assert.equal(s.t,0);else assert.ok(s.t>=.2);
 if(kind==='C01'){
   const c={solidSphere:.4,solidCylinder:.5,hollowSphere:2/3,hoop:1}[s.shape]??s.q.c;near(s.q.c,c,1e-12);
   const I=s.m*s.R*s.R*c,g=9.8,theta=s.incline*Math.PI/180;
   near(s.q.u,s.v-s.R*s.omega,1e-10);
   const ordinary=.5*s.m*s.v*s.v+.5*I*s.omega*s.omega;
   if(current==='four-rigid-bodies-incline-race'){
      near(s.energy,ordinary-s.m*g*s.x*Math.sin(theta),1e-8);
      assert.ok(s.bodies.length===4);near(s.q.requiredStaticMu,c/(1+c)*Math.tan(theta),1e-9);
      near(s.q.u,0,1e-8);
   }else{
      near(s.energy,ordinary,1e-8);
      const u0=s.v0-s.R*s.omega0,u=s.v-s.R*s.omega;
      const heat=s.m*c/(2*(1+c))*(u0*u0-u*u);
      near(s.q.heat,heat,1e-8);
      near(s.energy+heat,s.initialEnergy,1e-8);
      near(s.m*s.R*s.v+I*s.omega,s.m*s.R*s.v0+I*s.omega0,1e-8);
   }
 } else if(kind==='C02'){
  if(current==='coupled-normal-modes-beat'){
   const p=s.params;near(s.q.w1,Math.sqrt(p.springKw/p.m1Kg),1e-9);
   near(s.q.w2,Math.sqrt((p.springKw+2*p.springKc)/p.m1Kg),1e-9);
  }
  if(current==='chaos-double-pendulum'){
   assert.ok(Array.isArray(s.bobs)&&s.bobs.length===2);
   const p=s.params,[a,b]=s.bobs;
   near(Math.hypot(a.x,a.y),p.l1M,1e-9);near(Math.hypot(b.x-a.x,b.y-a.y),p.l2M,1e-9);
  }
 } else if(kind==='B5') {
  assert.ok(Number.isFinite(s.t));if(s.mode)assert.ok(!s.formulaError);
 }
}
function watchInk(kind){
 const maps=new WeakMap();window.__pfP02Ink=maps;const p=CanvasRenderingContext2D.prototype;
 const fw=p.fillText,fr=p.fillRect,cr=p.clearRect;
 function reset(ctx,x,y,w,h){const c=ctx.canvas,m=ctx.getTransform();if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*m.a>=c.width-2&&h*m.d>=c.height-2&&Math.abs(m.e)<1&&Math.abs(m.f)<1)maps.set(c,[]);}
 p.fillRect=function(x,y,w,h){reset(this,x,y,w,h);return fr.apply(this,arguments);};
 p.clearRect=function(x,y,w,h){reset(this,x,y,w,h);return cr.apply(this,arguments);};
 p.fillText=function(text,x,y,maxWidth){
  const c=this.canvas,arr=maps.get(c),s=String(text),font=this.font;
  const watch=kind==='B5'?(/ui-monospace/.test(font)||/system-ui/.test(font)&&/^(?:x \(m\)|v \(m\/s\))( · 独立刻度)?$/.test(s)):
    kind==='C01'||kind==='C02'?/^500 [0-9.]+px system-ui, ?sans-serif$/.test(font):false;
  if(arr&&watch){
   const m=this.measureText(s),t=this.getTransform(),r=c.getBoundingClientRect(),sx=r.width/c.width,sy=r.height/c.height;
   const f=maxWidth&&m.width>maxWidth?maxWidth/m.width:1;
   const points=[[x-m.actualBoundingBoxLeft*f,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight*f,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft*f,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight*f,y+m.actualBoundingBoxDescent]].map(([u,v])=>[(t.a*u+t.c*v+t.e)*sx,(t.b*u+t.d*v+t.f)*sy]);
   arr.push({s,font,box:[Math.min(...points.map(q=>q[0])),Math.min(...points.map(q=>q[1])),Math.max(...points.map(q=>q[0])),Math.max(...points.map(q=>q[1]))]});
  }
  return fw.apply(this,arguments);
 };
}
const before=async p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const clocks=new Map();
async function one(preset,host,width,height,theme){
 const file=host==='file',row={preset,host,width,height,theme,status:'NOT_VERIFIED',external:[],errors:[],shots:[],frames:[]};report.rows.push(row);
 const pth=path.join(out,preset+'.html');const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN',offline:file});
 let p;
 async function screenshot(name){
  const f=[preset,host,width,height,theme,name].join('-')+'.png',b=await p.screenshot({animations:'disabled'});
  fs.writeFileSync(path.join(out,f),b);row.shots.push({file:f,bytes:b.length,sha256:sha(b)});
 }
 try{
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(file||u.origin!==origin)){row.external.push(u.origin);return r.abort();}return r.continue();});
  await ctx.addInitScript(watchInk,kind);
  p=await ctx.newPage();p.setDefaultTimeout(11000);p.on('pageerror',e=>row.errors.push(e.message));
  const href=file?pathToFileURL(pth).href:origin+'/PhysForge/?model='+model+'&preset='+preset;
  await p.goto(href,{waitUntil:'load'});assert.equal(p.url(),href);
  const canvasId=file?'sf-canvas':'simulation-canvas',cv=p.getByTestId(canvasId);await cv.waitFor({state:'visible'});await before(p);
  if(file){
   assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
   const opt=p.getByTestId('sf-preset-list').locator('button[aria-pressed="true"]');
   if(await opt.count())assert.equal(await opt.getAttribute('data-preset-id'),preset);
   row.html={bytes:fs.statSync(pth).size,sha256:sha(fs.readFileSync(pth))};
   assert.ok(row.html.bytes<2500000);
  }else{
   assert.equal(await p.getByTestId('app-shell').getAttribute('data-model-id'),model);
   const sel=p.getByTestId('preset-select');if(await sel.count())assert.equal(await sel.inputValue(),preset);
   assert.ok((await p.locator('script[src]').evaluateAll(es=>es.map(e=>new URL(e.src).pathname))).includes(entry));
  }
  if(theme==='projector'){
   if(file)await p.getByRole('button',{name:'黑板深蓝'}).click();
   else {const tools=p.getByTestId('btn-tools-menu');await tools.click();await p.getByTestId('btn-theme').click();if(await p.getByTestId('tools-menu').isVisible())await tools.click();}
   await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  }
  const read=()=>cv.evaluate((e,k)=>JSON.parse(e.dataset[k]??'null'),key);
  const grab=async(label,s)=>{
   await before(p);
   const a=await cv.evaluate(c=>{
    const rec=c.getBoundingClientRect(),ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data,colors=new Set();
    for(let i=0;i<d.length;i+=4*21){if(d[i+3]>32)colors.add(((d[i]>>4)<<8)|((d[i+1]>>4)<<4)|(d[i+2]>>4));}
    return {labels:window.__pfP02Ink.get(c)??[],width:rec.width,height:rec.height,colors:colors.size,formulaErrors:document.querySelectorAll('.katex-error').length};
   });
   let edge=[],over=[];
   const hit=(u,v)=>Math.min(u[2],v[2])-Math.max(u[0],v[0])>1&&Math.min(u[3],v[3])-Math.max(u[1],v[1])>1;
   for(const [i,l] of a.labels.entries()){
    if(l.box[0]<-1||l.box[1]<-1||l.box[2]>a.width+1||l.box[3]>a.height+1)edge.push(l);
    for(let j=0;j<i;j++)if(hit(l.box,a.labels[j].box))over.push([l,a.labels[j]]);
   }
   row.frames.push({label,t:s?.t??null,size:[a.width,a.height],colors:a.colors,formulaErrors:a.formulaErrors,count:a.labels.length,edge,over});
   assert.ok(a.colors>9,'blank canvas');assert.equal(a.formulaErrors,0);await screenshot(label);
  };
  const live=kind!=='M04'&&preset!=='kepler-elliptical-orbit';
  const zero=await read();
  if(live){assert.ok(zero);checkData(zero,false,preset);}
  await grab('initial',zero);
  if(live){
   const play=p.getByTestId(file?'sf-play-pause':'btn-play-pause');await play.click();
   await p.waitForFunction(({id,key})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset[key]??'null')?.t>=.25,{id:canvasId,key});
   await play.click();await before(p);
   const late=await read();checkData(late,true,preset);await grab('late',late);
   assert.deepEqual(await read(),late);row.actualSeconds=late.t;
   const reset=file?p.getByRole('button',{name:'复位',exact:true}):p.getByTestId('btn-reset');
   if(await reset.count()===1){
     await reset.click();await before(p);let resetData=await read();assert.ok(resetData);
     checkData(resetData,false,preset);await grab('reset',resetData);
   }else row.reset='PREVIOUS_EXACT_ORACLE_REUSED_NOT_RETESTED_HERE';
  }
  assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);
  row.status=row.frames.some(f=>f.edge.length||f.over.length)?'REAL_INK_REVIEW_NEEDED':'PASS_SCOPED_EXACT_CURRENT_ROWS';
 }catch(e){row.issue=String(e.stack??e);if(p)await screenshot('error').catch(()=>{});}
 finally{
  await ctx.close();
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log('P02 GEOM',preset,host,width,height,row.status,row.issue??'',row.frames.map(f=>[f.label,f.count,f.edge.map(x=>x.s),f.over.map(a=>a.map(x=>x.s))]));
 }
}
try{
 for(const preset of fixtures){
  const html=path.join(out,preset+'.html');
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit'});
  for(const [w,h,theme] of [[390,844,'chalkboard'],[1920,1080,'projector']]){
   for(const hst of ['web','file'])await one(preset,hst,w,h,theme);
  }
 }
 assert.equal(report.rows.length,fixtures.length*4);
 assert.ok(report.rows.every(r=>r.status.startsWith('PASS')), 'one or more geometry or runtime rows remain open');
}finally{await browser.close();await new Promise(r=>server.close(r));}
