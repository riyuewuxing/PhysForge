import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';



const model='optics-wave-interference',source='65148ef5a044209cc66c7b5c9f153c6cbb6ea059';
const ref=[
  {id:'newtons-rings-standard',half:true,radius:1.0853570441425024,png:'bfa54f40c7b3b7e0d22ba6ff00329b8d94a11448aee4cfc148faf42471473bbc'},
  {id:'newton-bright-center',half:false,radius:.7674633400478732,png:'d6f0e14f5b2e4c76db8122e6b522bbd74563b43466a23e9410e791869f0072ca'}
];
const reuse={run:47084119564,artifact:15705854936,scope:'exact previously read 1440×900 actual static raster and radius oracles',archiveSha256:'0fd8f10ebc1d383e345c393eae452694311b99780d0861ca388240dea6b9fee4'};
const dist='apps/web/dist',out='artifacts/requalification-o01-newton-native',stamp='t02-build-provenance.json';
const scope=process.env.PF_O01_SCOPE,scopes=['compact-and-phase','uhd-stills'];
const pinFile='scripts/requalification-o01-newton-build-pin.json',expectedPins=Object.freeze({
  "source": "65148ef5a044209cc66c7b5c9f153c6cbb6ea059",
  "run": 47255868071,
  "distArtifact": 15802534949,
  "distZipSha256": "86244aab11a261e5a491519fc4c873434dd7fd7aab261c51fcec42711b17d1cd",
  "distTreeSha256": "ae4360ed8afc71d73aa7dc5b8fd9a1d23de6e5b117fd50a0442695587e83d011",
  "indexSha256": "000945934be459c51dc5c5ac221022a27d585a4d85e351d86427376f889d5c52",
  "stampSha256": "44e1b41e25d5727fe2d2c8aeed821b230a5c86d7726bf64f0abdec711d2b141f",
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
  for(const f of ['requalification-o01-newton-native.mjs','visual-audit.mjs','presentation-renderer-audit.mjs']){
    const n='scripts/'+f;
    assert.deepEqual(fs.readFileSync(n),execFileSync('git',['show',head+':'+n]),'Changed harness/dependency bytes: '+n);
  }
  for(const [k,v] of Object.entries({source:product.source,run:product.run,distArtifact:product.artifact,
    distZipSha256:product.zipSha256,distTreeSha256:product.distSha256,indexSha256:product.indexSha256,stampSha256:product.stampSha256}))
    assert.equal(String(verifiedPin[k]),v,'Pin/env disagreement: '+k);
  assert.equal(hash(fs.readFileSync(process.env.PF_O01_DIST_ZIP_PATH)),product.zipSha256,'Original build ZIP differs');
  const proof=fs.readFileSync(path.join(dist,stamp));assert.equal(hash(proof),product.stampSha256);
  const values=JSON.parse(proof);
  for(const k of ['source','run','distSha256','indexSha256'])assert.equal(String(values[k]),product[k],k);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const file=path.join(d,e.name);assert.ok(e.isDirectory()||e.isFile());
    return e.isDirectory()?walk(file):e.name===stamp?[]:[[path.relative(dist,file),hash(fs.readFileSync(file))]];
  });
  assert.equal(hash(JSON.stringify(walk(dist))),product.distSha256);
  assert.equal(hash(fs.readFileSync(path.join(dist,'index.html'))),product.indexSha256);
  return {head,product,pins:verifiedPin};
}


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
  const join=(a,b)=>a?{left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)}:b;
  const labelKey=t=>t.startsWith('平凸透镜 / 平板')?'apparatusCaption':t.startsWith('R=')?'radius':t.startsWith('h(')?'sag':
    t.startsWith('接触点 r=0')?'phase':t.startsWith('视场半径 ')||t.startsWith('r≤')?'annulusCaption':
    t.startsWith('第一正暗环 r₁')?'firstDark':t.startsWith('I/I₀')?'profileCaption':t.startsWith('径向截面')?'profileAxis':
    t.startsWith('波长 λ=')?'wavelength':null;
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
            frames.set(c,{serial:++serial,texts:{},pathCount:0});
        }
        const f=frames.get(c);
        if(f){
          if(op==='beginPath'){f.path=null;f.pathCount=0;}
          if(op==='moveTo'||op==='lineTo'){
            const q=point(this.getTransform(),args[0],args[1]);f.path=join(f.path,{left:q.x,right:q.x,top:q.y,bottom:q.y});f.pathCount++;
          }
          if(op==='stroke'&&f.path){
            if(!f.raster&&Math.abs(this.lineWidth-1.4)<.02)f.lensOutline=join(f.lensOutline,f.path);
            if(!f.raster&&Math.abs(this.lineWidth-1.7)<.02&&f.pathCount>=40)f.lensSag={...f.path,pointCount:f.pathCount};
            if(f.raster&&Math.abs(this.lineWidth-1.6)<.02&&f.pathCount>=40)f.profile={...f.path,pointCount:f.pathCount};
          }
          if(op==='drawImage'&&args[0] instanceof HTMLCanvasElement&&args.length===5&&args[0].width>=32&&args[0].height>=32){
            f.raster=args[0];f.pattern=box(this.getTransform(),args[1],args[2],args[3],args[4]);
          }
          if(op==='strokeRect'&&f.raster&&!f.patternStroke)f.patternStroke=box(this.getTransform(),...args);
          if(op==='fillText'){
            const key=labelKey(String(args[0]));
            if(key){
              const m=this.getTransform(),q=this.measureText(String(args[0]));
              f.texts[key]={text:String(args[0]),font:this.font,nativeFontPx:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.hypot(m.a,m.b),
                ink:box(m,args[1]-q.actualBoundingBoxLeft,args[2]-q.actualBoundingBoxAscent,
                  q.actualBoundingBoxLeft+q.actualBoundingBoxRight,q.actualBoundingBoxAscent+q.actualBoundingBoxDescent)};
            }
          }
        }
      }
      return native.apply(this,args);
    };
  }
  const accepts=new Set(['btn-fullscreen-speech','btn-exit-fullscreen-speech','btn-play-pause','btn-step','btn-toggle-formula-values']);
  for(const type of ['click','change'])document.addEventListener(type,e=>{
    const node=e.target,tag=node?.closest?.('button')?.dataset.testid??null;
    const box=node instanceof HTMLInputElement&&node.type==='checkbox'&&node.closest('label')?.innerText.includes('两反射束相对相移 π');
    if(!box&&!accepts.has(tag))return;
    inputs.push({type,id:box?'half-wave-checkbox':tag,checked:box?node.checked:null,trusted:e.isTrusted,at:performance.now()});
  },true);
  function peek(){
    const c=canvas(),f=c&&frames.get(c),state=c?.dataset.waveOpticsRendered;
    if(!f||!state)return null;
    const {raster,path,pathCount,...data}=f;
    return {...data,state:JSON.parse(state),canvas:rect(c),backing:[c.width,c.height],viewport:[innerWidth,innerHeight,devicePixelRatio],
      theme:document.documentElement.dataset.theme,raster:raster?[raster.width,raster.height]:null,
      chrome:Object.fromEntries(['fullscreen-title','fullscreen-controls','fullscreen-formula','right-control-panel','topbar','stage-tool-dock']
        .map(k=>[k,rect(test(k))]).filter(([,r])=>r&&r.width>0&&r.height>0))};
  }
  function brightness(){
    const c=canvas(),r=c&&frames.get(c)?.raster;
    if(!r)return null;
    const row=r.getContext('2d').getImageData(0,Math.floor(r.height/2),r.width,1).data,levels=[];
    for(let i=0;i<row.length;i+=4)if(row[i+3]===255)levels.push(row[i]+row[i+1]+row[i+2]);
    const x=Math.floor(r.width/2)*4;
    return {signal:row[x]+row[x+1]+row[x+2],max:Math.max(...levels),alpha:row[x+3],size:[r.width,r.height]};
  }
  window.__pfO01Newton={peek,brightness,inputs};
}
const get=(p,k)=>p.getByTestId(k),peek=p=>p.evaluate(()=>window.__pfO01Newton.peek());
const sourceBrightness=p=>p.evaluate(()=>window.__pfO01Newton.brightness());
const latest=(p,fn,arg)=>p.waitForFunction(fn,arg,{timeout:12000});
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const boxGap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const contained=(a,b)=>[a.left,a.right,a.top,a.bottom].every(Number.isFinite)&&
  a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
const width=r=>r.right-r.left,height=r=>r.bottom-r.top;
function fixedPhysics(s,spec) {
  assert.ok(s?.mode==='newtons-rings');assert.equal(s.halfWaveLoss,spec.half);
  assert.equal(s.t,0);assert.equal(s.outerTime,0);
  assert.equal(s.wavelengthNm,589);assert.equal(s.refractiveIndexN2,1);assert.equal(s.lensRadiusR,2);
  assert.equal(s.centerIntensity,spec.half?0:1);
  near(s.newtonFirstDarkMm,spec.radius,1e-8,'Previously verified physical radius on the actual selected specimen');
}
function normalized(result,spec){
  assert.ok(result?.alpha===255&&result.max>50,'Actual optical raster center missing');
  const frac=result.signal/result.max;
  assert.ok(spec.half?frac<.12:frac>.88,'Actual opposite-phase raster center failed: '+frac);
  return frac;
}
function geometry(f,rec) {
  fixedPhysics(f.state,rec);
  assert.equal(f.theme,'chalkboard');
  const [w,h,dpr]=f.viewport, c=f.canvas,sx=c.width/f.backing[0],sy=c.height/f.backing[1];
  near(sx,1/dpr,1e-5,'Actual X backing scale');near(sy,1/dpr,1e-5,'Actual Y backing scale');
  const convert=a=>({left:c.left+sx*a.left,right:c.left+sx*a.right,top:c.top+sy*a.top,bottom:c.top+sy*a.bottom});
  for(const k of ['pattern','patternStroke','lensOutline','lensSag','profile'])assert.ok(f[k],'Native missing '+k);
  const objects={
    directAnnulus:convert(f.pattern),opticalFrame:convert(f.patternStroke),lensOutline:convert(f.lensOutline),
    lensSag:convert(f.lensSag),actualProfile:convert(f.profile)
  };
  assert.ok(f.lensSag.pointCount>=80&&f.profile.pointCount>=40);
  assert.ok(width(objects.directAnnulus)>80&&height(objects.directAnnulus)>80&&width(objects.lensOutline)>90&&width(objects.actualProfile)>180,
    'Optical apparatus/annulus/profile is missing or too small for this scoped frame');
  near(width(objects.directAnnulus),height(objects.directAnnulus),1,'The ring display is genuinely square');
  for(const key of ['left','right','top','bottom'])near(objects.directAnnulus[key],objects.opticalFrame[key],.3,'Actual ring image and square native frame agree');
  const labelNames=['apparatusCaption','radius','sag','phase','annulusCaption','firstDark','profileCaption','profileAxis','wavelength'];
  const labels={};
  for(const k of labelNames){
    const t=f.texts[k];assert.ok(t,'Missing actual rendered optical label '+k);
    const ink=convert(t.ink),fontCss=t.nativeFontPx*sx;
    assert.ok(fontCss>=11.9&&width(ink)>0&&height(ink)>0,'Unreadable or empty native label '+k);
    labels[k]={ink,fontCss,text:t.text};
  }
  assert.match(labels.annulusCaption.text,rec.half?/中心暗/:/中心亮/);
  assert.match(labels.phase.text,rec.half?/反射相移 π/:/反射相移 0/);
  assert.ok(labels.firstDark.text.includes(rec.radius.toFixed(3)));
  assert.ok(labels.wavelength.text.includes('589 nm'));
  const visible={left:Math.max(0,c.left),top:Math.max(0,c.top),right:Math.min(w,c.right),bottom:Math.min(h,c.bottom)};
  const obstacles=Object.fromEntries(['fullscreen-title','fullscreen-controls','fullscreen-formula'].map(k=>{
    assert.ok(f.chrome[k],'Actual fullscreen chrome missing '+k);return [k,f.chrome[k]];
  }));
  assert.ok(f.raster?.[0]>=32&&f.raster?.[1]>=32);
  const clearance={},issues=[];
  for(const [key,item] of [...Object.entries(objects),...Object.entries(labels).map(([k,l])=>[k,l.ink])]){
    if(!contained(item,visible))issues.push({kind:'canvas-clip',item:key});
    clearance[key]={};
    for(const [name,r] of Object.entries(obstacles)){
      const d=boxGap(item,r);clearance[key][name]=d;
      if(d<.5)issues.push({kind:'chrome-clearance',item:key,obstacle:name,gap:d});
    }
  }
  for(const [key,l] of Object.entries(labels)){
    const arr=key.startsWith('profile')?['directAnnulus']:['directAnnulus','lensOutline'];
    for(const name of arr)if(boxGap(l.ink,objects[name])<0)
      issues.push({kind:'field-crossing',item:key,obstacle:name,gap:boxGap(l.ink,objects[name])});
  }
  for(let i=0;i<labelNames.length;i++)for(let j=i+1;j<labelNames.length;j++){
    const [a,b]=[labelNames[i],labelNames[j]],d=boxGap(labels[a].ink,labels[b].ink);
    if(d < -.8)issues.push({kind:'ink-overlap',item:a,obstacle:b,gap:d});
  }
  return {visible,objects,labels,clearance,issues,dimensions:{viewport:f.viewport,ringCSS:[width(objects.directAnnulus),height(objects.directAnnulus)],
    lensCSS:[width(objects.lensOutline),height(objects.lensOutline)],profileCSS:[width(objects.actualProfile),height(objects.actualProfile)],
    rasterBacking:f.raster},fontCSS:Object.fromEntries(Object.entries(labels).map(([k,x])=>[k,x.fontCss]))};
}

async function openPage(p,host,row){
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>row.pageErrors.push(String(e)));
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
    row.external.push(u.origin+u.pathname);return r.abort();
  });
  await p.addInitScript(install);
  await p.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
  await latest(p,m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const pick=get(p,'preset-select');await pick.waitFor({state:'visible'});
  for(const x of ref)assert.equal(await pick.locator('option[value="'+x.id+'"]').count(),1);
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
async function formula(p,spec){
  const result=get(p,'fullscreen-formula').locator('[data-readout-id="wave-optics-eq"]');
  const observed=result.locator('annotation[encoding="application/x-tex"]');
  const needle=spec.half?'\\delta=\\pi':'\\delta=0', radius=spec.radius.toFixed(5);
  await latest(p,({needle,radius})=>{
    const x=document.querySelector('[data-testid="fullscreen-formula"] [data-readout-id="wave-optics-eq"] annotation');
    return x?.textContent?.includes(needle)&&x?.textContent?.includes(radius);
  },{needle,radius});
  await observed.waitFor({state:'attached'});
  const visible=await result.evaluate(el=>({overflow:el.scrollWidth>el.clientWidth+1,
    content:el.querySelector('annotation')?.textContent,hasActualMath:!!el.querySelector('.katex .katex-html')}));
  assert.ok(visible.hasActualMath);
  assert.ok(visible.content.includes(needle)&&visible.content.includes(radius));
  return visible;
}
function pngDimensions(bytes){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.subarray(12,16).toString(),'IHDR');return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
}
async function png(p,row,name){
  const bytes=await p.screenshot({scale:'device'});
  const size=pngDimensions(bytes),css=p.viewportSize(),dpr=await p.evaluate(()=>devicePixelRatio);
  assert.deepEqual(size,[css.width*dpr,css.height*dpr]);
  const file=scope+'--'+name+'.png',receipt={file,sha256:hash(bytes),size,viewport:[css.width,css.height,dpr],bytes:bytes.length};
  fs.writeFileSync(path.join(out,file),bytes);row.files.push(receipt);return {bytes,receipt};
}
async function composited(p,original,g,spec){
  const checks=[
    ...Object.entries(g.labels).map(([k,v])=>[k,v.ink]),
    ['lensOutline',g.objects.lensOutline],['actualProfile',g.objects.actualProfile]
  ];
  const result=await p.evaluate(async({data,checks,ring,dpr})=>{
    // Decode native original PNG bytes only; this detached surface is not a
    // replacement render, and never feeds the application or its telemetry.
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
    const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bitmap,0,0);bitmap.close();
    const normalized=(b,pad)=>[Math.max(0,Math.floor(b.left*dpr)-pad),Math.max(0,Math.floor(b.top*dpr)-pad),
      Math.min(c.width,Math.ceil(b.right*dpr)+pad),Math.min(c.height,Math.ceil(b.bottom*dpr)+pad)];
    const probes=checks.map(([k,b])=>{
      const [l,t,r,d]=normalized(b,1);
      if(l>=r||t>=d)return {name:k,cssBox:b,shape:[l,t,r,d],count:0};
      const rgb=x.getImageData(l,t,r-l,d-t).data;
      let count=0;
      for(let i=0;i<rgb.length;i+=4)if(rgb[i+3]===255&&Math.max(rgb[i],rgb[i+1],rgb[i+2])>=140&&rgb[i]+rgb[i+1]+rgb[i+2]>=285)count++;
      return {name:k,cssBox:b,shape:[l,t,r,d],count};
    });
    const [l,t,r,d]=normalized(ring,0),y=Math.floor((t+d)/2);
    if(l+8>=r||t+4>=d)throw Error('No structurally bounded ring image on actual PNG');
    const row=x.getImageData(l+3,y,r-l-6,1).data;
    const levels=[];for(let i=0;i<row.length;i+=4)levels.push(row[i]+row[i+1]+row[i+2]);
    return {visibleRingCenter:levels[Math.floor(levels.length/2)],maxRing:Math.max(...levels),probes};
  },{data:original.bytes.toString('base64'),checks,ring:g.objects.directAnnulus,dpr:original.receipt.viewport[2]});
  result.visibleRingCenterRatio=result.visibleRingCenter/result.maxRing;
  result.issues=[];
  if(!(result.maxRing>100&&(spec.half?result.visibleRingCenterRatio<.12:result.visibleRingCenterRatio>.88)))
    result.issues.push({kind:'no-native-png-center-contrast',ratio:result.visibleRingCenterRatio});
  for(const x of result.probes)if(x.count<5)result.issues.push({kind:'no-confirmed-native-png-ink',item:x.name});
  return result;
}
async function namedStill(p,pick,row,spec){
  row.phase='actual-named-preset';
  await choose(p,pick,spec);assert.ok(await get(p,'topbar').getByTestId('btn-step').isDisabled());
  await enterFull(p);
  row.phase='native-still-before-assessment';
  const f=await peek(p),orig=await png(p,row,spec.id);
  row.native={frame:f,original:orig.receipt};
  const g=geometry(f,spec);row.geometry=g;
  row.sourceBitmapCenter=normalized(await sourceBrightness(p),spec);
  row.formula=await formula(p,spec);
  const r=await composited(p,orig,g,spec);row.raster=r;
  const after=await peek(p);
  assert.deepEqual(after.state,f.state,'Static frame changed during original capture');
  assert.deepEqual(after.pattern,f.pattern,'Ring geometry changed during original capture');
  const issues=[...g.issues,...r.issues,...(row.formula.overflow?[{kind:'formula-content-overflow'}]:[])];
  row.issues=issues;
  row.visualStatus=issues.length?'HOLD_VISUAL_ISSUES_NEED_NATIVE_REVIEW':'PASS_THIS_MEASURED_STATIC_GEOMETRY_AND_RASTER_ONLY';
  if(scope==='uhd-stills')
    row.uHDNote='Actual fonts are measured in CSS pixels. Native glyph placement/access does not certify real display or projection readability.';
  row.phase=issues.length?'native-still-retained-with-visual-hold':'complete';
}
async function toggles(p,pick,row){
  const box=p.getByRole('checkbox',{name:'两反射束相对相移 π',exact:true});
  const beforeCount=await p.evaluate(()=>window.__pfO01Newton.inputs.length);
  row.phase='static-toggle-workbench-dark';
  await choose(p,pick,ref[0]);assert.ok(await box.isChecked());
  const dark=await waitPhase(p,ref[0]),darkRaster=await sourceBrightness(p);
  row.before={half:true,state:dark,center:normalized(darkRaster,ref[0])};
  assert.ok(await get(p,'topbar').getByTestId('btn-play-pause').isDisabled());
  assert.ok(await get(p,'topbar').getByTestId('btn-step').isDisabled());
  row.phase='trusted-checkbox-off-and-same-frame-brightness';
  await box.uncheck();assert.equal(await box.isChecked(),false);
  const bright=await waitPhase(p,ref[1]);
  row.afterOff={half:false,state:bright,center:normalized(await sourceBrightness(p),ref[1])};
  const staticValues=v=>Object.fromEntries(Object.entries(v).filter(([k])=>!['halfWaveLoss','centerIntensity','newtonFirstDarkMm','firstDarkRadiusM'].includes(k)));
  assert.deepEqual(staticValues(bright),staticValues(dark),'The real phase control changed other sample parameters/state');
  row.phase='custom-bright-state-survives-actual-fullscreen';
  await enterFull(p);
  const preserved=await waitPhase(p,ref[1]);
  row.offFull={state:preserved,center:normalized(await sourceBrightness(p),ref[1])};
  assert.deepEqual(bright,preserved);
  row.offFull.original=(await png(p,row,'checkbox-off-custom-still')).receipt;
  // Record formula/raster problems without masking proof of real restore.
  try {
    row.offFull.formula=await formula(p,ref[1]);
    assert.ok(!row.offFull.formula.overflow,'Custom bright numeric equation is clipped');
  } catch(e){row.formulaHold=String(e.stack??e);}
  row.phase='trusted-checkbox-on-and-ground-workbench-restore';
  await get(p,'btn-exit-fullscreen-speech').click();await get(p,'fullscreen-controls').waitFor({state:'hidden'});
  assert.equal(await box.isChecked(),false);
  await box.check();assert.ok(await box.isChecked());
  const back=await waitPhase(p,ref[0]),backRaster=await sourceBrightness(p);
  assert.deepEqual(back,dark);
  row.restored={state:back,center:normalized(backRaster,ref[0])};
  row.inputs=(await p.evaluate(()=>window.__pfO01Newton.inputs.slice())).slice(beforeCount);
  assert.deepEqual(row.inputs.filter(e=>e.id==='half-wave-checkbox'&&e.type==='change').map(e=>[e.checked,e.trusted]),[[false,true],[true,true]]);
  assert.ok(!row.inputs.some(e=>e.id==='btn-step'||e.id==='btn-play-pause'));
  row.controlStatus='PASS_TRUSTED_STATIC_PHASE_OFF_ON_AND_RESTORE_ONLY';
  row.phase='complete';
}
function fixtures(){
  const o={left:11,right:51,top:31,bottom:72};
  assert.ok(contained(o,{left:0,right:60,top:0,bottom:80}));
  assert.ok(!contained(o,{left:14,right:60,top:0,bottom:80}));
  assert.equal(boxGap(o,{left:56,right:80,top:32,bottom:66}),5);
  assert.ok(boxGap(o,{left:48,right:80,top:32,bottom:66})<0);
  assert.equal(normalized({alpha:255,signal:0,max:380},ref[0]),0);
  assert.equal(normalized({alpha:255,signal:510,max:510},ref[1]),1);
  assert.throws(()=>normalized({alpha:255,signal:1,max:510},ref[1]));
  assert.throws(()=>normalized({alpha:0,signal:0,max:510},ref[0]));
  assert.throws(()=>pngDimensions(Buffer.alloc(33)));
  console.log('Static O01 fixture checks: containment/collision, signed center contrast, exact PNG header; no browser run.');
}
async function main(){
  const report={source,scope,reuse,verdict:'NOT_RUN',checks:[],limits:[
    'Only two named Newton-ring presets; no other optics physics is rerun.',
    'No native physics playback exists here: actual Play/Step disabled, static parameter action is not a motion clip.',
    'One Chalkboard compact or UHD CSS viewport; native pixels, label sizes, and positions do not certify real hardware, all themes or strict release.']};
  fs.mkdirSync(out,{recursive:true});
  let browser,server;
  try{
    assert.ok(scopes.includes(scope),'Must choose one known static optics scope');
    Object.assign(report,proveBuild());
    const {launchBrowser,startDistServer}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;
    browser=await launchBrowser();report.browser=browser.version();
    async function attempt(kind,action){
      const row={kind,files:[],pageErrors:[],external:[],phase:'open-exact-native-scene'};report.checks.push(row);
      let p;
      try{
        const compact=scope==='compact-and-phase';
        p=await browser.newPage({viewport:compact?{width:1024,height:576}:{width:3840,height:2160},
          deviceScaleFactor:compact?2:1,locale:'zh-CN',serviceWorkers:'block'});
        const pick=await openPage(p,host,row);
        await action(p,pick,row);
        assert.deepEqual(row.pageErrors,[]);assert.deepEqual(row.external,[]);
      }catch(e){
        row.failure=String(e.stack??e);
        if(p&&!row.files.length)await png(p,row,'actual-hold-'+kind).catch(()=>{});
      }finally{if(p)await p.close();}
    }
    if(scope==='compact-and-phase')await attempt('trusted-phase-control',toggles);
    for(const s of ref)await attempt(s.id,(p,pick,row)=>namedStill(p,pick,row,s));
    const hold=report.checks.some(r=>r.failure||r.issues?.length||r.formulaHold);
    report.verdict=hold?'HOLD_SOME_SCOPED_STATIC_EVIDENCE_RETAINED':'PASS_SCOPED_O01_STATIC_NEWTON_EVIDENCE_ONLY';
    if(hold)process.exitCode=1;
  }catch(err){report.fatal=String(err.stack??err);report.verdict='HOLD_OR_NOT_RUN';process.exitCode=1;}
  finally{
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({scope,verdict:report.verdict,fatal:report.fatal,
      checks:report.checks.map(r=>({kind:r.kind,phase:r.phase,issues:r.issues,error:r.failure,formulaHold:r.formulaHold}))}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))fixtures();
else await main();
