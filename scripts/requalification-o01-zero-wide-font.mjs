import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/v4-o01-zero-wide-font';
fs.mkdirSync(out,{recursive:true});
const stamp=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8'));
assert.equal(stamp.source,process.env.GITHUB_SHA);
const H=b=>createHash('sha256').update(b).digest('hex');
const report={source:stamp,scope:'O01 zero-angle direct wide typography and compact/studio guard only',rows:[],errors:[],external:[]};
const {origin,server}=await startDistServer();
let browser;
try{
 browser=await launchBrowser();report.browser=browser.version();
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 page.on('pageerror',e=>report.errors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.external.push(r.url());});
 await page.addInitScript(()=>{
  const p=CanvasRenderingContext2D.prototype,fill=p.fillRect,draw=p.drawImage,text=p.fillText;
  const is=ctx=>ctx.canvas.dataset.testid==='simulation-canvas';
  window.__fontProof={labels:[],bitmap:null};
  p.fillRect=function(x,y,w,h){const t=this.getTransform();if(is(this)&&x===0&&y===0&&w*t.a>=this.canvas.width-2&&h*t.d>=this.canvas.height-2){window.__fontProof.labels=[];window.__fontProof.bitmap=null;}return fill.apply(this,arguments);};
  p.drawImage=function(source,...a){
   if(is(this)&&source instanceof HTMLCanvasElement&&a.length===4&&source.width>=32&&source.height>=32){
    const c=source.getContext('2d').getImageData(source.width>>1,source.height>>1,1,1).data;
    window.__fontProof.bitmap={dimensions:[source.width,source.height],screen:a,center:Array.from(c)};
   }
   return draw.call(this,source,...a);
  };
  p.fillText=function(msg,x,y,...args){
   if(is(this)&&(/^(理想平行接触|α=|波长 λ=|等厚干涉俯视图)/.test(msg)||/^\d{1,2}\.\d$/.test(msg)||msg==='x / mm')){
    const m=this.measureText(msg);
    window.__fontProof.labels.push({text:msg,font:this.font, x,y,
     ink:{left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent}});
   }
   return text.call(this,msg,x,y,...args);
  };
 });
 await page.goto(origin+'/PhysForge/?model=optics-wave-interference');
 const canvas=page.getByTestId('simulation-canvas');
 await page.getByTestId('preset-select').selectOption('wedge-zero-angle');
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const paint=async(name,w,h,expected,{direct=true}={})=>{
  await page.setViewportSize({width:w,height:h});
  if(direct)await page.getByTestId('btn-fullscreen-speech').click();
  await settle();
  const grain=await canvas.evaluate(c=>{
   const b=c.getBoundingClientRect(),node=document.querySelector('[data-testid=fullscreen-title]');
   const title=node?.getBoundingClientRect()?.toJSON()??null;
   return {state:JSON.parse(c.dataset.waveOpticsRendered||'null'),labels:window.__fontProof.labels,bitmap:window.__fontProof.bitmap,host:b.toJSON(),title};
  });
  const image=name+'.png',bytes=await page.screenshot({path:path.join(out,image)});
  report.rows.push({name,viewport:[w,h],fontExpected:expected,image,sha256:H(bytes),...grain});
  assert.equal(grain.state.wedgeAngleDeg,0);assert.equal(grain.state.t,0);assert.equal(grain.state.outerTime,0);
  assert.deepEqual(grain.bitmap.center,[0,0,0,255]);
  assert.equal(grain.labels.length,10);
  assert.ok(grain.labels.every(l=>l.font.startsWith(expected+'px ')),JSON.stringify(grain.labels));
  const ticks=grain.labels.filter(l=>/^\d{1,2}\.\d$/.test(l.text));
  assert.deepEqual(ticks.map(x=>x.text),['0.0','5.0','10.0','15.0','20.0']);
  assert.ok(Math.max(...ticks.map(l=>l.y))-Math.min(...ticks.map(l=>l.y))<0.01);
  const axis=grain.labels.find(l=>l.text==='x / mm');
  const wave=grain.labels.find(l=>l.text.startsWith('波长 λ='));
  assert.ok(axis.ink.top>Math.max(...ticks.map(l=>l.ink.bottom))+4);
  assert.ok(wave.ink.top>axis.ink.bottom+4);
  if(expected===24){
   assert.deepEqual(grain.bitmap.dimensions,[853,454]);
   for(const l of [axis,...ticks])assert.ok(l.ink.bottom-l.ink.top>=16);
  }
  if(direct){
   if(expected>12){
    assert.ok(grain.title);
    for(const l of grain.labels){
     const x0=grain.host.x+l.ink.left,x1=grain.host.x+l.ink.right,y0=grain.host.y+l.ink.top,y1=grain.host.y+l.ink.bottom;
     assert.ok(x1<grain.title.left||x0>grain.title.right||y1<grain.title.top||y0>grain.title.bottom,JSON.stringify({l,title:grain.title}));
    }
   }
   await page.getByTestId('btn-exit-fullscreen-speech').click();
  }
 };
 await paint('compact-1280-direct',1280,720,12);
 await paint('FHD-1920-direct',1920,1080,16);
 await paint('QHD-2560-direct',2560,1440,19);
 await paint('UHD-3840-direct',3840,2160,24);
 await paint('UHD-3840-studio-negative',3840,2160,12,{direct:false});
 assert.equal(report.errors.length,0);assert.equal(report.external.length,0);
 report.status='PASS_SCOPED_WIDE_FLAT_CONTACT_WITNESS_NOT_STRICT';
}catch(e){report.error=e.stack;throw e}
finally{
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(browser)await browser.close();await new Promise(r=>server.close(r));
}
