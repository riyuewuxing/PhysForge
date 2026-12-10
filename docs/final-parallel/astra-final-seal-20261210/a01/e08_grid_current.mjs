import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from '../../../../scripts/visual-audit.mjs';

const model='em-transformer-grid',out='artifacts/requalification-e08-grid-branches',dist='apps/web/dist';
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
const cases=[
 ['primary-resistor-parallel-users',[{parallelUsersCount:5},{primaryR0:20},{branch3Closed:false},{parallelUsersCount:0},{branch3Closed:true}]],
 ['multi-tap-dual-secondary',[{loadR3:45},{branch3Closed:false},{branch3Closed:true},{primaryR0:14},{loadR2:70}]],
 ['multi-tap-open-load',[{branch3Closed:true},{parallelUsersCount:3},{branch3Closed:false},{parallelUsersCount:0}]],
 ['grid-10x-reference',[{genPowerKw:75},{genPowerKw:125},{stepUpRatioK1:15},{genPowerKw:175}]],
 ['high-voltage-10x-vs-20x',[{stepUpRatioK1:15},{stepUpRatioK1:25},{lineResistanceR:40},{lineResistanceR:0}]],
 ['grid-infeasible-request',[{genPowerKw:0},{genPowerKw:5},{genPowerKw:10},{stepUpRatioK1:10},{genPowerKw:20},{genPowerKw:25},{genPowerKw:15}]],
 ['grid-zero-power',[{genPowerKw:15},{lineResistanceR:0},{genPowerKw:0}]]
];
const near=(a,b,e=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),JSON.stringify({a,b,e}));
const verify=s=>{
 if(s.mode==='long-distance-grid'){
  const sending=s.sourceU0*s.stepUpRatioK1,P=1000*s.genPowerKw,R=s.lineResistanceR,I=P/sending;
  const loss=I*I*R,received=sending-I*R;
  near(s.requestedPowerW,P);near(s.requestedLossW,loss);near(s.maxPowerW,R?sending**2/R:0);
  assert.equal(s.powerLimitDefined,+(R>0));
  if(received<0){
   assert.equal(s.operatingPointValid,0);assert.equal(s.efficiencyDefined,0);
   for(const k of ['lineCurrentA','lineVoltageV','u2','u3','pInW','pUserW','efficiencyPct'])assert.ok(!(k in s),k);
   return;
  }
  assert.equal(s.operatingPointValid,1);
  for(const [k,v] of Object.entries({lineVoltageV:sending,lineCurrentA:I,pLineLossW:loss,u2:received,u3:received>0?220:0,pUserW:P-loss,pInW:P}))near(s[k],v);
 }else{
  assert.equal(s.operatingPointValid,1);
  const n=s.n1Ratio,n2=s.n2Ratio,n3=s.n3Ratio;
  near(s.u2/n2,s.u1/n);near(s.u3/n3,s.u1/n);
  near(s.i2,s.u2*s.parallelUsersCount/s.loadR2);near(s.i3,s.branch3Closed?s.u3/s.loadR3:0);
  near(n*s.i1,n2*s.i2+n3*s.i3);near(s.sourceU0,s.u1+s.i1*s.primaryR0);
  near(s.pInW,s.sourceU0*s.i1);near(s.pUserW,s.u2*s.i2+s.u3*s.i3);near(s.pLineLossW,s.i1*s.i1*s.primaryR0);
 }
 near(s.pInW,s.pUserW+s.pLineLossW);
 if(s.pInW>0){near(s.efficiencyPct,100*s.pUserW/s.pInW);assert.equal(s.efficiencyDefined,1);}
 else {assert.equal(s.efficiencyDefined,0);assert.ok(!('efficiencyPct'in s));}
};
const photos={},result={},errors=[],outside=[],layout=[];
let browser;
try{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 await page.addInitScript(()=>{
  const P=CanvasRenderingContext2D.prototype,clear=P.clearRect,draw=P.fillText;
  P.clearRect=function(...a){if(this.canvas.dataset.testid==='simulation-canvas')window.e08Paint=[];return clear.apply(this,a);};
  P.fillText=function(t,x,y,...rest){
   if(this.canvas.dataset.testid==='simulation-canvas'){
    const a=this.measureText(t),r=this.getTransform(),q=this.canvas.getBoundingClientRect(),sx=q.width/this.canvas.width,sy=q.height/this.canvas.height;
    (window.e08Paint??=[]).push({t:String(t),font:this.font,color:String(this.fillStyle),x:(r.a*x+r.e)*sx,y:(r.d*y+r.f)*sy,
     l:(r.a*(x-a.actualBoundingBoxLeft)+r.e)*sx,r:(r.a*(x+a.actualBoundingBoxRight)+r.e)*sx,
     u:(r.d*(y-a.actualBoundingBoxAscent)+r.f)*sy,b:(r.d*(y+a.actualBoundingBoxDescent)+r.f)*sy});
   }
   return draw.call(this,t,x,y,...rest);
  };
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))outside.push(r.url());});
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='em-transformer-grid');
 const canvas=page.getByTestId('simulation-canvas'),read=async()=>JSON.parse(await canvas.getAttribute('data-transformer-rendered'));
 const menu=page.getByTestId('btn-tools-menu'),scope=page.getByTestId('floating-scope-dock');
 const advanced=page.locator('details').filter({has:page.locator('summary').filter({hasText:'更多参数与图层'})});
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const ui=async(expected={})=>{
  await page.waitForFunction(ex=>{
   const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.transformerRendered||'null');
   if(!s||!Object.entries(ex).every(([k,v])=>s[k]===v))return false;
   const k=s.operatingPointValid?'pInW':'requestedPowerW',el=document.querySelector('[data-testid=transformer-'+k+']');
   return el&&Math.abs(parseFloat(el.textContent)-s[k])<=.006;
  },expected);
  const s=await read();verify(s);assert.equal(await scope.count(),0);
  if(s.operatingPointValid===0){
   assert.equal(await page.getByTestId('transformer-pInW').count(),0);assert.equal(await page.getByTestId('transformer-lineCurrentA').count(),0);
   assert.match(await page.getByTestId('transformer-status').innerText(),/无有效工作点/);
  }else if(s.efficiencyDefined===0)assert.equal((await page.getByTestId('transformer-efficiencyPct').innerText()).trim(),'—');
  return s;
 };
 const expose=async el=>{if(!await el.isVisible()&&(await advanced.getAttribute('open'))===null)await advanced.locator('summary').click();return el;};
 const shot=async n=>{photos[n+'.png']=digest(await page.screenshot({path:out+'/'+n+'.png'}));};
 const full=()=>page.getByTestId('btn-fullscreen-speech').click();
 const exit=()=>page.getByTestId('btn-exit-fullscreen-speech').click();
 const select=async id=>{await selectPreset(page,id,true);await settle();return ui();};
 for(const [id,edits] of cases){
  const first=await select(id),states=[first],keypoints=new Set(id==='grid-infeasible-request'?[1,2,4,5]:[edits.length-1]);
  for(const [i,delta] of edits.entries()){
   for(const [field,v] of Object.entries(delta)){
    if(field==='branch3Closed')await (await expose(page.getByRole('checkbox',{name:'闭合第 2 副路开关'}))).setChecked(v);
    else await (await expose(page.getByTestId('param-slider-'+field))).fill(String(v));
   }
   const s=await ui(delta);states.push(s);
   if(keypoints.has(i)){await shot(id+'-'+i+'-bench');await full();await settle();assert.deepEqual(await read(),s);await shot(id+'-'+i+'-full');await exit();await settle();assert.deepEqual(await read(),s);}
  }
  await select(id);assert.deepEqual(await read(),first);
  if(id==='grid-infeasible-request'){
   assert.deepEqual(states.map(s=>[s.genPowerKw,s.operatingPointValid]),[[200,0],[0,1],[5,1],[10,0],[10,1],[20,1],[25,0],[15,1]]);
   for(const i of [2,5]){assert.equal(states[i].u2,0);assert.equal(states[i].u3,0);assert.equal(states[i].pUserW,0);}
  }
  result[id]=states;
 }
 const preset='grid-10x-reference',branch='primary-resistor-parallel-users';
 for(const id of [preset,branch]){
  const physical=await select(id);
  for(const [w,h] of [[1280,720],[1920,1080],[2560,1440],[3840,2160]]){
   await page.setViewportSize({width:w,height:h});await settle();
   if(w!==2560)await shot(id+'-layout-'+w+'-bench');
   await full();await settle();assert.deepEqual(await read(),physical);
   const measured=await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),r=c.getBoundingClientRect();
    return {c:[r.width,r.height],view:JSON.parse(c.dataset.transformerView),paint:window.e08Paint??[],theme:document.documentElement.dataset.theme};
   });
   assert.ok(measured.paint.length>12,id+' no text evidence');
   layout.push({id,w,h,...measured});await shot(id+'-layout-'+w+'-full');await exit();await settle();
  }
  await page.setViewportSize({width:1920,height:1080});await settle();
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  await full();await settle();assert.deepEqual(await read(),physical);await shot(id+'-projector-full');await exit();await settle();
  if(!await page.getByTestId('tools-menu').isVisible())await menu.click();
  await page.getByTestId('btn-theme').click();await page.waitForFunction(()=>document.documentElement.dataset.theme==='chalkboard');
  if(await page.getByTestId('tools-menu').isVisible())await menu.click();
  const layer=await expose(page.getByRole('checkbox',{name:'电源功率分配'}));
  await layer.uncheck();await settle();assert.deepEqual(await read(),physical);await shot(id+'-ledger-hidden');
  await layer.check();await settle();assert.deepEqual(await read(),physical);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,result,photos,errors,outside,layout},null,2)+'\n');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
