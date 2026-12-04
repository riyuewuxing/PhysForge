import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/s04-sibling-story',id='stse-gravity-assist-rendezvous';
const cases=[{n:2,preset:'slingshot-leading-braking',mode:'gravity-assist',side:'leading',words:['行星','探测器']},{n:3,preset:'rendezvous-prograde-paradox',mode:'rendezvous',side:'trailing',words:['目标舱','追踪舱']}];
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD_RETAINED',scenes:[],errors:[]};
fs.mkdirSync(out,{recursive:true});let br,sv,p;const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
function spy(){
 const ctx=CanvasRenderingContext2D.prototype,F=ctx.fillText,R=ctx.fillRect;
 const relevant=c=>c?.dataset.testid==='simulation-canvas';
 ctx.fillRect=function(x,y,w,h){if(relevant(this.canvas)&&x===0&&y===0&&w*this.getTransform().a>=this.canvas.width-2&&h*this.getTransform().d>=this.canvas.height-2)this.canvas.__s04Ink=[];return R.apply(this,arguments);};
 ctx.fillText=function(t,x,y){
  if(relevant(this.canvas)&&this.canvas.__s04Ink){const m=this.getTransform(),q=this.measureText(t);
  this.canvas.__s04Ink.push({text:String(t),font:this.font,l:(x-q.actualBoundingBoxLeft)*m.a+m.e,r:(x+q.actualBoundingBoxRight)*m.a+m.e,t:(y-q.actualBoundingBoxAscent)*m.d+m.f,b:(y+q.actualBoundingBoxDescent)*m.d+m.f});}
  return F.apply(this,arguments);
 };
}
try{
 if(process.env.GITHUB_SHA)assert.equal(r.source,process.env.GITHUB_SHA);
 const host=await startDistServer();sv=host.server;br=await launchBrowser();
 for(const [width,height] of [[1280,720],[1920,1080],[2560,1440]]){
  p=await br.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p.on('pageerror',e=>r.errors.push(e.message));
  await p.addInitScript(spy);await p.goto(host.origin+'/PhysForge/?model='+id);
  const stock=p.getByTestId('preset-select');await stock.selectOption(cases[0].preset);
  await p.getByTestId('btn-fullscreen-speech').click();
  await p.getByTestId('btn-toggle-story').click();const hud=p.getByTestId('story-hud');await hud.waitFor();
  for(const c of cases){
   await hud.getByRole('button',{name:new RegExp('第 '+c.n+' 镜：')}).click();
   await p.waitForFunction(c=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.orbitCompareRendered||'null');return s?.mode===c.mode&&s.flybySide===c.side&&s.outerTime===0;},c,{timeout:9000});
   await settle(p);
   const frame=await p.evaluate(()=>{
    let e=document.querySelector('[data-testid=simulation-canvas]'),vp=e.getBoundingClientRect();
    let region=id=>{let o=document.querySelector('[data-testid="'+id+'"]');if(!o?.getClientRects().length)return null;let b=o.getBoundingClientRect();return {l:b.left,r:b.right,t:b.top,b:b.bottom}};
    return {state:JSON.parse(e.dataset.orbitCompareRendered),view:JSON.parse(e.dataset.orbitCompareViewport),canvas:region('simulation-canvas'),
      chrome:['fullscreen-title','fullscreen-formula','story-hud','fullscreen-controls'].map(region).filter(Boolean),
      ink:e.__s04Ink?.map(k=>({...k,l:vp.left+k.l*vp.width/e.width,r:vp.left+k.r*vp.width/e.width,t:vp.top+k.t*vp.height/e.height,b:vp.top+k.b*vp.height/e.height}))};
   });
   frame.width=width;frame.preset=c.preset;frame.story=await p.getByTestId('story-progress').textContent();
   const name=width+'-actual-'+c.preset+'.png';const png=await p.screenshot({path:out+'/'+name});frame.image={name,sha256:createHash('sha256').update(png).digest('hex')};r.scenes.push(frame);
   assert.equal(frame.story,c.n+'/3');assert.ok(frame.ink);
   const labels=c.words.map(k=>frame.ink.filter(x=>x.text.includes(k)).sort((a,b)=>(b.b-b.t)-(a.b-a.t))[0]);
   assert.ok(labels.every(Boolean));
   const hits=(a,b)=>Math.min(a.r,b.r)-Math.max(a.l,b.l)>1&&Math.min(a.b,b.b)-Math.max(a.t,b.t)>1;
   for(const a of labels)for(const v of frame.chrome)assert.ok(!hits(a,v),JSON.stringify({a,v}));
   assert.ok(!hits(labels[0],labels[1]),JSON.stringify(labels));
  }
  await p.close();p=null;
 }
 assert.deepEqual(r.errors,[]);r.status='PASS_ACTUAL_TWO_S04_STOCK_STORY_SCENES';
}catch(e){r.error=String(e.stack??e);try{await p?.screenshot({path:out+'/retained-native-hold.png'});}catch{}process.exitCode=1;}
finally {fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));await br?.close();if(sv)await new Promise(r=>sv.close(r));}
