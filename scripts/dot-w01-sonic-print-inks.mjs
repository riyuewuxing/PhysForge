import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const target='artifacts/w01-sonic-print-inks';fs.mkdirSync(target,{recursive:true});
const ids=['supersonic-mach-cone','doppler-sonic-boundary','doppler-two-branches'],t=p=>p.getByTestId.bind(p);
const rows=[];let browser,server,origin;
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const capture=(p,f)=>p.screenshot({path:path.join(target,f)});
try{
 const h=await startDistServer();server=h.server;origin=h.origin;browser=await launchBrowser();
 for(const id of ids){
  const c=await browser.newContext({viewport:{width:1280,height:720},locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'}),p=await c.newPage(),r={id};rows.push(r);
  try{
   await p.goto(origin+'/PhysForge/?model=wave-vibration-coupling');await t(p)('preset-select').selectOption(id);await settle(p);
   const read=()=>t(p)('simulation-canvas').evaluate(c=>JSON.parse(c.dataset.waveRendered));const first=await read();
   const front=(first.probeX+2)/first.waveSpeed,pass=front/first.sourceSpeedRatio;
   const q=first.sourceSpeedRatio>1?(front+pass)/2:front+.11;
   const step=t(p)('topbar-transport').getByTestId('btn-step');
   const steps=Math.round(q*60);for(let i=0;i<steps;i++)await step.click({force:true});
   r.state=await read();assert.ok(Math.abs(r.state.t-steps/60)<1e-8);
   assert.equal(r.state.retardedTimes.length,first.sourceSpeedRatio>1?2:1);
   await capture(p,id+'-actual-paused.png');
   if(await t(p)('btn-export-studio').isVisible())await t(p)('btn-export-studio').click();
   else{await t(p)('btn-tools-menu').click();await t(p)('btn-export-studio-menu').click();}
   await t(p)('tab-export-svg').click();await t(p)('svg-preview-box').locator('svg').first().waitFor({state:'visible'});
   const [dl]=await Promise.all([p.waitForEvent('download'),t(p)('btn-download-svg').click()]);
   const f=path.resolve(target,id+'.svg');await dl.saveAs(f);r.sha256=createHash('sha256').update(fs.readFileSync(f)).digest('hex');
   const sv=await c.newPage();await sv.setViewportSize({width:1000,height:640});await sv.goto(pathToFileURL(f).href);await settle(sv);
   r.dom=await sv.evaluate(()=>{
    const q=s=>[...document.querySelectorAll(s)];const text=q('svg text').map(e=>{const b=e.getBBox();return {s:e.textContent,b:[b.x,b.y,b.x+b.width,b.y+b.height]};});
    const rays=q('line[stroke-dasharray]').map(n=>['x1','y1','x2','y2'].map(k=>Number(n.getAttribute(k)))).filter(([x,y,u,v])=>u<x&&Math.abs(v-y)>.1);
    const status=text.find(x=>x.s.startsWith('P ·'));
    const strokes=q('svg path,svg polyline,svg line[stroke-dasharray]').filter(x=>typeof x.getTotalLength==='function').map(x=>{const length=x.getTotalLength();return {length,cross:[...Array(Math.ceil(length)+1)].some((_,i)=>{const z=x.getPointAtLength(Math.min(i,length)),b=status?.b;return b&&z.x>b[0]-1&&z.x<b[2]+1&&z.y>b[1]-1&&z.y<b[3]+1;})};});
    return {text,rays,strokes,contours:q('svg path,svg polyline').length,embedded:q('svg image').length};
   });
   await capture(sv,id+'-actual-print.png');
   const one=r.dom.text.find(x=>x.s==='S'),two=r.dom.text.find(x=>x.s==='P · '+r.state.retardedTimes.length+' 支接收');
   assert.ok(one&&two,'S and true causal receiver status are visible');
   assert.ok(one.b[1]-two.b[3]>=12,'native SVG source and receiver typography have real vertical clearance');
   assert.ok(r.dom.contours>=1&&!r.dom.embedded);
   assert.ok(r.dom.strokes.every(x=>!x.cross),'receiver status ink avoids actual envelope and emitted paths');
   if(first.sourceSpeedRatio>1){
    const actual=r.dom.rays.map(([x,y,u,v])=>Math.atan2(v-y,x-u)*180/Math.PI),expected=Math.asin(1/first.sourceSpeedRatio)*180/Math.PI;
    assert.ok(actual.length===2&&actual[0]*actual[1]<0&&actual.every(x=>Math.abs(Math.abs(x)-expected)<.02));
   }else assert.equal(r.dom.rays.length,0);
  }catch(err){r.failure=String(err.stack||err);process.exitCode=1;await capture(p,id+'-red.png').catch(()=>null);}
  finally{await c.close();fs.writeFileSync(path.join(target,'report.json'),JSON.stringify({source:process.env.GITHUB_SHA,rows},null,2));}
 }
}finally{await browser?.close();if(server)await new Promise(r=>server.close(r));}
