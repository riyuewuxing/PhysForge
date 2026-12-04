import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync, inflateSync } from 'node:zlib';

const PRODUCT='1ac363f67553660b1d00c11501efa8c9c31504e8';
const MODEL='builder-mechanics-lab', HTML=MODEL+'.html', LIMIT=2_500_000;
const APP='apps/singlefile-exporter/', STEM=APP+'typography/b4-standalone-han';
const FONT_SHA='024eb7bcd76defd729b702e69e1bc0d390404272a9f8fb40193803f44853f98c';
const NOTICE_SHA='6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2';
const MANIFEST_SHA='cc467a94451800dc0eda087e5e4f76df3a944ae663a75871cd63449036cfad27';
const WEB_SHA='28f83810e55c3bf35034e991c3c208dd63f1117413bcd29ea2502962e3f78f1e';
const FAMILY='PhysForge B4 Standalone Han', PS='PhysForgeB4StandaloneHan-Regular';
const PACK_PASS='PACKAGING_SCOPED_STANDALONE_HAN_PASS', FILE_PASS='STANDALONE_B4_SUBJECT_HAN_FILE_URL_SCOPE_PASS';
const BASELINE={run:47249917516,artifact:15799015671,product:'30c9749f16ad31dea6c6a4f8c9d11bdc7a2480ad',
  htmlSha:'f37cb29630dd3f0b9877c4a97d6e214d2487f264aaed34755d71032413991e36',
  reportSha:'07d139851274ef200d72f5ca8d466a23b02559fbef2b98cfff85ad7508ee2c75',
  archiveSha:'a71e4996d5d0492d20da12cfba228070a6ff7d72c9bb7fed10ec407ee14338ba'};
const OLD_MATH=[["00b26ac825e2095056396e0553b8ac26d3f8ad158c3826e28b4c45b385c4714a",12028],["036d4e95149b69ff9bcc0cd55771efeb25ffa3947293e69acd78d5ac328c684b",9644],["0cdd387c9590a1a9f9794560022dbb59654a7d86f187aa0c81495ad42d3a7308",28076],["0f60d1b897938ec918c8ce073092411baf9438f6739465693ff18b0f9d20b021",25324],["51814d270d06ff0255dba0799994fa4d8c84d11f09951d47595f4abb1f3602dc",11316],["5d53e70ad607c2352162dec9e0923fb54ecdafaccbf604cd8dcf7d00facb989b",6908],["68e8c73ef42afd3ccec58bf0fba302cce448938e7fc020a5e31f8a952eee1342",10344],["6b47c40166b6dbe21a5dfca7718413f2147fd2399be1ba605d8ad39cedf25dfe",5468],["71d517d67827787cfabdf186914cc3358eda539e37931941f2b2fd4a21f68c0b",13568],["73d591271b1604960cb10bb90fee021670af7297017e0e98480b332d11f51995",3624],["74444efd593c005e3f4573b44524704c0af0a937fe911cca9e94068d0d140d3f",11348],["7af58c5ec8f132a2ddde9027c6d7814decce4d3b822a11192a42a20e2e973264",16440],["97479ca6cce906abc961ecac96faa5f9ca2e61b8e7670d475826bcdee9a7c267",16988],["99cd42a3c072d918f2f44984a807cf7aa16e13545fd0875fc07c6c65f99e715b",16780],["a4af7d414440a1c1790825cfb700cf9cf43b0f2c4b04f0ebc523011ad9853ec0",4928],["c2342cd8b869e01752a9321dc17213fc40d4d04c79688c1d43f2cf316abd7866",26272],["d04c54219f9eaec6d4d4fd42dfb28785975a4794d6b2fc71e566b9cd6db842dd",5208],["dc47344dbb6cb5b655c8460d561f4df5f501b90c804ad3c6cec65fe322351ab1",16400],["de7701e42cf1f4cf0b766c03fb27977207eee2f4fd5d76fa82188406da43ea4c",6912],["e99ae51144bf1232efcc1bfe5add36262c6866b0faab24fa75740e1b98577a62",12216]];
const GZIP_SHA='d44596ef5228c6c51d6d0812b7fb789d8acb819e3eb27a87af7e6ccb23ca359a';
const WASM_SHA='322b00649f412e75e047c79741b6b89e6323f6f81034d114a9e8ab872bae7435';
const ALPH='!#%()*+,-.0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~';
const PRIOR={
  run:'47261179853',artifact:'15806396636',workflow:'d8c7bf62cbe820598171e4d7bbcdeb0f6abc5be0',
  product:'9670d85e482e25fd611a20a83499e5c05eb2acb5',
  archiveSha256:'550e90af717af866f1fc8382abdf9605cfe7eb6eb59c5471de246decb49b9dec',
  archiveBytes:2346707, reportSha256:'d40e76b36c721c8d04c914c3f8733ab06a20db359ce77eb64e789f3340d01526',
  receiptSha256:'c7ee47ef9942fa459f775b4a3de94b84b3ed8cacc33779a917659d089c38597c',
  htmlSha256:'110a86cca40a211a0b2e289384ea4ea75c76701961fb0e664e2be3dfc32adbc4',
  htmlBytes:2486213, packageReportSha256:'57658008457d7a2d86aa5a40364dd4d39184fd9d31b5250d3d318f5a68fb3828',
};
const CURRENT_SOURCES={
  shell:{path:'apps/singlefile-exporter/src/SingleFileApp.tsx',sha256:'c81f5947f25dea672c7ef461d0a8ca65e73da0979cb533ed76d44ffc7d3a7834'},
  model:{path:'simulations/mech-free-sandbox/plugin.ts',sha256:'0928950d55c42dba767508a5c00c7721327ff20e43f24b9c6641b3be62d37ce5'},
};
const BOARD=[940,400], VIEW=[1280,720];
const SUBJECT_FONT='bold 13px "'+FAMILY+'", system-ui, sans-serif';
const SHELL='[data-testid="singlefile-shell"]', LIST='[data-testid="sf-preset-list"]';
const make=(name,speed,color,axis='ₓ')=>({text:name+' v'+axis+'='+speed+' m/s',color});
const BLUE='#38bdf8',PINK='#f472b6',GOLD='#fbbf24',GREEN='#4ade80';
const CASES=[
  {id:'elastic-equal-mass',scenario:'elastic-collision',e:1,rapier:true,measure:true,
    labels:[make('球1 (1.0kg)','2.60',BLUE),make('球2 (1.0kg)','0.00',PINK)]},
  {id:'inelastic-collision',scenario:'elastic-collision',e:0,rapier:true,measure:true,
    labels:[make('球1 (1.0kg)','2.60',BLUE),make('球2 (2.0kg)','0.00',PINK)]},
  {id:'incline-slide-impact',scenario:'incline-slide',rapier:true,measure:true,
    labels:[make('滑块 1','0.00',BLUE),make('滑块 2','0.00',GOLD)]},
  {id:'newtons-cradle-chain',scenario:'newtons-cradle',rapier:true,measure:true,
    labels:[make('球1','3.00',BLUE),make('球2','0.00',PINK),make('球3','0.00',GOLD),make('球4','0.00',GREEN)]},
  {id:'atwood-udwadia-analytical',scenario:'atwood-constrained',rapier:false,measure:false,
    labels:[make('m₁','0.00',BLUE,'ᵧ'),make('m₂','0.00',PINK,'ᵧ')]},
  {id:'ideal-spring-oscillator',scenario:'spring-oscillator',rapier:false,measure:true,
    labels:[make('弹簧振子','0.00',GREEN)]},
];
const OUTSIDE='Only authored t=0 subject identity and signed velocity labels. No sidebar headings, parameter/plot/formula labels, old control behaviors, other modes, hardware, or dynamics/sweeps.';
const sha=b=>createHash('sha256').update(b).digest('hex');
const normalize=x=>String(x??'').trim().replace(/\s+/g,' ');
const hex=c=>c.codePointAt(0).toString(16);
const file=r=>fs.readFileSync(r);
const json=r=>JSON.parse(file(r));
const emit=(dir,name,value)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(value,null,2)+'\n');

function context(){
  const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  assert.equal(source,PRODUCT);assert.equal(process.env.PHYSFORGE_PRODUCT_SHA,PRODUCT);
  execFileSync('git',['diff','--exit-code','HEAD','--']);
  assert.match(process.env.GITHUB_RUN_ID??'',/^\d+$/);
  assert.match(process.env.GITHUB_SHA??'',/^[0-9a-f]{40}$/);
  return {source,run:process.env.GITHUB_RUN_ID,workflowSource:process.env.GITHUB_SHA,
    verifierSha256:sha(file(fileURLToPath(import.meta.url)))};
}
function inputAssets(){
  const font=file(STEM+'.woff2'), notice=file(STEM+'.OFL.txt'), m=file(STEM+'.json');
  const web=file('apps/web/src/fonts/physforge-b4-classroom-han.woff2');
  assert.equal(sha(font),FONT_SHA);assert.equal(font.length,50256);assert.equal(font.subarray(0,4).toString(),'wOF2');
  assert.equal(sha(notice),NOTICE_SHA);assert.equal(notice.length,4301);
  assert.equal(sha(m),MANIFEST_SHA);assert.equal(sha(web),WEB_SHA);
  const inventory=JSON.parse(m);
  assert.deepEqual(inventory.sourceFiles,CURRENT_SOURCES);
  for(const source of Object.values(CURRENT_SOURCES))assert.equal(sha(file(source.path)),source.sha256);
  assert.equal(inventory.family,FAMILY);assert.equal(inventory.postScriptName,PS);assert.equal(inventory.tier,'core');
  assert.equal(inventory.cmapGlyphCount,158);assert.equal(inventory.rawMaxBytes,52_000);
  assert.equal(new Set(inventory.glyphs).size,158);assert.equal(inventory.woff2.sha256,FONT_SHA);
  return {font,notice,web,inventory,
    covered:new Set(inventory.glyphs.map(c=>Number.parseInt(c.slice(2),16)))};
}
function one(text,regex,label){
  const a=[...text.matchAll(regex)];
  assert.equal(a.length,1,'Expected exactly one '+label);
  return a[0];
}
function canonical64(s){
  const b=Buffer.from(s,'base64');
  assert.equal(b.toString('base64'),s);return b;
}
function extractGzip(html){
  const payload=one(html,/(["'])([^"']{1139105})\1/g,'actual B4 radix85 payload')[2];
  const out=Buffer.alloc(911281);const digits=new Map([...ALPH].map((c,i)=>[c,i]));let offset=0;
  for(let i=0;i<payload.length;i+=5){
    let n=0;
    for(const c of payload.slice(i,i+5)){
      const d=digits.get(c);assert.ok(d!==undefined,'invalid radix85 character');n=n*85+d;
    }
    assert.ok(n<=0xffffffff,'invalid radix85 group');
    const count=Math.min(4,out.length-offset);
    if(count<4)assert.equal(n%(2**(8*(4-count))),0,'noncanonical transport tail');
    for(let j=0;j<count;j++)out[offset++]=n>>>(24-j*8);
  }
  assert.equal(offset,out.length);assert.equal(sha(out),GZIP_SHA);
  const wasm=gunzipSync(out);
  assert.equal(wasm.subarray(0,8).toString('hex'),'0061736d01000000');
  assert.equal(wasm.length,2404467);assert.equal(sha(wasm),WASM_SHA);
  return {glyphIndependent:true,encodedBytes:payload.length,gzipBytes:out.length,gzipSha256:GZIP_SHA,
    wasmBytes:wasm.length,wasmSha256:WASM_SHA,samePriorCompressedBytes:true};
}
function packageInspection(bytes,a){
  assert.ok(bytes.length<LIMIT,'B4 raw standalone HTML must be <2,500,000 bytes');
  const html=bytes.toString('utf8');
  assert.ok(Buffer.from(html,'utf8').equals(bytes),'not canonical UTF-8');
  for(const s of [MODEL,'PhysForge 独立课堂教学切片','singlefile-shell','sf-canvas'])assert.ok(html.includes(s));
  for(const s of ['PhysForge B4 Classroom Han','PhysForgeB4ClassroomHan-Regular','physforge-b4-classroom-han','b4-classroom-han.css'])
    assert.ok(!html.toLowerCase().includes(s.toLowerCase()),'approved web-only name leaked into standalone');
  assert.ok(bytes.indexOf(a.web)<0&&!html.includes(a.web.toString('base64')),'approved web font bytes leaked');
  assert.equal(one(html,/<meta name="pf-b4-standalone-han-sha256" content="([^"]+)">/g,'standalone font marker')[1],FONT_SHA);
  assert.equal(one(html,/<meta name="pf-b4-standalone-han-ofl-sha256" content="([^"]+)">/g,'standalone OFL marker')[1],NOTICE_SHA);
  const receipt=one(html,/<template id="pf-b4-standalone-han-notice">([\s\S]*?)<\/template>/g,'whole inert OFL notice')[1];
  const text=one(receipt,/<pre id="pf-b4-standalone-han-ofl">([\s\S]*?)<\/pre>/g,'inert OFL text')[1]
    .replaceAll('&gt;','>').replaceAll('&lt;','<').replaceAll('&amp;','&');
  assert.ok(Buffer.from(text).equals(a.notice),'embedded OFL differs byte-for-byte from installed source');
  assert.ok(receipt.includes(a.inventory.upstream.commit),'attribution source is absent');
  const sheet=one(html,/<style id="pf-b4-standalone-han-style">([\s\S]*?)<\/style>/g,'standalone font stylesheet')[1];
  assert.ok(sheet.includes('[data-testid="singlefile-shell"][data-model-id="builder-mechanics-lab"]'));
  const embedded=one(sheet,/src:url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\) format\("woff2"\)/g,
    'standalone font payload');
  assert.ok(canonical64(embedded[1]).equals(a.font),'embedded standalone font does not round-trip exact bytes');
  const styles=[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(x=>x[1]);
  const faces=styles.flatMap(s=>[...s.matchAll(/@font-face\s*\{([^{}]+)\}/g)].map(x=>x[1]));
  assert.equal(faces.length,21);
  const math=[];
  for(const face of faces){
    if(/^font-family:"PhysForge B4 Standalone Han";/.test(face))continue;
    assert.match(face,/font-family:\s*["']?KaTeX_/);
    const payload=one(face,/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g,'KaTeX WOFF2 source')[1];
    assert.equal((face.match(/\burl\(/g)??[]).length,1,'unexpected KaTeX font fallback');
    const b=canonical64(payload);assert.equal(b.subarray(0,4).toString(),'wOF2');
    math.push([sha(b),b.length]);
  }
  assert.deepEqual(math.sort((a,b)=>a[0].localeCompare(b[0])),OLD_MATH);
  return {rawHtmlBytes:bytes.length,gzipHtmlBytes:gzipSync(bytes).length,htmlSha256:sha(bytes),
    exclusiveLimitBytes:LIMIT,maxAdditionalBytes:LIMIT-1-bytes.length,
    approvedEmbeddedFont:{sha256:FONT_SHA,bytes:a.font.length,family:FAMILY,postScript:PS,cmapGlyphs:158},
    exactInertOfl:{sha256:NOTICE_SHA,bytes:a.notice.length},webFontAbsent:true,
    exactlyUnchangedKaTeXFaces:20,priorEvidence:BASELINE,wasm:extractGzip(html)};
}
function exportOne(dir,r){
  const a=inputAssets(),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'pf-b4-han-exact-'));
  const target=path.join(tmp,HTML);
  try{
    const exporter=APP+'export.mjs';
    r.exporterSha256=sha(file(exporter));
    r.command=['node',exporter,'--model',MODEL,'--out','<fresh-temp>/'+HTML];
    const result=spawnSync(process.execPath,[exporter,'--model',MODEL,'--out',target],{
      encoding:'utf8',timeout:150_000,maxBuffer:2*1024*1024,
    });
    r.exportExitCode=result.status;
    fs.writeFileSync(path.join(dir,'export.log'),[result.stdout,result.stderr].filter(Boolean).join('\n').slice(-6000));
    assert.equal(result.status,0,'actual B4 exporter failed; see export.log');
    const raw=file(target);r.observed={bytes:raw.length,sha256:sha(raw)};
    Object.assign(r,packageInspection(raw,a));
    fs.copyFileSync(target,path.join(dir,HTML));r.original=HTML;r.status=PACK_PASS;
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}

function latinOnly(assets){
  const conf=process.env.FONTCONFIG_FILE;
  assert.ok(path.isAbsolute(conf??'')&&fs.existsSync(conf),'require the runner’s Latin-only FONTCONFIG_FILE');
  const list=spec=>{
    const r=spawnSync('fc-list',['-f','%{family}\n',...(spec?[spec]:[])],{encoding:'utf8',timeout:5000});
    assert.equal(r.status,0);assert.ok(!/fontconfig (?:error|warning)/i.test(r.stderr??''));
    return [...new Set(r.stdout.split('\n').map(x=>x.trim()).filter(Boolean))];
  };
  const families=list();
  assert.deepEqual(families,['DejaVu Sans']);
  const han=[...assets.covered].map(n=>String.fromCodePoint(n)).filter(c=>/\p{Script=Han}/u.test(c));
  const mapped=han.filter(c=>list(':charset='+hex(c)).length);
  assert.deepEqual(mapped,[],'runner unexpectedly maps an in-scope Han glyph to a system font');
  return {families,testedHan:han.map(c=>'U+'+hex(c).toUpperCase()),systemHanMapped:0};
}
async function denyNetwork(){
  const denied={http:0,connect:0};
  const server=http.createServer((_req,res)=>{denied.http++;res.writeHead(403).end();});
  server.on('connect',(_req,s)=>{denied.connect++;s.destroy();});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {denied,origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>{
    server.close(()=>resolve());server.closeAllConnections?.();
  })};
}
function observeSubjectPaint(){
  const labels=/ v[ₓᵧ]=[-0-9.]+ m\/s$/u;
  const isStage=ctx=>ctx.canvas?.dataset.testid==='sf-canvas';
  const shot=()=>document.querySelector('[data-testid="sf-canvas"]');
  const nativeFill=CanvasRenderingContext2D.prototype.fillText;
  const nativeMeasure=CanvasRenderingContext2D.prototype.measureText;
  const events=[], trace=[];
  let subjectDraws=[], nativeMetrics=[], recent=null, bound=null, serial=0;
  CanvasRenderingContext2D.prototype.measureText=function(text){
    const result=nativeMeasure.call(this,text);
    if(isStage(this)&&labels.test(String(text)))
      nativeMetrics.push({text:String(text),font:this.font,width:result.width,
        left:result.actualBoundingBoxLeft,right:result.actualBoundingBoxRight,
        ascent:result.actualBoundingBoxAscent,descent:result.actualBoundingBoxDescent});
    return result;
  };
  function footprint(ctx, text, x, y){
    // This post-paint metric observation goes directly to the native method and
    // is not recorded as a measureText performed by the product's placement.
    const m=nativeMeasure.call(ctx,text), d=ctx.getTransform();
    const map=(x,y)=>({x:d.a*x+d.c*y+d.e,y:d.b*x+d.d*y+d.f});
    const l=x-m.actualBoundingBoxLeft,r=x+m.actualBoundingBoxRight;
    const t=y-m.actualBoundingBoxAscent,b=y+m.actualBoundingBoxDescent;
    const corners=[map(l,t),map(r,t),map(l,b),map(r,b)];
    const X=corners.map(p=>p.x),Y=corners.map(p=>p.y);
    return {text:String(text),font:ctx.font,color:String(ctx.fillStyle),x,y,
      width:m.width,align:ctx.textAlign,baseline:ctx.textBaseline,
      ink:{x:Math.min(...X),y:Math.min(...Y),width:Math.max(...X)-Math.min(...X),
        height:Math.max(...Y)-Math.min(...Y)}};
  }
  CanvasRenderingContext2D.prototype.fillText=function(...args){
    const out=Reflect.apply(nativeFill,this,args);
    if(!isStage(this))return out;
    const [text,x,y,maxWidth]=args;
    if(labels.test(String(text)))subjectDraws.push({...footprint(this,text,x,y),limited:maxWidth!==undefined});
    else if(String(text).startsWith('引擎状态：')){
      recent={canvas:this.canvas,seq:++serial,bodyDraws:subjectDraws,bodyMeasurements:nativeMetrics,
        engineStatus:footprint(this,text,x,y),
        fonts:Array.from(document.fonts,f=>({family:f.family,status:f.status}))};
      subjectDraws=[];nativeMetrics=[];
    }
    return out;
  };
  new MutationObserver(records=>{
    const canvas=shot();
    if(!canvas||recent?.canvas!==canvas||bound?.seq===recent?.seq||!canvas.dataset.b4Rendered||
       !records.some(r=>r.target===canvas))return;
    const {canvas:_omit,...r}=recent;
    bound={...r,state:JSON.parse(canvas.dataset.b4Rendered)};
    if(trace.length<90)trace.push({seq:bound.seq,time:bound.state.t,scenario:bound.state.scenario,
      subjectFonts:bound.bodyDraws.map(d=>d.font),bodyDrawCount:bound.bodyDraws.length,
      rapierActive:bound.state.rapierActive});
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-b4-rendered']});
  for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{
    const button=e.target.closest?.('button[data-preset-id]');
    if(button&&events.length<80)events.push({type:e.type,trusted:e.isTrusted,id:button.dataset.presetId});
  },true);
  window.__pfStandaloneSubjectProof={
    inputs:()=>events.slice(), trace:()=>trace.slice(),
    peek:(includePng=false)=>{
      const c=shot();
      if(!bound||!c||recent?.canvas!==c||recent.seq!==bound.seq)return null;
      const cr=c.getBoundingClientRect();
      const selected=[...document.querySelectorAll('[data-testid="sf-preset-list"] button[data-preset-id]')]
        .filter(b=>b.style.borderColor==='var(--pf-accent)').map(b=>b.dataset.presetId);
      const box=document.querySelector('[data-testid="singlefile-shell"]');
      const restitution=document.querySelector('[data-testid="sf-param-restitution"]');
      const clock=document.querySelector('[data-testid="sf-summary-clock"]');
      const info={...bound,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,backing:[c.width,c.height],
        canvasRect:{x:cr.x,y:cr.y,width:cr.width,height:cr.height},protocol:location.protocol,
        shellModel:box?.dataset.modelId,selected,uiTime:Number(clock?.dataset.sampleTime),
        playText:document.querySelector('[data-testid="sf-play-pause"]')?.textContent?.trim(),
        restitution:restitution instanceof HTMLInputElement?restitution.valueAsNumber:null};
      return includePng?{...info,png:c.toDataURL('image/png')}:info;
    },
  };
}

function exactPrior(dir){
  const root=path.join(dir,'prior');
  const provenance=json(path.join(root,'archive-input.json'));
  assert.deepEqual(provenance,PRIOR);
  for(const [name,digest] of Object.entries({'file-url-cjk-report.json':PRIOR.reportSha256,
      'artifact-receipt.json':PRIOR.receiptSha256,'standalone-report.json':PRIOR.packageReportSha256,
      [HTML]:PRIOR.htmlSha256}))assert.equal(sha(file(path.join(root,name))),digest);
  const receipt=json(path.join(root,'artifact-receipt.json')), browser=json(path.join(root,'file-url-cjk-report.json'));
  const pack=json(path.join(root,'standalone-report.json'));
  assert.equal(receipt.browser.sha256,PRIOR.reportSha256);
  assert.equal(receipt.browserOutcome,'success');assert.equal(receipt.archiveOutcome,'success');
  assert.equal(receipt.newExport,false);
  assert.equal(browser.status,'STANDALONE_CORE_HAN_FILE_URL_SCOPE_PASS');
  assert.deepEqual([browser.source,browser.workflowSource,browser.run],[PRIOR.product,PRIOR.workflow,PRIOR.run]);
  assert.deepEqual(browser.holds,[]);
  assert.equal(browser.systemProfile.systemHanMapped,0);
  assert.deepEqual(browser.httpAttempts,[]);
  assert.deepEqual(browser.otherFileReads,[]);
  assert.equal(browser.cases.length,6);
  assert.equal(pack.status,PACK_PASS);
  assert.equal(pack.htmlSha256,PRIOR.htmlSha256);assert.equal(pack.rawHtmlBytes,PRIOR.htmlBytes);
  assert.equal(file(path.join(root,HTML)).length,PRIOR.htmlBytes);
  for(const c of browser.cases){
    assert.equal(c.paint.t,0);assert.equal(c.displayedClock,0);
    assert.equal(sha(file(path.join(root,c.canvas.file))),c.canvas.sha256);
    assert.deepEqual(c.canvas.dimensions,BOARD);
  }
  return {root,browser,pack};
}
function packagingComparison(dir,r){
  const {root,pack:prior}=exactPrior(dir), a=inputAssets(), checked=json(path.join(dir,'standalone-report.json'));
  const earlier=file(path.join(root,HTML)),current=file(path.join(dir,HTML));
  const before=packageInspection(earlier,a),after=packageInspection(current,a);
  assert.equal(sha(current),checked.htmlSha256);assert.equal(sha(earlier),prior.htmlSha256);
  for(const key of ['approvedEmbeddedFont','exactInertOfl','wasm','exactlyUnchangedKaTeXFaces','webFontAbsent'])
    assert.deepEqual(after[key],before[key]);
  r.package={file:HTML,sha256:sha(current),rawBytes:current.length,reportSha256:sha(file(path.join(dir,'standalone-report.json'))),
    exactPreviousPackApproval:PRIOR.packageReportSha256,
    assetComparison:'Same exact WOFF2, primary OFL, 20 KaTeX WOFF2 payloads and Rapier gzip/WASM; bytes reverified against pinned raw assets.',
    scope:'one new exact artifact; no re-export of old archived bytes',priorRawBytes:earlier.length,
    rawSizeDelta:current.length-earlier.length,positiveMaxAdditionalBytes:LIMIT-1-current.length};
  return r.package;
}
function savePng(dir,name,bytes,dims){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dims);
  fs.writeFileSync(path.join(dir,name),bytes);
  return {file:name,bytes:bytes.length,sha256:sha(bytes),dimensions:dims};
}
function boxInside(a,b,m=0){
  return a.width>0&&a.height>0&&a.x>=b.x+m&&a.y>=b.y+m&&
    a.x+a.width<=b.x+b.width-m&&a.y+a.height<=b.y+b.height-m;
}
function intersects(a,b){
  return !!(a&&b&&a.x+a.width>b.x&&b.x+b.width>a.x&&a.y+a.height>b.y&&b.y+b.height>a.y);
}
function matchesColor(color){
  assert.match(color,/^#[\da-f]{6}$/i);
  return [1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
}
function rgbAt(image,x,y){
  const i=(y*image.width+x)*image.channels;
  return [image.pixels[i],image.pixels[i+1],image.pixels[i+2]];
}
function colorPixels(image,ink,fg){
  const matte=[9,18,32]; // exact filled chalkboard backing in SingleFileApp
  const x0=Math.max(0,Math.floor(ink.x)-1),y0=Math.max(0,Math.floor(ink.y)-1);
  const x1=Math.min(image.width,Math.ceil(ink.x+ink.width)+1),y1=Math.min(image.height,Math.ceil(ink.y+ink.height)+1);
  let strong=0,l=x1,t=y1,r=-1,b=-1;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const pix=rgbAt(image,x,y);
    if(Math.max(...pix.map((v,k)=>Math.abs(v-fg[k])))<=22&&Math.max(...pix.map((v,k)=>Math.abs(v-matte[k])))>32){
      strong++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
  }
  return {sample:{x:x0,y:y0,width:x1-x0,height:y1-y0},strongPixels:strong,
    ink:strong?{x:l,y:t,width:r-l+1,height:b-t+1}:null};
}
function altered(newer,older,scope=null,bands=[]){
  const left=scope?.x??0,top=scope?.y??0,right=left+(scope?.width??newer.width),bottom=top+(scope?.height??newer.height);
  let changed=0,outsideBands=0,l=right,t=bottom,r=-1,b=-1;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const ni=(y*newer.width+x)*newer.channels,oi=(y*older.width+x)*older.channels;
    if(Math.max(Math.abs(newer.pixels[ni]-older.pixels[oi]),Math.abs(newer.pixels[ni+1]-older.pixels[oi+1]),
      Math.abs(newer.pixels[ni+2]-older.pixels[oi+2]))<16)continue;
    changed++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    if(!bands.some(q=>x>=q.x&&x<q.x+q.width&&y>=q.y&&y<q.y+q.height))outsideBands++;
  }
  return {changedPixelsThreshold16:changed,changedOutsideComparativeBands:outsideBands,
    changedBounds:changed?{x:l,y:t,width:r-l+1,height:b-t+1}:null};
}
function decodeProofPng(p,shape){
  const sig='89504e470d0a1a0a';
  assert.equal(p.subarray(0,8).toString('hex'),sig);
  let k=8, width, height, channels, ended=false;
  const compressed=[];
  while(k+12<=p.length){
    const n=p.readUInt32BE(k),tag=p.toString('ascii',k+4,k+8);
    assert.ok(k+12+n<=p.length,'incomplete PNG chunk');
    if(tag==='IHDR'){
      assert.equal(k,8);assert.equal(n,13);
      width=p.readUInt32BE(k+8);height=p.readUInt32BE(k+12);
      assert.deepEqual([width,height],shape);
      assert.equal(p[k+16],8);assert.ok([2,6].includes(p[k+17]),'need actual RGB or RGBA browser PNG');
      assert.deepEqual([...p.subarray(k+18,k+21)],[0,0,0]);
      channels=p[k+17]===2?3:4;
    }
    if(tag==='IDAT')compressed.push(p.subarray(k+8,k+8+n));
    k+=12+n;
    if(tag==='IEND'){assert.equal(n,0);ended=true;break;}
  }
  assert.ok(ended&&k===p.length&&compressed.length&&channels);
  const stride=width*channels;
  const input=inflateSync(Buffer.concat(compressed),{maxOutputLength:(stride+1)*height});
  assert.equal(input.length,(stride+1)*height);
  const pixels=Buffer.alloc(stride*height);
  const paeth=(a,b,c)=>{
    const d=a+b-c, x=Math.abs(d-a), y=Math.abs(d-b), z=Math.abs(d-c);
    return x<=y&&x<=z?a:y<=z?b:c;
  };
  for(let y=0;y<height;y++){
    const o=y*stride,i=y*(stride+1),m=input[i];assert.ok(m<=4);
    for(let x=0;x<stride;x++){
      const a=x>=channels?pixels[o+x-channels]:0,b=y?pixels[o-stride+x]:0;
      const c=y&&x>=channels?pixels[o-stride+x-channels]:0;
      const pred=m===0?0:m===1?a:m===2?b:m===3?(a+b)>>1:paeth(a,b,c);
      pixels[o+x]=(input[i+1+x]+pred)&255;
    }
  }
  return {width,height,channels,pixels};
}
const view=page=>page.evaluate(()=>window.__pfStandaloneSubjectProof.peek());
const clicks=page=>page.evaluate(()=>window.__pfStandaloneSubjectProof.inputs());
const byText=m=>m.text;
function byExpectedText(rows){return rows.map(byText).sort();}
function assertTrusted(events,id,presses){
  assert.ok(presses>=1&&presses<=3);
  assert.equal(events.length,2*presses);
  for(let i=0;i<events.length;i++){
    assert.equal(events[i].type,i%2?'click':'pointerdown');
    assert.equal(events[i].id,id);assert.equal(events[i].trusted,true);
  }
}
async function selectActual(page,c){
  const button=page.locator(LIST+' > button[data-preset-id="'+c.id+'"]');
  const start=(await clicks(page)).length;
  let outcome;
  for(let tries=0;tries<3;tries++){
    const from=(await view(page))?.seq??0;
    await button.click(); // actual browser trusted pointer; don't simulate Play or Step.
    await page.waitForFunction(({id,from,scenario,font})=>{
      const p=window.__pfStandaloneSubjectProof?.peek();
      return p&&p.seq>from&&p.selected.length===1&&p.selected[0]===id&&p.state.scenario===scenario&&
        p.state.t===0&&p.uiTime===0&&p.playText==='运行'&&p.bodyDraws.length&&p.bodyDraws.every(d=>d.font===font);
    },{id:c.id,scenario:c.scenario,from,font:SUBJECT_FONT});
    const p=await view(page);
    outcome={presses:tries+1,events:(await clicks(page)).slice(start)};
    if(!c.rapier||p.state.rapierActive===1)break;
    if(tries<2)await new Promise(r=>setTimeout(r,200));
  }
  assert.ok(outcome);
  return outcome;
}
function verifyCase(row,p,c,a,older,newer,previous){
  assert.deepEqual(p.selected,[c.id]);assert.equal(p.state.t,0);assert.equal(p.uiTime,0);
  assert.equal(p.playText,'运行');assert.equal(p.protocol,'file:');assert.equal(p.shellModel,MODEL);
  assert.deepEqual(p.viewport,VIEW);assert.equal(p.dpr,1);assert.deepEqual(p.backing,BOARD);
  assert.equal(p.state.scenario,c.scenario);assert.equal(p.state.engineUnavailable,0);
  assert.equal(p.state.rapierActive,c.rapier?1:0);
  if(c.e!==undefined)assert.equal(p.restitution,c.e);
  assertTrusted(row.pointer.events,c.id,row.pointer.presses);
  // Reuse previous exact-source paused states; no replay of its controls, Step/Reset, header or preset-title proof.
  assert.deepEqual(p.state,previous.paint);
  assert.deepEqual(p.canvasRect,previous.actualCanvasRect);
  assert.deepEqual(byExpectedText(p.bodyDraws),byExpectedText(c.labels));
  assert.deepEqual(byExpectedText(p.bodyMeasurements),c.measure?byExpectedText(c.labels):[]);
  assert.ok(p.fonts.some(f=>normalize(f.family).replace(/^["']|["']$/g,'')===FAMILY&&f.status==='loaded'));
  const stage={x:0,y:0,width:BOARD[0],height:BOARD[1]};
  const by=new Map(p.bodyDraws.map(d=>[d.text,d]));
  const measures=new Map(p.bodyMeasurements.map(d=>[d.text,d]));
  const neighborhoods=[];
  row.details=[];
  for(const e of c.labels){
    const d=by.get(e.text);
    assert.equal(d.font,SUBJECT_FONT);assert.equal(d.color.toLowerCase(),e.color);
    assert.equal(d.limited,false);assert.ok(boxInside(d.ink,stage,1),'native label glyphs too close to/clipped at a Canvas border');
    assert.ok(!intersects(d.ink,p.engineStatus.ink),'subject label overlaps the engine status');
    assert.ok([...e.text].filter(k=>/\p{Script=Han}/u.test(k)).every(k=>a.covered.has(k.codePointAt(0))));
    if(c.measure){
      const m=measures.get(e.text);
      assert.equal(m.font,d.font,'native Canvas placement font differs from paint font');
      assert.equal(m.width,d.width,'native placement advance differs after actual paint');
    }
    const signature=matchesColor(d.color), inkPixels=colorPixels(newer,d.ink,signature);
    const priorOverSameRegion=colorPixels(older,d.ink,signature);
    const regionDelta=altered(newer,older,inkPixels.sample,[inkPixels.sample]);
    const han=[...d.text].filter(k=>/\p{Script=Han}/u.test(k)).length;
    row.details.push({text:d.text,sourceMaterialIdentity: e.text.split(' v')[0],
      actualCanvasFont:d.font,hanCount:han,color:d.color,authoredWidthsPx:{paint:d.width,placement:measures.get(e.text)?.width??null},
      nativeTransformInkBounds:d.ink,nativeScreenshotInk:inkPixels,priorPixelsAtSameNewBox:priorOverSameRegion,relativePixels:regionDelta});
    assert.ok(inkPixels.ink&&inkPixels.strongPixels>=20&&boxInside(inkPixels.ink,stage,1),
      'native PNG lacks distinct readable subject-color glyph pixels');
    if(han>0)assert.ok(regionDelta.changedPixelsThreshold16>=6,'Han-bearing label crop did not visibly change from archived fallback');
    neighborhoods.push({x:d.ink.x-20,y:d.ink.y-24,width:d.ink.width+40,height:d.ink.height+48});
  }
  for(let i=0;i<row.details.length;i++)for(let j=i+1;j<row.details.length;j++)
    assert.ok(!intersects(row.details[i].nativeScreenshotInk.ink,row.details[j].nativeScreenshotInk.ink),
      'actual colored subject text pixels overlap another subject label');
  row.baselineComparison={previousCanvas:previous.canvas,matchingExactPausedState:true,matchingBackingAndCanvasLocation:true,
    allCanvasPixelDelta:altered(newer,older,null,neighborhoods),
    method:'Old original pixels sampled at the new native label coordinates. Full Canvas difference is diagnostic; it does not replace shape/motion qualification.'};
}
async function collect(page,cdp,c,a,dir,r,prior){
  const pointer=await selectActual(page,c);
  const at=await page.evaluate(()=>window.__pfStandaloneSubjectProof.peek(true));
  const full=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  const rawPage=Buffer.from(full.data,'base64'),rawCanvas=Buffer.from(at.png.split(',')[1],'base64');
  const {png:_omit,...paint}=at;
  const row={id:c.id,pointer,paint,
    page:savePng(dir,c.id+'-subject-page.png',rawPage,VIEW),
    canvas:savePng(dir,c.id+'-subject-canvas.png',rawCanvas,at.backing)};
  r.cases.push(row);
  emit(dir,c.id+'-pre-gate-body-geometry.json',row); // Archive actual same-frame geometry before any glyph gate.
  const previous=prior.browser.cases.find(p=>p.id===c.id);
  assert.ok(previous);
  assert.equal(sha(file(path.join(prior.root,previous.canvas.file))),previous.canvas.sha256);
  const old=decodeProofPng(file(path.join(prior.root,previous.canvas.file)),BOARD), now=decodeProofPng(rawCanvas,BOARD);
  verifyCase(row,at,c,a,old,now,previous);
  const end=await view(page);
  assert.equal(end.seq,at.seq,'actual scene repainted during same screenshot witness');
  assert.deepEqual(end.state,at.state);
  assert.deepEqual(end.canvasRect,at.canvasRect);
  assert.deepEqual(end.selected,at.selected);
  row.status='SCOPED_SUBJECT_LABELS_COUNTED';
}
async function runFile(dir,r){
  const a=inputAssets(), prior=exactPrior(dir);
  const packaged=json(path.join(dir,'standalone-report.json'));
  assert.equal(packaged.status,PACK_PASS);
  assert.deepEqual([packaged.source,packaged.run,packaged.workflowSource],[r.source,r.run,r.workflowSource]);
  packagingComparison(dir,r);
  r.previousEvidence={...PRIOR,scope:'Prior exact browser heading/controls/local runtime and same-state originals are referenced, not repeated.',newExport:false};
  r.systemProfile=latinOnly(a);r.pageErrors=[];r.httpAttempts=[];r.fileReads=[];r.otherFileReads=[];
  const entry=process.env.PHYSFORGE_PLAYWRIGHT_ENTRY,chrome=process.env.PHYSFORGE_CHROME;
  assert.ok(path.isAbsolute(entry??'')&&fs.existsSync(entry));
  assert.equal(json(path.join(path.dirname(entry),'package.json')).version,'1.65.1');
  assert.ok(path.isAbsolute(chrome??'')&&fs.existsSync(chrome));
  const {chromium}=await import(pathToFileURL(entry)), sink=await denyNetwork();
  const url=pathToFileURL(path.join(dir,HTML)).href;
  let root;
  try{
    root=await chromium.launch({executablePath:chrome,headless:true,
      env:{...process.env,FONTCONFIG_FILE:process.env.FONTCONFIG_FILE},
      args:['--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-sync',
        '--proxy-server='+sink.origin,'--proxy-bypass-list=<-loopback>']});
    const context=await root.newContext({viewport:{width:VIEW[0],height:VIEW[1]},deviceScaleFactor:1,
      locale:'zh-CN',offline:true,serviceWorkers:'block'});
    await context.route(/^https?:\/\//,route=>route.abort('internetdisconnected'));
    await context.addInitScript(observeSubjectPaint);
    context.on('request',req=>{
      const u=new URL(req.url());
      if(u.protocol==='http:'||u.protocol==='https:')r.httpAttempts.push(u.origin+u.pathname);
      if(u.protocol==='file:')(u.href===url?r.fileReads:r.otherFileReads).push(req.resourceType());
    });
    const page=await context.newPage();
    page.setDefaultTimeout(14000);
    page.on('pageerror',error=>r.pageErrors.push(error.message));
    const cdp=await context.newCDPSession(page);
    r.browser=await cdp.send('Browser.getVersion');
    await page.goto(url,{waitUntil:'load'});
    const loaded=await page.evaluate(()=>({protocol:location.protocol,origin:location.origin,
      documentNavigationName:performance.getEntriesByType('navigation')[0]?.name??null,online:navigator.onLine}));
    const frame=(await cdp.send('Page.getFrameTree')).frameTree.frame;
    assert.equal(page.url(),url);assert.equal(frame.url,url);assert.equal(loaded.documentNavigationName,url);
    assert.equal(loaded.protocol,'file:');
    r.observedNavigation=loaded;r.protocol=loaded.protocol;r.remoteHttpHardDenied=true;
    await page.locator(SHELL+'[data-model-id="'+MODEL+'"]').waitFor({state:'visible'});
    await page.waitForFunction(f=>{
      const p=window.__pfStandaloneSubjectProof?.peek();
      return p?.shellModel==='builder-mechanics-lab'&&p.bodyDraws.length&&p.bodyDraws.every(d=>d.font===f)&&p.state.t===0;
    },SUBJECT_FONT);
    r.readyPaint=await view(page);
    const ids=await page.locator(LIST+' > button[data-preset-id]').evaluateAll(b=>b.map(n=>n.dataset.presetId));
    assert.deepEqual(ids,CASES.map(c=>c.id));
    r.holds=[];r.withheldOriginals=[];
    for(const index of [4,0,1,2,3,5]){
      const c=CASES[index],before=r.cases.length;
      try{await collect(page,cdp,c,a,dir,r,prior);}
      catch(e){
        r.holds.push({id:c.id,error:String(e.message??e)});
        if(r.cases.length===before&&page.url()===url){
          const shot=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
          r.withheldOriginals.push(savePng(dir,c.id+'-withheld-viewport.png',Buffer.from(shot.data,'base64'),VIEW));
        }
      }
    }
    r.trace=await page.evaluate(()=>window.__pfStandaloneSubjectProof.trace());
    r.backgroundProxyDenials={...sink.denied};
    assert.deepEqual(r.httpAttempts,[]);assert.deepEqual(r.otherFileReads,[]);assert.deepEqual(r.pageErrors,[]);
    assert.deepEqual(r.holds,[],'held native subjects: '+r.holds.map(h=>h.id).join(','));
    assert.equal(new Set(r.cases.map(c=>c.page.sha256)).size,6);
    assert.equal(new Set(r.cases.map(c=>c.canvas.sha256)).size,6);
    r.actualSubjectLabels=r.cases.flatMap(c=>c.details).length;
    r.hanBearingSubjectLabels=r.cases.flatMap(c=>c.details).filter(m=>m.hanCount>0).length;
    assert.equal(r.actualSubjectLabels,13);assert.equal(r.hanBearingSubjectLabels,11);
    r.status=FILE_PASS;
  }finally{await root?.close();await sink.close();}
}
async function main(){
  const [mode,dirArg]=process.argv.slice(2);
  assert.ok(['package','browser'].includes(mode)&&dirArg&&process.argv.length===4);
  const dir=path.resolve(dirArg);fs.mkdirSync(dir,{recursive:true});
  const report=mode==='package'?'standalone-report.json':'file-url-subject-han-report.json';
  const r={status:'INCOMPLETE',strict:false,scope:'B4 standalone paused physical subject names and speeds only',
    excluded:OUTSIDE,model:MODEL,browser:mode==='package'?'NOT_RUN':'PENDING',cases:[]};
  try{
    Object.assign(r,context());
    if(mode==='package'){
      exactPrior(dir);exportOne(dir,r);
    }else await runFile(dir,r);
  }catch(e){
    r.status='FAILED_NOT_COUNTABLE';r.error=String(e.message??e);
    process.exitCode=1;
  }finally{
    emit(dir,report,r);
    console.log(JSON.stringify({mode,status:r.status,source:r.source,error:r.error}));
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
