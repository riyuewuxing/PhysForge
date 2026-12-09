/** E02 static classroom-only narrow visual + switch-to-probe composition. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const base = '7c15d83a0d898798d590fa0aa914c2d84d22672d';
const source = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim();
assert.equal(source, process.env.GITHUB_SHA ?? source);
const dir = 'artifacts/e02-compact-switch-probe';
const stock = 'closed-switch-const-u', model = 'em-capacitor-millikan';
const file = path.resolve(process.env.E02_FILE ?? 'artifacts/e02-compact-file/e02.html');
const modeOrder = ['open-const-q', 'closed-const-u'];
const EPS0 = 8.8541878128e-12;
const sha = b => createHash('sha256').update(b).digest('hex');
const bytes = fs.readFileSync(file);
assert.ok(bytes.length > 0 && bytes.length <= 2500000, 'target-only File fixture raw cap');
const report = { base, source, scope: 'Exact classroom stock at t=0: 390×844 real Web + disconnected File. Compact oil-disabled visibility; native closed→open→closed/probe composition only. No oil/process motion or device acceptance.', file: { path:path.basename(file), bytes:bytes.length, sha256:sha(bytes) }, rows:[], errors:[] };
fs.mkdirSync(dir, {recursive:true});
const settle = page => page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const snap = c => c.evaluate(e=>({ state:JSON.parse(e.dataset.capacitorRendered ?? 'null'), view:JSON.parse(e.dataset.capacitorView ?? 'null'), rect:e.getBoundingClientRect().toJSON() }));
const close = (a,b,m) => assert.ok(Number.isFinite(a) && Math.abs(a-b) <= 1e-8*Math.max(1,Math.abs(b)), m+': '+a+' versus '+b);
function oracle(s, f, mode) {
  assert.equal(s.t,0); assert.equal(s.groundMode,'bottom'); assert.equal(s.oilDropEnabled,false);
  assert.equal(s.switchMode,mode); close(s.distanceMm,16,'authored d');close(s.areaRatioS,.85,'authored area');close(s.dielectricEr,2.5,'authored εr');
  const d=.016, c=EPS0*2.5*.04*.85/d, q0=EPS0*.04*200/.020;
  const q=mode==='open-const-q'?q0:c*200, u=q/c;
  const out={capacitancePF:c*1e12,chargeNC:q*1e9,voltageV:u,fieldEy:-u/d,phiBottomV:0,phiTopV:u,phiPV:u*f,storedEnergyUJ:.5*c*u*u*1e6};
  for(const [key,value] of Object.entries(out))close(s[key],value,key);
  if(mode==='open-const-q')close(s.referenceChargeNC,q0*1e9,'authored reference charge');
  return out;
}
const nearView = v => [v.width,v.height,v.scale,v.offsetX,v.offsetY];
const caps = ['capacitor-dielectric','capacitor-source-u0'];
function beginInstrument(){
  const ids=['simulation-canvas','sf-canvas'];
  window.__e02={boxes:[], gen:0, input:[]};
  const proto=CanvasRenderingContext2D.prototype;
  const check=c=>ids.includes(c.canvas?.dataset.testid);
  for(const name of ['fillRect','clearRect']){
    const native=proto[name];
    proto[name]=function(x,y,w,h){
      const t=this.getTransform(),c=this.canvas;
      if(check(this)&&x===0&&y===0&&t.b===0&&t.c===0&&Math.abs(t.e)<1&&Math.abs(t.f)<1&&w*t.a>=c.width-1&&h*t.d>=c.height-1){
        window.__e02.gen++;window.__e02.boxes.length=0;
      }
      return native.call(this,x,y,w,h);
    };
  }
  const tx=proto.fillText;
  proto.fillText=function(text,x,y,...rest){
    if(check(this)){
      const c=this.canvas,r=c.getBoundingClientRect(),m=this.getTransform(),tm=this.measureText(String(text));
      if(m.b===0&&m.c===0&&m.a>0&&m.d>0){
        const sx=r.width/c.width,sy=r.height/c.height;
        // Keep local pixel bounds, so later scrolling in the offline document doesn't make recorded screen coordinates stale.
        const xx=q=>(m.a*q+m.e)*sx,yy=q=>(m.d*q+m.f)*sy;
        window.__e02.boxes.push({text:String(text),l:xx(x-tm.actualBoundingBoxLeft),r:xx(x+tm.actualBoundingBoxRight),t:yy(y-tm.actualBoundingBoxAscent),b:yy(y+tm.actualBoundingBoxDescent)});
      }
    }
    return tx.call(this,text,x,y,...rest);
  };
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
    document.addEventListener(name,e=>{if(ids.includes(e.target?.dataset?.testid))window.__e02.input.push({name,trusted:e.isTrusted,type:e.pointerType,x:e.clientX,y:e.clientY});},true);
}
async function showPanel(page,host,show){
  if(host==='file'){
    const a=page.getByTestId('sf-toggle-parameters'), p=page.getByTestId('sf-parameter-panel');
    if((await p.getAttribute('hidden')===null)!==show)await a.click();
    await p.waitFor({state:show?'visible':'hidden'});
  }else{
    const p=page.getByTestId('right-control-panel');
    if((await p.isVisible())!==show){
      const control=page.getByTestId(show?'btn-tools-parameter-panel':'btn-close-parameter-panel');
      if(show&&!await control.isVisible())await page.getByTestId('btn-tools-menu').click();
      await control.click();
    }
    await p.waitFor({state:show?'visible':'hidden'});
  }
}
async function selectSwitch(page,host,c,target){
  await showPanel(page,host,true);
  let native=page.locator('#param-switchMode');
  if(host==='file'){
    const all=page.locator('select'), matches=[];
    for(let i=0;i<await all.count();i++){
      const sel=all.nth(i), values=await sel.locator('option').evaluateAll(opts=>opts.map(o=>o.value));
      if(JSON.stringify(values)===JSON.stringify(modeOrder))matches.push(sel);
    }
    assert.equal(matches.length,1,'exact native File switch');
    [native]=matches;
  }
  await native.scrollIntoViewIfNeeded();
  const from=await native.inputValue();
  assert.ok(modeOrder.includes(from)&&from!==target);
  await native.evaluate(el=>el.addEventListener('change',e=>window.__e02.switchEvent={trusted:e.isTrusted,value:el.value},{once:true}));
  await native.press(modeOrder.indexOf(target)<modeOrder.indexOf(from)?'ArrowUp':'ArrowDown');
  await page.waitForFunction(({id,target})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorRendered??'null')?.switchMode===target,
    {id:host==='file'?'sf-canvas':'simulation-canvas',target});
  const ev=await page.evaluate(()=>window.__e02.switchEvent);
  assert.deepEqual(ev,{trusted:true,value:target});
  await showPanel(page,host,false);await c.scrollIntoViewIfNeeded();await settle(page);
  return ev;
}
async function capture(page,row,name){
  const file=row.host+'-'+name+'.png', b=await page.screenshot({path:path.join(dir,file),animations:'disabled'});
  row.images.push({file,bytes:b.length,sha256:sha(b)});
}
async function overlap(c, b){
  return c.evaluate((el,b)=>{
    const r=el.getBoundingClientRect();
    const {boxes,gen}=window.__e02;
    const texts=boxes.map(q=>({text:q.text,l:q.l+r.x,r:q.r+r.x,t:q.t+r.y,b:q.b+r.y}));
    const science=texts.filter(q=>/^(上板|下板|正对|● P|Eᵧ|静电计|参考 Q|电源 U|-?\d+ V$)/.test(q.text));
    if(gen<1||science.length<6)throw Error('Missing current-frame scientific text '+JSON.stringify({gen,science,texts}));
    if(!b)return {science, touches:[], strong:0};
    const l=Math.max(0,Math.floor((b.x-r.x)*el.width/r.width)),rr=Math.min(el.width,Math.ceil((b.x+b.width-r.x)*el.width/r.width));
    const t=Math.max(0,Math.floor((b.y-r.y)*el.height/r.height)),bb=Math.min(el.height,Math.ceil((b.y+b.height-r.y)*el.height/r.height));
    let strong=0;
    if(rr>l&&bb>t){
      const a=el.getContext('2d').getImageData(l,t,rr-l,bb-t).data;
      for(let i=0;i<a.length;i+=4){const hi=Math.max(a[i],a[i+1],a[i+2]);if(hi>=105 || hi>=65&&hi-Math.min(a[i],a[i+1],a[i+2])>=36)strong++;}
    }
    const touches=science.map(q=>({text:q.text,w:Math.min(q.r,b.x+b.width)-Math.max(q.l,b.x),h:Math.min(q.b,b.y+b.height)-Math.max(q.t,b.y)})).filter(q=>q.w>1&&q.h>1);
    return {science,touches,strong};
  },b);
}
async function compactOwners(page,c,row,mode){
  const checks=[];
  for(const id of caps){
    const owner=page.getByTestId('direct-scalar-'+id);
    const show=await owner.isVisible(); 
    if(id==='capacitor-source-u0'&&mode==='open-const-q'){assert.ok(!show,'historical Uref must never have a live source owner');continue;}
    if(!show){checks.push({id,status:'TRIGGER_NOT_VISIBLE'});continue;}
    const b=await owner.boundingBox();
    const top=await owner.evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e===t||e.contains(t);});
    const check={id,trigger:{rect:b,top,...await overlap(c,b)}};
    checks.push(check);
    if(!top)continue;
    await owner.click();
    const editor=page.locator('[id='+JSON.stringify(await owner.getAttribute('aria-controls'))+']');
    await editor.waitFor({state:'visible'});
    const rect=await editor.boundingBox(), field=editor.locator('input');
    await field.waitFor({state:'visible'});
    const hittable=loc=>loc.evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e===t||e.contains(t);});
    const apply=editor.getByRole('button',{name:'应用',exact:true});
    const label=editor.locator('label');
    check.editor={rect,...await overlap(c,rect),value:await field.inputValue(),fieldHit:await hittable(field),applyHit:await hittable(apply),labelHit:await hittable(label)};
    await capture(page,row,mode+'-'+id+'-open');
    await field.press('Escape');
    await editor.waitFor({state:'hidden'});
  }
  return checks;
}
function coord(s,fx=.5,fy=.5,id='probe-dot'){
  const b=s.view.boxes.find(x=>x.id===id);assert.ok(b,id);
  return {x:s.rect.x+(b.left+fx*(b.right-b.left))*s.rect.width/s.view.width,
    y:s.rect.y+(b.top+fy*(b.bottom-b.top))*s.rect.height/s.view.height};
}
const touch=(cdp,type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{id:8,x:p.x,y:p.y,radiusX:3,radiusY:3,force:1}]:[]});
async function applyProbe(page,c,row,expectedBase){
  const start=await snap(c);oracle(start.state,expectedBase,'open-const-q');
  const o=coord(start), top=coord(start,.5,1,'top-plate').y-2*start.rect.height/start.view.height,
    bottom=coord(start,.5,0,'bottom-plate').y+2*start.rect.height/start.view.height;
  const end={x:o.x,y:bottom-.8*(bottom-top)};
  assert.ok(bottom-top>30 && o.y-end.y>9,'real compact drag displacement');
  const initialHit=await c.evaluate((el,p)=>document.elementFromPoint(p.x,p.y)===el,o);
  if(!initialHit)return {status:'NATIVE_HIT_HOLD',start:o,end};
  const cdp=await page.context().newCDPSession(page);
  // Adjacent live owners are present. Cancel before any motion, then make an independent real probe gesture.
  await touch(cdp,'touchStart',o);await touch(cdp,'touchCancel');
  await settle(page);
  assert.deepEqual((await snap(c)).state,start.state,'pre-movement cancel cannot change any parameter');
  await touch(cdp,'touchStart',o);
  await touch(cdp,'touchMove',end);
  await touch(cdp,'touchEnd');
  await settle(page);
  const edited=await snap(c);
  oracle(edited.state,.8,'open-const-q');
  assert.deepEqual(nearView(edited.view),nearView(start.view),'probe is observation only');
  const observed=await page.evaluate(()=>window.__e02.input);
  for(const name of ['pointerdown','pointercancel','pointermove','pointerup'])
    assert.ok(observed.some(e=>e.name===name&&e.trusted&&e.type==='touch'),'trusted '+name);
  await capture(page,row,'open-after-choice-and-actual-probe');
  return {status:'VERIFIED_NATIVE_OBSERVATION',start:o,end,state:edited.state,events:observed};
}
const site=await startDistServer(),browser=await launchBrowser();
try{
  for(const host of ['web','file']){
    const row={host,images:[]};report.rows.push(row);
    const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,offline:host==='file',locale:'zh-CN',serviceWorkers:'block'});
    try{
      const page=await ctx.newPage();page.setDefaultTimeout(10000);await page.addInitScript(beginInstrument);
      page.on('pageerror',e=>report.errors.push(host+': '+e.message));
      await page.route('**/*',route=>{
        const url=route.request().url();
        if(/^https?:/i.test(url)&&(host==='file'||!url.startsWith(site.origin+'/'))){
          report.errors.push(host+': external '+url);return route.abort();
        }return route.continue();
      });
      await page.goto(host==='file'?pathToFileURL(file).href:site.origin+'/PhysForge/?model='+model+'&preset='+stock,{waitUntil:'domcontentloaded'});
      assert.equal(new URL(page.url()).protocol,host==='file'?'file:':'http:');
      const id=host==='file'?'sf-canvas':'simulation-canvas', c=page.getByTestId(id);
      await page.waitForFunction(id=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.capacitorRendered??'null')?.switchMode==='closed-const-u',id);
      await showPanel(page,host,false);await c.scrollIntoViewIfNeeded();await settle(page);
      assert.deepEqual(page.viewportSize(),{width:390,height:844});
      row.closed=await snap(c);oracle(row.closed.state,.5,'closed-const-u');
      row.initialScience=await overlap(c,null);await capture(page,row,'closed-compact');
      row.closedOwners=await compactOwners(page,c,row,'closed-const-u');
      row.switched=await selectSwitch(page,host,c,'open-const-q');
      row.open=await snap(c);oracle(row.open.state,.5,'open-const-q');
      await capture(page,row,'open-compact');
      row.openOwners=await compactOwners(page,c,row,'open-const-q');
      row.probe=await applyProbe(page,c,row,.5);
      row.reclosed=await selectSwitch(page,host,c,'closed-const-u');
      row.end=await snap(c);
      oracle(row.end.state,row.probe.status==='VERIFIED_NATIVE_OBSERVATION'?.8:.5,'closed-const-u');
      await capture(page,row,'closed-again');
      row.visualHolds=[...row.closedOwners,...row.openOwners].filter(q=>q.status||q.trigger?.touches?.length||q.editor?.touches?.length);
      if(process.env.E02_EXPECT_CLEAR==='true'){
        assert.equal(row.probe.status,'VERIFIED_NATIVE_OBSERVATION');
        for(const box of [...row.closedOwners,...row.openOwners]){
          assert.ok(box.trigger?.top&&box.editor,'all fitted native owners must be independently reachable '+JSON.stringify(box));
          assert.equal(box.trigger.touches.length,0,'no idle owner over science label');
          assert.equal(box.editor.touches.length,0,'no opened editor over science label');
          assert.equal(box.trigger.strong,0,'no idle owner over strong scene ink');
          assert.equal(box.editor.strong,0,'no opened editor over strong scene ink');
          assert.ok(box.editor.fieldHit&&box.editor.applyHit&&box.editor.labelHit,'native label/input/Apply remain fully exposed');
        }
        row.visualResult='COMPACT_SCOPED_CLEAR';
      }
      row.result='SCOPED_DIAGNOSTIC';
    }catch(e){row.error=String(e.stack??e);}finally{await ctx.close();}
  }
}finally{
  report.result=report.rows.length===2&&report.rows.every(r=>r.result==='SCOPED_DIAGNOSTIC')&&!report.errors.length?'SCOPED_DIAGNOSTIC':'TEST_INCOMPLETE';
  fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
  await new Promise(resolve=>site.server.close(resolve));
}
console.log(JSON.stringify({result:report.result,rows:report.rows.map(r=>[r.host,r.result,r.error,r.probe?.status]),errors:report.errors},null,2));
if(report.result!=='SCOPED_DIAGNOSTIC')process.exitCode=1;
