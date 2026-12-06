import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const root=path.resolve('artifacts/v4-b4-incline-mass-ink'),dist='apps/web/dist';
const model='builder-mechanics-lab',preset='incline-slide-impact',sealed='84a7db8422c593cd85748a2c4f38fad6e3549117';
const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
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
const beforeDirectory='retained-incline-native';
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
       obs().labels.mass={text,font:this.font,ink:this.fillStyle,at:p,box:{left:p.x-m.actualBoundingBoxLeft,right:p.x+m.actualBoundingBoxRight,top:p.y-m.actualBoundingBoxAscent,bottom:p.y+m.actualBoundingBoxDescent}};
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
const plainGeometry=s=>s.replace(/^[ \t]*<text[^>]*>[^<]*<\/text>[ \t]*\n/gm,'');
const mingap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
const ab=pts=>({left:Math.min(...pts.map(q=>q.x)),right:Math.max(...pts.map(q=>q.x)),top:Math.min(...pts.map(q=>q.y)),bottom:Math.max(...pts.map(q=>q.y))});
async function openDrawer(p){
 if(await button(p,'btn-export-studio').isVisible())await button(p,'btn-export-studio').click();
 else{await button(p,'btn-tools-menu').click();await button(p,'btn-export-studio-menu').click();}
}
async function nativePrint(p,id){
 await openDrawer(p);await button(p,'tab-export-svg').click();
 const svg=button(p,'svg-preview-box').locator('svg').first();await svg.waitFor();
 const tr=await svg.evaluate(el=>{
  const four=q=>{const b=q.getBBox(),m=el.getCTM().inverse().multiply(q.getCTM());
   return [[b.x,b.y],[b.x+b.width,b.y],[b.x+b.width,b.y+b.height],[b.x,b.y+b.height]].map(([x,y])=>{
    const v=new DOMPoint(x,y).matrixTransform(m);return {x:v.x,y:v.y};
   });
  };
  return {texts:[...el.querySelectorAll('text')].map(q=>({text:q.textContent,points:four(q)})),rects:[...el.querySelectorAll('rect')].slice(1).map(q=>({points:four(q),transform:q.getAttribute('transform')}))};
 });
 const output=await getDownload(p,'btn-download-svg',id+'.svg');
 const original=await shot(p,id+'.png',svg);
 assert.equal(tr.texts.map(q=>q.text).join('|'),'斜面|滑块 1|滑块 2');assert.equal(tr.rects.length,3);
 // Convex separating-axis gap, in original native viewBox units. Unlike
 // an axis-aligned ramp box, this does not mistake its empty triangle for ink.
 const sep=(a,b)=> Math.max(...[a,b].flatMap(points=>points.map((t,i)=>{
  const n=points[(i+1)%points.length],dx=n.x-t.x,dy=n.y-t.y,l=Math.hypot(dx,dy);
  const projector=q=>(q.x*dy-q.y*dx)/l;
  const aa=a.map(projector),bb=b.map(projector);
  return Math.max(Math.min(...aa)-Math.max(...bb),Math.min(...bb)-Math.max(...aa));
 })));
 const gaps=tr.texts.map((v,i)=>({id:v.text,fromOutlines:tr.rects.map(q=>sep(v.points,q.points)),fromOtherTexts:tr.texts.filter((_,j)=>j!==i).map(q=>sep(v.points,q.points))}));
 for(const g of gaps)for(const x of [...g.fromOutlines,...g.fromOtherTexts])assert.ok(x>4.0,JSON.stringify({id,gaps}));
 return {output,original,coordinates:tr,gaps};
}

try{
 const http=await startDistServer();server=http.server;origin=http.origin;browser=await launchBrowser();out.browser=browser.version();
 await phase('stockWideMassInk',3840,2160,async(r,p)=>{
  await enter(p);
  await button(p,'btn-tools-menu').click();if((await button(p,'btn-theme').innerText()).includes('黑板'))await button(p,'btn-theme').click();
  await button(p,'btn-tools-menu').click();
  await p.getByLabel('播放倍速',{exact:true}).selectOption('0.5');
  await button(p,'btn-fullscreen-speech').click();await settle(p);
  const toggle=button(p,'btn-toggle-story');await toggle.click();
  const hud=button(p,'story-hud'),beat=hud.getByRole('button',{name:/斜面滑块加速下滑撞击/});
  await beat.click();assert.equal(await beat.getAttribute('aria-current'),'step');await waitState(p,{t:0});await settle(p);
  r.storyUHD={native:await visual(p),original:await shot(p,'14-web-incline-stock-story3-3840.png')};
  await toggle.click();await hud.waitFor({state:'detached'});
  const btn=button(p,'fullscreen-controls').getByTestId('btn-play-pause');
  await btn.click();await waitState(p,{min:1.262,rapier:1});await btn.click();await settle(p);
  const at=await state(p);assert.ok(at.t<1.57&&at.primaryVx<4);
  r.samePhysicsResize=[];
  for(const [w,h] of [[3840,2160],[2560,1440],[1920,1080],[1280,720]]){
   if(w!==3840){await p.setViewportSize({width:w,height:h});await settle(p);}
   const native=await visual(p),{labels,rects,status}=native.paint;
   const fontPx=Math.round(13+9*Math.max(0,Math.min(1,(Math.min(native.v.width,native.v.height)-680)/1250)));
   assert.deepEqual(native.s,at);assert.ok(labels['2'].vx>0);
   const gaps=[];
   for(const i of ['1','2']){
    assert.ok(labels[i].font.includes(' '+fontPx+'px '));
    for(const k of ['slider','target'])gaps.push(mingap(labels[i].box,ab(rects[k].corners)));
    gaps.push(mingap(labels[i].box,labels.mass.box));
    assert.ok(labels[i].box.left>0&&labels[i].box.right<native.canvas.width);
   }
   gaps.push(mingap(labels['1'].box,labels['2'].box));
   const massPx=parseFloat(labels.mass.font.match(/([\d.]+)px /)?.[1]||'0');
   const grown=w>=1920;
   assert.equal(labels.mass.ink,grown?'#9d174d':'#f472b6');
   assert.ok(grown?massPx>=12:massPx===11,JSON.stringify({w,massPx}));
   if(w===3840){
    assert.equal(massPx,18);
    const q=labels.mass.at, c=native.canvas, baseline=Math.max(4,Math.round(.30*massPx));
    await p.mouse.move(c.left+q.x-10,c.top+q.y-baseline);await settle(p);
    const hover=await visual(p);r.hover=hover.paint.labels.mass;
    assert.equal(parseFloat(r.hover.font.match(/([\d.]+)px /)?.[1]||'0'),19);
    assert.deepEqual(hover.s,at);r.hover.original=await shot(p,'mass-hover-3840.png');
    await p.mouse.move(20,120);await settle(p);
   }
   const rec={native,fontPx,gaps,original:await shot(p,'15-incline-transfer-'+w+'-projector.png')};r.samePhysicsResize.push(rec);
   assert.ok(Math.min(...gaps)>4,JSON.stringify({w,gaps}));
   if(w===3840){assert.equal(fontPx,22);assert.ok(status.font.includes(' 20px '));}
  }
  await button(p,'btn-exit-fullscreen-speech').click();await button(p,'preset-select').waitFor();await settle(p);
  assert.deepEqual(await state(p),at);

 });


 out.status=out.holds.length?'HOLD_RETAINED':'PASS_SCOPED_CURRENT_MASS_INK';if(out.holds.length)process.exitCode=1;
}catch(e){out.error=short(e);out.status='HOLD_PRECHECK';process.exitCode=1;}
finally{
 await browser?.close();await new Promise(r=>server?.close(r)??r());
 fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify({status:out.status,holds:out.holds,sharedHolds:out.sharedHolds,error:out.error,phases:out.phases.map(({name,error})=>({name,error}))}));
}
