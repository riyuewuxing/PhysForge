import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='thermo-piston-gas-laws',out='artifacts/requalification-f01-visual-closure',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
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
const cases=[
 ['cylinder-pin-detach','targetTempK',.76,true],['cylinder-cooling-hit-pin','targetTempK',-.17,true],
 ['mercury-tube-inverted-spill','tubeTiltDeg',.18,false],['mercury-spill-conserved','tubeTiltDeg',.66,false],
 ['mercury-horizontal-reference','tubeTiltDeg',-.35,false],['vacuum-pump-boyle-strokes','pumpStrokesK',.65,false],
 ['pump-injection-stages','pumpStrokesK',-.44,false],['pump-zero-stroke','pumpStrokesK',.42,false]
];
const photos={},checks={},errors=[],outside=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const p=CanvasRenderingContext2D.prototype,st=new WeakMap();
  const colors=new Set(['#fbbf24','#92400e','#67e8f9','#075985','#cbd5e1','#334155']);
  const fills=new Set(['rgba(56, 189, 248, 0.17)','rgba(56, 189, 248, 0.13)','#dbeafe','#94a3b8','#64748b','#e0f2fe']);
  for(const op of ['fillRect','beginPath','moveTo','lineTo','arc','stroke','fill','fillText']){
   const old=p[op];p[op]=function(...a){
    if(this.canvas.dataset.testid==='simulation-canvas'){
     if(!st.has(this))st.set(this,{frame:{strokes:[],fills:[],dots:[],texts:[]},path:[],dot:null});
     const s=st.get(this),m=this.getTransform(),c=this.canvas.getBoundingClientRect(),sx=c.width/this.canvas.width,sy=c.height/this.canvas.height;
     if(op==='fillRect'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-this.canvas.width)<2&&Math.abs(a[3]*m.d-this.canvas.height)<2){s.frame={strokes:[],fills:[],dots:[],texts:[]};window.pfrF01Paint=s.frame;}
     if(op==='beginPath'){s.path=[];s.dot=null;}
     const point=(x,y)=>[(m.a*x+m.e)*sx,(m.d*y+m.f)*sy];
     if(op==='moveTo'||op==='lineTo')s.path.push(point(a[0],a[1]));
     if(op==='arc')s.dot={p:point(a[0],a[1]),r:a[2]*m.a*sx};
     if(op==='stroke'&&colors.has(this.strokeStyle)&&s.path.length>1)s.frame.strokes.push({color:this.strokeStyle,points:s.path});
     if(op==='fill'&&fills.has(this.fillStyle)&&s.path.length>2)s.frame.fills.push({color:this.fillStyle,points:s.path});
     if(op==='fill'&&s.dot&&colors.has(this.fillStyle))s.frame.dots.push({color:this.fillStyle,...s.dot});
     if(op==='fillText'){
      const [t,x,y]=a,q=this.measureText(t),l=point(x-q.actualBoundingBoxLeft,y-q.actualBoundingBoxAscent),r=point(x+q.actualBoundingBoxRight,y+q.actualBoundingBoxDescent);
      s.frame.texts.push({t:String(t),font:this.font,l:l[0],u:l[1],r:r[0],b:r[1]});
     }
    }
    return old.apply(this,a);
   };
  }
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='thermo-piston-gas-laws');
 const canvas=page.getByTestId('simulation-canvas'),by=id=>page.locator('[data-testid="'+id+'"]:visible');
 const menu=page.getByTestId('btn-tools-menu'),advanced=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
 const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.thermoRendered||'null'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const open=async id=>{await selectPreset(page,id,true);await settle();};
 const peek=()=>page.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),b=c.getBoundingClientRect();
  const boxes=Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]')).filter(n=>n.getClientRects().length).map(n=>{const r=n.getBoundingClientRect();return {id:n.dataset.testid,l:r.left-b.left,r:r.right-b.left,u:r.top-b.top,b:r.bottom-b.top};});
  return {origin:[b.left,b.top],size:[b.width,b.height],viewport:[innerWidth,innerHeight],boxes,paint:window.pfrF01Paint??null,theme:document.documentElement.dataset.theme};
 });
 const rail=p=>{
  const r=p.paint.strokes.find(x=>['#fbbf24','#92400e'].includes(x.color)&&x.points.length===2&&Math.abs(x.points[0][0]-x.points[1][0])<1e-5);
  assert.ok(r,'missing control rail');
  const [a,b]=r.points,lo=Math.min(a[1],b[1]),hi=Math.max(a[1],b[1]),dot=p.paint.dots.find(d=>Math.abs(d.p[0]-a[0])<2&&Math.abs(d.r-4)<1);
  assert.ok(dot,'missing physical handle probe');return {x:a[0],lo,hi,dot:dot.p};
 };
 const snap=async(id,tag)=>{
  const p=await peek(),s=await read(),all=p.paint?.texts??[],wanted=all.filter(t=>/^(V \/ L|操作级次|汽缸|带卡口|等压|等容|柱高|抽气|打气|泵筒|玻璃管|封闭气体|状态轨迹)/.test(t.t));
  const overlaps=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>2&&Math.min(a.b,b.b)-Math.max(a.u,b.u)>2;
  const issues=[];
  for(const t of wanted){
   if(t.l<0||t.u<0||t.r>p.size[0]||t.b>p.size[1])issues.push([t.t,'canvas clip']);
   for(const box of p.boxes)if(overlaps(t,box))issues.push([t.t,box.id]);
   for(const b of all)if(t!==b&&t.t!==b.t&&overlaps(t,b))issues.push([t.t,b.t]);
  }
  const data=p.paint.fills.flatMap(x=>x.points);
  const apparatus=data.length?{l:Math.min(...data.map(a=>a[0])),r:Math.max(...data.map(a=>a[0])),u:Math.min(...data.map(a=>a[1])),b:Math.max(...data.map(a=>a[1]))}:null;
  const n=id+'-'+tag+'.png';photos[n]=digest(await page.screenshot({path:out+'/'+n}));
  return {viewport:p.viewport,theme:p.theme,size:p.size,boxes:p.boxes,apparatus,wanted,issues,state:s,name:n};
 };
 const theme=async target=>{
  if(await page.locator('html').getAttribute('data-theme')===target)return;
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(target=>document.documentElement.dataset.theme===target,target);
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  await settle();
 };
 for(const [id,key,y,dynamic] of cases){
  await open(id);const start=await read(),base=await peek(),rr=rail(base);
  const u=rr.dot[0]+base.origin[0],v=rr.dot[1]+base.origin[1],target=base.origin[1]+(rr.lo+rr.hi)/2-y*(rr.hi-rr.lo)/2;
  await page.mouse.move(u,v);await page.mouse.down();await page.mouse.move(u,target,{steps:8});await page.mouse.up();await settle();
  const dragged=await read();assert.notEqual(dragged[key],start[key],id+' canvas handle did not change actual param');
  const expected=key==='targetTempK'?Math.round((400+200*y)/10)*10:key==='tubeTiltDeg'?Math.round(y*90/5)*5:Math.round(5+5*y);
  assert.ok(Math.abs(dragged[key]-expected)<=(key==='targetTempK'?10:key==='tubeTiltDeg'?5:1),JSON.stringify({id,actual:dragged[key],expected}));
  const entries=[await snap(id,'dragged')];
  // Test both layer switches per actual preset, not just family defaults.
  const checkbox=async(name,on)=>{
   const q=page.getByRole('checkbox',{name,exact:true});if(!await q.isVisible()&&(await advanced.getAttribute('open'))===null)await advanced.locator('summary').click();
   await q.setChecked(on);await settle();assert.deepEqual(await read(),dragged);
  };
  const lab='实际状态装置图',plot='P-V 路径 / 平衡扫描 / 操作级次';
  await checkbox(lab,false);assert.equal((await peek()).paint.fills.length,0);await checkbox(lab,true);
  const plotSize=(await peek()).paint.strokes.length;await checkbox(plot,false);assert.ok((await peek()).paint.strokes.length<plotSize);await checkbox(plot,true);
  const a=await peek(),c=rail(a),mx=a.origin[0]+a.size[0]*.24,my=a.origin[1]+a.size[1]*.36;
  await page.mouse.move(mx,my);await page.mouse.wheel(0,-120);await settle();
  const z=rail(await peek());assert.ok(z.hi-z.lo>c.hi-c.lo,id+' zoom failed');
  await page.mouse.move(mx,my);await page.mouse.down();await page.mouse.move(mx+36,my+23,{steps:8});await page.mouse.up();await settle();
  const shifted=rail(await peek());assert.ok(Math.abs(shifted.x-z.x)>20,id+' pan failed');assert.deepEqual(await read(),dragged);
  entries.push(await snap(id,'manual-view'));
  await page.getByTestId('btn-reset-view').click();await settle();
  assert.equal((await page.getByTestId('viewport-zoom-badge').innerText()).trim(),'100%');assert.deepEqual(await read(),dragged);
  await page.setViewportSize({width:1280,height:720});await settle();assert.deepEqual(await read(),dragged);
  await page.getByTestId('btn-fullscreen-speech').click();await settle();assert.deepEqual(await read(),dragged);
  entries.push(await snap(id,'compact-full'));
  await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();await page.setViewportSize({width:1920,height:1080});await settle();
  await theme('projector');await page.getByTestId('btn-fullscreen-speech').click();await settle();
  assert.deepEqual(await read(),dragged);entries.push(await snap(id,'light-full'));
  await page.getByTestId('btn-exit-fullscreen-speech').click();await theme('chalkboard');
  checks[id]={key,start:start[key],dragged:dragged[key],expected,dynamic,entries};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,checks,photos,errors,outside},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
