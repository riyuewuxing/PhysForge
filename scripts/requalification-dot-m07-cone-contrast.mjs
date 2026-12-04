import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const out='artifacts/dot-m07-cone-contrast',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
 const f=path.join(d,e.name);return e.isDirectory()?walk(f):[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
fs.mkdirSync(out,{recursive:true});
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),dist:digest(JSON.stringify(walk(dist))),cases:[],errors:[],outside:[],photos:{}};
const {server,origin}=await startDistServer();let b,c,p;
try{
 b=await launchBrowser();report.browser=b.version();
 for(const [width,height,theme] of [[1280,720,'chalkboard'],[3840,2160,'chalkboard'],[3840,2160,'projector']]){
  c=await b.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  await c.addInitScript(()=>{
   const target=new WeakMap(),P=CanvasRenderingContext2D.prototype,rect=P.fillRect,text=P.fillText;
   P.fillRect=function(...a){const e=this.canvas,m=this.getTransform();
    if(e?.dataset.testid==='simulation-canvas'&&a[0]===0&&a[1]===0&&Math.abs(a[2]*m.a-e.width)<2&&Math.abs(a[3]*m.d-e.height)<2)target.set(e,[]);
    return rect.apply(this,a);
   };
   P.fillText=function(str,x,y,...rest){
    const e=this.canvas,f=target.get(e);
    if(f&&['θ 真倾角','r=L sinθ'].includes(str)){
      const m=this.getTransform(),measure=this.measureText(str); const X=z=>z*m.a+m.e,Y=z=>z*m.d+m.f;
      f.push({str,fill:this.fillStyle,font:this.font,x:X(x-measure.actualBoundingBoxLeft),y:Y(y-measure.actualBoundingBoxAscent),r:X(x+measure.actualBoundingBoxRight),b:Y(y+measure.actualBoundingBoxDescent)});
    }
    return text.call(this,str,x,y,...rest);
   };
   window.__coneRead=()=>{
    const e=document.querySelector('[data-testid=simulation-canvas]');if(!e?.dataset.turntableRendered)return null;
    return {s:JSON.parse(e.dataset.turntableRendered),v:JSON.parse(e.dataset.turntableViewport),labels:target.get(e),position:{x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y}};
   };
  });
  p=await c.newPage();const t=x=>p.getByTestId(x);
  p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.outside.push(r.url());});
  await p.goto(origin+'/PhysForge/?model=mech-conical-turntable');
  await p.waitForFunction(()=>Boolean(window.__coneRead()));
  if(theme==='projector'){
   await t('btn-tools-menu').click();await t('btn-theme').click();if(await t('tools-menu').isVisible())await t('btn-tools-menu').click();
  }
  await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  await selectPreset(p,'conical-pendulum-steady',true);await t('btn-fullscreen-speech').click();
  await p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
  const z=await p.evaluate(()=>window.__coneRead());assert.equal(z.s.t,0);assert.equal(z.s.mode,'conical-pendulum');assert.equal(z.s.tensionN,19.44);
  assert.equal(z.labels.length,2);assert.ok(z.labels.every(l=>l.fill===(theme==='projector'?'#64748b':'#cbd5e1')&&l.x>4&&l.y>4&&l.r<z.v.width-4&&l.b<z.v.height-4));
  const f=width+'-'+theme+'-actual.png';report.photos[f]=digest(await p.screenshot({path:out+'/'+f}));report.cases.push({width,height,theme,z,f});
  await c.close();c=null;p=null;
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.outside,[]);
 report.status='M07_2_GUIDE_CAPTIONS_ACTUAL_COLOR_PASS_PENDING_PIXEL_REVIEW';
}catch(e){report.failure=e.stack;if(p){try{await p.screenshot({path:out+'/hold.png',timeout:2000});}catch{}}throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');await c?.close();await b?.close();await new Promise(resolve=>server.close(resolve));}
