
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer,selectPreset} from '../../../../scripts/visual-audit.mjs';
const source=process.env.GITHUB_SHA,model='mech-collision-recoil';
assert.match(source??'',/^[a-f0-9]{40}$/);
const hosts=[process.env.PF_HOST],inv=JSON.parse(fs.readFileSync('offline/nineteen.json'));
assert.ok(['file','web'].includes(hosts[0])&&inv.product===process.env.PF_PRODUCT);
const allFixtures=[
 {id:'oblique-equal-mass-elastic',mode:'collision-2d-oblique',hosts,m1:2,m2:2},
 {id:'elastic-1d-heavy-hits-light',mode:'collision-1d',hosts,m1:4,m2:1},
 {id:'oblique-miss',mode:'collision-2d-oblique',hosts,m1:2,m2:2},
 {id:'oblique-grazing',mode:'collision-2d-oblique',hosts,m1:2,m2:2}
];
const fixtures=allFixtures;
const out=path.resolve('evidence/g25-restoring-rail-'+hosts[0]);fs.mkdirSync(out,{recursive:true});
const H=b=>createHash('sha256').update(b).digest('hex');
const report={product:inv.product,source,model,scope:'Only ideal classroom rolling/sliding spheres; actual restitution rail (contact coefficient only), fixed initial geometry and basic contact/no-impulse controls. No mixed, real weapon, target design, real device or disallowed modes.',rows:[],exports:[],status:'HOLD'};
const near=(x,y,k,t=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=t,k+': '+x+' vs '+y);
async function panel(p,host,visible){
 if(host==='file'){
  const t=p.getByTestId('sf-toggle-parameters');
  if((await t.getAttribute('aria-expanded'))!==String(visible))await t.click();
  assert.equal(await t.getAttribute('aria-expanded'),String(visible));
 }else if(visible){
  const panel=p.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false)){
   const menu=p.getByTestId('tools-menu');
   if(!await menu.isVisible())await p.getByTestId('btn-tools-menu').click();
   await p.getByTestId('btn-tools-parameter-panel').click();
  }
 }else{
  const close=p.getByTestId('btn-close-parameter-panel');
  if(await close.isVisible().catch(()=>false))await close.click();
  await close.waitFor({state:'hidden'});
 }
}
const dims=async cv=>cv.evaluate(e=>({s:JSON.parse(e.dataset.collisionRendered||'null'),v:JSON.parse(e.dataset.collisionViewport||'null'),r:e.getBoundingClientRect().toJSON()}));
function toCss(w,r,v){
 const ppm=.24*Math.min(v.width,v.height)*v.scale;
 return {x:r.left+(.45*v.width+v.offsetX+w.x*ppm)*r.width/v.width,y:r.top+(.50*v.height+v.offsetY-w.y*ppm)*r.height/v.height};
}
let site,browser;
try{
 site=await startDistServer();browser=await launchBrowser();
 for(const c of fixtures){
  const seed=inv.rows.find(t=>t.key===c.id&&t.model===model);assert.ok(seed);
  const file=seed.file,html=path.resolve('offline',file),raw=fs.readFileSync(html);
  assert.equal(H(raw),seed.sha256);assert.equal(raw.length,seed.bytes);assert.ok(raw.length<=2500000);report.exports.push({file,bytes:raw.length,sha256:H(raw)});
  for(const host of c.hosts){
   const off=host==='file',id=off?'sf-canvas':'simulation-canvas';
   const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,offline:off,serviceWorkers:'block'});
   const p=await ctx.newPage();p.setDefaultTimeout(10000);
   const row={host,preset:c.id,status:'HOLD',images:[],errors:[]};report.rows.push(row);
   p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(off||!r.url().startsWith(site.origin+'/')))row.errors.push(r.url())});
   const cv=p.getByTestId(id), state=async()=>(await dims(cv)).s;
   async function shot(tag){const file=c.id+'-'+host+'-'+tag+'.png',b=await p.screenshot({path:path.join(out,file)});row.images.push({file,bytes:b.length,sha256:H(b)});}
   try{
    await p.goto(off?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model+'&preset='+c.id);
    if(!off){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await p.getByTestId('preset-select').isVisible())await p.getByTestId('rail-btn-parameters').click();assert.equal(await p.getByTestId('preset-select').inputValue(),c.id);}
    else{assert.equal(await p.evaluate(()=>navigator.onLine),false);assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);assert.ok(await p.evaluate(k=>[...document.querySelectorAll('select')].some(q=>q.value===k)||!!document.querySelector('[data-preset-id="'+k+'"][aria-pressed=true]'),c.id));}
    await p.waitForFunction(({id,mode})=>{const q=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.collisionRendered||'null');return q?.mode===mode&&q.t===0;},{id,mode:c.mode});
    await panel(p,host,true);
    const prefix=off?'sf-param-':'param-slider-';
    const radius1=Number(await p.getByTestId(prefix+'radius1').inputValue()),radius2=Number(await p.getByTestId(prefix+'radius2').inputValue());
    if(c.mode==='collision-1d'){near(radius1,.35,'native authored first radius must not snap');near(radius2,.25,'native authored second radius must not snap');}
    near(Number(await p.getByTestId(prefix+'mass1').inputValue()),c.m1,'authored mass1');near(Number(await p.getByTestId(prefix+'mass2').inputValue()),c.m2,'authored mass2');
    near(Number(await p.getByTestId(prefix+'restitutionE').inputValue()),1,'authored contact coefficient source');
    await panel(p,host,false);await p.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
    const {s,v,r}=await dims(cv);row.authored=s;
    const maxX=Math.max(s.x1+radius1,s.x2+radius2,s.xCm)+.52;
    const y=Math.max(s.y1+radius1,s.y2+radius2,s.yCm)+.44;
    const sourcePoint=toCss({x:maxX,y},r,v),target=toCss({x:maxX-.4,y},r,v);
    await p.mouse.move(sourcePoint.x,sourcePoint.y);
    await p.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',id,{timeout:5000});
    assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),sourcePoint),id,'native actual painted restitution input is clear');
    await p.evaluate(()=>{window.__sphereRail=[];for(const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture'])document.addEventListener(type,e=>window.__sphereRail.push({type,trusted:e.isTrusted,id:e.target?.getAttribute('data-testid'),pointerId:e.pointerId}),true)});
    await p.mouse.down();await p.mouse.move(target.x,target.y,{steps:8});await p.mouse.up();
    row.events=await p.evaluate(()=>window.__sphereRail);const down=row.events.find(e=>e.type==='pointerdown'&&e.trusted&&e.id===id);assert.ok(down);
    for(const name of ['pointermove','pointerup'])assert.ok(row.events.some(e=>e.trusted&&e.type===name&&e.pointerId===down.pointerId));
    await panel(p,host,true);
    near(Number(await p.getByTestId(prefix+'restitutionE').inputValue()),.5,'actual scoped model coefficient edit via painted rail');
    const initial=await state();row.edited=initial;
    for(const k of ['x1','x2','y1','y2','vx1','vx2','t'])near(initial[k],s[k],'contact coefficient never changes initial geometry/time '+k);
    await shot('native-contact-coefficient');
    const play=p.getByTestId(off?'sf-play-pause':'btn-play-pause').first();
    const R=radius1+radius2;
    const b=s.y1-s.y2, a=c.id==='oblique-equal-mass-elastic'?Math.sqrt(R*R-b*b):c.mode==='collision-1d'?R:0;
    const eventRef=(s.x2-s.x1-a)/(s.vx1-s.vx2);
    assert.ok(eventRef>0&&eventRef<5,'bounded exact classroom time only');
    await play.click();
    await p.waitForFunction(({id,t})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.collisionRendered||'null')?.t>=t,{id,t:eventRef+.06},{timeout:14000});
    await play.click();
    const after=await state();row.after=after;assert.ok(after.t<eventRef+.45);
    near(after.px,s.px,'same independent horizontal momentum across actual motion',1e-7);
    if(c.mode==='collision-1d'){
     const M=c.m1+c.m2,P=c.m1*s.vx1+c.m2*s.vx2,closing=s.vx1-s.vx2;
     const u=(P-c.m2*.5*closing)/M,v=(P+c.m1*.5*closing)/M;
     near(after.impactTime,eventRef,'true independent classroom contact time',1e-6);
     near(after.vx1,u,'post-contact sphere 1 velocity');near(after.vx2,v,'post-contact sphere 2 velocity');
     near(after.ek,.5*(c.m1*u*u+c.m2*v*v),'independent after-collision kinetic energy');
     near(after.ek+after.heatLostJ,s.ek,'energy account including loss');
    }else if(c.id==='oblique-equal-mass-elastic'){
     // Normal impulse from tangential continuity and the Newton restitution law,
     // evaluated independently of the rendered post-contact state.
     near(R,.6,'radius sum');near(b,.36,'initial offset');near(a,.48,'horizontal distance at contact');
     const nx=a/R,ny=-b/R,j=1.5*(s.vx1-s.vx2)*nx/(1/c.m1+1/c.m2);
     near(after.impactTime,.53,'independent contact time');near(after.normalImpulse,j,'normal impulse');
     near(after.vx1,4-j*nx/c.m1,'oblique first x');near(after.vy1,-j*ny/c.m1,'oblique first y');
     near(after.vx2,j*nx/c.m2,'oblique second x');near(after.vy2,j*ny/c.m2,'oblique second y');
     near(after.py,0,'vertical momentum');near(after.heatLostJ,.5*(1-.25)*(4*nx)**2/(1/c.m1+1/c.m2),'internal loss');
     near(after.ek+after.heatLostJ,s.ek,'oblique energy balance');
    }else{
     if(c.id==='oblique-miss')assert.ok(Math.abs(s.y1-s.y2)>R&&after.impactTime===undefined,'miss cannot be reported as a contact');
     else near(Math.abs(s.y1-s.y2),R,'exact geometric graze');
     if(after.normalImpulse!==undefined)near(after.normalImpulse,0,'no impulse at ideal tangency');
     near(after.vx1,s.vx1,'no resolved collision impulse for fixed geometry');near(after.vx2,s.vx2,'no exchange on second sphere');near(after.ek,s.ek,'no fictitious energy loss');
     near(after.x1,s.x1+s.vx1*after.t,'true independent straight classroom motion',1e-6);
    }
    assert.deepEqual(row.errors,[]);
    await shot('actual-scoped-outcome');row.status='PASS_SCOPED';
   }catch(e){row.error=String(e.stack??e);try{await shot('hold')}catch{}}
   finally{await ctx.close()}
  }
 }
 if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS_SCOPED'))report.status='PASS_SCOPED';
}catch(e){report.error=String(e.stack??e)}
finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(browser)await browser.close();if(site)await new Promise(r=>site.server.close(r))}
console.log(JSON.stringify({status:report.status,rows:report.rows.map(r=>[r.preset,r.host,r.status,r.error]),error:report.error}));
if(report.status!=='PASS_SCOPED')process.exitCode=1;
