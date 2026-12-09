import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const model='thermo-cycles-kinetic-md';
const cases=[
  {preset:'carnot-ideal-cycle',mode:'cycle-carnot'},
  {preset:'rect-pv-wide',mode:'cycle-rect-pv'}
];
const width=1024,height=768,dpr=2;
const out=path.resolve('artifacts/dot-direct-t02-cycle-overlay-r607');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={source,status:'HOLD',scope:'Data-only Web witness at compact 1024x768 CSS px, DPR2; only the two previously paired ideal classroom cycle presets. No physics edits, time advancement, playback, standalone-file retest, or UI changes.',viewport:{width,height,dpr},rows:[],errors:[],external:[]};
fs.mkdirSync(out,{recursive:true});

async function main(){
 const site=await startDistServer(),browser=await launchBrowser();
 try{
  for(const item of cases){
   const row={preset:item.preset,host:'web',viewport:{width,height,dpr},status:'HOLD',errors:[]};
   report.rows.push(row);
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
   const page=await context.newPage();page.setDefaultTimeout(12000);
   page.on('pageerror',e=>row.errors.push(e.message));
   page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(site.origin+'/'))row.errors.push('external:'+r.url());});
   try{
    await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await page.waitForFunction(id=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===id,model);
    await selectPreset(page,item.preset,true);
    const presetSelect=page.getByTestId('preset-select');
    row.selectedPreset=await presetSelect.inputValue();
    assert.equal(row.selectedPreset,item.preset,'exact authorized stock selected');
    const canvas=page.getByTestId('simulation-canvas');
    const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.thermalRendered||'null'));
    await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.thermalRendered||'null');return !!s&&Number.isFinite(s.outerTime);});
    const before=await read();
    row.initialState=before;
    assert.equal(before.outerTime,0,'capture must be at authored initial time t=0');
    assert.equal(before.mode,item.mode,'selected cycle model mode');
    let panel=page.getByTestId('right-control-panel');
    if(!(await panel.isVisible())){
      const toggle=page.getByTestId('btn-tools-parameter-panel');
      await toggle.click();
      await panel.waitFor({state:'visible'});
    }
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const screenshotName=item.preset+'-1024x768-dpr2.png';
    const png=await page.screenshot({path:path.join(out,screenshotName)});
    row.screenshot={file:screenshotName,bytes:png.length,sha256:hash(png)};
    const dom=await page.evaluate(()=>{
      const c=document.querySelector('[data-testid=simulation-canvas]');
      const p=document.querySelector('[data-testid=right-control-panel]');
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
      const cr=rect(c),pr=p?rect(p):null;
      const left=pr?Math.max(cr.left,pr.left):0,right=pr?Math.min(cr.right,pr.right):0;
      const top=pr?Math.max(cr.top,pr.top):0,bottom=pr?Math.min(cr.bottom,pr.bottom):0;
      const overlap={left,top,right,bottom,width:Math.max(0,right-left),height:Math.max(0,bottom-top)};
      const samples=[];
      let rawInterval=null;
      if(overlap.width>0&&overlap.height>0){
        const ctx=c.getContext('2d',{willReadFrequently:true});
        const x0=Math.max(0,Math.floor((overlap.left-cr.left)*c.width/cr.width)),y0=Math.max(0,Math.floor((overlap.top-cr.top)*c.height/cr.height));
        const x1=Math.min(c.width,Math.ceil((overlap.right-cr.left)*c.width/cr.width)),y1=Math.min(c.height,Math.ceil((overlap.bottom-cr.top)*c.height/cr.height));
        const area=ctx.getImageData(x0,y0,x1-x0,y1-y0).data;
        const bins={over27:0,over55:0,over85:0,chromatic25:0,maxChannel:0};
        for(let i=0;i<area.length;i+=4){
          const m=Math.max(area[i],area[i+1],area[i+2]),minimum=Math.min(area[i],area[i+1],area[i+2]);
          bins.maxChannel=Math.max(bins.maxChannel,m);
          if(m>27)bins.over27++;
          if(m>55)bins.over55++;
          if(m>85)bins.over85++;
          if(m-minimum>25)bins.chromatic25++;
        }
        rawInterval={x0,y0,x1,y1,total:area.length/4,...bins};
        for(const fy of [.2,.5,.8])for(const fx of [.2,.5,.8]){
          const x=overlap.left+overlap.width*fx,y=overlap.top+overlap.height*fy;
          const ix=Math.max(0,Math.min(c.width-1,Math.floor((x-cr.left)*c.width/cr.width)));
          const iy=Math.max(0,Math.min(c.height-1,Math.floor((y-cr.top)*c.height/cr.height)));
          const pixel=Array.from(ctx.getImageData(ix,iy,1,1).data);
          const stack=document.elementsFromPoint(x,y);
          const panelIndex=stack.findIndex(e=>e===p||p?.contains(e));
          const canvasIndex=stack.findIndex(e=>e===c);
          const topEl=stack[0];
          samples.push({css:{x,y},canvasPixel:{x:ix,y:iy,rgba:pixel},stack:{topTag:topEl?.tagName??null,topTestId:topEl?.closest('[data-testid]')?.getAttribute('data-testid')??null,panelIndex,canvasIndex,panelBeforeCanvas:panelIndex>=0&&canvasIndex>panelIndex,stackTestIds:stack.slice(0,6).map(e=>e.getAttribute('data-testid')||e.tagName)}});
        }
      }
      const style=p?getComputedStyle(p):null;
      const chain=[];
      for(let e=p;e&&chain.length<8;e=e.parentElement){const s=getComputedStyle(e);chain.push({tag:e.tagName,testId:e.getAttribute('data-testid'),opacity:s.opacity,backgroundColor:s.backgroundColor,backdropFilter:s.backdropFilter,filter:s.filter,mixBlendMode:s.mixBlendMode,position:s.position,zIndex:s.zIndex});}
      return {canvas:{rect:cr,width:c.width,height:c.height,dpr:window.devicePixelRatio},panel:{present:!!p,visible:!!(p&&p.getClientRects().length),rect:pr,style:style?{backgroundColor:style.backgroundColor,opacity:style.opacity,backdropFilter:style.backdropFilter,filter:style.filter,mixBlendMode:style.mixBlendMode,position:style.position,zIndex:style.zIndex}:null,ancestorPaintChain:chain},overlap,rawInterval,samples};
    });
    row.dom=dom;
    const directRaw=Buffer.from((await canvas.evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64');
    const rawImage=item.preset+'-exact-raw-canvas.png';
    fs.writeFileSync(path.join(out,rawImage),directRaw);
    row.rawCanvas={file:rawImage,bytes:directRaw.length,sha256:hash(directRaw)};
    assert.ok(dom.panel.visible,'actual visible right inspector exists');
    assert.ok(dom.overlap.width>0&&dom.overlap.height>0,'actual CSS panel/canvas overlap must be measured');
    assert.ok(dom.samples.length===9,'nine real pixels sampled inside measured overlap');
    assert.ok(dom.samples.some(s=>s.stack.panelBeforeCanvas),'DOM paint/hit order must place panel in front of the actual canvas');
    assert.ok(dom.samples.some(s=>s.canvasPixel.rgba[3]>0),'actual rendered canvas pixels exist underneath the overlap');

    const screenPixels=await page.evaluate(async({base64,points})=>{
      const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode();
      const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
      const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
      const scaleX=c.width/window.innerWidth,scaleY=c.height/window.innerHeight;
      return points.map(point=>{
        const x=Math.max(0,Math.min(c.width-1,Math.floor(point.css.x*scaleX)));
        const y=Math.max(0,Math.min(c.height-1,Math.floor(point.css.y*scaleY)));
        return {css:point.css,screenshotPixel:{x,y,rgba:Array.from(ctx.getImageData(x,y,1,1).data)}};
      });
    },{base64:png.toString('base64'),points:dom.samples});
    const raw={source,preset:item.preset,viewport:{width,height,dpr},canvas:dom.canvas,panel:dom.panel,overlap:dom.overlap,rawInterval:dom.rawInterval,samples:dom.samples.map((s,i)=>({...s,screenshotPixel:screenPixels[i].screenshotPixel}))};
    const rawText=JSON.stringify(raw,null,2)+'\n';
    const rawFile=item.preset+'-overlap-pixels.json';
    fs.writeFileSync(path.join(out,rawFile),rawText);
    row.rawPixels={file:rawFile,bytes:Buffer.byteLength(rawText),sha256:hash(Buffer.from(rawText))};

    const panelStyle=dom.panel.style;
    const chainAmbiguous=dom.panel.ancestorPaintChain.some(e=>Number(e.opacity)<1||e.backdropFilter!=='none'||e.filter!=='none'||e.mixBlendMode!=='normal');
    const bgParts=panelStyle.backgroundColor.match(/^rgba?\(([^)]+)\)$/)?.[1].split(',').map(x=>Number.parseFloat(x.trim()));
    const bgAlpha=bgParts?.length===4?bgParts[3]:1;
    const opaque=Boolean(bgParts?.length>=3&&bgAlpha>=0.999&&Number(panelStyle.opacity)===1&&!chainAmbiguous);
    const surfaceSamples=dom.samples.filter(s=>s.stack.topTestId==='right-control-panel');
    if(opaque&&surfaceSamples.length){
      const toRgb=s=>{const m=s.match(/^rgba?\(([^)]+)\)$/);return m?m[1].split(',').slice(0,3).map(x=>Number.parseFloat(x.trim())):null;};
      const bg=toRgb(panelStyle.backgroundColor);
      if(bg){
        const deltas=surfaceSamples.map(s=>{const image=screenPixels.find(p=>p.css.x===s.css.x&&p.css.y===s.css.y)?.screenshotPixel.rgba;return image?Math.max(...bg.map((v,i)=>Math.abs(v-image[i]))):null;}).filter(Number.isFinite);
        row.foregroundColorCheck=deltas.length?{classification:'OPAQUE_PANEL_PIXEL_COMPARISON',backgroundRGB:bg,maxChannelDelta:Math.max(...deltas),samples:deltas.length}: {classification:'UNKNOWN',reason:'No screenshot samples mapped to the panel surface.'};
      }else row.foregroundColorCheck={classification:'UNKNOWN',reason:'Panel background CSS color did not parse unambiguously.'};
    }else{
      row.foregroundColorCheck={classification:'UNKNOWN',reason:chainAmbiguous?'Alpha/backdrop/filter/blend in the paint chain makes RGB attribution ambiguous.':'The sampled pixels are not unambiguous opaque panel-surface pixels.'};
    }
    row.foregroundOrder=dom.samples.some(s=>s.stack.panelBeforeCanvas)?'PANEL_BEFORE_CANVAS_IN_REAL_DOM_STACK':'UNKNOWN';
    assert.deepEqual(await read(),before,'read-only capture preserved exact initial model state');
    assert.deepEqual(row.errors,[]);
    row.status='PASS_SCOPED_DATA_ONLY';
   }catch(error){
    row.error=String(error.stack??error);
    await page.screenshot({path:path.join(out,item.preset+'-HOLD.png')}).catch(()=>{});
   }finally{
    await context.close();
    report.errors.push(...row.errors.map(message=>({preset:item.preset,message})));
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
   }
  }
  if(report.rows.length===cases.length&&report.rows.every(r=>r.status==='PASS_SCOPED_DATA_ONLY')&&report.errors.length===0)report.status='PASS_SCOPED_DATA_ONLY';
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 }finally{
  await browser.close();await new Promise(resolve=>site.server.close(resolve));
 }
 console.log(JSON.stringify(report.rows.map(({preset,status,error,foregroundOrder,foregroundColorCheck})=>({preset,status,error,foregroundOrder,foregroundColorCheck}))));
 if(report.status!=='PASS_SCOPED_DATA_ONLY')process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1;});
