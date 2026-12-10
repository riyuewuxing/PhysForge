import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const out=path.resolve('artifacts/p01-geometry'), prior=path.resolve('artifacts/old-dist');
const report={source:process.env.P01_PRODUCT,probe:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,baseline:process.env.P01_BASE,scope:'B3 ray/lens native repair and Web E10 missing real finite particle editor; not whole model or formal signoff',rows:[],images:[],errors:[]};
fs.mkdirSync(out,{recursive:true});
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const shot=async(p,name)=>{
  const file=name+'.png',b=await p.screenshot({path:path.join(out,file)});
  report.images.push({file,sha256:createHash('sha256').update(b).digest('hex'),bytes:b.length});
};
const a=(v,d,t=1e-7)=>assert.ok(Number.isFinite(v)&&Math.abs(v-d)<=t,JSON.stringify({v,d,t}));
const rad=x=>x*Math.PI/180;
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const legacy=http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');const p=path.resolve(prior,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!p.startsWith(prior+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',mime[path.extname(p)]??'application/octet-stream');fs.createReadStream(p).pipe(res);});
await new Promise(r=>legacy.listen(0,'127.0.0.1',r));
const oldOrigin='http://127.0.0.1:'+legacy.address().port;
const web=await startDistServer(), browser=await launchBrowser(); report.browser=browser.version();
const select=(p,off,id)=>off?p.locator('button[data-preset-id="'+id+'"]').click():p.getByTestId('preset-select').selectOption(id);
const stamp=async(p,id,key,value,tol)=>p.waitForFunction(({id,key,value,tol})=>{const c=document.querySelector('[data-testid="'+id+'"]');const r=JSON.parse(c?.dataset.b3Rendered||c?.dataset.magneticRendered||'null');const q=r?.[key];return typeof value==='number'?typeof q==='number'&&Math.abs(q-value)<(tol??1e-7):q===value;},{id,key,value,tol});
async function withPage(label,origin,url,offline,fn){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline});const p=await ctx.newPage();p.setDefaultTimeout(13000);
 const errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&(offline||new URL(u).origin!==origin))external.push(u);});
 await ctx.route('**/*',r=>{const u=r.request().url();return /^https?:/.test(u)&&(offline||new URL(u).origin!==origin)?r.abort():r.continue();});
 await p.addInitScript(()=>{window.p01Native=[];for(const type of ['pointerdown','pointerup','input','change','submit','click'])addEventListener(type,e=>{const id=e.target?.getAttribute?.('data-testid');if(window.p01Native.length<240)window.p01Native.push({type,id,trusted:e.isTrusted,tag:e.target?.tagName});},true);});
 try{await p.goto(url,{waitUntil:'domcontentloaded'});await p.evaluate(()=>document.fonts.ready.then(()=>true));if(offline){assert.equal(await p.evaluate(()=>location.protocol),'file:');assert.equal(await p.evaluate(()=>navigator.onLine),false);}await fn(p);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);}
 catch(e){report.errors.push({label,error:String(e?.stack??e),pageerrors:errors,externalRequests:external});try{await shot(p,label+'-hold');}catch{} }
 finally{await ctx.close();save();}
}
async function b3(p,off){
 const name=off?'file':'web', id=off?'sf-canvas':'simulation-canvas', root=p.getByTestId(id);
 const render=()=>root.evaluate(e=>JSON.parse(e.dataset.b3Rendered));
 const view=()=>root.evaluate(e=>({r:e.getBoundingClientRect().toJSON(),v:JSON.parse(e.dataset.b3View)}));
 const xy=(s,x,y)=>({x:s.r.x+s.v.width*.45+s.v.offsetX+x*Math.min(s.v.width,s.v.height)*.24*s.v.scale,y:s.r.y+s.v.height*.5+s.v.offsetY-y*Math.min(s.v.width,s.v.height)*.24*s.v.scale});
 const beam=(q,l)=>[-l*Math.sin(rad(q)),l*Math.cos(rad(q))];
 const top=point=>p.evaluate(({id,x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{id,...point});
 const hover=cursor=>p.waitForFunction(({id,cursor})=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor===cursor,{id,cursor});
 const drag=async(from,to,tag)=>{
    const before=await view(),p0=xy(before,...from),p1=xy(before,...to);
    assert.ok(await top(p0),'target exposed '+tag);
    await p.mouse.move(p0.x,p0.y);
    await hover('pointer');await shot(p,name+'-b3-'+tag+'-hover');
    await p.mouse.down();try{
      await p.mouse.move(p1.x,p1.y,{steps:11});
      const after=await view();for(const k of ['scale','offsetX','offsetY'])a(after.v[k],before.v[k]);
    }finally{await p.mouse.up();}
    return {p0,p1};
 };
 await select(p,off,'tir-water-air');
 await stamp(p,id,'incidentAngleDeg',35);
 const start=await render();a(start.refractedAngleDeg,Math.asin(1.5*Math.sin(rad(35)))*180/Math.PI);
 await shot(p,name+'-b3-idle-ray');
 const vertex=xy(await view(),0,0);assert.ok(await top(vertex),'vertex unobstructed');
 await p.mouse.move(vertex.x,vertex.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor!=='pointer',id);
 await p.mouse.down();await p.mouse.move(vertex.x+24,vertex.y+9,{steps:5});await p.mouse.up();a((await render()).incidentAngleDeg,35);
 const coordinates=await drag(beam(35,1.72),beam(55,1.72),'ray-body');
 await stamp(p,id,'incidentAngleDeg',55);await stamp(p,id,'interfaceReflectance',1);await stamp(p,id,'interfaceTransmittance',0);
 const tir=await render();await shot(p,name+'-b3-total-reflection');
 await select(p,off,'thin-lens-real-image');await stamp(p,id,'mode','thin-lens-imaging');
 await shot(p,name+'-b3-idle-arrow');
 const lens=await drag([-1.5,.30],[-.65,.30],'lens-arrow');
 await stamp(p,id,'imageAtInfinity',1);
 const infinity=await render();assert.equal(infinity.imageDistanceM,undefined);await shot(p,name+'-b3-focal-plane');
 const events=await p.evaluate(()=>window.p01Native.filter(x=>x.id==='simulation-canvas'||x.id==='sf-canvas'));
 assert.ok(events.filter(x=>x.type==='pointerdown'&&x.trusted).length>=3);
 report.rows.push({id:'B3-'+name,status:'PASS_SCOPED',start,vertex,coordinates,tir,lens,infinity,events});
}
const b3Web=web.origin+'/PhysForge/?model=builder-optics-ray';
await withPage('B3-web',web.origin,b3Web,false,p=>b3(p,false));
await withPage('B3-file','',pathToFileURL(path.join(out,'optics.html')).href,true,p=>b3(p,true));
async function e10old(p){
 const id='three-stage-container';
 await select(p,false,'helmholtz-uniform-core-3d');await stamp(p,id,'qOverM',1.5);
 const q=p.getByTestId('param-slider-qOverM');await q.waitFor({state:'visible'});
 assert.equal(await q.getAttribute('step'),'0.2');
 const dom=Number(await q.inputValue());assert.notEqual(dom,1.5);
 await q.press('ArrowLeft');await q.press('ArrowRight');
 const back=Number(await q.inputValue());assert.equal(back,dom);
 await stamp(p,id,'qOverM',back);
 const events=await p.evaluate(()=>window.p01Native.filter(e=>e.id==='param-slider-qOverM'));
 assert.ok(events.filter(e=>e.type==='input'&&e.trusted).length>=2);
 await shot(p,'legacy-web-e10-helmholtz-off-grid');
 report.rows.push({id:'E10-web-old-helmholtz-negative',status:'PASS_SCOPED_NEGATIVE',paintedStock:1.5,nativeStock:dom,canonicalReturn:back,events});
}
async function e10finite(p){
 const id='three-stage-container',stage=p.getByTestId(id),arm=p.getByTestId('e10-spatial-pick');
 await select(p,false,'finite-solenoid-3d');await stamp(p,id,'qOverM',1.5);await stamp(p,id,'geometryType','finite-solenoid');
 const projection=()=>stage.evaluate(e=>{const el=e.querySelector('canvas'),r=el.getBoundingClientRect();const q=JSON.parse(e.dataset.e10ParticleProjection||'null');if(!q)return null;const x=q.x+r.left,y=q.y+r.top;return {x,y,visible:q.visible,occluded:q.occluded,radiusPx:q.radiusPx,hit:document.elementFromPoint(x,y)===el};});
 await p.waitForFunction(()=>!!document.querySelector('[data-testid="three-stage-container"]')?.dataset.e10ParticleProjection);
 const choices=[];
 let pt=await projection();const safe=q=>q?.visible&&!q.occluded&&q.hit&&q.radiusPx>2;
 if(!safe(pt)){await p.getByTestId('e10-frame-domain').click();await p.waitForTimeout(500);pt=await projection();}
 for(const [dx,dy] of [[72,0],[-144,0],[0,60],[0,-120],[192,42],[-240,18]]){
   choices.push(pt);if(safe(pt))break;
   const b=await stage.locator('canvas').boundingBox();assert.ok(b);
   const start={x:b.x+b.width*.46,y:b.y+b.height*.70};
   await p.mouse.move(start.x,start.y);await p.mouse.down();await p.mouse.move(start.x+dx,start.y+dy,{steps:9});await p.mouse.up();
   await p.waitForTimeout(350);pt=await projection();
 }
 assert.ok(safe(pt),'actual finite-core particle must be visible and ray-reachable: '+JSON.stringify({pt,choices}));
 const read=()=>stage.evaluate(e=>JSON.parse(e.dataset.magneticRendered));
 async function edit(v){
   await arm.click();const current=await projection();assert.ok(safe(current));await p.mouse.click(current.x,current.y);
   const selected=p.getByTestId('e10-spatial-selected');
   await selected.getByText('粒子初始条件',{exact:true}).waitFor();
   const field=p.getByTestId('e10-spatial-value-qOverM');assert.equal(await field.getAttribute('step'),'0.1');
   assert.equal(await field.evaluate(e=>e.checkValidity()),true,'authored q/m legal');
   await field.fill(String(v));assert.equal(await field.evaluate(e=>e.checkValidity()),true);
   await shot(p,'web-e10-finite-editor-'+String(v).replace('.','-'));
   await field.locator('xpath=..').getByRole('button',{name:'应用',exact:true}).click();
   await selected.waitFor({state:'hidden'});await stamp(p,id,'qOverM',v);return {current,rendered:await read()};
 }
 const edited=await edit(1.6),restored=await edit(1.5);a(restored.rendered.t,0);
 const before=await read();const top=p.getByTestId('topbar');
 await top.getByTestId('btn-play-pause').click();await arm.waitFor({state:'hidden'});
 await p.waitForFunction(()=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.simTime)>.25);
 await top.getByTestId('btn-play-pause').click();const active=await read();
 assert.ok(active.t>.25);a(active.qOverM,1.5);const velocity=active.velocity??{x:active.vx,y:active.vy,z:active.vz};a(Math.hypot(velocity.x,velocity.y,velocity.z),Math.hypot(before.vPerp,before.vParallel),1e-8);
 assert.notDeepEqual(active.position,before.position);await shot(p,'web-e10-finite-real-evolution');
 await top.getByTestId('btn-reset').click();await stamp(p,id,'t',0);const reset=await read();a(reset.qOverM,1.5);
 const events=await p.evaluate(()=>window.p01Native.filter(x=>x.type==='pointerdown'&&x.tag==='CANVAS'));
 assert.ok(events.filter(e=>e.trusted).length>=2);
 report.rows.push({id:'E10-web-current-finite-spatial',status:'PASS_SCOPED',choices,edited,restored,before,active,reset,events});
}
await withPage('E10-old-web',oldOrigin,oldOrigin+'/?model=em-3d-magnetic-fields',false,e10old);
await withPage('E10-current-web',web.origin,web.origin+'/PhysForge/?model=em-3d-magnetic-fields',false,e10finite);
await browser.close();await new Promise(r=>legacy.close(r));await new Promise(r=>web.server.close(r));
assert.equal(report.rows.length+report.errors.length,4);
save();
console.log(JSON.stringify({results:report.rows.map(r=>r.id),errors:report.errors,images:report.images.length},null,2));
if(report.errors.length)process.exitCode=1;
