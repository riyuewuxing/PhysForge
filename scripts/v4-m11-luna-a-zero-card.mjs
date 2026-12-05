import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const ID='zero-angle-equilibrium',NEG='small-angle-pendulum-reference',M='mech-shm-resonance';
const OUT=path.resolve('artifacts/v4-m11-luna-a-zero-card');
const BEFORE=path.resolve('artifacts/m11-zero-before/m11-zero-angle-equilibrium.html');
const AFTER=path.join(OUT,'m11-zero-card-candidate.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const R={status:'STARTED',phase:'preflight',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),preset:ID,
  beforeRun:47412914252,beforeArtifact:15880714479,photos:{},views:{},errors:[],outside:[]};
const near=(a,b,k)=> assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-9,k+': '+JSON.stringify({a,b}));
fs.mkdirSync(OUT,{recursive:true});let browser,last;
const wait=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
async function shot(page,name){
  const b=await page.screenshot({path:path.join(OUT,name),timeout:11000});
  R.photos[name]={sha:sha(b),size:[b.readUInt32BE(16),b.readUInt32BE(20)]};
}
async function open(file,tag){
  const c=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const p=last=await c.newPage();p.setDefaultTimeout(10000);
  p.on('pageerror',e=>R.errors.push([tag,e.message]));
  await p.route(/^https?:/,r=>{R.outside.push([tag,r.request().url()]);return r.abort();});
  await p.addInitScript(()=>{
    const p=CanvasRenderingContext2D.prototype,rr=p.roundRect,ft=p.fillText,arc=p.arc;
    const log=[],inputs=[];
    p.roundRect=function(x,y,w,h,...a){
      if(this.canvas.dataset.testid==='sf-canvas'&&w===238&&h===184){
        const m=this.getTransform(),u=m.transformPoint({x,y}),v=m.transformPoint({x:x+w,y:y+h});
        log.push({kind:'card',l:u.x,t:u.y,r:v.x,b:v.y,scale:Math.hypot(m.a,m.b)});
      }
      return rr.call(this,x,y,w,h,...a);
    };
    p.fillText=function(s,x,y,...a){
      if(this.canvas.dataset.testid==='sf-canvas'&&/^(线性参考圆|A = |X = Lθlin|理想刚性杆)/.test(String(s))){
        const m=this.getTransform(),q=m.transformPoint({x,y}),scale=Math.hypot(m.a,m.b),t=this.measureText(s),font=Number(this.font.match(/([0-9.]+)px/)?.[1]);
        log.push({kind:'text',s:String(s),x:q.x,y:q.y,cssSize:scale*font,
          box:{l:q.x-scale*t.actualBoundingBoxLeft,r:q.x+scale*t.actualBoundingBoxRight,t:q.y-scale*t.actualBoundingBoxAscent,b:q.y+scale*t.actualBoundingBoxDescent}});
      }
      return ft.call(this,s,x,y,...a);
    };
    p.arc=function(x,y,r,...a){
      if(this.canvas.dataset.testid==='sf-canvas'&&this.fillStyle==='#4ade80'&&this.strokeStyle==='#4ade80'){
        const m=this.getTransform(),q=m.transformPoint({x,y});
        log.push({kind:'phaseArc',x:q.x,y:q.y,rCss:r*Math.hypot(m.a,m.b),rLocal:r});
      }
      return arc.call(this,x,y,r,...a);
    };
    document.addEventListener('click',e=>{
      const b=e.target.closest?.('button');if(b?.dataset.presetId)inputs.push(['preset',b.dataset.presetId,null,e.isTrusted]);
    },true);
    document.addEventListener('change',e=>{
      const b=e.target;if(b.dataset?.testid==='sf-param-initialAngleDeg')inputs.push(['range','initialAngleDeg',b.value,e.isTrusted]);
    },true);
    window.__m11Card={log,inputs};
  });
  const url=pathToFileURL(file).href;await p.goto(url,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
  const test=id=>p.getByTestId(id);assert.equal(await test('singlefile-shell').getAttribute('data-model-id'),M);
  if(await test('sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await test('sf-toggle-parameters').click();
  return {p,c,test,stage:test('sf-canvas')};
}
const clear=p=>p.evaluate(()=>{window.__m11Card.log.length=0;});
async function select(x,id){
  await clear(x.p);await x.test('sf-preset-list').locator('button[data-preset-id="'+id+'"]').click();await wait(x.p);
}
async function view(x,key,theta){
  await wait(x.p);
  const t=await x.stage.evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    // Read actual backing bytes, no overlays, no render alterations.
    let durable='';for(let j=0;j<pixels.length;j+=8192)durable+=String.fromCharCode(...pixels.subarray(j,j+8192));
    return {w:c.width,h:c.height,raw:btoa(durable),s:JSON.parse(c.dataset.shmRendered)};
  });
  const actual=await x.p.evaluate(()=>window.__m11Card.log);
  const rec=R.views[key]={s:t.s,w:t.w,h:t.h,rawSha:sha(Buffer.from(t.raw,'base64')),
    card:actual.filter(a=>a.kind==='card').at(-1),
    texts:Object.fromEntries(actual.filter(a=>a.kind==='text').map(a=>[a.s.split(' = ')[0],a])),
    arcs:actual.filter(a=>a.kind==='phaseArc').slice(-3)};
  assert.equal(t.s.initialAngleDeg,theta);near(t.s.t,0,key+' true t0');
  near(t.s.thetaDeg,theta,key+' actual release');near(t.s.referenceCircleRadius,Math.PI*theta/180,key+' actual amplitude');near(t.s.omega,0,key+' release from rest');
  return {...rec,raw:t.raw};
}
function pictureDelta(a,b){
  assert.deepEqual([a.w,a.h],[b.w,b.h]);
  const x=Buffer.from(a.raw,'base64'),y=Buffer.from(b.raw,'base64'),m=3;
  const A=a.card,B=b.card;
  const u={l:Math.min(A.l,B.l)-m,r:Math.max(A.r,B.r)+m,t:Math.min(A.t,B.t)-m,b:Math.max(A.b,B.b)+m};
  let changed=0,outside=0;
  for(let j=0;j<x.length;j+=4)if(x[j]!==y[j]||x[j+1]!==y[j+1]||x[j+2]!==y[j+2]||x[j+3]!==y[j+3]){
    const px=(j/4)%a.w, py=Math.floor((j/4)/a.w);
    changed++;if(px<u.l||px>u.r||py<u.t||py>u.b)outside++;
  }
  return {changed,outside,roi:u};
}
try{
  const h=fs.readFileSync(BEFORE);R.before={sha:sha(h),bytes:h.length};
  assert.deepEqual(R.before,{sha:'7116dd2424d836474ce9659472550d9b4c97b33f33f35b7b9f0fb3ed9faea5ad',bytes:2151285});
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',M,'--preset',ID,'--out',AFTER],{stdio:'inherit',timeout:120000});
  const a=fs.readFileSync(AFTER);R.after={sha:sha(a),bytes:a.length};
  assert.notEqual(R.before.sha,R.after.sha);
  browser=await launchBrowser();R.browser=browser.version();
  R.phase='exact raw preimage and proof-only strict negative, no control replay';
  const prev=await open(BEFORE,'before');
  await select(prev,ID);const before=await view(prev,'before stock',0);
  assert.ok(before.card.r-before.card.l<130&&before.texts['A'].cssSize<7);
  await select(prev,NEG);const neg=await view(prev,'before 2° exact negative',2);
  R.beforeInputs=await prev.p.evaluate(()=>window.__m11Card.inputs);
  await prev.c.close();
  R.phase='native readable near-zero slot while every noncard pixel is unchanged';
  const next=await open(AFTER,'after');
  await select(next,ID);const now=await view(next,'after stock',0);assert.deepEqual(now.s,before.s);
  const d=R.stockPixelDelta=pictureDelta(before,now);
  assert.ok(d.changed>1000);assert.equal(d.outside,0,'no actual pixel outside both card rectangles may change');
  function fontReadability(k){
    near(k.card.r-k.card.l,238,'actual card native CSS width');near(k.card.b-k.card.t,184,'actual card native CSS height');
    near(k.texts['线性参考圆（归一化）'].cssSize,13,'actual title CSS pixels');
    near(k.texts['A'].cssSize,12,'actual A CSS pixels');near(k.texts['X'].cssSize,12,'actual X CSS pixels');
    const rod=k.texts['理想刚性杆 · 无阻尼自由摆'];
    assert.ok(rod&&rod.box.l-k.card.r>=11.99,'minimum real caption ink to card clearance');
    for(const label of Object.values(k.texts).filter(a=>!a.s.startsWith('理想刚性杆'))){
      assert.ok(label.box.l>=k.card.l+8&&label.box.r<k.card.r-8&&label.box.t>=k.card.t+2&&label.box.b<k.card.b-2,'native text ink fits card');
    }
    return rod.box.l-k.card.r;
  }
  R.actualClearanceZero=fontReadability(now);
  assert.ok(now.arcs.length&&now.arcs.every(a=>a.rLocal===4&&Math.abs(a.rCss-4)<1e-9),'zero has only real stationary center point, no ring');
  await shot(next.p,'m11-zero-card-after-native.png');
  R.phase='one genuine degree, same readable card and real reference circle';
  await clear(next.p);await next.test('sf-param-initialAngleDeg').press('ArrowRight');
  const one=await view(next,'after one-degree positive contrast',1);R.actualClearanceOne=fontReadability(one);
  assert.deepEqual(one.card,now.card);
  assert.ok(one.arcs.some(a=>a.rLocal===48&&Math.abs(a.rCss-48)<1e-9),'true circle on positive release only');
  await shot(next.p,'m11-one-degree-card-after-native.png');
  R.phase='strict 2-degree stock actual raw negative control';
  await select(next,NEG);const negative=await view(next,'after 2° exact negative',2);
  assert.deepEqual(negative.s,neg.s);assert.equal(negative.raw,neg.raw);
  assert.deepEqual(negative.card,neg.card);
  R.afterInputs=await next.p.evaluate(()=>window.__m11Card.inputs);
  assert.ok([...R.beforeInputs,...R.afterInputs].every(q=>q[3]===true));
  assert.deepEqual(R.afterInputs.map(q=>q[1]),[ID,'initialAngleDeg',NEG]);
  assert.deepEqual(R.outside,[]);assert.deepEqual(R.errors,[]);
  R.status='ACTUAL_M11_ZERO_CARD_NATIVE_READABILITY_PASS_2DEG_EXACT_NEGATIVE';
  await next.c.close();
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(last)try{await shot(last,'m11-zero-card-first-failure.png');}catch{}
}finally{
  fs.writeFileSync(path.join(OUT,'visual-report.json'),JSON.stringify(R,null,2)+'\n');console.log(R.status,R.failure??'');await browser?.close();
}
