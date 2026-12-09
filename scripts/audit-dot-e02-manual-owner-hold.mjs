/** Read-only E02 manual-camera evidence, exact ordinary 390×844 hosts. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const model='em-capacitor-millikan',preset='closed-switch-const-u',dir='artifacts/e02-manual-owner-hold';
const product='9a1889381a4c7ec50bb0865dc3697f1e576d0e4b';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(source,process.env.GITHUB_SHA,'exact audit source');
const file=path.resolve('artifacts/e02-manual-fixture/e02.html'),data=fs.readFileSync(file);
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.ok(data.length>0&&data.length<=2500000);
const report={source,product,preset,fixture:{file:'e02.html',bytes:data.length,sha256:hash(data)},scope:'Two actual 390×844 ordinary classroom workbenches after trusted manual zoom. Read-only geometry/occlusion audit, no renderer or editor layout override, no changed parameter or time.',rows:[],errors:[]};
fs.mkdirSync(dir,{recursive:true});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const state=c=>c.evaluate(el=>({readback:JSON.parse(el.dataset.capacitorRendered??'null'),view:JSON.parse(el.dataset.capacitorView??'null'),canvas:el.getBoundingClientRect().toJSON()}));
const ids=['capacitor-dielectric','capacitor-source-u0'];
const bsel=id=>'[data-testid="direct-scalar-'+id+'"]';
const inkThreshold='max RGB ≥105, or max ≥65 with chroma ≥36';
const pick='[data-testid="floating-scope-dock"],[data-testid="stage-tool-dock"],[data-testid="right-control-panel"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="sf-parameter-panel"],[data-testid="tools-menu"]';
function instrument(){
  const onCanvas=t=>['simulation-canvas','sf-canvas'].includes(t?.dataset?.testid);
  window.__e02Manual={texts:[],generation:0,wheels:[]};
  const old=CanvasRenderingContext2D.prototype;
  for(const op of ['fillRect','clearRect']){
    const original=old[op];
    old[op]=function(x,y,w,h){
      const c=this.canvas,m=this.getTransform();
      if(onCanvas(c)&&x===0&&y===0&&m.b===0&&m.c===0&&Math.abs(m.e)<1&&Math.abs(m.f)<1&&w*m.a>=c.width-1&&h*m.d>=c.height-1){
        window.__e02Manual.texts.length=0;
        window.__e02Manual.generation++;
      }
      return original.call(this,x,y,w,h);
    };
  }
  const f=old.fillText;
  old.fillText=function(text,x,y,...rest){
    const c=this.canvas;
    if(onCanvas(c)){
      const m=this.getTransform(),r=c.getBoundingClientRect(),mt=this.measureText(String(text));
      if(m.b===0&&m.c===0&&m.a>0&&m.d>0){
        const xx=q=>(m.a*q+m.e)*r.width/c.width,yy=q=>(m.d*q+m.f)*r.height/c.height;
        window.__e02Manual.texts.push({text:String(text),left:xx(x-mt.actualBoundingBoxLeft),right:xx(x+mt.actualBoundingBoxRight),
          top:yy(y-mt.actualBoundingBoxAscent),bottom:yy(y+mt.actualBoundingBoxDescent),font:this.font});
      }
    }
    return f.call(this,text,x,y,...rest);
  };
  document.addEventListener('wheel',e=>{
    if(onCanvas(e.target))window.__e02Manual.wheels.push({trusted:e.isTrusted,x:e.clientX,y:e.clientY,dy:e.deltaY,id:e.target.dataset.testid});
  },true);
}
async function shot(page,row,name){
  const fn=row.host+'-'+name+'.png',b=await page.screenshot({path:path.join(dir,fn),animations:'disabled'});
  row.images.push({file:fn,sha256:hash(b),bytes:b.length});
}
async function inspect(c,editorSelector=null){
  return c.evaluate((el,{ids,pick,editorSelector,inkThreshold})=>{
    const cb=el.getBoundingClientRect(), cr=cb.toJSON();
    const {texts,generation}=window.__e02Manual;
    if(generation<1||texts.length<10)throw Error('No active science frame');
    const scientific=texts.filter(t=>/^(上板|下板|正对|● P|Eᵧ|静电计|参考 Q|电源 U|-?\d+ V$|d=)/.test(t.text))
      .map(t=>({...t,left:t.left+cb.left,right:t.right+cb.left,top:t.top+cb.top,bottom:t.bottom+cb.top}));
    if(!scientific.some(t=>t.text.startsWith('上板'))||!scientific.some(t=>t.text.startsWith('● P')))throw Error('Missing same-frame readouts');
    const identify=n=>n?.getAttribute?.('data-testid')??(n?.id||n?.tagName||null);
    const rectangle=(l,t,r,b)=>({left:l,top:t,right:r,bottom:b,width:Math.max(0,r-l),height:Math.max(0,b-t)});
    const visible={left:Math.max(0,cb.left),top:Math.max(0,cb.top),right:Math.min(innerWidth,cb.right),bottom:Math.min(innerHeight,cb.bottom)};
    const clipping=[];
    for(let node=el.parentElement;node;node=node.parentElement){
      const style=getComputedStyle(node), r=node.getBoundingClientRect();
      const x=/^(hidden|clip|scroll|auto)$/.test(style.overflowX),y=/^(hidden|clip|scroll|auto)$/.test(style.overflowY);
      if(!x&&!y)continue;
      const inner=rectangle(r.left+node.clientLeft,r.top+node.clientTop,
        r.left+node.clientLeft+node.clientWidth,r.top+node.clientTop+node.clientHeight);
      const previous={...visible};
      if(x){visible.left=Math.max(visible.left,inner.left);visible.right=Math.min(visible.right,inner.right);}
      if(y){visible.top=Math.max(visible.top,inner.top);visible.bottom=Math.min(visible.bottom,inner.bottom);}
      clipping.push({element:identify(node),overflowX:style.overflowX,overflowY:style.overflowY,inner,changed:Object.keys(visible).some(k=>previous[k]!==visible[k])});
    }
    const visibleCanvas=rectangle(visible.left,visible.top,visible.right,visible.bottom);
    const area=(a,b)=>rectangle(Math.max(a.left,b.left),Math.max(a.top,b.top),Math.min(a.right,b.right),Math.min(a.bottom,b.bottom));
    const hasOverlap=(a,b)=>{const o=area(a,b);return o.width>0&&o.height>0;};
    const obstacles=Array.from(document.querySelectorAll(pick)).filter(n=>{
      const k=getComputedStyle(n),r=n.getBoundingClientRect();return k.display!=='none'&&k.visibility!=='hidden'&&r.width>0&&r.height>0&&hasOverlap(visibleCanvas,r);
    }).map(n=>({id:identify(n),rect:n.getBoundingClientRect().toJSON()}));
    const read=n=>{
      const r=n.getBoundingClientRect(), e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return {rect:r.toJSON(),centerHit:e===n||n.contains(e),centerTopElement:identify(e),centerOwner:e?.closest?.('[data-scalar-group]')?.dataset.scalarGroup??null};
    };
    const pointers=ids.map(id=>{
      const n=document.querySelector('[data-testid="direct-scalar-'+id+'"]');if(!n)throw Error('Actual owner missing: '+id);
      const range=document.createRange();range.selectNodeContents(n);
      const s=n.parentElement.style;
      return {id,...read(n),text:n.textContent.trim(),textRect:range.getBoundingClientRect().toJSON(),
        wrapper:n.parentElement.getBoundingClientRect().toJSON(),
        width:s.getPropertyValue('--pf-direct-local-editor-width'),maxHeight:s.getPropertyValue('--pf-direct-local-editor-height')};
    });
    const popup=editorSelector?document.querySelector(editorSelector):null;
    const paint=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    const w=innerWidth,h=innerHeight,grid=new Uint8Array(w*h);
    function strength(R,G,B){const max=Math.max(R,G,B);return max>=105||max>=65&&max-Math.min(R,G,B)>=36;}
    for(let y=Math.max(0,Math.floor(visible.top));y<Math.min(h,Math.ceil(visible.bottom));y++)for(let x=Math.max(0,Math.floor(visible.left));x<Math.min(w,Math.ceil(visible.right));x++){
      const xx=Math.floor((x+.5-cb.left)*el.width/cb.width),yy=Math.floor((y+.5-cb.top)*el.height/cb.height),i=(yy*el.width+xx)*4;
      if(xx>=0&&xx<el.width&&yy>=0&&yy<el.height&&strength(paint[i],paint[i+1],paint[i+2]))grid[y*w+x]=1;
    }
    function inkBehind(r){
      let pixels=0;
      for(let y=Math.max(0,Math.floor(r.top));y<Math.min(h,Math.ceil(r.bottom));y++){
        for(let x=Math.max(0,Math.floor(r.left));x<Math.min(w,Math.ceil(r.right));x++)pixels+=grid[y*w+x];
      }
      return {strong:pixels,texts:scientific.map(t=>({text:t.text,...area(r,t)})).filter(t=>t.width>1&&t.height>1)};
    }
    for(const q of pointers)q.ink=inkBehind(q.rect);
    const expanded=popup?{...read(popup),ink:inkBehind(popup.getBoundingClientRect()),fields:[...popup.querySelectorAll('label,input,button')].map(read)}:null;
    // Hypothesis only. Model's future placement can replace current two owners,
    // so they are not obstacles to the candidate. No element is moved here.
    function block(b){
      for(let y=Math.max(0,Math.floor(b.top));y<Math.min(h,Math.ceil(b.bottom));y++){
        for(let x=Math.max(0,Math.floor(b.left));x<Math.min(w,Math.ceil(b.right));x++)grid[y*w+x]=1;
      }
    }
    for(const b of [...scientific,...obstacles.map(o=>o.rect)])block(b);
    const stride=w+1,ii=new Uint32Array(stride*(h+1));
    for(let y=1;y<=h;y++){
      let s=0;
      for(let x=1;x<=w;x++){s+=grid[(y-1)*w+x-1];ii[y*stride+x]=ii[(y-1)*stride+x]+s;}
    }
    const guard=6,left=Math.max(0,Math.ceil(visible.left)),right=Math.min(w,Math.floor(visible.right));
    const top=Math.max(0,Math.ceil(visible.top)),bottom=Math.min(h,Math.floor(visible.bottom)),step=42;
    const total=(x,y,w,h)=>ii[(y+h+guard)*stride+x+w+guard]-ii[(y-guard)*stride+x+w+guard]-
      ii[(y+h+guard)*stride+x-guard]+ii[(y-guard)*stride+x-guard];
    const lanes=[];
    for(const width of [148,218]){
      let best=null,distance=Infinity,count=0;
      for(let y=top+guard;y+104+guard<=bottom;y++)for(let x=left+guard;x+step+width+guard<=right;x++){
        if(total(x,y,width,68)||total(x+step,y,width,68)||total(x,y+74,30,30)||total(x+step,y+74,32,30))continue;
        count++;
        const old=pointers[0].rect, dx=x+step/2-(old.x+old.width/2),dy=y+89-(old.y+old.height/2);
        const d=dx*dx+dy*dy;
        if(d<distance){distance=d;best={x,y,width,height:68,secondX:x+step,triggerTop:y+74};}
      }
      if(best)best.liveCornerSampling=[[best.x+2,best.y+2],[best.secondX+width-2,best.y+66],
        [best.x+2,best.triggerTop+2],[best.secondX+31,best.triggerTop+29]].map(([x,y])=>({x,y,element:identify(document.elementFromPoint(x,y))}));
      lanes.push({width,height:68,guard,count,closest:best});
    }
    return {canvas:cr,visibleCanvas,clipping,obstacles,pointers,ownerOverlap:area(pointers[0].rect,pointers[1].rect),textOverlap:area(pointers[0].textRect,pointers[1].textRect),
      expanded,scientific,inkThreshold,readOnlyCandidateLanes:lanes,generation};
  },{ids,pick,editorSelector,inkThreshold});
}
const site=await startDistServer(),browser=await launchBrowser();
try{
  for(const host of ['web','file']){
    const row={host,images:[]};report.rows.push(row);
    const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:'zh-CN',offline:host==='file',serviceWorkers:'block'});
    try{
      const page=await ctx.newPage();page.setDefaultTimeout(11000);await page.addInitScript(instrument);
      page.on('pageerror',e=>report.errors.push(host+': '+e.message));
      await page.route('**/*',route=>{
        const u=route.request().url();
        if(/^https?:/.test(u)&&(host==='file'||!u.startsWith(site.origin+'/'))){report.errors.push('unexpected external '+u);return route.abort();}
        return route.continue();
      });
      await page.goto(host==='file'?pathToFileURL(file).href:site.origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
      assert.equal(new URL(page.url()).protocol,host==='file'?'file:':'http:');
      const id=host==='file'?'sf-canvas':'simulation-canvas',c=page.getByTestId(id);
      await page.waitForFunction(id=>{
        const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorRendered??'null');
        return s?.t===0&&s.switchMode==='closed-const-u'&&s.distanceMm===16&&s.areaRatioS===.85&&s.dielectricEr===2.5&&!s.oilDropEnabled;
      },id);
      if(host==='file'){
        const panel=page.getByTestId('sf-parameter-panel');
        if(await panel.getAttribute('hidden')===null)await page.getByTestId('sf-toggle-parameters').click();
        await panel.waitFor({state:'hidden'});
      }else{
        const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible())await close.click();
      }
      await c.scrollIntoViewIfNeeded();await settle(page);
      const before=await state(c);row.before=before;
      for(const item of ids){
        const group=page.locator(bsel(item));
        assert.equal(await group.evaluate(el=>el.parentElement.style.getPropertyValue('--pf-direct-local-editor-height')),'70px',
          'actual starting class has the existing certified shelf');
      }
      const r=before.canvas,point={x:r.x+.19*r.width,y:r.y+.16*r.height};
      assert.ok(await c.evaluate((el,p)=>document.elementFromPoint(p.x,p.y)===el,point));
      await page.mouse.move(point.x,point.y);await page.mouse.wheel(0,65);
      await page.waitForFunction(({id,s})=>Math.abs(JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorView??'null')?.scale-s)>1e-4,{id,s:before.view.scale});
      await settle(page);
      row.after=await state(c);assert.deepEqual(row.after.readback,before.readback);
      row.wheel=await page.evaluate(()=>window.__e02Manual.wheels);
      assert.ok(row.wheel.some(w=>w.trusted&&w.dy===65&&w.id===id));
      row.manual=await inspect(c);
      for(const g of row.manual.pointers)assert.deepEqual([g.width,g.maxHeight],['218px','185px']);
      const [e,u]=row.manual.pointers;
      assert.equal(e.centerHit,false);assert.equal(e.centerOwner,'capacitor-source-u0');
      assert.equal(u.centerHit,true);
      assert.ok(row.manual.ownerOverlap.width>0&&row.manual.ownerOverlap.height>0);
      await shot(page,row,'manual-idle');
      const owner=page.locator(bsel('capacitor-source-u0'));
      await owner.click();
      const selector='[id='+JSON.stringify(await owner.getAttribute('aria-controls'))+']', editor=page.locator(selector);
      await editor.waitFor({state:'visible'});
      row.openU0=await inspect(c,selector);
      assert.ok(row.openU0.expanded?.ink.strong>0,'real open legacy popup still covers model ink');
      await shot(page,row,'manual-source-editor');
      await editor.locator('input').press('Escape');await editor.waitFor({state:'hidden'});
      assert.deepEqual((await state(c)).readback,before.readback);
      row.status='VERIFIED_MANUAL_OWNER_AND_INK_HOLD';
    }catch(e){row.error=String(e.stack??e);await shot(page,row,'HOLD').catch(()=>{});}
    finally{await ctx.close();}
  }
}finally{
  report.status=report.rows.length===2&&report.rows.every(r=>r.status==='VERIFIED_MANUAL_OWNER_AND_INK_HOLD')&&!report.errors.length?'DIAGNOSTIC_COMPLETE_VISUAL_HOLD':'INCOMPLETE';
  fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();await new Promise(r=>site.server.close(r));
}
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.host,r.status,r.error]),errors:report.errors},null,2));
if(report.status!=='DIAGNOSTIC_COMPLETE_VISUAL_HOLD')process.exitCode=1;
