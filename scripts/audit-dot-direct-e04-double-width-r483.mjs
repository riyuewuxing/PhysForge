import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const model='em-induction-double-rod',preset='unequal-double-rod-momentum',out=path.resolve('artifacts/dot-direct-e04-double-width'),html=path.join(out,preset+'.html');
const h=x=>createHash('sha256').update(x).digest('hex');
const report={source,model,preset,status:'HOLD',scope:'Only native passive horizontal ideal classroom double rods. Checks t=0 width/current coupling and ownership of the real rod, no external-force stock, camera or already verified inertial playback replay.',rows:[]};
fs.mkdirSync(out,{recursive:true});
const near=(a,b,l,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,l+': expected '+b+', got '+a);
const localPoint=(e,x,y)=>{const {r,v}=e,ppm=Math.min(v.width,v.height)*.24*v.scale;
 return {x:r.left+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height};};
async function run(){
 const exportTask=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!exportTask.error&&exportTask.status===0,String(exportTask.error||exportTask.stderr||exportTask.stdout).slice(-2200));
 const bytes=fs.readFileSync(html);
 report.html={file:path.basename(html),bytes:bytes.length,sha256:h(bytes)};assert.ok(bytes.length<=2500000);
 const browser=await launchBrowser(),site=await startDistServer();
 try{
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,offline,locale:'zh-CN',serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(11000);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const cv=p.getByTestId(id),read=()=>cv.evaluate(c=>({r:c.getBoundingClientRect().toJSON(),v:JSON.parse(c.dataset.inductionView),s:JSON.parse(c.dataset.inductionRendered)}));
   async function pic(tag){const file=host+'-'+tag+'.png',data=await p.screenshot({path:path.join(out,file)});row.images.push({file,sha256:h(data),bytes:data.length});}
   const waitWidth=(w,w2)=>p.waitForFunction(({id,w,w2})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.inductionRendered||'null');return d?.rodMode==='double'&&d.t===0&&Math.abs(d.railWidth-w)<1e-9&&Math.abs(d.railWidth2-w2)<1e-9;},{id,w,w2});
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,preset,true);}
    await waitWidth(1.2,.6);const before=await read();
    near(before.s.current,2.88,'independent authored signed current');
    near(before.s.v1,4,'initial first rod speed');near(before.s.v2,0,'initial second rod speed');
    const displayX=x=>x-1.2-Math.max(0,before.s.x1-1.6);
    const a=localPoint(before,displayX(before.s.x1),.6),b=localPoint(before,displayX(before.s.x1),.7);
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),a),id,'actual rail endpoint not overlapped');
    await p.evaluate(()=>{window.__inductionDoubleWidth=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>{window.__inductionDoubleWidth.push({type,trust:e.isTrusted,pid:e.pointerId,id:e.target?.getAttribute?.('data-testid')});},true);});
    await p.mouse.move(a.x,a.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
    await pic('actual-visible-initial-rod');
    await p.mouse.down();try{await p.mouse.move(b.x,b.y,{steps:6})}finally{await p.mouse.up();}
    await waitWidth(1.4,.6);const after=await read();
    for(const k of ['x1','x2','v1','v2','t','magneticB'])near(after.s[k],before.s[k],'width alone leaves '+k+' invariant');
    // R=1.5+0.5+0.5 Ω, B=1.5 T, v1=4 m/s, v2=0.
    const oracle=1.5*(1.4*4-.6*0)/2.5;
    near(after.s.current,oracle,'actual signed initial current after widening rod');
    const trace=await p.evaluate(()=>window.__inductionDoubleWidth||[]);row.native=trace;
    const pointer=trace.find(e=>e.type==='pointerdown'&&e.trust&&e.id===id);assert.ok(pointer);
    for(const type of ['pointermove','pointerup','gotpointercapture','lostpointercapture'])assert.ok(trace.some(e=>e.type===type&&e.trust&&e.pid===pointer.pid),type+' same native captured rod');
    row.initial=before.s;row.edited=after.s;row.independentExpectedA=oracle;
    await pic('edited-width-and-current');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await pic('hold')}catch{}}
   finally{await ctx.close();}
  }
 }finally{await browser.close();await new Promise(r=>site.server.close(r));}
 if(report.rows.length===2&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}
try{await run()}catch(e){report.error=String(e.stack??e);console.error(e);}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.rows.map(r=>[r.host,r.status,r.error])));if(report.status!=='PASS_SCOPED')process.exitCode=1;}
