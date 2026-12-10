import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../../scripts/visual-audit.mjs';

const model='em-transformer-grid',out='artifacts/requalification-e08-visual-closure',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync('artifacts/premerge/exact-e08-bound.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',build.source,source]),build.source);
assert.ok(git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean).every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
if(process.env.PHYSFORGE_PRODUCT_SHA)assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const cases=['primary-resistor-parallel-users','multi-tap-dual-secondary','multi-tap-open-load','grid-10x-reference','high-voltage-10x-vs-20x','grid-infeasible-request','grid-zero-power'];
const photos={},results={},errors=[],outside=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const P=CanvasRenderingContext2D.prototype,states=new WeakMap();
  const colors=new Set(['#fbbf24','#92400e']);
  for(const op of ['clearRect','fillRect','beginPath','moveTo','lineTo','arc','stroke','fill','fillText']){
   const n=P[op];P[op]=function(...a){
    if(this.canvas.dataset.testid==='simulation-canvas'){
     if(!states.has(this))states.set(this,{path:[],arc:null,frame:{rails:[],dots:[],labels:[]}});
     const s=states.get(this),m=this.getTransform(), box=this.canvas.getBoundingClientRect(),sx=box.width/this.canvas.width,sy=box.height/this.canvas.height;
     if((op==='fillRect'||op==='clearRect')&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-this.canvas.width)<2&&Math.abs(a[3]*m.d-this.canvas.height)<2){s.frame={rails:[],dots:[],labels:[]};window.pfrE08Visual=s.frame;}
     window.pfrE08Visual=s.frame;
     if(op==='beginPath'){s.path=[];s.arc=null;}
     const point=(x,y)=>[(m.a*x+m.e)*sx,(m.d*y+m.f)*sy];
     if(op==='moveTo'||op==='lineTo')s.path.push(point(a[0],a[1]));
     if(op==='arc')s.arc={p:point(a[0],a[1]),r:a[2]*m.a*sx};
     if(op==='stroke'&&colors.has(this.strokeStyle)&&s.path.length===2&&Math.abs(s.path[0][1]-s.path[1][1])<1){s.frame.rails.push(s.path);}
     if(op==='fill'&&colors.has(this.fillStyle)&&s.arc)s.frame.dots.push(s.arc);
     if(op==='fillText'){
      const [t,x,y]=a,q=this.measureText(t),l=point(x-q.actualBoundingBoxLeft,y-q.actualBoundingBoxAscent),r=point(x+q.actualBoundingBoxRight,y+q.actualBoundingBoxDescent);
      const comp=a[3]&&q.width>a[3]?a[3]/q.width:1,center=point(x,y)[0];
      s.frame.labels.push({t:String(t),l:center+(l[0]-center)*comp,r:center+(r[0]-center)*comp,u:l[1],b:r[1],font:this.font});
     }
    }
    return n.apply(this,a);
   };
  }
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-transformer-grid');
 const canvas=page.getByTestId('simulation-canvas'),menu=page.getByTestId('btn-tools-menu');
 const detail=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
 const read=async()=>JSON.parse(await canvas.getAttribute('data-transformer-rendered'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const readView=()=>page.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
  const boxes=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel]')).filter(n=>n.getClientRects().length).map(n=>{const b=n.getBoundingClientRect();return {id:n.dataset.testid,l:b.left-r.left,r:b.right-r.left,u:b.top-r.top,b:b.bottom-r.top};});
  return {o:[r.left,r.top],size:[r.width,r.height],viewport:[innerWidth,innerHeight],v:JSON.parse(c.dataset.transformerView),p:window.pfrE08Visual,boxes,theme:document.documentElement.dataset.theme};
 });
 const rail=v=>{
  assert.ok(v.p?.rails.length&&v.p.dots.length);
  const [a,b]=v.p.rails.reduce((x,y)=>Math.abs(y[1][0]-y[0][0])>Math.abs(x[1][0]-x[0][0])?y:x);
  const dot=v.p.dots.find(q=>Math.abs(q.p[1]-a[1])<1.5&&q.p[0]>=a[0]-1&&q.p[0]<=b[0]+1);
  assert.ok(dot,JSON.stringify(v.p.dots));return {a,b,dot};
 };
 const snap=async(id,tag)=>{
  const v=await readView();const n=id+'-'+tag+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));
  const own=v.p.labels.filter(a=>/^(理想多副|恒送端功率|U[₀₁₂₃送受]=|[PI][发₁₂线]=|无无源受端|请求 |未建立工作点|电源 )/.test(a.t));
  const collision=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
  const visualIssues=own.flatMap(x=>[
   ...v.boxes.filter(y=>collision(x,y)).map(y=>[x.t,y.id]),
   ...v.p.labels.filter(y=>y!==x&&x.t!==y.t&&collision(x,y)).map(y=>[x.t,y.t])
  ]);
  return {n,...v,visualIssues};
 };
 const theme=async target=>{
  if((await page.locator('html').getAttribute('data-theme'))===target)return;
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();await page.waitForFunction(target=>document.documentElement.dataset.theme===target,target);
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();await settle();
 };
 for(const id of cases){
  await selectPreset(page,id,true);await settle();const initial=await read();
  assert.ok(!await page.getByTestId('floating-scope-dock').count());
  const grid=initial.mode==='long-distance-grid',key=grid?'lineResistanceR':'primaryR0',group=grid?'e08-grid-line-resistor':'e08-primary-resistor';
  // Modern authored in-stage chips are attached to the real circuit resistor. The legacy gold rail is not used as a substitute for a current control. This lane covers model-local native values; the old rail requirement is documented separately.
  const trig=page.getByTestId('direct-scalar-'+group);const b=await trig.boundingBox();assert.ok(b&&b.width>=28&&b.height>=18);
  const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid,{x:b.x+b.width/2,y:b.y+b.height/2});assert.equal(hit,'direct-scalar-'+group);
  await trig.click();const f=page.getByTestId('direct-scalar-value-'+key);await f.waitFor({state:'visible'});
  const expected=await f.evaluate(e=>{const x=e.valueAsNumber,m=Number(e.min),M=Number(e.max),step=Number(e.step);return x+step<=M?x+step:x-step>=m?x-step:NaN});
  assert.ok(Number.isFinite(expected)&&expected!==initial[key]);await f.fill(String(expected));assert.ok(await f.evaluate(e=>e.checkValidity()));await f.press('Enter');await f.waitFor({state:'hidden'});await settle();
  const after=await read();assert.equal(after[key],expected,id+' native in-stage resistor edit did not reach renderer');
  const states=[await snap(id,'adjusted')];
  const topology=page.getByRole('checkbox',{name:'实际场景拓扑',exact:true}),water=page.getByRole('checkbox',{name:'电源功率分配',exact:true});
  if(!await topology.isVisible()&&await detail.getAttribute('open')===null)await detail.locator('summary').click();
  await topology.uncheck();await settle();assert.ok(!(await readView()).p.labels.some(x=>x.t.startsWith('理想多副')||x.t.startsWith('恒送端功率')));
  assert.deepEqual(await read(),after);await topology.check();await settle();
  const ledger=x=>/^(电源 |未建立工作点|零输入功率)/.test(x.t);
  assert.ok((await readView()).p.labels.some(ledger));
  await water.uncheck();await settle();assert.ok(!(await readView()).p.labels.some(ledger));assert.deepEqual(await read(),after);await water.check();await settle();
  const vv=await readView(),mx=vv.o[0]+vv.size[0]*.22,my=vv.o[1]+vv.size[1]*.48;
  await page.mouse.move(mx,my);await page.mouse.wheel(0,-120);await settle();
  const zoom=await readView();assert.ok(zoom.v.scale>vv.v.scale);
  await page.mouse.move(mx,my);await page.mouse.down();await page.mouse.move(mx+31,my+19,{steps:8});await page.mouse.up();await settle();
  const pan=await readView();assert.ok(Math.abs(pan.v.offsetX-zoom.v.offsetX)>25);assert.deepEqual(await read(),after);
  states.push(await snap(id,'teacher-camera'));
  await page.getByTestId('btn-reset-view').click();await settle();assert.equal((await page.getByTestId('viewport-zoom-badge').innerText()).trim(),'100%');
  await page.setViewportSize({width:1280,height:720});await page.getByTestId('btn-fullscreen-speech').click();await settle();
  assert.deepEqual(await read(),after);states.push(await snap(id,'compact-full'));
  await page.getByTestId('btn-exit-fullscreen-speech').click();await page.setViewportSize({width:1920,height:1080});await settle();
  await theme('projector');await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),after);
  states.push(await snap(id,'projection-full'));
  await page.getByTestId('btn-exit-fullscreen-speech').click();await theme('chalkboard');
  await selectPreset(page,id,true);await settle();assert.deepEqual(await read(),initial);
  results[id]={key,expected,initial:initial[key],actual:after[key],states};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,results,photos,errors,outside},null,2)+'\n');
}catch(e){fs.writeFileSync(out+'/partial.json',JSON.stringify({source,build,results,photos,errors,outside,error:String(e.stack||e)},null,2));throw e;}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
