import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const [host,size]=process.argv.slice(2), compact=size==='compact',offline=host==='file';
assert.ok(['web','file'].includes(host)&&['compact','wide'].includes(size));
const model='comp-rigid-rolling-slip',preset='bowling-backspin-return',id=offline?'sf-canvas':'simulation-canvas';
const out='artifacts/c01-popup-ink/'+host+'-'+size;fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,host,size,preset,errors:[],images:[]},sha=b=>createHash('sha256').update(b).digest('hex');
const browser=await launchBrowser(),site=offline?null:await startDistServer();
const context=await browser.newContext({viewport:{width:1440,height:900},hasTouch:true,offline,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url())});
await page.addInitScript(()=>{
  window.__c01texts=new WeakMap();window.__c01events=[];
  for(const kind of ['click','keydown','input','submit','touchstart','wheel'])document.addEventListener(kind,e=>{const n=e.target;if(n instanceof Element&&n.closest('[data-scalar-group="slip-properties"]'))window.__c01events.push({kind,key:e.key??null,test:n.getAttribute('data-testid'),trusted:e.isTrusted})},true);
  const fx=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(t,x,y,...rest){
    const value=String(t),canvas=this.canvas;
    if(canvas instanceof HTMLCanvasElement&&['sf-canvas','simulation-canvas'].includes(canvas.dataset.testid)){
      if(/^(滑动 ·|纯滚动 ·)/.test(value))window.__c01texts.set(canvas,new Map());
      const map=window.__c01texts.get(canvas);
      if(map&&(/^(滑动 ·|纯滚动 ·|质心 v|接触点转动分量|接触点合速度|地面位置 x=|局部显示窗口原点|平动动能|转动动能|滑动耗散 Q|f=|预测 t_c=|已进入纯滚|μk=0)/.test(value)||/^-?\d+(?:\.\d+)?$/.test(value))){
        const c=this.getTransform(),m=this.measureText(value);
        const corners=[[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent],[x-m.actualBoundingBoxLeft,y+m.actualBoundingBoxDescent]].map(([a,b])=>({x:c.a*a+c.c*b+c.e,y:c.b*a+c.d*b+c.f}));
        map.set(value,{text:value,font:this.font,metric:{left:Math.min(...corners.map(k=>k.x)),right:Math.max(...corners.map(k=>k.x)),top:Math.min(...corners.map(k=>k.y)),bottom:Math.max(...corners.map(k=>k.y))},basis:Math.hypot(c.c,c.d),fontPx:Number(this.font.match(/([\d.]+)px/)?.[1]||0)});
      }
    }
    return fx.call(this,t,x,y,...rest);
  };
});
const owner=page.getByTestId('direct-scalar-slip-properties'),field=page.getByTestId('direct-scalar-value-muK');
const read=()=>page.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.rigidRollingRendered));
const near=(a,b,k)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8,k+': '+a+' / '+b);
const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
const shot=async(name,emit=false)=>{const b=await page.screenshot({path:out+'/'+name+'.png'});report.images.push({file:name+'.png',sha256:sha(b)});if(emit){const bytes=await page.screenshot({type:'jpeg',quality:78});fs.writeFileSync(out+'/'+name+'-preview.jpg',bytes);}};
async function inspect(search){
  return await owner.evaluate((button,{id,search})=>{
    const cv=document.querySelector('[data-testid="'+id+'"]'),g=cv.getContext('2d'),bounds=cv.getBoundingClientRect();
    const xScale=bounds.width/cv.width,yScale=bounds.height/cv.height;
    const R=(l,t,r,b)=>({l,t,r,b,w:r-l,h:b-t}),dom=el=>{const a=el.getBoundingClientRect();return R(a.left,a.top,a.right,a.bottom)};
    const C=dom(cv),P=document.getElementById(button.getAttribute('aria-controls')||'');if(!(P instanceof HTMLElement))throw Error('Missing full aria-controls owner');
    const B=dom(button),E=dom(P),cross=(a,b)=>Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))*Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t));
    const labels=Array.from(window.__c01texts.get(cv)?.values()||[],j=>({text:j.text,font:j.font,cssPx:j.fontPx*j.basis*yScale,ink:R(C.l+j.metric.left*xScale,C.t+j.metric.top*yScale,C.l+j.metric.right*xScale,C.t+j.metric.bottom*yScale)}));
    const d=JSON.parse(cv.dataset.rigidRollingRendered),ppm=d.handles.scale/.030,zeroX=d.handles.v.x-d.v0*.03*ppm,zeroY=d.handles.v.y+(1.24-.09)*ppm;
    const W=(x,y)=>({x:C.l+zeroX+x*ppm,y:C.t+zeroY-y*ppm});const b=d.selected,ctr=W(b.center.x,b.center.y),con=W(b.contact.x,b.contact.y),a=W(b.trackStart.x,b.trackStart.y),z=W(b.trackEnd.x,b.trackEnd.y),rad=ppm*b.radius;
    const narrow=(a,b,r)=>R(Math.min(a.x,b.x)-r,Math.min(a.y,b.y)-r,Math.max(a.x,b.x)+r,Math.max(a.y,b.y)+r);
    const graphics=[{name:'wheel',box:R(ctr.x-rad,ctr.y-rad,ctr.x+rad,ctr.y+rad)},{name:'contact',box:R(con.x-1.5,con.y-1.5,con.x+1.5,con.y+1.5)},{name:'track',box:narrow(a,z,1)}];
    for(const [n,y,v] of [['v',1.15,d.v],['-omegaR',.82,-d.omega*d.R],['u',.49,d.q.u]])graphics.push({name:n,box:narrow(W(0,y),W(v*.03,y),1.5)});
    const img=g.getImageData(0,0,cv.width,cv.height).data,ww=Math.ceil(C.w),hh=Math.ceil(C.h),stride=ww+1,ii=new Uint32Array((ww+1)*(hh+1));
    for(let y=0;y<hh;y++){let row=0;for(let x=0;x<ww;x++){const i=4*(Math.min(cv.height-1,Math.floor((y+.5)/yScale))*cv.width+Math.min(cv.width-1,Math.floor((x+.5)/xScale)));const a=img[i+3]/255,max=Math.max(img[i],img[i+1],img[i+2]),mn=Math.min(img[i],img[i+1],img[i+2]);row+=a*max>=108&&(a*mn>=105||a*(max-mn)>=40)?1:0;ii[(y+1)*stride+x+1]=ii[y*stride+x+1]+row}}
    const area=(l,t,r,b)=>{l=Math.min(ww,Math.max(0,Math.floor(l)));t=Math.min(hh,Math.max(0,Math.floor(t)));r=Math.min(ww,Math.max(0,Math.ceil(r)));b=Math.min(hh,Math.max(0,Math.ceil(b)));return r<=l||b<=t?0:ii[b*stride+r]-ii[t*stride+r]-ii[b*stride+l]+ii[t*stride+l]};
    const rawCount=a=>area(a.l-C.l,a.t-C.t,a.r-C.l,a.b-C.t);
    const labelClashes=[];for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const ar=cross(labels[i].ink,labels[j].ink);if(ar>0)labelClashes.push([labels[i].text,labels[j].text,ar])}
    const feasibility=[];if(search){
      for(const w of [218,184,168,152,144,136,128,120,114]){
        const copy=P.cloneNode(true);copy.removeAttribute('id');for(const e of copy.querySelectorAll('[id]'))e.removeAttribute('id');copy.setAttribute('aria-hidden','true');copy.inert=true;copy.style.cssText+=';pointer-events:none;visibility:hidden;position:fixed;left:0;top:0;bottom:auto;width:'+w+'px;max-height:none;height:auto;';P.parentElement.append(copy);
        const pad=parseFloat(getComputedStyle(copy).paddingTop)+parseFloat(getComputedStyle(copy).paddingBottom)+2,formH=Array.from(copy.querySelectorAll('form'),q=>q.getBoundingClientRect().height);
        const minH=Math.ceil(pad+Math.max(...formH)),fullH=Math.ceil(copy.getBoundingClientRect().height);
        const select=copy.querySelector('select'),ss=getComputedStyle(select),textG=document.createElement('canvas').getContext('2d');textG.font=ss.font||ss.fontSize+' '+ss.fontFamily;const need=textG.measureText(select.selectedOptions[0].textContent).width+20;const selectW=select.getBoundingClientRect().width;copy.remove();
        const ans={w,minH,fullH,selectW,selectedTextNeed:need,types:[]};
        for(const [name,h] of [['oneForm',minH],['allForms',fullH]]){let best=Infinity,pos=null,zero=0;for(let y=5;y+h<=hh-5;y++)for(let x=5;x+w<=ww-5;x++){const n=area(x-2,y-2,x+w+2,y+h+2);if(n<best){best=n;pos=[x,y]}if(n===0)zero++}ans.types.push({name,h,min:Number.isFinite(best)?best:null,pos,zero})}feasibility.push(ans);
      }
    }
    const controls=[...P.querySelectorAll('label,input,select,button')].map(e=>({tag:e.tagName,test:e.dataset.testid||null,text:e.tagName==='LABEL'?e.textContent:null,box:dom(e)}));
    return {canvas:C,canvasInternal:[cv.width,cv.height],owner:B,editor:E,editorId:P.id,scroll:{height:P.scrollHeight,client:P.clientHeight,top:P.scrollTop},controls,labels,graphics,renderedWheelsPx:rad*2,ownerInk:rawCount(B),popupInk:rawCount(E),canvasInk:ii[hh*stride+ww],labelOverlaps:labels.filter(q=>cross(q.ink,E)>0).map(q=>[q.text,cross(q.ink,E)]),graphicOverlaps:graphics.filter(q=>cross(q.box,E)>0).map(q=>[q.name,cross(q.box,E)]),labelClashes,viewport:{w:innerWidth,h:innerHeight},feasibility};
  },{id,search});
}
try{
  if(offline){const f=process.env.PF_C01_FILE_HTML;const buf=fs.readFileSync(f);report.html={bytes:buf.length,sha256:sha(buf)};await page.goto(pathToFileURL(f).href);}
  else{await page.goto(site.origin+'/PhysForge/?model='+model);await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='comp-rigid-rolling-slip');await selectPreset(page,preset,true)}
  await page.setViewportSize(compact?{width:390,height:640}:{width:1024,height:768});
  if(offline){const toggle=page.getByTestId('sf-toggle-parameters');if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();}
  const close=page.getByTestId('btn-close-parameter-panel');if(await close.isVisible().catch(()=>false))await close.click();
  await page.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rigidRollingRendered||'null');return s?.scenario==='flat-bowling-slip'&&s.t===0},id);await owner.waitFor();await settle();
  report.before=await read();const b=report.before;assert.equal(b.mode,'slipping');near(b.mu,.3,'mu');near(b.q.u,b.v-b.omega*b.R,'u');near(b.q.f,-b.mu*b.m*9.8*Math.sign(b.q.u),'friction');assert.ok(b.q.predictedTime>0&&b.tC===null);
  await shot('closed',compact);await owner.tap();await field.waitFor();await settle();report.geometry=await inspect(compact);await shot('open',compact);
  report.topmost=await owner.evaluate(b=>{const p=document.getElementById(b.getAttribute('aria-controls')),r=p.getBoundingClientRect();return [.08,.5,.92].flatMap(f=>[.08,.5,.92].map(g=>{const x=r.left+r.width*f,y=r.top+r.height*g,z=document.elementFromPoint(x,y);return {x,y,hit:z===p||p.contains(z),id:z?.closest('[data-testid]')?.dataset.testid||null}}))});
  assert.ok(report.geometry.labels.some(x=>x.text.startsWith('f='))&&report.geometry.labels.some(x=>x.text.startsWith('预测 t_c=')));
  const panel=page.locator('[data-scalar-group="slip-properties"] div[id]');report.fieldReach=[];
  for(const name of ['shape','massKg','muK']){const input=page.getByTestId('direct-scalar-value-'+name);await input.scrollIntoViewIfNeeded();const q=await input.evaluate(n=>{const form=n.closest('form'),panel=form.parentElement,el=form.querySelector('button'),z=n.getBoundingClientRect(),a=el.getBoundingClientRect(),p=panel.getBoundingClientRect(),l=form.querySelector('label').getBoundingClientRect(),hit=r=>document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return {label:form.querySelector('label').textContent,labelFully:l.left>=p.left&&l.right<=p.right&&l.top>=p.top&&l.bottom<=p.bottom,input:n===hit(z),apply:el===hit(a),applyFully:a.top>=p.top&&a.bottom<=p.bottom&&a.left>=p.left&&a.right<=p.right,scroll:panel.scrollTop}});report.fieldReach.push({name,...q});}
  await field.focus();await page.keyboard.press('Control+A');await page.keyboard.type('0.4');near(Number(await field.inputValue()),.4,'draft');await shot('draft');await page.keyboard.press('Escape');await field.waitFor({state:'hidden'});assert.ok(await owner.evaluate(b=>b===document.activeElement));report.cancelled=await read();
  for(const k of ['t','m','R','v','omega','energy','mu'])near(report.cancelled[k],b[k],'escape '+k);
  await owner.click();await field.waitFor();await field.scrollIntoViewIfNeeded();near(Number(await field.inputValue()),.3,'reopen');await field.focus();await page.keyboard.press('Control+A');await page.keyboard.type('0.4');await page.keyboard.press('Enter');
  await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.rigidRollingRendered).mu===.4,id);report.committed=await read();
  const c=report.committed;for(const k of ['t','m','R','v','omega','energy'])near(c[k],b[k],'committed '+k);near(c.q.f,-.4*c.m*9.8*Math.sign(c.q.u),'committed friction');near(c.q.u,b.q.u,'committed u');assert.equal(c.mode,'slipping');assert.ok(c.tC===null&&c.q.predictedTime<b.q.predictedTime);
  report.events=await page.evaluate(()=>window.__c01events);assert.ok(report.events.some(e=>e.kind==='touchstart'&&e.trusted));for(const key of ['Escape','Enter'])assert.ok(report.events.some(e=>e.kind==='keydown'&&e.key===key&&e.trusted));assert.deepEqual(report.errors,[]);await shot('committed');
  if(host==='web'&&compact){
   const g=report.geometry;assert.equal(g.popupInk,0,'real scientific pixels behind complete editor');assert.deepEqual(g.labelOverlaps,[]);assert.deepEqual(g.graphicOverlaps,[]);assert.ok(report.topmost.every(x=>x.hit),'actual host overlays obscure form: '+JSON.stringify(report.topmost));assert.ok(report.fieldReach.every(x=>x.labelFully&&x.input&&x.apply&&x.applyFully),'form reach');
 }
 report.status=host==='web'&&compact?'PASS_SCOPED_OPEN_EDITOR':'MEASURED_NOT_VISUAL_PASS';
}catch(e){report.error=String(e.stack||e);report.status='HARNESS_HOLD';await shot('hold',compact).catch(()=>{});process.exitCode=1;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');const g=report.geometry;console.log('C01_SUMMARY '+JSON.stringify({host,size,status:report.status,error:report.error,topmost:report.topmost,canvas:g?.canvas,owner:g?.owner,editor:g?.editor,ink:g?.popupInk,labels:g?.labelOverlaps,graphics:g?.graphicOverlaps,clashes:g?.labelClashes,fontPx:[...new Set((g?.labels||[]).map(q=>q.cssPx))],diam:g?.renderedWheelsPx,feasibility:g?.feasibility,fieldReach:report.fieldReach}));await context.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));}
