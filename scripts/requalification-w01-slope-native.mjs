import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const source='0d40153cc26f1e8550572296135258c45bcb47e3',model='wave-vibration-coupling',specimen='transverse-slope-rule';
const scope=process.env.PF_W01_SCOPE,viewport=[1280,720,1];
const dist='apps/web/dist',out='artifacts/requalification-w01-slope-native',stamp='t02-build-provenance.json';
const pinFile='scripts/requalification-w01-slope-native-build-pin.json';
const expectedPins=Object.freeze({
  "source": "0d40153cc26f1e8550572296135258c45bcb47e3",
  "run": 47272971387,
  "distArtifact": 15812570783,
  "distZipSha256": "56e3cfd1217104c209504e66d8c74708290087b847e75bc0fde660437147c383",
  "distTreeSha256": "9c28c3927e5beafaf5133ffb98fb9bbd81d34adbdff689c6cff79df54e44c71b",
  "indexSha256": "a9ef04e3cbd5f497b925d9a4eab038e615943f893f65931e66cb312814eb7da9",
  "stampSha256": "7189740cbe7d1b11d1068a9ff435b4081152e7d8d95e20f96dea78a11d11f615",
  "fontsRun": 47230312704,
  "fontsArtifact": 15785562503,
  "fontsZipSha256": "733c9bfd5a33f2de819501d80cfa597baf5ca3d2e46ec0a31cfb6bc34c245254",
  "fontsTtcSha256": "b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a"
});
const reused={
  trace:{run:47084489600,artifact:15707998390,zip:'aee05394f7bb75e652cf8c2d9c1d7fcd278d879c89278232702dca3643778501',
    report:'4203a981dc3b24067a3ac7fb39c8dd53ab58d8d929368e9b95bdfbf7afd622d9',
    scope:'Existing actual observed physics, not a rerun or a new analytical oracle'},
  gallery:{run:47047355247,compact:{artifact:15691615408,fullscreen:'2c2503ce0e18b2188a3932e0cdb8930b00901becb280ab73c94dcd0f940b7d75'},
    uhd:{artifact:15690893822,fullscreen:'ff164146c228ebffd8edeb2b11c76be052463e9bc73f46efcc5a6df2f18191bb'},
    scope:'Named 1280/UHD earlier studio + fullscreen fields. Tiny fixed paint and obscured cue were not acceptance.'},
  h40:{run:46931703389,artifact:15634478330,scope:'Prior native named state samples, no repeat physical derivation'},
  r1Uhd:{source:'081c7979d18e182fa87219ef371a1a2ebd45c46c',run:47271263014,artifact:15811632344,
    zip:'0a22dc2e620670f69342614c273dabba7751b02b7b0d766e72ecfc923c0711fb',
    scope:'Prior unchanged named 3840x2160 direct t=0 presentation only; do not rerun'},
  r2Compact:{source:'081c7979d18e182fa87219ef371a1a2ebd45c46c',run:47271751266,artifact:15811767224,
    zip:'34ddb74bf83210a3343ac007bf1bb097615fae2594406519308e01e58714c66f',
    report:'df59bcd21f6acd15037f3e1d92fd97f0006ddad9e616ec2db8cc60f033e33227',
    named:'5eab6a78cafe65c9c0a2888df7c99520592c7b31dd7ca42054d11242b29b8fcd',
    custom:'98698fd4f3e024d4d1946e10e4375f1b42a158ee7b484db6a72c692b56a21651',
    scope:'Prior verified named t=0 pixels, trusted actual drag/restore, real custom row hold; no video/native signed windows'},
  r3PreInputHold:{head:'98dcfca7ef66ef954d63f08df4a6cc4e794583be',run:47273521838,job:144841627918,artifact:15810949947,
    zip:'b592f72e97d3b21585d2c741217458356382b878e91139d9594fc9de61fc65bb',
    report:'b4bc964f7f408d97ccc3fb0f523b573960b3ecc095b35d6f25549649137047f5',
    scope:'Both cases stopped at missing get locator before any interaction or native originals. Not a product or decoder hold.'}
};
const phases=[
  {id:'positive',sign:1,window:[.729,.831],priorIndex:47,priorTime:.7791666666666651,priorVy:3.015763582148442},
  {id:'negative',sign:-1,window:[1.378,1.451],priorIndex:85,priorTime:1.4124999999999963,priorVy:-3.0144407685693957}
];
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const env=(k,re)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Fail-closed missing/invalid '+k);return v;};
const near=(a,b,tol,why)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,why+': '+a+' vs '+b);
function proveBuild(){
  const verifiedPin=JSON.parse(fs.readFileSync(pinFile,'utf8'));
  assert.deepEqual(verifiedPin,expectedPins,'Unexpected exact lineage build or font artifact');
  const product={source:env('PF_W01_PRODUCT_SHA',/^[0-9a-f]{40}$/),run:env('PF_W01_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_W01_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),zipSha256:env('PF_W01_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_W01_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),indexSha256:env('PF_W01_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_W01_STAMP_SHA256',/^[0-9a-f]{64}$/)};
  const head=git('rev-parse','HEAD');assert.equal(product.source,source,'Not the requested exact W01 product');
  assert.equal(git('merge-base',source,head),source,'The product is not a harness ancestor');
  assert.ok(git('diff','--name-only',source,head).split('\n').filter(Boolean).every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),
    'Product drifted after the exact build');
  for(const f of ['requalification-w01-slope-native.mjs','requalification-w01-slope-native-build-pin.json','visual-audit.mjs','presentation-renderer-audit.mjs']){
    const n='scripts/'+f;
    assert.deepEqual(fs.readFileSync(n),execFileSync('git',['show',head+':'+n]),'Changed harness/dependency bytes: '+n);
  }
  for(const [k,v] of Object.entries({source:product.source,run:product.run,distArtifact:product.artifact,
    distZipSha256:product.zipSha256,distTreeSha256:product.distSha256,indexSha256:product.indexSha256,stampSha256:product.stampSha256,
    fontsRun:env('PF_W01_FONTS_RUN_ID',/^[1-9]\d{5,}$/),fontsArtifact:env('PF_W01_FONTS_ARTIFACT_ID',/^[1-9]\d{5,}$/),
    fontsZipSha256:env('PF_W01_FONTS_ZIP_SHA256',/^[0-9a-f]{64}$/),fontsTtcSha256:env('PF_W01_FONTS_TTC_SHA256',/^[0-9a-f]{64}$/)}))
    assert.equal(String(verifiedPin[k]),v,'Pin/env disagreement: '+k);
  assert.equal(hash(fs.readFileSync(process.env.PF_W01_DIST_ZIP_PATH)),product.zipSha256,'Original build ZIP differs');
  assert.equal(hash(fs.readFileSync(process.env.PF_W01_FONTS_ZIP_PATH)),verifiedPin.fontsZipSha256,'Original runner-font ZIP differs');
  assert.equal(hash(fs.readFileSync(process.env.PF_W01_FONTS_INSTALLED_PATH)),verifiedPin.fontsTtcSha256,'Installed CJK TTC differs');
  const proof=fs.readFileSync(path.join(dist,stamp));assert.equal(hash(proof),product.stampSha256);
  const values=JSON.parse(proof);
  for(const k of ['source','run','distSha256','indexSha256'])assert.equal(String(values[k]),product[k],k);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const file=path.join(d,e.name);assert.ok(e.isDirectory()||e.isFile());
    return e.isDirectory()?walk(file):e.name===stamp?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(hash(JSON.stringify(walk(dist))),product.distSha256);
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),product.indexSha256);
  return {head,product,pins:verifiedPin,pinSha256:hash(fs.readFileSync(pinFile))};
}



// A passive hook on the actual native renderer and actual app Canvas only.
function installNative(){
  const test=k=>document.querySelector('[data-testid="'+k+'"]');
  const canvas=()=>test('simulation-canvas'),frames=new WeakMap(),inputs=[];
  const rect=e=>e?.getBoundingClientRect().toJSON()??null;
  const xy=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x1,y1,x2,y2)=>{
    const ps=[xy(m,x1,y1),xy(m,x1,y2),xy(m,x2,y1),xy(m,x2,y2)];
    return {left:Math.min(...ps.map(o=>o.x)),right:Math.max(...ps.map(o=>o.x)),
      top:Math.min(...ps.map(o=>o.y)),bottom:Math.max(...ps.map(o=>o.y))};
  };
  const bounds=ps=>({left:Math.min(...ps.map(o=>o.x)),right:Math.max(...ps.map(o=>o.x)),
    top:Math.min(...ps.map(o=>o.y)),bottom:Math.max(...ps.map(o=>o.y))});
  const idOf=t=>/^-?[0-4]$/.test(t)?'x:'+t:t==='0.60'||t==='-0.60'?'amp:'+t:
    /^([0-4])\.0$/.test(t)?'time:'+t:t.startsWith('空间波形')?'title':
    t.startsWith('探针 P(')?'probe':t.startsWith('传播 +x')?'legend':t.startsWith('固定质点 P')?'history':
    t==='x / m'?'x-unit':t==='y / m'?'y-unit':t==='y/m'?'history-y-unit':t==='t/s'?'history-x-unit':t.startsWith('探针 Px=')?'handle-tooltip':null;
  let serial=0,rec=null,edit=null;
  const proto=CanvasRenderingContext2D.prototype;
  for(const op of ['fillRect','strokeRect','beginPath','moveTo','lineTo','stroke','fill','arc','fillText']){
    const orig=proto[op];
    proto[op]=function(...args){
      const c=this.canvas;
      if(c?.dataset?.testid==='simulation-canvas'&&test('app-shell')?.dataset.modelId==='wave-vibration-coupling'){
        const m=this.getTransform();
        if(op==='fillRect'&&args[0]===0&&args[1]===0&&Math.abs(m.a*args[2]-c.width)<2&&Math.abs(m.d*args[3]-c.height)<2){
          frames.set(c,{serial:++serial,texts:{},path:[],arc:null});
          // As in the verified M11 native recorder: request the actual next
          // paint synchronously before the backing store draws it. Onstart
          // is observed later, never a prerequisite to the first request.
          if(rec?.c===c&&rec.media.state==='recording'){rec.track.requestFrame();rec.paintRequests++;}
        }
        const f=frames.get(c);
        if(f){
          if(op==='beginPath'){f.path=[];f.arc=null;}
          if(op==='moveTo'||op==='lineTo')f.path.push(xy(m,args[0],args[1]));
          if(op==='arc')f.arc={center:xy(m,args[0],args[1]),r:Math.hypot(m.a,m.b)*args[2]};
          if(op==='stroke'&&f.path.length>=2){
            const color=this.strokeStyle,dash=this.getLineDash(),n=f.path.length;
            if(color==='#67e8f9'&&n>=350)f.wave={box:bounds(f.path),n};
            if(color==='#fbbf24'&&n>=300&&dash.length)f.ghost={box:bounds(f.path),n};
            if(color==='#4ade80'&&n===2&&!dash.length&&!f.shaft)
              f.shaft={from:f.path[0],to:f.path[1]};
            if(color==='#f472b6'&&!dash.length&&n>=2)f.historyTrace={box:bounds(f.path),n,last:f.path.at(-1)};
          }
          if(op==='strokeRect'&&this.strokeStyle==='#52677f')
            f.historyBox=box(m,args[0],args[1],args[0]+args[2],args[1]+args[3]);
          if(op==='fill'&&this.fillStyle==='#4ade80'){
            if(f.arc)f.handle=f.arc;
            else if(f.path.length===3&&!f.arrow)f.arrow={tip:f.path[0],head:f.path.slice(1)};
          }
          if(op==='fillText'){
            const value=String(args[0]),key=idOf(value);
            if(key&&!f.texts[key]){
              const q=this.measureText(value),a=xy(m,args[1],args[2]);
              f.texts[key]={value,a,color:this.fillStyle,fontPx:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.hypot(m.a,m.b),
                fullWidth:q.width,maxWidth:args[3]??null,ink:box(m,args[1]-q.actualBoundingBoxLeft,args[2]-q.actualBoundingBoxAscent,
                  args[1]+q.actualBoundingBoxRight,args[2]+q.actualBoundingBoxDescent)};
            }
          }
        }
      }
      return orig.apply(this,args);
    };
  }
  function snapshot(){
    const c=canvas(),f=c&&frames.get(c),wave=c?.dataset.waveRendered,view=c?.dataset.waveView;
    if(!f||!wave||!view)return null;
    const {path,arc,...paint}=f,title=test('fullscreen-title'),formula=test('fullscreen-formula'),controls=test('fullscreen-controls');
    const play=(controls?.querySelector('[data-testid="btn-play-pause"]')??test('topbar')?.querySelector('[data-testid="btn-play-pause"]'));
    const doc=document.scrollingElement??document.documentElement,visual=window.visualViewport;
    return {paint,state:JSON.parse(wave),view:JSON.parse(view),canvas:rect(c),backing:[c.width,c.height],
      viewport:[innerWidth,innerHeight,devicePixelRatio],chrome:{title:rect(title),formula:rect(formula),controls:rect(controls)},
      formulaMath:[...(formula?.querySelectorAll('.katex .katex-html')??[])].map(x=>({rect:rect(x),font:getComputedStyle(x).fontFamily})),
      fonts:{status:document.fonts.status,katex:[...document.fonts].filter(f=>f.family.includes('KaTeX')&&f.status!=='unloaded')
        .map(f=>[f.family,f.style,f.status])},
      viewportState:{scroll:[scrollX,scrollY],size:[doc.scrollWidth,doc.scrollHeight],visual:visual?[visual.width,visual.height,visual.scale,visual.offsetLeft,visual.offsetTop]:null},
      play:play?.getAttribute('aria-label')??null,theme:document.documentElement.dataset.theme};
  }
  const trackedButtons=new Set(['btn-fullscreen-speech','btn-exit-fullscreen-speech','btn-reset','btn-play-pause']);
  for(const type of ['click','change','keydown','pointerdown','pointermove','pointerup'])document.addEventListener(type,e=>{
    const node=e.target,buttonId=node?.closest?.('button')?.dataset?.testid;
    const testId=buttonId??node?.dataset?.testid??null,ariaLabel=node?.getAttribute?.('aria-label')??null;
    if((type==='click'&&trackedButtons.has(buttonId))||
       (type==='change'&&(testId==='preset-select'||ariaLabel==='播放倍速'))||
       (type==='keydown'&&testId==='preset-select'&&e.key==='ArrowDown')||
       (type.startsWith('pointer')&&(node===canvas()||e.buttons))){
      if(inputs.length<300)inputs.push({type,testId,domId:node?.id||null,ariaLabel,value:node?.value??null,key:e.key??null,
        trusted:e.isTrusted,x:e.clientX??null,y:e.clientY??null,at:performance.now()});
    }
  },true);
  function startEdit(){
    const c=canvas(),before=snapshot();
    if(edit||!c||!before||before.state.t!==0||before.play!=='运行')throw Error('No actual paused probe before drag');
    const frames=[],errors=[];
    let lastX=before.state.probeX;
    const observer=new MutationObserver(()=>{
      try{
        const v=snapshot();
        if(!v||c!==canvas())throw Error('Lost actual editing Canvas');
        if(v.state.probeX!==lastX){
          if(frames.length>=24)throw Error('Unbounded actual probe edits');
          frames.push(v);lastX=v.state.probeX;
        }
      }catch(e){if(!errors.length)errors.push(String(e));}
    });
    observer.observe(c,{attributes:true,attributeFilter:['data-wave-rendered']});
    edit={observer,frames,errors};
  }
  function endEdit(){
    if(!edit)return null;
    const {observer,frames,errors}=edit;
    observer.disconnect();edit=null;return {frames,errors};
  }
  const b64=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(b);});
  function arm(phases){
    const c=canvas(),start=snapshot(),mime='video/webm;codecs=vp8';
    if(rec||!start||start.state.t!==0||start.play!=='运行'||!MediaRecorder.isTypeSupported(mime))throw Error('No exact live paused native canvas at t=0');
    const stream=c.captureStream(0),track=stream.getVideoTracks()[0],media=new MediaRecorder(stream,{mimeType:mime});
    if(typeof track?.requestFrame!=='function')throw Error('Actual canvas frame-request stream unavailable');
    const r={c,stream,track,media,mime,parts:[],bytes:0,chunks:[],trace:[],prefixFrames:0,paintRequests:0,
      phases:{},error:null,ready:false,confirmed:false};
    rec=r;
    let lastSerial=0,lastTime=-1;
    const obs=new MutationObserver(()=>{
      try{
        const s=snapshot();if(!s||s.paint.serial===lastSerial)return;
        if(c!==canvas())throw Error('Native recording lost app Canvas identity');
        lastSerial=s.paint.serial;
        if(s.state.t===0&&s.play==='运行'){r.prefixFrames++;return;}
        if(s.state.t<=lastTime||s.play!=='暂停')return;
        if(!r.confirmed)throw Error('Physical playback advanced before the verified paused prefix');
        lastTime=s.state.t;const f=s.paint;
        if(r.trace.length>450)throw Error('Too many draws in bounded actual clip');
        r.trace.push({t:s.state.t,vy:s.state.probeVy,wallMs:performance.now(),arrow:f.arrow??null,shaft:f.shaft??null,handle:f.handle??null,
          rows:Object.fromEntries(Object.entries(f.texts).filter(([k])=>k.startsWith('x:')).map(([k,v])=>[k,[v.a.x,v.a.y,v.fontPx]])),
          view:s.view,viewport:s.viewport,history:f.historyTrace??null});
        for(const p of phases)if(!r.phases[p.id]&&s.state.t>=p.window[0]&&s.state.t<=p.window[1]){
          r.phases[p.id]={frame:s,png:c.toDataURL('image/png').split(',')[1]};
        }
        if(s.state.t>=1.50)r.ready=true;
      }catch(e){r.error=String(e.stack??e);}
    });
    r.obs=obs;obs.observe(c,{attributes:true,attributeFilter:['data-wave-rendered']});
    media.onstart=()=>{const s=snapshot();r.started={t:s?.state?.t,play:s?.play,wallMs:performance.now()};};
    r.done=new Promise(resolve=>{
      media.ondataavailable=e=>{if(e.data.size){r.parts.push(e.data);r.bytes+=e.data.size;
        const s=snapshot();r.chunks.push({bytes:e.data.size,t:s?.state?.t,wallMs:performance.now()});}};
      media.onstop=()=>resolve(true);media.onerror=e=>{r.error=String(e.error??'Native recorder error');resolve(false);};
    });
    media.start(100);
  }
  function status(){return rec&&{bytes:rec.bytes,started:rec.started??null,prefixFrames:rec.prefixFrames,
    paintRequests:rec.paintRequests,confirmed:rec.confirmed,nativeState:rec.media.state,error:rec.error,ready:rec.ready};}
  function held(r,s){
    return r?.started?.t===0&&r.started.play==='运行'&&s?.state.t===0&&s.play==='运行'&&cIsCurrent(r);
  }
  const cIsCurrent=r=>r.c===canvas();
  async function prefix(){
    const r=rec,s=snapshot();if(!held(r,s)||r.confirmed||!r.bytes||!r.prefixFrames)return null;
    const parts=r.parts.slice(),bytes=parts.reduce((n,p)=>n+p.size,0);
    return {data:await b64(new Blob(parts,{type:r.mime})),bytes,prefixFrames:r.prefixFrames,at:s.state.t};
  }
  function confirm(bytes){
    const r=rec;
    if(!held(r,snapshot())||r.confirmed||bytes<=0||bytes>r.bytes)throw Error('Cannot bind verified paused prefix to same recorder');
    r.confirmed=true;
  }
  const flush=()=>{if(rec?.media.state==='recording')rec.media.requestData();};
  async function finish(){
    const r=rec;if(!r)return null;
    r.obs.disconnect();
    if(r.media.state!=='inactive')r.media.stop();
    const stopped=await Promise.race([r.done,new Promise(ok=>setTimeout(()=>ok(false),5000))]);
    r.stream.getTracks().forEach(t=>t.stop());rec=null;
    return {stopped,trace:r.trace,phases:r.phases,start:r.started??null,chunks:r.chunks,error:r.error,
      prefixFrames:r.prefixFrames,paintRequests:r.paintRequests,confirmed:r.confirmed,
      data:await b64(new Blob(r.parts,{type:r.mime}))};
  }
  window.__pfW01Native={snapshot,inputs,arm,status,prefix,confirm,finish,flush,startEdit,endEdit};
}
const get=(p,k)=>p.getByTestId(k);
const latest=(p,fn,arg,timeout=10000)=>p.waitForFunction(fn,arg,{timeout});
const peek=p=>p.evaluate(()=>window.__pfW01Native.snapshot());
const freeze=({paint:{serial,...paint},...rest})=>({paint,...rest});
const w=r=>r.right-r.left,h=r=>r.bottom-r.top;
const half=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const spread=v=>Math.max(...v)-Math.min(...v);
const tickNames=Array.from({length:9},(_,i)=>'x:'+(i-4));
const timeNames=Array.from({length:5},(_,i)=>'time:'+i+'.0');
const must=['title','probe','legend','history','x-unit','y-unit','history-x-unit','history-y-unit','amp:0.60','amp:-0.60',...tickNames,...timeNames];
function nativeLayout(s,{score=true,sign,probeX=1.5}={}){
  assert.equal(s.theme,'chalkboard');assert.deepEqual(s.viewport,viewport);
  assert.deepEqual(s.viewportState.scroll,[0,0]);const [vw,vh]=viewport;
  assert.deepEqual(s.viewportState.visual,[vw,vh,1,0,0],'Unexpected root scaling or viewport offset');
  const c=s.canvas,[p,q]=s.backing,sx=c.width/p,sy=c.height/q;
  near(sx,1,1e-6,'Expected unscaled DPR1 canvas');near(sy,1,1e-6,'Expected unscaled DPR1 canvas');
  for(const k of ['mode','amplitude','frequency','wavelength','direction','causalFront']){
    const identity={mode:'transverse',amplitude:.6,frequency:.8,wavelength:2.4,direction:'right',causalFront:false};
    assert.equal(s.state[k],identity[k],'Exact classroom setting '+k);
  }
  assert.ok(s.paint.wave?.n>=401&&s.paint.ghost?.n>=321&&s.paint.historyBox,'Native wave/ghost/history graphics missing');
  assert.ok(s.paint.handle,'Missing actual wave-probe handle');
  const point=a=>({x:c.left+a.x*sx,y:c.top+a.y*sy});
  const css=a=>({left:c.left+a.left*sx,right:c.left+a.right*sx,top:c.top+a.top*sy,bottom:c.top+a.bottom*sy});
  const wave=css(s.paint.wave.box),ghost=css(s.paint.ghost.box),historyBox=css(s.paint.historyBox);
  assert.ok(w(wave)>550&&h(wave)>75,'Classroom waveform not usefully sized');
  assert.ok(w(historyBox)>480,'Native displacement-history plane collapsed');
  const glyphs={};
  for(const name of must){
    const t=s.paint.texts[name];assert.ok(t&&/^#[0-9a-f]{6}$/.test(t.color)&&t.fontPx>0,'Missing real label '+name);
    if(t.maxWidth!==null)assert.ok(t.maxWidth>=t.fullWidth-.05,'Rendered label had to squeeze its ink '+name);
    glyphs[name]={at:point(t.a),ink:css(t.ink),font:t.fontPx*sx,value:t.value,color:t.color};
  }
  const ticks=tickNames.map(k=>glyphs[k]),times=timeNames.map(k=>glyphs[k]);
  const rowSpread=spread(ticks.map(k=>k.at.y)),minWaveGutter=Math.min(...ticks.map(k=>k.ink.top-wave.bottom));
  const scopeWidth=w(wave),historyGap=glyphs.history.ink.top-Math.max(...ticks.map(k=>k.ink.bottom));
  const amplitudeGutter=Math.min(wave.left-glyphs['amp:0.60'].ink.right,wave.left-glyphs['amp:-0.60'].ink.right);
  const handle=point(s.paint.handle.center),shaft=s.paint.shaft&&{from:point(s.paint.shaft.from),to:point(s.paint.shaft.to)};
  const tip=s.paint.arrow&&point(s.paint.arrow.tip);
  const exposed=tip?Math.abs(tip.y-handle.y)-s.paint.handle.r*sx:null;
  const seenSign=tip?-Math.sign(tip.y-handle.y):null;
  const arrow={tip,handle,shaft,visibleBeyondHandleCSS:exposed,seenSign,reportedVy:s.state.probeVy};
  if(score){
    assert.equal(s.state.probeX,probeX,'Requested actual native probe x');
    const font=12;
    near(glyphs['x:0'].font,font,.15,'Actual scaled spatial ruler');
    near(glyphs.probe.font,font,.15,'Actual scaled probe text');
    near(glyphs.history.font,font,.15,'Actual scaled history title');
    near(glyphs.title.font,13,.15,'Actual scaled waveform title');
    near(glyphs['time:0.0'].font,11,.15,'Actual scaled anchored history tick');
    assert.ok(rowSpread<=1&&minWaveGutter>=2&&historyGap>=.7&&amplitudeGutter>=4,'Spatial labels detach or overlap plotted material');
    for(let i=0;i<9;i++)near(ticks[i].at.x,wave.left+scopeWidth*i/8,1,'Signed label remains over the actual x coordinate');
    for(let i=0;i<5;i++)near(times[i].at.x,historyBox.left+w(historyBox)*i/4,1,'Time label anchored to the actual history axis');
    for(const [name,g] of Object.entries(glyphs)){
      assert.ok(g.ink.left>=c.left&&g.ink.right<=c.right&&g.ink.top>=c.top&&g.ink.bottom<=c.bottom,'Native label clips '+name);
      for(const [k,b] of Object.entries(s.chrome))if(b&&b.width>0&&b.height>0)
        assert.ok(half(g.ink,b)>=.4,'Native label in '+k+': '+name);
    }
    if(sign!==undefined){
      assert.equal(Math.sign(s.state.probeVy),sign,'Requested previously observed signed phase not sampled');
      assert.ok(Math.abs(s.state.probeVy)>1.5,'Too near a zero-value display');
      assert.ok(tip&&shaft&&exposed>=11,'Native arrowhead is not sufficiently clear of the actual probe handle');
      near(tip.x,handle.x,.65,'Actual direction cue attached to the same physical x');
      near(shaft.from.x,handle.x,.65,'Cue shaft starts at actual probe x');
      near(shaft.from.y,handle.y,.65,'Cue shaft starts at actual probe y');
      assert.equal(seenSign,sign,'Actual native direction cue has the wrong vertical sign');
    }
  }
  return {wave,ghost,historyBox,glyphs,tickAnchors:ticks.map(k=>k.at),rowSpread,minWaveGutter,historyGap,amplitudeGutter,arrow};
}
function nativeFile(bytes,name,expected,kind){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.subarray(12,16).toString(),'IHDR');
  const size=[bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
  assert.deepEqual(size,expected,'Raw, native bitmap size');
  fs.writeFileSync(path.join(out,name),bytes);return {file:name,size,bytes:bytes.length,sha256:hash(bytes),kind};
}
async function originalInk(p,bytes,layout,wantSign,canvasOffset={left:0,top:0}){
  const checks=Object.entries(layout.glyphs).map(([name,g])=>[name,g.ink,g.color]);
  if(wantSign!==undefined){
    const {tip,handle}=layout.arrow,y=tip.y;
    checks.push(['signed-tip-ink',{left:tip.x-5,right:tip.x+5,top:Math.max(Math.min(y,handle.y),y-5),
      bottom:Math.min(Math.max(y,handle.y),y+5)},'#4ade80']);
  }
  const ink=await p.evaluate(async({data,checks,offset})=>{
    const src=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const img=await createImageBitmap(new Blob([src],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);img.close();
    return checks.map(([name,b,color])=>{
      const l=Math.max(0,Math.floor(b.left-offset.left)-1),t=Math.max(0,Math.floor(b.top-offset.top)-1);
      const r=Math.min(c.width,Math.ceil(b.right-offset.left)+1),d=Math.min(c.height,Math.ceil(b.bottom-offset.top)+1);
      if(l>=r||t>=d)return {name,count:0};
      const rgb=x.getImageData(l,t,r-l,d-t).data,target=color.slice(1).match(/../g).map(v=>parseInt(v,16));
      let count=0;
      for(let i=0;i<rgb.length;i+=4){
        const ds=target.map((v,j)=>Math.abs(v-rgb[i+j]));
        if(rgb[i+3]===255&&Math.max(...ds)<=52&&ds.reduce((a,b)=>a+b,0)<=117)count++;
      }
      return {name,count,bounds:[l,t,r,d],color};
    });
  },{data:bytes.toString('base64'),checks,offset:canvasOffset});
  for(const check of ink)assert.ok(check.count>=4,'No corroborating color-specific original pixel ink: '+check.name);
  return ink;
}
async function settled(p){
  return p.evaluate(async()=>{
    const start=performance.now(),trace=[];
    return new Promise(resolve=>{
      const timer=setTimeout(()=>{stopped=true;resolve({ready:false,trace});},7500);
      let stopped=false,prev='',sameAt=0,count=0;
      const step=()=>{
        if(stopped)return;
        const s=window.__pfW01Native.snapshot(),now=performance.now();
        if(s?.paint?.wave&&s.formulaMath.some(x=>x.rect.width>0&&x.font.includes('KaTeX'))&&
            s.fonts.status==='loaded'&&s.fonts.katex.some(x=>x[2]==='loaded')&&s.play==='运行'){
          const {paint:{serial,...paint},...rest}=s,key=JSON.stringify({paint,...rest});
          if(key!==prev){prev=key;sameAt=now;count=0;
            trace.push({ms:now-start,t:s.state.t,formula:s.chrome.formula,fonts:s.fonts.status});
            if(trace.length>24)trace.shift();
          }
          if(++count>=5&&now-sameAt>=130){stopped=true;clearTimeout(timer);resolve({ready:true,trace,stableMs:now-sameAt,stableFrames:count});return;}
        }else{prev='';count=0;}
        requestAnimationFrame(step);
      };
      document.fonts.ready.then(()=>requestAnimationFrame(step));
    });
  });
}
async function fullStill(p,row,name,{score=true,sign,probeX=1.5}={}){
  row.readiness??={};
  row.readiness[name]=await settled(p);assert.ok(row.readiness[name].ready,'Actual formula/paint was not stable: '+name);
  const before=await peek(p);
  const bytes=await p.screenshot({scale:'device',caret:'initial'});
  const after=await peek(p);
  const file=nativeFile(bytes,name+'.png',viewport.slice(0,2),score?'SCORED_COMPOSITED_ORIGINAL':'DIAGNOSTIC_CUSTOM_RENDER');
  row.resultFiles.push(file);row.stills??={};row.stills[name]={file,before,after};
  assert.deepEqual(freeze(after),freeze(before),'Actual formula/paint/viewport changed around '+name);
  const layout=nativeLayout(before,{score,sign,probeX});
  row.stills[name].layout=layout;
  if(score)row.stills[name].pixelInk=await originalInk(p,bytes,layout,sign);
  return {frame:before,layout};
}

async function openPage(p,host,row,{slow=false}={}){
  p.setDefaultTimeout(11000);
  p.on('pageerror',e=>row.pageErrors.push(String(e)));
  p.on('console',m=>{if(row.console.length<100)row.console.push([m.type(),m.text().slice(0,1000)]);});
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(installNative);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await latest(p,m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const pick=get(p,'preset-select');await pick.waitFor({state:'visible'});
  assert.equal(await pick.locator('option[value="'+specimen+'"]').count(),1);
  if(await pick.inputValue()!==specimen)await pick.selectOption(specimen);
  assert.equal(await pick.inputValue(),specimen);
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){
    const tools=get(p,'btn-tools-menu');await tools.click();await get(p,'btn-theme').click();
    await latest(p,()=>document.documentElement.dataset.theme==='chalkboard');
    if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
  }
  if(slow){
    const speed=p.getByRole('combobox',{name:'播放倍速',exact:true});
    await speed.selectOption('0.5');assert.equal(await speed.inputValue(),'0.5');row.playbackRateAtRealControl=.5;
  }
  await enter(p,row.name,row);
  return pick;
}
async function enter(p,tag,row){
  await get(p,'btn-fullscreen-speech').click();
  await get(p,'fullscreen-controls').waitFor({state:'visible'});
  await get(p,'fullscreen-formula').waitFor({state:'visible'});
  const first=await settled(p);assert.ok(first.ready,'Initial presentation did not settle for warm-up');
  row.firstPaint??={};row.firstPaint[tag]={before:await peek(p),ready:first};
  const raw=await p.screenshot({scale:'device'});
  row.firstPaint[tag].file=nativeFile(raw,tag+'--unscored-first.png',viewport.slice(0,2),'UNSCORED_WARMUP');
  row.firstPaint[tag].after=await peek(p);
}
function videoSyntax(file,expected){
  const j=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_streams','-show_frames',
    '-show_entries','stream=codec_name,width,height:frame=best_effort_timestamp_time','-of','json',file],
  {encoding:'utf8',timeout:25000,maxBuffer:1024*1024}));
  assert.equal(j.streams?.length,1,'Exactly one selected native video stream');
  assert.deepEqual([j.streams[0].width,j.streams[0].height],expected,'Independent native WebM dimensions');
  assert.equal(j.streams[0].codec_name,'vp8');
  const pts=j.frames.map(x=>Number(x.best_effort_timestamp_time));
  assert.ok(pts.length>=1&&pts.length<=500&&pts.every((x,i)=>Number.isFinite(x)&&(!i||x>pts[i-1])),'Native video has no advancing valid PTS');
  return pts;
}
function greenVideoPoint(rgb,b){
  let count=0,xs=0,ys=0;
  for(let y=0,i=0;y<b.h;y++)for(let x=0;x<b.w;x++,i+=3){
    const r=rgb[i],g=rgb[i+1],bl=rgb[i+2];
    if(g>=128&&g-r>=42&&g-bl>=26){count++;xs+=x+.5;ys+=y+.5;}
  }
  return count>=12&&count<=b.w*b.h*.45?{x:b.x+xs/count,y:b.y+ys/count,count}:null;
}
function decodedProbe(file,pts,centers,size){
  assert.ok(centers.length&&centers.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  const x=Math.max(0,Math.floor((Math.min(...centers.map(p=>p.x))-16)/2)*2);
  const y=Math.max(0,Math.floor((Math.min(...centers.map(p=>p.y))-30)/2)*2);
  const right=Math.min(size[0],Math.ceil((Math.max(...centers.map(p=>p.x))+16)/2)*2);
  const bottom=Math.min(size[1],Math.ceil((Math.max(...centers.map(p=>p.y))+30)/2)*2);
  const b={x,y,w:right-x,h:bottom-y},bytes=b.w*b.h*3;
  assert.ok(b.w<=96&&b.h<=340&&bytes>0,'Actual probe moved outside bounded decode region');
  // Exact historical decoder ordering (M11); crop only an independent
  // diagnostic from the archive, never resize or change the delivered video.
  const raw=execFileSync('ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-threads','1','-i',file,'-an','-sn',
    '-vf','crop='+[b.w,b.h,b.x,b.y].join(':'),'-pix_fmt','rgb24','-vsync','0','-f','rawvideo','pipe:1'],
  {timeout:25000,maxBuffer:50*1024*1024});
  assert.equal(raw.length,pts.length*bytes,'Real decoded pixel frame count differs from native PTS');
  return {box:b,frames:pts.map((t,i)=>({t,p:greenVideoPoint(raw.subarray(i*bytes,(i+1)*bytes),b)}))};
}
function assertZeroInk(decoded,center){
  assert.ok(decoded.frames.every(v=>v.p&&Math.abs(v.p.x-center.x)<=9&&Math.abs(v.p.y-center.y)<=12),
    'Native VP8 prefix pixels do not show the actual stable zero probe');
}
function activeInk(frames,center,excursion){
  const visible=frames.filter(v=>v.p&&Math.abs(v.p.x-center.x)<=9),ys=visible.map(v=>v.p.y);
  const distinct=new Set(ys.map(y=>Math.round(y/3))).size;
  assert.ok(visible.length>=Math.ceil(frames.length*.90)&&distinct>=12&&spread(ys)>=excursion*.65,
    'Actual native VP8 comes back flat/frozen or lacks the full visible probe excursion');
  return {visible:visible.length,distinct3CSSRows:distinct,observedExcursion:spread(ys)};
}
function retainWindows(row,capture){
  row.windows??={};
  for(const def of phases){
    const a=capture.phases?.[def.id];if(!a?.frame||!a?.png||row.windows[def.id])continue;
    const native=Buffer.from(a.png,'base64');
    const f=nativeFile(native,'line-1280--'+def.id+'-original-canvas.png',a.frame.backing,'ACTUAL_NATIVE_PAINT_PENDING_GATES');
    row.resultFiles.push(f);row.windows[def.id]={file:f,frame:a.frame,archiveWindow:def};
  }
}
async function motion(p,row,initial){
  const bar=get(p,'fullscreen-controls'),play=bar.getByTestId('btn-play-pause'),reset=bar.getByTestId('btn-reset');
  assert.equal(await play.getAttribute('aria-label'),'运行');
  const backing=initial.frame.backing,mark=initial.frame.paint.handle.center;
  let cap,confirmed=null;
  row.phase='one-native-recorder-paused-zero';row.primes=[];
  await p.evaluate(phase=>window.__pfW01Native.arm(phase),phases);
  try{
    let lastBytes=0;
    for(let attempt=1;attempt<=5&&!confirmed;attempt++){
      const prime={attempt,before:await p.evaluate(()=>window.__pfW01Native.status())};row.primes.push(prime);
      // No wait on recorder onstart here. Repaint the real app Canvas at
      // paused t=0; our on-paint hook requests the frame before filling it.
      await reset.click();
      try{
        await latest(p,n=>window.__pfW01Native.status()?.prefixFrames>n,prime.before.prefixFrames,1450);
        const quiet=await settled(p);prime.settle=quiet;
        assert.ok(quiet.ready,'Actual reset did not stabilize at paused zero');
        assert.deepEqual((await peek(p)).state,initial.frame.state,'Real reset did not repaint exact initial physical state');
        await p.evaluate(()=>window.__pfW01Native.flush());
        await latest(p,n=>{
          const st=window.__pfW01Native.status();
          return st?.error||(st?.started?.t===0&&st?.started?.play==='运行'&&st?.bytes>n);
        },lastBytes,1000);
        prime.after=await p.evaluate(()=>window.__pfW01Native.status());
        assert.ok(!prime.after.error,'Recorder failed before Play: '+prime.after.error);
        const z=await p.evaluate(()=>window.__pfW01Native.prefix());
        assert.ok(z?.at===0&&z.prefixFrames>=1&&z.bytes>lastBytes,'No advancing real prefix bytes at zero');
        const bytes=Buffer.from(z.data,'base64'),file='line-1280--unscored-preplay-candidate-'+attempt+'.webm';
        assert.equal(bytes.length,z.bytes);
        lastBytes=z.bytes;fs.writeFileSync(path.join(out,file),bytes);
        prime.file={file,sha256:hash(bytes),bytes:bytes.length};
        const pts=videoSyntax(path.join(out,file),backing);
        const witness=decodedProbe(path.join(out,file),pts,[mark],backing);
        assertZeroInk(witness,mark);assert.ok(pts.length<=20,'Pre-Play clip exceeded the bounded priming envelope');
        await p.evaluate(n=>window.__pfW01Native.confirm(n),bytes.length);
        confirmed={bytes,pts,witness};row.prefix={...prime.file,pts,decodedProbe:witness,exclusivePausedT0:true,sourceActualCanvas:true};
      }catch(e){
        prime.error=String(e.stack??e);prime.after??=await p.evaluate(()=>window.__pfW01Native.status()).catch(()=>null);
      }
    }
    assert.ok(confirmed,'No authentic decoded same-Canvas pre-Play prefix; Play was not pressed');
    row.phase='one-uninterrupted-native-wave-play';
    const prePlayInput=await p.evaluate(()=>window.__pfW01Native.inputs.length);
    await play.click();
    await latest(p,()=>{const st=window.__pfW01Native.status();return st?.ready||st?.error;},undefined,9000);
    const explicitlyPaused=await play.getAttribute('aria-label')==='暂停';
    if(explicitlyPaused)await play.click();
    await latest(p,()=>window.__pfW01Native.snapshot()?.play==='运行');
    row.actualPlayEvents=(await p.evaluate(n=>window.__pfW01Native.inputs.slice(n),prePlayInput))
      .filter(e=>e.type==='click'&&e.testId==='btn-play-pause');
    cap=await p.evaluate(()=>window.__pfW01Native.finish());
    assert.ok(cap?.data,'No native recording bytes returned');
    const data=Buffer.from(cap.data,'base64'),filename='line-1280--scored-live-canvas.webm';
    fs.writeFileSync(path.join(out,filename),data);row.video={file:filename,sha256:hash(data),bytes:data.length};
    row.trace=cap.trace;row.chunkLog=cap.chunks;row.recorder={start:cap.start,paintRequests:cap.paintRequests,
      prefixFrames:cap.prefixFrames,confirmed:cap.confirmed,stopped:cap.stopped,error:cap.error};
    retainWindows(row,cap);
    assert.ok(cap.stopped&&cap.confirmed&&!cap.error,'Native recorder failed: '+cap.error);
    assert.ok(data.subarray(0,confirmed.bytes.length).equals(confirmed.bytes),'Final motion has a synthetic or unrelated prefix');
    const pts=videoSyntax(path.join(out,filename),backing);
    assert.deepEqual(pts.slice(0,confirmed.pts.length),confirmed.pts,'Pre-Play native PTS changed in the joined recording');
    const activePts=pts.slice(confirmed.pts.length);
    assert.ok(activePts.length>=30&&activePts.at(-1)-activePts[0]>=2.6,'Native active movie too short');
    const maxPtsGap=Math.max(...activePts.slice(1).map((t,i)=>t-activePts[i]));
    assert.ok(maxPtsGap<=.22,'Visible movie has an unsupported cadence gap');
    assert.ok(cap.trace.length>=40&&cap.trace.at(-1).t>=1.50,'No complete physical-cycle paint trace');
    const first=cap.trace[0],last=cap.trace.at(-1),timeRate=(last.t-first.t)/((last.wallMs-first.wallMs)/1000);
    assert.ok(row.actualPlayEvents.length===(explicitlyPaused?2:1)&&row.actualPlayEvents.every(e=>e.trusted)&&
      row.actualPlayEvents[0].at<=first.wallMs&&(!explicitlyPaused||last.wallMs<=row.actualPlayEvents[1].at),
    'Continuous paint trace not bracketed by the actual trusted UI Play/Pause');
    assert.ok(timeRate>.30&&timeRate<.76,'Actual live paint trace inconsistent with settled real .5 selector');
    const rowAtZero=Object.fromEntries(Object.entries(initial.frame.paint.texts).filter(([k])=>tickNames.includes(k))
      .map(([k,v])=>[k,[v.a.x,v.a.y,v.fontPx]]));
    for(const tr of cap.trace){
      assert.deepEqual(tr.rows,rowAtZero,'Actual moving scene shifted the signed label row');
      assert.deepEqual(tr.view,initial.frame.view,'Actual wave view changed during continuous playback');
      assert.deepEqual(tr.viewport,initial.frame.viewport,'Viewport changed during native recording');
      if(Math.abs(tr.vy)>1e-8){
        assert.ok(tr.arrow&&tr.shaft&&tr.handle,'Nonzero observed velocity lost its rendered direction cue');
        assert.equal(-Math.sign(tr.arrow.tip.y-tr.handle.center.y),Math.sign(tr.vy),'Actual rendered cue inverted during playback');
      }else assert.ok(!tr.arrow,'A zero-velocity scene drew a fake direction');
    }
    const maxSimStep=Math.max(...cap.trace.slice(1).map((t,i)=>t.t-cap.trace[i].t));
    assert.ok(maxSimStep<=.11&&cap.trace[0].t<=.11,'Native paint trace has a timeline break');
    const centers=cap.trace.map(w=>w.handle.center);
    const decoded=decodedProbe(path.join(out,filename),pts,[mark,...centers],backing);
    row.video.decodedProbe=decoded;
    assertZeroInk({frames:decoded.frames.slice(0,confirmed.pts.length)},mark);
    row.video.activeInk=activeInk(decoded.frames.slice(confirmed.pts.length),mark,spread(centers.map(c=>c.y)));
    row.video.actualPTS=pts;
    Object.assign(row.video,{activeFrames:activePts.length,maxPtsGap,observedPhysicalRate:timeRate,maxSimStep,lastSimT:last.t});
    row.phase='independent-existing-signed-window-pixel-readback';
    for(const def of phases){
      const record=row.windows[def.id];assert.ok(record,'Actual named signed window not painted');
      const a=record.frame,native=fs.readFileSync(path.join(out,record.file.file));
      assert.ok(a.state.t>=def.window[0]&&a.state.t<=def.window[1]);
      const layout=nativeLayout(a,{sign:def.sign});
      record.layout=layout;record.ink=await originalInk(p,native,layout,def.sign,a.canvas);
      // Promotion only after direct geometry, actual artifact pixels, and
      // the same recorder have all proved the scoped moving condition.
      record.file.kind='SCORED_NATIVE_PAINT_SAME_CONTINUOUS_RECORDING';
    }
  }finally{
    if(!cap){
      const rawBeforeFinish=await p.evaluate(()=>window.__pfW01Native.status()).catch(()=>null);
      const d=await p.evaluate(()=>window.__pfW01Native.finish()).catch(e=>({error:String(e)}));
      row.recordingHold={rawBeforeFinish,error:d?.error??null,start:d?.start??null,
        chunks:d?.chunks??[],trace:d?.trace??[],prefixFrames:d?.prefixFrames??0,paintRequests:d?.paintRequests??0};
      if(d?.data){
        const bytes=Buffer.from(d.data,'base64'),file='line-1280--unqualified-native-diagnostic.webm';
        fs.writeFileSync(path.join(out,file),bytes);Object.assign(row.recordingHold,{file,sha256:hash(bytes)});
      }
      if(d?.phases)retainWindows(row,d);
    }
  }
}
const wavePose=v=>{const {automatic,...sameWorld}=v.view;return sameWorld;};
function proveSameAnnotationLane(before,after){
  assert.deepEqual(after.tickAnchors,before.tickAnchors,'Probe-only edit jumps the signed x tick lane');
  for(const [id,initial] of Object.entries(before.glyphs)){
    assert.ok(after.glyphs[id],'Probe-only edit dropped label '+id);
    assert.equal(after.glyphs[id].font,initial.font,'Probe-only edit jumps label font '+id);
  }
}
async function probeDrag(p,row,pick){
  const full=get(p,'fullscreen-controls');
  row.phase='actual-paused-named-before-probe';
  const begin=await fullStill(p,row,'control--named-before',{score:true,sign:-1});
  assert.equal(begin.frame.state.t,0);const {handle}=begin.layout.arrow;
  await p.mouse.move(handle.x,handle.y);
  await latest(p,()=>!!window.__pfW01Native.snapshot()?.paint?.texts?.['handle-tooltip']);
  row.hover=(await peek(p)).paint.texts['handle-tooltip'];
  assert.ok(row.hover.value.includes('1.5'),'Actual probe tooltip not on the authored handle');
  const moveX=handle.x-(w(begin.layout.wave)/8)*.4;
  row.phase='actual-paused-probe-only-pointer-trace';
  await p.evaluate(()=>window.__pfW01Native.startEdit());
  try{
    await p.mouse.down();await p.mouse.move(moveX,handle.y,{steps:6});await p.mouse.up();
    await latest(p,()=>{const f=window.__pfW01Native.snapshot();return f?.state.probeX===1.1&&f?.state.t===0&&f?.play==='运行';});
  }finally{
    row.actualProbeDrag=await p.evaluate(()=>window.__pfW01Native.endEdit());
  }
  await p.mouse.move(28,16);
  row.phase='authentic-custom-pose-paused-in-same-fullscreen';
  const custom=await fullStill(p,row,'control--custom-after-probe',{score:true,sign:-1,probeX:1.1});
  assert.equal(custom.frame.state.probeX,1.1,'Actual drag in wrong direction or magnitude');
  assert.equal(custom.frame.state.t,0);assert.equal(custom.frame.play,begin.frame.play);
  const unchanged=['mode','amplitude','frequency','wavelength','direction','causalFront'];
  for(const k of unchanged)assert.equal(custom.frame.state[k],begin.frame.state[k]);
  assert.deepEqual(wavePose(custom.frame),wavePose(begin.frame),'Probe edit changed the actual camera geometry');
  assert.ok(Math.abs(custom.layout.arrow.handle.x-begin.layout.arrow.handle.x)>25,'Actual drawn probe did not follow its control');
  proveSameAnnotationLane(begin.layout,custom.layout);
  const {frames,errors}=row.actualProbeDrag;
  assert.deepEqual(errors,[]);
  assert.ok(frames.length>=2&&frames.at(-1).state.probeX===1.1,'No actual intermediate painted probe pose preserved');
  let last=begin.frame.state.probeX;
  row.editLayouts=[];
  for(const f of frames){
    assert.ok(f.state.probeX<last&&[1.4,1.3,1.2,1.1].includes(f.state.probeX),'Actual probe samples reverse or overshoot expected gesture');
    assert.equal(f.state.t,0);assert.equal(f.play,begin.frame.play);
    for(const k of unchanged)assert.equal(f.state[k],begin.frame.state[k]);
    assert.deepEqual(wavePose(f),wavePose(begin.frame),'Probe edit jumped the actual camera while dragging');
    const l=nativeLayout(f,{sign:-1,probeX:f.state.probeX});
    row.editLayouts.push({probeX:f.state.probeX,t:f.state.t,layout:l});
    proveSameAnnotationLane(begin.layout,l);last=f.state.probeX;
  }
  await full.getByTestId('btn-exit-fullscreen-speech').click();await pick.waitFor({state:'visible'});
  row.visibleCustomPreset=await pick.inputValue();
  assert.equal(row.visibleCustomPreset,'','Actual probe drag did not switch to custom parameters');
  const options=await pick.locator('option').evaluateAll(nodes=>nodes.slice(0,2).map(e=>e.value));
  assert.deepEqual(options,['',specimen],'Trusted restore would step through an unrelated case');
  const beforeKey=await p.evaluate(()=>window.__pfW01Native.inputs.length);
  await pick.focus();await pick.press('ArrowDown');
  await latest(p,v=>document.querySelector('[data-testid="preset-select"]')?.value===v,specimen);
  assert.equal(await pick.inputValue(),specimen);
  await enter(p,'control--named-restored',row);
  row.phase='actual-named-restoration';
  const back=await fullStill(p,row,'control--named-restored',{score:true,sign:-1});
  assert.deepEqual(back.frame.state,begin.frame.state,'Named restore did not recover exact paused physical state');
  proveSameAnnotationLane(begin.layout,back.layout);
  row.inputs=await p.evaluate(()=>window.__pfW01Native.inputs.slice());
  const restore=row.inputs.slice(beforeKey);
  assert.ok(restore.some(e=>e.type==='keydown'&&e.testId==='preset-select'&&e.key==='ArrowDown'&&e.trusted),
    'No real keyboard key reaching the actual preset selector');
  assert.ok(restore.some(e=>e.type==='change'&&e.testId==='preset-select'&&e.domId==='preset-select'&&
    e.ariaLabel==='课堂预设'&&e.value===specimen&&e.trusted),'No authentic restored selector change');
  for(const type of ['pointerdown','pointermove','pointerup'])
    assert.ok(row.inputs.some(e=>e.type===type&&e.testId==='simulation-canvas'&&e.trusted),'No real probe '+type);
  row.customContinuity={
    before:{x0:begin.layout.tickAnchors[4],font:begin.layout.glyphs['x:0'].font},
    during:row.editLayouts.map(e=>({probeX:e.probeX,x0:e.layout.tickAnchors[4],font:e.layout.glyphs['x:0'].font})),
    after:{x0:custom.layout.tickAnchors[4],font:custom.layout.glyphs['x:0'].font},
    restored:{x0:back.layout.tickAnchors[4],font:back.layout.glyphs['x:0'].font},
    disposition:'PASS_ONLY_OBSERVED_ACTUAL_PAUSED_PROBE_DRAG_AND_NAMED_RESTORE',
  };
}
function testOnly(){
  const calls=[], select={}, controls={}, locators={'preset-select':select,'fullscreen-controls':controls};
  const page={getByTestId(id){assert.equal(this,page);calls.push(id);return locators[id];}};
  assert.equal(get(page,'preset-select'),select);
  assert.equal(get(page,'fullscreen-controls'),controls);
  assert.deepEqual(calls,['preset-select','fullscreen-controls']);
  assert.equal(spread([3,3,3]),0);assert.equal(spread([2,9]),7);
  assert.ok(half({left:10,right:33,top:4,bottom:28},{left:30,right:100,top:10,bottom:29})<0);
  assert.ok(half({left:10,right:27,top:4,bottom:28},{left:30,right:100,top:10,bottom:29})>0);
  assert.ok(phases.every(p=>p.priorTime>=p.window[0]&&p.priorTime<=p.window[1]&&Math.sign(p.priorVy)===p.sign));
  assert.notDeepEqual(freeze({paint:{serial:1},chrome:{formula:31}}),freeze({paint:{serial:2},chrome:{formula:32}}));
  const crop={x:20,y:40,w:8,h:8};
  const probe=(color)=>{
    const rgb=Buffer.alloc(crop.w*crop.h*3);
    for(let y=2;y<6;y++)for(let x=2;x<6;x++)rgb.set(color,(y*crop.w+x)*3);
    return greenVideoPoint(rgb,crop);
  };
  assert.deepEqual(probe([74,222,128]),{x:24,y:44,count:16});
  assert.equal(probe([103,232,249]),null); // waveform can't satisfy green-only ink
  assert.throws(()=>activeInk(Array.from({length:40},()=>({p:{x:24,y:44}})),{x:24,y:44},110));
  assert.throws(()=>assertZeroInk({frames:[{p:{x:24,y:64}}]},{x:24,y:44}));
  assert.doesNotThrow(()=>activeInk(Array.from({length:40},(_,i)=>({p:{x:24,y:44+3*i}})),{x:24,y:44},110));
  console.log('W01 R4 static guard fixtures passed. Not browser qualification.');
}
async function main(){
  const report={source,scope,reused,priorPhaseWindows:phases,verdict:'NOT_RUN',cases:[],limits:[
    '1280x720 DPR1 chalkboard only, the named transverse-slope-rule and its observed probe-only paused custom edit; direct Ground in Chromium. No other W01 mode, story, theme or external hardware certification.',
    'Unscored first-paint PNGs and real decoder prefix candidates are retained separately. One unbroken native app Canvas recorder, real decoded motion ink, and actual signed phase originals; prior UHD was not rerun.',
    'Native readout verifies already-known phase signs and unchanged displayed semantics. No independent slope derivation or physics replay.',
    'Control continuity describes the observed real paused probe-only drag and keyboard restore, not arbitrary customizations or a continuous drag video.']};
  fs.mkdirSync(out,{recursive:true});
  let browser,server;
  try{
    assert.ok(scope==='line-1280');Object.assign(report,proveBuild());
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;browser=await launchBrowser();report.browser=browser.version();
    async function attempt(name,action,{slow=false}={}){
      const row={name,resultFiles:[],external:[],pageErrors:[],console:[],phase:'open-exact-scene'};report.cases.push(row);
      let pg;
      try{
        const [width,height,deviceScaleFactor]=viewport;
        pg=await browser.newPage({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block'});
        const pick=await openPage(pg,host,row,{slow});await action(pg,row,pick);
        row.inputs??=await pg.evaluate(()=>window.__pfW01Native.inputs.slice());
        assert.deepEqual(row.pageErrors,[]);assert.deepEqual(row.external,[]);
        row.phase='complete';
      }catch(e){
        row.error=String(e.stack??e);
        if(pg){row.actualAtFailure=await peek(pg).catch(()=>null);row.inputs??=await pg.evaluate(()=>window.__pfW01Native.inputs.slice()).catch(()=>[]);}
      }
      finally{if(pg)await pg.close();}
    }
    await attempt(scope+'-named',async(p,row)=>{
      row.phase='scored-native-named-t0';
      const initial=await fullStill(p,row,row.name+'--t0',{sign:-1});
      assert.equal(initial.frame.state.t,0);assert.equal(initial.frame.play,'运行');
      await motion(p,row,initial);
    },{slow:true});
    await attempt('line-1280-control',probeDrag);
    const hold=report.cases.some(x=>x.error);
    report.verdict=hold?'HOLD_SOME_EXACT_W01_NATIVE_EVIDENCE_RETAINED':'PASS_SCOPED_NATIVE_W01_COMPACT_AND_PROBE_LINEAGE_ONLY';
    if(hold)process.exitCode=1;
  }catch(e){report.error=String(e.stack??e);report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;}
  finally{
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({scope,verdict:report.verdict,error:report.error,
      cases:report.cases.map(x=>({name:x.name,phase:x.phase,error:x.error,custom:x.customContinuity?.disposition}))}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))testOnly();
else await main();
