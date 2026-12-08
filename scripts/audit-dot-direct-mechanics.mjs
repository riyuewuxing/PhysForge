import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const site=await startDistServer(),browser=await launchBrowser(),out='artifacts/dot-direct-mechanics-web';
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]};
const deg=d=>d*Math.PI/180;
const cases=[
 {model:'mech-dynamic-equilibrium',preset:'dead-knot-triangle',dataset:'equilibrium',param:'baseAngleDeg',target:50,
  start:[-1.48*Math.sin(deg(37)),1.48*Math.cos(deg(37))],end:[-1.48*Math.sin(deg(50)),1.48*Math.cos(deg(50))],layer:'绳杆与几何结构',
  expected:{force1:16.06500093,force2:15.40941335,netResidualN:0}},
 {model:'mech-constrained-velocity',preset:'boat-dock-winch',dataset:'constrained',param:'driveSpeed',target:2,
  start:[1.4309321798,.8944157358],end:[1.2949860117,.9578084750],
  expected:{vAx:-2/Math.cos(deg(25)),ropeLength1M:1.8/Math.sin(deg(25)),projection1:2,geometryResidualM:0}},
 {model:'mech-block-conveyor',preset:'conveyor-inclined-downward-break',dataset:'contact',param:'blockInitialV',target:2,
  start:[-.3791434646,.5031403713],end:[.1000378414,.8642293852],touch:true,
  expected:{vBlock:2,vCarrier:-4,frictionOnBlockN:-.25*2*9.8*Math.cos(deg(37)),accelerationBlock:-.25*9.8*Math.cos(deg(37))-9.8*Math.sin(deg(37))}},
];
const wait=async(p,t)=>await p.waitForFunction(({k,v})=>Math.abs(Number(document.querySelector('[data-testid="param-slider-'+k+'"]')?.value)-v)<1e-6,t);
const settle=async(p,key)=>await p.waitForFunction(k=>{const c=document.querySelector('[data-testid="simulation-canvas"]');return !!c?.dataset[k+'Viewport']&&JSON.parse(c.dataset[k+'Rendered']||'null')?.t===0;},key);
async function screenshot(p,n){const f=n+'.png',bytes=await p.screenshot({path:out+'/'+f});report.images.push({file:f,sha256:createHash('sha256').update(bytes).digest('hex')});}
async function run(c){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',hasTouch:!!c.touch,serviceWorkers:'block'});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))report.errors.push(r.url());});
 try {
  await p.goto(site.origin+'/PhysForge/?model='+c.model);
  await p.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,c.model);
  await p.getByTestId('preset-select').selectOption(c.preset);
  await settle(p,c.dataset);
  const cv=p.getByTestId('simulation-canvas');
  const read=async()=>await cv.evaluate((e,k)=>({v:JSON.parse(e.dataset[k+'Viewport']),d:JSON.parse(e.dataset[k+'Rendered']),r:e.getBoundingClientRect().toJSON()}),c.dataset);
  const before=await read(),{v,r}=before,ppm=.24*Math.min(v.width,v.height)*v.scale;
  const to=([x,y])=>({x:r.x+(.45*v.width+v.offsetX+x*ppm)*r.width/v.width,y:r.y+(.5*v.height+v.offsetY-y*ppm)*r.height/v.height});
  const a=to(c.start),b=to(c.end),inter=i=>({x:a.x+(b.x-a.x)*i/8,y:a.y+(b.y-a.y)*i/8});
  assert.equal(await p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),a),'simulation-canvas','actual handle point blocked');
  if(c.touch){
    const cd=await ctx.newCDPSession(p);
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
    for(let i=1;i<=8;i++)await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[inter(i)]});
    await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else{
    await p.mouse.move(a.x,a.y);await p.waitForFunction(()=>getComputedStyle(document.querySelector('[data-testid="simulation-canvas"]')).cursor==='pointer');
    await p.mouse.down();try{await p.mouse.move(b.x,b.y,{steps:8});}finally{await p.mouse.up();}
  }
  await wait(p,{k:c.param,v:c.target});
  await p.waitForFunction(({key,expected})=>{const d=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key+'Rendered']||'null');return d?.t===0&&Object.entries(expected).every(([k,x])=>Math.abs(d[k]-x)<1e-5);},{key:c.dataset,expected:c.expected});
  const after=await read();
  report.rows.push({model:c.model,preset:c.preset,input:c.touch?'native browser touch':'mouse',param:c.param,target:c.target,from:a,to:b,expected:c.expected,actual:after.d,status:'PASS_SCOPED'});
  await screenshot(p,c.dataset+'-after');
 } catch(e) {
  report.rows.push({model:c.model,preset:c.preset,status:'HOLD',error:String(e.stack??e)});try{await screenshot(p,c.dataset+'-HOLD');}catch{}
 }finally{await ctx.close();}
}
try{for(const c of cases)await run(c);assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'));assert.deepEqual(report.errors,[]);}
finally{fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));await browser.close();await new Promise(r=>site.server.close(r));}
