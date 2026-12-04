import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const model='optics-wave-interference',source='0d40153cc26f1e8550572296135258c45bcb47e3';
const specimens=[
  {id:'newton-dense-outer-rings',half:true,radius:.3333333148148143,wavelength:400,index:1.8,lens:.5},
];
const reused={
  denseNativeOptics:{run:47084119564,artifact:15705854936,archiveSha256:'0fd8f10ebc1d383e345c393eae452694311b99780d0861ca388240dea6b9fee4',
    reportSha256:'230769e54dda27633f01e20c3a23588dd67f4e9f6171527b1c702bc3b150d95d',
    pngSha256:'167b43089d81cb03394b9827933c57db194e8a352066e50b7e9212dea8dc76bc',source:'e9fdce528c1aebd1e801fb43bc7727d615cbed01',
    scope:'Same dense t=0, center darkness, first positive dark radius and prior actual 1440x900 finite-display response; no new optical derivation'},
  denseBoundary:{run:46931703389,artifact:15634238663,archiveSha256:'5cce6729220b9a59331bc9fe9b7d0929aec5fa15b2c5d1853d3143dc4b5774da',
    reportSha256:'a8c9a6e095faad8d23e1ffae093b9dad37c44344c640f78d7aa3701fb905f9d6',
    fullscreenSha256:'ea328ffcc65480a738b5621c9d396b6da2761ecf94c4f2309d5a5ac2a01fe7f9',
    boundarySha256:'1feb6a01e5524dd10540610f03e9adf77157a430af18e496cf7b82303ed25f8a',
    scope:'Prior actual 1920x1080 named t=0 and 400→405→400 live adjustment/restore; samples only, not a repeated action or strict layout signoff'},
  nondenseLayoutRecipe:{source:'8b3ea5e388397dfc2cbd4d635e7dc8cdc3422a60',
    compact:{run:47267284253,artifact:15809551827,archiveSha256:'78c6a0466051e01a4d099fd5748b16dfd761eca869a9f8eb5a9ae18d17120822'},
    uhd:{run:47264824284,artifact:15808505715,archiveSha256:'a37ad8a32452ef1d26139114b2c5420251d979210c76b82d5b892490e6fa31ea'},
    scope:'Two other static Newton specimens are not replayed. Reuse their exact capture recipe, bounds, and genuinely measured glyph targets only.'}
};
const productBlobs=Object.freeze({
  'simulations/optics-wave-interference/presets.ts':'c5eff48375cfe37128e4cceb4176df68e4c65ee6',
  'simulations/optics-wave-interference/engine.ts':'d367b362ea9024128a56a06e35942a9fe539c27a',
  'simulations/optics-wave-interference/sceneGeometry.ts':'e2751fd25775678b3c8589e51c3a27889ef2c359',
  'simulations/optics-wave-interference/plugin.ts':'6fd553d971292ae39a26d9092ea7ab03793798e4',
  'apps/web/src/stage/o01NewtonPresentation.ts':'c8b6ad1bc7393eb5699b2d0cb59fd2f663a2f0af',
  'apps/web/src/components/SimulationStage.tsx':'36b0d121ff4076079cf80fcdb23aae4cbe224584',
});
const captureSourceReferences={
  playwrightPrepare:'https://github.com/microsoft/playwright/blob/v1.65.1/packages/playwright-core/src/server/screenshotter.ts',
  playwrightChromium:'https://github.com/microsoft/playwright/blob/v1.65.1/packages/playwright-core/src/server/chromium/crPage.ts'
};
const viewports={'compact-stills':[1024,576,2],'uhd-stills':[3840,2160,1]};
const scope=process.env.PF_O01_SCOPE,viewport=viewports[scope];
const dist='apps/web/dist',out='artifacts/requalification-o01-newton-dense-native',stamp='t02-build-provenance.json';
const pinFile='scripts/requalification-o01-newton-dense-native-build-pin.json',expectedPins=Object.freeze({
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
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const env=(k,re)=>{const v=process.env[k];assert.ok(v&&re.test(v),'Fail-closed missing/invalid '+k);return v;};
const near=(a,b,tol,why)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol,why+': '+a+' vs '+b);
function proveBuild(){
  const verifiedPin=JSON.parse(fs.readFileSync(pinFile,'utf8'));
  assert.deepEqual(verifiedPin,expectedPins,'Unexpected exact returned build or fonts');
  const product={source:env('PF_O01_PRODUCT_SHA',/^[0-9a-f]{40}$/),run:env('PF_O01_BUILD_RUN_ID',/^[1-9]\d{5,}$/),
    artifact:env('PF_O01_DIST_ARTIFACT_ID',/^[1-9]\d{5,}$/),zipSha256:env('PF_O01_DIST_ZIP_SHA256',/^[0-9a-f]{64}$/),
    distSha256:env('PF_O01_DIST_TREE_SHA256',/^[0-9a-f]{64}$/),indexSha256:env('PF_O01_INDEX_SHA256',/^[0-9a-f]{64}$/),
    stampSha256:env('PF_O01_STAMP_SHA256',/^[0-9a-f]{64}$/)};
  const head=git('rev-parse','HEAD');assert.equal(product.source,source,'Not the requested exact O01 product');
  assert.equal(git('merge-base',source,head),source,'The product is not a harness ancestor');
  assert.ok(git('diff','--name-only',source,head).split('\n').filter(Boolean).every(n=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(n)),
    'Product drifted after the exact build');
  for(const [p,b] of Object.entries(productBlobs)){
    assert.equal(git('rev-parse',source+':'+p),b,'Pinned O01 product path '+p);
    assert.equal(git('rev-parse',head+':'+p),b,'Harness must not change O01 product path '+p);
  }
  for(const f of ['requalification-o01-newton-dense-native.mjs','requalification-o01-newton-dense-native-build-pin.json','visual-audit.mjs','presentation-renderer-audit.mjs']){
    const n='scripts/'+f;
    assert.deepEqual(fs.readFileSync(n),execFileSync('git',['show',head+':'+n]),'Changed harness/dependency bytes: '+n);
  }
  for(const [k,v] of Object.entries({source:product.source,run:product.run,distArtifact:product.artifact,
    distZipSha256:product.zipSha256,distTreeSha256:product.distSha256,indexSha256:product.indexSha256,stampSha256:product.stampSha256,
    fontsRun:env('PF_O01_FONTS_RUN_ID',/^[1-9]\d{5,}$/),fontsArtifact:env('PF_O01_FONTS_ARTIFACT_ID',/^[1-9]\d{5,}$/),
    fontsZipSha256:env('PF_O01_FONTS_ZIP_SHA256',/^[0-9a-f]{64}$/),fontsTtcSha256:env('PF_O01_FONTS_TTC_SHA256',/^[0-9a-f]{64}$/)}))
    assert.equal(String(verifiedPin[k]),v,'Pin/env disagreement: '+k);
  assert.equal(hash(fs.readFileSync(process.env.PF_O01_DIST_ZIP_PATH)),product.zipSha256,'Original build ZIP differs');
  assert.equal(hash(fs.readFileSync(process.env.PF_O01_FONTS_ZIP_PATH)),verifiedPin.fontsZipSha256,'Original runner-font ZIP differs');
  assert.equal(hash(fs.readFileSync(process.env.PF_O01_FONTS_INSTALLED_PATH)),verifiedPin.fontsTtcSha256,'Installed CJK TTC differs');
  const proof=fs.readFileSync(path.join(dist,stamp));assert.equal(hash(proof),product.stampSha256);
  const values=JSON.parse(proof);
  for(const k of ['source','run','distSha256','indexSha256'])assert.equal(String(values[k]),product[k],k);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const file=path.join(d,e.name);assert.ok(e.isDirectory()||e.isFile());
    return e.isDirectory()?walk(file):e.name===stamp?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(hash(JSON.stringify(walk(dist))),product.distSha256);
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),product.indexSha256);
  return {head,product,pins:verifiedPin,productBlobs};
}


// Only observes native paints. No app data, camera, theme storage, or clock is changed here.
function install() {
  const test=id=>document.querySelector('[data-testid="'+id+'"]');
  const canvas=()=>test('simulation-canvas'),frames=new WeakMap(),inputs=[];
  const active=c=>c?.dataset?.testid==='simulation-canvas'&&test('app-shell')?.dataset.modelId==='optics-wave-interference';
  const rect=e=>e?.getBoundingClientRect().toJSON()??null;
  const point=(m,x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
  const box=(m,x,y,w,h)=>{
    const q=[point(m,x,y),point(m,x+w,y),point(m,x,y+h),point(m,x+w,y+h)];
    return {left:Math.min(...q.map(p=>p.x)),right:Math.max(...q.map(p=>p.x)),
      top:Math.min(...q.map(p=>p.y)),bottom:Math.max(...q.map(p=>p.y))};
  };
  const join=(a,b)=>a?{left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),
    top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)}:b;
  const labels=t=>t.startsWith('平凸透镜 / 平板')?'apparatusCaption':t.startsWith('R=')?'radius':t.startsWith('h(')?'sag':
    t.startsWith('接触点 r=0')?'phase':t.startsWith('视场半径 ')||t.startsWith('r≤')?'annulusCaption':
    t.startsWith('第一正暗环 r₁')?'firstDark':t.startsWith('I/I₀')?'profileCaption':t.startsWith('径向截面')?'profileAxis':
    t.startsWith('波长 λ=')?'wavelength':t==='0'?'scaleZero':t==='1'?'scaleOne':
    ['-5.0','-2.5','0.0','2.5','5.0'].includes(t)?'tick:'+t:null;
  let serial=0;
  const proto=CanvasRenderingContext2D.prototype;
  for(const op of ['fillRect','beginPath','moveTo','lineTo','stroke','fillText','drawImage','strokeRect']){
    const native=proto[op];
    proto[op]=function(...args){
      const c=this.canvas;
      if(active(c)){
        if(op==='fillRect'&&args[0]===0&&args[1]===0){
          const m=this.getTransform();
          if(Math.abs(m.a*args[2]-c.width)<2&&Math.abs(m.d*args[3]-c.height)<2)
            frames.set(c,{serial:++serial,texts:{},ticks:[],pathCount:0});
        }
        const f=frames.get(c);
        if(f){
          if(op==='beginPath'){f.path=null;f.pathCount=0;}
          if(op==='moveTo'||op==='lineTo'){
            const q=point(this.getTransform(),args[0],args[1]);
            f.path=join(f.path,{left:q.x,right:q.x,top:q.y,bottom:q.y});f.pathCount++;
          }
          if(op==='stroke'&&f.path){
            const {left,right,top,bottom}=f.path;
            const m=this.getTransform(),p={...f.path,pointCount:f.pathCount,
              nativeStrokeWidth:this.lineWidth*Math.hypot(m.a,m.b),color:this.strokeStyle};
            const close=x=>Math.abs(this.lineWidth-x)<.02, horizontal=f.pathCount===2&&right>left+20&&bottom-top<.1;
            const opticsInk=p.color==='#cbd5e1',cyan=p.color==='#67e8f9',gold=p.color==='#fbbf24';
            if(!f.raster&&close(1.4)&&opticsInk)f.lensOutline={...join(f.lensOutline,p),nativeStrokeWidth:p.nativeStrokeWidth,color:p.color};
            if(!f.raster&&close(1.7)&&cyan&&f.pathCount>=40)f.lensSag=p;
            if(f.patternStroke&&!f.profile&&close(1)&&horizontal){
              if(opticsInk&&!f.profileBase)f.profileBase=p;
              if(p.color==='#334155'&&!f.profileTop)f.profileTop=p;
            }
            // Only the real faint physical min/max strokes, before the
            // full-ink display-filtered mean, are counted. No generated pixels.
            if(f.patternStroke&&!f.profile&&close(1)&&cyan&&f.pathCount===2&&Math.abs(right-left)<.05&&
               this.globalAlpha>.20&&this.globalAlpha<.29&&bottom-top>1){
              const old=f.profileExtrema;
              f.profileExtrema={...join(old,p),count:(old?.count??0)+1,maxNativeSpan:Math.max(old?.maxNativeSpan??0,bottom-top),
                nativeStrokeWidth:p.nativeStrokeWidth,color:p.color,alpha:this.globalAlpha};
            }
            if(f.patternStroke&&close(1.6)&&cyan&&f.pathCount>=40)f.profile=p;
            if(f.profile&&!f.wavelengthRail){
              if(close(1)&&opticsInk&&f.pathCount===2&&right-left<.1&&bottom-top>1&&this.getLineDash().length===0)
                f.ticks.push(p);
              if(close(2)&&gold&&horizontal&&this.getLineDash().length===0)f.wavelengthRail=p;
            }
          }
          if(op==='drawImage'&&args[0] instanceof HTMLCanvasElement&&args.length===5&&args[0].width>=32&&args[0].height>=32){
            f.raster=[args[0].width,args[0].height];f.pattern=box(this.getTransform(),args[1],args[2],args[3],args[4]);
          }
          if(op==='strokeRect'&&f.raster&&!f.patternStroke){
            const m=this.getTransform();
            f.patternStroke={...box(m,...args),nativeStrokeWidth:this.lineWidth*Math.hypot(m.a,m.b),color:this.strokeStyle};
          }
          // Ignore a host overlay using the same word; collect only the specific label paint after the optical rail.
          if(op==='fillText'&&f.wavelengthRail){
            const key=labels(String(args[0]));
            if(key&&!f.texts[key]){
              const m=this.getTransform(),q=this.measureText(String(args[0]));
              f.texts[key]={text:String(args[0]),font:this.font,color:this.fillStyle,
                nativeFontPx:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.hypot(m.a,m.b),
                ink:box(m,args[1]-q.actualBoundingBoxLeft,args[2]-q.actualBoundingBoxAscent,
                  q.actualBoundingBoxLeft+q.actualBoundingBoxRight,q.actualBoundingBoxAscent+q.actualBoundingBoxDescent)};
            }
          }
        }
      }
      return native.apply(this,args);
    };
  }
  const accepts=new Set(['btn-fullscreen-speech','btn-play-pause','btn-step']);
  for(const type of ['click','change'])document.addEventListener(type,e=>{
    const node=e.target,tag=node?.closest?.('button')?.dataset.testid??null;
    const box=node instanceof HTMLInputElement&&node.type==='checkbox'&&node.closest('label')?.innerText.includes('两反射束相对相移 π');
    if(!box&&!accepts.has(tag))return;
    inputs.push({type,id:box?'half-wave-checkbox':tag,trusted:e.isTrusted});
  },true);
  function peek(){
    const c=canvas(),f=c&&frames.get(c),state=c?.dataset.waveOpticsRendered;
    if(!f||!state)return null;
    const {path,pathCount,...data}=f;
    return {...data,state:JSON.parse(state),canvas:rect(c),backing:[c.width,c.height],viewport:[innerWidth,innerHeight,devicePixelRatio],
      theme:document.documentElement.dataset.theme,
      chrome:Object.fromEntries(['fullscreen-title','fullscreen-controls','fullscreen-formula','right-control-panel','stage-tool-dock']
        .map(k=>[k,rect(test(k))]).filter(([,r])=>r&&r.width>0&&r.height>0))};
  }
  function capture(){
    const panel=test('fullscreen-formula');
    const readout=panel?.querySelector('[data-readout-id="wave-optics-eq"]');
    const glyphs=readout?.querySelector('.katex .katex-html');
    const formula=readout?{
      box:rect(readout),
      mathBox:rect(glyphs),
      actualTex:readout.querySelector('annotation[encoding="application/x-tex"]')?.textContent??null,
      computedMathFont:glyphs?getComputedStyle(glyphs).fontFamily:null,
      overflow:readout.scrollWidth>readout.clientWidth+1,
      scrollWidth:readout.scrollWidth,clientWidth:readout.clientWidth
    }:null;
    // Font status is read after laying out the visible math, which starts any
    // previously unrequested fonts. Unused KaTeX faces need not be loaded.
    const fonts={status:document.fonts.status,faces:[...document.fonts].filter(f=>f.family.includes('KaTeX'))
      .map(f=>({family:f.family,style:f.style,weight:f.weight,status:f.status}))};
    const root=document.documentElement,scroller=document.scrollingElement??root,v=window.visualViewport;
    const viewportState={
      visual:v?{width:v.width,height:v.height,pageLeft:v.pageLeft,pageTop:v.pageTop,offsetLeft:v.offsetLeft,offsetTop:v.offsetTop,scale:v.scale}:null,
      layout:{innerWidth,innerHeight,devicePixelRatio,scrollX,scrollY,width:root.clientWidth,height:root.clientHeight},
      content:{width:scroller.scrollWidth,height:scroller.scrollHeight}
    };
    return {frame:peek(),formula,fonts,viewportState};
  }
  window.__pfO01Newton={peek,inputs,capture};
}
const get=(p,k)=>p.getByTestId(k),peek=p=>p.evaluate(()=>window.__pfO01Newton.peek());
const latest=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:12000});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const boxGap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const contained=(a,b)=>[a.left,a.right,a.top,a.bottom].every(Number.isFinite)&&
  a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
const width=r=>r.right-r.left,height=r=>r.bottom-r.top;
function fixedPhysics(s,spec) {
  assert.ok(s?.mode==='newtons-rings');assert.equal(s.halfWaveLoss,spec.half);
  assert.equal(s.t,0);assert.equal(s.outerTime,0);
  assert.equal(s.wavelengthNm,spec.wavelength);assert.equal(s.refractiveIndexN2,spec.index);assert.equal(s.lensRadiusR,spec.lens);
  assert.equal(s.centerIntensity,spec.half?0:1);
  near(s.newtonFirstDarkMm,spec.radius,1e-8,'Previously verified physical radius on the actual selected specimen');
}
const baseline={
  'compact-stills':{ring:169.86672,lens:216.00336,profile:419.424,font:12},
  'uhd-stills':{ring:680.45832,lens:865.27416,profile:1680.144,font:18.72}
};
const ticks=['-5.0','-2.5','0.0','2.5','5.0'];
const major=['apparatusCaption','radius','sag','phase','annulusCaption','firstDark','profileCaption','profileAxis','wavelength'];
const labelNames=[...major,'scaleZero','scaleOne',...ticks.map(x=>'tick:'+x)];
const midX=r=>(r.left+r.right)/2;
const extent=values=>Math.max(...values)-Math.min(...values);
const samePaint=({frame:{serial,...frame},formula,fonts,viewportState})=>({frame,formula,fonts,viewportState});
const inflate=(r,p)=>({left:r.left-p,right:r.right+p,top:r.top-p,bottom:r.bottom+p});
const minimum=(issues,check,value,min,extra={})=>{
  assert.ok(Number.isFinite(value),'Missing real measurement for '+check);
  if(value<min)issues.push({kind:check,observed:value,requiredMinimum:min,...extra});
  return value;
};
function geometry(f,rec) {
  fixedPhysics(f.state,rec);
  assert.equal(f.theme,'chalkboard');
  assert.deepEqual(f.viewport,viewport,'Actual CSS viewport/DPR is not the armed proof');
  const [w,h,dpr]=f.viewport, c=f.canvas,sx=c.width/f.backing[0],sy=c.height/f.backing[1];
  near(sx,1/dpr,1e-5,'Actual X backing scale');near(sy,1/dpr,1e-5,'Actual Y backing scale');
  const convert=a=>({left:c.left+sx*a.left,right:c.left+sx*a.right,top:c.top+sy*a.top,bottom:c.top+sy*a.bottom});
  const strokes={}, colors={};
  for(const [k,n] of Object.entries({opticalFrame:'patternStroke',lensOutline:'lensOutline',lensSag:'lensSag',
    actualProfile:'profile',profileBase:'profileBase',profileTop:'profileTop',wavelengthRail:'wavelengthRail'})){
    const trace=f[n];assert.ok(trace&&trace.nativeStrokeWidth>0&&/^#[a-f0-9]{6}$/.test(trace.color),'Actual native optical stroke missing: '+n);
    strokes[k]={...convert(trace),paintHalfWidth:trace.nativeStrokeWidth*sx/2};colors[k]=trace.color;
  }
  assert.ok(f.lensSag.pointCount>=80&&f.profile.pointCount>=40);
  assert.equal(f.wavelengthRail.pointCount,2);
  assert.equal(f.ticks.length,ticks.length,'Five genuine signed-distance tick marks');
  assert.ok(f.raster?.[0]>=32&&f.raster?.[1]>=32);
  assert.ok(f.pattern,'Missing native ring bitmap');
  const directAnnulus=convert(f.pattern),{opticalFrame,lensOutline,actualProfile,profileBase,profileTop,wavelengthRail}=strokes;
  const profileField={left:profileBase.left,right:profileBase.right,top:profileTop.top,bottom:profileBase.bottom};
  assert.ok(height(profileField)>55&&width(profileField)>300);
  assert.ok(contained(actualProfile,inflate(profileField,.6)),'Actual cyan curve spans the native profile axes');
  assert.ok(f.profileExtrema?.count>=80&&Math.abs(f.profileExtrema.alpha-.24)<.005,'No actual visually separate faint physical extrema strokes');
  const extrema=convert(f.profileExtrema);
  assert.ok(contained(extrema,inflate(profileField,.6)),'Faint physical extrema escaped the actual profile field');
  assert.ok(f.profileExtrema.maxNativeSpan*sy>=height(profileField)*.65,'Physical extrema strokes are flattened, not distinct from the display mean');
  near(profileTop.left,profileBase.left,.1,'The profile guide and radial axis have the same left edge');
  near(profileTop.right,profileBase.right,.1,'The profile guide and radial axis have the same right edge');
  near(height(directAnnulus),width(directAnnulus),1,'The ring display is genuinely square');
  // At 1024 DPR2 this rejects a CSS-only texture quietly enlarged 2x over
  // the native backing pixels. At a renderer limit compare that exact cap.
  near(f.raster[0],Math.min(1600,Math.ceil(width(f.pattern))),1,'Actual raster X sample footprint');
  near(f.raster[1],Math.min(1200,Math.ceil(height(f.pattern))),1,'Actual raster Y sample footprint');
  for(const key of ['left','right','top','bottom'])near(directAnnulus[key],opticalFrame[key],.3,'Actual annulus and its square native frame agree');
  const expected=baseline[scope],labels={},issues=[];
  // Prior scene-size observations are reuse, not a recap of optical analysis.
  // Compare the original sampled body dimensions to reject "fixing" labels by shrinking the scene.
  for(const [k,observed,want] of [['ring',width(directAnnulus),expected.ring],['lens',width(lensOutline),expected.lens],
    ['profile',width(actualProfile),expected.profile]]){
    if(Math.abs(observed-want)>1.5)issues.push({kind:'prior-classroom-proportion-drift',item:k,observed,reference:want});
  }
  for(const k of labelNames){
    const t=f.texts[k];assert.ok(t&&/^#[a-f0-9]{6}$/.test(t.color),'Missing actual rendered optical label '+k);
    const ink=convert(t.ink),fontCss=t.nativeFontPx*sx;
    assert.ok(Number.isFinite(fontCss)&&fontCss>0&&width(ink)>0&&height(ink)>0,'Invalid native glyph metrics '+k);
    labels[k]={ink,fontCss,color:t.color,text:t.text};
    if(Math.abs(fontCss-expected.font)>.15)issues.push({kind:'measured-classroom-font',item:k,observed:fontCss,expected:expected.font});
  }
  assert.match(labels.annulusCaption.text,rec.half?/中心暗/:/中心亮/);
  assert.match(labels.annulusCaption.text,/r≤5\.0 mm.*显示滤波/,'Actual finite-display explanation absent on annulus');
  assert.match(labels.profileCaption.text,/显示滤波.*浅色物理极值/,'Actual plotted display mean versus physical extrema disclosure absent');
  assert.ok(labels.radius.text.includes(rec.lens.toFixed(2)+' m'),'Rendered schematic lens radius disagrees with selected specimen');
  assert.match(labels.phase.text,rec.half?/反射相移 π/:/反射相移 0/);
  assert.ok(labels.firstDark.text.includes(rec.radius.toFixed(3)));
  assert.ok(labels.wavelength.text.includes(rec.wavelength+' nm'));
  const visible={left:Math.max(0,c.left),top:Math.max(0,c.top),right:Math.min(w,c.right),bottom:Math.min(h,c.bottom)};
  for(const k of ['fullscreen-title','fullscreen-controls','fullscreen-formula'])assert.ok(f.chrome[k],'Actual fullscreen chrome missing '+k);
  const painted={directAnnulus};
  for(const [k,r] of Object.entries(strokes))painted[k]=inflate(r,r.paintHalfWidth);
  const objects={directAnnulus,...strokes,profileField};
  const clearance={};
  for(const [key,item] of [...Object.entries(painted),...Object.entries(labels).map(([k,l])=>[k,l.ink])]){
    if(!contained(item,visible))issues.push({kind:'canvas-clip',item:key});
    clearance[key]={};
    for(const [obstacle,r] of Object.entries(f.chrome))
      clearance[key][obstacle]=minimum(issues,'chrome-clearance',boxGap(item,r),.5,{item:key,obstacle});
  }
  for(const [item,l] of Object.entries(labels)){
    for(const obstacle of ['opticalFrame','lensOutline','lensSag','profileField']){
      const d=boxGap(l.ink,painted[obstacle]??inflate(profileField,.5));
      minimum(issues,'field-crossing',d,.5,{item,obstacle});
    }
  }
  for(let i=0;i<labelNames.length;i++)for(let j=i+1;j<labelNames.length;j++){
    const [item,obstacle]=[labelNames[i],labelNames[j]];
    minimum(issues,'native-label-crossing',boxGap(labels[item].ink,labels[obstacle].ink),.25,{item,obstacle});
  }
  const gutter={
    ringCaptionAboveSquare:minimum(issues,'ring-caption-gutter',painted.opticalFrame.top-labels.annulusCaption.ink.bottom,2),
    firstDarkBelowSquare:minimum(issues,'first-dark-caption-gutter',labels.firstDark.ink.top-painted.opticalFrame.bottom,2),
    profileCaptionAboveNativePlot:minimum(issues,'profile-caption-gutter',painted.profileTop.top-labels.profileCaption.ink.bottom,2),
    profileAxisAboveGoldRail:minimum(issues,'axis-to-wavelength-rail',painted.wavelengthRail.top-labels.profileAxis.ink.bottom,14),
    wavelengthCaptionBelowGoldRail:minimum(issues,'wavelength-caption-gutter',labels.wavelength.ink.top-painted.wavelengthRail.bottom,14)
  };
  const tickWitnesses=f.ticks.map((track,i)=>{
    const mark=convert(track),x=ticks[i],ink=labels['tick:'+x].ink;
    const horizontalCenterError=Math.abs(midX(mark)-midX(ink)), rowGap=ink.top-mark.bottom;
    const pixelPitch=width(profileField)/4;
    near(mark.left,profileField.left+i*pixelPitch,.15,'Native equally spaced tick anchor '+x);
    near(mark.top,profileField.bottom,.15,'Native physical-axis tick baseline '+x);
    minimum(issues,'tick-label-beside-native-anchor',Math.min(pixelPitch*.24,32)-horizontalCenterError,0,{item:x});
    minimum(issues,'tick-label-gutter',rowGap,1,{item:x});
    const maxGap=scope==='compact-stills'?8:32;
    minimum(issues,'no-detached-native-tick',maxGap-rowGap,0,{item:x,observedRowGap:rowGap,maxGap});
    return {text:x,mark,ink,horizontalCenterError,rowGap};
  });
  const signedRow={topSpread:extent(tickWitnesses.map(x=>x.ink.top)),bottomSpread:extent(tickWitnesses.map(x=>x.ink.bottom)),
    nativeAnchorSpread:extent(tickWitnesses.map(x=>x.mark.bottom)),maxSpread:1};
  minimum(issues,'signed-ticks-one-native-row-top',signedRow.maxSpread-signedRow.topSpread,0,{spread:signedRow.topSpread,maxSpread:signedRow.maxSpread});
  minimum(issues,'signed-ticks-one-native-row-bottom',signedRow.maxSpread-signedRow.bottomSpread,0,{spread:signedRow.bottomSpread,maxSpread:signedRow.maxSpread});
  near(signedRow.nativeAnchorSpread,0,.15,'Actual signed tick strokes share the physical baseline');
  return {visible,objects,colors,painted,labels,clearance,gutter,tickWitnesses,signedRow,issues,
    denseDisplay:{patternPixelPitchMm:[10/f.raster[0],10/f.raster[1]],profileExtrema:{...extrema,count:f.profileExtrema.count,
      alpha:f.profileExtrema.alpha,maxSpanCSS:f.profileExtrema.maxNativeSpan*sy},apertureMm:[-5,5]},
    dimensions:{viewport:f.viewport,ringCSS:[width(directAnnulus),height(directAnnulus)],
      lensCSS:[width(lensOutline),height(lensOutline)],profileCSS:[width(actualProfile),height(actualProfile)],
      rasterBacking:f.raster,fontCSS:Object.fromEntries(Object.entries(labels).map(([k,v])=>[k,v.fontCss]))}};
}

async function openPage(p,host,row){
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>row.pageErrors.push(String(e)));
  p.on('console',m=>{
    if(row.console.length<100){
      const at=m.location();
      row.console.push({type:m.type(),text:m.text().slice(0,1500),url:at.url,line:at.lineNumber,column:at.columnNumber});
    }else row.consoleDropped++;
  });
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await latest(p,m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const pick=get(p,'preset-select');await pick.waitFor({state:'visible'});
  for(const x of specimens)assert.equal(await pick.locator('option[value="'+x.id+'"]').count(),1);
  if(await p.locator('html').getAttribute('data-theme')!=='chalkboard'){
    const tools=get(p,'btn-tools-menu');await tools.click();await get(p,'btn-theme').click();
    await latest(p,()=>document.documentElement.dataset.theme==='chalkboard');
    if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
  }
  await settle(p);
  return pick;
}
async function choose(p,pick,spec){
  // Choose exactly the named native option (no stepping through other presets).
  await pick.selectOption(spec.id);
  assert.equal(await pick.inputValue(),spec.id);
  await waitPhase(p,spec);
}
async function waitPhase(p,spec){
  await latest(p,half=>{
    const x=window.__pfO01Newton.peek();
    return x?.state.mode==='newtons-rings'&&x.state.t===0&&x.state.outerTime===0&&x.state.halfWaveLoss===half;
  },spec.half);
  await settle(p);
  const s=(await peek(p)).state;fixedPhysics(s,spec);return s;
}
async function enterFull(p){
  await get(p,'btn-fullscreen-speech').click();
  await get(p,'fullscreen-controls').waitFor({state:'visible'});
  await get(p,'fullscreen-formula').waitFor({state:'visible'});
  assert.ok(await get(p,'fullscreen-controls').getByTestId('btn-play-pause').isDisabled(),'O01 Play is intentionally disabled');
  await settle(p);
}
async function stableFormulaAndPaint(p,spec){
  const opts={needle:spec.half?'\\delta=\\pi':'\\delta=0',radius:spec.radius.toFixed(5),boundMs:7500,minStableMs:130,minFrames:5};
  const report=await p.evaluate(async({needle,radius,boundMs,minStableMs,minFrames})=>{
    const started=performance.now(),trace=[];
    let n=0,previous='',stableFrames=0,startingFrame=0,last=null,completed=false,timer;
    const stablePaint=({frame:{serial,...frame},formula,fonts,viewportState})=>({frame,formula,fonts,viewportState});
    function summary(s,now){
      return {atMs:now-started,canvasSerial:s.frame?.serial??null,formulaPanel:s.frame?.chrome?.['fullscreen-formula']??null,
        fontStatus:s.fonts.status,loadStates:s.fonts.faces.filter(f=>f.status!=='unloaded'),
        mathWidth:s.formula?.mathBox?.width??null,mathHeight:s.formula?.mathBox?.height??null,tex:s.formula?.actualTex??null,
        viewport:s.viewportState};
    }
    const snapshots=new Promise(resolve=>{
      const sample=now=>{
        if(completed)return;
        last=window.__pfO01Newton.capture();n++;
        const {frame,formula,fonts}=last;
        const matches=!!(frame?.pattern&&frame?.wavelengthRail&&frame?.chrome?.['fullscreen-formula']&&
          formula?.actualTex?.includes(needle)&&formula.actualTex.includes(radius)&&
          formula.mathBox?.width>0&&formula.mathBox.height>0&&formula.computedMathFont?.includes('KaTeX')&&
          fonts.status==='loaded'&&fonts.faces.some(f=>f.status==='loaded')&&!fonts.faces.some(f=>f.status==='error'));
        // Full same-paint identity, including the complete DOM chrome boxes,
        // not just a temporary KaTeX height. Ignore only the canvas paint ID.
        const signature=matches?JSON.stringify(stablePaint(last)):'';
        if(!signature||signature!==previous){
          stableFrames=0;startingFrame=now;previous=signature;
          const info=summary(last,now),key=JSON.stringify({...info,atMs:0,canvasSerial:0});
          if(trace.at(-1)?.key!==key)trace.push({key,info});
          if(trace.length>12)trace.shift();
        }
        if(signature)stableFrames++;
        if(stableFrames>=minFrames&&now-startingFrame>=minStableMs){
          completed=true;
          resolve({ready:true,samples:n,stableFrames,stableMs:now-startingFrame,trace:trace.map(x=>x.info),capture:last});
        }else requestAnimationFrame(sample);
      };
      // Await the browser's current FontFaceSet promise after the formula is
      // present, then still watch the live FontFaceSet and paint on every RAF.
      const panel=document.querySelector('[data-testid="fullscreen-formula"]');
      panel?.getBoundingClientRect();
      Promise.resolve(document.fonts.ready).then(()=>requestAnimationFrame(sample));
    });
    try {
      return await Promise.race([snapshots,new Promise(resolve=>{
        timer=setTimeout(()=>{
          completed=true;
          resolve({ready:false,samples:n,stableFrames,stableMs:0,trace:trace.map(x=>x.info),capture:last});
        },boundMs);
      })]);
    }finally{clearTimeout(timer);}
  },opts);
  return {...report,...{requirement:{minStableMs:opts.minStableMs,minFrames:opts.minFrames,boundMs:opts.boundMs}}};
}
function pngDimensions(bytes){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.subarray(12,16).toString(),'IHDR');return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
}
function archivePng(bytes,name,role){
  const size=pngDimensions(bytes),[width,height,dpr]=viewport;
  assert.deepEqual(size,[width*dpr,height*dpr],'Actual capture must be the unchanged '+(width*dpr)+'×'+(height*dpr)+' device bitmap');
  const file=role==='UNSCORED_FIRST_PLAYWRIGHT_CAPTURE'?'diagnostics/first--'+name+'.png':scope+'--'+name+'.png';
  const receipt={file,role,sha256:hash(bytes),size,viewport,bytes:bytes.length};
  fs.writeFileSync(path.join(out,file),bytes);
  return {bytes,receipt};
}
function exactViewportMetrics(capture){
  const {layout,visual,content}=capture.viewportState;
  assert.ok(layout&&visual&&content,'Browser must return actual layout and visual viewport geometry');
  for(const k of ['offsetLeft','offsetTop','pageLeft','pageTop'])assert.equal(visual[k],0,'No visual viewport displacement '+k);
  for(const k of ['scrollX','scrollY'])assert.equal(layout[k],0,'No layout viewport displacement '+k);
  assert.equal(visual.scale,1,'No page-pinch transform');
  const [w,h,dpr]=viewport;
  for(const box of [layout,visual,content]){
    assert.equal(box.width,w,'Exact unscrolled CSS viewport/document width');
    assert.equal(box.height,h,'Exact unscrolled CSS viewport/document height');
  }
  assert.deepEqual([layout.innerWidth,layout.innerHeight,layout.devicePixelRatio],viewport);
  assert.deepEqual(capture.frame.viewport,[w,h,dpr],'Native scene still rendered in the exact CSS viewport/DPR pair');
  return {layout,visual,content};
}
const fullCapture=p=>p.evaluate(()=>window.__pfO01Newton.capture());
// Use color-specific corroboration in the unmodified Playwright PNG, not OCR
// and not a detached re-render of the scene/labels.
function denseInkContract(result){
  const a=result.annulusSlice;
  a.relativeOuterContrast=a.outerSpans.map(v=>a.innerSpan>0?v/a.innerSpan:null);
  a.relativeOuterMean=a.outerMeans.map(v=>result.maxRing>0?v/result.maxRing:null);
  // The prior raster contrast guard was outer < 0.6× inner, not equality
  // to its old observed zero. Require the two real native outer halves
  // to remain subdued, without erasing the field or flattening its center.
  if(!(a.innerCount>=12&&a.outerCounts.every(n=>n>=12)&&a.innerSpan>result.maxRing*.2&&
    a.relativeOuterContrast.every(x=>x!==null&&x<.6)&&a.relativeOuterMean.every(x=>x>=.25&&x<=.75))){
    result.issues.push({kind:'native-dense-attenuation-or-field-visibility',evidence:a});
  }
}
async function composited(p,original,g,spec,formula){
  const checks=[
    ...Object.entries(g.labels).map(([k,v])=>[k,v.ink,v.color,4]),
    ...['lensOutline','lensSag','actualProfile','wavelengthRail'].map(k=>[k,g.painted[k],g.colors[k],10])
  ];
  const result=await p.evaluate(async({data,checks,ring,dpr,formulaBox})=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bitmap,0,0);bitmap.close();
    const normalized=(b,pad)=>[Math.max(0,Math.floor(b.left*dpr)-pad),Math.max(0,Math.floor(b.top*dpr)-pad),
      Math.min(c.width,Math.ceil(b.right*dpr)+pad),Math.min(c.height,Math.ceil(b.bottom*dpr)+pad)];
    const probes=checks.map(([k,b,color,min])=>{
      const [l,t,r,d]=normalized(b,1),target=color.slice(1).match(/../g).map(v=>parseInt(v,16));
      if(l>=r||t>=d)return {name:k,cssBox:b,shape:[l,t,r,d],color,min,count:0};
      const rgb=x.getImageData(l,t,r-l,d-t).data;
      let count=0;
      for(let i=0;i<rgb.length;i+=4){
        if(rgb[i+3]!==255)continue;
        const [dr,dg,db]=[Math.abs(rgb[i]-target[0]),Math.abs(rgb[i+1]-target[1]),Math.abs(rgb[i+2]-target[2])];
        // Allow edge anti-aliasing while avoiding arbitrary light text/lines.
        if(Math.max(dr,dg,db)<=52&&dr+dg+db<=117)count++;
      }
      return {name:k,cssBox:b,shape:[l,t,r,d],color,min,count};
    });
    const [l,t,r,d]=normalized(ring,0),y=Math.floor((t+d)/2);
    if(l+8>=r||t+4>=d)throw Error('No structurally bounded ring image on actual PNG');
    const row=x.getImageData(l+3,y,r-l-6,1).data;
    const levels=[],inner=[],outerL=[],outerR=[],width=r-l;
    for(let i=0;i<row.length;i+=4){
      const level=row[i]+row[i+1]+row[i+2],col=l+3+i/4;
      levels.push(level);
      if(row[i+3]!==255)continue;
      const mm=((col+.5-l)/width-.5)*10; // visible signed diameter, not the underlying interference phase oracle
      if(Math.abs(mm)<.60)inner.push(level);
      if(mm>=4.2&&mm<=4.85)outerR.push(level);
      if(mm<=-4.2&&mm>=-4.85)outerL.push(level);
    }
    const span=a=>a.length?Math.max(...a)-Math.min(...a):null;
    const mean=a=>a.length?a.reduce((j,k)=>j+k)/a.length:null;
    const annulusSlice={nativeRowY:y,nativeX:[l+3,r-3],innerCount:inner.length,outerCounts:[outerL.length,outerR.length],
      innerSpan:span(inner),outerSpans:[span(outerL),span(outerR)],outerMeans:[mean(outerL),mean(outerR)]};
    const [fx,fy,fr,fd]=normalized(formulaBox,0);
    const fmt=x.getImageData(fx,fy,fr-fx,fd-fy).data;
    let rawFormulaGreenPixels=0,minX=fr,minY=fd,maxX=fx,maxY=fy;
    for(let i=0;i<fmt.length;i+=4){
      if(!(fmt[i+3]===255&&fmt[i+1]>130&&fmt[i+1]-fmt[i]>20&&fmt[i+1]-fmt[i+2]>12))continue;
      rawFormulaGreenPixels++;
      const px=fx+(i/4)%(fr-fx),py=fy+Math.floor((i/4)/(fr-fx));
      minX=Math.min(minX,px);minY=Math.min(minY,py);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);
    }
    return {visibleRingCenter:levels[Math.floor(levels.length/2)],maxRing:Math.max(...levels),probes,annulusSlice,
      formulaInk:{count:rawFormulaGreenPixels,measuredMathBox:formulaBox,
        nativeBox:[fx,fy,fr,fd],inkCSS:rawFormulaGreenPixels?[minX/dpr,minY/dpr,(maxX+1)/dpr,(maxY+1)/dpr]:null}};
  },{data:original.bytes.toString('base64'),checks,ring:g.objects.directAnnulus,dpr:original.receipt.viewport[2],formulaBox:formula.mathBox});
  result.visibleRingCenterRatio=result.visibleRingCenter/result.maxRing;
  result.issues=[];
  if(!(result.maxRing>100&&(spec.half?result.visibleRingCenterRatio<.12:result.visibleRingCenterRatio>.88)))
    result.issues.push({kind:'no-native-png-center-contrast',ratio:result.visibleRingCenterRatio});
  denseInkContract(result);
  for(const x of result.probes)if(x.count<x.min)result.issues.push({kind:'no-color-qualified-native-png-ink',item:x.name,count:x.count,min:x.min});
  // Both prior exact compact originals had >900 green-only KaTeX glyph pixels
  // in the genuine pre-capture math boxes. Require actual composited proof
  // of the currently bracketed math, not only attached DOM/loaded fonts.
  if(result.formulaInk.count<120)result.issues.push({kind:'raw-png-formula-ink-not-corroborated',count:result.formulaInk.count,min:120});
  return result;
}
async function namedStill(p,pick,row,spec){
  row.phase='actual-named-preset';
  await choose(p,pick,spec);assert.ok(await get(p,'topbar').getByTestId('btn-step').isDisabled());
  row.selected=await pick.inputValue();
  await enterFull(p);
  row.inputs=await p.evaluate(()=>window.__pfO01Newton.inputs.slice());
  assert.deepEqual(row.inputs,[{type:'click',id:'btn-fullscreen-speech',trusted:true}],
    'This static layout retest uses only the actual fullscreen button; no playback or phase toggle');

  row.phase='one-disclosed-unscored-first-playwright-capture';
  const {capture:firstBefore,...firstReadiness}=await stableFormulaAndPaint(p,spec);
  row.warmup={kind:'UNSCORED_FIRST_PLAYWRIGHT_CAPTURE',readiness:firstReadiness,before:firstBefore,consoleBefore:row.console.length};
  assert.ok(firstReadiness.ready,'First formula/font/paint state never stabilized');
  // Deliberately use exactly the previous wrapper for this single diagnostic,
  // before any image is scored. This is not an acceptance original.
  const warmupBytes=await p.screenshot({scale:'device'});
  row.warmup.receipt=archivePng(warmupBytes,spec.id,'UNSCORED_FIRST_PLAYWRIGHT_CAPTURE').receipt;
  row.warmup.after=await fullCapture(p);
  row.warmup.consoleAfter=row.console.length;
  const initialMetrics=exactViewportMetrics(firstBefore);
  assert.deepEqual(exactViewportMetrics(row.warmup.after),initialMetrics,'Warm-up did not change the CSS or device viewport');
  assert.deepEqual(row.warmup.after.frame.state,firstBefore.frame.state,'The unscored capture must not change the specimen');

  row.phase='post-warmup-settled-actual-formula-font-and-full-paint';
  const {capture:settled,...readiness}=await stableFormulaAndPaint(p,spec);
  row.readiness=readiness;
  if(!readiness.ready){
    row.lastNativeBeforeTimeout=settled;
    throw Error('Post-warmup KaTeX/glyph/chrome state did not stabilize inside the native bound');
  }
  const before=await fullCapture(p);
  row.consoleBeforeScoredCapture=row.console.length;
  assert.deepEqual(samePaint(before),samePaint(settled),'Entire recorded scene moved between stability window and scored capture');
  const viewportBefore=exactViewportMetrics(before);
  assert.deepEqual(viewportBefore,initialMetrics);
  row.phase='same-page-native-playwright-device-still';
  // This is the only scored draw. Do not attach another CDP session, change
  // emulation/viewport/animation styles, resample, or replace a failed PNG.
  const options={scale:'device',caret:'initial'};
  const raw=await p.screenshot(options);
  const orig=archivePng(raw,spec.id,'SCORED_NATIVE_PLAYWRIGHT_CAPTURE');
  row.files.push(orig.receipt);
  row.native={frame:before.frame,formulaFontState:before.fonts,original:orig.receipt,viewportBefore,options};
  const after=await fullCapture(p);
  row.formula=before.formula;
  row.native.actualAfterScreenshot=after;
  row.native.viewportAfter=exactViewportMetrics(after);
  row.consoleAfterScoredCapture=row.console.length;
  assert.deepEqual(row.native.viewportAfter,viewportBefore,'Exact CSS and device viewport changed during the native capture');
  assert.deepEqual(samePaint(after),samePaint(before),'Paint/ink/full chrome/loaded-fonts/state changed around the scored native PNG');
  const g=geometry(before.frame,spec);row.geometry=g;
  const r=await composited(p,orig,g,spec,row.formula);row.raster=r;
  row.issues=[...g.issues,...r.issues,...(row.formula.overflow?[{kind:'formula-content-overflow'}]:[])];
  row.visualStatus=row.issues.length?'HOLD_VISUAL_ISSUES_NEED_NATIVE_REVIEW':'PASS_SCOPED_STATIC_OPTICAL_LAYOUT_ONLY';
  row.phase=row.issues.length?'native-still-retained-with-visual-hold':'complete';
}
function fixtures(){
  assert.ok(Object.hasOwn(viewports,scope),'Select a known dense-only viewport for this self-test');
  assert.equal(specimens.length,1);assert.equal(specimens[0].id,'newton-dense-outer-rings');
  const o={left:11,right:51,top:31,bottom:72},issues=[];
  assert.ok(contained(o,{left:0,right:60,top:0,bottom:80}));
  assert.ok(!contained(o,{left:14,right:60,top:0,bottom:80}));
  assert.equal(boxGap(o,{left:56,right:80,top:32,bottom:66}),5);
  assert.ok(boxGap(o,{left:48,right:80,top:32,bottom:66})<0);
  // The prior real compact overlap (not new native evidence) must be rejected.
  minimum(issues,'profile-caption-gutter',259.05-269.49,2);
  minimum(issues,'axis-to-wavelength-rail',392.21-403.71,14);
  minimum(issues,'good-gap',20,14);
  assert.deepEqual(issues.map(x=>x.kind),['profile-caption-gutter','axis-to-wavelength-rail']);
  assert.throws(()=>minimum(issues,'missing stroke',NaN,1));
  assert.throws(()=>pngDimensions(Buffer.alloc(33)));
  const rejectedCssOnly=Buffer.alloc(24);
  Buffer.from('89504e470d0a1a0a','hex').copy(rejectedCssOnly);
  rejectedCssOnly.write('IHDR',12);
  rejectedCssOnly.writeUInt32BE(1024,16);rejectedCssOnly.writeUInt32BE(576,20);
  assert.deepEqual(pngDimensions(rejectedCssOnly),[1024,576]);
  // The proof is scoped at startup by CI; these bounded invalid PNGs fail
  // before any file is created, under the requested test viewport.
  assert.throws(()=>archivePng(rejectedCssOnly,'unwritten-test','SCORED_NATIVE_PLAYWRIGHT_CAPTURE'),/unchanged/);
  const [vw,vh,dpr]=viewport,dims={width:vw,height:vh};
  const layout={...dims,innerWidth:vw,innerHeight:vh,devicePixelRatio:dpr,scrollX:0,scrollY:0};
  const viewportState={layout,visual:{...dims,offsetLeft:0,offsetTop:0,pageLeft:0,pageTop:0,scale:1},content:dims};
  const metrics={frame:{viewport},viewportState};
  assert.deepEqual(exactViewportMetrics(metrics).layout,layout);
  assert.throws(()=>exactViewportMetrics({...metrics,viewportState:{...viewportState,visual:{...viewportState.visual,scale:1.01}}}));
  assert.throws(()=>exactViewportMetrics({...metrics,frame:{viewport:[vw,vh,3-dpr]}}));
  assert.throws(()=>exactViewportMetrics({...metrics,viewportState:{...viewportState,layout:{...layout,devicePixelRatio:3-dpr}}}));
  assert.throws(()=>exactViewportMetrics({...metrics,viewportState:{...viewportState,visual:{...viewportState.visual,pageTop:5}}}));
  assert.equal(extent([418.11074,394.11074,394.11074,394.11074,394.11074]),24);
  assert.equal(extent([394.11074,394.11074,394.11074,394.11074,394.11074]),0);
  const paint=(serial,formulaBottom)=>({frame:{serial,state:{t:0},chrome:{'fullscreen-formula':{bottom:formulaBottom}}},
    formula:{actualTex:'r_1=1.08536',mathBox:{width:130}},fonts:{status:'loaded'},viewportState});
  assert.deepEqual(samePaint(paint(1,194)),samePaint(paint(7,194)));
  assert.notDeepEqual(samePaint(paint(1,182.625)),samePaint(paint(7,194)));
  assert.notDeepEqual(samePaint(paint(1,194)),samePaint({...paint(7,194),fonts:{status:'loading'}}));
  assert.notDeepEqual(samePaint(paint(1,194)),samePaint({...paint(7,194),viewportState:{...viewportState,layout:{...layout,devicePixelRatio:3-dpr}}}));
  const a={innerCount:37,outerCounts:[21,21],innerSpan:110,outerSpans:[12,15],outerMeans:[62,60]};
  const low={maxRing:120,annulusSlice:{...a},issues:[]};
  denseInkContract(low);assert.deepEqual(low.issues,[]);
  const bad={maxRing:120,annulusSlice:{...a,outerSpans:[84,15]},issues:[]};
  denseInkContract(bad);assert.equal(bad.issues[0].kind,'native-dense-attenuation-or-field-visibility');
  const missing={maxRing:120,annulusSlice:{...a,outerCounts:[0,21],outerMeans:[0,60]},issues:[]};
  denseInkContract(missing);assert.equal(missing.issues[0].kind,'native-dense-attenuation-or-field-visibility');
  console.log('O01 dense guards: native viewport, glyph lanes, same-paint identity and missing/aliased annulus rejected; not a browser run.');
}
async function main(){
  const report={source,scope,reused,captureSourceReferences,verdict:'NOT_RUN',checks:[],limits:[
    'Only the named newton-dense-outer-rings specimen, direct Chalkboard fullscreen at 1024×576 DPR2 or 3840×2160 DPR1. Never replay the two non-dense specimens.',
    'One reported first Playwright capture per specimen was unscored. Its before/after, player console and PNG are diagnostics only. It is not added to the acceptance originals.',
    'The scored output is a second unmodified native Playwright device PNG on the same Chromium page, with caret styling kept initial. No separate CDP session, emulator, resampling, or retries. This does not assume a cause for the earlier post-capture dock shift.',
    'No wavelength, phase-control, motion or physics replay. Prior native 400→405→400 already recorded; Play/Step are intentionally disabled.',
    'Geometry comes from native Canvas strokes/glyphs and unchanged full DOM/chrome/fonts before and after the scored PNG. Color probes support visible paint, not OCR.',
    'Dense attenuation is a display-only distinction between resolvable inner light and suppressed outer raster, not lower physical contrast. Measured faint min/max strokes and filtered curve are separate native layers.',
    'The rail clearance protects the intended label lane only; this is not hovered-handle, Story, all-theme or real hardware coverage.']};
  fs.mkdirSync(path.join(out,'diagnostics'),{recursive:true});
  let browser,server;
  try{
    assert.ok(Object.hasOwn(viewports,scope),'Choose one of the exact, separately packaged dense-only viewports');
    Object.assign(report,proveBuild());
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;
    browser=await launchBrowser();report.browser=browser.version();
    async function attempt(kind,action){
      const row={kind,files:[],pageErrors:[],external:[],console:[],consoleDropped:0,phase:'open-exact-native-scene'};report.checks.push(row);
      let p;
      try{
        const [width,height,deviceScaleFactor]=viewport;
        p=await browser.newPage({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block'});
        const pick=await openPage(p,host,row);
        await action(p,pick,row);
        assert.deepEqual(row.pageErrors,[]);assert.deepEqual(row.external,[]);
      }catch(e){
        row.failure=String(e.stack??e);
        if(p)row.actualAtFailure=await fullCapture(p).catch(()=>null);
      }finally{if(p)await p.close();}
    }
    for(const s of specimens)await attempt(s.id,(p,pick,row)=>namedStill(p,pick,row,s));
    const hold=report.checks.some(r=>r.failure||r.issues?.length);
    report.verdict=hold?'HOLD_SOME_SCOPED_STATIC_EVIDENCE_RETAINED':'PASS_SCOPED_STATIC_O01_DENSE_NEWTON_LAYOUT_AND_DISPLAY_ONLY';
    if(hold)process.exitCode=1;
  }catch(err){report.fatal=String(err.stack??err);report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;}
  finally{
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({scope,verdict:report.verdict,fatal:report.fatal,
      checks:report.checks.map(r=>({kind:r.kind,phase:r.phase,issues:r.issues,error:r.failure}))}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))fixtures();
else await main();
