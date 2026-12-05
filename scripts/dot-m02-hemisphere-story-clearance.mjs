import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-m02-hemisphere-story-clearance',r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),phases:[],errors:[]};
fs.mkdirSync(out,{recursive:true});let b,s;
try{
 s=await startDistServer();b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1024,height:576},locale:'zh-CN',deviceScaleFactor:1});
 await c.addInitScript(()=>{
  const H=CanvasRenderingContext2D.prototype,M=new WeakMap(),scope=c=>c.canvas?.dataset?.testid==='simulation-canvas';
  const get=c=>{if(!M.has(c.canvas))M.set(c.canvas,[]);return M.get(c.canvas);};
  for(const k of ['clearRect','fillRect']){const f=H[k];H[k]=function(x,y,w,h){if(scope(this)&&x===0&&y===0&&w>=this.canvas.clientWidth-1&&h>=this.canvas.clientHeight-1)M.set(this.canvas,[]);return f.apply(this,arguments);};}
  const F=H.fillText;H.fillText=function(t,x,y){if(scope(this)){
   const c=this.canvas,box=c.getBoundingClientRect(),m=this.getTransform(),f=this.measureText(t);
   const Y=y*m.d+m.f,X=x*m.a+m.e,rx=box.width/c.width,ry=box.height/c.height;
   get(this).push({t,font:this.font,ink:[box.x+(X-f.actualBoundingBoxLeft*m.a)*rx,box.y+(Y-f.actualBoundingBoxAscent*m.d)*ry,
    box.x+(X+f.actualBoundingBoxRight*m.a)*rx,box.y+(Y+f.actualBoundingBoxDescent*m.d)*ry]});
  }return F.apply(this,arguments);};
  window.__hemiRead=()=>{const c=document.querySelector('[data-testid=simulation-canvas]');const box=id=>{let d=document.querySelector('[data-testid='+id+']')?.getBoundingClientRect();return d?[d.left,d.top,d.right,d.bottom]:null;};
   return {stage:box('simulation-canvas'),title:box('fullscreen-title'),formula:box('fullscreen-formula'),hud:box('story-hud'),words:M.get(c),
    vp:JSON.parse(c.dataset.equilibriumViewport),state:JSON.parse(c.dataset.equilibriumRendered)};
  };
 });
 const p=await c.newPage(),id=k=>p.getByTestId(k);p.on('pageerror',e=>r.errors.push(e.message));
 const flush=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
 const qty=async(name)=>{const q=await p.evaluate(()=>window.__hemiRead()),file=name+'.png',img=await p.screenshot({path:out+'/'+file});r.phases.push({name,q,sha256:createHash('sha256').update(img).digest('hex')});return q;};
 const overlap=(a,b)=>b&&Math.min(a[2],b[2])>Math.max(a[0],b[0])&&Math.min(a[3],b[3])>Math.max(a[1],b[1]);
 await p.goto(s.origin+'/PhysForge/?model=mech-dynamic-equilibrium');
 await id('preset-select').selectOption('hemisphere-suspended-rope');await id('btn-fullscreen-speech').click();await flush();
 const direct=await qty('01-current-direct');
 await id('btn-toggle-story').click();await id('story-hud').getByRole('button',{name:/第 4 镜/}).click();await flush();
 const shot=await qty('02-current-generated-helmet-story');
 assert.equal(shot.state.angleDeg,35);
 const test=q=>{
   const labels=q.words.filter(x=>/^(T=|h=|S$|L=)/.test(x.t));assert.ok(labels.length>=4);
   for(const a of labels)assert.ok(![q.title,q.formula,q.hud].some(x=>overlap(a.ink,x)),JSON.stringify({a,title:q.title,formula:q.formula,hud:q.hud}));
 };
 test(shot);
 const play=id('fullscreen-controls').getByTestId('btn-play-pause');await play.click();
 await p.waitForFunction(()=>window.__hemiRead().state.t>=1.15);await play.click();await flush();const played=await qty('03-current-real-different-angle');
 test(played);assert.equal(played.vp.offsetY,shot.vp.offsetY);assert.equal(played.vp.scale,shot.vp.scale);
 await id('btn-exit-fullscreen-speech').click();await id('topbar').waitFor();await flush();
 const ret=await qty('04-workbench-held-after-exit');assert.deepEqual(ret.state,played.state);assert.deepEqual(r.errors,[]);
 await c.close();
}catch(e){r.fail=String(e.stack??e);process.exitCode=1;}
finally{await b?.close();if(s)await new Promise(x=>s.server.close(x));fs.writeFileSync(out+'/report.json',JSON.stringify(r,null,2));}
