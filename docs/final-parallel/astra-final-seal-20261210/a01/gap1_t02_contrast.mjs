import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const W=Number(process.env.PF_WIDTH),H=({1024:571,1280:720,1729:863,1920:1080,2560:1440,3840:2160})[W],sha=b=>createHash('sha256').update(b).digest('hex'),model='thermo-cycles-kinetic-md',out='evidence';assert.ok(H);
const picks=['kinetic-md-300-maxwell','md-400-pollen','md-fast-sample'];
const pins=Object.fromEntries(fs.readFileSync('proof/p03-closure-build/native.SHA256SUMS','utf8').trim().split('\n').map(x=>{const [h,n]=x.split('  ');return [n,h]}));
const rep={runner:process.env.GITHUB_SHA,trial:process.env.PF_ARTIFACT_SHA,product:process.env.PF_PRODUCT,width:W,height:H,base:sha(fs.readFileSync('evidence/bound-files.txt')),rows:[]};
const site=await startDistServer(),b=await launchBrowser(),save=()=>fs.writeFileSync('evidence/report.json',JSON.stringify(rep,null,2)),eq=(x,y)=>Math.abs(x-y)<1e-8*Math.max(1,Math.abs(x),Math.abs(y)),fixtures={'kinetic-md-300-maxwell':[300,true,1],'md-400-pollen':[400,true,1],'md-fast-sample':[200,false,2]};
async function one(host,key,theme){
 const file=host==='file',q={host,key,theme,images:[],errors:[],measured:[],status:'HOLD'},row={key,file:model+'--'+key+'.html'};rep.rows.push(q);
 row.sha256=pins[row.file];const html=fs.readFileSync('offline/'+row.file);assert.ok(html.length<2500000&&sha(html)===row.sha256);
 const c=await b.newContext({offline:file,viewport:{width:W,height:H},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'}),p=await c.newPage(),g=t=>p.getByTestId(t),btn=t=>p.getByRole('button',{name:t,exact:true}),cv=g(file?'sf-canvas':'simulation-canvas'),[N,tracer,v]=fixtures[key];
 p.setDefaultTimeout(13000);p.on('request',r=>{if(/^https?:/.test(r.url())&&(file||!r.url().startsWith(site.origin+'/')))q.errors.push(r.url())});p.on('pageerror',e=>q.errors.push(String(e)));
 const render=()=>cv.evaluate(x=>JSON.parse(x.dataset.thermalRendered)),settle=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame)}),shot=async label=>{await settle();const a=await p.screenshot(),name=key+'-'+host+'-'+theme+'-'+label+'.png';fs.writeFileSync(out+'/'+name,a);q.images.push({name,role:label,bytes:a.length,sha256:sha(a)})};
 const measure=async(speed)=>{const r=await render(),z=await cv.evaluate(el=>{const r=el.getBoundingClientRect(),t=JSON.parse(el.dataset.thermalDirectTargets).handles.find(h=>h.id==='md-speed-scale'),v=JSON.parse(el.dataset.thermalDirectViewport);if(!t)throw Error('missing speed rail');const a=[r.x+t.screen.x,r.y+t.screen.y];return {box:[r.x,r.y,r.width,r.height],origin:[r.x+v.width*.45+v.offsetX,r.y+v.height*.5+v.offsetY],ppm:.24*Math.min(v.width,v.height)*v.scale,start:a,hit:document.elementFromPoint(...a)===el}});assert.equal(r.gasSpeeds.length,N);assert.equal(r.gasCount,N);assert.equal(r.t,0);assert.equal(r.outerTime,0);assert.equal(r.pressureMeasured,0);assert.ok(!Object.hasOwn(r,'wallPressure'));assert.equal(r.pollenCount,+tracer);assert.equal(r.mdSpeedScale,speed);assert.ok(z.hit,'speed rail covered by another control');assert.ok(z.box[0]>=-1&&z.box[1]>=-1&&z.box[0]+z.box[2]<=W+1&&z.box[1]+z.box[3]<=H+1,'canvas outside classroom');return {...z,hash:sha(JSON.stringify(r)),n:N,energy:r.kineticEnergy,tracer,speed}};
 try{if(file){await p.goto(pathToFileURL(path.resolve('offline',row.file)).href);assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await g('sf-f02-presets').inputValue(),key);q.file=row.sha256;}
 else{await p.goto(site.origin+'/PhysForge/?model='+model+'&preset='+key);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await g('preset-select').isVisible())await g('rail-btn-parameters').click();assert.equal(await g('preset-select').inputValue(),key);}
 await cv.waitFor();if(theme==='projector'){if(file)await btn('黑板深蓝').click();else{if(!await g('btn-theme').isVisible())await g('btn-tools-menu').click();await g('btn-theme').click();if(await g('tools-menu').isVisible())await g('btn-tools-menu').click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}}
 const first=await render();const scalar=g('direct-scalar-md-ensemble-inputs');
 async function read(mode,speed){
  await settle();const pose=await measure(speed);const [x,y]=pose.start;
  const chip=await scalar.boundingBox();assert.ok(chip&&await scalar.isEnabled(),'visible sample control');
  assert.ok(await scalar.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el}),'uncovered sample button');
  await p.mouse.move(2,2);await settle();const q0=await render();
  const snap=await cv.evaluateHandle((el,{x,y})=>{const r=el.getBoundingClientRect(),k=el.width/r.width,s=el.height/r.height;
   const left=Math.max(0,Math.floor((x-r.x-25)*k)),top=Math.max(0,Math.floor((y-r.y-100)*s)),w=Math.min(el.width-left,Math.ceil(400*k)),h=Math.min(el.height-top,Math.ceil(205*s));return {left,top,w,h,k,s,rgba:el.getContext('2d').getImageData(left,top,w,h).data}},{x,y});

  await p.mouse.move(x+1,y);await p.mouse.move(x,y);await settle();
  const measured=await cv.evaluate((el,{snapshot,x,y,chip})=>{
   const r=el.getBoundingClientRect(),{left,top,w,h,k,s,rgba}=snapshot;
   const b=el.getContext('2d').getImageData(left,top,w,h).data;
   let minx=Infinity,maxx=-Infinity,miny=Infinity,maxy=-Infinity,changed=0,covered=0;
   for(let i=0;i<b.length;i+=4){
    const u=r.x+(left+(i/4)%w+.5)/k,v=r.y+(top+Math.floor(i/(w*4))+.5)/s;
    if(u<x+12||Math.max(Math.abs(b[i]-rgba[i]),Math.abs(b[i+1]-rgba[i+1]),Math.abs(b[i+2]-rgba[i+2]),Math.abs(b[i+3]-rgba[i+3]))<3)continue;
    if(u>chip.x&&u<chip.x+chip.width&&v>chip.y&&v<chip.y+chip.height)covered++;
    minx=Math.min(minx,u);maxx=Math.max(maxx,u);miny=Math.min(miny,v);maxy=Math.max(maxy,v);changed++;
   }
   return {changed,covered,bounds:[minx,miny,maxx,maxy],gap:Math.max(minx-chip.x-chip.width,chip.x-maxx,miny-chip.y-chip.height,chip.y-maxy)};
  },{snapshot:snap,x,y,chip});await snap.dispose();await shot(mode+'-hover-'+speed);
  const visible=await render();assert.deepEqual(visible,q0,'hover altered initial state');
  const item={mode,speed,chip,pose,...measured};q.measured.push(item);assert.ok(item.changed>150&&item.bounds[2]-item.bounds[0]>50,'missing real painted caption');assert.equal(item.covered,0,'canvas tooltip intersects DOM');assert.ok(item.gap>=2,'no 2px breathing room');return pose;
 }
 for(const mode of ['studio','large']){
  if(mode==='large'){
   await p.mouse.move(2,2);if(file){await btn('大屏模式').click();await p.locator('[data-licensed-pupil-projection="yes"]').waitFor();}
   else{await g('btn-fullscreen-speech').click();await g('fullscreen-controls').waitFor({state:'visible'});}
   await settle();assert.deepEqual(await render(),first,'presentation changed state');
  }
  const a=await read(mode,v);
  if(mode==='large'&&file)assert.ok(a.ppm>=q.measured[0].pose.ppm*.99999);
  const target=v===2?1.5:2;
  for(const next of [target,v]){
   const now=await measure(next===target?v:target),end=[now.origin[0]-2.34*now.ppm,now.origin[1]-(-.83+(next-.5)/1.5*1.55)*now.ppm];
   await p.mouse.move(...now.start);await p.mouse.down();await p.mouse.move(...end,{steps:3});await p.mouse.up();
   await p.waitForFunction(({next,file})=>JSON.parse(document.querySelector(file?'[data-testid=sf-canvas]':'[data-testid=simulation-canvas]').dataset.thermalRendered).mdSpeedScale===next,{next,file});await settle();
   const current=await render();assert.equal(current.t,0);assert.equal(current.gasCount,N);assert.ok(eq(current.kineticEnergy/first.kineticEnergy,(next/v)**2));assert.ok(current.gasSpeeds.every((a,i)=>eq(a,first.gasSpeeds[i]*next/v)));
   if(next===target)await read(mode,next);else assert.deepEqual(current,first);
  }
  await p.mouse.move(2,2);await scalar.click();assert.equal(await scalar.getAttribute('aria-expanded'),'true');await settle();
  const editor=await p.locator('[id="'+await scalar.getAttribute('aria-controls')+'"]').boundingBox();assert.ok(editor&&editor.x>=-.5&&editor.y>=-.5&&editor.x+editor.width<=W+.5&&editor.y+editor.height<=H+.5,'editor clipped');await shot(mode+'-editor');
  await scalar.click();assert.equal(await scalar.getAttribute('aria-expanded'),'false');assert.deepEqual(await render(),first);
 }
 await p.reload();await cv.waitFor();await settle();assert.deepEqual(await render(),first);assert.deepEqual(q.errors,[]);q.status='PASS';
 }catch(e){q.error=String(e.stack||e);await shot('HOLD').catch(()=>{})}finally{await c.close();save()}
}
try{for(const k of picks)for(const h of ['web','file'])for(const t of ['chalkboard','projector'])await one(h,k,t);
 assert.equal(rep.rows.length,12);assert.ok(rep.rows.every(r=>r.status==='PASS'&&r.measured.length===4),JSON.stringify(rep.rows.filter(r=>r.error).map(r=>[r.host,r.key,r.error.slice(0,170)])));
}finally{await b.close();await new Promise(ok=>site.server.close(ok));save()}