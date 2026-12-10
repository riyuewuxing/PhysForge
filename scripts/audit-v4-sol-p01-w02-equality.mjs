import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='wave-2d-ripple-fdtd',preset='fdtd-overlap-invalid';
const out='artifacts/p01-wave-equality',local=path.resolve(out,preset+'.html');
const hash=x=>createHash('sha256').update(x).digest('hex');
const html=fs.readFileSync(local);
const report={schema:1,source:process.env.P01_BASE,overlay:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,
  scope:'Exact touching boundary in one allowed W02 geometry precondition. Solver never starts.',
  html:{bytes:html.length,sha256:hash(html)},rows:[]};
assert.ok(html.length<2_500_000);
const {server,origin}=await startDistServer(),browser=await launchBrowser();
report.browser=browser.version();
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const caption='缝宽 = 中心距 = 20 格 · 两缝相接，未启动求解';
const latex='两缝相接，请调整参数';
try{
  for(const [width,height] of [[1024,571],[390,640]])for(const host of ['web','file']){
    const off=host==='file',row={width,height,host,errors:[],requests:[],status:'UNCHECKED'};report.rows.push(row);
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,offline:off,locale:'zh-CN',serviceWorkers:'block'});
    await ctx.route('**/*',r=>{
      const u=r.request().url();
      if(/^https?:/.test(u)&&(off||new URL(u).origin!==origin)){row.requests.push(u);return r.abort();}
      return r.continue();
    });
    const page=await ctx.newPage();page.on('pageerror',e=>row.errors.push(e.message));
    const id=off?'sf-canvas':'simulation-canvas',param=(off?'sf-param-':'param-slider-')+'slitSepCells';
    await page.addInitScript(({id,param})=>{
      const captionPaints=[],inputEvents=[],plays=[];
      let titlePaint=null,tankTop=null;
      const rect=CanvasRenderingContext2D.prototype.strokeRect;
      CanvasRenderingContext2D.prototype.strokeRect=function(x,y,...rest){
        if(this.canvas.getAttribute('data-testid')===id&&['#52677f','#64748b'].includes(String(this.strokeStyle))){
          tankTop=this.getTransform().transformPoint(new DOMPoint(x,y)).y;
        }
        return Reflect.apply(rect,this,[x,y,...rest]);
      };
      document.addEventListener('input',e=>{if(e.target?.getAttribute('data-testid')===param)inputEvents.push({trusted:e.isTrusted,value:Number(e.target.value)});},true);
      document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=btn-play-pause],[data-testid=sf-play-pause]'))plays.push(e.isTrusted);},true);
      const native=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest){
        if(this.canvas.getAttribute('data-testid')===id&&(String(text).includes('未启动求解')||String(text).startsWith('二维波动池 · 无效'))){
          const m=this.measureText(text),t=this.getTransform(),at=t.transformPoint(new DOMPoint(x,y));
          const ink={text:String(text),minX:at.x-m.actualBoundingBoxLeft*t.a,maxX:at.x+m.actualBoundingBoxRight*t.a,
            minY:at.y-m.actualBoundingBoxAscent*t.d,maxY:at.y+m.actualBoundingBoxDescent*t.d,canvasWidth:this.canvas.width,canvasHeight:this.canvas.height};
          if(String(text).includes('未启动求解'))captionPaints.push(ink);else titlePaint=ink;
          if(captionPaints.length>32)captionPaints.shift();
        }
        return Reflect.apply(native,this,[text,x,y,...rest]);
      };
      window.__p01TouchTrace=()=>({captionPaints,inputEvents,plays,titlePaint,tankTop});
    },{id,param});
    try{
      if(off){
        await page.goto(pathToFileURL(local).href,{waitUntil:'networkidle'});
        assert.match(page.url(),/^file:/);
        assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),model);
      }else{
        await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
        await page.waitForFunction(model=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===model,model);
        if(!(await page.getByTestId('right-control-panel').isVisible())){
          await page.getByTestId('btn-tools-menu').click();
          await page.getByTestId('btn-tools-parameter-panel').click();
        }
        const sel=page.getByTestId('preset-select');await sel.selectOption(preset);assert.equal(await sel.inputValue(),preset);
        const entry=await page.evaluate(()=>[...document.scripts].map(x=>x.src).find(x=>/\/assets\/index-[^/]+\.js$/.test(x)));
        assert.equal(new URL(entry).pathname,process.env.P01_ENTRY);
      }
      await page.evaluate(()=>document.fonts.ready.then(()=>true));
      const domain=(val)=>page.waitForFunction(({id,val})=>{
        const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
        return s?.slitSepCells===val&&s?.slitWidthCells===20&&s?.outerTime===0&&s?.fieldTime===0;
      },{id,val});
      const openWeb=async()=>{
        if(!(await page.getByTestId('right-control-panel').isVisible())){
          await page.getByTestId('btn-tools-menu').click();
          await page.getByTestId('btn-tools-parameter-panel').click();
        }
      };
      const openFile=async()=>{
        const toggler=page.getByTestId('sf-toggle-parameters');
        if(await toggler.getAttribute('aria-expanded')!=='true')await toggler.click();
      };
      const details=async()=>{
        const d=page.locator('details').filter({hasText:'更多参数与图层'}).first();
        if(await d.count()&&!(await d.evaluate(el=>el.open)))await d.locator('summary').click();
      };
      const close=async()=>{
        if(off){
          const toggler=page.getByTestId('sf-toggle-parameters');
          if(await toggler.getAttribute('aria-expanded')==='true')await toggler.click();
        }else if(await page.getByTestId('right-control-panel').isVisible()){
          await page.getByTestId('btn-close-parameter-panel').click();
        }
      };
      await domain(14);
      await (off?openFile:openWeb)();
      await details();
      const target=page.getByTestId(param);
      assert.equal(await target.inputValue(),'14');
      for(const val of [16,18,20]){
        await target.press('ArrowRight');await domain(val);
      }
      row.touch=await page.getByTestId(id).evaluate(el=>JSON.parse(el.dataset.rippleRendered));
      assert.equal(row.touch.geometryValid,0);
      assert.deepEqual(row.touch.geometry.apertures,[]);
      assert.equal(row.touch.stepsRun,0);
      assert.equal(row.touch.screenAverageSamples,0);
      assert.equal(row.touch.centerScreenDisplacement,undefined);
      const chip=page.getByTestId('direct-scalar-wave-source');
      await chip.waitFor({state:'detached'});
      await page.waitForFunction(caption=>window.__p01TouchTrace().captionPaints.at(-1)?.text===caption,caption);
      row.trace=await page.evaluate(()=>window.__p01TouchTrace());
      const measureStack=trace=>{
        const warning=trace.captionPaints.at(-1),title=trace.titlePaint;
        assert.ok(warning?.text===caption&&title,'actual filled captions exist');
        assert.ok(Number.isFinite(trace.tankTop),'actual tank outline stroke observed');
        const between=warning.minY-title.maxY,aboveTank=trace.tankTop-warning.maxY;
        assert.ok(between>=4&&aboveTank>=4,'real label ink is clear of peers and tank: '+JSON.stringify({between,aboveTank}));
        assert.ok(title.minY>=0&&title.minX>=0&&title.maxX<=title.canvasWidth);
        return {betweenCssPx:between,aboveTankCssPx:aboveTank,topOfActualTank:trace.tankTop};
      };
      row.inspectorOpenClearance=measureStack(row.trace);
      const bounds=row.trace.captionPaints.at(-1);
      assert.ok(bounds.minX>=-1&&bounds.minY>=-1&&bounds.maxX<=bounds.canvasWidth+1&&bounds.maxY<=bounds.canvasHeight+1,
        'do not cut off the clarity fix: '+JSON.stringify(bounds));
      assert.deepEqual(row.trace.inputEvents.map(x=>[x.value,x.trusted]),[[16,true],[18,true],[20,true]]);
      assert.deepEqual(row.trace.plays,[]);
      if(!off){
        const values=page.getByTestId('btn-toggle-formula-values');
        if(await values.getAttribute('aria-pressed')!=='true')await values.click();
      }
      await page.waitForFunction(latex=>[...document.querySelectorAll('annotation')].some(a=>a.textContent.includes(latex)),latex);
      row.formula='KATEX_VISIBLE_SUBSTITUTION_AND_VALID_A_LT_D_DOMAIN';
      const capture=async(name,target=page)=>{
        const file=width+'-'+host+'-'+name+'.png';
        const im=await target.screenshot({path:path.join(out,file),animations:'disabled'});
        return {file,sha256:hash(im),size:im.length};
      };
      row.formulaPng=await capture('formula',off?page.locator('[data-formula-id=invalid]'):page.getByTestId('formula-card'));
      await close();
      await page.getByTestId(id).scrollIntoViewIfNeeded();
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))));
      await chip.waitFor({state:'detached'});
      assert.equal(await page.getByTestId(id).isVisible(),true);
      row.inspectorClosedClearance=measureStack(await page.evaluate(()=>window.__p01TouchTrace()));
      row.png=await capture('equal');
      // Only the guard's positive control: the real group returns after the
      // restored separated aperture. No interpolation or solver run is used.
      await (off?openFile:openWeb)();
      await details();
      await target.press('ArrowRight');await domain(22);
      const restored=await page.getByTestId(id).evaluate(el=>JSON.parse(el.dataset.rippleRendered));
      assert.equal(restored.geometryValid,1);
      assert.equal(restored.stepsRun,0);
      assert.equal(restored.geometry.apertures[1].firstJ-restored.geometry.apertures[0].lastJ-1,2);
      await close();
      await chip.waitFor({state:'visible'});
      row.restored={d:22,width:20,closedRows:2,fieldTime:restored.fieldTime,sourceChipVisible:true};
      assert.deepEqual((await page.evaluate(()=>window.__p01TouchTrace())).inputEvents.map(x=>[x.value,x.trusted]),
        [[16,true],[18,true],[20,true],[22,true]]);
      assert.deepEqual(row.requests,[]);assert.deepEqual(row.errors,[]);
      row.status='ACTUAL_T0_TOUCHING_APERTURES_PRESENTATION_PASS';
    }catch(e){
      row.status='FAIL';row.error=String(e?.stack??e);console.error(row.error);
      row.failingTrace=await page.evaluate(()=>window.__p01TouchTrace?.()).catch(()=>null);
      await page.screenshot({path:path.join(out,width+'-'+host+'-red.png')}).catch(()=>null);
    }finally{await ctx.close();save();}
  }
}finally{await browser.close();await new Promise(ok=>server.close(ok));
  report.status=report.rows.length===4&&report.rows.every(x=>x.status==='ACTUAL_T0_TOUCHING_APERTURES_PRESENTATION_PASS')?'PASS':'HOLD';
  if(report.status!=='PASS')process.exitCode=1;save();
  for(const row of report.rows)console.log(row.width,row.host,row.status,row.error??'');
}
