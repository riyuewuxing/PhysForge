import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../astra-final-closure-20261213/delivery/a04/qa/g29_browser.mjs';

const width=Number(process.env.PF_SIZE),height=width===1280?720:1080;
assert.ok(width===1280||width===1920);
const phase=process.env.PF_MM_PHASE;assert.ok(['baseline','candidate'].includes(phase));
const product=process.env.PF_UI_PRODUCT, entry=process.env.PF_SHELL_EXPECTED_ENTRY,
  out='artifacts/e10-body-domain-'+phase+'-'+width;
assert.match(product??'',/^[a-f0-9]{40}$/);
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex'), write=(n,b)=>{
  fs.writeFileSync(out+'/'+n,b);return {file:n,bytes:b.length,sha256:sha(b)};
};
const {server,origin}=await startDistServer(),browser=await launchBrowser();
const report={product,source:process.env.GITHUB_SHA,width,height,browser:browser.version(),
  scope:'E10 finite-solenoid-3d only, real entry, move to distinct domain/body views at constant physics and compare exact RGBA canvas at identical deterministic states; no declared device equivalence',phase,runs:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
const target='[data-testid="three-stage-container"]';
async function run(full){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
  const row={full,external:[],errors:[],shots:[]};report.runs.push(row);
  try{
    await ctx.route('**/*',r=>{
      const u=r.request().url();
      if(/^https?:/.test(u)&&new URL(u).origin!==origin){row.external.push(u);return r.abort();}
      return r.continue();
    });
    const page=await ctx.newPage();
    page.on('pageerror',e=>row.errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
    await page.addInitScript(fullFrame=>{
      window.__p03Full=false;window.__p03Scissors=0;window.__p03Suppressed=0;
      const proto=WebGL2RenderingContext.prototype,enable=proto.enable;
      // An independent negative-control path: report a non-persistent
      // surface during construction only. The actual WebGL attributes
      // and readback remain unchanged. This disables *both* crop layers,
      // not just the GL scissor on an already geometrically cropped scene.
      const raw=proto.getContextAttributes;window.__realContext=raw;
      window.__masked=0;
      window.__counts={draws:0,indices:0};
      for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
        const draw=proto[name];
        proto[name]=function(...args){
          const result=Reflect.apply(draw,this,args);
          if(this.canvas.closest?.('[data-testid="three-stage-container"]')){
            window.__counts.draws++;
            window.__counts.indices+=(args[name.includes("Elements")?1:2]||0);
          }
          return result;
        };
      }
      if(fullFrame)proto.getContextAttributes=function(){
        const value=Reflect.apply(raw,this,[]);
        if(value?.preserveDrawingBuffer){window.__masked++;return {...value,preserveDrawingBuffer:false};}
        return value;
      };
      proto.enable=function(cap){
        if(cap===this.SCISSOR_TEST&&this.canvas.closest?.('[data-testid="three-stage-container"]')){
          window.__p03Scissors++;
          if(window.__p03Full&&this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)===null){
            window.__p03Suppressed++; return;
          }
        }
        return Reflect.apply(enable,this,[cap]);
      };
    },full);
    await page.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields&preset=finite-solenoid-3d',{waitUntil:'networkidle'});
    await page.waitForFunction(()=>{
      const stage=document.querySelector('[data-testid="three-stage-container"]');
      return stage?.querySelector('canvas')?.checkVisibility()&&
        Number(stage.dataset.fieldLineCount)>0&&Number(stage.dataset.conductorCount)>0&&JSON.parse(stage.dataset.magneticRendered??'null')?.t===0;
    });
    const actual=await page.evaluate(()=>[...document.scripts].map(n=>n.src).find(x=>/\/assets\/index-[^/]+\.js$/.test(x)));
    assert.equal(new URL(actual).pathname,entry);
    await page.evaluate(async function(flag){
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
      window.__p03Full=false;window.__p03Scissors=0;window.__p03Suppressed=0;
    },full);
    const stage=page.locator(target), step=page.getByTestId('btn-step');
    assert.ok(await step.isEnabled());
    assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
    const state=async()=>JSON.parse(await stage.getAttribute('data-magnetic-rendered'));
    const photo=async n=>{
      const payload=await stage.evaluate(node=>{
        const canvas=node.querySelector('canvas'),gl=canvas.getContext('webgl2');
        return {color:canvas.toDataURL('image/png').split(',')[1],
          maskedRatio:node.dataset.e10MaskArea?Number(node.dataset.e10MaskArea):null,samples:gl.getParameter(gl.SAMPLES),stencil:gl.getParameter(gl.STENCIL_BITS),preserve:window.__realContext.call(gl).preserveDrawingBuffer, counts:{...window.__counts},mode:node.dataset.e10AutoFit,
          drawing:{width:gl.drawingBufferWidth,height:gl.drawingBufferHeight},
          scissorEnabled:gl.isEnabled(gl.SCISSOR_TEST),tested:window.__p03Scissors,suppressed:window.__p03Suppressed,
          state:JSON.parse(node.dataset.magneticRendered),
          masked:window.__masked,area:Number(node.dataset.e10RenderArea??1),bounds:JSON.parse(node.dataset.e10SolenoidBounds),lineCount:Number(node.dataset.fieldLineCount),
          conductorCount:Number(node.dataset.conductorCount),meridianCount:Number(node.dataset.e10MeridianCount),
          contextCount:Number(node.dataset.e10ContextCount),occlusion:JSON.parse(node.dataset.e10ParticleProjection)};
      });
      const {color,...rest}=payload;
      assert.ok(rest.preserve&&!rest.scissorEnabled&&rest.lineCount>0&&rest.conductorCount>0);
      assert.ok(rest.area>0&&rest.area<=1);
      assert.equal(rest.lineCount,rest.meridianCount+rest.contextCount);
      row.shots.push({n,...rest,color:write((full?'full-':'damage-')+n+'.png',Buffer.from(color,'base64'))});
      save();
    };
    const advance=async()=>{
      const before=(await state()).t;
      await step.click();
      await page.waitForFunction(t=>{
        const stage=document.querySelector('[data-testid="three-stage-container"]');
        return JSON.parse(stage?.dataset.magneticRendered??'null')?.t>t;
      },before);
      // JS evaluates after the complete natural rAF (including WebGL draw).
    };
    // Studio step at a real displaced state. Keep the non-preserve
    // construction probe for any new WebGL surfaces created in full screen.
    await advance();await photo('first');
    await page.getByTestId('btn-fullscreen-speech').filter({visible:true}).click();
    await page.waitForFunction(()=>!!document.fullscreenElement);
    await page.waitForTimeout(550);
    for(const [index,name] of ['domain','body','domain'].entries()){
      const button=page.getByTestId('e10-frame-'+name).filter({visible:true});
      await button.click();await page.waitForTimeout(700);
      assert.equal(await button.getAttribute('aria-pressed'),'true');
      await photo(name+'-'+index);
    }
    assert.equal(row.shots[1].color.sha256,row.shots[3].color.sha256,'same domain must return identical pixels');
    assert.notEqual(row.shots[1].color.sha256,row.shots[2].color.sha256,'framing must actually change');
    for(const a of row.shots.slice(1))assert.deepEqual(a.state,row.shots[0].state);
    await page.getByTestId('btn-exit-fullscreen-speech').filter({visible:true}).click();
    await page.waitForTimeout(500);await advance();await photo('return');
    row.studio=write((full?'full':'damage')+'-studio.png',await page.screenshot());
    if(full)assert.ok(row.shots.every(s=>s.masked>0&&s.area===1&&s.tested===0),'full fallback never proven');
    else assert.ok(row.shots.some(s=>s.area<1&&s.tested>0)&&row.shots.every(s=>s.masked===0),'partial branch never exercised');
    assert.ok(row.shots.every(s=>s.suppressed===0));
    assert.deepEqual(row.errors,[]);
    assert.deepEqual(row.external,[]);
    assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
    row.status='MEASURED';save();return row;
  }catch(e){row.status='UNVERIFIED';row.failure=String(e?.stack??e);save();throw e;}
  finally{await ctx.close();}
}
try{
  const measured=await run(false);assert.equal(measured.shots.length,5);
  const all=await run(true);assert.equal(all.shots.length,5);
  report.dual=measured.shots.map((s,i)=>({n:s.n,t:s.state.t,color:s.color.sha256,full:all.shots[i].color.sha256,
    match:s.color.sha256===all.shots[i].color.sha256}));
  for(const [i,s] of measured.shots.entries()) for(const k of ['drawing','state','bounds','occlusion','lineCount','conductorCount'])assert.deepEqual(s[k],all.shots[i][k]);
  assert.ok(report.dual.every(r=>r.match),'actual vs full-frame pixels diverged');
  assert.ok(measured.shots.every(s=>s.samples===4&&s.stencil>=8));
  assert.ok(measured.shots.every(s=>s.counts.draws>0&&s.counts.indices>0));
  console.log(JSON.stringify({width,dual:report.dual.map(sh=>[sh.n,sh.match]),coverage:measured.shots.map(s=>[s.area,s.maskedRatio,s.samples])}));
  report.status='MEASURED';
}catch(e){report.failure=String(e?.stack??e);report.status='UNVERIFIED';throw e;}
finally{await browser.close();await new Promise(r=>server.close(r));save();}
