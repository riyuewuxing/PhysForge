import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

const PINS=Object.freeze({
  "product": "dd95a63645af2fd126f64b39b509a22f4555ae76",
  "build": "a1efa14077f651980576defe85fa33b01be47246",
  "run": "47274044348",
  "distArtifact": 15811992886,
  "distZip": "87e70089343d87f3396b511c011263caf0b2242e11b85db481dcd32a9c920355",
  "evidenceArtifact": 15813030092,
  "evidenceZip": "f9f2e5baf357dd8579bb593ccd26f358f3c62394134047234b172864b6b7475a",
  "indexSha": "5c677484624626fec836a07cdf1c5cf4ba33a9ebec7c7fdea10744b4a7315558",
  "treeSha": "b4f09728ac83d7cc9acacb0e3d1154073a37fe18a7635ee34eae53889fc927b8",
  "files": 647,
  "gzip": 341192,
  "oldRun": "47044327988",
  "oldArtifact": 15689869466,
  "oldSource": "60a74d5a08bdb2f0c4da1428985cd9b5c15abbda",
  "oldRawSha": "c8c593d027f471c006966af7b04c097fb1480c59595d1c22691b9ff062e8c676",
  "old44Png": "749118a5fc427cc18f72bb53e0ef0a597b9142f803747bbf5e39ae28f45dad2e",
  "oldBusiness": "requalification-fdtd-late/fdtd-single-slit-diffraction-after-44-periods.png",
  "fontArtifact": 15771260648,
  "fontZip": "9531ee39f8b6661a31fec3897e46b90f63bcb33d3fc1a81a9a2730ba9152f029",
  "fontTtc": "b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a"
});
const MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-single-slit-diffraction';
const sizes=[[1440,900],[1280,720]];
const labels=['−2.00','+2.00'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const near=(a,b,tol=.025)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,JSON.stringify({actual:a,expected:b,tolerance:tol}));
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const intersects=(a,b)=>a?.left<b?.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const inside=(a,b)=>a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
const sortByName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
const channels=(s)=>{
  if(/^#[a-f0-9]{6}$/i.test(s))return s.slice(1).match(/../g).map(x=>parseInt(x,16));
  const m=/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\)$/.exec(s);
  if(m)return m.slice(1).map(Number);
  throw Error('Unrecognized actual canvas color: '+String(s));
};
const darkPalette=i=>{
  const q=i/47*2-1,b=[10,27,43],hi=q<0?[247,95,155]:[76,220,247],a=Math.abs(q);
  return b.map((v,k)=>Math.round(v+(hi[k]-v)*a));
};
const oldHold={
  band:{left:700,right:841,top:691,bottom:702},
  brightInk:[{left:676,right:708,top:691,bottom:699},{left:837,right:870,top:691,bottom:699}],
  archivedBrightInkOnBand:[28,10],
  pngSha256:PINS.old44Png, use:'Retained stationary legend overlap only; original evidence is not rebuilt or sampled at new times.'
};
function gatePair(inks,band,viewport,obstacles=[]){
  assert.equal(inks.length,2);
  for(const b of inks){
    assert.ok(inside(b,viewport),'legend ink outside visible canvas/viewport');
    assert.ok(gap(b,band)>=8,'signed legend ink gap < 8 CSS px');
    assert.ok(!obstacles.some(o=>intersects(b,o)),'legend ink occluded by another annotation/host control');
  }
  assert.ok(inks[0].right<inks[1].left,'negative/positive ink order or gap is broken');
}
function selfCheck(){
  const full={left:0,right:1440,top:0,bottom:900},b=oldHold.band;
  const good=[{left:647,right:691,top:690,bottom:704},{left:850,right:895,top:690,bottom:704}];
  gatePair(good,b,full);
  for(const [item,opts] of [[oldHold.brightInk,[]],[[{...good[0],right:693},good[1]],[]],[good,[good[0]]],[[{...good[0],left:-1},good[1]],[]]]){
    assert.throws(()=>gatePair(item,b,full,opts));
  }
  assert.deepEqual(darkPalette(0),[247,95,155]);assert.deepEqual(darkPalette(47),[76,220,247]);
  return {acceptsSeparatedPair:true,rejectsArchivedOverlap:true,rejectsUnderEightPixels:true,rejectsOverlay:true,rejectsClipping:true};
}
function verifyDist(root){
  const stamp=JSON.parse(fs.readFileSync(path.join(root,'t02-build-provenance.json'),'utf8'));
  const walk=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).sort(sortByName).flatMap(e=>{
    const p=path.join(dir,e.name);
    if(e.isDirectory())return walk(p);
    assert.ok(e.isFile(),'unexpected non-regular artifact entry');
    return p===path.join(root,'t02-build-provenance.json')?[]:[[path.relative(root,p),sha(fs.readFileSync(p))]];
  });
  const files=walk(root),html=fs.readFileSync(path.join(root,'index.html'));
  assert.equal(files.length,PINS.files);assert.equal(sha(JSON.stringify(files)),PINS.treeSha);
  assert.equal(sha(html),PINS.indexSha);assert.deepEqual(stamp,{source:PINS.product,run:PINS.run,indexSha256:PINS.indexSha,distSha256:PINS.treeSha,entryGzipBytes:PINS.gzip});
  assert.ok(/src="\/PhysForge\/assets\/index-[^"]+\.js"/.test(html.toString()),'wrong dist base');
  return stamp;
}
async function serve(root){
  const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.png':'image/png'};
  const server=http.createServer((req,res)=>{
    let p;
    try{p=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);}catch{res.writeHead(400).end();return;}
    const base='/PhysForge/';
    if(!p.startsWith(base)){res.writeHead(404).end();return;}
    const file=path.resolve(root,p.slice(base.length)||'index.html');
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{'content-type':types[path.extname(file)]??'application/octet-stream','cache-control':'no-store'});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}

// Installed before navigation. Preserve every original draw call and its context.
function installObservation(){
  const p=CanvasRenderingContext2D.prototype;
  const store={active:null,serial:0,transportClicks:0};
  window.__pfW02LegendPaint=store;
  document.addEventListener('click',event=>{
    if(event.target instanceof Element&&event.target.closest('[data-testid=topbar] [data-testid=btn-play-pause], [data-testid=topbar] [data-testid=btn-step]'))store.transportClicks++;
  },true);
  const target=ctx=>ctx.canvas instanceof HTMLCanvasElement&&ctx.canvas.dataset.testid==='simulation-canvas';
  const local=ctx=>{
    const a=ctx.canvas.getBoundingClientRect(),m=ctx.getTransform();
    const gx=a.width/ctx.canvas.width,gy=a.height/ctx.canvas.height;
    return {
      point:(x,y)=>({x:a.left+gx*(m.a*x+m.c*y+m.e),y:a.top+gy*(m.b*x+m.d*y+m.f)}),
      transform:{a:m.a,b:m.b,c:m.c,d:m.d,e:m.e,f:m.f,cssX:gx,cssY:gy}
    };
  };
  const rectangle=(pt,x,y,w,h)=>{const a=pt(x,y),b=pt(x+w,y+h);return {left:a.x,right:b.x,top:a.y,bottom:b.y};};
  const wrap=(name,observe)=>{
    const descriptor=Object.getOwnPropertyDescriptor(p,name),base=descriptor.value;
    Object.defineProperty(p,name,{...descriptor,value:function(...a){
      if(target(this))observe(this,a);
      return Reflect.apply(base,this,a);
    }});
  };
  wrap('drawImage',(ctx,[image,x,y,w,h])=>{
    if(image instanceof HTMLCanvasElement&&image.width===200&&image.height===150&&[x,y,w,h].every(Number.isFinite)){
      const {point,transform}=local(ctx);
      store.active={serial:++store.serial,size:[innerWidth,innerHeight],field:rectangle(point,x,y,w,h),transform,
        fill:[],rects:[],strokes:[],texts:[],path:[],complete:false};
    }
  });
  const track=(callback)=>(ctx,a)=>{const f=store.active;if(f&&!f.complete)callback(ctx,a,f);};
  wrap('fillRect',track((ctx,[x,y,w,h],f)=>{if(f.fill.length<80)f.fill.push({...rectangle(local(ctx).point,x,y,w,h),color:ctx.fillStyle,alpha:ctx.globalAlpha});}));
  wrap('strokeRect',track((ctx,[x,y,w,h],f)=>{if(f.rects.length<40)f.rects.push({...rectangle(local(ctx).point,x,y,w,h),color:ctx.strokeStyle});}));
  wrap('beginPath',track((ctx,a,f)=>{f.path=[];}));
  for(const method of ['moveTo','lineTo'])wrap(method,track((ctx,[x,y],f)=>{
    if(f.path.length<350)f.path.push({...local(ctx).point(x,y),verb:method});
  }));
  wrap('stroke',track((ctx,a,f)=>{
    if(f.path.length&&f.strokes.length<40)f.strokes.push({color:ctx.strokeStyle,dash:ctx.getLineDash(),points:f.path.slice()});
  }));
  wrap('fillText',track((ctx,[text,x,y,maxWidth],f)=>{
    if(typeof text!=='string'||f.texts.length>=60)return;
    const info=local(ctx),m=ctx.measureText(text),a=info.point(x,y);
    const ink=rectangle(info.point,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent,
      m.actualBoundingBoxLeft+m.actualBoundingBoxRight,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent);
    const glyphEdges=/^[−+]\d+\.\d{2}$/.test(text)?
      Array.from({length:text.length+1},(_,i)=>info.point(x-m.width/2+ctx.measureText(text.slice(0,i)).width,y).x):[];
    f.texts.push({text,x:a.x,y:a.y,ink,font:ctx.font,color:ctx.fillStyle,alpha:ctx.globalAlpha,
      align:ctx.textAlign,baseline:ctx.textBaseline,maxWidth:maxWidth??null,glyphEdges,fontCss:Number(/([.\d]+)px/.exec(ctx.font)?.[1])*info.transform.d*info.transform.cssY});
    if(text==='+2.00')f.complete=true;
  }));
}
function snapshot(){
  const q=s=>document.querySelector(s), rect=e=>{
    if(!e)return null;const a=e.getBoundingClientRect();return {left:a.left,right:a.right,top:a.top,bottom:a.bottom};
  };
  const c=q('[data-testid=simulation-canvas]'),sel=q('[data-testid=preset-select]'),app=q('[data-testid=app-shell]');
  const bounds=rect(c),p=q('[data-testid=topbar] [data-testid=btn-play-pause]');
  const hosts=['topbar','right-control-panel','floating-scope-dock'].flatMap(id=>{
    const e=q('[data-testid="'+id+'"]'),r=rect(e);
    return r&&r.left<r.right&&r.top<r.bottom&&getComputedStyle(e).visibility==='visible'?[{id,...r}]:[];
  });
  return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,model:app?.dataset.modelId,preset:sel?.value,transport:p?.getAttribute('aria-label'),
    canvas:bounds,view:JSON.parse(c?.dataset.rippleView??'null'),state:JSON.parse(c?.dataset.rippleRendered??'null'),
    hosts,transportClicks:window.__pfW02LegendPaint?.transportClicks,draw:window.__pfW02LegendPaint?.active};
}

function caseGeometry(c,w,h){
  assert.deepEqual(c.viewport,[w,h]); assert.equal(c.dpr,1);
  assert.equal(c.model,MODEL);assert.equal(c.preset,PRESET);
  assert.equal(c.transport,'运行','not visibly paused');assert.equal(c.transportClicks,0);
  const s=c.state,view=c.view;
  assert.equal(s.mode,'single-slit');assert.equal(s.geometryValid,1);assert.equal(s.amplitude,1);
  for(const k of ['fieldTime','outerTime','stepsRun','screenAverageSamples'])assert.equal(s[k],0,k);
  assert.ok(s.screenIntensity.length===150&&s.screenIntensity.every(x=>x===0));
  assert.equal(view.automatic,true);
  const f=c.draw;assert.ok(f?.complete);assert.deepEqual(f.size,[w,h]);
  near(f.transform.b,0);near(f.transform.c,0);near(f.transform.a,1);near(f.transform.d,1);
  assert.ok(w<=windowMaxWidth&&h<=windowMaxHeight);
  const visible={left:Math.max(0,c.canvas.left),right:Math.min(w,c.canvas.right),top:Math.max(0,c.canvas.top),bottom:Math.min(h,c.canvas.bottom)};
  const field=f.field,ppm=(field.right-field.left)/10;
  assert.ok(ppm>30);near(field.bottom-field.top,7.5*ppm);
  const ramp=f.fill.slice(-48);assert.equal(ramp.length,48);
  const band={left:ramp[0].left,right:ramp[47].right,top:ramp[0].top,bottom:ramp[0].bottom};
  assert.ok(inside(band,visible)&&c.hosts.every(host=>!intersects(band,host)),'ramp cropped/under overlay');
  near(band.left,field.right-2.55*ppm);near(band.top,field.bottom+.31*ppm);
  for(let i=0;i<48;i++){
    const r=ramp[i];near(r.left,band.left+i*.042*ppm);near(r.right-r.left,.043*ppm);
    near(r.top,band.top);near(r.bottom-r.top,.16*ppm);near(r.alpha,.7,.0001);
    assert.deepEqual(channels(r.color),darkPalette(i));
  }
  const same=(a,b)=>Math.abs(a-b)<.03;
  const line=(x1,y1,x2,y2,color,dash)=>f.strokes.some(r=>{
    if(r.points.length!==2||r.color!==color||JSON.stringify(r.dash)!==JSON.stringify(dash))return false;
    const [a,b]=r.points;return (same(a.x,x1)&&same(a.y,y1)&&same(b.x,x2)&&same(b.y,y2))||(same(b.x,x1)&&same(b.y,y1)&&same(a.x,x2)&&same(a.y,y2));
  });
  const screenX=field.left+8.925*ppm,profileLeft=field.right+.38*ppm;
  assert.ok(line(screenX,field.top,screenX,field.bottom,'#67e8f9',[5,4]),'real receiving line missing or displaced');
  assert.ok(f.rects.some(r=>same(r.left,profileLeft)&&same(r.right,field.right+2.45*ppm)&&same(r.top,field.top)&&same(r.bottom,field.bottom)),
    'screen profile frame geometry changed');
  const tickText=[];
  for(let y=-3;y<=3;y++){
    const expected=field.top+(3.775-y)*ppm;
    assert.ok(line(profileLeft-.1*ppm,expected,profileLeft,expected,'#52677f',[]),'profile tick absent: '+y);
    const actual=f.texts.filter(t=>t.text===String(y));
    assert.equal(actual.length,1,'real tick annotation missing or duplicated');
    assert.ok(inside(actual[0].ink,visible),'tick annotation clipping');
    tickText.push({copy:actual[0].text,actualY:actual[0].y,physicalTickY:expected});
  }
  const captions=['接收屏','屏幕均方位移 ⟨u²⟩','y/m','L=5.50 m','尚未开始平均'];
  for(const name of captions)assert.equal(f.texts.filter(t=>t.text===name).length,1,'missing '+name);
  const marks=f.texts.filter(t=>labels.includes(t.text));
  assert.deepEqual(marks.map(t=>t.text),labels);near(marks[0].y,marks[1].y);
  for(const m of marks){
    assert.ok(m.fontCss>=14&&m.fontCss<=22);assert.equal(m.maxWidth,null);
    assert.equal(m.align,'center');assert.equal(m.baseline,'middle');assert.equal(m.alpha,1);
    assert.deepEqual(channels(m.color),[166,185,204]);assert.equal(m.glyphEdges.length,m.text.length+1);
  }
  const obstacles=[...c.hosts,...f.texts.filter(t=>!labels.includes(t.text)).map(t=>t.ink)];
  gatePair(marks.map(t=>t.ink),band,visible,obstacles);
  return {band,ramp,marks,visible,obstacles,field,ppm,screenX,profileLeft,tickText,captions};
}
const windowMaxWidth=Math.max(...sizes.map(([w])=>w)),windowMaxHeight=Math.max(...sizes.map(([,h])=>h));

async function pngReadback(page,png,g,size){
  // Decode the untouched browser-produced original separately on a scratch bitmap; no page/canvas changes.
  const {band,ramp,marks}=g;
  return page.evaluate(async({base,band,ramp,marks,size})=>{
    const bytes=Uint8Array.from(atob(base),x=>x.charCodeAt(0)),image=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0);
    const {data,width,height}=ctx.getImageData(0,0,image.width,image.height);
    if(width!==size[0]||height!==size[1])throw Error('PNG device-pixel dimensions do not match exact DPR1 viewport');
    const rgb=(x,y)=>Array.from(data.subarray((y*width+x)*4,(y*width+x)*4+3));
    const area=([p,...s])=>s.reduce((a,b)=>({left:Math.min(a.left,b.x),right:Math.max(a.right,b.x),top:Math.min(a.top,b.y),bottom:Math.max(a.bottom,b.y)}),{left:p.x,right:p.x,top:p.y,bottom:p.y});
    const ink=marks.map(t=>{
      const pts=[];
      for(let y=Math.max(0,Math.floor(t.ink.top-1));y<Math.min(height,Math.ceil(t.ink.bottom+1));y++){
        for(let x=Math.max(0,Math.floor(t.ink.left-1));x<Math.min(width,Math.ceil(t.ink.right+1));x++){
          const [r,g,b]=rgb(x,y),dist=Math.abs(r-166)+Math.abs(g-185)+Math.abs(b-204);
          if(r>=75&&r<=g&&g<=b&&dist<=190)pts.push({x:x+.5,y:y+.5});
        }
      }
      const glyphs=t.text.split('').map((letter,i)=>{
        const cells=pts.filter(p=>p.x>=t.glyphEdges[i]&&p.x<t.glyphEdges[i+1]);
        return {letter,pixels:cells.length,ink:cells.length?area(cells):null};
      });
      return {text:t.text,pixels:pts.length,ink:pts.length?area(pts):null,glyphs};
    });
    const rampSamples=ramp.map((r,i)=>{
      const x=Math.floor((r.left+r.right)/2),y=Math.floor((r.top+r.bottom)/2),
        below=Math.ceil(band.bottom)+2, observed=rgb(x,y), back=rgb(x,below);
      const norm=i/47*2-1,b=[10,27,43],end=norm<0?[247,95,155]:[76,220,247];
      const color=b.map((v,k)=>Math.round(v+(end[k]-v)*Math.abs(norm)));
      const expected=color.map((v,k)=>Math.round(v*r.alpha+(1-r.alpha)*back[k]));
      return {i,x,y,below,observed,expected,maxChannelError:Math.max(...observed.map((c,k)=>Math.abs(c-expected[k])))};
    });
    image.close();
    return {dimensions:[width,height],ink,rampSamples};
  },{base:png.toString('base64'),band,ramp,marks,size});
}
function judgePng(readback,g){
  assert.equal(readback.rampSamples.length,48);
  for(const x of readback.rampSamples)assert.ok(x.maxChannelError<=14,'ramp color sample differs from actual palette/compositing: '+JSON.stringify(x));
  assert.deepEqual(readback.ink.map(x=>x.text),labels);
  for(const [i,m] of readback.ink.entries()){
    assert.ok(m.ink&&m.pixels>=40,'missing actual signed numeral paint');
    assert.ok(m.glyphs.every(x=>x.pixels>=(x.letter==='.'?1:3)),'signed numeral truncated or sign/decimal absent: '+JSON.stringify(m.glyphs));
    const sign=m.glyphs[0].ink;
    assert.ok(sign.right-sign.left>=3,'original sign ink does not span sufficient width');
    assert.ok(i===0?sign.bottom-sign.top<=4:sign.bottom-sign.top>=4,'minus/plus morphology absent');
  }
  gatePair(readback.ink.map(t=>t.ink),g.band,g.visible,g.obstacles);
}

async function main(){
  const opts=(key)=>{const v=process.env[key];assert.ok(v,'Missing '+key);return v;};
  const dist=path.resolve(opts('PHYSFORGE_W02_EXACT_DIST')),out=path.resolve(opts('PHYSFORGE_W02_NATIVE_EVIDENCE'));
  const receipt=verifyDist(dist),oracle=selfCheck();
  const entry=path.resolve(opts('PHYSFORGE_PLAYWRIGHT_ENTRY')), chrome=opts('PHYSFORGE_CHROME');
  const {chromium}=await import(pathToFileURL(entry).href);
  const write=(name,v)=>fs.writeFileSync(path.join(out,name),JSON.stringify(v,null,2)+'\n');
  fs.mkdirSync(out,{recursive:true});
  const {server,origin}=await serve(dist);
  const report={status:'NOT_RUN',scope:'W02 single-slit paused dark workbench 1440/1280 only',strict:false,noBuild:true,
    noMotionVerified:false,noPriorTimes:true,oldHold,oracle,pins:PINS,receipt,workflow:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,originals:[],holds:[],pageErrors:[],externalAttempts:[]};
  const stack=[];
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:chrome,args:['--no-sandbox','--no-proxy-server','--disable-dev-shm-usage','--disable-background-networking']});
    report.browser=browser.version();
    const context=await browser.newContext({viewport:{width:sizes[0][0],height:sizes[0][1]},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
    await context.addInitScript(installObservation);
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(/^https?:/.test(url)&&!url.startsWith(origin+'/')){report.externalAttempts.push(new URL(url).origin);return route.abort();}
      return route.continue();
    });
    const page=await context.newPage();page.setDefaultTimeout(15000);
    page.on('pageerror',e=>report.pageErrors.push(e.message));
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded'});
    await page.locator('[data-testid=preset-select] option[value="'+PRESET+'"]').waitFor({state:'attached'});
    await page.getByTestId('preset-select').selectOption(PRESET);
    await page.evaluate(async()=>{await document.fonts.ready;});
    let serial=0;
    for(const [w,h] of sizes){
      const tag=w+'x'+h;
      let waitError;
      if(w!==sizes[0][0])await page.setViewportSize({width:w,height:h});
      try{
        await page.waitForFunction(({w,h,serial})=>{
          const a=window.__pfW02LegendPaint?.active,c=document.querySelector('[data-testid=simulation-canvas]');
          return a?.size[0]===w&&a?.size[1]===h&&a.serial>serial&&JSON.parse(c?.dataset.rippleRendered??'null')?.mode==='single-slit';
        },{w,h,serial},{timeout:11000});
        await settle();
      }catch(e){waitError=e.message;}
      const before=await page.evaluate(snapshot);
      const file='w02-single-slit-paused-'+tag+'.png';
      const png=await page.screenshot({path:path.join(out,file),animations:'allow'});
      const after=await page.evaluate(snapshot);
      serial=after.draw?.serial??serial;
      report.originals.push({file,bytes:png.length,sha256:sha(png),viewport:[w,h],dpr:1});
      write(tag+'-pre-assertion.json',{before,after,waitError});
      stack.push({w,h,tag,before,after,png,waitError});
    }
    for(const o of stack){
      const checked={viewport:[o.w,o.h]};
      try{
        assert.equal(o.waitError,undefined);
        const b=caseGeometry(o.before,o.w,o.h),a=caseGeometry(o.after,o.w,o.h);
        assert.deepEqual(o.before.state,o.after.state,'paused solver/controls changed during native capture');
        assert.deepEqual(b,a,'paint geometry changed across original screenshot');
        checked.layout=a;
        checked.originalPng=await pngReadback(page,o.png,a,[o.w,o.h]);
        judgePng(checked.originalPng,a);
        checked.status='PAUSED_RAMP_TICKS_COMPLETE_SIGN_INK_VERIFIED';
      }catch(e){checked.status='HOLD';checked.error=e.message;report.holds.push({tag:o.tag,error:e.message});}
      write(o.tag+'-verification.json',checked);
    }
    assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.externalAttempts,[]);
    assert.equal(stack.length,2);assert.deepEqual(report.holds,[]);
    report.noMotionVerified=true;
    report.status='EXACT_W02_SINGLE_SLIT_PAUSED_ONLY_LEGEND_PASS';
  }catch(e){report.error=e.message;report.status='HOLD';process.exitCode=1;}
  finally{
    write('artifact-receipt.json',report);
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
  console.log(JSON.stringify({status:report.status,originals:report.originals.length,holds:report.holds}));
}
if(process.argv.includes('--static-witness'))console.log(JSON.stringify({pins:PINS,oldHold,oracle:selfCheck(),status:'STATIC_ONLY_NO_BROWSER'}));
else await main();
