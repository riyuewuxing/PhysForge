import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const file=process.argv[2]==='offline',host=file?'file':'web',model='builder-circuit-mna';
const dir='artifacts/dot-direct-b2-network-'+host;
const setups=[
 {id:'bridge-capacitor-polarity',topology:'rc-bridge-charge',r:.5,R1:4,R2:6,C:.1,minY:.20,maxY:.91,stock:2,goals:[4,8]},
 {id:'series-parallel-branches',topology:'series-parallel-dynamic',r:2,R1:4,R2:6,minY:-.7,maxY:.7,stock:3,goals:[6,9]}
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const close=(a,b,name)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<4e-7,name+': '+a+' != '+b);
const report={source:process.env.GITHUB_SHA,host,status:'HOLD',rows:[],errors:[],images:[]};
fs.mkdirSync(dir,{recursive:true});
const site=file?null:await startDistServer(),browser=await launchBrowser();
function expected(p,Rp){
  if(p.topology==='series-parallel-dynamic'){
    const parallel=p.R2*Rp/(p.R2+Rp),I=12/(p.r+p.R1+parallel),Vparallel=I*parallel;
    return {I,terminal:12-p.r*I,branch1:Vparallel/p.R2,branch2:Vparallel/Rp};
  }else{
    const left=p.R1+p.R2,right=Rp+p.R2,load=left*right/(left+right);
    const I=12/(p.r+load),terminal=12-p.r*I,cV=terminal*p.R2*(1/left-1/right);
    return {I,terminal,branch1:terminal/left,branch2:terminal/right,cV,Q:p.C*cV,E:.5*p.C*cV*cV};
  }
}
async function run(p){
  const c=await browser.newContext({offline:file,hasTouch:true,viewport:{width:1440,height:900},locale:'zh-CN',serviceWorkers:'block'});
  const page=await c.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')report.errors.push(e.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))report.errors.push('external request '+host);});
  const id=file?'sf-canvas':'simulation-canvas',param=file?'sf-param-sliderR':'param-slider-sliderR',canvas=page.getByTestId(id),slider=page.getByTestId(param);
  const snap=()=>canvas.evaluate(el=>({state:JSON.parse(el.dataset.b2Rendered||'null'),view:JSON.parse(el.dataset.b2View||'null'),css:el.getBoundingClientRect().toJSON()}));
  const shot=async (label)=>{const filename=p.id+'-'+label+'.png';const bytes=await page.screenshot({path:dir+'/'+filename});report.images.push({filename,sha256:hash(bytes),bytes:bytes.length});};
  function position(s,R){
    const v=s.view,b=s.css,ppm=Math.min(v.width,v.height)*.24*v.scale,y=p.minY+(p.maxY-p.minY)*R/20;
    return {x:b.x+(.45*v.width+v.offsetX+1.7*ppm)*b.width/v.width,y:b.y+(.50*v.height+v.offsetY-y*ppm)*b.height/v.height};
  }
  async function compare(R){
    const {state}=await snap(),oracle=expected(p,R);
    assert.equal(state.topology,p.topology);
    close(state.t,0,'native initial edit does not alter time');
    close(state.totalCurrent,oracle.I,'source current');
    close(state.terminalVoltage,oracle.terminal,'terminal voltage including positive internal drop');
    close(state.branchCurrent1,oracle.branch1,'branch 1');
    close(state.branchCurrent2,oracle.branch2,'branch 2');
    close(state.branchCurrent1+state.branchCurrent2,state.totalCurrent,'Kirchhoff current balance');
    if(p.C){close(state.capVoltage,oracle.cV,'signed capacitor voltage');close(state.capCharge,oracle.Q,'signed charge');close(state.capacitorEnergy,oracle.E,'nonnegative stored energy');}
    return {R,oracle,state};
  }
  try{
    if(file){await page.goto(pathToFileURL(path.resolve('artifacts/direct-offline-html/'+p.id+'.html')).href);assert.equal(await page.locator('[data-preset-id="'+p.id+'"]').getAttribute('aria-pressed'),'true');}
    else{await page.goto(site.origin+'/PhysForge/?model='+model);await page.getByTestId('preset-select').selectOption(p.id);}
    await page.waitForFunction(({id,top})=>{const c=document.querySelector('[data-testid="'+id+'"]');return c?.dataset.b2View&&JSON.parse(c.dataset.b2Rendered||'null')?.topology===top;},{id,top:p.topology});
    const result=[await compare(p.stock)],gestures=[];let current=p.stock;
    await shot('stock');
    for(const goal of p.goals){
      const before=await snap(),a=position(before,current),b=position(before,goal);
      assert.ok(await page.evaluate(({id,x,y})=>document.elementFromPoint(x,y)?.dataset.testid===id,{id,...a}),'real potentiometer marker is on page canvas');
      await page.mouse.move(a.x,a.y);
      await page.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.style.cursor==='pointer',id);
      await page.mouse.down();
      try{
        await page.mouse.move(b.x,b.y,{steps:10});
        await page.waitForFunction(({param,goal})=>Number(document.querySelector('[data-testid="'+param+'"]')?.value)===goal,{param,goal});
        const held=await snap();for(const key of ['scale','offsetX','offsetY'])close(held.view[key],before.view[key],'actual camera is frozen while dragging '+key);
      }finally{await page.mouse.up();}
      close(Number(await slider.inputValue()),goal,'native inspector response');
      result.push(await compare(goal));gestures.push({from:current,to:goal,down:a,up:b,via:'mouse PointerEvents',cameraFrozen:true});current=goal;
      await shot('edited-'+goal);
    }
    if(p.C){assert.ok(result[0].state.capCharge<0);close(result[1].state.capCharge,0,'balanced bridge zero');assert.ok(result[2].state.capCharge>0);}
    else close(result[1].state.branchCurrent1,result[1].state.branchCurrent2,'equal parallel loads split evenly');
    return {preset:p.id,status:'PASS_SCOPED',result,gestures};
  }catch(e){await shot('HOLD').catch(()=>{});return {preset:p.id,status:'HOLD',error:String(e.stack??e)};}
  finally{await c.close();}
}
try{
 for(const p of setups)report.rows.push(await run(p));
 if(report.errors.length===0&&report.rows.every(x=>x.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
 else process.exitCode=1;
}finally{
 fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
 await browser.close();if(site)await new Promise(resolve=>site.server.close(resolve));
}