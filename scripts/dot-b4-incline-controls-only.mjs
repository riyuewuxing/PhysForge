import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const root=path.resolve('artifacts/v4-b4-incline-luna-a-controls-only'),dist='apps/web/dist';
const model='builder-mechanics-lab',preset='incline-slide-impact',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const product='4a3c1665826764523bb28b4bf7684dcb77dbbf10';
const baseline='02dcf5d3a0a2957b96c27351db2d92107d076df5';
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
 const p=path.join(d,x.name);
 return x.isDirectory()?walk(p):x.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),hash(fs.readFileSync(p))]];
});
fs.mkdirSync(root,{recursive:true});
const out={product,baseline,head:git('rev-parse','HEAD'),scope:'Only stock B4 incline-slide-impact. True native user paths, not strict signoff.',
 retained:{directed:[47182145661,15763237182],originalOverlap:[47192721382,15766179936],repairedMotion:[47197292972,15771605434],nativeBefore:[47420750442,15887480029]},phases:[],holds:[]};
const short=e=>String(e.stack??e);
const near=(a,b,t,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,msg+': '+a+' vs '+b);
const pose=({rapierActive,...s})=>s;
const stockJSON=path.join(root,'stock-incline-web-preset.json'),offlineHTML=path.join(root,'stock-incline-file.html');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const button=(p,k)=>p.getByTestId(k);
const state=(p,key='simulation-canvas')=>button(p,key).evaluate(c=>JSON.parse(c.dataset.b4Rendered||'null'));
const bitmap=(p,key='simulation-canvas')=>button(p,key).evaluate(c=>c.toDataURL());
const visual=(p,key='simulation-canvas')=>button(p,key).evaluate(c=>{
 const q=c.getBoundingClientRect(),dom={};
 for(const id of ['fullscreen-title','fullscreen-formula','fullscreen-controls','story-hud','right-control-panel','floating-scope-dock']){
  const e=document.querySelector('[data-testid="'+id+'"]'),b=e?.getBoundingClientRect();
  if(b?.width&&b.height)dom[id]={left:b.left,top:b.top,right:b.right,bottom:b.bottom};
 }
 return {s:JSON.parse(c.dataset.b4Rendered||'null'),v:JSON.parse(c.dataset.b4Viewport||'null'),
   canvas:{left:q.left,top:q.top,width:q.width,height:q.height,dpr:window.devicePixelRatio},
   paint:window.__inclinePaint,dom};
});
const waitState=(p,condition,key='simulation-canvas')=>p.waitForFunction(({key,condition:{t,min,rapier}})=>{
 const s=JSON.parse(document.querySelector('[data-testid="'+key+'"]')?.dataset.b4Rendered||'null');
 return s?.scenario==='incline-slide'&&s.engineUnavailable===0&&
  (t===undefined||Math.abs(t-s.t)<1e-7)&&(min===undefined||s.t>=min)&&(rapier===undefined||s.rapierActive===rapier);
},{key,condition});
async function shot(p,file,piece){
 const data=piece?await piece.screenshot({type:'png'}):await p.screenshot({type:'png'});
 fs.writeFileSync(path.join(root,file),data);
 return {file,bytes:data.length,sha256:hash(data)};
}
async function getDownload(p,selector,file){
 const event=p.waitForEvent('download');
 await button(p,selector).click();const d=await event;
 await d.saveAs(path.join(root,file));const data=fs.readFileSync(path.join(root,file));
 return {file,bytes:data.length,sha256:hash(data),originalName:d.suggestedFilename()};
}
const mouseDrag=async(p,x,y,x1,y1)=>{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x1,y1,{steps:6});await p.mouse.up();await settle(p);};
let browser,server,origin;
const size={width:1280,height:720};
async function phase(name,w,h,task,offline=false){
 const r={name,viewport:[w,h],errors:[],http:[]};out.phases.push(r);
 const ctx=await browser.newContext({viewport:{width:w,height:h},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true,offline});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>r.errors.push(e.message));
 p.on('request',q=>{const u=q.url();if(/^https?:/.test(u)&&(offline||!u.startsWith(origin+'/')))r.http.push(u);});
 // All Canvas calls and trusted inputs go through unchanged. These are observations of authored ink/geometry.
 await p.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,obs=()=>window.__inclinePaint??={labels:{},rects:{},status:null};
  const relevant=c=>['simulation-canvas','sf-canvas'].includes(c?.dataset?.testid);
  const pos=(ctx,x,y)=>{
   const m=ctx.getTransform(),a=ctx.canvas.getBoundingClientRect(),sx=a.width/ctx.canvas.width,sy=a.height/ctx.canvas.height;
   return {x:(m.a*x+m.c*y+m.e)*sx,y:(m.b*x+m.d*y+m.f)*sy};
  };
  for(const k of ['fillRect','fillText']){
   const original=proto[k];
   proto[k]=function(...args){
    const ret=original.apply(this,args);
    try{
     if(!relevant(this.canvas))return ret;
     if(k==='fillRect'){
      const [x,y,w,h]=args;
      if(x>=0||y>=0||w<=0||h<=0)return ret;
      const colors={'#475569':'floor','#cbd5e1':'floor','#64748b':'ramp','#94a3b8':'ramp','#38bdf8':'slider','#bae6fd':'slider','#fbbf24':'target','#fde68a':'target'};
      const id=colors[this.fillStyle];
      if(id)obs().rects[id]={color:this.fillStyle,center:pos(this,x+w/2,y+h/2),corners:[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>pos(this,a,b))};
     }else{
      const [text,x,y]=args;
      if(typeof text!=='string')return ret;
      const j=text.match(/^滑块 ([12]) vₓ=(-?[\d.]+) m\/s$/);
      if(j){
       const m=this.measureText(text),p=pos(this,x,y);
       obs().labels[j[1]]={text,vx:Number(j[2]),font:this.font,at:p,
        box:{left:p.x-m.actualBoundingBoxLeft,right:p.x+m.actualBoundingBoxRight,top:p.y-m.actualBoundingBoxAscent,bottom:p.y+m.actualBoundingBoxDescent}};
      }else if(/^m₂=/.test(text)){
       const m=this.measureText(text),p=pos(this,x,y);
       obs().labels.mass={text,font:this.font,at:p,box:{left:p.x-m.actualBoundingBoxLeft,right:p.x+m.actualBoundingBoxRight,top:p.y-m.actualBoundingBoxAscent,bottom:p.y+m.actualBoundingBoxDescent}};
      }else if(text.startsWith('引擎状态：'))obs().status={text,font:this.font,at:pos(this,x,y)};
     }
    }catch{}return ret;
   };
  }
  window.__inclineTrusted=[];
  for(const k of ['pointerdown','pointerup','keydown','click','wheel','input'])document.addEventListener(k,e=>{
   const id=e.target.closest?.('[data-testid]')?.dataset.testid??e.target.closest?.('button')?.textContent?.trim();
   if(id&&window.__inclineTrusted.length<1400)window.__inclineTrusted.push([k,id,e.isTrusted,e.key??null]);
  },true);
 });
 try{await task(r,p);assert.deepEqual(r.errors,[]);assert.deepEqual(r.http,[]);r.status='PASS_SCOPED_CHECKS_VISUAL_REVIEW_SEPARATE';}
 catch(e){r.error=short(e);r.status='HOLD';out.holds.push(name);
  try{r.stopped=await shot(p,name+'-stopped.png');r.native=await visual(p,offline?'sf-canvas':'simulation-canvas');}catch{}
 }finally{try{r.inputs=(await p.evaluate(()=>window.__inclineTrusted||[])).filter(x=>x[2]).slice(-60);}catch{}await ctx.close();}
}
async function step(p,expected,key='simulation-canvas'){
 const control=key==='sf-canvas'?p.getByRole('button',{name:'单步',exact:true}):button(p,'topbar').getByTestId('btn-step');
 await control.press('Enter');
 await waitState(p,{t:expected,rapier:1},key);
 await settle(p);
 return state(p,key);
}
async function enter(p){
 await p.goto(origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
 await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 await button(p,'preset-select').selectOption(preset);
 await waitState(p,{t:0});await settle(p);
 const s=await state(p);assert.equal(s.primaryVx,0);assert.equal(s.kineticEnergy,0);
 return s;
}
const resetWeb=p=>button(p,'topbar').getByTestId('btn-reset').click();
try{
 const provenance=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json')));
 assert.equal(provenance.source,product);assert.equal(provenance.run,'47421685618');
 assert.equal(provenance.distSha256,'b035f0f73e6e3dc89325cf4dd0d1a6b2f05a2e24bfff981989a3986a9956a5e8');
 assert.equal(provenance.distSha256,hash(JSON.stringify(walk(dist))));
 assert.equal(provenance.indexSha256,hash(fs.readFileSync(path.join(dist,'index.html'))));
 const delta=git('diff','--name-only',product,out.head).split('\n');
 assert.ok(delta.length===2&&delta.every(p=>['scripts/dot-b4-incline-controls-only.mjs','.github/workflows/v4-b4-incline-luna-a-controls-only.yml'].includes(p)));
 out.lineage={provenance,delta,retainedCandidate:[47421685618,15890270184]};
 const http=await startDistServer();server=http.server;origin=http.origin;browser=await launchBrowser();out.browser=browser.version();
 await phase('trustedLayersStepAndScope',1280,720,async(r,p)=>{
  const initial=await enter(p);
  const layers=[],panel=button(p,'right-control-panel');
  const summary=panel.locator('summary').filter({hasText:'更多参数与图层'});
  assert.equal(await summary.count(),1);
  await summary.click();assert.equal(await summary.evaluate(el=>el.parentElement.open),true);
  for(const name of ['瞬时速度读数标签','刚体与约束边界']){
   const field=p.getByRole('checkbox',{name,exact:true});assert.ok(await field.isChecked());
   await p.mouse.move(3,5);await settle(p);const a=await bitmap(p);
   await field.uncheck();await p.mouse.move(3,5);await settle(p);const b=await bitmap(p);
   await field.check();await p.mouse.move(3,5);await settle(p);const c=await bitmap(p);
   assert.notEqual(b,a);assert.equal(c,a);assert.deepEqual(pose(await state(p)),pose(initial));layers.push({name,offChanged:true,restoredExact:true});
  }r.layers=layers;
  await summary.click();assert.equal(await summary.evaluate(el=>el.parentElement.open),false);
  const play=button(p,'topbar').getByTestId('btn-play-pause');await play.click();await waitState(p,{min:.033,rapier:1});await play.click();
  await resetWeb(p);await waitState(p,{t:0});await settle(p);
  const stepped=await step(p,1/60);
  assert.ok(stepped.primaryVx>0&&stepped.primaryX>initial.primaryX);
  const chart=button(p,'uplot-container'),a=button(p,'scope-channel-a'),b=button(p,'scope-channel-b');
  const plot=()=>chart.evaluate(e=>({n:Number(e.dataset.sampleCount),a:e.dataset.plotChannelA,b:e.dataset.plotChannelB,t:Number(e.dataset.lastSampleT),
   units:e.closest('[data-testid=floating-scope-dock]')?.dataset.scopeUnits}));
  await p.waitForFunction(()=>Number(document.querySelector('[data-testid=uplot-container]')?.dataset.lastSampleT)>0);
  const start=await plot();near(start.t,stepped.t,1e-9,'scope time');assert.equal(start.n,2);
  assert.deepEqual([start.a,start.b,start.units],['totalMomentumX','kineticEnergy','separate']);
  const change=async(ch)=>{
   const id=ch==='a'?a:b, prev=await plot();await id.click();await settle(p);
   const next=await plot(),key=await id.getAttribute('data-channel-key');
   assert.notEqual(key,prev[ch]);assert.equal(next[ch],key);assert.equal(next[ch==='a'?'b':'a'],prev[ch==='a'?'b':'a']);assert.equal(next.n,start.n);assert.equal(next.t,start.t);
   assert.deepEqual(await state(p),stepped);
   return {old:prev[ch],key,other:next[ch==='a'?'b':'a'],title:await id.getAttribute('title'),units:next.units};
  };
  const bv=await change('b'),av=await change('a');
  assert.equal(bv.key,'primaryVx');assert.equal(av.key,'kineticEnergy');assert.ok(bv.title.includes('m/s')&&av.title.includes('J'));
  const original=await shot(p,'21-web-incline-real-step-both-plot-channels.png');
  for(const [loc,ch] of [[a,'a'],[b,'b']])for(let i=0;i<3&&(await loc.getAttribute('data-channel-key'))!==start[ch];i++){await loc.click();await settle(p);}
  assert.deepEqual(await plot(),start);
  const ink=await chart.locator('canvas').evaluate(c=>{
    const px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<px.length;i+=4)if(px[i])n++;return n;
  });assert.ok(ink>100);
  r.scope={stepped,start,av,bv,original,nontransparentPlotPixels:ink};
  await resetWeb(p);await waitState(p,{t:0});assert.deepEqual(pose(await state(p)),pose(initial));
 });


 await phase('realRampProtractor',1280,720,async(r,p)=>{
  const initial=await enter(p),base=await visual(p);
  await button(p,'btn-tools-menu').click();await button(p,'btn-menu-tool-protractor').click();
  await button(p,'btn-tools-menu').click();
  const marker=button(p,'protractor-measurement'),ov=button(p,'ruler-toolbox-overlay'),h=ov.locator('circle.cursor-grab');
  await marker.waitFor();assert.equal(await h.count(),3);
  const surface=base.paint.rects.ramp.corners.slice(0,2).map(q=>[q.x+base.canvas.left,q.y+base.canvas.top]);
  const endpoints=[surface[0],surface[1],[surface[1][0]-158,surface[1][1]]];
  const pointHits=[];
  for(let i=0;i<3;i++){
   const q=h.nth(i),b=await q.boundingBox();assert.ok(b);
   const x=b.x+b.width/2,y=b.y+b.height/2;
   const hit=await q.evaluate((el,{x,y})=>document.elementFromPoint(x,y)===el,{x,y});
   pointHits.push({i,start:[x,y],hit,destination:endpoints[i]});assert.equal(hit,true);
   await mouseDrag(p,x,y,...endpoints[i]);
  }
  const text=(await marker.textContent()).trim();r.actual={text,pointHits,original:await shot(p,'22-b4-true-ramp-protractor-30deg.png')};
  assert.ok(/\b30\.0°/.test(text),text);
  assert.deepEqual(await state(p),initial);
 });
 out.status=out.holds.length?'HOLD_SMALL_RECEIPT_PARTIALS_RETAINED':'PASS_EXACT_CANDIDATE_REUSED_NATIVE_LAYERS_STEP_SCOPE_AND_ANGLE_NOT_STRICT';
 if(out.holds.length)process.exitCode=1;
}catch(e){out.error=short(e);out.status='HOLD_PRECHECK';process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify({status:out.status,holds:out.holds,error:out.error,phases:out.phases.map(({name,error})=>({name,error}))}));
}
