import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const BASE = '456c0fb1e32d1320b7e0330eee65ed4b4863bb70'; // exact R612
const source = process.env.GITHUB_SHA ||
  execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(source,/^[a-f0-9]{40}$/i,'runner must identify the exact checkout SHA');
const model = 'thermo-cycles-kinetic-md';
const cases = [
  {preset:'kinetic-md-300-maxwell',mode:'kinetic-md-box'},
  {preset:'rect-pv-thermo-cycle',mode:'cycle-rect-pv'},
  {preset:'md-400-pollen',mode:'kinetic-md-box'},
  {preset:'carnot-crossed-reservoirs',mode:'cycle-carnot'}
];
const width = 1024, height = 768, dpr = 2;
const out = path.resolve('artifacts/dot-direct-t02-raw-foreground-r612');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const PINS = [
  ['simulations/thermo-cycles-kinetic-md/plugin.ts','5764fe664dabf104a7e9e2d504113b683d4699ca'],
  ['simulations/thermo-cycles-kinetic-md/engine.ts','68edea7db30692a3ba3a703141043ddb2ce42839'],
  ['simulations/thermo-cycles-kinetic-md/presets.ts','26f5992a91e2abe583b332399dad478ff8905d57'],
  ['apps/web/src/components/SimulationStage.tsx','93f8643189ac67289b023a465b6768d25eb6dd9b'],
  ['apps/web/src/components/RightControlPanel.tsx','c5e93d85ab46b2ac8a8898e209e775639122d23e'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/index.css','a50d601152c5f906aef2a2725f907eb4f9eb9ac1'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report = {
  schema:'physforge.dot-direct.t02.compact-raw-foreground.r612.v1',
  baseCommit:BASE, source, model, viewport:{width,height,deviceScaleFactor:dpr},
  scope:'Read-only Web evidence at 1024x768 CSS px, DPR2, for exactly four already-paired T02 stocks not covered by R540/R546 raw-foreground evidence. Capture exact initial t=0 inspector/canvas overlap, raw canvas RGBA beneath the measured overlap and independent threshold counts, DOM foreground order, screenshot pixels and screenshot hashes. No parameter editing, playback, stepping, timing/dynamics run, standalone-file run, or UI/product change.',
  reused:[
    {preset:'carnot-ideal-cycle',receipt:'R540/R543; exact compact 1024x768 DPR2 overlap measurement, not repeated'},
    {preset:'rect-pv-wide',receipt:'R540/R543; exact compact 1024x768 DPR2 overlap measurement, not repeated'},
    {preset:'md-fast-sample',receipt:'R540/R546; exact compact 1024x768 DPR2 raw-background check, not repeated'},
    {preset:'rect-pv-thermo-cycle',receipt:'R167 layer/raw-canvas comparison is a different hide/restore gate, not this inspector foreground scope'}
  ],
  sourcePins:[], rows:[], errors:[], external:[], status:'HOLD',
  NOT_RUN:['full T02/model direct-specialty acceptance','file-origin or hardware/device scope']
};
fs.mkdirSync(out,{recursive:true});

function pinSources(){
  for(const [file,expected] of PINS){
    const actual=execFileSync('git',['rev-parse','HEAD:'+file],{encoding:'utf8'}).trim();
    assert.equal(actual,expected,'unreviewed T02/host dependency: '+file);
    report.sourcePins.push({file,expected,actual});
  }
}

async function main(){
  pinSources();
  const site=await startDistServer(), browser=await launchBrowser();
  try{
    for(const item of cases){
      const row={preset:item.preset,mode:item.mode,host:'web',viewport:{width,height,dpr},status:'HOLD',errors:[]};
      report.rows.push(row);
      const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',serviceWorkers:'block'});
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      page.on('pageerror',e=>{row.errors.push(e.message);report.errors.push(item.preset+': '+e.message);});
      page.on('request',r=>{
        if(/^https?:/i.test(r.url())&&!r.url().startsWith(site.origin+'/')){
          row.errors.push('external:'+r.url());report.external.push(item.preset+': '+r.url());
        }
      });
      await page.route('**/*',route=>{
        const url=route.request().url();
        return /^https?:/i.test(url)&&!url.startsWith(site.origin+'/')?route.abort():route.continue();
      });
      try{
        await page.goto(site.origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
        await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,model);
        await selectPreset(page,item.preset,true);
        row.selectedPreset=await page.getByTestId('preset-select').inputValue();
        assert.equal(row.selectedPreset,item.preset,'exact authorized authored stock selected');

        const canvas=page.getByTestId('simulation-canvas');
        const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.thermalRendered||'null'));
        await page.waitForFunction(({mode})=>{
          const s=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.thermalRendered||'null');
          return !!s&&Number.isFinite(s.outerTime)&&s.mode===mode;
        },{mode:item.mode});
        const before=await read();
        row.initialState=before;
        assert.equal(before.mode,item.mode,'exact preset mode');
        assert.equal(before.outerTime,0,'read-only frame must be the authored t=0 state');

        const panel=page.getByTestId('right-control-panel');
        if(!(await panel.isVisible())){
          await page.getByTestId('btn-tools-parameter-panel').click();
          await panel.waitFor({state:'visible'});
        }
        await page.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        const screenshotName=item.preset+'-1024x768-dpr2.png';
        const png=await page.screenshot({path:path.join(out,screenshotName),fullPage:false});
        row.screenshot={file:screenshotName,bytes:png.length,sha256:hash(png)};

        const dom=await page.evaluate(()=>{
          const c=document.querySelector('[data-testid="simulation-canvas"]');
          const p=document.querySelector('[data-testid="right-control-panel"]');
          const rect=e=>{const r=e.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
          const cr=rect(c),pr=p?rect(p):null;
          const left=pr?Math.max(cr.left,pr.left):0,right=pr?Math.min(cr.right,pr.right):0;
          const top=pr?Math.max(cr.top,pr.top):0,bottom=pr?Math.min(cr.bottom,pr.bottom):0;
          const overlap={left,top,right,bottom,width:Math.max(0,right-left),height:Math.max(0,bottom-top)};
          const samples=[];let rawInterval=null;
          if(overlap.width>0&&overlap.height>0){
            const ctx=c.getContext('2d',{willReadFrequently:true});
            const x0=Math.max(0,Math.floor((overlap.left-cr.left)*c.width/cr.width));
            const y0=Math.max(0,Math.floor((overlap.top-cr.top)*c.height/cr.height));
            const x1=Math.min(c.width,Math.ceil((overlap.right-cr.left)*c.width/cr.width));
            const y1=Math.min(c.height,Math.ceil((overlap.bottom-cr.top)*c.height/cr.height));
            const area=ctx.getImageData(x0,y0,x1-x0,y1-y0).data;
            const bins={over27:0,over55:0,over85:0,chromatic25:0,maxChannel:0};
            for(let i=0;i<area.length;i+=4){
              const max=Math.max(area[i],area[i+1],area[i+2]),min=Math.min(area[i],area[i+1],area[i+2]);
              bins.maxChannel=Math.max(bins.maxChannel,max);
              if(max>27)bins.over27++;
              if(max>55)bins.over55++;
              if(max>85)bins.over85++;
              if(max-min>25)bins.chromatic25++;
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
              samples.push({css:{x,y},canvasPixel:{x:ix,y:iy,rgba:pixel},
                stack:{topTag:topEl?.tagName??null,
                  topTestId:topEl?.closest('[data-testid]')?.getAttribute('data-testid')??null,
                  panelIndex,canvasIndex,panelBeforeCanvas:panelIndex>=0&&canvasIndex>panelIndex,
                  stackTestIds:stack.slice(0,6).map(e=>e.getAttribute('data-testid')||e.tagName)}});
            }
          }
          const style=p?getComputedStyle(p):null,chain=[];
          for(let e=p;e&&chain.length<8;e=e.parentElement){
            const s=getComputedStyle(e);
            chain.push({tag:e.tagName,testId:e.getAttribute('data-testid'),opacity:s.opacity,
              backgroundColor:s.backgroundColor,backdropFilter:s.backdropFilter,filter:s.filter,
              mixBlendMode:s.mixBlendMode,position:s.position,zIndex:s.zIndex});
          }
          return {canvas:{rect:cr,width:c.width,height:c.height,dpr:window.devicePixelRatio},
            panel:{present:!!p,visible:!!(p&&p.getClientRects().length),rect:pr,
              style:style?{backgroundColor:style.backgroundColor,opacity:style.opacity,
                backdropFilter:style.backdropFilter,filter:style.filter,
                mixBlendMode:style.mixBlendMode,position:style.position,zIndex:style.zIndex}:null,
              ancestorPaintChain:chain},overlap,rawInterval,samples};
        });
        row.dom=dom;
        assert.equal(dom.canvas.dpr,dpr,'exact DPR2 capture');
        assert.ok(dom.panel.visible,'actual visible inspector is required');
        assert.ok(dom.overlap.width>0&&dom.overlap.height>0,'actual measured panel/canvas overlap is required');
        assert.ok(dom.samples.length===9,'nine raw/capture samples must lie within the exact measured overlap');
        assert.ok(dom.samples.some(s=>s.stack.panelBeforeCanvas),
          'the DOM hit stack must independently establish inspector foreground order');
        assert.ok(dom.samples.some(s=>s.canvasPixel.rgba[3]>0),
          'actual renderer pixel data must exist beneath the inspector');
        assert.ok(dom.rawInterval&&dom.rawInterval.total>0,'raw overlap RGBA interval must be recorded');

        const directRaw=Buffer.from((await canvas.evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64');
        const rawImage=item.preset+'-exact-raw-canvas.png';
        fs.writeFileSync(path.join(out,rawImage),directRaw);
        row.rawCanvas={file:rawImage,bytes:directRaw.length,sha256:hash(directRaw)};

        const screenPixels=await page.evaluate(async({base64,points})=>{
          const image=new Image();image.src='data:image/png;base64,'+base64;await image.decode();
          const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
          const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
          const sx=c.width/window.innerWidth,sy=c.height/window.innerHeight;
          return points.map(point=>{
            const x=Math.max(0,Math.min(c.width-1,Math.floor(point.css.x*sx)));
            const y=Math.max(0,Math.min(c.height-1,Math.floor(point.css.y*sy)));
            return{css:point.css,screenshotPixel:{x,y,rgba:Array.from(ctx.getImageData(x,y,1,1).data)}};
          });
        },{base64:png.toString('base64'),points:dom.samples});
        const raw={source,preset:item.preset,viewport:{width,height,dpr},canvas:dom.canvas,
          panel:dom.panel,overlap:dom.overlap,rawInterval:dom.rawInterval,
          samples:dom.samples.map((s,i)=>({...s,screenshotPixel:screenPixels[i].screenshotPixel}))};
        const rawText=JSON.stringify(raw,null,2)+'\n';
        const rawFile=item.preset+'-overlap-pixels.json';
        fs.writeFileSync(path.join(out,rawFile),rawText);
        row.rawPixels={file:rawFile,bytes:Buffer.byteLength(rawText),sha256:hash(Buffer.from(rawText))};

        const panelStyle=dom.panel.style;
        const chainAmbiguous=dom.panel.ancestorPaintChain.some(e=>Number(e.opacity)<1||
          e.backdropFilter!=='none'||e.filter!=='none'||e.mixBlendMode!=='normal');
        const bgParts=panelStyle.backgroundColor.match(/^rgba?\(([^)]+)\)$/)?.[1]
          .split(',').map(x=>Number.parseFloat(x.trim()));
        const alpha=bgParts?.length===4?bgParts[3]:1;
        const opaque=Boolean(bgParts?.length>=3&&alpha>=0.999&&Number(panelStyle.opacity)===1&&!chainAmbiguous);
        const surfaceSamples=dom.samples.filter(s=>s.stack.topTestId==='right-control-panel');
        if(opaque&&surfaceSamples.length){
          const rgb=panelStyle.backgroundColor.match(/^rgba?\(([^)]+)\)$/)?.[1]
            .split(',').slice(0,3).map(x=>Number.parseFloat(x.trim()));
          if(rgb){
            const deltas=surfaceSamples.map(s=>{
              const actual=screenPixels.find(p=>p.css.x===s.css.x&&p.css.y===s.css.y)?.screenshotPixel.rgba;
              return actual?Math.max(...rgb.map((v,i)=>Math.abs(v-actual[i]))):null;
            }).filter(Number.isFinite);
            row.foregroundColorCheck=deltas.length
              ?{classification:'OPAQUE_PANEL_PIXEL_COMPARISON',backgroundRGB:rgb,
                maxChannelDelta:Math.max(...deltas),samples:deltas.length}
              :{classification:'UNKNOWN',reason:'No screenshot samples mapped to the panel surface.'};
          }else row.foregroundColorCheck={classification:'UNKNOWN',reason:'Panel background CSS color was ambiguous.'};
        }else row.foregroundColorCheck={classification:'UNKNOWN',
          reason:chainAmbiguous?'Alpha/backdrop/filter/blend makes panel RGB attribution ambiguous.'
            :'Samples are not unambiguous opaque panel-surface pixels.'};
        row.foregroundOrder=dom.samples.some(s=>s.stack.panelBeforeCanvas)
          ?'PANEL_BEFORE_CANVAS_IN_REAL_DOM_STACK':'UNKNOWN';
        row.thresholdInterpretation={
          thresholds:{maxRGBChannelGreaterThan:[27,55,85],chromaticDifferenceGreaterThan:25},
          counts:{over27:dom.rawInterval.over27,over55:dom.rawInterval.over55,
            over85:dom.rawInterval.over85,chromatic25:dom.rawInterval.chromatic25},
          note:'Counts describe pixels in the raw WebGL/canvas backing underneath the measured inspector intersection; they do not by themselves determine whether the screenshot foreground obscures meaningful content.'
        };

        assert.deepEqual(await read(),before,'read-only capture must preserve exact initial rendered state');
        assert.deepEqual(row.errors,[],'no browser errors or cross-origin requests');
        row.status='PASS_SCOPED_RAW_FOREGROUND_MEASURED';
      }catch(error){
        row.error=String(error.stack??error);
        const hold=item.preset+'-HOLD.png';
        await page.screenshot({path:path.join(out,hold)}).catch(()=>{});
      }finally{
        await context.close();
        fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
      }
    }
    if(report.rows.length===cases.length&&report.rows.every(r=>r.status==='PASS_SCOPED_RAW_FOREGROUND_MEASURED')&&
      report.errors.length===0&&report.external.length===0)report.status='PASS_SCOPED_RAW_FOREGROUND_MEASURED';
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  }finally{
    await browser.close();
    await new Promise(resolve=>site.server.close(resolve));
  }
  console.log(JSON.stringify(report.rows.map(({preset,status,error,foregroundOrder,foregroundColorCheck,thresholdInterpretation})=>
    ({preset,status,error,foregroundOrder,foregroundColorCheck,thresholdInterpretation}))));
  if(report.status!=='PASS_SCOPED_RAW_FOREGROUND_MEASURED')process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1;});
