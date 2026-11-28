import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const head=process.env.SOURCE_HEAD,role=process.env.SOURCE_ROLE;
if(!head||!['parent','candidate'].includes(role)||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==head)throw Error('incorrect checkout');
const out=path.resolve('evidence/h88-key-readouts');fs.mkdirSync(out,{recursive:true});
const dist=path.resolve('apps/web/dist');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.png':'image/png','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname==='/favicon.ico'){res.writeHead(204).end();return;}
 const f=path.resolve(dist,decodeURIComponent(u.pathname.replace(/^\/PhysForge\//,'').replace(/^\/+/,''))||'index.html');
 if(!f.startsWith(dist+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'content-type':mime[path.extname(f)]??'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const report={head,role,cases:[],errors:[],external:[]};
const groups=[
 {id:'E02',model:'em-capacitor-millikan',prefix:'capacitor',dataKey:'capacitorRendered',slider:'sourceVoltageU0',presets:[
 ['millikan-oil-drop-balance',['dropHeightMm','dropVyMmS','dropAcceleration','fieldEy']],
 ['capacitor-reference-double-gap',['capacitancePF','chargeNC','voltageV','fieldEy']],
 ['capacitor-reversed-polarity',['capacitancePF','chargeNC','voltageV','fieldEy']]]},
 {id:'E05',model:'em-wireframe-rotation',prefix:'wire',dataKey:'wireRendered',slider:'magneticB',presets:[
 ['disk-driven-power',['fluxWb','emfV','currentA','emTorqueNm']],
 ['wireframe-offgrid-flux',['fluxWb','emfV','currentA','ampereForceN']],
 ['disk-reverse-drive',['fluxWb','emfV','currentA','emTorqueNm']]]}
];
function sample({prefix,dataKey,keys}){
 const panel=document.querySelector('[data-testid="right-control-panel"]'),scroll=panel?.firstElementChild;
 const canvas=document.querySelector('[data-testid="simulation-canvas"]');
 if(!scroll||!canvas)throw Error('missing stage/panel');
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom,r:r.right}};
 const viewport=rect(scroll),detail=panel.querySelector('[data-testid="'+prefix+'-readouts"]');
 const hit=e=>{if(!e)return false;const q=e.getBoundingClientRect(),p=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return q.height>0&&q.top>=viewport.y-1&&q.bottom<=viewport.b+1&&q.left>=viewport.x-1&&q.right<=viewport.r+1&&!!p&&e.contains(p)};
 const rows=[...detail.querySelectorAll('[data-testid^="'+prefix+'-"]')];
 const summary=panel.querySelector('[data-testid="panel-key-readouts"]');
 const rowData=e=>({id:e.dataset.testid,text:e.textContent,visible:hit(e)});
 const physical=JSON.parse(canvas.dataset[dataKey]||'null');
 return {top:scroll.scrollTop,height:scroll.clientHeight,scrollHeight:scroll.scrollHeight,canvas:rect(canvas),physical,readouts:rows.map(rowData),summary:summary?[...summary.querySelectorAll('[data-testid^="panel-key-"]')].map(rowData):[],summaryTime:summary?.dataset.sampleTime??null,detailTime:detail.dataset.sampleTime,detailTop:detail.getBoundingClientRect().top,button:hit(panel.querySelector('[data-testid="btn-panel-detail-readouts"]')),more:hit(panel.querySelector('summary')),detailsOpen:panel.querySelector('details').open,keys};
}
function assertSummary(s,keys,prefix,visible){
 if(role==='parent'){if(s.summary.length)throw Error('unexpected parent summary');return;}
 if(JSON.stringify(s.summary.map(r=>r.id))!==JSON.stringify(keys.map(k=>'panel-key-'+k)))throw Error('incorrect mode keys '+JSON.stringify(s.summary));
 if(s.summaryTime!==s.detailTime)throw Error('summary not from same frame');
 for(const item of s.summary){
   const key=item.id.slice(10),row=s.readouts.find(r=>r.id===prefix+'-'+key);
   if(!row||row.text!==item.text)throw Error('summary mismatch '+JSON.stringify({item,row}));
   if(visible&&!item.visible)throw Error('summary not fully visible '+item.id);
 }
 if(visible&&!s.button)throw Error('detail navigation not visible');
}
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true});
 for(const [width,height] of [[1024,768],[1280,720],[1440,900]])for(const g of groups){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block'}),page=await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>report.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())});page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))report.external.push(r.url())});
  try{
   for(const [index,[preset,keys]] of g.presets.entries()){
    const key=[g.id,width,preset].join('-');
    if(index===0){await page.goto(origin+'PhysForge/?model='+g.model+'&preset='+preset,{waitUntil:'networkidle'});}
    else await page.getByTestId('preset-select').selectOption(preset);
    const params={prefix:g.prefix,dataKey:g.dataKey,keys};
    await page.waitForFunction(({prefix,dataKey,keys,preset})=>document.querySelector('[data-testid="preset-select"]')?.value===preset&&keys.every(k=>document.querySelector('[data-testid="'+prefix+'-'+k+'"]'))&&JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[dataKey]||'null')?.t===0,{...params,preset});
    const panel=page.getByTestId('right-control-panel'),scroll=panel.locator(':scope > div').first();
    // Native preset selection should keep the original scroll container;
    // scroll back through real wheel input, never force hidden controls into view.
    const box=await scroll.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.wheel(0,-3000);await page.waitForFunction(()=>document.querySelector('[data-testid="right-control-panel"]').firstElementChild.scrollTop<=1);
    const snap=()=>page.evaluate(sample,params);
    await page.waitForFunction(({prefix,dataKey})=>Number(document.querySelector('[data-testid="'+prefix+'-readouts"]')?.dataset.sampleTime)===JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[dataKey]||'null')?.t,params);
    // Wait for the exact preset's physical inputs, not a previous t=0 state.
    await page.waitForFunction(({prefix,preset,dataKey})=>{
      const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[dataKey]||'null');if(!s)return false;
      if(prefix==='capacitor')return preset==='millikan-oil-drop-balance'?s.oilDropEnabled===true&&s.sourceVoltageU0===200:preset==='capacitor-reference-double-gap'?s.switchMode==='open-const-q'&&s.distanceMm===40:s.sourceVoltageU0===-200;
      return preset==='wireframe-offgrid-flux'?s.mode==='wireframe-gravity-fall':s.mode==='faraday-disk'&&s.omegaRadS===(preset==='disk-reverse-drive'?-3:3);
    },{...params,preset});
    const initial=await snap();assertSummary(initial,keys,g.prefix,true);
    await page.screenshot({path:path.join(out,key+'-initial.png')});
    let jump=null;
    if(role==='candidate'){
     await page.getByTestId('btn-panel-detail-readouts').click();
     await page.waitForFunction(({prefix})=>{const s=document.querySelector('[data-testid="right-control-panel"]').firstElementChild,d=document.querySelector('[data-testid="'+prefix+'-readouts"]');return (s.scrollTop>0||s.scrollHeight<=s.clientHeight+2)&&d.getBoundingClientRect().top<s.getBoundingClientRect().bottom-30;},params);
     jump=await snap();if(!jump.readouts.some(r=>r.visible))throw Error('jump shows no detailed values');
     await page.screenshot({path:path.join(out,key+'-jump.png')});
     await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-3000);await page.waitForFunction(()=>document.querySelector('[data-testid="right-control-panel"]').firstElementChild.scrollTop<=1);
    }
    const seen=new Set(initial.readouts.filter(r=>r.visible).map(r=>r.id));let current=await snap();
    for(let i=0;i<30&&current.top+current.height<current.scrollHeight-2;i++){
     await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,Math.max(80,Math.floor(box.height/2)));await page.waitForTimeout(130);current=await snap();for(const r of current.readouts)if(r.visible)seen.add(r.id);
    }
    const bottom=current;if(initial.readouts.some(r=>!seen.has(r.id))||!bottom.more)throw Error('lost readout or details reachability '+JSON.stringify({seen:[...seen],bottom}));
    const details=panel.locator('details').first(),more=details.locator('summary');
    if(!bottom.detailsOpen)await more.click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="right-control-panel"] details').open);
    for(let i=0;i<30;i++){current=await snap();if(current.top+current.height>=current.scrollHeight-2)break;await page.mouse.wheel(0,Math.max(80,Math.floor(box.height/2)));await page.waitForTimeout(130)}
    const end=await snap();const layer=details.locator('input[type=checkbox]').last();
    const checked=await layer.isChecked();await layer.click();if(await layer.isChecked()===checked)throw Error('layer did not toggle');await layer.click();if(await layer.isChecked()!==checked)throw Error('layer did not restore');
    if(JSON.stringify(initial.physical)!==JSON.stringify(end.physical)||JSON.stringify(initial.canvas)!==JSON.stringify(end.canvas))throw Error('scroll changed physics or canvas bounds');
    await page.screenshot({path:path.join(out,key+'-expanded.png')});
    // A real keyboard edit exercises the original numeric control; ensure
    // actual physical parameter and same-frame summary update, then reset.
    const slider=page.getByTestId('param-slider-'+g.slider),before=Number(await slider.inputValue()),max=Number(await slider.getAttribute('max')),step=Number(await slider.getAttribute('step')),delta=before+step<=max?step:-step;
    await slider.focus();await slider.press(delta>0?'ArrowRight':'ArrowLeft');
    const expected=before+delta;await page.waitForFunction(({dataKey,slider,expected})=>Math.abs(Number(JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[dataKey]||'null')?.[slider])-expected)<1e-8,{dataKey:g.dataKey,slider:g.slider,expected});
    await page.waitForFunction(({prefix,dataKey,keys,role})=>{const state=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[dataKey]||'null');return !!state&&keys.every(k=>{const detail=document.querySelector('[data-testid="'+prefix+'-'+k+'"]'),summary=document.querySelector('[data-testid="panel-key-'+k+'"]');return detail&&Math.abs(Number.parseFloat(detail.textContent)-Number(state[k]))<0.0011&&(role==='parent'||summary?.textContent===detail.textContent)})},{...params,role});
    const edited=await snap();assertSummary(edited,keys,g.prefix,false);
    await slider.press(delta>0?'ArrowLeft':'ArrowRight');await page.waitForFunction(({dataKey,slider,before})=>Math.abs(Number(JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[dataKey]||'null')?.[slider])-before)<1e-8,{dataKey:g.dataKey,slider:g.slider,before});
    report.cases.push({key,initial,jump,bottom,end,edited,seen:[...seen],before,expected,restored:Number(await slider.inputValue()),layerRestored:await layer.isChecked()===checked});
    // Each next preset starts with the same collapsed details baseline.
    if(await details.evaluate(e=>e.open))await more.click();
    await page.waitForFunction(()=>!document.querySelector('[data-testid="right-control-panel"] details').open);
   }
  }catch(e){report.errors.push([g.id,width,String(e)].join(':'));await page.screenshot({path:path.join(out,[g.id,width,'error'].join('-')+'.png')}).catch(()=>{})}
  finally{await ctx.close()}
 }
}finally{await browser?.close();server.close();fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
console.log(JSON.stringify(report.cases.map(c=>({key:c.key,summary:c.initial.summary.length,visible:c.initial.summary.filter(x=>x.visible).length,readouts:c.initial.readouts.length,seen:c.seen.length,restored:c.restored}))));
if(report.cases.length!==18||report.errors.length||report.external.length)throw Error(JSON.stringify({cases:report.cases.length,errors:report.errors,external:report.external}));
