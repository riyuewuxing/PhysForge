// Baseline only: captures and inventory, not final visual/physics sign-off.
// Uses the existing canonical browser launcher and dist server.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { simulationCatalog } from '../simulations/catalog.ts';
import { startDistServer, launchBrowser } from './visual-audit.mjs';

const sha=process.env.BASELINE_SHA;
const shard=process.env.SHARD ?? '0';
const live=shard==='live';
const supplemental=shard==='ready'||shard==='clock';
const parts=6;
const index=Number(shard);
const ids=simulationCatalog.map(x=>x.meta.id);
if(ids.length!==43||new Set(ids).size!==ids.length)throw Error('catalog coverage mismatch');
if(!live&&!supplemental&&(!Number.isInteger(index)||index<0||index>=parts))throw Error('invalid shard');
const targets=live?['mech-block-conveyor','stse-gravity-assist-rendezvous']:shard==='ready'?['em-3d-magnetic-fields','stse-tokamak-magnetic-mirror']:shard==='clock'?['stse-gravity-assist-rendezvous','thermo-cycles-kinetic-md','comp-relativity-quantum-tunneling','modern-rutherford-bohr']:ids.filter((_,i)=>i%parts===index);
const out=path.resolve('artifacts/requalification',shard);
fs.mkdirSync(out,{recursive:true});
const report={schema:1,scope:'baseline capture and preset inventory only; no final visual pass',sourceSha:sha,headSha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),workflowEventSha:process.env.GITHUB_SHA,shard,expected:targets,rows:[],errors:[]};
const write=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
const clock=page=>page.getByTestId('topbar').evaluate(h=>{
  const text=h.textContent??'';
  const normalized=text.match(/t\*\s*=\s*([\d.]+)/);
  const seconds=text.match(/(?:t\s*=|演示时间)\s*([\d.]+)\s*s/i);
  return normalized?{value:Number(normalized[1]),unit:'reduced'}:seconds?{value:Number(seconds[1]),unit:'s'}:{value:null,unit:'unknown'};
});
const ready3D=async(page,model)=>{
  if(!supplemental||!['em-3d-magnetic-fields','stse-tokamak-magnetic-mirror'].includes(model))return;
  await page.waitForFunction(id=>{
    const node=document.querySelector('[data-testid="three-stage-container"]');
    const canvas=node?.querySelector('canvas');
    const attr=id==='em-3d-magnetic-fields'?'data-magnetic-rendered':'data-s01-rendered';
    return !!node?.getAttribute(attr)&&!!canvas&&canvas.width>0&&canvas.height>0&&canvas.getBoundingClientRect().width>0;
  },model,{timeout:18000});
};
const risk=new Set(['mech-block-conveyor','stse-gravity-assist-rendezvous']);
const publicOrigin='https://riyuewuxing.github.io/PhysForge/';
const hash=x=>createHash('sha256').update(x).digest('hex');
const entry=html=>html.match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1]??null;
const localRoot=path.resolve('apps/web/dist');
const localHtml=fs.readFileSync(path.join(localRoot,'index.html'),'utf8');
const provenance=JSON.parse(fs.readFileSync(path.join(localRoot,'l7-build-provenance.json'),'utf8'));
if(provenance.source!==sha||provenance.indexSha256!==hash(localHtml))throw Error('frozen dist provenance mismatch');
report.distProvenance=provenance;
let server,browser;
const metrics=page=>page.evaluate(()=>{
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const rect=node=>{if(!node)return null;const r=node.getBoundingClientRect(),s=getComputedStyle(node);return {x:r.x,y:r.y,w:r.width,h:r.height,visible:r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};};
  const cvs=get('simulation-canvas');
  const boxes=Object.fromEntries(['topbar','right-control-panel','floating-scope-dock','fullscreen-title','fullscreen-formula','fullscreen-controls','presentation-stage-area','simulation-canvas','three-stage-container'].map(id=>[id,rect(get(id))]));
  const attributes={};
  for(const attr of cvs?.attributes??[])if(/^data-.*(rendered|viewport|camera|sample|time|bounds)/.test(attr.name)&&attr.value.length<16000)attributes[attr.name]=attr.value;
  for(const attr of get('three-stage-container')?.attributes??[])if(/^data-.*(rendered|viewport|camera|sample|time|bounds)/.test(attr.name)&&attr.value.length<16000)attributes['three:'+attr.name]=attr.value;
  const actualCanvas=[...document.querySelectorAll('canvas')].map(c=>({rect:rect(c),width:c.width,height:c.height,testId:c.dataset.testid??null})).filter(c=>c.rect?.visible);
  const sliders=[...document.querySelectorAll('input[type=range]')].map(n=>({id:n.dataset.testid??n.id,rect:rect(n),value:n.value})).filter(n=>n.rect.visible);
  const labels=[...document.querySelectorAll('[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"]')].filter(n=>rect(n)?.visible);
  const overlaps=[];for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){const a=labels[i].getBoundingClientRect(),b=labels[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)overlaps.push([labels[i].dataset.testid,labels[j].dataset.testid]);}
  return {viewport:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio},model:get('app-shell')?.dataset.modelId,mode:get('app-shell')?.dataset.appMode,zoom:get('viewport-zoom-badge')?.textContent??null,boxes,attributes,actualCanvas,sliders,overlaps};
});
async function capture(page,row,phase){
  await ready3D(page,row.model);
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const p=path.join(out,row.model+'-'+row.viewport.width+'x'+row.viewport.height+'-'+phase+'.png');
  const m=await metrics(page);
  await page.screenshot({path:p,timeout:8000});
  row.frames.push({phase,file:path.basename(p),sha256:hash(fs.readFileSync(p)),metrics:m});
}
async function inspect(model,viewport,origin){
  const row={model,viewport,source:live?'public-site':'frozen-dist',status:'NOT_RUN',visualReview:'NOT_REVIEWED',presets:[],frames:[],errors:[],run:{status:'NOT_RUN'}};
  report.rows.push(row);write();
  const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block'});
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text().slice(0,500));});
  page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('/favicon.ico'))row.errors.push('HTTP '+r.status()+' '+r.url());});
  if(!live)page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin))row.errors.push('external: '+r.url());});
  try{
    const u=new URL(origin);u.searchParams.set('model',model);
    await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:15000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model,{timeout:12000});
    await page.getByTestId('presentation-stage-area').or(page.getByTestId('simulation-canvas')).first().waitFor({state:'visible',timeout:10000});
    const select=page.getByTestId('preset-select');
    await select.waitFor({state:'attached'});
    row.initialPreset=await select.inputValue();
    row.presets=await select.locator('option').evaluateAll(ns=>ns.filter(n=>n.value&&!n.disabled).map(n=>({id:n.value,label:n.textContent?.trim()??''})));
    if(!row.initialPreset||!row.presets.some(p=>p.id===row.initialPreset))row.errors.push('initial preset missing from inventory');
    if(supplemental){const line=fs.readFileSync('docs/v4-visual-preset-inventory.tsv','utf8').split('\n').find(x=>x.startsWith(model+'\t'));if(!line||line.split('\t')[1]!==row.presets.map(p=>p.id).join(','))row.errors.push('runtime preset inventory changed');}
    await capture(page,row,'initial');
    const play=page.getByTestId('topbar').getByTestId('btn-play-pause');
    const target=model==='stse-gravity-assist-rendezvous'?10.68:model==='mech-block-conveyor'?4.5:1.2;
    row.run.target=target;
    const before=await clock(page);row.run.before=before.value;row.run.clockUnit=before.unit;
    if(await play.isVisible()&&await play.isEnabled()){
      const label=await play.getAttribute('aria-label');
      if(label!=='暂停')await play.click();
      try{await page.waitForFunction(t=>{const h=document.querySelector('[data-testid="topbar"]');const m=h?.textContent?.match(/t\*\s*=\s*([\d.]+)/)??h?.textContent?.match(/(?:t\s*=|演示时间)\s*([\d.]+)\s*s/i);return m&&Number(m[1])>=t;},target,{timeout:Math.ceil(target*1000)+3500});row.run.status='TARGET_REACHED';}
      catch{row.run.status='TARGET_NOT_REACHED';}
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      row.run.after=(await clock(page)).value;
    }else row.run.status='PLAY_UNAVAILABLE';
    if(supplemental&&row.run.status!=='TARGET_REACHED')row.errors.push('supplemental target clock not reached');
    await capture(page,row,'late');
    const full=page.getByTestId('btn-fullscreen-speech');
    await full.click();
    await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
    await capture(page,row,'fullscreen-late');
    row.status=row.errors.length?'CAPTURED_WITH_ERRORS':'CAPTURED';
  }catch(e){row.status='CAPTURE_FAILED';row.errors.push(String(e));try{await capture(page,row,'failure');}catch{}}
  finally{await context.close();write();console.log('BASELINE_ROW '+JSON.stringify({model,viewport,status:row.status,presets:row.presets.length,run:row.run,errors:row.errors}));}
}
try{
  if(live){
    const res=await fetch(publicOrigin,{signal:AbortSignal.timeout(15000)});
    const html=await res.text();
    const currentEntry=entry(html),frozenEntry=entry(localHtml);
    report.public={url:res.url,status:res.status,htmlSha256:hash(html),entry:currentEntry,frozenEntry,entryNameEqual:currentEntry===frozenEntry};
    if(res.ok&&currentEntry&&frozenEntry){
      const asset=new URL(currentEntry,res.url);const response=await fetch(asset,{signal:AbortSignal.timeout(20000)});
      const frozenFile=path.join(localRoot,'assets',path.basename(frozenEntry));
      report.public.assetStatus=response.status;report.public.assetSha256=hash(Buffer.from(await response.arrayBuffer()));
      report.public.frozenAssetSha256=hash(fs.readFileSync(frozenFile));report.public.entryBytesEqual=response.ok&&report.public.assetSha256===report.public.frozenAssetSha256;
    }
    if(!res.ok)throw Error('public website HTTP '+res.status);
  }else({server,origin:report.origin}=await startDistServer());
  browser=await launchBrowser();report.browser=browser.version();
  for(const model of targets){
    await inspect(model,{width:1920,height:1080},live?publicOrigin:report.origin+'/PhysForge/');
    if(risk.has(model))await inspect(model,{width:3840,height:2160},live?publicOrigin:report.origin+'/PhysForge/');
  }
}catch(e){report.errors.push(String(e));}
finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));write();}
const covered=new Set(report.rows.filter(r=>r.frames.length===3&&r.status==='CAPTURED').map(r=>r.model));
console.log('BASELINE_SUMMARY '+JSON.stringify({shard,expected:targets.length,covered:covered.size,rows:report.rows.length,errors:report.errors,public:report.public??null}));
if(report.errors.length||report.rows.some(r=>r.status!=='CAPTURED')||targets.some(m=>!covered.has(m)))process.exitCode=1;
