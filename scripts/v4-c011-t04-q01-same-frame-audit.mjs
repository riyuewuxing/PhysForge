import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),dist='apps/web/dist',out='artifacts/c011-t04-q01';
const digest=b=>createHash('sha256').update(b).digest('hex');
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),digest(fs.readFileSync(p))]];});
assert.equal(source,'63d95d1fd4a092f28a3440ec4a2bcab11328f068');assert.equal(build.source,source);assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
const groups={"em-capacitor-millikan":["millikan-oil-drop-balance","top-plate-grounded-potential","millikan-free-fall","millikan-rise-contact","capacitor-reversed-polarity","capacitor-reference-double-gap"],"em-electrostatic-field":["equal-same-sign-charges","uniform-three-point-trisection","deflection-capacitor-tube","uniform-reordered-potential","uniform-equal-potential","deflection-plate-contact","deflection-negative-charge","deflection-neutral"]};
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer(),rows=[],errors=[],external=[];let browser;
try{
 browser=await launchBrowser();
 const context=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
 await context.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),fill=proto.fillRect,ft=proto.fillText,arc=proto.arc,rr=proto.roundRect;
  const target=c=>c.dataset.testid==='simulation-canvas';
  const box=(ctx,x,y)=>{const c=ctx.canvas,r=c.getBoundingClientRect(),m=ctx.getTransform();return {x:(m.a*x+m.c*y+m.e)*r.width/c.width,y:(m.b*x+m.d*y+m.f)*r.height/c.height};};
  proto.fillRect=function(x,y,w,h,...a){const c=this.canvas,m=this.getTransform();if(target(c)&&x===0&&y===0&&Math.abs(w*m.a-c.width)<3&&Math.abs(h*m.d-c.height)<3)frames.set(c,{model:document.querySelector('[data-testid=app-shell]')?.dataset.modelId,texts:[],arcs:[],rects:[]});return fill.call(this,x,y,w,h,...a);};
  proto.fillText=function(t,x,y,...a){const f=frames.get(this.canvas);if(f){const q=this.measureText(t),l=box(this,x-q.actualBoundingBoxLeft,y-q.actualBoundingBoxAscent),r=box(this,x+q.actualBoundingBoxRight,y+q.actualBoundingBoxDescent);f.texts.push({text:String(t),font:this.font,...box(this,x,y),l:l.x,r:r.x,u:l.y,b:r.y});}return ft.call(this,t,x,y,...a);};
  proto.arc=function(x,y,r,...a){const f=frames.get(this.canvas);if(f){const p=box(this,x,y),q=box(this,x+r,y);f.arcs.push({...p,r:Math.abs(q.x-p.x),start:a[0],end:a[1]});}return arc.call(this,x,y,r,...a);};
  proto.roundRect=function(x,y,w,h,...a){const f=frames.get(this.canvas);if(f){const p=box(this,x,y),q=box(this,x+w,y+h);f.rects.push({l:p.x,u:p.y,r:q.x,b:q.y});}return rr.call(this,x,y,w,h,...a);};
  window.pfQ01Frame=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');if(!c)return null;const r=c.getBoundingClientRect();return {frame:frames.get(c),state:JSON.parse(c.dataset.capacitorRendered??c.dataset.electroRendered??'null'),view:JSON.parse(c.dataset.capacitorView??'null'),width:r.width,height:r.height};};
 });
 const page=await context.newPage();page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 for(const [model,ids] of Object.entries(groups))for(const preset of ids){
  const row={model,preset,status:'HOLD',issues:[],captures:[]};rows.push(row);
  for(const vp of [{width:1280,height:720},{width:390,height:844}]){
   try{
    await page.setViewportSize(vp);
    await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    if(!await page.getByTestId('preset-select').count())await page.getByTestId('rail-btn-parameters').click();
    await selectPreset(page,preset,true);await settle();
    await page.waitForFunction(m=>{const f=window.pfQ01Frame();return f?.frame?.model===m&&f.state?.t===0&&f.frame.texts.length>0;},model);
    const before=await page.evaluate(()=>window.pfQ01Frame().state);
    await page.getByTestId('btn-close-parameter-panel').click();await page.getByTestId('right-control-panel').waitFor({state:'detached'});await settle();
    const capture=async tag=>{
     await settle();const proof=await page.evaluate(()=>window.pfQ01Frame()),s=proof.state,f=proof.frame;
     assert.equal(f.model,model);assert.deepEqual(s,before);assert.ok(f.texts.length>0);
     const name=model+'--'+preset+'--'+vp.width+'--'+tag+'.png',buf=await page.screenshot({path:out+'/'+name});row.captures.push({name,sha256:digest(buf),proof});
     const need=(text)=>{if(!f.texts.some(x=>x.text===text))row.issues.push({tag,width:vp.width,kind:'missing-exact-label',text});};
     if(model==='em-capacitor-millikan'){
       need('上板 φ='+s.phiTopV.toFixed(1)+' V');need('下板 φ='+s.phiBottomV.toFixed(1)+' V'+(s.groundMode==='none'?' · 中面零势':''));need('d='+s.distanceMm+' mm');need(s.voltageV.toFixed(0)+' V');
       const boxes=proof.view?.boxes??[];
       for(const id of ['top-plate','bottom-plate']){const b=boxes.find(x=>x.id===id);if(!b||!f.rects.some(r=>Math.abs(r.l-(b.left+2))<2&&Math.abs(r.r-(b.right-2))<2&&Math.abs(r.u-(b.top+2))<2&&Math.abs(r.b-(b.bottom-2))<2))row.issues.push({tag,width:vp.width,kind:'actual-plate-geometry-mismatch',id});}
       for(const [id,text] of [['top-potential','上板 φ='],['bottom-potential','下板 φ=']]){const b=boxes.find(x=>x.id===id),l=f.texts.find(x=>x.text.startsWith(text));if(!b||!l||Math.abs(l.x-(b.left+b.right)/2)>2||Math.abs(l.y-(b.top+b.bottom)/2)>2)row.issues.push({tag,width:vp.width,kind:'label-anchor-mismatch',id});}
     }else if(s.mode==='dipole-point-charges'){
       need('q₁='+(s.q1MicroC>0?'+':'')+s.q1MicroC+' μC');need('q₂='+(s.q2MicroC>0?'+':'')+s.q2MicroC+' μC');
     }else if(s.mode==='uniform-three-point'){
       need('A('+s.phiA+'V)');need('B('+s.phiB+'V)');need('C('+s.phiC+'V)');
       if(s.phiA===s.phiB&&s.phiB===s.phiC)need('E = 0 · 全平面等势');
     }else if(s.mode==='deflection-tube'){
       if(s.uDeflectV===0){if(f.texts.filter(t=>t.text==='0 V').length<2)row.issues.push({tag,width:vp.width,kind:'zero-plate-labels'});}
       else{need('− 极板');need('+ 极板');}
     }
     if(f.texts.some(t=>/F安 =|电源 E|B = 1\.5 T · 垂直纸面向里/.test(t.text)))row.issues.push({tag,width:vp.width,kind:'stale-other-model-paint'});
    };
    await capture('bench');
    if(vp.width===390){await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').waitFor({state:'visible'});await capture('full');}
   }catch(e){row.issues.push({width:vp.width,kind:'exception',message:String(e)});await page.screenshot({path:out+'/'+model+'--'+preset+'--'+vp.width+'--HOLD.png'}).catch(()=>{});}
  }
  row.status=row.issues.length?'HOLD':'PASS_SCOPED';fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,rows,errors,external},null,2));
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(rows.length,14);if(rows.some(r=>r.status==='HOLD'))process.exitCode=1;
}finally{await browser?.close();await new Promise(r=>server.close(r));}
