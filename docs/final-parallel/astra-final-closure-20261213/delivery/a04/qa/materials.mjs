// PhysForge • MIT. Real classroom and independent clear-only compositor control.
// The synthetic control is an overhead diagnostic. Never count it as a simulation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, firefox } from 'playwright';
import { startDistServer } from './g29_browser.mjs';
const width=Number(process.env.PF_SIZE),height=width===1280?720:1080;
const kind=process.env.PF_BROWSER;
const root='artifacts/diagnostics-'+kind+'-'+width;
fs.mkdirSync(root,{recursive:true});
const report={source:process.env.GITHUB_SHA,product:process.env.PF_UI_PRODUCT,width,height,kind,renderDevice:fs.existsSync('/dev/dri')?fs.readdirSync('/dev/dri'):[],test:[],failures:[]};
const save=()=>fs.writeFileSync(root+'/report.json',JSON.stringify(report,null,2));
const {origin,server}=await startDistServer();
const env=kind==='mesa'?{...process.env,LIBGL_ALWAYS_SOFTWARE:'1'}:process.env;
const browser=kind==='firefox'?await firefox.launch({headless:false}):await chromium.launch({env,headless:kind!=='mesa',executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:kind==='mesa'?['--use-gl=angle','--use-angle=gl']:[]});
report.browser=browser.version();
const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==origin){report.failures.push('external');return r.abort()}return r.continue()});
const p=await ctx.newPage();p.on('pageerror',e=>report.failures.push(e.message));p.on('response',r=>{if(r.status()>=400)report.failures.push(String(r.status()))});
try{
  const info=await p.evaluate(()=>{
    const c=document.createElement('canvas'),gl=c.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
    if(!gl)return {supported:false};
    const v=gl.getExtension('WEBGL_debug_renderer_info');
    return {supported:true,name:v?gl.getParameter(v.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),MSAA:gl.getParameter(gl.SAMPLES),timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2')};
  });
  report.available=info;save();
  if(info.supported){
    // Paired diagnostic interventions on a disposable browser page only.
    // No arm counts toward a performance or image pass. Every arm has its
    // own actual model initialization. A control sees all real submissions.
    // Suppressed calls measure CPU/compositor bounds, not presentation FPS.
    for(const arm of ['real','no-coils','no-basic','no-bg','no-scene','no-scene','no-bg','no-basic','no-coils','real']){
      await p.addInitScript(arm=>{
        window.work=[0,0,0,0,0,0,0];const proto=WebGL2RenderingContext.prototype;
        // The latest script chooses the treatment at navigation.
        window.__arm=arm;
        if(window.__diagInstalled)return;
        window.__diagInstalled=true;
        const rawScissor=proto.scissor,src=proto.shaderSource,attach=proto.attachShader,use=proto.useProgram;
        const tags=new WeakMap(),map=new WeakMap();
        window.hist={};window.tag='';
        proto.shaderSource=function(shader,code){
          const name=code.match(/#define SHADER_NAME +([^\s]+)/)?.[1]||
            code.match(/#define SHADER_TYPE +([^\s]+)/)?.[1]||'other';
          tags.set(shader,name);
          return Reflect.apply(src,this,[shader,code]);
        };
        proto.attachShader=function(program,shader){
          if(tags.has(shader))map.set(program,tags.get(shader));
          return Reflect.apply(attach,this,[program,shader]);
        };
        proto.useProgram=function(program){
          window.tag=map.get(program)||'unset';
          return Reflect.apply(use,this,[program]);
        };
        proto.scissor=function(x,y,w,h){
          if(window.__active&&window.__arm==='small-raster'){
            window.work[5]++;
            return Reflect.apply(rawScissor,this,[x,y,Math.min(w,12),Math.min(h,12)]);
          }
          return Reflect.apply(rawScissor,this,[x,y,w,h]);
        };
        for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
          const orig=proto[key];proto[key]=function(...args){
            const n=args[key.includes('Elements')?1:2],k=window.work;
            if(n>0){k[0]++;k[args[0]===this.TRIANGLES?1:2]+=n*(key.includes('Instanced')?args.at(-1):1)}
            if(window.__active){
              const a=window.__arm,t=window.tag;
              if(!window.hist[t])window.hist[t]=[0,0];window.hist[t][0]++;window.hist[t][1]+=n;
              const standard=/Physical|Standard/i.test(t);
              if(a==='no-scene'||(a==='no-coils'&&standard)||
                 (a==='no-bg'&&/background|ShaderMaterial/i.test(t)&&n===6)||
                 (a==='no-basic'&&/Basic/i.test(t))){k[6]++;return;}
            }
            return Reflect.apply(orig,this,args);
          };
        }
        for(const key of ['bufferData','bufferSubData']){
          const orig=proto[key];proto[key]=function(...args){window.work[3]++;window.work[4]+=args[key==='bufferData'?1:2]?.byteLength??0;return Reflect.apply(orig,this,args)};
        }
      },arm);
    await p.goto(origin+'/PhysForge/?model=em-3d-magnetic-fields&preset=finite-solenoid-3d',{waitUntil:'networkidle'});
    await p.locator('[data-testid=app-shell][data-active-preset=finite-solenoid-3d]').waitFor({timeout:14000});
    assert.equal(await p.evaluate(()=>[...document.scripts].map(s=>s.src).filter(Boolean).map(s=>new URL(s).pathname).find(s=>s.includes('/assets/index-'))),process.env.PF_SHELL_EXPECTED_ENTRY);
    await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0,undefined,{timeout:14000});
    const screen=await p.getByTestId('three-stage-container').evaluate(el=>{
      const g=el.querySelector('canvas').getContext('webgl2'),v=g.getExtension('WEBGL_debug_renderer_info');
      return {name:v?g.getParameter(v.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),width:g.drawingBufferWidth,height:g.drawingBufferHeight,lines:el.dataset.fieldLineCount,turns:el.dataset.conductorCount,MSAA:g.getParameter(g.SAMPLES),aa:g.getContextAttributes().antialias}
    });
    report.render=screen;save();assert.equal(+screen.lines,33);assert.equal(+screen.turns,10);
    const btn=p.getByTestId('btn-play-pause');
    // Select exactly one arm, irrespective of addInitScript ordering.
    await p.evaluate(a=>{window.__arm=a},arm);
    await btn.click();
    const times=await p.evaluate(()=>new Promise(resolve=>{
      const el=document.querySelector('[data-testid=three-stage-container]'),samples=[],started=performance.now();
      window.__active=true;
      const take=()=>{
        const t=performance.now()-started,d=el.dataset,pose=JSON.parse(d.magneticRendered),pt=JSON.parse(d.e10ParticleProjection);
        samples.push([t,pose.t,pt.visible,d.e10Raster,+d.e10RenderArea,...window.work,Number(d.e10MaskArea||0)]);
        if(t<3100)requestAnimationFrame(take);else resolve(samples);
      };requestAnimationFrame(take);
    }));await btn.click();
    const a=times.filter(x=>x[0]>350&&x[2]&&x[3]==='partial'),ii=a.slice(1).map((v,i)=>v[0]-a[i][0]),n=ii.length;
    assert.ok(n>10);
    const diff=i=>(a.at(-1)[i]-a[0][i])/n;
    const r={arm,ms:diff(0),count:n,commands:diff(5),triangles:diff(6)/3,uploads:diff(9),tiny:diff(10),suppressed:diff(11)};
    r.hist=await p.evaluate(()=>window.hist);if(arm==='real')assert.equal(r.suppressed,0);else assert.ok(r.suppressed>0,arm+' instrument not active: '+JSON.stringify(r.hist));
    report.test.push({...r,times});save();console.log(JSON.stringify({width,diagnosticOnly:r,devices:report.renderDevice}));
    await p.goto('about:blank');
    }
    assert.deepEqual(report.failures,[]);report.status='DIAGNOSTIC_ONLY';
  }else report.status='NO_WEBGL2';
}catch(e){report.status='UNVERIFIED';report.failure=String(e.stack);throw e}
finally{save();await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
