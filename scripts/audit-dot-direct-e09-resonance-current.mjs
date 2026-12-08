import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { launchBrowser,startDistServer,selectPreset } from './visual-audit.mjs';

const host=process.argv[2], offline=host==='offline';
assert.ok(offline||host==='web');
const model='em-lc-rlc-oscillation', preset='rlc-series-resonance-peak',id=offline?'sf-canvas':'simulation-canvas';
const source=process.env.GITHUB_SHA,html=process.env.PF_E09_RESONANCE_HTML,out='artifacts/dot-direct-e09-resonance-'+host;
assert.match(source??'',/^[a-f0-9]{40}$/);
const h=b=>createHash('sha256').update(b).digest('hex');
const report={host,source,preset,status:'HOLD',images:[],errors:[],scope:'Exact authored classroom resonance, local R edit, distinguish analytic periodic reference from actual early transient. No equipment.'};
fs.mkdirSync(out,{recursive:true});
if(offline){const b=fs.readFileSync(html);report.file={path:html,sha256:h(b),bytes:b.length};}
const site=offline?null:await startDistServer(),browser=await launchBrowser();
const ctx=await browser.newContext({viewport:{width:1440,height:900},offline,hasTouch:true,locale:'zh-CN',serviceWorkers:'block'});
const p=await ctx.newPage();p.setDefaultTimeout(12000);
p.on('pageerror',e=>report.errors.push(e.message));
p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
const read=()=>p.getByTestId(id).evaluate(c=>JSON.parse(c.dataset.lcRendered||'null'));
const near=(a,b,d=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=d,JSON.stringify({a,b,d}));
async function snap(name){const file=name+'.png',b=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:h(b),bytes:b.length});}
const L=.25,C=.1,Um=10,omega=1/Math.sqrt(L*C),R=3;
function exactAfterEdit(t) {
 const alpha=R/(2*L), wd=Math.sqrt(omega*omega-alpha*alpha), A=Um/R, d=Math.exp(-alpha*t);
 const q=A/omega*Math.sin(omega*t) - A/wd*d*Math.sin(wd*t);
 const i=A*Math.cos(omega*t) - A*d*(Math.cos(wd*t)-alpha/wd*Math.sin(wd*t));
 return {t,q,i,ref:A,alpha,wd};
}
try{
 await p.goto(offline?pathToFileURL(resolve(html)).href:site.origin+'/PhysForge/?model='+model);
 if(!offline){
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await selectPreset(p,preset,true);
 }
 await p.waitForFunction(id=>{const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null');return r?.mode==='rlc-ac-resonance'&&r?.t===0&&r?.resistanceR===2;},id);
 const stock=await read();
 near(stock.driveOmega,omega,1e-13);near(stock.referenceCurrentPeak,5);near(stock.impedanceMag,2);near(stock.currentI,0);near(stock.referencePhaseRad,0);near(stock.initialChargeC,0);near(stock.uDriveV,10);
 await p.evaluate(()=>{window.__resTrace=[];for(const type of ['pointerdown','keydown','click','submit'])document.addEventListener(type,e=>window.__resTrace.push({type,key:e.key??null,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid')}),true);});
 await snap('true-authored-resonance');
 const group=p.getByTestId('direct-scalar-lc-circuit');
 await group.waitFor({state:'visible'});
 if(offline)await group.tap();else await group.click();
 const editor=p.getByTestId('direct-scalar-value-resistanceR');await editor.waitFor({state:'visible'});
 const schema=await editor.evaluate(e=>[Number(e.min),Number(e.max),Number(e.step),Number(e.value)]);
 assert.deepEqual(schema,[0,6,.2,2]);
 await editor.fill('2.1');assert.equal(await editor.evaluate(e=>e.validity.stepMismatch),true);
 await editor.press('Enter');near((await read()).resistanceR,2);
 await editor.press('Control+A');await editor.pressSequentially('3');assert.equal(await editor.evaluate(e=>e.checkValidity()),true);
 await editor.press('Enter');
 await p.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.resistanceR===3,id);
 const a=await read();near(a.t,0);near(a.referenceCurrentPeak,10/3);near(a.impedanceMag,3);near(a.driveOmega,omega,1e-13);near(a.referencePhaseRad,0);near(a.chargeQ,0);near(a.currentI,0);
 for(const [k,v] of [['inductanceH',L],['capacitanceF',C],['driveVoltAmpUm',Um]])near(a[k],v);
 await snap('new-resistance-at-t0');
 const step=offline?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step');
 const actual=[];
 for(let k=0;k<6;k++){
  const t0=(await read()).t;
  await step.click();
  await p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null')?.t>t,{id,t:t0});
  const r=await read(), x=exactAfterEdit(r.t);
  // Independently check damped homogeneous + driven particular, not just the display reference.
  near(r.chargeQ,x.q,4e-6);near(r.currentI,x.i,4e-6);near(r.referenceCurrentPeak,x.ref);
  actual.push({rendered:r,analytic:x});
 }
 near(actual.at(-1).rendered.t,.1,1e-8);
 const readout=p.getByTestId(offline?'sf-lc-referenceCurrentPeak':'lc-referenceCurrentPeak');
 await readout.waitFor({state:'visible'});near(parseFloat(await readout.innerText()),10/3,.001);
 await snap('real-six-steps-analytic-transient');
 report.trace=await p.evaluate(()=>window.__resTrace||[]);
 assert.ok(report.trace.some(z=>z.trust&&z.type==='keydown'&&z.id==='direct-scalar-value-resistanceR'));
 assert.deepEqual(report.errors,[]);report.stock=stock;report.edit={schema,a};report.steps=actual;report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e);try{await snap('hold')}catch{}process.exitCode=1;}
finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({host,status:report.status,error:report.error}));
 await ctx.close();await browser.close();if(site)await new Promise(r=>site.server.close(r));
}
