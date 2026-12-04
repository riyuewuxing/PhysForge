import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync, inflateSync } from 'node:zlib';

const PRODUCT='9670d85e482e25fd611a20a83499e5c05eb2acb5';
const MODEL='builder-mechanics-lab', HTML=MODEL+'.html', LIMIT=2_500_000;
const APP='apps/singlefile-exporter/', STEM=APP+'typography/b4-standalone-han';
const FONT_SHA='024eb7bcd76defd729b702e69e1bc0d390404272a9f8fb40193803f44853f98c';
const NOTICE_SHA='6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2';
const MANIFEST_SHA='bf88cf62f5a295a893b6f765a91a3658231c644ee7dc0dd35663ee412d187b55';
const WEB_SHA='28f83810e55c3bf35034e991c3c208dd63f1117413bcd29ea2502962e3f78f1e';
const FAMILY='PhysForge B4 Standalone Han', PS='PhysForgeB4StandaloneHan-Regular';
const PACK_PASS='PACKAGING_SCOPED_STANDALONE_HAN_PASS', FILE_PASS='STANDALONE_CORE_HAN_FILE_URL_SCOPE_PASS';
const BASELINE={run:47249917516,artifact:15799015671,product:'30c9749f16ad31dea6c6a4f8c9d11bdc7a2480ad',
  htmlSha:'f37cb29630dd3f0b9877c4a97d6e214d2487f264aaed34755d71032413991e36',
  reportSha:'07d139851274ef200d72f5ca8d466a23b02559fbef2b98cfff85ad7508ee2c75',
  archiveSha:'a71e4996d5d0492d20da12cfba228070a6ff7d72c9bb7fed10ec407ee14338ba'};
// Previous job's successful repack is authoritative; the R2 job never exports.
const REUSED={
  run:'47259419373',artifact:'15805004037',workflow:'9beb8b40cb62fb77e0d09f74a87931c34c221bb4',
  archiveSha256:'d6784934d693c4b38393fee4a91f176956600942d7f7371d7dc421cb10c1a233',archiveBytes:1511865,
  htmlSha256:'110a86cca40a211a0b2e289384ea4ea75c76701961fb0e664e2be3dfc32adbc4',rawBytes:2486213,
  packageReportSha256:'57658008457d7a2d86aa5a40364dd4d39184fd9d31b5250d3d318f5a68fb3828',
  firstArtifactReceiptSha256:'d5e87ac85f9bb60b3fe15dbde7511089198f845fbe593b0a747168aa1bbbcd3e',
  firstBrowserReportSha256:'6839e0a380b593700ddb0cea1a99238acad43ddd8ea6119baf141ba1f23a520e',
};
const OLD_MATH=[["00b26ac825e2095056396e0553b8ac26d3f8ad158c3826e28b4c45b385c4714a",12028],["036d4e95149b69ff9bcc0cd55771efeb25ffa3947293e69acd78d5ac328c684b",9644],["0cdd387c9590a1a9f9794560022dbb59654a7d86f187aa0c81495ad42d3a7308",28076],["0f60d1b897938ec918c8ce073092411baf9438f6739465693ff18b0f9d20b021",25324],["51814d270d06ff0255dba0799994fa4d8c84d11f09951d47595f4abb1f3602dc",11316],["5d53e70ad607c2352162dec9e0923fb54ecdafaccbf604cd8dcf7d00facb989b",6908],["68e8c73ef42afd3ccec58bf0fba302cce448938e7fc020a5e31f8a952eee1342",10344],["6b47c40166b6dbe21a5dfca7718413f2147fd2399be1ba605d8ad39cedf25dfe",5468],["71d517d67827787cfabdf186914cc3358eda539e37931941f2b2fd4a21f68c0b",13568],["73d591271b1604960cb10bb90fee021670af7297017e0e98480b332d11f51995",3624],["74444efd593c005e3f4573b44524704c0af0a937fe911cca9e94068d0d140d3f",11348],["7af58c5ec8f132a2ddde9027c6d7814decce4d3b822a11192a42a20e2e973264",16440],["97479ca6cce906abc961ecac96faa5f9ca2e61b8e7670d475826bcdee9a7c267",16988],["99cd42a3c072d918f2f44984a807cf7aa16e13545fd0875fc07c6c65f99e715b",16780],["a4af7d414440a1c1790825cfb700cf9cf43b0f2c4b04f0ebc523011ad9853ec0",4928],["c2342cd8b869e01752a9321dc17213fc40d4d04c79688c1d43f2cf316abd7866",26272],["d04c54219f9eaec6d4d4fd42dfb28785975a4794d6b2fc71e566b9cd6db842dd",5208],["dc47344dbb6cb5b655c8460d561f4df5f501b90c804ad3c6cec65fe322351ab1",16400],["de7701e42cf1f4cf0b766c03fb27977207eee2f4fd5d76fa82188406da43ea4c",6912],["e99ae51144bf1232efcc1bfe5add36262c6866b0faab24fa75740e1b98577a62",12216]];
const GZIP_SHA='d44596ef5228c6c51d6d0812b7fb789d8acb819e3eb27a87af7e6ccb23ca359a';
const WASM_SHA='322b00649f412e75e047c79741b6b89e6323f6f81034d114a9e8ab872bae7435';
const ALPH='!#%()*+,-.0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~';
const VIEW=[1280,720];
const SHELL='[data-testid="singlefile-shell"]', PANEL='[data-testid="sf-parameter-panel"]',
  LIST='[data-testid="sf-preset-list"]', CANVAS='[data-testid="sf-canvas"]';
const CASES=[
  {id:'elastic-equal-mass',title:'1. 等质量完全弹性碰撞（速度交换）',scenario:'elastic-collision',e:1,rapier:true},
  {id:'inelastic-collision',title:'2. 完全非弹性碰撞（动能损失最大）',scenario:'elastic-collision',e:0,rapier:true},
  {id:'incline-slide-impact',title:'3. 斜面滑块加速下滑撞击',scenario:'incline-slide',rapier:true},
  {id:'newtons-cradle-chain',title:'4. 多球连锁动量传递（牛顿摆原型）',scenario:'newtons-cradle',rapier:true},
  {id:'atwood-udwadia-analytical',title:'5. 阿特伍德机精确约束与张力求解 (Udwadia-Kalaba)',scenario:'atwood-constrained',
    status:'引擎状态：Udwadia-Kalaba 轻绳约束'},
  {id:'ideal-spring-oscillator',title:'6. 理想气垫导轨弹簧振子',scenario:'spring-oscillator',status:'引擎状态：理想简谐运动解析流'},
];
const DOM=[
 ['headline',SHELL+' > header > div:first-child > div:first-child > div:first-child','自由力学约束与多刚体建模器 (B4)'],
 ['offline-strap','[data-testid="sf-summary-clock"]','离线课堂单文件切片 · 人教版 必修第二册 & 选择性必修一 第一章'],
 ['transport-run','[data-testid="sf-play-pause"] > span','运行'],
 ['parameters-open','[data-testid="sf-toggle-parameters"]','收起参数'],
];
const OUTSIDE='Parameter/scenario/scope/formula labels, OS UI, other models, hardware, and full trajectories are outside this scope.';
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
function observeProduction(){
  const shot=()=>document.querySelector('[data-testid="sf-canvas"]');
  const faces=()=>Array.from(document.fonts,f=>({family:f.family,status:f.status}));
  const drawLog=[],events=[];
  let raw=null,bound=null,seq=0;
  const fn=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(...args){
    const result=fn.apply(this,args);
    if(this.canvas?.dataset.testid==='sf-canvas'&&String(args[0]).startsWith('引擎状态：')){
      const text=String(args[0]),x=args[1],y=args[2],m=this.getTransform(),w=this.measureText(text);
      const pos=(x,y)=>({x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f});
      const left=x-w.actualBoundingBoxLeft,right=x+w.actualBoundingBoxRight,
        top=y-w.actualBoundingBoxAscent,bottom=y+w.actualBoundingBoxDescent;
      raw={element:this.canvas,draw:{seq:++seq,text,font:this.font,fill:String(this.fillStyle),faces:faces(),
        inkCorners:[pos(left,top),pos(right,top),pos(left,bottom),pos(right,bottom)]}};
    }
    return result;
  };
  new MutationObserver(records=>{
    const element=shot();
    if(!element||raw?.element!==element||bound?.draw.seq===raw.draw.seq||
       !records.some(r=>r.target===element)||!element.dataset.b4Rendered)return;
    bound={state:JSON.parse(element.dataset.b4Rendered),draw:raw.draw};
    if(drawLog.length<100)drawLog.push(bound);
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-b4-rendered']});
  for(const typ of ['pointerdown','click'])document.addEventListener(typ,e=>{
    const button=e.target.closest?.('button');
    if(!button||events.length>=80)return;
    const preset=button.dataset.presetId;
    const text=button.textContent?.trim();
    if(preset||['单步','复位','展开参数','收起参数'].includes(text)){
      events.push({type:e.type,trusted:e.isTrusted,preset:preset??null,copy:text});
    }
  },true);
  window.__pfStandaloneHanProof={
    trace:()=>({draws:drawLog.slice(),events:events.slice()}),
    peek:(withCanvas=false)=>{
      const el=shot();
      if(!el||!bound||raw?.element!==el||raw.draw.seq!==bound.draw.seq)return null;
      const r=el.getBoundingClientRect();
      const pane=document.querySelector('[data-testid="singlefile-shell"]');
      const clock=document.querySelector('[data-testid="sf-summary-clock"]');
      const selected=Array.from(document.querySelectorAll('[data-testid="sf-preset-list"] button[data-preset-id]'))
        .filter(b=>b.style.borderColor==='var(--pf-accent)').map(b=>b.dataset.presetId);
      const restitution=document.querySelector('[data-testid="sf-param-restitution"]');
      let worker=false;
      try{worker=!!navigator.serviceWorker?.controller;}catch{/* file scheme can have no accessible controller */}
      const info={...bound,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,backing:[el.width,el.height],
        canvasRect:{x:r.x,y:r.y,width:r.width,height:r.height},locationProtocol:location.protocol,
        shellModel:pane?.dataset.modelId,worker,online:navigator.onLine,
        uiTime:Number(clock?.dataset.sampleTime),playingCopy:document.querySelector('[data-testid="sf-play-pause"]')?.textContent?.trim(),
        restitution:restitution instanceof HTMLInputElement?restitution.valueAsNumber:null,selected};
      return withCanvas?{...info,canvasPng:el.toDataURL('image/png')}:info;
    },
  };
}
function sameFamily(f){return normalize(f).replace(/^["']|["']$/g,'')===FAMILY;}
function expectedGlyphs(copy,covered){return [...copy].filter(c=>covered.has(c.codePointAt(0))).length;}
function realFonts(s,rows,a){
  const good=rows.filter(f=>f.isCustomFont&&f.familyName===FAMILY&&f.postScriptName===PS);
  const exact=expectedGlyphs(s,a.covered);
  assert.ok(exact>0);assert.ok([...s].filter(c=>/\p{Script=Han}/u.test(c)).every(c=>a.covered.has(c.codePointAt(0))));
  const n=good.reduce((x,f)=>x+f.glyphCount,0);
  assert.equal(n,exact,'visible text did not use the exact embedded Han count: '+s);
  const latin=rows.filter(f=>!f.isCustomFont&&f.familyName==='DejaVu Sans'&&/^DejaVuSans(?:-Bold)?$/.test(f.postScriptName));
  assert.equal(good.length+latin.length,rows.length,'unexpected face in visible text '+s);
  const latinN=latin.reduce((sum,f)=>sum+f.glyphCount,0);
  assert.ok(latinN<=[...s].length-exact,'unexpected extra or hidden Latin fragments');
  return {expectedApproved:exact,approved:n,latin:latinN,actual:rows};
}
function inside(b,s,tol=0.5){
  return b.width>0&&b.height>0&&b.x>=s.x-tol&&b.y>=s.y-tol&&
    b.x+b.width<=s.x+s.width+tol&&b.y+b.height<=s.y+s.height+tol;
}
function decodeProofPng(p){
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
      assert.deepEqual([width,height],VIEW);
      assert.equal(p[k+16],8);assert.ok([2,6].includes(p[k+17]),'need actual RGB or RGBA CDP screenshot');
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
function areaIntersection(a,b){
  return Boolean(a&&b&&Math.min(a.x+a.width,b.x+b.width)>Math.max(a.x,b.x)
    &&Math.min(a.y+a.height,b.y+b.height)>Math.max(a.y,b.y));
}
function withinAxes(box,clips,tol){
  return clips.every(({rect: r,x,y})=>(!x||box.x>=r.x-tol&&box.x+box.width<=r.x+r.width+tol)
    &&(!y||box.y>=r.y-tol&&box.y+box.height<=r.y+r.height+tol));
}
function screenshotInk(image,g){
  const {range,backdrop}=g;
  if(!range.length||!backdrop||backdrop.rgba[3]!==255)return {measurable:false,why:'no rendered range or solid backdrop'};
  // Use the untouched CDP screenshot, not a reconstructed canvas or altered DOM.
  // A one-pixel collar must be the measured, computed backdrop around the range.
  const x=Math.floor(Math.min(...range.map(r=>r.x)))-1;
  const y=Math.floor(Math.min(...range.map(r=>r.y)))-1;
  const x1=Math.ceil(Math.max(...range.map(r=>r.x+r.width)))+1;
  const y1=Math.ceil(Math.max(...range.map(r=>r.y+r.height)))+1;
  const scan={x,y,width:x1-x,height:y1-y};
  if(!inside(scan,{x:0,y:0,width:image.width,height:image.height},0)||scan.width*scan.height>100000)
    return {measurable:false,why:'scan outside original or implausibly large',scan};
  let changed=0,strong=0,collarChanged=0,weakCollarChanged=0,translucent=0;
  let left=x1,top=y1,right=-1,bottom=-1;
  for(let yy=y;yy<y1;yy++)for(let xx=x;xx<x1;xx++){
    const i=(yy*image.width+xx)*image.channels;
    if(image.channels===4&&image.pixels[i+3]!==255)translucent++;
    const d=Math.max(...backdrop.rgba.slice(0,3).map((v,k)=>Math.abs(image.pixels[i+k]-v)));
    const collar=xx===x||xx===x1-1||yy===y||yy===y1-1;
    if(collar&&d>2)weakCollarChanged++;
    if(d<8)continue; // excludes <8/255 per-channel pixel difference from the backdrop
    changed++;
    if(collar)collarChanged++;
    if(d>=32)strong++;
    left=Math.min(left,xx);top=Math.min(top,yy);right=Math.max(right,xx);bottom=Math.max(bottom,yy);
  }
  return {measurable:translucent===0,scan,changedPixels:changed,strongPixels:strong,collarChanged,
    weakCollarChanged,translucent,backdrop,ink:changed?{x:left,y:top,width:right-left+1,height:bottom-top+1}:null};
}
async function observeDom(page,selector){
  return page.locator(selector).evaluate(n=>{
    const box=r=>({x:r.x,y:r.y,width:r.width,height:r.height});
    const visible=e=>{const c=getComputedStyle(e);return c.display!=='none'&&c.visibility==='visible';};
    const id=e=>[e.tagName.toLowerCase(),e.id?'#'+e.id:'',
      e.dataset?.testid?'[data-testid='+e.dataset.testid+']':''].join('');
    const bounds=e=>{const r=document.createRange();r.selectNodeContents(e);
      return [...r.getClientRects()].filter(x=>x.width&&x.height).map(box);};
    // Read Chromium's sRGB conversion of computed colors using a scratch pixel;
    // this canvas is never appended, and its pixels are not used as glyph evidence.
    const swatch=document.createElement('canvas');swatch.width=swatch.height=1;
    const ctx=swatch.getContext('2d',{willReadFrequently:true});
    const rgb=color=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
      return [...ctx.getImageData(0,0,1,1).data];};
    const p=n.closest('[data-testid="sf-parameter-panel"]');
    const c=getComputedStyle(n), texts=[...n.childNodes].filter(t=>t.nodeType===3&&t.nodeValue.trim());
    const clips=[], neighbors=[], unsupportedPaint=[];
    let backdrop=null;
    for(let e=n;e;e=e.parentElement){
      const s=getComputedStyle(e), r=e.getBoundingClientRect();
      const x=s.overflowX!=='visible',y=s.overflowY!=='visible';
      if(x||y)clips.push({element:id(e),x,y,overflow:[s.overflowX,s.overflowY],
        rect:{x:r.x+e.clientLeft,y:r.y+e.clientTop,width:e.clientWidth,height:e.clientHeight}});
      if(s.clipPath!=='none'||s.filter!=='none'||s.transform!=='none'||s.opacity!=='1'
        ||s.maskImage!=='none'||s.contentVisibility!=='visible'||/(^| )(paint|strict|content)( |$)/.test(s.contain))
        unsupportedPaint.push({element:id(e),clipPath:s.clipPath,filter:s.filter,transform:s.transform,
          opacity:s.opacity,maskImage:s.maskImage,contentVisibility:s.contentVisibility,contain:s.contain});
      if(!backdrop){
        const rgba=rgb(s.backgroundColor);
        if(s.backgroundImage!=='none'||rgba[3]>0&&rgba[3]<255)
          unsupportedPaint.push({element:id(e),nonSolidBackdrop:s.backgroundImage,alpha:rgba[3]});
        if(rgba[3]===255)backdrop={element:id(e),color:s.backgroundColor,rgba};
      }
      if(e.matches('header,aside,body,html'))continue;
      // Includes preceding header/strap and adjacent controls/buttons, not just the
      // target's own text rectangle. The same approach applies to the six titles.
      for(const other of [e.previousElementSibling,e.nextElementSibling]){
        if(!other||!visible(other))continue;
        const q=other.getBoundingClientRect();
        if(q.width&&q.height)neighbors.push({element:id(other),rect:box(q),textFragments:bounds(other).slice(0,18)});
      }
    }
    return {actual:n.textContent,nodeCount:texts.length,rect:box(n.getBoundingClientRect()),range:bounds(n),
      panel:p?box(p.getBoundingClientRect()):null,clips,neighbors,unsupportedPaint,backdrop,
      style:{visibility:c.visibility,display:c.display,textOverflow:c.textOverflow,fontSize:c.fontSize,
        lineHeight:c.lineHeight,color:c.color,overflow:[c.overflowX,c.overflowY],
        clientWidth:n.clientWidth,scrollWidth:n.scrollWidth,clientHeight:n.clientHeight,scrollHeight:n.scrollHeight,
        family:c.fontFamily}};
  });
}
function provenTextFit(g,imageInk){
  const {rect,range,panel,style,clips,neighbors,unsupportedPaint}=g;
  const v={x:0,y:0,width:VIEW[0],height:VIEW[1]};
  assert.equal(style.visibility,'visible');assert.notEqual(style.display,'none');
  assert.ok(inside(rect,v)&&(!panel||inside(rect,panel)),'visible target outside viewport or inspector');
  assert.ok(style.scrollWidth<=style.clientWidth&&style.scrollHeight<=style.clientHeight,'actual text scroll overflow');
  assert.ok(style.textOverflow!=='ellipsis'&&range.length>0,'ellipsis or no actual rendered text');
  const horizontallyInside=(a,b)=>a.x>=b.x-0.5&&a.x+a.width<=b.x+b.width+0.5;
  assert.ok(range.every(x=>horizontallyInside(x,rect)&&inside(x,v)&&(!panel||inside(x,panel))
    &&withinAxes(x,clips,0.5)),'actual text has horizontal overflow, offscreen fragment or effective ancestor clipping');
  assert.deepEqual(unsupportedPaint,[],'cannot attest opaque, unmasked and simple clip from this frame');
  const {ink}=imageInk;
  assert.ok(imageInk.measurable&&ink&&imageInk.strongPixels>=8&&imageInk.collarChanged===0
    &&imageInk.weakCollarChanged===0,'actual text pixels or clear screenshot collar not established');
  assert.ok(inside(ink,rect,0)&&inside(ink,v,0)&&(!panel||inside(ink,panel,0))
    &&withinAxes(ink,clips,0),'actual glyph ink outside visible bounds');
  assert.ok(neighbors.every(({rect:sibling})=>!areaIntersection(sibling,ink)),'actual glyph ink intersects a sibling box');
  const excess=Math.max(0,...range.flatMap(x=>[rect.y-x.y,x.y+x.height-rect.y-rect.height]));
  if(excess>0.5){
    // Only typography Range height may exceed the case's line-box: no visible
    // pixels, horizontal extents, true clipping or sibling bounds are relaxed.
    // The pinned embedded font has hhea 1160/−288, unitsPerEm 1000; at 12px
    // its metric height can be 17.376px inside the actual 16px line box.
    const px=parseFloat(style.fontSize), line=parseFloat(style.lineHeight);
    const cap=Math.min(2,Math.ceil(Math.max(0,1.448*px-line)));
    assert.ok(Number.isFinite(cap)&&excess<=cap,'Range vertical overhang exceeds pinned font line-metric allowance');
    return {mode:'METRIC_ONLY_VERTICAL_OVERHANG_WITH_ORIGINAL_PIXELS',excessPx:excess,metricCapPx:cap};
  }
  return {mode:'RANGE_AND_ORIGINAL_PIXELS_FIT',excessPx:excess};
}
async function domLabel(page,cdp,selector,text,a,image,diagnostic,dir,diagnosticKey,original,opts={}){
  const geometry=await observeDom(page,selector);
  Object.assign(diagnostic,{selector,expected:text,sourceOriginal:original,layout:geometry,imageInk:screenshotInk(image,geometry)});
  emit(dir,diagnosticKey+'-pre-gate-geometry.json',diagnostic);
  const {actual,nodeCount,rect,range,style}=geometry;
  const current=normalize(actual);
  assert.equal(current,opts.clock?text+' · t = 0.000 s':text);
  assert.equal(nodeCount===1||opts.clock===true,true,'preset/transport/title should use visible actual direct Text');
  assert.ok(sameFamily(style.family.split(',')[0]));
  diagnostic.fit=provenTextFit(geometry,diagnostic.imageInk);
  const {root}=await cdp.send('DOM.getDocument',{depth:1});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector});
  assert.ok(nodeId);
  // Use actual direct Text for the button/title; the clock consists of several Text nodes.
  let target=nodeId;
  if(!opts.clock){
    const {node}=await cdp.send('DOM.describeNode',{nodeId,depth:1});
    const texts=(node.children??[]).filter(n=>n.nodeType===3&&normalize(n.nodeValue)===text);
    assert.equal(texts.length,1);
    const {nodeIds}=await cdp.send('DOM.pushNodesByBackendIdsToFrontend',{backendNodeIds:[texts[0].backendNodeId]});
    target=nodeIds[0];assert.ok(target);
  }
  const {fonts}=await cdp.send('CSS.getPlatformFontsForNode',{nodeId:target});
  diagnostic.fonts=fonts;
  return {copy:current,selector,rect,renderedTextFragments:range,
    attributionTarget:opts.clock?'actual rendered leaf with multiple Text nodes':'unique direct Text',
    fontProof:realFonts(current,fonts,a)};
}
function png(dir,name,b,expected){
  assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const dimensions=[b.readUInt32BE(16),b.readUInt32BE(20)];
  assert.deepEqual(dimensions,expected);
  fs.writeFileSync(path.join(dir,name),b);
  return {file:name,bytes:b.length,sha256:sha(b),dimensions};
}
function renderedStatus(peek,c,a){
  assert.ok(peek&&peek.draw);assert.equal(peek.state.t,0);assert.equal(peek.state.scenario,c.scenario);
  if(c.rapier)assert.equal(peek.state.rapierActive,1);else assert.equal(peek.state.rapierActive,0);
  assert.equal(peek.state.engineUnavailable,0);
  const expected=c.status??'引擎状态：Rapier2D WASM 刚体内核运行中';
  assert.equal(peek.draw.text,expected);
  assert.ok(peek.draw.font.includes(FAMILY));
  assert.ok(peek.draw.faces.some(f=>sameFamily(f.family)&&f.status==='loaded'));
  assert.ok([...expected].filter(c=>/\p{Script=Han}/u.test(c)).every(c=>a.covered.has(c.codePointAt(0))));
  assert.ok(expectedGlyphs(expected,a.covered)>0);
  const x=peek.draw.inkCorners.map(p=>p.x), y=peek.draw.inkCorners.map(p=>p.y);
  const ink={x:Math.min(...x),y:Math.min(...y),width:Math.max(...x)-Math.min(...x),height:Math.max(...y)-Math.min(...y)};
  assert.ok(inside(ink,{x:0,y:0,width:peek.backing[0],height:peek.backing[1]},0));
  const liveBox={x:peek.canvasRect.x+ink.x/peek.dpr,y:peek.canvasRect.y+ink.y/peek.dpr,width:ink.width/peek.dpr,height:ink.height/peek.dpr};
  assert.ok(inside(liveBox,{x:0,y:0,width:VIEW[0],height:VIEW[1]}));
  return {text:expected,actualCanvasFont:peek.draw.font,coveredCjkGlyphs:expectedGlyphs(expected,a.covered),
    actualCanvasBackingInkBounds:ink,liveViewportInkBounds:liveBox,
    attribution:'actual Canvas text/font at same paused paint, embedded approved cmap and no mapped system Han; not DOM CDP attribution'};
}
const trace=page=>page.evaluate(()=>window.__pfStandaloneHanProof.trace());
const read=page=>page.evaluate(()=>window.__pfStandaloneHanProof.peek());
function trusted(events,predicate){
  for(const type of ['pointerdown','click']){
    assert.ok(events.some(e=>e.type===type&&e.trusted&&predicate(e)),'missing actual trusted '+type);
  }
}
async function stepAndReset(page){
  const original=await read(page);assert.ok(original);assert.equal(original.state.t,0);
  assert.equal(original.state.scenario,'elastic-collision');assert.deepEqual(original.selected,[CASES[0].id]);
  const since=(await trace(page)).events.length;
  let step,presses=0;
  for(let attempt=0;attempt<3;attempt++){
    const existing=await read(page);
    if(existing?.state.t>0&&existing.state.rapierActive===1){step=existing;break;}
    await page.getByRole('button',{name:'单步',exact:true}).click();presses++;
    try{
      await page.waitForFunction(()=>{
        const v=window.__pfStandaloneHanProof?.peek();
        return v?.state?.scenario==='elastic-collision'&&v.state.rapierActive===1&&v.state.t>0;
      },null,{timeout:2500});
      step=await read(page);break;
    }catch(e){if(e.name!=='TimeoutError')throw e;}
  }
  assert.ok(step&&step.state.t>0&&step.playingCopy==='运行','local Rapier did not actually step and stay paused');
  const stepEvents=(await trace(page)).events.slice(since);
  trusted(stepEvents,e=>e.copy==='单步');
  const beforeReset=(await trace(page)).events.length;
  await page.getByRole('button',{name:'复位',exact:true}).click();
  await page.waitForFunction(()=>{
    const p=window.__pfStandaloneHanProof?.peek();
    return p?.state?.t===0&&p?.playingCopy==='运行'&&p?.state?.rapierActive===1;
  });
  const reset=await read(page),resetEvents=(await trace(page)).events.slice(beforeReset);
  trusted(resetEvents,e=>e.copy==='复位');
  assert.equal(reset.state.scenario,original.state.scenario);
  assert.deepEqual(reset.selected,original.selected);
  return {boundary:'Local WASM readiness/paused Step checkpoint + real Reset; no motion acceptance',presses,initial:original.state,
    actualStep:step.state,actualReset:reset.state,stepEvents,resetEvents};
}
async function collectCase(page,cdp,c,a,dir,r){
  const since=(await trace(page)).events.length;
  const button=LIST+' > button[data-preset-id="'+c.id+'"]';
  await page.locator(button).click();
  await page.waitForFunction(({c,f})=>{
    const v=window.__pfStandaloneHanProof?.peek();
    return v?.selected?.length===1&&v.selected[0]===c.id&&v.state.scenario===c.scenario&&
      v.state.t===0&&v.playingCopy==='运行'&&v.uiTime===0&&v.draw.font.includes(f)&&
      (!c.rapier||v.state.rapierActive===1)&&(c.e===undefined||v.restitution===c.e);
  },{c,f:FAMILY});
  const v=await page.evaluate(()=>window.__pfStandaloneHanProof.peek(true));
  const screenshot=await originalPage(cdp);
  const row={id:c.id,expected:c.title,events:(await trace(page)).events.slice(since),
    page:png(dir,c.id+'-page.png',screenshot,VIEW),
    canvas:png(dir,c.id+'-canvas.png',Buffer.from(v.canvasPng.split(',')[1],'base64'),v.backing),paint:v.state,
    viewport:v.viewport,actualCanvasRect:v.canvasRect,displayedClock:v.uiTime};
  r.cases.push(row); // Preserve genuine originals before strict text/font proof.
  assert.deepEqual(v.viewport,VIEW);assert.equal(v.dpr,1);
  assert.equal(v.locationProtocol,'file:');assert.equal(v.shellModel,MODEL);assert.equal(v.worker,false);
  assert.deepEqual(v.selected,[c.id]);assert.equal(v.playingCopy,'运行');assert.equal(v.uiTime,0);
  trusted(row.events,e=>e.preset===c.id);
  // Evaluate independent DOM and Canvas holds even if the other one fails.
  row.labelDiagnostic={};
  const holds=[];
  try{row.button=await domLabel(page,cdp,button+' > div',c.title,a,decodeProofPng(screenshot),row.labelDiagnostic,dir,c.id,row.page);}
  catch(e){holds.push({kind:'DOM',error:String(e.message??e)});}
  try{row.status=renderedStatus(v,c,a);}
  catch(e){holds.push({kind:'Canvas',error:String(e.message??e)});}
  row.holds=holds;
  const end=await read(page);
  assert.deepEqual(end.state,v.state,'paused physical state changed during the screenshot/font attestation');
  assert.deepEqual(end.canvasRect,v.canvasRect);
  assert.equal(end.draw.seq,v.draw.seq,'actual Canvas epoch changed during the screenshot/font attestation');
  return holds;
}
async function originalPage(cdp){
  const shot=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  return Buffer.from(shot.data,'base64');
}
function archivedPack(dir,r,a,report,packed,bytes){
  const ref=json(path.join(dir,'archive-input.json'));
  const rawFirstReceipt=file(path.join(dir,'first-artifact-receipt.json'));
  const rawFirstBrowser=file(path.join(dir,'first-browser-report.json'));
  assert.deepEqual(ref,REUSED);
  assert.equal(sha(report),REUSED.packageReportSha256);
  assert.equal(sha(rawFirstReceipt),REUSED.firstArtifactReceiptSha256);
  assert.equal(sha(rawFirstBrowser),REUSED.firstBrowserReportSha256);
  assert.equal(sha(bytes),REUSED.htmlSha256);assert.equal(bytes.length,REUSED.rawBytes);
  assert.deepEqual([packed.source,packed.run,packed.workflowSource],[r.source,REUSED.run,REUSED.workflow]);
  const first=JSON.parse(rawFirstReceipt),firstBrowser=JSON.parse(rawFirstBrowser);
  assert.equal(first.packagingOutcome,'success');assert.equal(first.browserOutcome,'failure');
  assert.equal(first.packaging.sha256,REUSED.packageReportSha256);
  assert.equal(first.browser.sha256,REUSED.firstBrowserReportSha256);
  assert.equal(firstBrowser.status,'FAILED_NOT_COUNTABLE');
  assert.equal(firstBrowser.error,'text fragment outside actual visible bounds');
  // Reconfirm exact blob integrity, not a second build/export or a transfer of a browser pass.
  const p=packageInspection(bytes,a);
  assert.equal(p.htmlSha256,packed.htmlSha256);
  assert.equal(p.rawHtmlBytes,packed.rawHtmlBytes);
  assert.deepEqual(p.approvedEmbeddedFont,packed.approvedEmbeddedFont);
  assert.deepEqual(p.exactInertOfl,packed.exactInertOfl);
  assert.deepEqual(p.wasm,packed.wasm);
  assert.equal(p.exactlyUnchangedKaTeXFaces,packed.exactlyUnchangedKaTeXFaces);
  r.upstreamPackaging={...REUSED,verdict:'REUSED_ARCHIVED_EXACT_HTML_NO_EXPORT',
    previousBrowserVerdict:'FAILED_NOT_COUNTABLE_PRESERVED',scope:'Prior successful packaging only; not browser acceptance.'};
}
async function runFile(dir,r,fromArchive=false){
  const a=inputAssets(), report=file(path.join(dir,'standalone-report.json')),packed=JSON.parse(report);
  assert.equal(packed.status,PACK_PASS);
  const exact=path.join(dir,HTML),bytes=file(exact);
  assert.equal(sha(bytes),packed.htmlSha256);assert.equal(bytes.length,packed.rawHtmlBytes);
  if(fromArchive)archivedPack(dir,r,a,report,packed,bytes);
  else assert.deepEqual([packed.source,packed.run,packed.workflowSource],[r.source,r.run,r.workflowSource]);
  r.package={file:HTML,sha256:sha(bytes),rawBytes:bytes.length,reportSha256:sha(report)};
  r.systemProfile=latinOnly(a);
  const entry=process.env.PHYSFORGE_PLAYWRIGHT_ENTRY, chrome=process.env.PHYSFORGE_CHROME;
  assert.ok(path.isAbsolute(entry??'')&&fs.existsSync(entry),'pinned Playwright core missing');
  assert.equal(json(path.join(path.dirname(entry),'package.json')).version,'1.65.1');
  assert.ok(path.isAbsolute(chrome??'')&&fs.existsSync(chrome),'actual runner Chromium missing');
  const {chromium}=await import(pathToFileURL(entry));
  const sink=await denyNetwork();
  const url=pathToFileURL(exact).href;
  let root;
  try{
    root=await chromium.launch({executablePath:chrome,headless:true,
      env:{...process.env,FONTCONFIG_FILE:process.env.FONTCONFIG_FILE},
      args:['--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-sync',
        '--proxy-server='+sink.origin,'--proxy-bypass-list=<-loopback>']});
    const context=await root.newContext({viewport:{width:VIEW[0],height:VIEW[1]},deviceScaleFactor:1,
      locale:'zh-CN',offline:true,serviceWorkers:'block'});
    await context.route(/^https?:\/\//,route=>route.abort('internetdisconnected'));
    await context.addInitScript(observeProduction);
    const page=await context.newPage();
    page.setDefaultTimeout(15_000);
    const cdp=await context.newCDPSession(page);
    await cdp.send('DOM.enable');await cdp.send('CSS.enable');
    r.browser=await cdp.send('Browser.getVersion');
    r.fileReads=[];r.otherFileReads=[];r.httpAttempts=[];r.pageErrors=[];
    context.on('request',req=>{
      const u=new URL(req.url());
      if(u.protocol==='http:'||u.protocol==='https:')r.httpAttempts.push(u.origin+u.pathname);
      if(u.protocol==='file:') {
        if(u.href===url)r.fileReads.push({main:true,type:req.resourceType(),method:req.method()});
        else r.otherFileReads.push(path.basename(u.pathname));
      }
    });
    page.on('pageerror',e=>r.pageErrors.push(String(e.message??e)));
    await page.goto(url,{waitUntil:'load',timeout:20_000});
    assert.equal(page.url(),url);
    const frames=await cdp.send('Page.getFrameTree');
    assert.equal(frames.frameTree.frame.url,url);
    const loaded=await page.evaluate(()=>({protocol:location.protocol,origin:location.origin,
      documentNavigationName:performance.getEntriesByType('navigation')[0]?.name??null,online:navigator.onLine}));
    assert.equal(loaded.protocol,'file:');assert.equal(loaded.documentNavigationName,url);
    r.protocol='file:';r.observedNavigation=loaded;r.remoteHttpHardDenied=true;
    await page.waitForFunction(f=>{
      const v=window.__pfStandaloneHanProof?.peek();
      return v?.state?.t===0&&v?.playingCopy==='运行'&&v?.draw?.font?.includes(f)&&v.draw.faces.some(
        x=>x.status==='loaded'&&x.family.trim().replace(/^["']|["']$/g,'')===f);
    },FAMILY);
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    const buttons=await page.locator(LIST+' > button[data-preset-id]').evaluateAll(all=>all.map(b=>({
      id:b.dataset.presetId,title:b.firstElementChild?.textContent?.trim(),
    })));
    assert.deepEqual(buttons,CASES.map(({id,title})=>({id,title})));
    r.buttons=buttons;
    r.oneStepAndReset=await stepAndReset(page);
    const initialPaint=await read(page);
    const captured=await originalPage(cdp);
    r.initialOriginal=png(dir,'initial-paused-page.png',captured,VIEW);
    const initialImage=decodeProofPng(captured);
    r.coreHeader=[];r.holds=[];r.withheldOriginals=[];
    for(const [key,selector,copy] of DOM){
      const row={key,diagnostic:{}};
      r.coreHeader.push(row); // Keep subtitle geometry and image-pixel readings on either verdict.
      try{Object.assign(row,await domLabel(page,cdp,selector,copy,a,initialImage,row.diagnostic,dir,key,r.initialOriginal,{clock:key==='offline-strap'}));}
      catch(e){r.holds.push({phase:'header',key,error:String(e.message??e)});}
    }
    const afterHeader=await read(page);
    assert.deepEqual(afterHeader.state,initialPaint.state);
    assert.deepEqual(afterHeader.canvasRect,initialPaint.canvasRect);
    assert.equal(afterHeader.draw.seq,initialPaint.draw.seq,'initial original and header attestations must be one paused epoch');
    for(const index of [4,0,1,2,3,5]){
      const c=CASES[index], startCase=r.cases.length;
      try{
        const holds=await collectCase(page,cdp,c,a,dir,r);
        for(const hold of holds)r.holds.push({phase:'preset',key:c.id,...hold});
      }catch(e){
        r.holds.push({phase:'preset-interaction-or-epoch',key:c.id,error:String(e.message??e)});
        if(r.cases.length===startCase&&page.url()===url){
          const withheld=await originalPage(cdp);
          r.withheldOriginals.push(png(dir,c.id+'-withheld-page.png',withheld,VIEW));
        }
      }
    }
    if(!r.holds.length){
      assert.equal(new Set(r.cases.map(x=>x.page.sha256)).size,6);
      assert.equal(new Set(r.cases.map(x=>x.canvas.sha256)).size,6);
    }
    assert.deepEqual(r.httpAttempts,[],'application attempted to request a remote HTTP resource');
    assert.deepEqual(r.otherFileReads,[],'application attempted a second local file dependency');
    assert.deepEqual(r.pageErrors,[]);
    // Chrome may suppress a transport event for a local read. The actual file: URL
    // is separately locked by Playwright, CDP's main frame and navigation timing.
    r.localFileDocumentRequestEventObserved=r.fileReads.some(x=>x.main&&x.type==='document');
    const t=await trace(page);
    r.trace={initialCanvasDraws:t.draws.slice(0,16),trustedInput:t.events};
    r.backgroundProxyDenials={...sink.denied};
    assert.equal(r.holds.length,0,'held real checks: '+r.holds.map(x=>x.key).join(', '));
    r.state='ACTUAL_FILE_URL_CORE_ONLY';
    r.status=FILE_PASS;
  }finally{await root?.close();await sink.close();}
}
async function main(){
  const [mode,dirArg]=process.argv.slice(2);
  assert.ok(['package','browser','browser-archive'].includes(mode)&&dirArg&&process.argv.length===4);
  const dir=path.resolve(dirArg);fs.mkdirSync(dir,{recursive:true});
  const filename=mode==='package'?'standalone-report.json':'file-url-cjk-report.json';
  const r={status:'INCOMPLETE',strict:false,scope:'Only B4 standalone authored classroom core',excluded:OUTSIDE,
    model:MODEL,browser:mode==='package'?'NOT_RUN':'PENDING',cases:[]};
  try{
    Object.assign(r,context());
    if(mode==='package')exportOne(dir,r);else await runFile(dir,r,mode==='browser-archive');
  }catch(e){
    r.status='FAILED_NOT_COUNTABLE';r.error=String(e.message??e);
    process.exitCode=1;
  }finally{
    emit(dir,filename,r);
    console.log(JSON.stringify({mode,status:r.status,source:r.source,error:r.error}));
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
