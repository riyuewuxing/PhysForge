import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
import {decodeNative,proveNativeMotion,provePrefix} from './requalification-b4-collision-native-media.mjs';

const model='builder-mechanics-lab',scenario='elastic-collision',speed=.5;
const specs=[{id:'elastic-equal-mass',mass2:1,e:1,incident:2.6},{id:'inelastic-collision',mass2:2,e:0,incident:2.6/3}];
const pressed=process.env.PHYSFORGE_B4_NATIVE_COLLISION_PRESET;
const selected=pressed?specs.filter(s=>s.id===pressed):specs;
assert.ok(selected.length,'Only the two named safe B4 presets may run');
const dist='apps/web/dist',out='artifacts/requalification-b4-collision-native-wall-video';
const product={source:'4c8b029e9078b16e2b98f74bead632001680646f',run:'47230312704',
  distSha256:'0ae0d0d0f7b60cde27d7201fc906abb8826066d5040e92fe062d213cecf4277f',
  indexSha256:'6358c424794479503250551a5bbd669dedaec8e23b13fd78cf667bc580e0bebc',
  stampSha256:'bd6d8391ea41f3fae15e74b879d0dfd23eeba70d2e10b3eebf1a66e5497d28c0'};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const passed='NATIVE_B4_CONTINUOUS_WALL_RESPONSE_SCOPE_ONLY';

function buildProof(){
  const head=git('rev-parse','HEAD');
  assert.equal(git('merge-base',product.source,head),product.source);
  assert.ok(git('diff','--name-only',product.source,head).split('\n').filter(Boolean)
    .every(x=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(x)),'Product drift after the selected build');
  for(const name of ['requalification-b4-collision-native-wall-video.mjs','requalification-b4-collision-native-media.mjs','visual-audit.mjs']){
    const file='scripts/'+name;
    assert.deepEqual(fs.readFileSync(file),execFileSync('git',['show',head+':'+file]),'Harness/dependency bytes differ: '+file);
  }
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const file=path.join(d,e.name);
    assert.ok(e.isDirectory()||e.isFile(),'Unexpected non-file in build');
    return e.isDirectory()?walk(file):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  const bytes=fs.readFileSync(path.join(dist,'t02-build-provenance.json')),stamp=JSON.parse(bytes);
  assert.equal(hash(bytes),product.stampSha256,'Pinned build sidecar differs');
  for(const k of ['source','run','distSha256','indexSha256'])assert.equal(String(stamp[k]),product[k],k);
  assert.equal(hash(JSON.stringify(walk(dist))),product.distSha256,'Pinned extracted dist tree differs');
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),product.indexSha256);
  return {harness:head,product};
}

// Passive observation and requestFrame against the real production Canvas.
// The only other canvas is a byte-for-byte snapshot for a named original PNG,
// not the recorder's video source and never fed back into the app.
function install(){
  const test=id=>document.querySelector('[data-testid="'+id+'"]');
  const canvas=()=>test('simulation-canvas'),controls=()=>test('fullscreen-controls');
  const play=()=>controls()?.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label');
  const colors=new Map([['#38bdf8','blue'],['#f472b6','pink'],['#475569','steel']]);
  const proto=CanvasRenderingContext2D.prototype,paints=new WeakMap();
  let recorder=null,error=null;
  for(const method of ['beginPath','arc','fill','fillRect','fillText']){
    const native=proto[method];
    proto[method]=function(...args){
      try{
        const c=this.canvas;
        if(c?.dataset?.testid==='simulation-canvas'&&test('app-shell')?.dataset.modelId==='builder-mechanics-lab'){
          const [x,y,w,h]=args,m=this.getTransform(),ink=colors.get(String(this.fillStyle).toLowerCase());
          const pt=(a,b)=>[m.a*a+m.c*b+m.e,m.b*a+m.d*b+m.f];
          const box=ps=>({l:Math.min(...ps.map(a=>a[0])),r:Math.max(...ps.map(a=>a[0])),
            u:Math.min(...ps.map(a=>a[1])),b:Math.max(...ps.map(a=>a[1]))});
          if(method==='fillRect'&&x===0&&y===0&&Math.abs(w*m.a-c.width)<2&&Math.abs(h*m.d-c.height)<2){
            paints.set(c,{arc:null,balls:{},walls:[],labels:[]});
            if(recorder?.c===c){
              // Capture the app's own upcoming repaint, including its paused Reset.
              recorder.track.requestFrame();recorder.paints++;
              if(play()==='运行')recorder.pausedPaints++;
            }
          }
          const p=paints.get(c);
          if(p){
            if(method==='beginPath')p.arc=null;
            if(method==='arc'&&h===0&&Math.abs(args[4]-2*Math.PI)<1e-8){
              const [cx,cy]=pt(x,y),rx=w*Math.hypot(m.a,m.c),ry=w*Math.hypot(m.b,m.d);
              p.arc={cx,cy,rx,ry,l:cx-rx,r:cx+rx,u:cy-ry,b:cy+ry};
            }
            if(method==='fill'&&p.arc?.rx>14&&['blue','pink'].includes(ink))p.balls[ink]=p.arc;
            if(method==='fillRect'&&ink==='steel'){
              const r=box([pt(x,y),pt(x+w,y),pt(x,y+h),pt(x+w,y+h)]);
              if(r.b-r.u>3*(r.r-r.l))p.walls.push(r);
            }
            if(method==='fillText'&&typeof x==='string'&&/^(球[12]\s|m₂=)/u.test(x)){
              const q=this.measureText(x);
              p.labels.push({text:x,font:this.font,...box([pt(y-q.actualBoundingBoxLeft,w-q.actualBoundingBoxAscent),
                pt(y+q.actualBoundingBoxRight,w-q.actualBoundingBoxDescent)])});
            }
          }
        }
      }catch(e){error=String(e);}
      return native.apply(this,args);
    };
  }
  function peek(){
    if(error)throw Error(error);
    const c=canvas(),p=c&&paints.get(c),s=JSON.parse(c?.dataset.b4Rendered??'null');
    if(s?.scenario!=='elastic-collision'||!p||p.walls.length!==2||!p.balls.blue||!p.balls.pink)return null;
    const [left,right]=[...p.walls].sort((a,b)=>a.l-b.l),[blue,pink]=[p.balls.blue,p.balls.pink];
    const ppm=((right.l+right.r)-(left.l+left.r))/2/7.6;
    return {t:s.t,state:s,play:play()??test('topbar')?.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label'),
      wallMs:performance.now(),view:JSON.parse(c.dataset.b4Viewport),auto:c.dataset.b4AutoFit,
      formula:test('fullscreen-formula')?.dataset.layout,viewport:[innerWidth,innerHeight,devicePixelRatio],size:[c.width,c.height],
      theme:document.documentElement.dataset.theme,balls:[blue,pink],x1:blue.cx,x2:pink.cx,walls:[left,right],ppm,
      rightGap:(right.l-pink.r)/ppm,leftGap:(blue.l-left.r)/ppm,between:(pink.l-blue.r)/ppm,labels:p.labels};
  }
  const clone=c=>{
    const target=document.createElement('canvas');target.width=c.width;target.height=c.height;
    const g=target.getContext('2d');g.globalCompositeOperation='copy';g.drawImage(c,0,0);return target;
  };
  const b64=async blob=>await new Promise((yes,no)=>{
    const f=new FileReader();f.onload=()=>yes(f.result);f.onerror=()=>no(f.error);f.readAsDataURL(blob);
  });
  function arm(spec){
    const c=canvas(),v=peek();
    if(recorder||!v||v.t!==0||v.play!=='运行'||v.state.rapierActive!==1||v.formula!=='docked'||
       v.auto!=='true'||v.theme!=='chalkboard')throw Error('Compact actual paused recorder start did not bind');
    const type='video/webm;codecs=vp8';
    if(!c.captureStream||!MediaRecorder.isTypeSupported(type))throw Error('Native Canvas VP8 recorder unavailable');
    const stream=c.captureStream(0),track=stream.getVideoTracks()[0];
    const r={c,stream,track,type,initial:v,trace:[v],parts:[],chunks:[],bytes:0,frameCount:0,pausedPaints:0,paints:0,
      first:null,transfer:null,right:null,left:null,returnTransfer:null,settle:null,ready:false,confirmed:false,limit:null,images:new Map()};
    recorder=r;
    if(typeof track?.requestFrame!=='function')throw Error('Native app repaint capture is not available');
    const save=(phase,at,bmp)=>{if(!r.images.has(phase))r.images.set(phase,{phase,at,bmp:bmp??clone(c)});};
    save('paused-zero',v);
    let last=v,rightIn=null,leftIn=null;
    const mark=(from,to)=>({from,to});
    const sample=()=>{
      if(r.error)return;
      try{
        const f=peek();
        if(!f||f.formula!=='docked'||f.auto!=='true'||f.theme!=='chalkboard'||
          f.viewport.join('x')!==v.viewport.join('x')||f.size.join('x')!==v.size.join('x'))throw Error('Scene changed mid-recording');
        if(f.t<last.t)throw Error('Native clock reversed after Play');
        if(f.t===last.t)return;
        if(!r.confirmed)throw Error('Motion began before the genuine prefix was confirmed');
        if(f.t>6.55||r.trace.length>750)throw Error('Physical/capture bound exceeded');
        r.trace.push(f);
        if(!r.first){r.first=f;save('first-moving-paint',f);}
        const a=f.state,b=last.state,iv=spec.incident;
        if(!r.transfer&&a.secondaryVx>.10&&b.secondaryVx<=.10&&Math.abs(f.between)<=.30){
          r.transfer=mark(last,f);save('first-visible-transfer',f);
        }
        if(r.transfer&&!r.right&&f.t>r.transfer.to.t+.36){
          if(a.secondaryVx>.74*iv&&f.rightGap>=-.07&&f.rightGap<=.30)rightIn={at:f,bmp:clone(c)};
          const changed=spec.e===1?a.secondaryVx<-.25*iv:Math.abs(a.secondaryVx)<.45*iv;
          if(rightIn&&f.rightGap>=-.10&&f.rightGap<=.21&&changed){
            r.right=mark(rightIn.at,f);save('right-inbound',rightIn.at,rightIn.bmp);save('right-first-response',f);
          }
        }
        if(r.right&&f.t>=r.right.to.t+.18&&!r.images.has('right-after-response'))save('right-after-response',f);
        if(spec.e===1&&r.right&&!r.left&&!r.ready){
          if(!r.returnTransfer&&b.secondaryVx<-.6*iv&&a.primaryVx<-.60*iv&&Math.abs(a.secondaryVx)<.25*iv&&
             Math.abs(f.between)<=.26){r.returnTransfer=mark(last,f);save('elastic-return-transfer',f);}
          if(r.returnTransfer&&a.primaryVx<-.64*iv&&f.leftGap>=-.07&&f.leftGap<=.30)leftIn={at:f,bmp:clone(c)};
          if(leftIn&&a.primaryVx>.25*iv&&f.leftGap>=-.10&&f.leftGap<=.21){
            r.left=mark(leftIn.at,f);save('left-inbound',leftIn.at,leftIn.bmp);save('left-first-response',f);
          }
        }
        if(!r.ready&&r.right){
          if(spec.e===1&&r.left&&f.t>=r.left.to.t+.18){save('left-after-response',f);r.ready=true;}
          else if(spec.e===1&&!r.left&&f.t>=5.25){r.limit=f.t;save('left-not-observed-by-bound',f);r.ready=true;}
          else if(spec.e===0&&f.t>=r.right.to.t+.18){
            const stable=r.trace.filter(z=>z.t>=f.t-.15);
            const [a0]=stable;
            if(stable.length>=3&&f.t-a0.t>=.095&&stable.every(z=>
              Math.abs(z.state.primaryVx)<=.02&&Math.abs(z.state.secondaryVx)<=.02&&
              Math.abs(z.x1-f.x1)<2&&Math.abs(z.x2-f.x2)<2)){
              r.settle={from:a0,to:f};save('zero-restitution-settle',f);r.ready=true;
            }
          }
        }
        last=f;
      }catch(e){r.error=String(e);}
    };
    const observer=new MutationObserver(sample);observer.observe(c,{attributes:true,attributeFilter:['data-b4-rendered']});r.observer=observer;
    r.rec=new MediaRecorder(stream,{mimeType:type});
    r.rec.onstart=()=>{const v=peek();r.started={t:v?.t,play:v?.play,wallMs:performance.now()};};
    r.done=new Promise(resolve=>{
      r.rec.ondataavailable=e=>{if(e.data.size){
        const v=peek();r.parts.push(e.data);r.bytes+=e.data.size;
        r.chunks.push({byteCount:e.data.size,t:v?.t,play:v?.play,wallMs:performance.now()});
      }};
      r.rec.onstop=()=>resolve(true);
      r.rec.onerror=e=>{r.error=String(e.error??'Native recorder error');resolve(false);};
    });
    r.rec.start(125);
  }
  const status=()=>{
    const r=recorder;return r&&{error:r.error,ready:r.ready,bytes:r.bytes,started:r.started,paints:r.paints,pausedPaints:r.pausedPaints};
  };
  const prefix=async()=>{
    const r=recorder,v=peek();
    if(r.started?.t!==0||r.started?.play!=='运行'||v.t!==0||v.play!=='运行'||!r.bytes)return null;
    const parts=[...r.parts],byteCount=parts.reduce((n,b)=>n+b.size,0);
    return {byteCount,chunks:r.chunks.slice(0,parts.length),data:await b64(new Blob(parts,{type:r.type}))};
  };
  function confirm(n){
    const r=recorder,v=peek();
    if(r.confirmed||r.error||r.started?.t!==0||r.started.play!=='运行'||v.t!==0||v.play!=='运行'||n>r.bytes)throw Error('Same paused recorder was not held for prefix confirmation');
    r.confirmed=true;
  }
  async function finish(){
    const r=recorder;if(!r)return null;
    r.observer?.disconnect();
    if(r.rec&&r.rec.state!=='inactive')r.rec.stop();
    const stopped=await Promise.race([r.done,new Promise(ok=>setTimeout(()=>ok(false),5000))]);
    r.stream?.getTracks().forEach(x=>x.stop());
    recorder=null;
    return {stopped,...Object.fromEntries(['error','ready','started','chunks','paints','pausedPaints','confirmed',
      'first','trace','transfer','right','left','returnTransfer','settle','limit'].map(k=>[k,r[k]])),
      final:peek(),images:[...r.images.values()].map(({phase,at,bmp})=>({phase,at,png:bmp.toDataURL('image/png')})),
      media:r.parts.length?await b64(new Blob(r.parts,{type:r.type})):null};
  }
  window.__pfWallVideo={peek,arm,status,prefix,confirm,finish,flush:()=>{if(recorder.rec.state==='recording')recorder.rec.requestData();}};
}

function samePaint(v,origin){
  assert.deepEqual(v.view,origin.view,'Physical camera moved');
  assert.deepEqual(v.walls,origin.walls,'Static wall paint moved');
  assert.deepEqual(v.size,origin.size);
  assert.equal(v.state.rapierActive,1);
  assert.equal(v.state.engineUnavailable,0);
  const [l,r]=v.walls;
  for(const b of v.balls){
    assert.ok(b.l>=0&&b.r<=v.size[0]&&b.u>=0&&b.b<=v.size[1],'Moving sphere clipped');
    assert.ok(Math.abs(b.rx-origin.balls[0].rx)<.25,'Moving sphere size changed');
    assert.ok(b.l>=l.r-1.5&&b.r<=r.l+1.5,'Painted sphere penetrated a visible steel face');
  }
  assert.equal(v.labels.length,3,'A collision readout disappeared');
  const gap=(a,b)=>Math.max(a.l-b.r,b.l-a.r,a.u-b.b,b.u-a.b);
  v.labels.forEach((a,i)=>{
    assert.ok(a.l>=l.r+4.9&&a.r<=r.l-4.9&&a.u>=0&&a.b<=v.size[1],'Moving label landed on steel or outside the canvas');
    for(const b of [...v.balls,...v.labels.slice(0,i)])assert.ok(gap(a,b)>=.5,'Actual running label ink obscured a teaching mark');
  });
}
const fromData=s=>Buffer.from(s.split(',')[1],'base64');
const material=(row,name,bytes)=>{const file=row.preset+'--'+name;fs.writeFileSync(path.join(out,file),bytes);
  const f={file,sha256:hash(bytes),bytes:bytes.length};row.files.push(f);return {path:path.join(out,file),...f};};

function verifyClip(row,caseSpec,capture,prefixFile,initial,native){
  assert.ok(capture?.stopped&&capture.confirmed&&capture.ready&&!capture.error,'Stopped native recorder or live motion missing: '+capture?.error);
  const {trace,transfer,right,left,returnTransfer,settle,limit}=capture;
  assert.ok(trace.length>=42&&transfer&&right&&capture.first,'Missing physical start/transfer/right samples');
  assert.ok(right.to.t>right.from.t&&right.to.t-right.from.t<=.18,'Right event was not consecutively bracketed');
  assert.ok(transfer.to.t<right.from.t,'Transfer and wall were not independent real moments');
  assert.ok(caseSpec.e===1?(left?returnTransfer&&left.to.t>returnTransfer.to.t&&capture.final.t>=left.to.t+.17:limit>=5.25):settle?.to.t>right.to.t,
    'Continuation was neither observed nor honestly bounded');
  assert.deepEqual(initial.viewport,[1280,720,1]);
  const nearWall=(w,n)=>w[n].u>=0&&w[n].b<=initial.size[1]&&w[n].l>=0&&w[n].r<=initial.size[0];
  assert.ok(nearWall(initial.walls,0)&&nearWall(initial.walls,1),'Full arena was already clipped');
  let largestPaintGap=0;
  trace.forEach((v,i)=>{
    samePaint(v,initial);
    if(i){
      assert.ok(v.t>trace[i-1].t,'Physical samples did not advance');
      largestPaintGap=Math.max(largestPaintGap,v.t-trace[i-1].t);
    }
  });
  assert.ok(largestPaintGap<=.14,'Actual painted time gap exceeds continuity support');
  const data=fromData(capture.media),prefix=fs.readFileSync(prefixFile.path);
  assert.equal(data.subarray(0,4).toString('hex'),'1a45dfa3');
  assert.ok(data.subarray(0,prefix.length).equals(prefix),'Certified pre-Play was not bytes of this same original recorder');
  assert.equal(hash(data),native.sha256,'Actual archived media bytes differ before decode');
  const G={size:initial.size,cy:initial.balls[0].cy,diameter:initial.balls[0].rx*2,
    walls:initial.walls.map(w=>(w.l+w.r)/2)};
  const clip=proveNativeMotion(decodeNative(native.path,G),{
    prefixFrames:row.prefix.frames,initial:[initial.x1,initial.x2],final:[capture.final.x1,capture.final.x2],
    elastic:caseSpec.e===1,speed,ppm:initial.ppm,rightX:initial.walls[1].l-initial.balls[1].rx,
    leftX:initial.walls[0].r+initial.balls[0].rx,firstMotion:capture.first,transfer,right,left
  });
  row.verdict={clip,frameTraceSamples:trace.length,largestPaintGapS:largestPaintGap,
    firstTransferS:[transfer.from.t,transfer.to.t],rightWallS:[right.from.t,right.to.t],finalPhysicalS:capture.final.t,
    continuation:caseSpec.e===0?{settleS:[settle.from.t,settle.to.t],note:'Instantaneous restitution and observed post-wall near-zero velocities, not a permanent weld'}
      :left?{returnTransferS:[returnTransfer.from.t,returnTransfer.to.t],leftBall1S:[left.from.t,left.to.t]}:{status:'LEFT_NOT_OBSERVED_WITHIN_CAPTURE',checkedThroughPhysicalS:limit},
    bounds:'Observed same-canvas brackets and independently decoded component motion; not exact contact time, F/B/strict sign-off, native hover or external hardware proof.'}; 
}

fs.mkdirSync(out,{recursive:true});
const report={status:'INCOMPLETE',rows:[],scope:'Two compact 1280×720 native Canvas half-speed witnesses; no unrelated models, hover, or DPI matrix.'};
let browser,server;
try{
  Object.assign(report,buildProof());
  const host=await startDistServer();server=host.server;browser=await launchBrowser();
  report.browser=browser.version();report.playbackRate=speed;
  for(const spec of selected){
    const row={preset:spec.id,files:[],prime:[],phase:'startup',external:[],errors:[]};report.rows.push(row);
    const pg=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    let armed=false,storedCapture=false;
    const peek=()=>pg.evaluate(()=>window.__pfWallVideo.peek());
    const settle=()=>pg.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
    const archive=c=>{
      if(!c||storedCapture)return;
      storedCapture=true;
      row.nativeTrace=material(row,'trace.json',Buffer.from(JSON.stringify({...c,media:undefined,
        images:c.images.map(({phase,at})=>({phase,at}))},null,2)+'\n'));
      for(const frame of c.images){
        const b=fromData(frame.png);
        assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a','Expected actual native PNG bytes');
        assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],frame.at.size);
        material(row,frame.phase+'.png',b);
      }
    };
    try{
      pg.setDefaultTimeout(16000);pg.on('pageerror',e=>row.errors.push(String(e)));
      await pg.route('**/*',rt=>{
        const u=new URL(rt.request().url());
        if(u.origin===host.origin||['data:','blob:'].includes(u.protocol))return rt.continue();
        row.external.push(u.origin+u.pathname);return rt.abort();
      });
      await pg.addInitScript(install);
      const get=id=>pg.getByTestId(id),top=get('topbar'),full=get('fullscreen-controls');
      await pg.goto(host.origin+'/PhysForge/?model='+model+'&preset='+spec.id,{waitUntil:'domcontentloaded'});
      await pg.waitForFunction(([m,p])=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m&&
        document.querySelector('[data-testid="preset-select"]')?.value===p,[model,spec.id]);
      assert.equal(await top.getByTestId('btn-play-pause').getAttribute('aria-label'),'运行');
      await pg.waitForFunction(()=>window.__pfWallVideo.peek()?.t===0);
      for(let n=0;n<14&&(await peek()).state.rapierActive!==1;n++){
        await pg.waitForTimeout(180);await top.getByTestId('btn-reset').click();await settle();
        assert.equal((await peek()).t,0,'A real readiness Reset advanced the physical clock');
        row.warmResets=n+1;
      }
      assert.equal((await peek()).state.rapierActive,1,'Rapier cache not available at paused zero');
      if(await pg.locator('html').getAttribute('data-theme')!=='chalkboard'){
        const menu=get('tools-menu');if(!await menu.isVisible())await get('btn-tools-menu').click();
        await get('btn-theme').click();await pg.waitForFunction(()=>document.documentElement.dataset.theme==='chalkboard');
        if(await menu.isVisible())await get('btn-tools-menu').click();
      }
      const rate=top.getByLabel('播放倍速',{exact:true});await rate.selectOption('0.5');
      row.settings={preset:await get('preset-select').inputValue(),mass2:Number(await get('param-slider-massRatio').inputValue()),
        e:Number(await get('param-slider-restitution').inputValue()),playback:await rate.inputValue()};
      assert.deepEqual(row.settings,{preset:spec.id,mass2:spec.mass2,e:spec.e,playback:'0.5'});
      await get('btn-fullscreen-speech').click();await full.waitFor({state:'visible'});await settle();
      const reset=full.getByTestId('btn-reset'),play=full.getByTestId('btn-play-pause'),initial=await peek();
      samePaint(initial,initial);
      row.phase='native-preplay-prefix';await pg.evaluate(spec=>window.__pfWallVideo.arm(spec),spec);armed=true;
      const G={size:initial.size,cy:initial.balls[0].cy,diameter:initial.balls[0].rx*2,walls:initial.walls.map(w=>(w.l+w.r)/2)};
      let prefixFile=null,lastBytes=0;
      for(let n=1;n<=7&&!prefixFile;n++){
        const before=await pg.evaluate(()=>window.__pfWallVideo.status());
        await reset.click();
        try{await pg.waitForFunction(x=>window.__pfWallVideo.status()?.pausedPaints>x,before.pausedPaints,{timeout:1300});}
        catch(e){row.prime.push({attempt:n,paintNotSeen:String(e)});continue;}
        await settle();
        const zero=await peek();assert.deepEqual(zero.state,initial.state,'Real pre-Play Reset changed zero physics');samePaint(zero,initial);
        assert.equal(zero.play,'运行');
        await pg.evaluate(()=>window.__pfWallVideo.flush());
        try{await pg.waitForFunction(x=>window.__pfWallVideo.status()?.bytes>x,lastBytes,{timeout:850});}catch{}
        const chunk=await pg.evaluate(()=>window.__pfWallVideo.prefix());
        if(!chunk||chunk.byteCount<=lastBytes)continue;
        lastBytes=chunk.byteCount;
        const data=fromData(chunk.data),tmp=path.join(out,spec.id+'--preplay-candidate.webm');
        assert.equal(data.length,chunk.byteCount);
        fs.writeFileSync(tmp,data);
        try{
          row.prefix=provePrefix(decodeNative(tmp,G),[initial.x1,initial.x2]);
          await pg.evaluate(n=>window.__pfWallVideo.confirm(n),data.length);
          prefixFile=material(row,'zero-native-same-recorder-prefix.webm',data);
          row.prefix={...row.prefix,...prefixFile,chunks:chunk.chunks,pausedPhysicalTimeS:zero.t};
        }catch(e){row.prime.push({attempt:n,bytes:data.length,error:String(e).slice(0,350)});}
        finally{fs.rmSync(tmp,{force:true});}
      }
      assert.ok(prefixFile,'No decodable paused prefix on the same recorder; Play was not pressed');
      row.phase='actual-native-play';assert.equal((await peek()).t,0);
      await play.click();
      await pg.waitForFunction(()=>window.__pfWallVideo.status()?.ready||window.__pfWallVideo.status()?.error,undefined,{timeout:27000});
      if(await play.getAttribute('aria-label')==='暂停')await play.click();
      await pg.waitForFunction(()=>window.__pfWallVideo.peek()?.play==='运行');await settle();
      const paused=await peek();await pg.waitForTimeout(150);
      assert.deepEqual((await peek()).state,paused.state,'Real Pause did not freeze the simulation');
      samePaint(paused,initial);
      const c=await pg.evaluate(()=>window.__pfWallVideo.finish());armed=false;archive(c);
      assert.deepEqual(c.final.state,paused.state,'The native final pose was not the actual paused pose');
      const native=c.media?material(row,'native-live-canvas.webm',fromData(c.media)):null;
      assert.ok(native,'No original native media returned');
      row.phase='decode-and-check-continuous-video';verifyClip(row,spec,c,prefixFile,initial,native);
      assert.deepEqual(row.external,[]);assert.deepEqual(row.errors,[]);
      row.status=passed;row.phase='complete';
    }catch(error){
      row.errors.push(error.stack??String(error));row.status='FAIL_NOT_COUNTABLE';
      if(armed)try{const play=full.getByTestId('btn-play-pause');if(await play.getAttribute('aria-label')==='暂停')await play.click();
        const d=await pg.evaluate(()=>window.__pfWallVideo.finish());archive(d);
        if(d?.media)material(row,'unqualified-native-diagnostic.webm',fromData(d.media));
      }catch(e){row.errors.push(String(e));}
      try{material(row,'debug-original.png',await pg.screenshot({type:'png',timeout:3000}));}catch(e){row.errors.push(String(e));}
    }finally{await pg.close();}
  }
  report.status=report.rows.length===selected.length&&report.rows.every(r=>r.status===passed)?passed:'FAIL_NOT_COUNTABLE';
}catch(error){report.error=error.stack??String(error);report.status='FAIL_NOT_COUNTABLE';}
finally{
  if(browser)await browser.close();
  if(server)await new Promise(ok=>server.close(ok));
  const json=JSON.stringify(report,null,2)+'\n';
  fs.writeFileSync(path.join(out,'report.json'),json);
  const sidecars=['runner-decoders.txt','runner-inputs.txt'].filter(n=>fs.existsSync(path.join(out,n)))
    .map(n=>({file:n,sha256:hash(fs.readFileSync(path.join(out,n)))}));
  const parts=[...report.rows.flatMap(r=>r.files),...sidecars,{file:'report.json',sha256:hash(json)}];
  fs.writeFileSync(path.join(out,'SHA256SUMS'),parts.map(r=>r.sha256+'  '+r.file).join('\n')+'\n');
  for(const r of report.rows)console.log(r.preset,r.status,r.phase,JSON.stringify(r.verdict??{}),r.errors.join('\n'));
  if(report.error)console.error(report.error);
  if(report.status!==passed)process.exitCode=1;
}
