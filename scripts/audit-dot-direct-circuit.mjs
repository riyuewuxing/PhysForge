import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const onlyLc=process.env.PF_CIRCUIT_ONLY_LC==='1';
const offline=process.argv[2]==='offline',site=offline?null:await startDistServer(),browser=await launchBrowser();
const name=offline?'offline':'web',out='artifacts/dot-direct-circuit-'+name;
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,offline,errors:[],rows:[],images:[]};
const hash=b=>createHash('sha256').update(b).digest('hex');
async function shot(p,name){const file=name+'.png',image=await p.screenshot({path:out+'/'+file});report.images.push({file,sha256:hash(image)});}
async function prepare(model,preset,filename,touch=false){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},hasTouch:touch,offline,serviceWorkers:'block',locale:'zh-CN'});
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>report.errors.push(e.message));
  p.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push(r.url());});
  await p.goto(offline?pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/'+filename).href:site.origin+'/PhysForge/?model='+model);
  if(offline)await p.locator('[data-preset-id="'+preset+'"]').click();
  else{
    await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    await p.getByTestId('preset-select').selectOption(preset);
  }
  return {p,ctx};
}
async function edit(p,group,key,value,touch=false){
 const open=p.getByTestId('direct-scalar-'+group);
 if(touch)await open.tap();else await open.click();
 const editor=p.getByTestId('direct-scalar-value-'+key);
 await editor.fill(String(value));
 const apply=editor.locator('xpath=..').getByRole('button',{name:'应用'});
 if(touch)await apply.tap();else await apply.click();
 const input=p.getByTestId((offline?'sf-param-':'param-slider-')+key);
 await p.waitForFunction(({id,value})=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===value,{id:(offline?'sf-param-':'param-slider-')+key,value});
 assert.equal(Number(await input.inputValue()),value);
}
try{
 if(!onlyLc){
 const {ctx,p}=await prepare('builder-circuit-mna','closed-circuit-max-power','circuit.html');
 try{
  await edit(p,'circuit-source','emf',16);
  if(!offline){
    await p.waitForFunction(()=>document.querySelector('[data-testid="b2-totalCurrent"]')?.textContent?.trim()==='4.000 A');
    await p.waitForFunction(()=>document.querySelector('[data-testid="b2-terminalVoltage"]')?.textContent?.trim()==='8.000 V');
  }
  report.rows.push({model:'B2',physicalOracle:offline?'parameter parity only':'I=E/(R+r)=4 A, terminal voltage 8 V',emf:16,R:2,r:2});
  await shot(p,'b2-voltage-after');
 }finally{await ctx.close();}
 }
 const lc=await prepare('em-lc-rlc-oscillation','lc-free-energy-exchange','lc.html',true);
 try{
  await edit(lc.p,'lc-circuit','initialChargeC',.8,true);
  const canvasId=offline?'sf-canvas':'simulation-canvas';
  await lc.p.waitForFunction(id=>{
    const a=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered||'null');
    return a?.t===0 && Math.abs(a.chargeQ-.8)<1e-8 && Math.abs(a.energyElectricJ-3.2)<1e-8&&a.currentI===0;
  },canvasId);
  report.rows.push({model:'E09',physicalOracle:'At initial q=.8C, I=0, C=.1F, electric energy=q²/(2C)=3.2 J'});
  await shot(lc.p,'e09-charge-after');
 }finally{await lc.ctx.close();}
 assert.equal(report.rows.length,onlyLc?1:2);assert.deepEqual(report.errors,[]);
}catch(e){report.error=String(e.stack??e);throw e;}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();if(site)await new Promise(r=>site.server.close(r));}
