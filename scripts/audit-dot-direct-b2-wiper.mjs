import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const file=process.argv[2]==='offline',host=file?'file':'web',model='builder-circuit-mna';
const dir='artifacts/dot-direct-b2-wiper-'+host;
const setups=[
 {id:'closed-circuit-max-power',topology:'closed-power',r:2,x:1.7,minY:-.7,maxY:.7,stock:2,goals:[4,6]},
 {id:'closed-power-short-circuit',topology:'closed-power',r:0,x:1.7,minY:-.7,maxY:.7,stock:0,goals:[2,4]},
 {id:'divider-lamp-measurement',topology:'divider-lamp',r:1,x:.17,minY:-1.093,maxY:1.427,stock:10,goals:[12,6]}
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const close=(a,b,name)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<4e-7,name+': '+a+' != '+b);
const report={source:process.env.GITHUB_SHA,host,status:'HOLD',rows:[],errors:[],images:[]};
fs.mkdirSync(dir,{recursive:true});
const site=file?null:await startDistServer(),browser=await launchBrowser();
function expected(p,R){
 if(p.topology==='closed-power'){
   if(p.r+R===0)return null;
   const I=12/(p.r+R);
   return {I,U:I*R,P:I*I*R,b1:I,b2:0};
 }
 const series=20-R+p.r;
 const lamp=v=>.25*Math.pow(v+1e-6,-.35)*v;
 let lo=0,hi=12;
 for(let j=0;j<75;j++){const mid=(lo+hi)/2;if(mid+series*(mid/R+lamp(mid))<12)lo=mid;else hi=mid;}
 const U=(lo+hi)/2,b1=U/R,b2=lamp(U),I=b1+b2;return {I,U,P:U*b2,b1,b2};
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
    return {x:b.x+(.45*v.width+v.offsetX+p.x*ppm)*b.width/v.width,y:b.y+(.50*v.height+v.offsetY-y*ppm)*b.height/v.height};
  }
  async function compare(R){
    const {state}=await snap(),oracle=expected(p,R);
    assert.equal(state.topology,p.topology);
    close(state.t,0,'native initial edit does not alter time');
    if(!oracle){assert.equal(state.solutionDefined,0);assert.equal('totalCurrent' in state,false,'ideal undefined condition is not a fabricated ammeter output');}
    else{
      assert.equal(state.solutionDefined,1);
      close(state.totalCurrent,oracle.I,'source current');
      close(state.terminalVoltage,oracle.U,'actual output voltage');
      close(state.outputPower,oracle.P,'actual output power');
      close(state.branchCurrent1,oracle.b1,'branch 1');close(state.branchCurrent2,oracle.b2,'branch 2');
      close(state.branchCurrent1+state.branchCurrent2,state.totalCurrent,'KCL total');
    }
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
    if(p.r===0)assert.equal(result[0].state.solutionDefined,0,'undefined stock verified before physically distinct parameter change');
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
