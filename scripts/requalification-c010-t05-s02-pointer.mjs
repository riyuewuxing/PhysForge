import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import assert from 'node:assert/strict';import {launchBrowser,startDistServer} from './visual-audit.mjs';
const product='602b69dbfaa8277f27e3be786c79cdcf989ed716',git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim(),source=git('rev-parse','HEAD'),root='apps/web/dist',hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(git('merge-base',product,source),product);assert.ok(git('diff','--name-only',product,source).split('\n').filter(Boolean).every(p=>['scripts/requalification-c010-t05-s02-pointer.mjs','scripts/requalification-c010-t05-s02-motion.mjs','.github/workflows/v4-c010-t05-s02-pointer-native.yml'].includes(p)));
const build=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,p),hash(fs.readFileSync(p))]];});assert.equal(build.source,product);assert.equal(build.distSha256,'43acf5070e52f6fa9da688087e413a646723b306c16a5fdedb26f8a41dbc98c6');assert.equal(build.distSha256,hash(JSON.stringify(walk(root))));assert.equal(build.indexSha256,hash(fs.readFileSync(root+'/index.html')));
const cfg={compact:{width:1024,height:571,dpr:1},UHD:{width:3840,height:2160,dpr:1},phone:{width:390,height:844,dpr:2}}[process.argv[2]];assert.ok(cfg);
const out=path.resolve('artifacts/c010-t05-s02-pointer',process.argv[2]);fs.mkdirSync(out,{recursive:true});
const report={source,product,build,cfg,trace:[],images:[],errors:[],external:[]};
function install(){
 const proto=CanvasRenderingContext2D.prototype,ink=new WeakMap();
 const active=c=>c.canvas instanceof HTMLCanvasElement&&c.canvas.dataset.testid==='simulation-canvas';
 const wrap=(name,observe)=>{const original=proto[name];proto[name]=function(...args){observe(this,args);return original.apply(this,args)}};
 const pt=(c,x,y)=>{const t=c.getTransform(),r=c.canvas.getBoundingClientRect();return{x:(t.a*x+t.c*y+t.e)*r.width/c.canvas.width,y:(t.b*x+t.d*y+t.f)*r.height/c.canvas.height}};
 wrap('fillRect',(c,[x,y,w,h])=>{if(!active(c)||x!==0||y!==0)return;const a=pt(c,x,y),b=pt(c,x+w,y+h),r=c.canvas.getBoundingClientRect();if(Math.abs(b.x-a.x-r.width)<2&&Math.abs(b.y-a.y-r.height)<2)ink.set(c.canvas,[])});
 wrap('fillText',(c,[value,x,y,maxWidth])=>{if(!active(c)||!ink.has(c.canvas))return;const text=String(value),m=c.measureText(text),factor=Number.isFinite(maxWidth)?Math.min(1,maxWidth/m.width):1;const a=pt(c,x-m.actualBoundingBoxLeft*factor,y-m.actualBoundingBoxAscent),b=pt(c,x+m.actualBoundingBoxRight*factor,y+m.actualBoundingBoxDescent);ink.get(c.canvas).push({text,left:a.x,right:b.x,top:a.y,bottom:b.y,size:parseFloat(c.font.match(/([\d.]+)px/)?.[1]??0),factor})});
 window.__pfDevicePointer=()=>{const el=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(el?.dataset.deviceRendered??'null'),g=JSON.parse(el?.dataset.deviceFraming??'null');if(!s||!g||!ink.has(el))return null;const r=el.getBoundingClientRect();return{s,g,ink:ink.get(el),rect:{x:r.x,y:r.y,width:r.width,height:r.height}}};
}
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const close=(a,b,tol,msg)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,msg+' '+JSON.stringify({a,b,tol}));
function position(f,key,value){
 const {g,rect}=f,ppm=.24*Math.min(g.width,g.height)*g.scale,ox=.45*g.width+g.offsetX,oy=.5*g.height+g.offsetY;
 const x=key==='B'?1.28:-1.65,y=-.6+1.2*(key==='B'?(value-.2)/3.8:(value-1e4)/4.9e5);
 return{x:rect.x+(ox+ppm*x)*rect.width/g.width,y:rect.y+(oy-ppm*y)*rect.height/g.height};
}
function check(f,E,B){
 const {s,g,ink,rect}=f;assert.equal(s.device,'velocity-selector');assert.equal(s.demoTime,0);close(s.selectedSpeed,E/B,1e-6,'real selected-speed readout');
 assert.ok(g.automatic);const mark=Math.max(1,Math.min(2.2,g.width/1200,g.height/680));
 const labels=ink.filter(q=>q.text==='B='+B.toFixed(1)+' T'||q.text==='E='+(E/1e5).toFixed(1)+'×10⁵ V/m');
 assert.equal(labels.length,2,'actual two field labels missing');for(const q of labels){assert.ok(q.size>=Math.round(11*mark)&&q.left>=-1&&q.top>=-1&&q.right<=rect.width+1&&q.bottom<=rect.height+1,'native label size/clip '+JSON.stringify(q))}
 const gap=Math.max(labels[1].left-labels[0].right,labels[0].left-labels[1].right,labels[1].top-labels[0].bottom,labels[0].top-labels[1].bottom);assert.ok(gap>=1,'field captions overlap');
 return {E,B,selectedSpeed:s.selectedSpeed,mark,labels,gap,framing:g};
}
let browser,server,context;
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();server=site.server;const origin=site.origin;
 context=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},deviceScaleFactor:cfg.dpr,locale:'zh-CN',serviceWorkers:'block'});const page=await context.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>report.errors.push(e.message));await page.route('**/*',route=>{const u=route.request().url();if(/^https?:/.test(u)&&!u.startsWith(origin+'/')){report.external.push(u);return route.abort()}return route.continue()});
 await page.addInitScript(install);await page.goto(origin+'/PhysForge/?model=stse-em-devices-suite&preset=velocity-selector-spectrometer',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__pfDevicePointer?.()?.g.automatic===true);
 await page.getByTestId('btn-fullscreen-speech').click();await page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause').waitFor();await settle(page);
 const read=()=>page.evaluate(()=>window.__pfDevicePointer());let E=2e5,B=1;
 const photo=async(name,state)=>{const file=name+'.png',b=await page.screenshot({path:path.join(out,file),animations:'disabled'});report.images.push({file,sha256:hash(b),state})};
 report.initial=check(await read(),E,B);await photo('initial',report.initial);
 for(const [key,target] of [['B',2],['B',1],['E',3e5],['E',2e5]]){
  const f=await read(),from=position(f,key,key==='B'?B:E),to=position(f,key,target);
  // At UHD, a 20 CSS-pixel offset is outside the old 14px hit gate.
  if(cfg.width===3840){await page.mouse.move(from.x+(key==='B'?20:-20),from.y);await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.style.cursor==='pointer');report.offsetHitCssPx=20}
  await page.mouse.move(from.x,from.y);await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.style.cursor==='pointer');await settle(page);if(cfg.width===3840)await photo('hover-'+key+'-'+target,{});
  await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:12});await page.mouse.up();
  if(key==='B')B=target;else E=target;
  await page.waitForFunction(({v})=>Math.abs((window.__pfDevicePointer?.()?.s.selectedSpeed??-1)-v)<1e-6,{v:E/B});
  await page.mouse.move(1,1);await settle(page);const result=check(await read(),E,B);report.trace.push({key,target,from,to,...result});await photo('drag-'+key+'-'+target,result);
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);report.status='SCOPED_POINTER_PASS';
}catch(e){report.errors.push(e.stack??String(e));report.status='HOLD'}finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,errors:report.errors,drags:report.trace.length,images:report.images.length}));if(report.status==='HOLD')process.exitCode=1}
