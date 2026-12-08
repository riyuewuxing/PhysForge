import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';
const host=process.argv[2],offline=host==='offline';assert.ok(offline||host==='web');
const source=process.env.GITHUB_SHA,out='artifacts/dot-direct-e09-rail-cancel-'+host,id=offline?'sf-canvas':'simulation-canvas',html=process.env.PF_E09_CANCEL_HTML;
const model='em-lc-rlc-oscillation',preset='rlc-detuned-driven';
assert.match(source??'',/^[a-f0-9]{40}$/);
const h=b=>createHash('sha256').update(b).digest('hex');
const report={host,source,preset,status:'HOLD',images:[],errors:[],scope:'Classroom drive-frequency phasor owner layer and active captured touch cancellation without mutating the scalar. Existing camera/physical dynamics not replayed.'};
fs.mkdirSync(out,{recursive:true});
if(offline){const b=fs.readFileSync(html);report.file={path:html,sha256:h(b),bytes:b.length};}
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},offline,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'}),p=await ctx.newPage();
p.setDefaultTimeout(12000);p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
async function snap(tag){const file=tag+'.png',b=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:h(b),bytes:b.length});}
const canvas=p.getByTestId(id);
const read=()=>canvas.evaluate(c=>({r:c.getBoundingClientRect().toJSON(),s:JSON.parse(c.dataset.lcRendered),v:JSON.parse(c.dataset.lcView)}));
const sig=x=>({physical:x.s,camera:[x.v.scale,x.v.offsetX,x.v.offsetY]});
function point(x){const {r,v}=x,ppm=.24*Math.min(v.width,v.height)*v.scale;return {x:r.left+(.45*v.width+v.offsetX+(-2.6+5.2*3/34)*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY+2.18*ppm)*r.height/v.height};}
try{
 await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
 if(!offline){
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await selectPreset(p,preset,true);
  if(!await p.getByTestId('right-control-panel').isVisible().catch(()=>false)){
   await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-tools-parameter-panel').click();
  }
 }
 const toggle=offline?p.getByTestId('sf-layer-phasorPlot'):p.getByRole('checkbox',{name:'受迫解析阻抗与响应参考',exact:true});
 if(!await toggle.isVisible().catch(()=>false)){
  if(offline)await p.getByTestId('sf-toggle-parameters').click();
  else await p.getByText('更多参数与图层',{exact:false}).first().click();
 }
 await toggle.waitFor({state:'visible'});
 const base=await read();assert.equal(base.s.t,0);assert.equal(base.s.driveOmega,4);assert.equal(await toggle.isChecked(),true);
 await p.evaluate(()=>{window.__lcRailEvents=[];for(const type of ['pointerdown','pointermove','gotpointercapture','pointercancel','lostpointercapture','click'])document.addEventListener(type,e=>{if(window.__lcRailEvents.length<500)window.__lcRailEvents.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),pid:e.pointerId,kind:e.pointerType,checked:e.target?.checked});},true);});
 const at=point(base);
 assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),at),id);
 await p.mouse.move(at.x,at.y);
 await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
 await toggle.uncheck();await p.mouse.move(at.x,at.y);
 await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor!=='pointer',id);
 assert.deepEqual(sig(await read()),sig(base));await snap('actual-phasor-layer-off');
 await toggle.check();await p.mouse.move(at.x,at.y);
 await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
 const dev=await ctx.newCDPSession(p);
 await dev.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...at,id:1}]});
 await dev.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:at.x,y:at.y+4,id:1}]});
 await dev.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
 const trace=await p.evaluate(()=>window.__lcRailEvents||[]);report.native=trace;
 const started=trace.find(v=>v.type==='pointerdown'&&v.trust&&v.id===id&&v.kind==='touch');assert.ok(started);
 for(const type of ['gotpointercapture','pointercancel','lostpointercapture'])assert.ok(trace.some(v=>v.type===type&&v.trust&&v.pid===started.pid),type+' for actual active LC rail pointer');
 assert.ok(trace.some(v=>v.type==='click'&&v.trust&&v.checked===false)&&trace.some(v=>v.type==='click'&&v.trust&&v.checked===true));
 await p.mouse.move(at.x,at.y);
 await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
 assert.deepEqual(sig(await read()),sig(base));report.physical=sig(base);await snap('active-cancel-stable');
 assert.deepEqual(report.errors,[]);report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);try{await snap('hold')}catch{}process.exitCode=1;}
finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({host,status:report.status,error:report.error}));
 await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
