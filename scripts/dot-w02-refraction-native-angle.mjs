import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {startDistServer,launchBrowser} from './visual-audit.mjs';
const out='artifacts/w02-refraction-native-angle',model='wave-2d-ripple-fdtd',preset='fdtd-refraction-snell';
const J=createHash('sha256'),H=b=>createHash('sha256').update(b).digest('hex');
const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'PENDING',errors:[],http:[],pictures:[]};
fs.mkdirSync(out,{recursive:true});
let b,p,server;
const tid=(p,k)=>p.getByTestId(k);
const st=()=>p.evaluate(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered??'null'));
const ready=t=>p.waitForFunction(t=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.rippleRendered??'null')?.fieldTime>=t,t,{timeout:65000});
const deg=q=>180*q/Math.PI;
const shot=async(n,s)=>{const file=n+'.png',blob=await p.screenshot({path:path.join(out,file)});r.pictures.push({file,sha:H(blob),fieldTime:s.fieldTime});};
const roi=[[34,49,66,85],[89,114,66,85]];
function estimate(rows,reg,period){
 const [l,rr,t,b]=reg,w=rr-l+1,h=b-t+1,fit=[];
 for(let k=0;k<w*h;k++){
  let a=0,b=0;for(const row of rows){let ph=2*Math.PI*row.t/period;a+=row.rois[roi.indexOf(reg)][k]*Math.cos(ph);b+=row.rois[roi.indexOf(reg)][k]*Math.sin(ph);}
  fit.push([a,b]);
 }
 const shift=(iWindow,jWindow)=>{
  let re=0,im=0,el=[];
  for(let y=0;y<h-jWindow;y++)for(let x=0;x<w-iWindow;x++){
   const [a,b]=fit[y*w+x],[c,d]=fit[(y+jWindow)*w+x+iWindow];
   const a1=a*c+b*d,a2=a*d-b*c;re+=a1;im+=a2;el.push(Math.atan2(a2,a1));
  }
  return {phase:Math.atan2(im,re),n:el.length,loc:{min:Math.min(...el),max:Math.max(...el)}};
 };
 const kx=shift(1,0),ky=shift(0,1),mag=Math.hypot(kx.phase,ky.phase);
 return {kx,ky,phaseDirectionDegrees:deg(Math.atan2(ky.phase,kx.phase)),wavelengthM:2*Math.PI*.05/mag,magnitudePerCell:mag,roi:reg};
}
try{
 const s=await startDistServer();server=s.server;b=await launchBrowser();
 const c=await b.newContext({viewport:{width:1280,height:720},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
 await c.addInitScript(roi=>{
   const cp=CanvasRenderingContext2D.prototype,draw=cp.drawImage,data=new WeakMap();
   cp.drawImage=function(image,...a){if(this.canvas.dataset.testid==='simulation-canvas'&&image instanceof HTMLCanvasElement&&image.width===200&&image.height===150&&a.length===4)data.set(this.canvas,image);return draw.call(this,image,...a);};
   window.__refractionRead=()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]'),f=data.get(c),s=JSON.parse(c?.dataset.rippleRendered??'null');
    if(!f||!s||s.mode!=='refraction-prism')return null;
    const k=f.getContext('2d');
    return {t:s.fieldTime,rois:roi.map(([l,r,t,b])=>{const z=k.getImageData(l,t,r-l+1,b-t+1).data,q=[];for(let i=0;i<z.length;i+=4){const d=z[i]-z[i+1]+17;q.push(d<=0?-d/127:-d/169);}return q;})};
   };
 },roi);
 p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>r.errors.push(e.message));p.on('request',u=>{if(/^https?:/.test(u.url())&&!u.url().startsWith(s.origin+'/'))r.http.push(u.url());});
 await p.goto(s.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});await tid(p,'preset-select').selectOption(preset);await ready(0);
 const start=await st();assert.equal(start.fieldTime,0);assert.equal(start.refractiveIndexN,1.75);assert.equal(start.wavelengthCells,11);await shot('01-native-stock-before-start',start);
 const top=tid(p,'topbar-transport'),play=top.getByTestId('btn-play-pause');await top.getByLabel('播放倍速',{exact:true}).selectOption('2');
 await p.evaluate(()=>{window.__note=[];let last=-1;function around(){const x=window.__refractionRead();if(x&&x.t>=11&&x.t<=13.25&&x.t>last){window.__note.push(x);last=x.t;}if(last<13.18)requestAnimationFrame(around);}requestAnimationFrame(around);});
 await play.click();await ready(13.23);await play.click();const end=await st();await shot('02-native-held-after-oblique-arrival',end);
 const rows=await p.evaluate(()=>window.__note);assert.ok(rows.length>=25);assert.ok(rows.at(-1).t-rows[0].t>=1.95);
 fs.writeFileSync(path.join(out,'actual-refraction-raster-time-probes.json'),JSON.stringify(rows));
 const slope=.35,incident=Math.atan(slope),expected=Math.asin(Math.sin(incident)/1.75);
 const wire=roi.map(x=>estimate(rows,x,.55));
 r.measure={rows:rows.length,t:[rows[0].t,rows.at(-1).t],theory:{incidentDegrees:deg(incident),transmittedDegrees:deg(expected),globalTransmittedDegrees:deg(expected-incident)},actual:wire,end:{screenAverageSamples:end.screenAverageSamples,fieldTime:end.fieldTime,solverDt:end.solverDt},scope:'browser actual quantized 200×150 drawImage field, not model serializer; finite apertured oblique boundary and local multiwave mixture differ from continuum. No inferred flux or real apparatus.'};
 assert.deepEqual(r.errors,[]);assert.deepEqual(r.http,[]);r.status='ACTUAL_LOCAL_ANGLE_DIAGNOSTIC_NOT_STRICT';
}catch(e){r.fail=String(e.stack??e);r.status='HOLD';process.exitCode=1;}
finally{await b?.close();if(server)await new Promise(x=>server.close(x));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');}
