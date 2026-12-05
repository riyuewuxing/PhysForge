import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-e09-overdamped-story-safe';
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),phases:[],errors:[]};
fs.mkdirSync(out,{recursive:true});let sv,b;
try{
 sv=await startDistServer();b=await launchBrowser();
 for(const [width,height] of [[1024,576],[3840,2160]]){
  const c=await b.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1});const p=await c.newPage(),id=k=>p.getByTestId(k);
  p.on('pageerror',e=>r.errors.push(e.message));
  await p.goto(sv.origin+'/PhysForge/?model=em-lc-rlc-oscillation');
  await id('preset-select').selectOption('rlc-overdamped-decay');await id('btn-fullscreen-speech').click();await id('btn-toggle-story').click();const hud=id('story-hud');
  await hud.getByRole('button',{name:/第 5 镜/}).click();
  const flush=()=>p.evaluate(async()=>{await document.fonts.ready;for(let k=0;k<6;k++)await new Promise(requestAnimationFrame);});
  await flush();
  const cap=()=>p.evaluate(()=>{
   const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas'),r=c.getBoundingClientRect(),v=JSON.parse(c.dataset.lcView),s=JSON.parse(c.dataset.lcRendered),b=v.bounds;
   const ppm=.24*Math.min(v.width,v.height)*v.scale;
   const x=x=>r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y=y=>r.top+(.50*v.height+v.offsetY-y*ppm)*r.height/v.height;
   const R=n=>{const t=q(n)?.getBoundingClientRect();return t?[t.left,t.top,t.right,t.bottom]:null;};
   return {v,s,body:[x(b.minX),y(b.maxY),x(b.maxX),y(b.minY)],r:[r.left,r.top,r.right,r.bottom],chrome:['fullscreen-formula','fullscreen-title','story-hud','fullscreen-controls'].map(R)};
  });
  const shot=async(k,s)=>{const f=width+'-'+k+'.png',b=await p.screenshot({path:out+'/'+f});r.phases.push({f,...s,sha256:createHash('sha256').update(b).digest('hex')});};
  const no=(x,y)=>!y||Math.min(x[2],y[2])<=Math.max(x[0],y[0])||Math.min(x[3],y[3])<=Math.max(x[1],y[1]);
  const start=await cap();await shot('overdamped-before-real-play',start);assert.equal(start.s.mode,'rlc-damped');assert.equal(start.v.stockStory,true);
  assert.ok(start.chrome.every(x=>no(start.body,x)));
  const play=id('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
  await p.waitForFunction(()=>{const x=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null');return x?.t>=.37;});
  await play.click();await flush();const held=await cap();await shot('overdamped-true-energy-after-play',held);
  assert.ok(held.chrome.every(x=>no(held.body,x)));assert.ok(held.v.scale===start.v.scale&&held.v.offsetX===start.v.offsetX&&held.v.offsetY===start.v.offsetY);
  const math=await id('fullscreen-formula').locator('annotation').allTextContents();r.phases.at(-1).math=math;assert.ok(math.some(x=>x.includes('-1.528')&&x.includes('-10.472')));
  await hud.getByRole('button',{name:/第 4 镜/}).click();await flush();const neighbor=await cap();assert.equal(neighbor.v.stockStory,false);
  await c.close();
 }
 assert.deepEqual(r.errors,[]);
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(sv)await new Promise(r=>sv.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));}
