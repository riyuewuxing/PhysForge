import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/w02-axis-tick-rail',model='wave-2d-ripple-fdtd',preset='fdtd-single-slit-diffraction';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'INCOMPLETE',cases:[],errors:[]};
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const measure=p=>p.evaluate(()=>{
 const c=document.querySelector('[data-testid=simulation-canvas]');
 if(!c?.dataset.rippleView||!c?.dataset.rippleRendered)return null;
 const v=JSON.parse(c.dataset.rippleView),s=JSON.parse(c.dataset.rippleRendered), b=c.getBoundingClientRect();
 const origin=[v.width*.45+v.offsetX,v.height*.5+v.offsetY],m=Math.min(v.width,v.height)*.24*v.scale;
 const pos=(x,y)=>[b.left+(origin[0]+x*m)*b.width/v.width,b.top+(origin[1]-y*m)*b.height/v.height];
 const x=v.bounds.maxX-.35, y=v.bounds.maxY-.88;
 const tl=pos(x-2.07,y),br=pos(x,v.bounds.minY+.7),t=pos((s.screenI-s.wallI)*.05,0);
 const read=(key)=>{const r=document.querySelector('[data-testid="'+key+'"]')?.getBoundingClientRect();return r?.width&&r?.height?{l:r.left,r:r.right,t:r.top,b:r.bottom}:null;};
 return {v,story:read('story-hud'),formula:read('fullscreen-formula'),controls:read('fullscreen-controls'),
    canvas:{l:b.left,r:b.right,t:b.top,b:b.bottom},profile:{l:tl[0],r:br[0],t:tl[1],b:br[1]},screen:t,physics:s};
});
const snap=async(p,record,n)=>{
 const file=n+'.png',b=await p.screenshot({type:'png'});fs.writeFileSync(path.join(out,file),b);
 (record.originals??=[]).push({file,sha:sha(b)});
};
const outside=(a,q)=>Math.max(a.l-q.r,q.l-a.r,a.t-q.b,q.t-a.b);
let browser,server;
try{
 const s=await startDistServer();server=s.server;browser=await launchBrowser();report.browser=browser.version();
 for(const [width,height,dpr] of [[1024,576,2]]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
  const p=await ctx.newPage(),c={width,height,dpr};report.cases.push(c);p.setDefaultTimeout(11000);
  p.on('pageerror',e=>report.errors.push(e.message));
  await p.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,old=proto.fillText;
   proto.fillText=function(t,x,y){
    // Discard telemetry from the default double-slit or earlier layout.
    if(this.canvas?.dataset?.testid==='simulation-canvas'&&t==='二维波动池 · 单缝衍射')window.__rippleNotes={};
    if(this.canvas?.dataset?.testid==='simulation-canvas'&&typeof t==='string'&&t.startsWith('200 × 150 网格 ·')){
      const k=this.measureText(t),m=this.getTransform();
      window.__rippleGrid={x,t,px:parseFloat(this.font.match(/([\d.]+)px/)?.[1]||'0'),top:((y-k.actualBoundingBoxAscent)*m.d+m.f)*this.canvas.getBoundingClientRect().height/this.canvas.height,bottom:((y+k.actualBoundingBoxDescent)*m.d+m.f)*this.canvas.getBoundingClientRect().height/this.canvas.height};
    }
    if(this.canvas?.dataset?.testid==='simulation-canvas'&&typeof t==='string'&&/^-?[0-3]$/.test(t)){
      const k=this.measureText(t),m=this.getTransform(),q=this.canvas.getBoundingClientRect(),sx=q.width/this.canvas.width,sy=q.height/this.canvas.height;
      const xCss=q.left+(m.a*x+m.e)*sx,yCss=q.top+(m.d*y+m.f)*sy;
      (window.__rippleTicks??={})[t]={x:xCss,y:yCss,left:xCss-k.actualBoundingBoxLeft*m.a*sx,right:xCss+k.actualBoundingBoxRight*m.a*sx};
    }
    if(this.canvas?.dataset?.testid==='simulation-canvas'&&typeof t==='string'&&/^(y\/m|尚未开始平均|等待|t ≥ )/.test(t)){
      const k=this.measureText(t),m=this.getTransform(),q=this.canvas.getBoundingClientRect(),sx=q.width/this.canvas.width,sy=q.height/this.canvas.height;
      const xCss=q.left+(m.a*x+m.e)*sx,yCss=q.top+(m.d*y+m.f)*sy;
      (window.__rippleNotes??={})[t]={left:xCss-k.actualBoundingBoxLeft*m.a*sx,right:xCss+k.actualBoundingBoxRight*m.a*sx,top:yCss-k.actualBoundingBoxAscent*m.d*sy,bottom:yCss+k.actualBoundingBoxDescent*m.d*sy};
    }
    return old.apply(this,arguments);
   };
  });
  try{
   await p.goto(s.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
   await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
   await p.getByTestId('preset-select').selectOption(preset);
   await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered||'null')?.mode==='single-slit');
   await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-formula').waitFor();await settle(p);
   const direct=await measure(p);assert.ok(direct.v.automatic);assert.equal(direct.physics.outerTime,0);
   await snap(p,c,width+'-dpr'+dpr+'-actual-stock-single-slit-direct');
   c.directMetadata=await p.evaluate(()=>window.__rippleGrid);
   await p.getByTestId('btn-toggle-story').click();
   await p.getByTestId('story-hud').getByRole('button',{name:/第 2 镜/}).click();
   await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='2/6');
   await settle(p);const story=await measure(p);c.direct={...direct,physics:undefined};c.story={...story,physics:undefined};
   await snap(p,c,width+'-dpr'+dpr+'-actual-stock-single-slit-story');
   c.metadata=await p.evaluate(()=>window.__rippleGrid);
   c.ticks=await p.evaluate(()=>window.__rippleTicks);
   assert.deepEqual(Object.keys(c.ticks).map(Number).sort((a,b)=>a-b),[-3,-2,-1,0,1,2,3]);
   const cssPerM=(story.profile.r-story.profile.l)/2.07,left=story.profile.l-.38*cssPerM;
   const centerX=(left+story.profile.l)/2,centerY=(story.profile.t+story.profile.b)/2;
   for(let j=-3;j<=3;j++){const k=c.ticks[j];assert.ok(Math.abs(k.x-centerX)<.2&&Math.abs(k.y-(centerY+.025*cssPerM-j*cssPerM))<.4&&k.left>left&&k.right<story.profile.l,JSON.stringify({j,k,left,centerX,centerY,cssPerM}));}
   for(const [stage,v,label] of [['Story',c.story,c.metadata],['Direct',c.direct,c.directMetadata]]) assert.ok(label&&label.bottom+v.canvas.t<=v.profile.t-3, JSON.stringify({stage,label,profile:v.profile}));
   assert.ok(c.metadata.px>=(width===3840?19:width===2560?15:width===1920?12:11),'native typography requirement '+JSON.stringify(c.metadata));

   c.profileNotes=await p.evaluate(()=>window.__rippleNotes);
   if(width===1024){
    for(const [name,note] of Object.entries(c.profileNotes)){
      assert.ok(note.left>=story.profile.l+2&&note.right<=story.profile.r-2,JSON.stringify({name,note,profile:story.profile}));
    }
    assert.ok(Object.keys(c.profileNotes).includes('y/m'));
    assert.ok(Object.keys(c.profileNotes).includes('尚未开始平均'));
    assert.ok(Object.keys(c.profileNotes).some(n=>n.startsWith('等待')));
    const ns=Object.values(c.profileNotes).sort((a,b)=>a.top-b.top);
    for(let i=1;i<ns.length;i++)assert.ok(ns[i].top-ns[i-1].bottom>=2,JSON.stringify(ns));
   }
   assert.equal(story.physics.mode,'single-slit');assert.equal(story.physics.outerTime,0);
   assert.deepEqual(story.physics,direct.physics);
   assert.ok(story.v.automatic&&story.formula&&story.story&&story.controls);
   assert.ok(story.profile.l>story.canvas.l+12&&story.profile.r<story.canvas.r-12);
   for(const q of [story.formula,story.controls,story.story])assert.ok(outside(story.profile,q)>=12,JSON.stringify({profile:story.profile,q}));
   assert.ok(story.screen[0]<story.profile.l&&story.screen[0]>story.canvas.l);
   assert.ok(story.profile.r-story.profile.l>=65&&story.profile.b-story.profile.t>=150,'legible true profile');
   // A different generated beat must not inherit the stock camera opt-in.
   await p.getByTestId('story-hud').getByRole('button',{name:/第 1 镜/}).click();
   await p.waitForFunction(()=>document.querySelector('[data-testid=story-progress]')?.textContent==='1/6');
   await settle(p);const other=await measure(p);assert.equal(other.v.automatic,false);assert.notEqual(other.physics.mode,'single-slit');
   c.otherBeat={mode:other.physics.mode,auto:other.v.automatic};
   c.status='PASS_SCOPED';
  }catch(e){c.status='HOLD';c.error=String(e.stack??e);try{await snap(p,c,width+'-dpr'+dpr+'-actual-stopped');}catch{}}
  finally{await ctx.close();}
 }
 assert.deepEqual(report.errors,[]);report.status=report.cases.every(c=>c.status==='PASS_SCOPED')?'PASS_SCOPED_TRUE_PROFILE_PROJECTION':'HOLD_RETAINED';
 if(report.status==='HOLD_RETAINED')process.exitCode=1;
}catch(e){report.error=String(e.stack??e);process.exitCode=1;}
finally{await browser?.close();await new Promise(r=>server?.close(r)??r());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,error:report.error,issues:report.cases.map(c=>[c.width,c.error])}));}
