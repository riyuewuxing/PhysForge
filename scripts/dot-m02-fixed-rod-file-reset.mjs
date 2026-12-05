import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const stock='fixed-rod-support-moment';
const out=path.resolve('artifacts/v4-m02-fixed-rod-file-reset');
const source=path.resolve('fixed-rod-r1/12-actual-fixed-rod-stock-file.html');
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const rep={stock,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,
 inheritedNative:{run:47455608168,artifact:15905130294},frames:[],errors:[],network:[],
 scope:'Only the previously sealed file restore. A single explicit UI demo Step is not body movement.'};
fs.mkdirSync(out,{recursive:true});
const put=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(rep,null,2)+'\n');
const exact=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,JSON.stringify({a,b,t}));
const get=(p,id)=>p.getByTestId(id);
const wait=(p,t,beta,T)=>p.waitForFunction(({t,beta,T})=>{
 const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.equilibriumRendered??'null');
 return s&&Math.abs(s.t-t)<1e-9&&Math.abs(s.angleDeg-beta)<1e-8&&s.force2===T;
},{t,beta,T});
const read=p=>get(p,'sf-canvas').evaluate(e=>{
 const s=JSON.parse(e.dataset.equilibriumRendered??'null');
 const get=id=>document.querySelector('[data-testid="'+id+'"]');
 return {s,clock:get('sf-summary-clock')?.innerText??null,labels:['reactionXN','reactionYN','supportMomentNm'].map(k=>[k,get('sf-equilibrium-'+k)?.innerText]),view:e.dataset.equilibriumView};
});
function check(z,beta,T){
 const b=beta*Math.PI/180,a=Math.PI/6,rx=T*Math.cos(b),ry=19.6-T*Math.sin(b),m=1.2*(19.6*Math.cos(a)-T*Math.sin(a+b));
 exact(z.s.force2,T);exact(z.s.reactionXN,rx);exact(z.s.reactionYN,ry);exact(z.s.supportMomentNm,m);
 exact(z.s.netResidualN,0,1e-10);exact(z.s.momentResidualNm,0,1e-10);assert.equal(z.s.solutionDefined,1);
}
const shot=async(p,n)=>{const b=await p.screenshot({path:path.join(out,n)});return {name:n,sha256:hash(b),bytes:b.length};};
async function settle(p){await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});}
let browser,page;
try{
 assert.equal(git('diff','--name-only','404c1d119e58e74a2550a3081855269b90756cad','HEAD','--','apps','packages','simulations'),'','no product change');
 const raw=fs.readFileSync(source);rep.exactHTML={sha256:hash(raw),bytes:raw.length};put();
 assert.equal(rep.exactHTML.sha256,'4892d75a9fcfd0b4258ad8cfc5d0cc62467e92e99778237a247a32cd43ded9eb');
 browser=await launchBrowser();rep.browser=browser.version();
 const c=await browser.newContext({offline:true,serviceWorkers:'block',viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN'});
 page=await c.newPage();page.setDefaultTimeout(11000);
 page.on('request',x=>{if(/^https?:/.test(x.url()))rep.network.push(x.url())});
 page.on('pageerror',x=>rep.errors.push(x.message));
 await page.addInitScript(()=>{
  window.__actions=[];
  for(const key of ['pointerdown','click','keydown','change','input'])document.addEventListener(key,e=>{
   const p=e.target.closest?.('button,input,select');
   if(p)window.__actions.push({key,target:p.getAttribute('data-testid')??p.innerText,trusted:e.isTrusted,value:p.value,press:e.key??null});
  },true);
 });
 await page.goto(pathToFileURL(source).href,{waitUntil:'load'});await wait(page,0,60,8);await settle(page);
 const start=await read(page);check(start,60,8);rep.frames.push({name:'actual-file-at-open',...start});
 if(!(await get(page,'sf-parameter-panel').isVisible()))await get(page,'sf-toggle-parameters').click();
 const ls=get(page,'sf-preset-list');
 rep.actualPresetButtons=await ls.locator('button').evaluateAll(a=>a.map(x=>({short:x.innerText,title:x.querySelector('[title]')?.title})));
 const option=ls.locator('button').filter({has:page.locator('[title="6. 定杆：任意方向支承力与力矩"]')});
 assert.equal(await option.count(),1,'exact actual stock button');
 const pull=get(page,'sf-param-pullForceN');
 assert.equal(await pull.inputValue(),'8');put();
 await pull.press('ArrowRight');await wait(page,0,60,8.5);await settle(page);
 const edited=await read(page);check(edited,60,8.5);rep.frames.push({name:'actual-held-input-8.5',...edited});
 await option.click();await wait(page,0,60,8);await settle(page);
 const recalled=await read(page);assert.deepEqual(recalled.s,start.s);rep.frames.push({name:'genuine-restore-stock',...recalled});put();
 const t=1/60,beta=60+90*Math.sin(.9*t);
 await page.getByRole('button',{name:'单步',exact:true}).click();
 await wait(page,t,beta,8);await settle(page);
 const step=await read(page);check(step,beta,8);rep.frames.push({name:'actual-file-demo-step-not-motion',...step});
 await page.getByRole('button',{name:'复位',exact:true}).click();
 await wait(page,0,60,8);await settle(page);
 const end=await read(page);assert.deepEqual(end.s,start.s);rep.frames.push({name:'actual-file-reset-exact',...end});
 rep.photo=await shot(page,'01-actual-same-file-stock-reset.png');
 assert.deepEqual(rep.network,[]);assert.deepEqual(rep.errors,[]);assert.equal(new URL(page.url()).protocol,'file:');
 rep.status='REAL_SAME_FILE_RESELECT_AND_RESET_RECORDED';
}catch(e){rep.error=String(e.stack??e);rep.status='PARTIAL_OR_RED';if(page)rep.partial=await shot(page,'red-first-stop.png').catch(()=>null);}
finally{
 rep.input=await page?.evaluate(()=>window.__actions).catch(()=>[]);
 put();console.log(JSON.stringify({status:rep.status,frames:rep.frames.length,network:rep.network,error:rep.error}));
 await browser?.close();
 if(rep.error)process.exitCode=1;
}
