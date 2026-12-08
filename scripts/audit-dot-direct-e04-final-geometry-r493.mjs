import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const model='em-induction-double-rod',source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const q=[{preset:'single-rod-ideal-cap-constant-force',role:'physical-external-force'},
 {preset:'unequal-double-rod-momentum',role:'independent-second-width'}];
const out=path.resolve('artifacts/dot-direct-e04-final-geometry'),sum=b=>createHash('sha256').update(b).digest('hex');
fs.mkdirSync(out,{recursive:true});
const report={source,model,status:'HOLD',scope:'Real capped low-range force arrow and second rod geometry on the approved ideal classroom stocks. No unrelated mode/replayed first-width case or apparatus testing.',rows:[],exports:[]};
const near=(a,b,k,e=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,k+': '+a+' vs '+b);
const site=await startDistServer(),browser=await launchBrowser();
try{
 for(const spec of q){
  const html=path.join(out,spec.preset+'.html'),ex=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',spec.preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
  assert.ok(!ex.error&&ex.status===0,String(ex.error||ex.stderr||ex.stdout).slice(-2200));
  const b=fs.readFileSync(html);report.exports.push({file:path.basename(html),bytes:b.length,sha256:sum(b)});
  for(const offline of [false,true]){
   const host=offline?'file':'web',id=offline?'sf-canvas':'simulation-canvas',row={host,...spec,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await ctx.newPage();
   p.setDefaultTimeout(10000);p.on('pageerror',e=>row.errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url());});
   const canvas=p.getByTestId(id),read=()=>canvas.evaluate(c=>({s:JSON.parse(c.dataset.inductionRendered||'null'),v:JSON.parse(c.dataset.inductionView||'null'),r:c.getBoundingClientRect().toJSON()}));
   const force=spec.role==='physical-external-force';
   async function snap(tag){const file=[host,spec.role,tag].join('-')+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:sum(b)});}
   try{
    await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model);
    if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);await selectPreset(p,spec.preset,true);}
    await p.waitForFunction(({id,force})=>{const c=document.querySelector('[data-testid="'+id+'"]');const s=JSON.parse(c?.dataset.inductionRendered||'null');return s?.rodMode===(force?'single':'double')&&s.t===0&&Math.abs(s.current-(force?1:2.88))<1e-8&&!!c.dataset.inductionView;},{id,force});
    const base=await read(),{s,v,r}=base,ppm=Math.min(v.width,v.height)*.24*v.scale,rx=x=>x-1.2-Math.max(0,s.x1-1.6);
    const px=(x,y,dx=0,dy=0)=>({x:r.left+(.45*v.width+v.offsetX+x*ppm+dx)*r.width/v.width,y:r.top+(.5*v.height+v.offsetY-y*ppm+dy)*r.height/v.height});
    const before=force?px(rx(s.x1),0,96,37):px(rx(s.x2),.3);
    const target=force?px(rx(s.x1),0,120,37):px(rx(s.x2),.4);
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),before),id,'actual physical geometry input is unobscured');
    await p.evaluate(()=>{window.__e04roles=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>window.__e04roles.push({type,trust:e.isTrusted,id:e.target?.getAttribute?.('data-testid'),pid:e.pointerId}),true);});
    await p.mouse.move(before.x,before.y);await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id);
    await snap('true-handle');
    await p.mouse.down();try{await p.mouse.move(target.x,target.y,{steps:8})}finally{await p.mouse.up();}
    await p.waitForFunction(({id,force})=>{const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.inductionRendered||'null');return d?.t===0&&Math.abs((force?d.current:d.railWidth2)-(force?1.25:.8))<1e-8;},{id,force});
    const edit=await read();
    for(const k of ['x1','x2','v1','v2','railWidth','magneticB','t'])near(edit.s[k],s[k],k+' unchanged');
    if(force)near(edit.s.current,.25*2*5/(1+.25*4),'ideal effective inertia maps 5 N to initial current');
    else near(edit.s.current,2.88,'second width preserves initial emf when rod 2 is still');
    row.native=await p.evaluate(()=>window.__e04roles);const down=row.native.find(a=>a.type==='pointerdown'&&a.trust&&a.id===id);assert.ok(down);
    for(const type of ['pointermove','pointerup','gotpointercapture','lostpointercapture'])assert.ok(row.native.some(a=>a.type===type&&a.trust&&a.pid===down.pid),type+' matches actual captured input');
    row.before=base.s;row.edited=edit.s;row.point=before;
    await snap('native-edited-input');assert.deepEqual(row.errors,[]);row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await snap('hold')}catch{}}
   finally{await ctx.close();}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
 await browser.close();await new Promise(r=>site.server.close(r));if(report.status==='HOLD'){console.log(JSON.stringify(report.rows.map(r=>[r.host,r.role,r.error])));process.exitCode=1;}
}
