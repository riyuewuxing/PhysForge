import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const mode=process.argv[2], offline=mode==='offline';
assert.ok(mode==='web'||offline,'usage: node scripts/audit-dot-direct-m01-brake-safe-margin.mjs web|offline');
const model='mech-kinematics-chase', preset='brake-safe-margin';
const canvasId=offline?'sf-canvas':'simulation-canvas';
const paramId=k=>(offline?'sf-param-':'param-slider-')+k;
const out='artifacts/dot-direct-m01-brake-safe-margin-'+mode;
const fileHtml=process.env.PF_M01_FILE_HTML||'artifacts/direct-offline-html/'+model+'.html';
const sourceSha=process.env.GITHUB_SHA||process.env.GITHUB_COMMIT||process.env.PF_SOURCE_SHA||null;
const report={model,preset,mode:offline?'disconnected-file':'web',sourceSha,
  browserInput:'trusted Playwright browser mouse events; not physical-device touch',offlineHtml:null,rows:[],images:[],errors:[]};
fs.mkdirSync(out,{recursive:true});
const close=(a,b,t,label)=>{assert.ok(Number.isFinite(a),label+' not finite: '+a);assert.ok(Math.abs(a-b)<=t,label+' mismatch '+a+' vs '+b);};
const read=async(p,key)=>p.getByTestId(canvasId).evaluate((e,k)=>e.dataset[k]?JSON.parse(e.dataset[k]):null,key);
const valueOf=async(p,key)=>Number(await p.getByTestId(paramId(key)).inputValue());
async function waitData(p,key){await p.waitForFunction(({id,key})=>{const e=document.querySelector('[data-testid="'+id+'"]');try{return !!e?.dataset[key]&&JSON.parse(e.dataset[key])!==null;}catch{return false;}},{id:canvasId,key});}
async function screenshot(p,name){const b=await p.screenshot({path:out+'/'+name+'.png'});report.images.push({file:name+'.png',sha256:createHash('sha256').update(b).digest('hex')});}
async function clientPoint(cv,q){const r=await cv.evaluate(e=>e.getBoundingClientRect().toJSON()),w=await cv.evaluate(e=>({width:e.clientWidth,height:e.clientHeight}));return{x:r.left+q.x*r.width/Math.max(1,w.width),y:r.top+q.y*r.height/Math.max(1,w.height)};}
async function mapWorld(cv,q){const v=await cv.evaluate(e=>JSON.parse(e.dataset.chaseViewport));const ppm=Math.max(1,Math.min(v.width,v.height))*.24*v.scale;const local={x:v.width*.45+v.offsetX+q.x*ppm,y:v.height*.5+v.offsetY-q.y*ppm};const r=await cv.evaluate(e=>e.getBoundingClientRect().toJSON()),w=await cv.evaluate(e=>({width:e.clientWidth,height:e.clientHeight}));return{x:r.left+local.x*r.width/Math.max(1,w.width),y:r.top+local.y*r.height/Math.max(1,w.height),local};}
async function canvasHit(p,q){assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),q),canvasId,'pointer did not hit actual canvas');}
async function paintedHandle(cv){const a=await cv.evaluate(e=>{const all=(window.__pfAuditCircles||[]).filter(q=>q.testid===e.dataset.testid&&q.stroked&&q.fill==='#f472b6'&&q.stroke==='#ffffff'&&q.r>=6&&q.r<=16),m=new Map();for(const q of all){const k=[Math.round(q.x),Math.round(q.y),Math.round(q.r)].join(':');const z=m.get(k);if(z)z.n++;else m.set(k,{x:q.x,y:q.y,r:q.r,n:1});}return[...m.values()].sort((x,y)=>y.n-x.n);});assert.ok(a.length&&a[0].n>=1,'painted xB0 handle missing');assert.ok(!a[1]||a[0].n>=a[1].n*1.5,'ambiguous direct handle paint');return a[0];}
async function main(){
  assert.ok(sourceSha,'exact source SHA must be supplied as GITHUB_SHA, GITHUB_COMMIT, or PF_SOURCE_SHA');
  if(offline){assert.ok(fs.existsSync(fileHtml),'missing standalone HTML '+fileHtml);const b=fs.readFileSync(fileHtml);report.offlineHtml={path:fileHtml,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),networkDisabled:true};}
  const site=offline?null:await startDistServer(),browser=await launchBrowser();
  const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
  p.setDefaultTimeout(15000);p.on('pageerror',e=>report.errors.push('pageerror: '+e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push('unexpected network request '+r.url());});
  await p.addInitScript(()=>{
    const proto=CanvasRenderingContext2D.prototype,states=new WeakMap();
    Object.defineProperty(window,'__pfAuditCircles',{value:[],writable:true});
    const state=c=>states.get(c)||{arcs:[],other:false,record:null},begin=proto.beginPath,arc=proto.arc,fill=proto.fill,stroke=proto.stroke;
    proto.beginPath=function(...a){states.set(this,{arcs:[],other:false,record:null});return begin.apply(this,a);};
    proto.arc=function(x,y,r,...a){const s=state(this);s.arcs.push({x,y,r});states.set(this,s);return arc.call(this,x,y,r,...a);};
    for(const n of ['moveTo','lineTo','rect','quadraticCurveTo','bezierCurveTo','closePath']){const f=proto[n];proto[n]=function(...a){const s=state(this);if(s.arcs.length)s.other=true;states.set(this,s);return f.apply(this,a);};}
    proto.fill=function(...a){const s=state(this);if(s.arcs.length===1&&!s.other){const q=s.arcs[0],r={testid:this.canvas?.dataset?.testid||null,x:q.x,y:q.y,r:q.r,fill:String(this.fillStyle).toLowerCase(),stroke:null,stroked:false};window.__pfAuditCircles.push(r);s.record=r;states.set(this,s);}return fill.apply(this,a);};
    proto.stroke=function(...a){const s=state(this);if(s.record&&s.arcs.length===1&&!s.other){s.record.stroked=true;s.record.stroke=String(this.strokeStyle).toLowerCase();}states.set(this,s);return stroke.apply(this,a);};
  });
  try{
    const url=offline?pathToFileURL(resolve(fileHtml)).href:site.origin+'/PhysForge/?model='+model;
    report.url=offline?'file://'+fileHtml:url;await p.goto(url);
    if(!offline)await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
    const sel=p.getByTestId('preset-select');
    if(await sel.count())await sel.selectOption(preset);else report.filePreset='No preset selector; exact parameter-equivalent authored stock required.';
    const cv=p.getByTestId(canvasId);await cv.waitFor({state:'visible'});await waitData(p,'chaseRendered');
    await p.waitForFunction(id=>!!document.querySelector('[data-testid="'+id+'"]')?.dataset.chaseViewport,canvasId);
    const base={vA0:20,aA:-4,reactionTime:.4,xB0:42,vB0:6,aB:0}, editedGap=40;
    for(const[k,v]of Object.entries(base))close(await valueOf(p,k),v,1e-8,'initial '+k);
    let q=await read(p,'chaseRendered');close(q.t,0,1e-8,'initial-only gate');close(q.xA,0,1e-8,'A initial position');close(q.xB,base.xB0,1e-8,'B authored initial position');
    const aStop=base.vA0*base.reactionTime+base.vA0**2/(2*Math.abs(base.aA));
    const bAt10=base.xB0+base.vB0*10;
    const lane=Math.max(30,aStop,bAt10,base.xB0)*1.04*.085;
    const expectedPoint=await mapWorld(cv,{x:base.xB0,y:-lane});
    // The authored B-car marker is explicitly hidden until actual hover.
    await canvasHit(p,expectedPoint);
    await p.mouse.move(expectedPoint.x,expectedPoint.y);
    await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',canvasId);
    const marker=await paintedHandle(cv),point=await clientPoint(cv,marker);
    close(point.x,expectedPoint.x,4,'painted handle x alignment');close(point.y,expectedPoint.y,4,'painted handle lane alignment');await canvasHit(p,point);
    await cv.evaluate(e=>{window.__m01Trace=[];for(const t of ['pointerdown','gotpointercapture','pointermove','pointerup','lostpointercapture','pointercancel'])e.addEventListener(t,v=>window.__m01Trace.push({type:t,isTrusted:v.isTrusted,pointerType:v.pointerType,pointerId:v.pointerId,target:v.target?.dataset?.testid||null,x:v.clientX,y:v.clientY}),true);});
    await screenshot(p,'m01-before-direct-xB0');const end=await mapWorld(cv,{x:editedGap,y:-lane});
    await p.mouse.move(point.x,point.y);await p.mouse.down();try{await p.mouse.move(end.x,point.y,{steps:10});}finally{await p.mouse.up();}
    await p.waitForFunction(id=>Math.abs(Number(document.querySelector('[data-testid="'+id+'"]')?.value)-40)<1e-8,paramId('xB0'));
    await p.waitForFunction(id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e?.dataset.chaseRendered)return false;const z=JSON.parse(e.dataset.chaseRendered);return Math.abs(z.t)<1e-8&&Math.abs(z.xB-40)<1e-8;},canvasId);
    q=await read(p,'chaseRendered');close(q.t,0,1e-8,'direct edit time');close(q.xA,0,1e-8,'A unchanged by B edit');close(q.xB,editedGap,1e-8,'B rendered position follows edit');
    const trace=await p.evaluate(()=>window.__m01Trace||[]),down=trace.find(v=>v.type==='pointerdown'),up=trace.find(v=>v.type==='pointerup');
    assert.ok(down?.isTrusted&&down.target===canvasId,'trusted canvas pointerdown missing '+JSON.stringify(trace));assert.ok(trace.some(v=>v.type==='pointermove'&&v.isTrusted),'trusted drag move missing');assert.ok(up?.isTrusted,'trusted pointerup missing');
    report.pointerTrace={events:trace,captureObserved:trace.some(v=>v.type==='gotpointercapture'),input:'browser-native mouse; no DOM state injection'};
    report.directEdit={paintedHandle:{x:marker.x,y:marker.y,r:marker.r,paintFrames:marker.n},canvasPoint:{x:point.x,y:point.y},target:end,carLaneWorld:lane,params:{...base,xB0:editedGap},rendered:{t:q.t,xA:q.xA,xB:q.xB}};
    await screenshot(p,'m01-after-direct-xB0');
    const play=p.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();await play.click();
    try{await p.waitForFunction(id=>{const e=document.querySelector('[data-testid="'+id+'"]');return !!e?.dataset.chaseRendered&&JSON.parse(e.dataset.chaseRendered).t>=5.65;},canvasId,{timeout:15000});}finally{await play.click();}
    await p.waitForTimeout(80);q=await read(p,'chaseRendered');
    const reaction=base.reactionTime, a=-base.aA;
    const tCo=reaction+(base.vA0-base.vB0)/a, tStop=reaction+base.vA0/a;
    const xAAtCo=base.vA0*tCo-a*(tCo-reaction)**2/2;
    const minGap=editedGap+base.vB0*tCo-xAAtCo;
    const xAStop=base.vA0*reaction+base.vA0**2/(2*a);
    const xB=editedGap+base.vB0*q.t, gap=xB-xAStop;
    assert.ok(q.t>=5.65,'post-stop playback did not reach t>=5.65s');
    close(q.xA,xAStop,1e-5,'independent A stop'); close(q.xB,xB,1e-5,'uniform B displacement');
    close(q.vA,0,1e-8,'A non-reversal lock'); close(q.vB,base.vB0,1e-8,'B uniform velocity');
    close(q.minGap,minGap,1e-5,'historical min spacing at equal speed'); close(q.gap,gap,1e-5,'current spacing after A stop');
    close(q.firstCoVelocityTime,tCo,1e-6,'equal-speed event'); close(q.coVelocityCount,1,0,'exactly one equal-speed event');
    close(q.aStopped,1,0,'A stopped'); close(q.bStopped,0,0,'B did not stop'); close(q.meetCount,0,0,'no meet');
    assert.ok(!Object.hasOwn(q,'firstMeetTime'),'unexpected first meet');
    close(minGap,9.9,1e-9,'independent minimum-gap self-check');
    report.rows.push({status:'PASS_SCOPED',scope:'Exact classroom safe-gap preset B-position gesture and independent equal-speed/minimum-gap/no-meet oracle only; not full model acceptance',
      observed:{t:q.t,xA:q.xA,xB:q.xB,vA:q.vA,vB:q.vB,gap:q.gap,minGap:q.minGap,firstCoVelocityTime:q.firstCoVelocityTime,meetCount:q.meetCount},
      independent:{tCo,tStop,xAAtCo,xAStop,xB,gap,minGap}});
    await screenshot(p,'m01-after-safe-margin-oracle');assert.deepEqual(report.errors,[],'runtime error/unexpected network request');
  }finally{await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));}
}
try{await main();}catch(e){report.errors.push(String(e.stack??e));process.exitCode=1;}finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));}
