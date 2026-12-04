import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const model='em-induction-double-rod';
const preset='single-rod-capacitor';
const productSha='3ea46442ecb579a0262b42d69b08e36597198d95';
const expectedDistSha='8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb';
const expectedIndexSha='4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd';
const dist='apps/web/dist';
const out='artifacts/requalification-e04-capacitor-follow';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
assert.equal(build.distSha256,digest(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,digest(fs.readFileSync(dist+'/index.html')));
assert.equal(build.source,productSha,'Use the exact previously-qualified capacitor product source');
assert.equal(build.distSha256,expectedDistSha,'Archived product dist must retain exact expected bytes');
assert.equal(build.indexSha256,expectedIndexSha,'Archived product index must retain exact expected bytes');
assert.equal(git(['merge-base',build.source,source]),build.source,'Current test-only source must descend from the product build');
const changedPaths=git(['diff','--name-only',build.source,source]).split('\n').filter(Boolean);
assert.ok(changedPaths.every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)),
  'Follow-only test source may not include production/shared changes: '+JSON.stringify(changedPaths));
fs.mkdirSync(out,{recursive:true});
const report={
  source,productSha,preset,build,browser:null,
  scope:'One follow-only missing E04 capacitor control: verify the physical rod stays screen-anchored while rod1 reference frame follows a real physical run. Does not rerun or replace A/B/C/D, responsive matrix, analytics, keyframes, layer restoration, video, scope, 3D, or return-to-2D controls.',
  layout:null,
  measurement:{
    source:'Direct in-page simulation Canvas 2D getImageData RGBA sampled during real requestAnimationFrame callbacks; page screenshots are separate composited visual evidence.',
    pageBand:{topInclusive:225,bottomExclusive:253,referenceCanvasRect:{left:49,top:49,width:1232,height:672},mapping:'compute backing rows/columns from the measured Canvas bounding rect and backing-size/CSS-size ratios'},
    mask:'G>=170, B>=175, G-R>=23, B-R>=26',
    denseColumnSupport:'at least 27 of 28 pixels in the conductor band',
    grouping:'one contiguous qualifying column cluster; report its pixel-weighted centroid across all cluster columns, never the strongest/best column',
    expectedPageColumns:{rod1:[519,530],ground:[595,606],negativeControlShiftPx:76},
    maxFollowDriftCssPx:2
  },
  status:'NOT_RUN',ground:null,rod1:null,follow:null,
  screenshots:[],errors:[],consoleErrors:[],externalRequests:[]
};
let browser,server;
const addShot=async(page,name)=>{
  const file=name+'.png',full=path.join(out,file);
  const bytes=await page.screenshot({path:full});
  const item={file,sha256:digest(bytes),bytes:bytes.length,
    source:'Playwright page screenshot, composited browser page including any DOM overlays; not a raw Canvas or RGBA dump.'};
  report.screenshots.push(item);return item;
};
try{
  const started=await startDistServer();server=started.server;const origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
  page.setDefaultTimeout(18000);
  await page.addInitScript(()=>{
    window.__pfE04Follow={active:false,samples:[],frame:0};
  });
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.externalRequests.push(r.url());});
  await page.goto(origin+'/PhysForge/?model='+model);
  await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
  const selector=page.getByTestId('preset-select');
  await selector.selectOption(preset);
  assert.equal(await selector.inputValue(),preset);
  const canvas=page.getByTestId('simulation-canvas');
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const readView=async()=>JSON.parse(await canvas.getAttribute('data-induction-view')||'null');
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await page.waitForFunction(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    const s=JSON.parse(c?.dataset.inductionRendered||'null');
    return s?.rodMode==='single'&&s?.v1===4&&s?.magneticB===2&&s?.railWidth===1&&s?.t===0;
  },undefined,{timeout:10000});
  const initial=await read();
  assert.equal(initial.rodMode,'single');
  assert.equal(initial.magneticB,2);
  assert.equal(initial.railWidth,1);
  assert.equal(initial.t,0);
  await settle();
  const pageLayout=await page.evaluate(()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    const r=c.getBoundingClientRect();
    return {viewport:{width:innerWidth,height:innerHeight},devicePixelRatio,
      canvas:{left:r.left,top:r.top,width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height}};
  });
  report.layout=pageLayout;
  assert.deepEqual(pageLayout.viewport,{width:1280,height:720},'preserve the exact 1280x720 single-preset layout');
  assert.ok(Math.abs(pageLayout.canvas.left-49)<=0.5&&Math.abs(pageLayout.canvas.top-49)<=0.5&&
    Math.abs(pageLayout.canvas.width-1232)<=0.5&&Math.abs(pageLayout.canvas.height-672)<=0.5,
    'Use the measured 1280x720 canvas rect origin (49,49) and size (1232x672); map page bands through its backing/CSS ratios: '+JSON.stringify(pageLayout));

  await page.evaluate(()=>{
    const scan=()=>{
      const c=document.querySelector('[data-testid=simulation-canvas]');
      const ctx=c?.getContext('2d');
      if(!c||!ctx)throw new Error('Actual simulation Canvas 2D backing buffer unavailable');
      const w=c.width,h=c.height,rect=c.getBoundingClientRect();
      const y0=Math.floor((225-rect.top)*h/rect.height);
      const y1=Math.ceil((253-rect.top)*h/rect.height);
      const rows=y1-y0;
      const data=ctx.getImageData(0,0,w,h).data;
      const support=new Uint16Array(w);
      for(let x=0;x<w;x++){
        let n=0;
        for(let y=y0;y<y1;y++){
          const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2];
          if(g>=170&&b>=175&&g-r>=23&&b-r>=26)n++;
        }
        support[x]=n;
      }
      const required=Math.ceil(rows*27/28),groups=[];
      let x=0;
      while(x<w){
        if(support[x]<required){x++;continue;}
        const left=x;
        while(x+1<w&&support[x+1]>=required)x++;
        const right=x;
        let weight=0,weighted=0,matchingPixels=0;
        for(let j=left;j<=right;j++){
          const count=support[j];
          weight+=count;weighted+=j*count;matchingPixels+=count;
        }
        const sx=rect.left+left*rect.width/w;
        
        groups.push({leftBufferColumn:left,rightBufferColumn:right,widthColumns:right-left+1,
          leftPagePixelColumn:sx,rightPagePixelColumn:rect.left+right*rect.width/w,
          weightedCentroidPagePixelColumn:rect.left+(weighted/weight)*rect.width/w,
          supportByColumn:Array.from(support.slice(left,right+1)),matchingPixels});
        x++;
      }
      const state=JSON.parse(c.dataset.inductionRendered||'null');
      const view=JSON.parse(c.dataset.inductionView||'null');
      return {wallMs:performance.now(),stateT:state?.t??null,x1:state?.x1??null,
        rect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},
        backing:{width:w,height:h},screenBand:{topInclusive:225,bottomExclusive:253},
        canvasBand:{topInclusive:y0,bottomExclusive:y1,rows,requiredSupport:required},
        mask:'G>=170, B>=175, G-R>=23, B-R>=26',
        qualifyingClusters:groups,view};
    };
    window.__pfE04FollowMeasure=scan;
    window.__pfE04FollowStart=()=>{
      const c=window.__pfE04Follow;c.samples=[];c.active=true;c.frame=0;
      const tick=()=>{
        if(!c.active)return;
        c.frame++;
        if(c.frame%2===0){
          try{c.samples.push(scan());}
          catch(error){c.samples.push({wallMs:performance.now(),error:String(error)});}
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    window.__pfE04FollowStop=()=>{window.__pfE04Follow.active=false;return window.__pfE04Follow.samples.slice();};
  });
  const measure=()=>page.evaluate(()=>window.__pfE04FollowMeasure());
  const validateRaster=(m,label,expectedColumns)=>{
    assert.equal(m.canvasBand.rows,28,label+' must measure exactly the 28-row conductor band: '+JSON.stringify(m));
    assert.equal(m.canvasBand.requiredSupport,27,label+' must require support in at least 27/28 rows');
    assert.equal(m.qualifyingClusters.length,1,label+' must isolate exactly one contiguous conductor cluster: '+JSON.stringify(m));
    const c=m.qualifyingClusters[0];
    assert.ok(Math.abs(c.leftPagePixelColumn-expectedColumns[0])<=0.51,label+' left boundary must match the reviewed page columns: '+JSON.stringify(c));
    assert.ok(Math.abs(c.rightPagePixelColumn-expectedColumns[1])<=0.51,label+' right boundary must match the reviewed page columns: '+JSON.stringify(c));
    assert.ok(Number.isFinite(c.weightedCentroidPagePixelColumn),label+' must have a weighted centroid');
    return c;
  };

  const toolMenu=page.getByTestId('btn-tools-menu');
  await toolMenu.click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=tools-menu]')),undefined,{timeout:8000});
  const frameSelect=page.getByTestId('select-reference-frame');
  assert.equal(await frameSelect.count(),1,'applicable reference-frame selector is actually available');
  const frameOptions=await frameSelect.locator('option').evaluateAll(xs=>xs.map(x=>({value:x.value,label:x.textContent})));
  assert.ok(frameOptions.some(x=>x.value==='ground'));
  assert.ok(frameOptions.some(x=>x.value==='rod1'&&/杆 1 随动参考系/.test(x.label||'')));
  const groundSelector=await frameSelect.inputValue();
  assert.equal(groundSelector,'ground','negative control starts in the ground frame');
  await toolMenu.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  await page.getByTestId('btn-reset-view').click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent?.trim()==='100%',undefined,{timeout:8000});
  await settle();

  const play=page.getByTestId('btn-play-pause');
  await play.click();
  await page.waitForFunction(()=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=0.45,undefined,{timeout:10000});
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await settle();
  const groundState=await read();
  assert.ok(groundState.t>=0.45&&groundState.t<0.60,'pause in the same near-0.5-second observation window');
  const groundView=await readView();
  assert.ok(groundView,'ground camera transform must be available in the rendered canvas');
  const groundRaw=await measure();
  const groundRod=validateRaster(groundRaw,'ground negative control',[595,606]);
  const groundShot=await addShot(page,'01-ground-paused-negative-control');
  report.ground={selector:groundSelector,state:groundState,view:groundView,rawCanvasRaster:groundRaw,
    weightedCentroidPagePixelColumn:groundRod.weightedCentroidPagePixelColumn,screenshot:groundShot};

  await toolMenu.click();
  await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=tools-menu]')),undefined,{timeout:8000});
  await frameSelect.selectOption('rod1');
  await page.waitForFunction(()=>document.querySelector('[data-testid=select-reference-frame]')?.value==='rod1',undefined,{timeout:8000});
  const rodSelector=await frameSelect.inputValue();
  assert.equal(rodSelector,'rod1');
  await toolMenu.click();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=tools-menu]'),undefined,{timeout:8000});
  await settle();
  const rodState=await read();
  assert.deepEqual(rodState,groundState,'changing reference frame cannot change the physical state');
  const rodView=await readView();
  assert.ok(rodView&&JSON.stringify(rodView)!==JSON.stringify(groundView),
    'rod-1 reference frame must render its own camera transform');
  const rodRaw=await measure();
  const rodCluster=validateRaster(rodRaw,'rod-1 paused conductor',[519,530]);
  const negativeControlShift=groundRod.weightedCentroidPagePixelColumn-rodCluster.weightedCentroidPagePixelColumn;
  assert.ok(Math.abs(negativeControlShift-76)<=3,
    'ground negative control must sit about 76 CSS px right of rod-1: '+negativeControlShift);
  const rodShot=await addShot(page,'02-rod1-paused-start');
  report.rod1={selector:rodSelector,state:rodState,view:rodView,rawCanvasRaster:rodRaw,
    weightedCentroidPagePixelColumn:rodCluster.weightedCentroidPagePixelColumn,groundMinusRod1CssPx:negativeControlShift,screenshot:rodShot};

  const startState=await read();
  const startRaster=await measure();
  const startCluster=validateRaster(startRaster,'rod-1 follow start',[519,530]);
  const startCentroid=startCluster.weightedCentroidPagePixelColumn;
  await page.evaluate(()=>window.__pfE04FollowStart());
  await play.click();
  await page.waitForFunction(t=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t)>=t,
    startState.t+0.45,{timeout:10000});
  await play.click();
  await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
  await page.evaluate(()=>window.__pfE04FollowStop());
  await settle();
  const endState=await read();
  const endRaster=await measure();
  const endCluster=validateRaster(endRaster,'rod-1 follow end',[519,530]);
  const samples=await page.evaluate(()=>window.__pfE04Follow.samples.slice());
  const validSamples=samples.filter(s=>!s.error&&Number.isFinite(s.stateT)&&s.stateT>startState.t+0.02&&s.stateT<endState.t);
  for(let i=0;i<validSamples.length;i++){
    validateRaster(validSamples[i],'rod-1 RAF sample '+i,[519,530]);
  }
  assert.ok(validSamples.length>=8,'at least eight direct RGBA RAF samples required: '+validSamples.length);
  const allCentroids=[startCentroid,...validSamples.map(s=>s.qualifyingClusters[0].weightedCentroidPagePixelColumn),endCluster.weightedCentroidPagePixelColumn];
  const minCentroid=Math.min(...allCentroids),maxCentroid=Math.max(...allCentroids);
  const maxFollowDrift=Math.max(...allCentroids.map(x=>Math.abs(x-startCentroid)));
  const followDuration=endState.t-startState.t;
  const rodDisplacement=endState.x1-startState.x1;
  const followShot=await addShot(page,'03-rod1-follow-paused-end');
  report.follow={startState,endState,simulationDurationS:followDuration,rod1WorldDisplacementM:rodDisplacement,
    startRaster,samples,endRaster,startCentroidPixelColumn:startCentroid,endCentroidPixelColumn:endCluster.weightedCentroidPagePixelColumn,
    observedCentroidRangePagePixelColumn:[minCentroid,maxCentroid],maxDriftFromStartCssPx:maxFollowDrift,
    cameraTransformStart:startRaster.view,cameraTransformSamples:validSamples.map(s=>s.view),
    cameraTransformEnd:endRaster.view,screenshot:followShot,
    passed:followDuration>=0.45&&rodDisplacement>0.5&&validSamples.length>=8&&maxFollowDrift<=2};
  assert.ok(followDuration>=0.45,'follow interval must last at least 0.45 simulation seconds');
  assert.ok(rodDisplacement>0.5,'physical rod must move in the ground frame during follow');
  assert.ok(maxFollowDrift<=2,'corrected conductor centroid must remain within 2 CSS px: '+maxFollowDrift);
  assert.deepEqual(report.errors,[],'no page errors');
  assert.deepEqual(report.consoleErrors,[],'no console errors');
  assert.deepEqual(report.externalRequests,[],'offline product cannot issue external requests');
  report.status='PASS_FOLLOW_ONLY_WITNESS';
}catch(error){
  report.status='FAIL';
  report.errors.push(String(error?.stack??error));
  throw error;
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
