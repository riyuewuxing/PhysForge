// PhysForge • MIT. Real classroom and independent clear-only compositor control.
// The synthetic control is an overhead diagnostic. Never count it as a simulation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, firefox } from 'playwright';
import { startDistServer } from '../../../../astra-final-closure-20261213/delivery/a04/qa/g29_browser.mjs';
const width=Number(process.env.PF_SIZE),height=width===1280?720:1080;
const kind=process.env.PF_BROWSER;
const root='artifacts/profile-'+process.env.PF_MM_PHASE+'-'+kind+'-'+width;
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
    await p.addInitScript(()=>{
      window.work=[0,0,0,0,0];const proto=WebGL2RenderingContext.prototype;
      for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
        const orig=proto[key];proto[key]=function(...args){
          const n=args[key.includes('Elements')?1:2],k=window.work;
          if(n>0){k[0]++;k[args[0]===this.TRIANGLES?1:2]+=n*(key.includes('Instanced')?args.at(-1):1)}
          return Reflect.apply(orig,this,args);
        };
      }
      for(const key of ['bufferData','bufferSubData']){
        const orig=proto[key];proto[key]=function(...args){window.work[3]++;window.work[4]+=args[key==='bufferData'?1:2]?.byteLength??0;return Reflect.apply(orig,this,args)};
      }
    });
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
    await p.screenshot({path:root+'/initial.png'});await btn.click();
    const a=await p.evaluate(()=>new Promise(resolve=>{
      const el=document.querySelector('[data-testid=three-stage-container]'),samples=[],started=performance.now();
      const take=()=>{
        const t=performance.now()-started,d=el.dataset,pose=JSON.parse(d.magneticRendered),pt=JSON.parse(d.e10ParticleProjection);
        samples.push([t,pose.t,pt.visible,d.e10Raster,+d.e10RenderArea,...window.work,Number(d.e10MaskArea||0)]);
        if(t<14200)requestAnimationFrame(take);else resolve(samples);
      };
      requestAnimationFrame(take);
    }));
    report.track=a;await btn.click();
    const groups={};
    for(let i=1;i<a.length;i++){
      const [u,t,inView,raster,pix]=a[i],prev=a[i-1],key=raster+':'+(inView?'center':'tail'),g=groups[key]??={intervals:0,advanceGL:0,wall:0,calls:0,triangles:0,pixels:0};
      g.intervals++;g.advanceGL+=Number(t>prev[1]&&a[i][5]>prev[5]);g.wall+=u-prev[0];g.calls+=a[i][5]-prev[5];g.triangles+=(a[i][6]-prev[6])/3;g.pixels+=pix;g.maskedArea=(g.maskedArea||0)+a[i][10];
    }
    for(const v of Object.values(groups)){v.Hz=v.advanceGL*1000/v.wall;for(const k of ['triangles','pixels','calls','maskedArea'])v[k]/=v.intervals;}
    report.groups=groups;save();console.log(JSON.stringify({width,kind,screen,groups}));
    assert.ok(Object.values(groups).some(g=>g.advanceGL>2));
    // Physical drag while running forces repeated invalidations and full paints.
    await p.reload({waitUntil:'networkidle'});
    const st=p.getByTestId('three-stage-container');
    await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=three-stage-container]')?.dataset.magneticRendered||'null')?.t===0);
    const canvas=st.locator('canvas').first(), box=await canvas.boundingBox();
    const x=box.x+box.width*.48,y=box.y+box.height*.55;
    const target=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('[data-testid=three-stage-container]')!=null,[x,y]);
    assert.ok(target);
    await btn.click();await p.mouse.move(x,y);await p.mouse.down();
    await st.evaluate(el=>{
      window.trackMove=[];window.endMotion=false;
      const begin=performance.now();
      function read(){
        const {magneticRendered,e10Raster,e10RenderArea,e10ParticleProjection}=el.dataset;
        window.trackMove.push([performance.now()-begin,JSON.parse(magneticRendered).t,e10Raster,Number(e10RenderArea),...window.work,JSON.parse(e10ParticleProjection)?.visible]);
        if(!window.endMotion)requestAnimationFrame(read);
      }
      requestAnimationFrame(read);
    });
    for(let i=1;i<=70;i++){
      await p.mouse.move(x+.22*box.width*Math.sin(i*.113),y+.18*box.height*Math.sin(i*.075));
      await p.waitForTimeout(12);
    }
    await p.mouse.up();
    const moving=await p.evaluate(()=>{window.endMotion=true;return window.trackMove;});
    await btn.click();await p.screenshot({path:root+'/drag.png'});
    report.drag=moving;
    const live=moving.slice(1).filter((s,i)=>s[1]>moving[i][1]&&s[4]>moving[i][4]);
    const full=live.filter(s=>s[2]==='full'),dt=moving.at(-1)[0]-moving[0][0];
    const gaps=moving.slice(1).map((s,i)=>s[0]-moving[i][0]).sort((a,b)=>a-b);
    const q=p=>gaps[Math.floor((gaps.length-1)*p)];
    report.stress={input:70,n:moving.length,advanced:live.length,full:full.length,resolvedHz:live.length*1000/dt,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
    save();assert.ok(full.length>10,'rotation did not force scene updates');
    await p.close();
    const blank=await ctx.newPage();
    const trial=await blank.evaluate(async screen=>{
      const c=document.createElement('canvas');c.width=screen.width;c.height=screen.height;document.body.style.margin='0';document.body.append(c);
      const g=c.getContext('webgl2',{antialias:true,preserveDrawingBuffer:true});
      const times=[],phase=async size=>{
        g.enable(g.SCISSOR_TEST);const w=Math.round(size*c.width),h=Math.round(size*c.height);g.scissor(0,0,w,h);
        const begin=performance.now(),stamps=[];
        await new Promise(ok=>{function sample(){const t=performance.now()-begin;
          g.clearColor(.5+.45*Math.sin(t/270),.25,t%320/320,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
          stamps.push(t);if(t<3000)requestAnimationFrame(sample);else ok();
        }requestAnimationFrame(sample)});
        return {size,width:c.width,height:c.height,w,h,MSAA:g.getParameter(g.SAMPLES),Hz:1000*(stamps.length-1)/(stamps.at(-1)-stamps[0])};
      };
      for(const v of [.10,.25,1])times.push(await phase(v));
      return times;
    },screen);
    report.diagnosticOnly=trial;console.log(JSON.stringify({width,kind,diagnosticOnly:trial}));
    assert.deepEqual(report.failures,[]);report.status='MEASURED';
  }else report.status='NO_WEBGL2';
}catch(e){report.status='UNVERIFIED';report.failure=String(e.stack);throw e}
finally{save();await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
