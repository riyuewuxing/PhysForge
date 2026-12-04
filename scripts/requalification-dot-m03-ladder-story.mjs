import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const trial=process.argv[2];assert.ok(['historical','patched'].includes(trial));
const out='artifacts/dot-m03-ladder-story/'+trial,dist='apps/web/dist';
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),hash(fs.readFileSync(f))]];
});
const report={trial,source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf-8'}).trim(),distSha256:hash(JSON.stringify(walk(dist))),cases:[],photos:{},errors:[],external:[],status:'UNSCORED'};
if(trial==='historical')assert.equal(report.distSha256,'847398503ea9d7b5486d4523f79da9a8b6c069fc927bbc24dc1ac7b49d1df8dc');
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();
 for(const [width,height,theme] of trial==='historical'?[[1280,720,'chalkboard']]:[[1280,720,'chalkboard'],[3840,2160,'projector']]){
  c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await c.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,cls=new WeakMap(),f0=proto.fillRect,f1=proto.fillText;
   proto.fillRect=function(...a){const c=this.canvas,M=this.getTransform();
    if(c?.dataset.testid==='simulation-canvas'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*M.a-c.width)<2&&Math.abs(a[3]*M.d-c.height)<2)cls.set(c,[]);
    return f0.apply(this,a);
   };
   proto.fillText=function(text,x,y,...rest){const c=this.canvas,ks=cls.get(c);
    if(ks&&['速度空间','上端沿杆','下端沿杆'].some(k=>String(text).includes(k))){
     const r=c.getBoundingClientRect(),m=this.getTransform(),t=this.measureText(text);
     const X=a=>r.x+(a*m.a+m.e)*r.width/c.width,Y=a=>r.y+(a*m.d+m.f)*r.height/c.height;
     ks.push({text:String(text),l:X(x-t.actualBoundingBoxLeft),t:Y(y-t.actualBoundingBoxAscent),r:X(x+t.actualBoundingBoxRight),b:Y(y+t.actualBoundingBoxDescent),font:this.font});
    }
    return f1.call(this,text,x,y,...rest);
   };
   window.pfLadderStory=()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');if(!c?.dataset.constrainedRendered||!c.dataset.constrainedViewport)return null;
    const rg=id=>{const e=document.querySelector('[data-testid="'+id+'"]');if(!e)return null;const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom};};
    return {s:JSON.parse(c.dataset.constrainedRendered),v:JSON.parse(c.dataset.constrainedViewport),labels:cls.get(c)??[],
        stage:rg('simulation-canvas'),formula:rg('fullscreen-formula'),title:rg('fullscreen-title'),hud:rg('story-hud'),controls:rg('fullscreen-controls')};
   };
  });
  p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url())});
  const t=id=>p.getByTestId(id),settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await p.goto(origin+'/PhysForge/?model=mech-constrained-velocity');await p.waitForFunction(()=>Boolean(window.pfLadderStory()));
  if(theme==='projector'){
   await t('btn-tools-menu').click();await t('btn-theme').click();if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();
  }
  await p.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);
  await t('preset-select').selectOption('boat-dock-winch');await t('btn-fullscreen-speech').click();await t('btn-toggle-story').click();
  await t('story-progress').waitFor({state:'visible'});await settle();
  const sample=()=>p.evaluate(()=>window.pfLadderStory()),boat=await sample();
  assert.equal(boat.s.mode,'rope-pull-boat');assert.equal(boat.s.t,0);
  await t('btn-story-next').click();await settle();let ladder=await sample();
  assert.equal(ladder.s.mode,'ladder-wall');assert.equal(ladder.s.t,0);
  assert.equal((await t('story-progress').innerText()).trim(),'2/4');
  const file=width+'-story-ladder.png';report.photos[file]=hash(await p.screenshot({path:out+'/'+file}));
  const heading=ladder.labels.find(x=>x.text.includes('速度空间'));
  const safe=Boolean(heading&&heading.t>=Math.max(ladder.stage.t,ladder.title.b)+5&&heading.b<=Math.min(ladder.stage.b,ladder.hud.t,ladder.controls.t)-5&&heading.r<=ladder.formula.l-5);
  const result={width,height,theme,ladder,headingVisibleInLane:safe,file};report.cases.push(result);
  if(trial==='historical'){assert.equal(safe,false,'expected original ladder framing defect');}
  else {
   assert.ok(safe,'velocity construction heading absent or outside actual safe stage');
   assert.ok(ladder.labels.some(x=>x.text.includes('上端沿杆'))&&ladder.labels.some(x=>x.text.includes('下端沿杆')));
   await t('btn-story-prev').click();await settle();const back=await sample();
   assert.equal(back.s.mode,'rope-pull-boat');assert.deepEqual(back.v,boat.v);
   if(width===1280){
    await t('btn-story-next').click();await settle();ladder=await sample();
    await p.mouse.move(420,330);await p.mouse.wheel(0,-100);await settle();
    const manual=await sample();await p.waitForTimeout(160);const held=await sample();
    assert.ok(manual.v.scale>ladder.v.scale);assert.deepEqual(held.v,manual.v);
    result.manual={base:ladder.v,changed:manual.v,held:held.v};
   }
  }
  await c.close();c=null;p=null;
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 report.status=trial==='historical'?'HISTORICAL_CLIP_REPRODUCED':'LADDER_STOCK_STORY_SCOPE_TEST_PASS_PENDING_VISUAL';
}catch(e){report.failure=e.stack;if(p){try{report.photos['unexpected.png']=hash(await p.screenshot({path:out+'/unexpected.png',timeout:2300}));}catch{}}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
