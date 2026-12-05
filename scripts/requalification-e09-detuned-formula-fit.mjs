import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-detuned-driven';
const out=process.env.PHYSFORGE_FORMULA_OUT, mode=process.env.PHYSFORGE_FORMULA_MODE;
const sum=b=>createHash('sha256').update(b).digest('hex');
const reports={model,preset,mode,fixture:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product:process.env.PHYSFORGE_FORMULA_PRODUCT,run:process.env.GITHUB_RUN_ID,errors:[],network:[],examples:[],red:[],photos:{}};
if(!out||!['file','web'].includes(mode))throw Error('source and intended surface must be explicit');
fs.mkdirSync(out,{recursive:true});
let browser,server,origin,failure;
const isFile=mode==='file';
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function open(p){
 if(isFile){
  const file=path.join(out,model+'.html'),b=fs.readFileSync(file);
  reports.file={sha256:sum(b),bytes:b.length};await p.goto(pathToFileURL(file).href);assert.match(p.url(),/^file:/);
 }else{
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  const pick=p.getByTestId('preset-select');await pick.waitFor();if(await pick.inputValue()!==preset)await pick.selectOption(preset);
  const values=p.getByTestId('btn-toggle-formula-values');if(await values.getAttribute('aria-pressed')!=='true')await values.click();
 }
 await p.waitForFunction(k=>{const s=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.lcRendered??'null');
  return s?.mode==='rlc-ac-resonance'&&s.driveOmega===4&&s.resistanceR===.8&&s.t===0&&s.chargeQ===0&&s.currentI===0;
 },isFile?'sf-canvas':'simulation-canvas');
 await p.waitForFunction(()=>[...document.querySelectorAll('annotation')].some(a=>a.textContent.includes('X_L-X_C=-1.500')&&a.textContent.includes('\\varphi=-1.081')));
 await settle(p);
 const target=await p.evaluateHandle(()=>[...document.querySelectorAll('annotation')].find(a=>a.textContent.includes('X_L-X_C=-1.500')&&a.textContent.includes('\\varphi=-1.081'))?.closest('.katex')?.parentElement?.closest('.pf-katex-row')??[...document.querySelectorAll('annotation')].find(a=>a.textContent.includes('X_L-X_C=-1.500')&&a.textContent.includes('\\varphi=-1.081'))?.closest('.katex')?.parentElement);
 assert.ok(target.asElement(),'actual formula value row');await target.asElement().scrollIntoViewIfNeeded();await target.dispose();await settle(p);
}
function native(){
 const anno=[...document.querySelectorAll('annotation')].find(a=>a.textContent.includes('X_L-X_C=-1.500')&&a.textContent.includes('\\varphi=-1.081'));
 const k=anno?.closest('.katex'),html=k?.querySelector('.katex-html'),row=k?.closest('.pf-katex-row')??k?.parentElement;
 if(!html||!row)throw Error('no genuinely rendered KaTeX');
 const rect=e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height};};
 const runs=[];const it=document.createTreeWalker(html,NodeFilter.SHOW_TEXT);
 for(let leaf=it.nextNode();leaf;leaf=it.nextNode()){
  const s=leaf.textContent;if(!s.trim())continue;
  const range=document.createRange();range.selectNodeContents(leaf);
  const bb=range.getBoundingClientRect();if(bb.width>0&&bb.height>0)runs.push({s,left:bb.left,right:bb.right,top:bb.top,bottom:bb.bottom});
 }
 const clips=[];for(let par=row;par&&par!==document.body;par=par.parentElement){
  const sty=getComputedStyle(par);if(/^(auto|scroll|hidden|clip)$/.test(sty.overflowX)&&par.clientWidth>0){
   const b=rect(par);clips.push({tag:par.tagName,id:par.dataset.testid??null,x:sty.overflowX,left:b.left+par.clientLeft,right:b.left+par.clientLeft+par.clientWidth});
  }
 }
 clips.push({tag:'viewport',left:0,right:innerWidth});
 const limit={left:Math.max(...clips.map(x=>x.left)),right:Math.min(...clips.map(x=>x.right))};
 const red=runs.filter(x=>x.left<limit.left+.25||x.right>limit.right-.25);
 let rad=runs.find(r=>r.s.includes('rad'))??null;
 if(!rad){const i=runs.findIndex((_,i)=>runs.slice(i,i+3).map(x=>x.s).join('')==='rad');if(i!==-1){
  const t=runs.slice(i,i+3);rad={s:'rad',left:Math.min(...t.map(z=>z.left)),right:Math.max(...t.map(z=>z.right)),top:Math.min(...t.map(z=>z.top)),bottom:Math.max(...t.map(z=>z.bottom))};
 }}
 const rightPanel=document.querySelector('[data-testid=right-control-panel]');
 return {tex:anno.textContent,text:html.textContent,client:row.clientWidth,scroll:row.scrollWidth,row:rect(row),panel:rightPanel?rect(rightPanel):null,limit,red,rad,
  glyphs:runs,clips,actual:[...document.querySelectorAll('annotation')].map(x=>x.textContent).find(x=>x.startsWith('i=0.000')&&x.includes('q=0.000'))??null};
}
async function inspect(width,height){
 const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',offline:isFile,serviceWorkers:'block'});
 const p=await c.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>reports.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(isFile||!r.url().startsWith(origin+'/')))reports.network.push(r.url());});
 try{
  await open(p);
  const d=await p.evaluate(native),photo=mode+'-'+width+'-three-actual-reference-lines.png';
  const original=await p.screenshot({path:path.join(out,photo),animations:'allow'});
  reports.photos[photo]={sha256:sum(original),bytes:original.length,width,height};
  reports.examples.push({width,height,frame:photo,...d});
  const rows=d.tex.split('\\\\');
  assert.equal(rows.length,3);
  assert.match(rows[0],/X_L-X_C=-1\.500.*\\Omega$/);assert.equal(rows[1],'\\varphi=-1.081\\,\\mathrm{rad}');assert.match(rows[2],/\|Z\|=1\.700.*I_m=5\.882/);
  assert.ok(d.text.includes('rad')&&d.actual&&d.glyphs.reduce((n,x)=>n+Array.from(x.s).length,0)>=35);
  assert.deepEqual(d.red,[],'all painted text boxes must clear all horizontal overflow boundaries');
  assert.ok(d.client>0&&d.scroll<=d.client+1,'no hidden horizontal continuation on the native card');
  assert.ok(d.rad&&d.rad.right<=d.limit.right-3,'complete actual rad, including its final native glyph, plus right gutter');
 }catch(e){failure??=e;reports.red.push({width,height,error:String(e.stack??e)});}
 finally{await c.close();}
}
try{
 if(!isFile){const start=await startDistServer();server=start.server;origin=start.origin;reports.distIndexSha=sum(fs.readFileSync('apps/web/dist/index.html'));}
 browser=await chromium.launch({headless:true});reports.browser=browser.version();
 if(isFile)await inspect(1280,760);else for(const w of [1024,1280])await inspect(w,w===1024?576:720);
 assert.deepEqual(reports.errors,[]);assert.deepEqual(reports.network,[]);
}catch(e){failure??=e;reports.red.push({outer:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 reports.status=failure?'ACTUAL_RED_PRESERVED':'FULL_NATIVE_GLYPH_BOUNDS_WITNESSED';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(reports,null,2)+'\n');
 if(failure){console.error(failure);process.exitCode=1;}
}
