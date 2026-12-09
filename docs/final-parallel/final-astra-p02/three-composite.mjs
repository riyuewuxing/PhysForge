// Source-impact study for the three genuinely composited P02 visual plugins not covered
// by R19, T02 or the restricted snapshots. Only the three named benign stocks.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {launchBrowser,startDistServer} from '../../../scripts/visual-audit.mjs';
const principal=x=>Math.atan2(Math.sin(x),Math.cos(x));
function acceleration(y, p) {
  const th1 = y[0], th2 = y[1], w1 = y[2], w2 = y[3];
  const d = th1 - th2, sd = Math.sin(d), cd = Math.cos(d), g = 9.8;
  // Euler-Lagrange equations for T=(m1+m2)L1²w1²/2 +
  // m2 L2²w2²/2 + m2 L1 L2 w1 w2 cos(d), V=-(m1+m2)gL1cos(th1)-m2gL2cos(th2).
  // Solve the coupled 2x2 mass matrix rather than reusing the app's explicit acceleration expression.
  const M11 = (p.m1 + p.m2) * p.l1 * p.l1;
  const M12 = p.m2 * p.l1 * p.l2 * cd;
  const M22 = p.m2 * p.l2 * p.l2;
  const rhs1 = -p.m2 * p.l1 * p.l2 * sd * w2 * w2
    - (p.m1 + p.m2) * g * p.l1 * Math.sin(th1);
  const rhs2 = p.m2 * p.l1 * p.l2 * sd * w1 * w1
    - p.m2 * g * p.l2 * Math.sin(th2);
  const det = M11 * M22 - M12 * M12;
  const a1 = (rhs1 * M22 - rhs2 * M12) / det;
  const a2 = (M11 * rhs2 - M12 * rhs1) / det;
  return [w1, w2, a1, a2];
}
const plus = (y, k, factor) => y.map((v, i) => v + k[i] * factor);
function integrateRk4(t, p) {
  assert.ok(Number.isFinite(t) && t >= 0, 'invalid sample time');
  const initial = 135 * Math.PI / 180;
  const y = [initial, initial, 0, 0];
  const n = Math.max(1, Math.ceil(t / 0.0002));
  const h = t / n;
  for (let i = 0; i < n; i++) {
    const k1 = acceleration(y, p);
    const k2 = acceleration(plus(y, k1, h / 2), p);
    const k3 = acceleration(plus(y, k2, h / 2), p);
    const k4 = acceleration(plus(y, k3, h), p);
    for (let j = 0; j < y.length; j++) y[j] += h * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]) / 6;
  }
  return [principal(y[0]), principal(y[1])];
}


const specs=[['B5','builder-custom-ode-lab','harmonic-undamped','odeRendered'],['C02','comp-chaos-normal-coriolis','chaos-double-pendulum','advancedMechanicsRendered'],['X01','exp-mechanics-error-lab','af-over-compensated-a-intercept','mechanicsErrorRendered']];
const out='artifacts/p02-composite',hash=x=>createHash('sha256').update(x).digest('hex'),product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();assert.equal(product,process.env.PF_PRODUCT_SHA);const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];assert.ok(entry);
const report={product,source:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,entry,manifest:'39784e6c27d38a479dab227919f659053ca983e44826bd6781d24e6c59590cab',scope:'One named source-risk stock per composite model at 1733x864. Real paint/boxes, local controls and independent science; other stocks/sizes/themes remain their older separate evidence.',rows:[],status:'HOLD'};
const near=(x,y,e=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=e,x+' not near '+y);const ready=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
function collectInk(id){const frames=new WeakMap();window.__p02Frame=frames;const proto=CanvasRenderingContext2D.prototype,paint=proto.fillRect,clear=proto.clearRect,write=proto.fillText;
function reset(ctx,x,y,w,h){const c=ctx.canvas,t=ctx.getTransform();if(Math.abs(x)<.1&&Math.abs(y)<.1&&w*t.a>=c.width-2&&h*t.d>=c.height-2&&Math.abs(t.e)<1&&Math.abs(t.f)<1)frames.set(c,[]);}
proto.fillRect=function(x,y,w,h){reset(this,x,y,w,h);return paint.apply(this,arguments);};proto.clearRect=function(x,y,w,h){reset(this,x,y,w,h);return clear.apply(this,arguments);};proto.fillText=function(text,x,y,maxWidth){const c=this.canvas,fr=frames.get(c),s=String(text),f=this.font;
const role=id==='B5'?(/^bold [0-9.]+px sans-serif$/.test(f)&&s==='初始相点'?'host':/ui-monospace/.test(f)?'tick':/system-ui/.test(f)&&/^(?:x \(m\)|v \(m\/s\))( · 独立刻度)?$/.test(s)?'axis':null):id==='X01'?(/^(?:bold )?[0-9.]+px ui-sans-serif, system-ui$/.test(f)?'model':/^bold [0-9.]+px sans-serif$/.test(f)&&s.startsWith('零点 ')?'host':null):(/^500 [0-9.]+px system-ui, sans-serif$/.test(f)?'model':/^bold [0-9.]+px sans-serif$/.test(f)&&/^θ[₁₂]=/.test(s)?'host':null);
if(fr&&role){const m=this.measureText(s),t=this.getTransform(),r=c.getBoundingClientRect(),sx=r.width/c.width,sy=r.height/c.height,compr=maxWidth&&m.width>maxWidth?maxWidth/m.width:1;const pts=[[x-m.actualBoundingBoxLeft*compr,y-m.actualBoundingBoxAscent],[x+m.actualBoundingBoxRight*compr,y-m.actualBoundingBoxAscent],[x-m.actualBoundingBoxLeft*compr,y+m.actualBoundingBoxDescent],[x+m.actualBoundingBoxRight*compr,y+m.actualBoundingBoxDescent]].map(([a,b])=>[(t.a*a+t.c*b+t.e)*sx,(t.b*a+t.d*b+t.f)*sy]);const box=[Math.min(...pts.map(a=>a[0])),Math.min(...pts.map(a=>a[1])),Math.max(...pts.map(a=>a[0])),Math.max(...pts.map(a=>a[1]))];fr.push({s,role,font:f,box});}return write.apply(this,arguments);};}
let sv,br;async function one([id,model,stock,key],host){const file=host==='file',cv=file?'sf-canvas':'simulation-canvas',r={id,model,stock,host,status:'HOLD',external:[],errors:[],images:[],paint:[]};report.rows.push(r);
const ctx=await br.newContext({viewport:{width:1733,height:864},deviceScaleFactor:1,offline:file,serviceWorkers:'block',locale:'zh-CN'}),p=await ctx.newPage();p.setDefaultTimeout(7800);const canvas=p.getByTestId(cv),state=()=>canvas.evaluate((e,k)=>JSON.parse(e.dataset[k]),key);
async function capture(label,check=true){await ready(p);const x=await canvas.evaluate(e=>{const b=e.getBoundingClientRect();return {size:[b.width,b.height],labels:window.__p02Frame.get(e)??[]};});const [w,h]=x.size,labels=x.labels;
const overlap=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1;const edge=[],pairs=[];for(let i=0;i<labels.length;i++){const v=labels[i],b=v.box;if(b[0]<-1||b[1]<-1||b[2]>w+1||b[3]>h+1)edge.push(v.s);for(let j=0;j<i;j++){if(overlap(labels[j].box,b))pairs.push([labels[j].s,v.s]);}}
const item={label,size:x.size,labels,edge,pairs};r.paint.push(item);const image=await p.screenshot({animations:'disabled'}),name=id+'-'+host+'-'+label+'.png';fs.writeFileSync(path.join(out,name),image);r.images.push({file:name,bytes:image.length,sha256:hash(image)});if(check){assert.ok(labels.length>=(id==='X01'?20:id==='B5'?6:3),'real model glyphs absent: '+labels.length);if(id==='B5')assert.ok(labels.filter(l=>l.role==='axis').length>=2);if(id==='X01')assert.equal(labels.filter(l=>/^x[0-6]=/.test(l.s)).length,7);assert.deepEqual(edge,[],'edge clipping');assert.deepEqual(pairs,[],'actual ink-box collision');}}
async function pointer(x0,y0,x1,y1){assert.ok(await p.evaluate(({cv,x0,y0})=>document.elementFromPoint(x0,y0)===document.querySelector('[data-testid="'+cv+'"]'),{cv,x0,y0}),'actual handle is covered');await p.mouse.move(x0,y0);await p.mouse.down();await p.mouse.move(x1,y1,{steps:12});await p.mouse.up();await ready(p);}
async function runFor(){const b=p.getByTestId(file?'sf-play-pause':'btn-play-pause');await b.click();await p.waitForFunction(({cv,key})=>JSON.parse(document.querySelector('[data-testid="'+cv+'"]').dataset[key]).t>.17,{cv,key},{timeout:9000});await b.click();await ready(p);const s=await state();const sa=s.t;await p.waitForTimeout(80);assert.equal((await state()).t,sa,'real pause unstable');return s;}
try{await ctx.route('**/*',rt=>{const u=new URL(rt.request().url());if(['http:','https:'].includes(u.protocol)&&(file||u.origin!==sv.origin)){r.external.push(u.origin);return rt.abort();}return rt.continue();});p.on('pageerror',e=>r.errors.push(e.message));await ctx.addInitScript(collectInk,id);const html=path.resolve(out,stock+'.html');if(file){r.html={bytes:fs.statSync(html).size,sha256:hash(fs.readFileSync(html))};assert.ok(r.html.bytes<=2500000);}
await p.goto(file?pathToFileURL(html).href:sv.origin+'/PhysForge/?model='+model+'&preset='+stock,{waitUntil:'load'});await canvas.waitFor({state:'visible'});if(!file){const a=p.getByTestId('preset-select');await a.waitFor({state:'attached'});assert.equal(await a.inputValue(),stock);assert.ok((await p.locator('script[src]').evaluateAll(es=>es.map(e=>new URL(e.src).pathname))).includes(entry));}else{assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);const chosen=p.getByTestId('sf-preset-list').locator('button[aria-pressed="true"]');if(await chosen.count())assert.equal(await chosen.getAttribute('data-preset-id'),stock);}
const s=await state();assert.equal(s.t,0);await capture('stock');const rr=await canvas.boundingBox();
if(id==='B5'){const v=await canvas.evaluate(e=>JSON.parse(e.dataset.odeView)),ppm=.24*Math.min(v.width,v.height)*v.scale;const proj=(x,y)=>[rr.x+(.45*v.width+v.offsetX+x*ppm)*rr.width/v.width,rr.y+(.5*v.height+v.offsetY-y/v.ordinateScale*ppm)*rr.height/v.height];near(s.x,1.5);near(s.v,0);await pointer(...proj(1.5,0),...proj(1.2,.4));const re=await state();near(re.x,1.2);near(re.v,.4);r.edited={x:re.x,v:re.v};await p.mouse.move(2,2);await capture('drag');const dyn=await runFor(),xt=1.2*Math.cos(4*dyn.t)+.1*Math.sin(4*dyn.t),vt=-4.8*Math.sin(4*dyn.t)+.4*Math.cos(4*dyn.t);near(dyn.x,xt,3e-5);near(dyn.v,vt,4e-5);r.analytical={t:dyn.t,x:dyn.x,v:dyn.v,expectedX:xt,expectedV:vt};await capture('paused');}
if(id==='C02'){assert.equal(s.mode,'double-pendulum');const owner=p.getByTestId('direct-scalar-pendulum-masses');await owner.click();const inp=p.getByTestId('direct-scalar-value-m1Kg');await inp.fill('1.5');await inp.locator('xpath=..').getByRole('button',{name:'应用'}).click();await ready(p);const a=await state();near(a.params.m1Kg,1.5);assert.equal(a.params.m2Kg,1);const check=x=>{near(Math.hypot(x.bobs[0].x,x.bobs[0].y),1);near(Math.hypot(x.bobs[1].x-x.bobs[0].x,x.bobs[1].y-x.bobs[0].y),1);};check(a);r.massAndLengths=[a.params.m1Kg,a.params.m2Kg,a.params.l1M,a.params.l2M];await p.mouse.move(2,2);await capture('mass');const dyn=await runFor();check(dyn);const want=integrateRk4(dyn.t,{m1:1.5,m2:1,l1:1,l2:1});near(dyn.state[0],want[0],.0011);near(dyn.state[1],want[1],.0011);r.analytical={t:dyn.t,bobLengths:[dyn.params.l1M,dyn.params.l2M],angles:dyn.state.slice(0,2),rk4:want};await capture('paused');}
if(id==='X01'){assert.equal(s.scenario,'over-compensated');assert.equal(s.rawDots.length,7);assert.equal(s.curve.length,6);assert.ok(s.curve.every(q=>q.fAppN>0));const n=s.curve.length,m=s.curve.reduce((v,x)=>v+x.fAppN,0)/n,b=s.curve.reduce((v,x)=>v+x.aMeasured,0)/n;const sl=s.curve.reduce((v,x)=>v+(x.fAppN-m)*(x.aMeasured-b),0)/s.curve.reduce((v,x)=>v+(x.fAppN-m)**2,0),intercept=b-sl*m;near(s.fitA,intercept);near(s.analyticA,.558613,5e-6);assert.ok(Math.abs(s.fitA-s.analyticA)>.04);
const a=s.screenBounds,v=await canvas.evaluate(e=>JSON.parse(e.dataset.x01DirectViewport)),ppm=(a[1].x-a[0].x)/3.5,x=rr.x+(a[0].x+(s.zeroX+1.75)*ppm)*rr.width/v.width,y=rr.y+(a[0].y+.14*ppm)*rr.height/v.height;assert.equal(s.offset,0);await pointer(x,y,x+4*s.scale*ppm*rr.width/v.width,y);const now=await state();near(now.offset,4,.21);assert.deepEqual(now.rawDots,s.rawDots);assert.deepEqual(now.curve,s.curve);near(now.fitA,s.fitA);for(let k=0;k<7;k++)near(now.dots[k].reading,s.dots[k].reading-now.offset);r.calibration={rulerChangeCm:now.offset,dots:7,positiveForceObservations:6,olsIntercept:now.fitA,independentOLS:intercept,theoreticalZeroForce:s.analyticA};await p.mouse.move(2,2);await capture('ruler');}
assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);r.status='PASS';
}catch(e){r.error=String(e.stack??e);await capture('failure',false).catch(()=>{});}finally{await ctx.close();}}
try{sv=await startDistServer();br=await launchBrowser();report.browser=br.version();for(const spec of specs)for(const h of ['web','file'])await one(spec,h);if(report.rows.length===6&&report.rows.every(r=>r.status==='PASS'))report.status='PASS_ALL_THREE_COMPOSITE_MODEL_WITNESSES';}finally{if(br)await br.close();if(sv)await new Promise(r=>sv.server.close(r));fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');console.log('P02_TRIPLE '+JSON.stringify({...report,rows:report.rows.map(r=>({...r,paint:r.paint.map(({labels,...p})=>({...p,labels:labels.length}))}))}));if(report.status==='HOLD')process.exitCode=1;}