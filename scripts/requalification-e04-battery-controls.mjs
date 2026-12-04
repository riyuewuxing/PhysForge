import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const repoSource='2e12d32c43afb3966e96e6c4307c3b8a67ad0c40';
const distHash='8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb';
const indexHash='4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd';
const storyBlob='1ecc4d3e70021799c6877de2c0a84371379e08d8';
const dist='apps/web/dist',out='artifacts/requalification-e04-battery-controls';
const model='em-induction-double-rod',preset='single-rod-battery-drive';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);
  return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
const dependencyPaths=[
  'apps/web/src/App.tsx','apps/web/src/components/SimulationStage.tsx','apps/web/src/stage/ThreeStage.tsx',
  'apps/web/src/stage/planarFlagshipScenes.ts','apps/web/src/stage/AutoFbdOverlay.tsx',
  'apps/web/src/components/ExportStudioDrawer.tsx','packages/export-studio/src/svgRenderer.ts',
  'simulations/em-induction-double-rod/plugin.ts','simulations/em-induction-double-rod/engine.ts',
  'simulations/em-induction-double-rod/diagramGeometry.ts','simulations/em-induction-double-rod/visualStyle.ts',
  'simulations/em-induction-double-rod/viewport.ts','simulations/em-induction-double-rod/storyDecks.ts',
  'pnpm-lock.yaml'
];
fs.mkdirSync(out,{recursive:true});
const report={source,repoSource,model,preset,build:null,browser:null,status:'NOT_RUN',
  productionScope:'Recording/analytics/matrix and existing controls reused, not repeated. Actual missing battery scope selection, rod-1 reference, WebGL return, H77 Auto-FBD and worksheet SVG only.',
  priorEvidence:{buildRun:47387986960,buildArtifact:15868569173,directed:15869497556,video:15875917271},
  reused:['single-rod preset selection','battery parameter sliders and resulting physics/energy','single Step and Reset','1×/2×/return',
    'four native layer restoration checks','2D mouse pan/zoom and reset','fullscreen entry/exit path from the 20 earlier matrix rows','actual native clip, no 16-second playback rerun'],
  applicability:{story:null,externalForceHandle:'Not present at this preset default F_ext=0; direction and source are covered by existing battery controls. No external-force variant entered.',
    sharedOfflineL3:'Independent eventual gate, not repeated in this battery route.'},
  dependencies:{},phase:{},svg:null,referenceFrame:null,scope:null,autoFbd:null,spatial3d:null,
  screenshots:[],holds:[],failures:[],pageErrors:[],consoleErrors:[],externalRequests:[]
};
let browser,server,page,firstError;
const phase=async (name,fn)=>{
  report.phase[name]='STARTED';
  try{await fn();report.phase[name]='COMPLETED';}
  catch(e){report.phase[name]='FAILED';report.failures.push({phase:name,error:String(e?.stack??e)});throw e;}
};
try{
  await phase('exact archived product',async()=>{
    const build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
    report.build=build;
    assert.equal(build.source,repoSource);
    assert.equal(build.distSha256,distHash);
    assert.equal(build.indexSha256,indexHash);
    assert.equal(digest(JSON.stringify(walk(dist))),distHash);
    assert.equal(digest(fs.readFileSync(dist+'/index.html')),indexHash);
    assert.equal(git(['merge-base',repoSource,source]),repoSource);
    const paths=git(['diff','--name-only',repoSource,source]).split('\n').filter(Boolean);
    assert.ok(paths.every(p=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(p)));
    for(const p of dependencyPaths){
      const from=git(['rev-parse',repoSource+':'+p]),current=git(['rev-parse',source+':'+p]);
      assert.equal(current,from,'same product dependency blob: '+p);
      report.dependencies[p]=current;
    }
    const storyPath='simulations/em-induction-double-rod/storyDecks.ts';
    assert.equal(report.dependencies[storyPath],storyBlob);
    const story=fs.readFileSync(storyPath,'utf8');
    assert.equal([...story.matchAll(/modelId: 'em-induction-double-rod'/g)].length,1);
    assert.ok(story.includes('e04-double-rod-energy')&&story.includes("rodMode: 'double', circuitLoad: 'resistor'")&&
      [...story.matchAll(/paramPatch: doubleRod/g)].length===3);
    report.applicability.story={status:'NOT_APPLICABLE',id:'e04-double-rod-energy',storyBlob,
      reason:'The only stock E04 deck applies rodMode=double and circuitLoad=resistor in all three beats, not the single-rod-battery-drive preset. No out-of-scope Story launched.'};
  });
  const started=await startDistServer();server=started.server;
  browser=await launchBrowser();report.browser=browser.version();
  page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.consoleErrors.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(started.origin+'/'))report.externalRequests.push(r.url());});
  const addShot=async(name,locator=null)=>{
    const file=name+'.png',dest=path.join(out,file);
    const png=locator?await locator.screenshot({path:dest}):await page.screenshot({path:dest});
    report.screenshots.push({file,bytes:png.length,sha256:digest(png),source:'Actual Chromium screenshot of the live composited view; not raw canvas RGBA.'});
    return file;
  };
  const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const canvas=page.getByTestId('simulation-canvas');
  const read=async()=>JSON.parse(await canvas.getAttribute('data-induction-rendered')||'null');
  const view=async()=>JSON.parse(await canvas.getAttribute('data-induction-view')||'null');
  const toolMenu=page.getByTestId('tools-menu'),toolButton=page.getByTestId('btn-tools-menu');
  const openTools=async()=>{
    if(!await toolMenu.count())await toolButton.click();
    await toolMenu.waitFor({state:'visible'});
  };
  const closeTools=async()=>{
    if(await toolMenu.count())await toolButton.click();
    await toolMenu.waitFor({state:'detached'});
  };
  const play=page.getByTestId('btn-play-pause');
  const frameSelect=page.getByTestId('select-reference-frame');
  await phase('battery fixture',async()=>{
    await page.goto(started.origin+'/PhysForge/?model='+model);
    await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m&&
      document.querySelector('[data-testid=preset-select]'),model,{timeout:15000});
    const selector=page.getByTestId('preset-select');
    await selector.selectOption(preset);
    assert.equal(await selector.inputValue(),preset);
    await page.waitForFunction(()=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null');
      return s?.rodMode==='single'&&s?.t===0&&s?.x1===1&&s?.v1===0&&s?.current===3&&s?.magneticB===1.5&&s?.railWidth===1;
    },undefined,{timeout:12000});
    await page.getByTestId('btn-reset-view').click();
    await settle();
    report.fixture={physicalState:await read(),view:await view(),theme:await page.locator('html').getAttribute('data-theme'),
      speed:await page.getByLabel('播放倍速').inputValue(),pauseLabel:await play.getAttribute('aria-label')};
    assert.equal(report.fixture.theme,'chalkboard');
    assert.equal(report.fixture.speed,'1');
    assert.equal(report.fixture.pauseLabel,'运行');
    await addShot('01-battery-ground-initial');
  });

  await phase('worksheet SVG actual local download',async()=>{
    const stateBefore=await read(),viewBefore=await view();
    await page.getByTestId('btn-export-studio').click();
    const drawer=page.getByTestId('export-studio-drawer');
    await drawer.waitFor({state:'visible'});
    const preview=page.getByTestId('svg-preview-box');
    await preview.locator('svg').waitFor({state:'visible'});
    const downloadPromise=page.waitForEvent('download',{timeout:12000});
    await page.getByTestId('btn-download-svg').click();
    const download=await downloadPromise;
    assert.equal(await download.failure(),null);
    assert.equal(download.suggestedFilename(),model+'-diagram.svg');
    const file='02-battery-native-download.svg',dest=path.join(out,file);
    await download.saveAs(dest);
    const raw=fs.readFileSync(dest),xml=raw.toString('utf8');
    const picture=await page.evaluate(svg=>{
      const d=new DOMParser().parseFromString(svg,'image/svg+xml'),root=d.documentElement;
      const toLine=el=>({
        x0:+el.getAttribute('x1'),y0:+el.getAttribute('y1'),x1:+el.getAttribute('x2'),y1:+el.getAttribute('y2'),
        stroke:el.getAttribute('stroke'),strokeWidth:+el.getAttribute('stroke-width'),arrow:el.getAttribute('marker-end')
      });
      const lines=[...root.children].filter(el=>el.localName==='line').map(toLine);
      const horizontal=l=>Math.abs(l.y0-l.y1)<=0.01;
      const vertical=l=>Math.abs(l.x0-l.x1)<=0.01;
      const size=l=>Math.hypot(l.x1-l.x0,l.y1-l.y0);
      const plates=lines.filter(l=>horizontal(l)&&size(l)>10&&size(l)<36&&[1.6,2.6].includes(l.strokeWidth))
        .map(l=>({...l,length:size(l)})).sort((a,b)=>a.y0-b.y0);
      const rails=lines.filter(l=>horizontal(l)&&size(l)>200&&l.strokeWidth===2).sort((a,b)=>a.y0-b.y0);
      const rods=lines.filter(l=>vertical(l)&&size(l)>60&&l.strokeWidth===3);
      const arrows=lines.filter(l=>l.arrow);
      const railArrowSlope=rail=>{
        if(!rail)return null;
        const ar=arrows.find(l=>horizontal(l)&&Math.abs(l.y0-rail.y0)<=.02);
        return ar?ar.x1-ar.x0:null;
      };
      const leads=lines.filter(l=>vertical(l)&&l.strokeWidth===1.5);
      const contact=(lead,plate,rail)=>Boolean(lead&&plate&&rail&&
        Math.abs(lead.x0-(plate.x0+plate.x1)/2)<=.02&&
        Math.abs(Math.min(lead.y0,lead.y1)-Math.min(plate.y0,rail.y0))<=.02&&
        Math.abs(Math.max(lead.y0,lead.y1)-Math.max(plate.y0,rail.y0))<=.02);
      const upperLead=leads.some(l=>contact(l,plates[0],rails[0]));
      const lowerLead=leads.some(l=>contact(l,plates[1],rails[1]));
      const previewEl=document.querySelector('[data-testid=svg-preview-box] svg');
      return {isSvg:root.localName==='svg'&&!d.querySelector('parsererror'),title:root.querySelector('title')?.textContent??null,
        viewBox:root.getAttribute('viewBox'),lineCount:lines.length,plates,rails,rods,leads,upperLead,lowerLead,
        railArrowDx:{upper:railArrowSlope(rails[0]),lower:railArrowSlope(rails[1])},
        loadLabels:[...root.querySelectorAll('text')].map(el=>el.textContent.trim()),
        localOnly:!root.querySelector('script,image,foreignObject')&&!/[\"']https?:\/\//.test(svg.replace('http://www.w3.org/2000/svg','')),
        previewMatchesShapeCount:Boolean(previewEl&&previewEl.querySelectorAll('line').length===root.querySelectorAll('line').length),
        previewBox:previewEl?{width:previewEl.getBoundingClientRect().width,height:previewEl.getBoundingClientRect().height}:null};
    },xml);
    report.svg={file,downloadName:download.suggestedFilename(),bytes:raw.length,sha256:digest(raw),state:stateBefore,picture,
      polarity:null,preview:null,restoredPausedState:null};
    report.svg.preview=await addShot('03-export-studio-battery-vector-original',preview);
    await page.getByTestId('btn-close-export-studio').click();
    await drawer.waitFor({state:'detached'});await settle();
    assert.deepEqual(await read(),stateBefore,'opening/download/closing export does not alter engine state');
    assert.deepEqual(await view(),viewBefore,'export studio does not alter camera');
    report.svg.restoredPausedState=true;
    assert.ok(picture.isSvg&&picture.localOnly&&picture.previewMatchesShapeCount&&picture.lineCount>30);
    assert.equal(picture.viewBox,'0 0 720 380');
    assert.ok(picture.loadLabels.includes('E')&&!picture.loadLabels.some(x=>x==='C'||x==='R'));
    assert.equal(picture.rods.length,1);assert.equal(picture.rails.length,2);assert.equal(picture.plates.length,2);
    assert.ok(picture.upperLead&&picture.lowerLead,'actual vector battery terminals lead to both rails');
    assert.ok(picture.railArrowDx.upper>0&&picture.railArrowDx.lower<0,
      'actual worksheet current leaves the upper terminal and returns to the lower: '+JSON.stringify(picture.railArrowDx));
    const correct=picture.plates[0].length>picture.plates[1].length;
    report.svg.polarity={longIsPositive:true,expectedLongPlate:'upper; conventional current leaves the powered battery on upper rail',
      observedLongPlate:correct?'upper':'lower',passing:correct};
    if(!correct)report.holds.push('BATTERY_WORKSHEET_SVG_POLARITY_REVERSED_VS_CURRENT_AND_LIVE_CANVAS');
  });

  await phase('ground to rod1 and return during genuine early battery motion',async()=>{
    await page.evaluate(()=>{
      const inspect=()=>{
        const c=document.querySelector('[data-testid=simulation-canvas]'),ctx=c?.getContext('2d');
        if(!ctx)throw new Error('actual 2D Canvas RGBA unavailable');
        const r=c.getBoundingClientRect(),sx=c.width/r.width,sy=c.height/r.height;
        const start=Math.floor((145-r.left)*sx),finish=Math.ceil((890-r.left)*sx),w=finish-start;
        const bands=[[235,266],[363,394]],hits=[];
        for(const [top,bottom] of bands){
          const y0=Math.floor((top-r.top)*sy),y1=Math.ceil((bottom-r.top)*sy),h=y1-y0;
          const a=ctx.getImageData(start,y0,w,h).data;
          const counts=new Uint8Array(w);
          for(let x=0;x<w;x++)for(let y=0;y<h;y++){
            const p=(y*w+x)*4,R=a[p],G=a[p+1],B=a[p+2];
            if(G>=170&&B>=175&&G-R>=23&&B-R>=26)counts[x]++;
          }
          hits.push({counts,min:Math.ceil(h*30/31),rows:h});
        }
        const toPage=x=>r.left+(start+x)/sx;
        const groups=[];
        for(let x=0;x<w;){
          if(!hits.every(h=>h.counts[x]>=h.min)){x++;continue;}
          const left=x;
          let sum=0,weight=0,denseCounts=[];
          while(x<w&&hits.every(h=>h.counts[x]>=h.min)){
            const n=hits[0].counts[x]+hits[1].counts[x];
            denseCounts.push(hits.map(h=>h.counts[x]));sum+=x*n;weight+=n;x++;
          }
          groups.push({left:toPage(left),right:toPage(x-1),width:(x-left)/sx,centroid:toPage(sum/weight),denseCounts});
        }
        const state=JSON.parse(c.dataset.inductionRendered||'null');
        return {state,view:JSON.parse(c.dataset.inductionView||'null'),wallMs:performance.now(),groups,bands,
          rect:{left:r.left,top:r.top,width:r.width,height:r.height,backingWidth:c.width,backingHeight:c.height}};
      };
      window.__pfBatteryRodMeasure=inspect;
      window.__pfBatteryRodStart=()=>{
        const trail={active:true,samples:[],clicks:[],counter:0,lastT:0};
        const transport=document.querySelector('[data-testid=btn-play-pause]');
        const recordClick=e=>{
          if(e.target?.closest?.('[data-testid=btn-play-pause]'))trail.clicks.push({
            trusted:e.isTrusted,label:transport.getAttribute('aria-label'),wallMs:performance.now()
          });
        };
        document.addEventListener('click',recordClick,true);
        window.__pfBatteryRodStop=()=>{
          trail.active=false;document.removeEventListener('click',recordClick,true);return trail;
        };
        const tick=()=>{
          if(!trail.active)return;
          if(transport.getAttribute('aria-label')==='暂停'&&++trail.counter%3===0){
            try{
              const r=inspect();
              if(r.state.t!==trail.lastT){trail.lastT=r.state.t;trail.samples.push(r);}
            }catch(e){trail.samples.push({error:String(e)});}
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };
    });
    const measure=()=>page.evaluate(()=>window.__pfBatteryRodMeasure());
    report.referenceFrame={ground0:await measure(),rod0:null,track:null,rodEnd:null,groundEnd:null,metrics:null};
    const f=report.referenceFrame;
    const conductor=(m,label)=>{
      assert.equal(m.groups?.length,1,label+' one physical conductor in both vertically separated bands: '+JSON.stringify(m));
      const g=m.groups[0];assert.ok(g.width>=8&&g.width<=20,label+' conductor width and identity');
      return g.centroid;
    };
    await openTools();
    assert.equal(await frameSelect.inputValue(),'ground');
    const options=await frameSelect.locator('option').evaluateAll(a=>a.map(e=>({value:e.value,label:e.textContent})));
    assert.ok(options.some(e=>e.value==='rod1'&&/杆 1 随动参考系/.test(e.label)));
    f.uiOptions=options;
    await frameSelect.selectOption('rod1');
    assert.equal(await frameSelect.inputValue(),'rod1');
    await closeTools();await settle();
    f.rod0=await measure();
    assert.deepEqual(f.rod0.state,f.ground0.state,'reference switch must not change engine state');
    f.firstRodScreenshot=await addShot('04-battery-rod1-initial');
    await page.evaluate(()=>window.__pfBatteryRodStart());
    await play.click();
    await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.inductionRendered||'null')?.t>=0.90,undefined,{timeout:10000});
    await play.click();
    await page.waitForFunction(()=>document.querySelector('[data-testid=btn-play-pause]')?.getAttribute('aria-label')==='运行',undefined,{timeout:8000});
    f.track=await page.evaluate(()=>window.__pfBatteryRodStop());
    await settle();f.rodEnd=await measure();
    f.endRodScreenshot=await addShot('05-battery-rod1-after-early-motion');
    await openTools();
    await frameSelect.selectOption('ground');
    assert.equal(await frameSelect.inputValue(),'ground');
    await closeTools();await settle();
    f.groundEnd=await measure();
    f.endGroundScreenshot=await addShot('06-battery-ground-restored');
    assert.deepEqual(f.groundEnd.state,f.rodEnd.state,'return to ground cannot change physical state');
    assert.deepEqual(f.track.clicks.map(x=>[x.trusted,x.label]),[[true,'运行'],[true,'暂停']]);
    assert.ok(f.rodEnd.state.t>=0.9&&f.rodEnd.state.x1>f.rod0.state.x1+.32&&f.rodEnd.state.x1<1.6,
      'true world motion but still before the display-window saturation, not a static anchored-rod false positive');
    assert.ok(f.track.samples.length>=12&&f.track.samples.every(x=>x.state&&x.view));
    const ref0=conductor(f.rod0,'paused rod1 start'),refEnd=conductor(f.rodEnd,'paused rod1 end');
    const xs=[ref0,...f.track.samples.map(s=>conductor(s,'real rod1 RAF t='+s.state.t)),refEnd];
    const ground0=conductor(f.ground0,'ground negative control start'),groundEnd=conductor(f.groundEnd,'ground negative control end');
    f.metrics={rod1AnchorStartCssPx:ref0,rod1AnchorEndCssPx:refEnd,rod1RangeCssPx:Math.max(...xs)-Math.min(...xs),
      groundStartCssPx:ground0,groundEndCssPx:groundEnd,groundShiftCssPx:groundEnd-ground0,
      worldDisplacementM:f.rodEnd.state.x1-f.rod0.state.x1,rafSamples:f.track.samples.length,
      followCameraOffsetChangeCssPx:f.rodEnd.view.offsetX-f.rod0.view.offsetX};
    assert.ok(ref0-ground0>=25&&groundEnd-refEnd>=20&&f.metrics.groundShiftCssPx>=55,
      'both ground-frame endpoints must differ from rod1, and actual ground rod must have moved: '+JSON.stringify(f.metrics));
    assert.ok(f.metrics.rod1RangeCssPx<=2&&Math.abs(f.metrics.followCameraOffsetChangeCssPx)>=45,
      'actual conductor anchors within 2 px while the camera follows: '+JSON.stringify(f.metrics));
  });

  await phase('independent oscilloscope selections and y axis mode',async()=>{
    const before=await read(),viewBefore=await view();
    const A=page.getByTestId('scope-channel-a'),B=page.getByTestId('scope-channel-b');
    const snap=()=>page.evaluate(()=>{
      const d=document.querySelector('[data-testid=floating-scope-dock]');
      const p=document.querySelector('[data-testid=uplot-container] canvas');
      const ch=which=>{
        const b=document.querySelector('[data-testid=scope-channel-'+which+']');
        return {key:b.dataset.channelKey,text:b.textContent.trim(),title:b.title,color:getComputedStyle(b).color};
      };
      const ctx=p?.getContext('2d');let ink=0;
      if(ctx){const data=ctx.getImageData(0,0,p.width,p.height).data;for(let i=3;i<data.length;i+=4)if(data[i]>0)ink++;}
      return {axes:d.dataset.scopeUnits,A:ch('a'),B:ch('b'),plot:{width:p?.width??0,height:p?.height??0,nontransparentPixels:ink}};
    });
    const check=async(expectedA,expectedB,axes,label)=>{
      await page.waitForFunction(({a,b,mode})=>
        document.querySelector('[data-testid=scope-channel-a]')?.dataset.channelKey===a&&
        document.querySelector('[data-testid=scope-channel-b]')?.dataset.channelKey===b&&
        document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===mode,
        {a:expectedA,b:expectedB,mode:axes},{timeout:8000});
      await settle();
      assert.deepEqual(await read(),before,'axes/selectors do not advance or change engine state');
      assert.deepEqual(await view(),viewBefore,'scope choice does not change the camera');
      const s=await snap();
      assert.ok(s.plot.nontransparentPixels>100&&s.plot.width>200&&s.plot.height>50,'actual plot backing store has plotted ink');
      report.scope.ordered.push({label,...s});
      return s;
    };
    report.scope={ordered:[],physicalPausedState:before,viewBefore,screenshots:[]};
    await check('current','v1','separate','default');
    report.scope.screenshots.push(await addShot('07-scope-default-dual-unit'));
    await A.click();await check('kineticEnergy','v1','separate','A only: current to kinetic energy');
    report.scope.screenshots.push(await addShot('08-scope-A-kinetic-B-speed'));
    await B.click();await check('kineticEnergy','v2','separate','B only: moves through common telemetry list');
    await B.click();await check('kineticEnergy','current','separate','B only: actual current trace');
    await B.click();await check('kineticEnergy','kineticEnergy','shared','same unit same channel');
    await B.click();
    const energies=await check('kineticEnergy','jouleHeat','shared','two different energy traces share J axis');
    assert.match(energies.A.title,/\(J\)/);assert.match(energies.B.title,/\(J\)/);
    report.scope.screenshots.push(await addShot('09-scope-shared-J-axis-K-and-Q'));
    await A.click();await check('jouleHeat','jouleHeat','shared','A cycles independently');
    await A.click();await check('v1','jouleHeat','separate','A restores independent different units');
    await A.click();await check('v2','jouleHeat','separate','A continues through list');
    await A.click();await check('current','jouleHeat','separate','restore I on A');
    await B.click();
    const restored=await check('current','v1','separate','default restored');
    assert.match(restored.A.title,/\(A\)/);assert.match(restored.B.title,/\(m\/s\)/);
    report.scope.screenshots.push(await addShot('10-scope-default-restored'));
  });

  await phase('model-specific Auto-FBD no duplicate and native-hidden fallback',async()=>{
    const detail=page.locator('[data-testid=right-control-panel] details');
    assert.equal(await detail.count(),1);
    const initialDetail=await detail.evaluate(el=>el.open);
    if(!initialDetail)await detail.locator('summary').click();
    const input=page.getByLabel('安培力与外力矢量',{exact:true});
    const badge=page.getByText(/Auto-FBD 受力分解叠加中/);
    assert.equal(await input.isChecked(),true);
    assert.equal(await badge.count(),0);
    await settle();
    const paused=await read(),camera=await view();
    const getPixels=async(name)=>page.evaluate(k=>{
      const c=document.querySelector('[data-testid=simulation-canvas]'),ctx=c.getContext('2d');
      const rgb=ctx.getImageData(0,0,c.width,c.height);
      (window.__pfBatteryFbdPixels??={})[k]={w:c.width,h:c.height,data:rgb.data};
    },name);
    const diff=(a,b)=>page.evaluate(([a,b])=>{
      const A=window.__pfBatteryFbdPixels[a],B=window.__pfBatteryFbdPixels[b];
      if(A.w!==B.w||A.h!==B.h)throw new Error('Canvas backing dimensions changed');
      let changed=0;
      const rect={left:A.w,top:A.h,right:-1,bottom:-1};
      for(let i=0;i<A.data.length;i+=4){
        if(A.data[i]===B.data[i]&&A.data[i+1]===B.data[i+1]&&A.data[i+2]===B.data[i+2]&&A.data[i+3]===B.data[i+3])continue;
        changed++;const x=(i/4)%A.w,y=Math.floor(i/(4*A.w));
        rect.left=Math.min(rect.left,x);rect.right=Math.max(rect.right,x);
        rect.top=Math.min(rect.top,y);rect.bottom=Math.max(rect.bottom,y);
      }
      return {changed,rect:changed?rect:null};
    },[a,b]);
    const enable=async on=>{
      await openTools();await page.getByTestId('btn-auto-fbd').click();await closeTools();
      if(on)await badge.waitFor({state:'visible'});else await badge.waitFor({state:'detached'});
      await settle();
    };
    await getPixels('native');
    await enable(true);
    const badgeText=await badge.innerText();
    await getPixels('coexisting');
    const noDuplicate=await diff('native','coexisting');
    const sameScreenshot=await addShot('11-auto-fbd-on-native-layer-kept');
    await input.uncheck();await settle();
    await getPixels('fallback');
    const fallbackScreenshot=await addShot('12-auto-fbd-fallback-native-layer-off');
    await enable(false);
    await getPixels('no-force');
    const fallbackDiff=await diff('fallback','no-force');
    const hiddenScreenshot=await addShot('13-auto-fbd-off-and-native-layer-off');
    await input.check();await settle();
    await getPixels('restored');
    const restored=await diff('native','restored');
    report.autoFbd={badgeText,badgeMeaning:'The host counts the two supplied vectors, including the zero external force. The captured 2D fallback must paint only the nonzero Ampere-force arrow.',noDuplicate,fallbackDiff,restored,screenshots:[sameScreenshot,fallbackScreenshot,hiddenScreenshot],
      pausedState:paused,camera};
    if(!initialDetail)await detail.locator('summary').click();
    await settle();
    assert.deepEqual(await read(),paused);
    assert.deepEqual(await view(),camera);
    assert.match(badgeText,/2 项力矢量/);
    assert.equal(noDuplicate.changed,0,'no duplicate force drawing in actual backing Canvas when native layer is visible');
    assert.ok(fallbackDiff.changed>50,'the actual Auto-FBD fallback makes force pixels appear when native is off');
    assert.equal(restored.changed,0,'native force presentation is exactly restored in raw Canvas pixels');
  });

  await phase('actual hybrid WebGL 3D and exact paused return',async()=>{
    await openTools();
    const prev=await read(),camera=await view();
    const toggle=page.getByTestId('btn-view-3d');
    assert.equal(await toggle.isVisible(),true);assert.equal(await toggle.isEnabled(),true);
    assert.match(await toggle.innerText(),/3D 视角/);
    await toggle.click();
    await page.waitForFunction(()=>{
      const host=document.querySelector('[data-testid=three-stage-container]');
      const p=JSON.parse(host?.dataset.inductionSpatialBounds||'null');
      const c=host?.querySelector('canvas'),gl=c&&(c.getContext('webgl2')||c.getContext('webgl'));
      return Boolean(gl&&p?.points>0&&p?.bounds);
    },undefined,{timeout:20000});
    await closeTools();
    await page.waitForTimeout(450);
    assert.equal(await canvas.count(),0,'main 2D Canvas unmounted in actual 3D, do not read it');
    assert.equal(await play.getAttribute('aria-label'),'运行','actual 3D topbar still paused');
    const stage=await page.getByTestId('three-stage-container').evaluate(el=>{
      const c=el.querySelector('canvas'),ctx=c&&(c.getContext('webgl2')||c.getContext('webgl'));
      return {spatial:JSON.parse(el.dataset.inductionSpatialBounds||'null'),width:c.width,height:c.height,
        gl:ctx.getParameter(ctx.VERSION),renderer:ctx.getParameter(ctx.RENDERER)};
    });
    report.spatial3d={stage,physicalBefore:prev,cameraBefore:camera,initialScreenshot:await addShot('14-native-battery-webgl-3d'),
      exactStateRestored:false,exactCameraRestored:false};
    assert.ok(stage.spatial.points>0&&stage.width>100&&stage.height>100);
    assert.match(stage.gl,/WebGL/);
    await openTools();
    assert.match(await toggle.innerText(),/切回 2D/);
    await toggle.click();
    await page.waitForFunction(()=>Boolean(document.querySelector('[data-testid=simulation-canvas]'))&&
      !document.querySelector('[data-testid=three-stage-container]'),undefined,{timeout:15000});
    await closeTools();await settle();
    report.spatial3d.physicalAfter=await read();report.spatial3d.cameraAfter=await view();
    assert.deepEqual(report.spatial3d.physicalAfter,prev,'exact paused battery state survives 2D to 3D to 2D');
    assert.deepEqual(report.spatial3d.cameraAfter,camera,'exact 2D camera survives hybrid return');
    report.spatial3d.exactStateRestored=true;report.spatial3d.exactCameraRestored=true;
    report.spatial3d.returnScreenshot=await addShot('15-battery-restored-2d');
  });

  assert.deepEqual(report.pageErrors,[]);
  assert.deepEqual(report.consoleErrors,[]);
  assert.deepEqual(report.externalRequests,[]);
  report.status=report.holds.length?'HOLD_BATTERY_WORKSHEET_OR_INTERACTION':'PASS_FOCUSED_BATTERY_INTERACTIONS_ONLY_ROW_NOT_STRICT_SIGNOFF';
}catch(error){
  firstError=error;report.status='FAIL_HARNESS_OR_PRODUCT_INSPECT_REPORT';
  if(!report.failures.length)report.failures.push({phase:'runner',error:String(error?.stack??error)});
  if(page&&!page.isClosed()){
    try{
      const file='99-stopped-state.png',bytes=await page.screenshot({path:path.join(out,file),timeout:5000});
      report.screenshots.push({file,bytes:bytes.length,sha256:digest(bytes),source:'Actual diagnostic browser screenshot at stop'});
    }catch(e){report.failures.push({phase:'stopped screenshot',error:String(e)});}
  }
}finally{
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,source,build:report.build,browser:report.browser,phase:report.phase,
    holds:report.holds,failures:report.failures,svg:report.svg,referenceFrame:report.referenceFrame?.metrics??null,
    scope:report.scope?.ordered,autoFbd:report.autoFbd,spatial3d:report.spatial3d?.stage??null},null,2));
  try{await browser?.close();}finally{if(server)await new Promise(resolve=>server.close(resolve));}
}
if(firstError)throw firstError;
if(report.holds.length)throw new Error(report.holds.join(', '));
