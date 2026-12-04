import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Exact browser probe, not a font installer or fixture injector.
// PHYSFORGE_CJK_MODE: expect-missing-baseline | expect-present-product
// PHYSFORGE_CJK_BASE: / | /PhysForge/ ; PHYSFORGE_PRODUCT_SHA: exact build SHA.
// PHYSFORGE_CJK_DIST_DIR defaults to apps/web/dist. Require T02 digest sidecar,
// optionally specified by PHYSFORGE_CJK_PROVENANCE_PATH. Runner FONTCONFIG_FILE
// must select an actual Latin-only profile. Product additionally requires
// PHYSFORGE_CJK_WOFF2_PATH (dist-relative), PHYSFORGE_CJK_WOFF2_SHA256,
// PHYSFORGE_CJK_FAMILY (distinct CSS alias), and Python fontTools with Brotli.
// PHYSFORGE_CJK_CLASSROOM_COPY=1 adds the refined B4 operator-text proof in positive mode.
// PHYSFORGE_CJK_ALLOW_STATIC_ONLY=1 permits a non-countable preflight if no browser.
const OUT='artifacts/requalification-b4-no-system-cjk';
const MODEL='builder-mechanics-lab', PRESET='atwood-udwadia-analytical', SCENARIO='atwood-constrained';
const TITLE='[data-testid="fullscreen-title"] > div:nth-child(2)';
const DOM_TEXT='全屏课堂演说模式', STATUS_TEXT='引擎状态：轻绳约束';
const CHARS=[...new Set([...DOM_TEXT,...STATUS_TEXT])];
const HAN_CHAR=/\p{Script=Han}/u;
const HEADLINE='自由力学约束与多刚体建模器 (B4)';
const PRESET_COPY='5. 阿特伍德机精确约束与张力求解 (Udwadia-Kalaba)';
const PICKER='[data-testid="right-control-panel"] [data-testid="preset-select"]';
const STAGE_OPERATORS=[
  {key:'headline',selector:'[data-testid="fullscreen-title"] > div:first-child',text:HEADLINE,fit:true},
  {key:'force',selector:'[data-testid="fullscreen-controls"] > [data-testid="btn-stage-fbd"]',text:'受力'},
  {key:'story',selector:'[data-testid="fullscreen-controls"] > [data-testid="btn-toggle-story"]',text:'分镜讲课'},
  {key:'blackout',selector:'[data-testid="fullscreen-controls"] > [data-testid="btn-stage-blackout"]',text:'黑屏'},
  {key:'presenter',selector:'[data-testid="fullscreen-controls"] > [data-testid="btn-presenter"]',text:'副屏'},
  {key:'exit',selector:'[data-testid="fullscreen-controls"] > [data-testid="btn-exit-fullscreen-speech"]',text:'退出全屏'},
];
const PICKER_LABEL={key:'preset-label',selector:'[data-testid="right-control-panel"] label[for="preset-select"]',text:'预设'};
const SELECTED_PRESET={key:'selected-preset',selector:PICKER,text:PRESET_COPY,select:true};
const ENTER_STAGE={key:'enter-stage',selector:'[data-testid="btn-fullscreen-speech"] > span',text:'全屏演说'};
const BLACKOUT_RETURN={key:'unblackout',selector:'[data-testid="story-blackout"] > button',text:'解除黑屏（B / .）'};
const OPERATOR_SPECS=[...STAGE_OPERATORS,PICKER_LABEL,SELECTED_PRESET,ENTER_STAGE,BLACKOUT_RETURN];
const authorGlyph=c=>HAN_CHAR.test(c)||'（）：、。，'.includes(c);
const witnesses=c=>c.classroomCopy?[...new Set([...CHARS,...OPERATOR_SPECS.flatMap(x=>[...x.text].filter(authorGlyph))])]:CHARS;
const layoutText=x=>String(x??'').replace(/\s+/g,' ').trim();
const VIEW=[1280,720], WAIT=18000;
const digest=b=>createHash('sha256').update(b).digest('hex');
const norm=s=>String(s??'').trim().replace(/^["']|["']$/g,'').toLowerCase().replace(/\s+/g,' ');
const code=c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
class Blocked extends Error {}
function flags(){
  const e=process.env, mode=e.PHYSFORGE_CJK_MODE??'', base=e.PHYSFORGE_CJK_BASE??'', product=e.PHYSFORGE_PRODUCT_SHA??'';
  if(!['expect-missing-baseline','expect-present-product'].includes(mode))throw new Blocked('Choose an explicit PHYSFORGE_CJK_MODE.');
  if(!['/','/PhysForge/'].includes(base))throw new Blocked('Set the exact independent web build base.');
  if(!/^[0-9a-f]{40}$/.test(product))throw new Blocked('Set exact PHYSFORGE_PRODUCT_SHA.');
  const dist=path.resolve(e.PHYSFORGE_CJK_DIST_DIR??'apps/web/dist');
  const canonical=path.join(dist,'t02-build-provenance.json');
  const provenance=path.resolve(e.PHYSFORGE_CJK_PROVENANCE_PATH??canonical);
  if(!fs.existsSync(dist)||!fs.existsSync(provenance))throw new Blocked('Exact dist or its build digest sidecar missing.');
  const present=mode==='expect-present-product';
  const classroomCopy=e.PHYSFORGE_CJK_CLASSROOM_COPY==='1';
  if(classroomCopy&&!present)throw new Blocked('The B4 operator text lane requires a real product font.');
  const woff=e.PHYSFORGE_CJK_WOFF2_PATH??'', sha=e.PHYSFORGE_CJK_WOFF2_SHA256??'', alias=e.PHYSFORGE_CJK_FAMILY??'';
  if(present&&(!/^[a-z0-9][a-z0-9._/-]*\.woff2$/i.test(woff)||woff.split('/').some(s=>!s||s==='.'||s==='..')||
    !/^[0-9a-f]{64}$/.test(sha)||!/^[a-z][a-z0-9 _-]{2,63}$/i.test(alias)||
    ['system-ui','sans-serif','serif','monospace','noto sans cjk sc'].includes(norm(alias))))
    throw new Blocked('Set a same-origin dist-relative WOFF2, approved SHA-256 and distinct web CSS alias.');
  if(!present&&(woff||sha||alias))throw new Blocked('Do not supply product font configuration to baseline mode.');
  return {mode,base,product,dist,provenance,canonical,present,classroomCopy,woff,sha,alias,fontURLPath:present?base+woff:null,
    config:e.FONTCONFIG_FILE,allowStatic:e.PHYSFORGE_CJK_ALLOW_STATIC_ONLY==='1'};
}
function listFiles(dir,c){
  return fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(dir,e.name);
    assert.ok(e.isFile()||e.isDirectory(),'unexpected dist entry (regular files only)');
    return e.isDirectory()?listFiles(f,c):(f===c.provenance||f===c.canonical)?[]:
      [[path.relative(c.dist,f).split(path.sep).join('/'),digest(fs.readFileSync(f))]];
  });
}
function fontMeta(bytes,cfg){
  assert.equal(bytes.subarray(0,4).toString('ascii'),'wOF2','approved asset is not a real WOFF2');
  const chars=witnesses(cfg);
  const py=[
    'import io,json,sys',
    'from fontTools.ttLib import TTFont',
    'f=TTFont(io.BytesIO(sys.stdin.buffer.read()))',
    'c=f.getBestCmap() or {}',
    'print(json.dumps({"names":sorted(set(n.toUnicode() for n in f["name"].names if n.nameID==6)),',
    '"glyphs":[ord(k) for k in sys.argv[1] if ord(k) in c and f.getGlyphID(c[ord(k)])>0],',
    '"cmap":[k for k,v in c.items() if f.getGlyphID(v)>0]}))'
  ].join('\n');
  let m;
  try{m=JSON.parse(execFileSync('python3',['-c',py,chars.join('')],{input:bytes,encoding:'utf8',timeout:9000,stdio:['pipe','pipe','pipe']}));}
  catch{throw new Blocked('Runner cannot inspect approved WOFF2 cmap/PostScript name; require Python fontTools and Brotli.');}
  assert.ok(m.names.length,'approved WOFF2 lacks a PostScript identity');
  assert.deepEqual(chars.filter(c=>!m.glyphs.includes(c.codePointAt(0))).map(code),[],'approved bytes lack selected glyphs');
  if(cfg.classroomCopy){
    assert.equal(m.cmap.length,146,'refined operator asset has an unexpected coverage set');
    assert.ok(m.cmap.every(cp=>authorGlyph(String.fromCodePoint(cp))),
      'expected a Han/punctuation-only web font; ASCII fallback must remain independent');
  }
  return {postScriptNames:m.names,codePoints:chars.map(code),cmapGlyphCount:m.cmap.length};
}
function staticProof(c){
  const raw=fs.readFileSync(c.provenance), p=JSON.parse(raw), entries=listFiles(c.dist,c), files=new Map(entries);
  assert.equal(p.source,c.product,'not the requested runtime source');
  assert.equal(p.indexSha256,files.get('index.html'),'index build hash');
  assert.equal(p.distSha256,digest(JSON.stringify(entries)),'complete dist content hash');
  if(process.env.PHYSFORGE_PRODUCT_DIST_SHA256)assert.equal(p.distSha256,process.env.PHYSFORGE_PRODUCT_DIST_SHA256);
  const read=name=>fs.readFileSync(path.join(c.dist,name),'utf8');
  const entry=/<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["']([^"']+\.js)["']/.exec(read('index.html'))?.[1];
  assert.ok(entry?.startsWith(c.base+'assets/')&&files.has(entry.slice(c.base.length)),'HTML JS does not mount under this base');
  const registered=/navigator\.serviceWorker\.register\(\s*['"]([^'"]+)['"]\s*,\s*\{\s*scope\s*:\s*['"]([^'"]+)['"]/.exec(read('registerSW.js'));
  assert.deepEqual(registered?.slice(1,3),[c.base+'sw.js',c.base],'built worker path or scope mismatch');
  const manifest=JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope,c.base);assert.equal(manifest.start_url,c.base);
  const list=/\bprecacheAndRoute\(\s*\[([\s\S]*?)\]\s*[,)]/.exec(read('sw.js'))?.[1];
  if(!list)throw new Blocked('Cannot mechanically read the generated Workbox precache list.');
  const urls=[...list.matchAll(/(?:^|[,{])\s*(?:url|["']url["'])\s*:\s*["']([^"']+)["']/g)]
    .map(m=>new URL(m[1],'http://127.0.0.1'+c.base).pathname);
  assert.ok(urls.includes(c.base+'index.html'),'worker cannot serve exact cached page');
  let font=null;
  if(c.present){
    if(!files.has(c.woff))throw new Blocked('Approved web font is not installed in this exact dist.');
    assert.equal(files.get(c.woff),c.sha,'approved WOFF2 asset byte hash');
    assert.ok(urls.includes(c.fontURLPath),'approved WOFF2 is missing from the generated worker precache');
    font={path:c.fontURLPath,sha256:c.sha,family:c.alias,...fontMeta(fs.readFileSync(path.join(c.dist,c.woff)),c)};
  }
  return {files,font,build:{...p,base:c.base,entry,provenanceSha256:digest(raw),
    workerSha256:files.get('sw.js'),precacheCount:urls.length}};
}
function fontconfig(c){
  if(!c.config||!path.isAbsolute(c.config)||!fs.existsSync(c.config))
    throw new Blocked('Require an existing absolute runner FONTCONFIG_FILE.');
  const list=g=>{
    const r=spawnSync('fc-list',['-f','%{family}\n',':charset='+g.codePointAt(0).toString(16)],{
      env:{...process.env,FONTCONFIG_FILE:c.config},encoding:'utf8',timeout:5000});
    if(r.status!==0||/fontconfig (?:error|warning)/i.test(r.stderr??''))throw new Blocked('Runner fontconfig could not prove its actual glyph inventory.');
    return [...new Set(r.stdout.split('\n').map(s=>s.trim()).filter(Boolean))];
  };
  const latin=list('A');
  if(!latin.length)throw new Blocked('Invalid control: runner has no ordinary Latin font.');
  const han=witnesses(c).filter(x=>HAN_CHAR.test(x));
  const mapped=han.filter(x=>list(x).length);
  if(mapped.length)throw new Blocked('Runner system already supplies representative Han glyphs: '+mapped.map(code).join(', '));
  return {checkedHan:han.map(code),systemHanMapped:0,latinFamilies:latin.length};
}
function originServer(c,pinned){
  const seen=[], denied=[];
  let released=false, wake;
  const delay=new Promise(resolve=>{wake=resolve;});
  const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
    '.css':'text/css; charset=utf-8','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.svg':'image/svg+xml',
    '.png':'image/png','.wasm':'application/wasm','.json':'application/json','.webmanifest':'application/manifest+json'};
  const s=http.createServer(async(req,res)=>{
    const raw=req.url??'';
    if(!raw.startsWith('/')||raw.startsWith('//')){
      denied.push('proxy-address');res.writeHead(403).end();return;
    }
    let url;
    try{url=decodeURIComponent(new URL(raw,'http://127.0.0.1').pathname);}
    catch{res.writeHead(400).end();return;}
    const hit={path:url,method:req.method,held:false,served:false};seen.push(hit);
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
    if(url==='/favicon.ico'){res.writeHead(204).end();return;}
    if(!url.startsWith(c.base)){res.writeHead(404).end();return;}
    const name=url===c.base?'index.html':url.slice(c.base.length);
    if(!pinned.files.has(name)){res.writeHead(404).end();return;}
    if(c.present&&url===c.fontURLPath&&!released){hit.held=true;await delay;}
    if(res.destroyed)return;
    const file=path.join(c.dist,name);
    hit.served=true;hit.sha256=pinned.files.get(name);
    res.writeHead(200,{'Content-Type':type[path.extname(name)]??'application/octet-stream','Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff','Content-Length':fs.statSync(file).size});
    if(req.method==='HEAD')res.end();else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  });
  s.on('connect',(_req,socket)=>{denied.push('CONNECT');socket.destroy();});
  const release=()=>{released=true;wake();};
  return {seen,denied,release,
    listen:()=>new Promise((resolve,reject)=>{s.once('error',reject);s.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+s.address().port));}),
    stop:async()=>{release();if(s.listening)await new Promise((resolve,reject)=>{
      s.close(e=>e?reject(e):resolve());s.closeAllConnections?.();
    });return !s.listening;}};
}

// No FontFace injection, readiness loading call, CSS change, or requested app repaint.
function observe({scenario,titleSelector}){
  const canvas=()=>document.querySelector('[data-testid="simulation-canvas"]');
  const faces=()=>Array.from(document.fonts,f=>({family:f.family,status:f.status,weight:f.weight}));
  let latest=null, paint=null, seq=0;
  const events=[];
  for(const name of ['loading','loadingdone','loadingerror'])
    document.fonts.addEventListener(name,()=>{if(events.length<25)events.push({name,ms:performance.now(),faces:faces()});});
  const fill=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(...args){
    const out=fill.apply(this,args);
    if(this.canvas?.dataset.testid==='simulation-canvas'&&String(args[0]).startsWith('引擎状态：')){
      const m=this.getTransform();
      latest={canvas:this.canvas,seq:++seq,text:String(args[0]),font:this.font,ink:String(this.fillStyle),
        x:args[1]*m.a+m.e,y:args[2]*m.d+m.f,faces:faces(),ms:performance.now()};
    }
    return out;
  };
  const read=c=>c?.dataset.b4Rendered&&c?.dataset.b4Viewport?
    {state:JSON.parse(c.dataset.b4Rendered),view:JSON.parse(c.dataset.b4Viewport)}:null;
  new MutationObserver(changes=>{
    const c=canvas();
    if(c&&latest?.canvas===c&&changes.some(m=>m.target===c)){
      const v=read(c);
      if(v?.state.scenario===scenario){
        const {canvas:ignored,...draw}=latest;
        paint={...v,draw};
      }
    }
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-b4-rendered']});
  function peek(){
    const c=canvas(), v=read(c), title=document.querySelector(titleSelector);
    if(!v||!paint||!title||latest?.canvas!==c)return null;
    return {...v,paintState:paint.state,paintView:paint.view,draw:paint.draw,
      backing:[c.width,c.height],viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
      fullscreen:!!document.querySelector('[data-testid="btn-exit-fullscreen-speech"]'),
      title:title.textContent?.trim(),titleFits:title.scrollWidth<=title.clientWidth+2,events:events.slice()};
  }
  async function snapshot(includeCanvasRect=false){
    const info=peek(), c=canvas();
    if(!info)return null;
    const r=includeCanvasRect?c.getBoundingClientRect():null;
    const canvasRect=r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;
    const png=c.toDataURL('image/png').split(',')[1];
    const raw=c.getContext('2d').getImageData(0,0,565,61).data;
    const b=await crypto.subtle.digest('SHA-256',raw);
    return {info,png,statusHash:Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join(''),
      nativeStatusCrop:[0,0,565,61],...(canvasRect?{canvasRect}:{})};
  }
  function css(alias){
    const seen=new Set(), out=[];
    function sheet(s){
      if(!s||seen.has(s))return;seen.add(s);
      function rules(rr){
        for(const r of Array.from(rr??[])){
          if(r.type===CSSRule.FONT_FACE_RULE&&r.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g,'').toLowerCase()===alias.toLowerCase()){
            const src=r.style.getPropertyValue('src');
            out.push({hasLocal:/\blocal\(/i.test(src),urls:[...src.matchAll(/url\((["']?)(.*?)\1\)/gi)]
              .map(m=>new URL(m[2],s.href??location.href).href)});
          }else if(r.styleSheet)sheet(r.styleSheet);
          else if(r.cssRules)rules(r.cssRules);
        }
      }
      try{rules(s.cssRules);}catch{/* Selected actual DOM + web byte identity still required. */}
    }
    for(const s of document.styleSheets)sheet(s);
    return out;
  }
  window.__pfB4Cjk={peek,snapshot,css};
}

async function chromiumRunner(c,origin,profiles){
  let chromium;
  try{({chromium}=await import('playwright'));}
  catch{throw new Blocked('Playwright missing in this runner.');}
  const configured=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  const common={headless:true,viewport:{width:VIEW[0],height:VIEW[1]},deviceScaleFactor:1,locale:'zh-CN',
    env:{...process.env,FONTCONFIG_FILE:c.config},
    args:['--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps',
      '--proxy-server='+origin,'--proxy-bypass-list=127.0.0.1']};
  const launch=(profile,spec,opts)=>chromium.launchPersistentContext(profile,{...common,...spec,...opts});
  for(const spec of [...(configured?[{executablePath:configured}]:[]),{channel:'chrome'},{}]){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pf-cjk-cold-'));profiles.push(dir);
    try{return {cold:await launch(dir,spec,{serviceWorkers:'block'}),next:(p,o)=>launch(p,spec,o)};}
    catch{/* Try an actual available runner Chromium. */}
  }
  throw new Blocked('No usable managed runner Chromium.');
}
async function prepare(ctx,origin,c,phase,offline=false){
  const page=ctx.pages()[0]??await ctx.newPage(), cdp=await ctx.newCDPSession(page);
  phase.outside=[];phase.errors=[];phase.responses=[];
  ctx.on('request',r=>{
    const u=new URL(r.url());
    if(['https:','http:'].includes(u.protocol)&&u.origin!==origin)phase.outside.push(u.origin+u.pathname);
  });
  page.on('pageerror',e=>phase.errors.push(String(e.message)));
  await page.addInitScript(observe,{scenario:SCENARIO,titleSelector:TITLE});
  page.setDefaultTimeout(WAIT);
  await cdp.send('DOM.enable');await cdp.send('CSS.enable');await cdp.send('Network.enable');
  if(offline){
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    // The fresh persistent Chrome process did serve the Worker document on run
    // 47227616441 after the origin stopped, but the context-wide flag did not
    // reach this document's target (navigator.onLine stayed true). Set the
    // target's network state as well, while preserving the independent
    // origin-stop and CDP Worker-response requirements.
    await cdp.send('Network.emulateNetworkConditions',{
      offline:true,latency:0,downloadThroughput:0,uploadThroughput:0,connectionType:'none',
    });
    phase.targetOfflineEmulation=true;
  }
  phase.browser=await cdp.send('Browser.getVersion');
  cdp.on('Network.responseReceived',({type,response:r})=>{
    const u=new URL(r.url);
    if(u.origin===origin&&(type==='Document'||u.pathname===c.fontURLPath))
      phase.responses.push({type,path:u.pathname,status:r.status,worker:!!r.fromServiceWorker,disk:!!r.fromDiskCache});
  });
  ctx.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin===origin&&u.pathname===c.fontURLPath)
      phase.responses.push({type:'font-response',path:u.pathname,status:r.status(),worker:r.fromServiceWorker()});
  });
  return {page,cdp};
}
async function openCase(page,origin,c,beforeFullscreen){
  const r=await page.goto(origin+c.base+'?model='+MODEL,{waitUntil:'domcontentloaded'});
  assert.ok(r?.ok(),'mounted runtime did not navigate');
  await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,MODEL);
  const picker=page.getByTestId('preset-select');
  await picker.selectOption(PRESET);
  assert.equal(await picker.inputValue(),PRESET);
  if(beforeFullscreen)await beforeFullscreen();
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.waitForFunction(s=>{
    const m=window.__pfB4Cjk.peek();return m?.fullscreen&&m.state.scenario===s&&m.state.t===0&&m.paintState.t===0;
  },SCENARIO);
  return r.fromServiceWorker();
}
async function platform(cdp){
  const {root}=await cdp.send('DOM.getDocument',{depth:1});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:TITLE});
  if(!nodeId)throw new Blocked('Actual fullscreen Han text DOM node unavailable.');
  try{
    const r=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
    return r.fonts.map(({familyName,postScriptName,glyphCount,isCustomFont})=>({familyName,postScriptName,glyphCount,isCustomFont}));
  }catch{throw new Blocked('CDP cannot attest the actual subtitle glyph users.');}
}
const ownedCount=(dom,font)=>dom.filter(f=>f.isCustomFont&&font.postScriptNames.map(norm).includes(norm(f.postScriptName)))
  .reduce((n,f)=>n+f.glyphCount,0);
async function fontsForRenderedNode(cdp,nodeId){
  const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId});
  return fonts.map(({familyName,postScriptName,glyphCount,isCustomFont})=>({familyName,postScriptName,glyphCount,isCustomFont}));
}
async function platformOperator(cdp,spec,font,expected){
  const {root}=await cdp.send('DOM.getDocument',{depth:1,pierce:true});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:spec.selector});
  if(!nodeId)throw new Blocked('Actual DOM node missing for '+spec.key);
  if(spec.select){
    // A native closed picker may shape its selected text in UA shadow DOM,
    // rather than through the option nodes in the author DOM.
    try{
      const {node}=await cdp.send('DOM.describeNode',{nodeId,depth:8,pierce:true});
      const candidates=[];
      const find=n=>{
        if(n.nodeType===3)return n.nodeValue??'';
        const value=(n.children??[]).map(find).join('');
        if(n.nodeType===1&&layoutText(value)===spec.text&&n.backendNodeId)candidates.push(n.backendNodeId);
        return value;
      };
      for(const r of node.shadowRoots??[])if(r.shadowRootType==='user-agent')find(r);
      for(const id of [...new Set(candidates)]){
        const {nodeIds}=await cdp.send('DOM.pushNodesByBackendIdsToFrontend',{backendNodeIds:[id]});
        if(!nodeIds[0])continue;
        const fonts=await fontsForRenderedNode(cdp,nodeIds[0]);
        if(ownedCount(fonts,font)===expected)return {fonts,source:'UA-shadow-selected-text'};
      }
    }catch{/* The same actual native host can still attest its shaped selection. */}
  }
  let fonts;
  try{fonts=await fontsForRenderedNode(cdp,nodeId);}
  catch{throw new Blocked('Actual rendered font attribution unavailable for '+spec.key);}
  if(ownedCount(fonts,font)!==expected){
    throw new Blocked('Actual '+spec.key+' lacks complete approved glyph attribution ('+ownedCount(fonts,font)+'/'+expected+').');
  }
  return {fonts,source:spec.select?'native-select-host':'rendered-DOM'};
}
async function operatorTypography(page,cdp,c,font,specs){
  const out=[];
  for(const spec of specs){
    const observed=await page.evaluate(({selector,select})=>{
      const n=document.querySelector(selector);if(!n)return null;
      const r=n.getBoundingClientRect(), style=getComputedStyle(n);
      const choice=select&&n instanceof HTMLSelectElement?n.selectedOptions[0]:null;
      return {copy:choice?.textContent??n.textContent,selectedValue:choice?.value??null,
        rect:{x:r.x,y:r.y,width:r.width,height:r.height},viewport:[innerWidth,innerHeight],
        family:style.fontFamily,visible:style.display!=='none'&&style.visibility==='visible',
        scrollWidth:n.scrollWidth,clientWidth:n.clientWidth};
    },spec);
    assert.ok(observed?.visible,'actual scoped text is not visible: '+spec.key);
    assert.equal(layoutText(observed.copy),spec.text,'unexpected authored visible text: '+spec.key);
    if(spec.select)assert.equal(observed.selectedValue,PRESET);
    assert.deepEqual(observed.viewport,VIEW);
    const {rect}=observed;
    assert.ok(rect.width>0&&rect.height>0&&rect.x>=-1&&rect.y>=-1&&
      rect.x+rect.width<=VIEW[0]+1&&rect.y+rect.height<=VIEW[1]+1,'text box outside actual viewport: '+spec.key);
    if(spec.fit)assert.ok(observed.scrollWidth<=observed.clientWidth+2,'authored B4 headline clips');
    assert.equal(norm(observed.family.split(',')[0]),norm(c.alias),'wrong live family for '+spec.key);
    const requested=[...spec.text].filter(authorGlyph).length;
    assert.ok(requested>0);
    const rendered=await platformOperator(cdp,spec,font,requested);
    // FontTools separately proves the exact asset has none of the ASCII
    // codepoints; noncustom glyphs such as (B4) are permitted here.
    assert.equal(ownedCount(rendered.fonts,font),requested);
    out.push({key:spec.key,text:spec.text,selectedValue:observed.selectedValue,rect,
      source:rendered.source,requiredGlyphs:requested,approvedGlyphs:requested,fonts:rendered.fonts});
  }
  return out;
}
async function actualCanvasState(page){
  return page.evaluate(()=>{
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    return canvas?.dataset.b4Rendered?JSON.parse(canvas.dataset.b4Rendered):null;
  });
}
async function captureOperatorPage(page,cdp,c,font,specs,name){
  const before=await actualCanvasState(page);
  assert.ok(before?.scenario===SCENARIO&&before.t===0,'operator page did not preserve the paused Atwood state');
  const typography=await operatorTypography(page,cdp,c,font,specs);
  const screen=await page.screenshot();
  assert.deepEqual(await actualCanvasState(page),before,'operator-page capture changed the actual painted state');
  return {name,typography,state:before,page:savePng(name+'-page',screen,VIEW)};
}
const canvasFamilies=font=>(/(?:^|\s)\d+(?:\.\d+)?px(?:\/[\d.]+(?:px)?)?\s+(.+)$/.exec(font)?.[1]??'').split(',').map(norm);
function requireSample(v){
  assert.ok(v?.fullscreen&&v.draw);
  assert.equal(v.title,DOM_TEXT);assert.equal(v.titleFits,true);
  assert.equal(v.state.scenario,SCENARIO);assert.equal(v.state.t,0);
  assert.deepEqual(v.state,v.paintState);assert.deepEqual(v.view,v.paintView);
  assert.deepEqual(v.viewport,VIEW);assert.equal(v.dpr,1);
  assert.ok(v.backing[0]>=565&&v.backing[1]>=61&&v.draw.x>=0&&v.draw.x<80&&v.draw.y>0&&v.draw.y<61,
    'actual status is outside the captured native caption region');
  assert.ok([...STATUS_TEXT].every(g=>v.draw.text.includes(g)),'selected live B4 Han status differs');
}
function baseline(v,dom){
  requireSample(v);
  assert.ok(dom.reduce((n,f)=>n+f.glyphCount,0)>=Array.from(DOM_TEXT).length,'actual negative subtitle glyph usage not measured');
  assert.ok(dom.every(f=>!f.isCustomFont),'negative control used a custom DOM face; verdict mismatch');
  const stack=canvasFamilies(v.draw.font);
  assert.ok(stack.includes('system-ui')||stack.includes('sans-serif'),'negative Canvas did not use generic system fallback');
  assert.ok(!v.draw.faces.some(f=>stack.includes(norm(f.family))),'negative Canvas stack intersects a registered web face');
}
function positive(v,dom,c,pinned,css,origin){
  requireSample(v);
  assert.ok(css.length&&css.every(k=>!k.hasLocal&&k.urls.length===1&&k.urls[0]===origin+c.fontURLPath),
    'live CSS alias does not exclusively bind to the approved same-origin WOFF2');
  assert.ok(ownedCount(dom,pinned.font)>=Array.from(DOM_TEXT).length,'actual DOM Han run did not use approved custom glyphs');
  assert.equal(canvasFamilies(v.draw.font)[0],norm(c.alias),'actual Canvas shorthand does not prioritize the approved face');
  assert.ok(v.draw.faces.some(f=>norm(f.family)===norm(c.alias)&&f.status==='loaded'),
    'Canvas did not paint after the approved face was loaded');
}
function savePng(name,bytes,dimensions){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dimensions);
  const file=name+'.png';
  fs.writeFileSync(path.join(OUT,file),bytes);
  return {file,bytes:bytes.length,sha256:digest(bytes),dimensions};
}
async function captureHeldFallbackPage(cdp,info,canvasRect){
  // Playwright screenshots wait for document.fonts.ready. That would deadlock
  // this intentionally withheld response. Take the real compositor viewport
  // directly without a resize, crop, font injection, or early font release.
  const {cssVisualViewport:v}=await cdp.send('Page.getLayoutMetrics');
  assert.ok(v&&[v.clientWidth,v.clientHeight,v.offsetX,v.offsetY,v.pageX,v.pageY,v.scale].every(Number.isFinite),
    'Cannot attest the actual CDP viewport for the withheld-font capture');
  const [w,h]=info.viewport;
  assert.deepEqual([v.clientWidth,v.clientHeight],[w,h]);
  assert.equal(v.scale,1);assert.equal(info.dpr,1);
  assert.ok(Math.abs(v.offsetX)<.01&&Math.abs(v.offsetY)<.01,'unexpected visual viewport offset');
  assert.ok(canvasRect&&[canvasRect.x,canvasRect.y,canvasRect.width,canvasRect.height].every(Number.isFinite)&&
    canvasRect.width>0&&canvasRect.height>0&&canvasRect.x>=-.5&&canvasRect.y>=-.5&&
    canvasRect.x+canvasRect.width<=w+.5&&canvasRect.y+canvasRect.height<=h+.5,
    'the measured B4 Canvas does not fit in the native viewport');
  const {data}=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  assert.ok(typeof data==='string'&&data.length>0,'no original PNG from the CDP viewport');
  return {screen:Buffer.from(data,'base64'),
    provenance:{method:'CDP.Page.captureScreenshot',cssViewport:[w,h],cssPageOrigin:[v.pageX,v.pageY],
      actualCanvasRect:canvasRect,canvasBacking:info.backing}};
}
async function sample(page,cdp,phase,name,heldBeforeFont=false,attestOperators){
  for(let attempt=0;attempt<3;attempt++){
    const a=await page.evaluate(held=>window.__pfB4Cjk.snapshot(held),heldBeforeFont);
    assert.ok(a?.png);requireSample(a.info);
    const dom=await platform(cdp);
    const operators=attestOperators?await attestOperators():null;
    const held=heldBeforeFont?await captureHeldFallbackPage(cdp,a.info,a.canvasRect):null;
    const screen=held?held.screen:await page.screenshot();
    const b=await page.evaluate(()=>window.__pfB4Cjk.peek());
    if(a.info.draw.seq!==b?.draw.seq)continue;
    assert.deepEqual(a.info.state,b.state);assert.deepEqual(a.info.view,b.view);
    if(held){
      assert.deepEqual(a.info.viewport,b.viewport);
      assert.deepEqual(a.info.backing,b.backing);
    }
    const result={name,dom,info:a.info,statusHash:a.statusHash,nativeStatusCrop:a.nativeStatusCrop,
      ...(held?{heldPageCapture:held.provenance}:{}),...(operators?{operators}:{}),
      page:savePng(name+'-page',screen,VIEW),canvas:savePng(name+'-canvas',Buffer.from(a.png,'base64'),a.info.backing)};
    (phase.originals??=[]).push(result);
    return result;
  }
  throw new Blocked('Could not bind a stable actual Canvas epoch to its paired screenshot.');
}
async function ready(page,cdp,c,font,after=-1){
  try{
    await page.waitForFunction(({alias,n})=>{
      const p=window.__pfB4Cjk.peek();
      return p?.draw.seq>n&&p.draw.faces.some(f=>f.family.replace(/^["']|["']$/g,'').toLowerCase()===alias.toLowerCase()&&f.status==='loaded');
    },{alias:c.alias,n:after},{timeout:9000});
  }catch{throw new Blocked('Approved face was not seen in a fresh actual paused Canvas repaint; readiness not qualified.');}
  for(let i=0;i<26;i++){
    if(ownedCount(await platform(cdp),font)>=Array.from(DOM_TEXT).length)return;
    await page.waitForTimeout(150);
  }
  throw new Blocked('CDP did not observe the approved DOM Han glyphs after the genuine response.');
}
async function worker(page,origin,c){
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:55000});
  const p=await page.evaluate(async()=>{
    const reg=await navigator.serviceWorker.ready;
    return {scope:reg.scope,active:reg.active?.scriptURL,controller:navigator.serviceWorker.controller?.scriptURL,online:navigator.onLine};
  });
  assert.equal(p.scope,origin+c.base);assert.equal(p.active,origin+c.base+'sw.js');assert.equal(p.controller,p.active);
  return p;
}
async function cacheProof(page,url,expected){
  const found=await page.evaluate(async url=>{
    const target=new URL(url), hits=[];
    for(const name of await caches.keys()){
      const cache=await caches.open(name);
      for(const key of await cache.keys()){
        const u=new URL(key.url);
        if(u.origin!==target.origin||u.pathname!==target.pathname||[...u.searchParams.keys()].some(k=>k!=='__WB_REVISION__'))continue;
        const r=await cache.match(key);
        if(!r?.ok)continue;
        const bytes=await r.arrayBuffer(), sha=await crypto.subtle.digest('SHA-256',bytes);
        hits.push({cache:name,path:u.pathname,revisioned:u.searchParams.has('__WB_REVISION__'),bytes:bytes.byteLength,
          sha256:Array.from(new Uint8Array(sha),q=>q.toString(16).padStart(2,'0')).join('')});
      }
    }
    return hits;
  },url);
  assert.ok(found.length&&found.every(a=>a.sha256===expected),'approved WOFF2 absent/stale in actual Worker CacheStorage');
  return found;
}
function cleanPhase(p){assert.deepEqual(p.outside,[],'unapproved external application attempts');assert.deepEqual(p.errors,[],'uncaught browser errors');}

async function main(){
  fs.mkdirSync(OUT,{recursive:true});
  const report={status:'INCOMPLETE',strict:false,scope:'Only B4 web actual Han subtitle and paused Canvas caption',
    notes:['No fixture font injection','No font bytes copied','No standalone, hardware or whole-app claim'],phases:{},errors:[]};
  let cfg,pinned,host,origin,cold,warm,off;
  const dirs=[];
  try{
    cfg=flags();report.mode=cfg.mode;report.classroomCopy=cfg.classroomCopy;
    if(cfg.classroomCopy){
      report.scope='Refined B4 authored model headline, subtitle, sampled native preset and operator labels, and paused Canvas engine status only';
      report.notes.push('No all-model CJK, native OS picker popup, arbitrary lesson text, standalone, or hardware claim.');
    }
    pinned=staticProof(cfg);report.product=pinned.build;report.approvedFont=pinned.font;
    report.systemProfile=fontconfig(cfg);
    host=originServer(cfg,pinned);origin=await host.listen();report.exactScope=origin+cfg.base;
    let runner;
    try{runner=await chromiumRunner(cfg,origin,dirs);}
    catch(e){if(cfg.allowStatic){report.status='STATIC_PREFLIGHT_BROWSER_NOT_RUN';report.errors.push(String(e.message));process.exitCode=2;return;}throw e;}
    cold=runner.cold;
    const c=report.phases.cold={workerBlockedForColdTypography:true};
    const cp=await prepare(cold,origin,cfg,c);
    if(cfg.present){
      try{await openCase(cp.page,origin,cfg);}
      catch{host.release();throw new Blocked('No observable paused pre-font scene with genuinely delayed WOFF2; repaint readiness not proved.');}
      const withheld=()=>host.seen.some(r=>r.path===cfg.fontURLPath&&r.method==='GET'&&r.held&&!r.served)&&
        !host.seen.some(r=>r.path===cfg.fontURLPath&&r.served);
      for(let tries=0;!withheld()&&tries<40;tries++)await new Promise(resolve=>setTimeout(resolve,50));
      assert.ok(withheld(),'actual app did not request and hold the approved font before fallback capture');
      const before=await sample(cp.page,cp.cdp,c,'cold-paused-before-woff2',true);
      assert.ok(before.dom.every(f=>!f.isCustomFont),'pre-release glyphs were already custom');
      assert.ok(!before.info.draw.faces.some(f=>norm(f.family)===norm(cfg.alias)&&f.status==='loaded'));
      assert.ok(withheld(),'approved font response was not withheld during native fallback capture');
      c.heldThroughFallbackCapture=true;
      host.release();
      await ready(cp.page,cp.cdp,cfg,pinned.font,before.info.draw.seq);
      const after=await sample(cp.page,cp.cdp,c,'cold-paused-auto-repaint-with-woff2',false,
        cfg.classroomCopy?()=>operatorTypography(cp.page,cp.cdp,cfg,pinned.font,STAGE_OPERATORS):null);
      const css=await cp.page.evaluate(f=>window.__pfB4Cjk.css(f),cfg.alias);
      c.css=css;
      positive(after.info,after.dom,cfg,pinned,css,origin);
      assert.deepEqual(after.info.state,before.info.state,'font load modified paused physics');
      assert.deepEqual(after.info.view,before.info.view,'font load modified camera');
      assert.notEqual(before.statusHash,after.statusHash,'actual native status pixels did not repaint across font readiness');
      assert.ok(host.seen.some(r=>r.path===cfg.fontURLPath&&r.held&&r.served&&r.sha256===cfg.sha));
      c.repaint={beforeSeq:before.info.draw.seq,afterSeq:after.info.draw.seq,sameState:true,sameCamera:true,productOwned:true};
    }else{
      await openCase(cp.page,origin,cfg);
      const b=await sample(cp.page,cp.cdp,c,'cold-actual-fallback-negative');
      baseline(b.info,b.dom);
    }
    cleanPhase(c);await cold.close();cold=null;
    // Real CacheStorage seed in a separate persistent profile with workers allowed.
    const persistent=fs.mkdtempSync(path.join(os.tmpdir(),'pf-cjk-cache-'));dirs.push(persistent);
    const w=report.phases.warm={};
    warm=await runner.next(persistent,{serviceWorkers:'allow'});
    const wp=await prepare(warm,origin,cfg,w);
    await openCase(wp.page,origin,cfg);
    w.worker=await worker(wp.page,origin,cfg);assert.equal(w.worker.online,true);
    if(cfg.present){
      await ready(wp.page,wp.cdp,cfg,pinned.font);
      const info=await wp.page.evaluate(()=>window.__pfB4Cjk.peek()), dom=await platform(wp.cdp);
      positive(info,dom,cfg,pinned,await wp.page.evaluate(f=>window.__pfB4Cjk.css(f),cfg.alias),origin);
      w.cache=await cacheProof(wp.page,origin+cfg.fontURLPath,cfg.sha);
    }
    cleanPhase(w);await warm.close();warm=null;
    assert.equal(await host.stop(),true,'origin remained connected');
    const count=host.seen.length;
    let disconnected=false;
    try{await fetch(origin+cfg.base,{signal:AbortSignal.timeout(1500)});}catch{disconnected=true;}
    assert.equal(disconnected,true,'exact same-origin server remains reachable');
    const o=report.phases.cachedOffline={freshChromiumProcess:true,originStopped:true,httpCacheDisabled:true};
    off=await runner.next(persistent,{serviceWorkers:'allow',offline:true});
    await off.setOffline(true);
    const op=await prepare(off,origin,cfg,o,true);
    const studio=cfg.classroomCopy?async()=>{
      await op.page.waitForFunction(({family,scenario})=>{
        const c=document.querySelector('[data-testid="simulation-canvas"]');
        const frame=c?.dataset.b4Rendered?JSON.parse(c.dataset.b4Rendered):null;
        return frame?.scenario===scenario&&frame.t===0&&Array.from(document.fonts).some(
          x=>x.family.replace(/^['"]|['"]$/g,'').toLowerCase()===family&&x.status==='loaded');
      },{family:norm(cfg.alias),scenario:SCENARIO});
      o.operatorPages=[await captureOperatorPage(op.page,op.cdp,cfg,pinned.font,
        [PICKER_LABEL,SELECTED_PRESET,ENTER_STAGE],'offline-native-preset-picker')];
    }:null;
    assert.equal(await openCase(op.page,origin,cfg,studio),true,'actual offline document did not come from Worker');
    o.worker=await worker(op.page,origin,cfg);assert.equal(o.worker.online,false,'cached document target did not receive offline network state');
    if(cfg.present)await ready(op.page,op.cdp,cfg,pinned.font);
    const a=await sample(op.page,op.cdp,o,
      cfg.present?'offline-approved-font-real-dom-canvas':'offline-actual-fallback-negative',false,
      cfg.classroomCopy?()=>operatorTypography(op.page,op.cdp,cfg,pinned.font,STAGE_OPERATORS):null);
    if(cfg.present){
      positive(a.info,a.dom,cfg,pinned,await op.page.evaluate(f=>window.__pfB4Cjk.css(f),cfg.alias),origin);
      o.cache=await cacheProof(op.page,origin+cfg.fontURLPath,cfg.sha);
      const response=o.responses.find(x=>x.path===cfg.fontURLPath&&x.worker&&x.status===200);
      if(!response)throw new Blocked('Offline browser did not attest an actual Worker-supplied request for the approved WOFF2.');
      o.actualFontResponse=response;
      if(cfg.classroomCopy){
        assert.deepEqual(o.operatorPages[0].state,a.info.state,'native selector and projected state are not the same preset');
        await op.page.locator('[data-testid="fullscreen-controls"] > [data-testid="btn-stage-blackout"]').click();
        await op.page.locator(BLACKOUT_RETURN.selector).waitFor({state:'visible'});
        const black=await captureOperatorPage(op.page,op.cdp,cfg,pinned.font,[BLACKOUT_RETURN],'offline-native-unblackout');
        assert.deepEqual(black.state,a.info.state,'blackout modified the painted physical state');
        o.operatorPages.push(black);
        await op.page.locator(BLACKOUT_RETURN.selector).click();
        await op.page.locator('[data-testid="story-blackout"]').waitFor({state:'hidden'});
        assert.deepEqual(await actualCanvasState(op.page),a.info.state,'blackout recovery modified the painted physical state');
        assert.equal(await op.page.evaluate(()=>navigator.onLine),false,'operator proof must remain offline');
      }
    }else baseline(a.info,a.dom);
    cleanPhase(o);
    assert.equal(host.seen.length,count,'origin received traffic after shutdown');
    o.originRequestDelta=host.seen.length-count;
    report.status=cfg.classroomCopy?'REFINED_B4_OPERATOR_WOFF2_AND_CACHED_OFFLINE_SCOPE_PASS':
      cfg.present?'PRODUCT_WOFF2_DOM_CANVAS_AND_CACHED_OFFLINE_SCOPE_PASS':'EXPECTED_MISSING_BASELINE_CONFIRMED_NOT_PRODUCT_PASS';
  }catch(e){
    report.status=e instanceof Blocked?'BLOCKED_NOT_COUNTABLE':'FAILED_EXPECTATION_NOT_COUNTABLE';
    report.errors.push(String(e.message??e));process.exitCode=e instanceof Blocked?2:1;
  }finally{
    host?.release();
    await Promise.allSettled([cold?.close(),warm?.close(),off?.close()]);
    if(host){
      await host.stop().catch(()=>{});
      report.fontTransport=host.seen.filter(r=>r.path===cfg.fontURLPath);
      report.diagnosticBrowserProxyDenials=host.denied.length;
    }
    for(const dir of dirs)fs.rmSync(dir,{recursive:true,force:true});
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify({status:report.status,mode:report.mode,product:report.product?.source,base:cfg?.base,errors:report.errors}));
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
