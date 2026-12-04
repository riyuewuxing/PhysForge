import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const ID='turntable-a-dominant',MODEL='mech-conical-turntable';
const OUT=path.resolve('artifacts/v4-m07-luna-a-a-dominant-visual');
const FILE=path.join(OUT,'mech-conical-turntable-dominant-a.html');
const sha=b=>createHash('sha256').update(b).digest('hex');
const R={status:'STARTED',phase:'file build',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),id:ID,
  priorRun:47409623199,priorArtifact:15881627135,priorFileSha:'d7f90d1d1e51594eed0f08496fa1fa90aaee66e159f3ed008eae0c4076cf5f57',
  photos:{},observations:{},outside:[],loads:[],errors:[]};
fs.mkdirSync(OUT,{recursive:true});let b,p;
const near=(x,y,k)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-9,k+': '+JSON.stringify({x,y}));
const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
async function picture(name){
  const bytes=await p.screenshot({path:path.join(OUT,name),timeout:11000});
  R.photos[name]={sha:sha(bytes),size:[bytes.readUInt32BE(16),bytes.readUInt32BE(20)]};
}
try{
  execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset','conical-pendulum-rest','--out',FILE],{stdio:'inherit',timeout:120000});
  const raw=fs.readFileSync(FILE),url=pathToFileURL(FILE).href;R.html={bytes:raw.length,sha:sha(raw)};
  assert.notEqual(R.html.sha,R.priorFileSha);
  b=await launchBrowser();R.browser=b.version();
  const context=await b.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  p=await context.newPage();p.setDefaultTimeout(10000);
  p.on('request',v=>{if(v.url().startsWith('file:'))R.loads.push(v.url());});
  p.on('pageerror',e=>R.errors.push(e.message));await p.route(/^https?:/,r=>{R.outside.push(r.request().url());return r.abort();});
  await p.addInitScript(()=>{
    const ink=[],events=[];
    const orig=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
      const out=orig.call(this,text,x,y,...rest);
      if(this.canvas.dataset.testid==='sf-canvas'&&/^(A|B|f_[AB]( 向[内外])?|T_[AB])$/.test(String(text))){
        const m=this.measureText(text);
        ink.push({text:String(text),x,y,font:this.font,color:this.fillStyle,width:m.width,
          inkBox:{l:x-m.actualBoundingBoxLeft,r:x+m.actualBoundingBoxRight,t:y-m.actualBoundingBoxAscent,b:y+m.actualBoundingBoxDescent}});
        if(ink.length>2500)ink.shift();
      }
      return out;
    };
    for(const type of ['click','change'])document.addEventListener(type,e=>{
      const x=e.target,typeId=x.dataset?.testid,k=x.closest?.('button')?.dataset.presetId??x.closest?.('button')?.textContent?.trim();
      if(type==='click'&&['turntable-a-dominant','单步','黑板深蓝','投影白底'].includes(k))events.push([type,k,null,e.isTrusted]);
      if(type==='change'&&['sf-param-omega','sf-layer-forces','sf-scope-channel-b'].includes(typeId))events.push([type,typeId,x.type==='checkbox'?x.checked:x.value,e.isTrusted]);
    },true);
    window.__adPaint={ink,events};
  });
  await p.goto(url,{waitUntil:'domcontentloaded'});assert.equal(new URL(p.url()).protocol,'file:');
  const t=x=>p.getByTestId(x),stage=t('sf-canvas'),bar=t('sf-param-omega'),rd=t('sf-turntable-readouts'),forces=t('sf-layer-forces'),
    select=t('sf-preset-list').locator('button[data-preset-id="'+ID+'"]'),step=p.getByRole('button',{name:'单步',exact:true});
  assert.equal(await t('singlefile-shell').getAttribute('data-model-id'),MODEL);
  if(await t('sf-toggle-parameters').getAttribute('aria-expanded')!=='true')await t('sf-toggle-parameters').click();
  const clear=()=>p.evaluate(()=>{window.__adPaint.ink.length=0;});
  async function sample(label,w,time,expectKind,file){
    const f=14.7-5.25*w*w;
    await p.waitForFunction(({f,time})=>{
      const s=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.turntableRendered||'null');
      return s?.mode==='turntable-dual'&&Math.abs(s.t-time)<1e-10&&Math.abs(s.frictionBN-f)<1e-9;
    },{f,time});await settle();
    const v=await stage.evaluate(c=>({s:JSON.parse(c.dataset.turntableRendered),v:JSON.parse(c.dataset.turntableViewport),png:c.toDataURL('image/png')}));
    const s=v.s,ink=await p.evaluate(()=>window.__adPaint.ink);
    const state={s,v:v.v,backing:sha(v.png),visibleFB:(await t('sf-turntable-frictionBN').textContent())?.trim(),ink,theme:await p.locator('html').getAttribute('data-theme')};
    R.observations[label]=state;
    near(s.t,time,'physical time');near(s.frictionAN,14.7,'saturated A');near(s.frictionBN,f,'signed B');
    near(s.actualSeparation,2.7,'fixed rope');near(s.relativeSpeed,0,'no slip');
    near(Number(await t('sf-summary-clock').getAttribute('data-sample-time')),time,'same visible clock');
    near(Number(await rd.getAttribute('data-sample-time')),time,'same visible readout time');
    near(Number(await t('sf-uplot').getAttribute('data-last-sample-t')),time,'same production graph time');
    assert.equal(s.slippingOut,0);assert.equal(s.terminal,0);
    assert.equal(state.visibleFB,s.frictionBN.toFixed(3)+' N');
    const seen=ink.filter(x=>x.text.startsWith('f_B')).slice(-1)[0];
    if(expectKind){
      assert.equal(seen?.text,expectKind,'genuine native fillText for the B force');
      if(expectKind.includes(' 向')){
        assert.ok(seen.inkBox.l>5&&seen.inkBox.r<v.v.width-5&&seen.inkBox.t>5&&seen.inkBox.b<v.v.height-5);
        const other=ink.filter(x=>!x.text.startsWith('f_B'));
        const boxes=Object.fromEntries(other.map(q=>[q.text,q.inkBox]));
        assert.ok(boxes.A&&boxes.B&&boxes.T_A&&boxes.T_B&&boxes.f_A);
        for(const [key,z] of Object.entries(boxes)){
          const clear=Math.min(z.r,seen.inkBox.r)<=Math.max(z.l,seen.inkBox.l)||
            Math.min(z.b,seen.inkBox.b)<=Math.max(z.t,seen.inkBox.t);
          assert.ok(clear,'B cue must not cover '+key);
        }
      }
    }else{
      assert.equal(seen,undefined,'forces off has no hidden cue');
      assert.ok(!ink.some(x=>x.text==='f_A'||x.text==='T_A'||x.text==='T_B'));
    }
    if(file){await rd.scrollIntoViewIfNeeded();await settle();await picture(file);}
    return state;
  }
  R.phase='stock direction cue and force-layer isolation';
  await clear();await select.click();const init=await sample('stock t0',1.72,0,'f_B 向外');
  await clear();await forces.uncheck();const off=await sample('forces off',1.72,0,null);
  await clear();await forces.check();const on=await sample('forces restored',1.72,0,'f_B 向外');
  assert.deepEqual(off.s,init.s);assert.deepEqual(on.s,init.s);
  assert.notEqual(off.backing,init.backing);assert.equal(on.backing,init.backing);
  await t('sf-scope-channel-b').press('ArrowDown');
  await clear();await step.click();
  await sample('stock aligned with prior Step',1.72,1/60,'f_B 向外','a-dominant-after-stock-negative-dark.png');
  R.phase='stronger arrow unchanged then true inward weak cue';
  await clear();await bar.press('ArrowRight');await sample('stronger real arrow',1.74,0,'f_B');
  for(const w of [1.72,1.70,1.68,1.66]){
    await clear();await bar.press('ArrowLeft');
    await sample('native range '+w,w,0,w===1.66?'f_B 向内':'f_B 向外');
  }
  await clear();await step.click();
  await sample('inward aligned with prior Step',1.66,1/60,'f_B 向内','a-dominant-after-inward-dark.png');
  R.phase='projection theme actual B direction';
  await clear();await p.getByRole('button',{name:'黑板深蓝',exact:true}).click();
  const light=await sample('inward projector',1.66,1/60,'f_B 向内','a-dominant-after-inward-projector.png');assert.equal(light.theme,'projector');
  await clear();await select.click();const lightStock=await sample('stock projector',1.72,0,'f_B 向外','a-dominant-after-stock-projector.png');assert.equal(lightStock.theme,'projector');
  assert.deepEqual(lightStock.s,init.s);assert.deepEqual(light.s,R.observations['inward aligned with prior Step'].s);
  R.inputs=await p.evaluate(()=>window.__adPaint.events);assert.ok(R.inputs.every(r=>r[3]===true));
  assert.ok(R.inputs.some(r=>r[1]==='sf-layer-forces'&&r[2]===false)&&R.inputs.some(r=>r[1]==='sf-layer-forces'&&r[2]===true));
  assert.deepEqual(R.errors,[]);assert.deepEqual(R.outside,[]);assert.ok(R.loads.length&&R.loads.every(q=>q===url));
  R.loads=R.loads.map(()=>path.basename(FILE));
  R.status='ACTUAL_M07_A_DOMINANT_SMALL_FORCE_TEXT_PASS_VISUAL_REVIEW_REQUIRED';
}catch(e){
  R.status='ACTUAL_INCOMPLETE_RETAINED';R.failure=String(e.stack||e);process.exitCode=1;
  if(p)try{await picture('a-dominant-after-first-failure.png');}catch{}
}finally{
  fs.writeFileSync(path.join(OUT,'cue-report.json'),JSON.stringify(R,null,2)+'\n');
  console.log(R.status,R.failure??'');await b?.close();
}
