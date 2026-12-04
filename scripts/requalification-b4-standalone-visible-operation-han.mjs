import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync, inflateSync } from 'node:zlib';

const PRODUCT='ea419bd9f560bd5e0c74346b976f0102e67b4156';
const MODEL='builder-mechanics-lab', HTML=MODEL+'.html', LIMIT=2_500_000;
const APP='apps/singlefile-exporter/', STEM=APP+'typography/b4-standalone-han';
const FONT_SHA='b6836149ca97c136a522d8b5c175483ecc69bfff9c55a5555664eebe4ae784c1';
const NOTICE_SHA='6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2';
const MANIFEST_SHA='e3643342237fe07c5312f835c3069240aba799bd5fa6908176e16dea3c47d6e7';
const WEB_SHA='28f83810e55c3bf35034e991c3c208dd63f1117413bcd29ea2502962e3f78f1e';
const FAMILY='PhysForge B4 Standalone Han', PS='PhysForgeB4StandaloneHan-Regular';
const PACK_PASS='PACKAGING_SCOPED_STANDALONE_HAN_PASS', FILE_PASS='STANDALONE_B4_VISIBLE_OPERATION_HAN_FILE_URL_SCOPE_PASS';
const BASELINE={run:47249917516,artifact:15799015671,product:'30c9749f16ad31dea6c6a4f8c9d11bdc7a2480ad',
  htmlSha:'f37cb29630dd3f0b9877c4a97d6e214d2487f264aaed34755d71032413991e36',
  reportSha:'07d139851274ef200d72f5ca8d466a23b02559fbef2b98cfff85ad7508ee2c75',
  archiveSha:'a71e4996d5d0492d20da12cfba228070a6ff7d72c9bb7fed10ec407ee14338ba'};
const OLD_MATH=[["00b26ac825e2095056396e0553b8ac26d3f8ad158c3826e28b4c45b385c4714a",12028],["036d4e95149b69ff9bcc0cd55771efeb25ffa3947293e69acd78d5ac328c684b",9644],["0cdd387c9590a1a9f9794560022dbb59654a7d86f187aa0c81495ad42d3a7308",28076],["0f60d1b897938ec918c8ce073092411baf9438f6739465693ff18b0f9d20b021",25324],["51814d270d06ff0255dba0799994fa4d8c84d11f09951d47595f4abb1f3602dc",11316],["5d53e70ad607c2352162dec9e0923fb54ecdafaccbf604cd8dcf7d00facb989b",6908],["68e8c73ef42afd3ccec58bf0fba302cce448938e7fc020a5e31f8a952eee1342",10344],["6b47c40166b6dbe21a5dfca7718413f2147fd2399be1ba605d8ad39cedf25dfe",5468],["71d517d67827787cfabdf186914cc3358eda539e37931941f2b2fd4a21f68c0b",13568],["73d591271b1604960cb10bb90fee021670af7297017e0e98480b332d11f51995",3624],["74444efd593c005e3f4573b44524704c0af0a937fe911cca9e94068d0d140d3f",11348],["7af58c5ec8f132a2ddde9027c6d7814decce4d3b822a11192a42a20e2e973264",16440],["97479ca6cce906abc961ecac96faa5f9ca2e61b8e7670d475826bcdee9a7c267",16988],["99cd42a3c072d918f2f44984a807cf7aa16e13545fd0875fc07c6c65f99e715b",16780],["a4af7d414440a1c1790825cfb700cf9cf43b0f2c4b04f0ebc523011ad9853ec0",4928],["c2342cd8b869e01752a9321dc17213fc40d4d04c79688c1d43f2cf316abd7866",26272],["d04c54219f9eaec6d4d4fd42dfb28785975a4794d6b2fc71e566b9cd6db842dd",5208],["dc47344dbb6cb5b655c8460d561f4df5f501b90c804ad3c6cec65fe322351ab1",16400],["de7701e42cf1f4cf0b766c03fb27977207eee2f4fd5d76fa82188406da43ea4c",6912],["e99ae51144bf1232efcc1bfe5add36262c6866b0faab24fa75740e1b98577a62",12216]];
const GZIP_SHA='d44596ef5228c6c51d6d0812b7fb789d8acb819e3eb27a87af7e6ccb23ca359a';
const WASM_SHA='322b00649f412e75e047c79741b6b89e6323f6f81034d114a9e8ab872bae7435';
const ALPH='!#%()*+,-.0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~';
const PRIOR={
  product:'1ac363f67553660b1d00c11501efa8c9c31504e8',run:'47264498210',artifact:'15808635282',
  workflow:'df8ea50f43b1a21a817312964b090ab0f7ba7fc4',archiveBytes:2402556,
  archiveSha256:'e49913ea37246c95510afb393e12d668a49a002a9ee323653336a2030f6abf46',
  htmlSha256:'7bdc95aaeacae06abd30ddb62c06bdc9fc9181c1dccc1d2299b3888c5c975ae0',
  htmlBytes:2486299,packSha256:'2a642d9637e0cda1ac60c882aae255fc20883775e10a977c78127e13cff13199',
  browserSha256:'83d7c90b5eb50fc7c4800d42cbd94e4705f129075f6cb825b581f60944a974a5',
  receiptSha256:'b096daa04f61dbcb86ed71fd654d064890473b81cfb1989f42af0267c707b49d',
  approvedPreviousFont:'024eb7bcd76defd729b702e69e1bc0d390404272a9f8fb40193803f44853f98c',
};
const PROJECTION={bytes:2493107,sha256:'4e0beeb96624a61a34ee4b1b73fc17b954ca9a99fbc0d4ee42f472e4eabffba3',
  source:'Static prior HTML face replacement, not a build. Compare only after reading one genuine output.'};
const VIEW=[1280,720], SHELL='[data-testid="singlefile-shell"]',
  PANEL='[data-testid="sf-parameter-panel"]', LIST='[data-testid="sf-preset-list"]';
const HEADER=PANEL+' > div:has(+ '+LIST+')';
const PICKER=PANEL+' select:has(option[value="atwood-constrained"])';
const NATIVE_TITLE=PANEL+' div:has(> select:has(option[value="atwood-constrained"])) > span:first-child';
const EMPTY='[data-testid="sf-scope-empty"]';
const slider=key=>PANEL+' div:has(> input[data-testid="sf-param-'+key+'"]) > div:first-child > span:first-child';
const COPY={presetHeading:'课堂预设速切',pausedScopeEmpty:'运行或单步后显示真实采样曲线',
  scenario:'沙箱力学积木场景',restitution:'恢复系数 e',massRatio:'靶球/靶块质量 m₂',gravity:'重力加速度 g'};
const SCENARIOS={
  'elastic-collision':'一维刚体弹性/非弹性碰撞',
  'incline-slide':'斜面滑块下滑碰撞',
  'spring-oscillator':'气垫导轨轻弹簧振子',
  'newtons-cradle':'牛顿摆多球动量传递',
  'atwood-constrained':'阿特伍德机解析约束 (Udwadia-Kalaba)',
};
const CASES=[
  {id:'elastic-equal-mass',option:'elastic-collision',sliders:['restitution','massRatio']},
  {id:'inelastic-collision',option:'elastic-collision',sliders:['restitution','massRatio']},
  {id:'incline-slide-impact',option:'incline-slide',sliders:['restitution','massRatio']},
  {id:'newtons-cradle-chain',option:'newtons-cradle',sliders:['restitution','gravity']},
  {id:'atwood-udwadia-analytical',option:'atwood-constrained',sliders:['massRatio']},
  {id:'ideal-spring-oscillator',option:'spring-oscillator',sliders:['gravity']},
];
const OUTSIDE='Paused 1280×720 workbench DOM only; no formula headings, plot channel labels, below-fold controls, native OS popup, bodies, physics, motion, other models, device or release signoff.';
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
  assert.equal(sha(font),FONT_SHA);assert.equal(font.length,55360);assert.equal(font.subarray(0,4).toString(),'wOF2');
  assert.equal(sha(notice),NOTICE_SHA);assert.equal(notice.length,4301);
  assert.equal(sha(m),MANIFEST_SHA);assert.equal(sha(web),WEB_SHA);
  const inventory=JSON.parse(m);
  assert.equal(inventory.family,FAMILY);assert.equal(inventory.postScriptName,PS);assert.equal(inventory.tier,'core-and-visible-operation');
  assert.deepEqual(inventory.authoredInventory.visibleOperationalLabels,COPY);
  assert.deepEqual(inventory.authoredInventory.visibleSelectedScenarioLabels,SCENARIOS);
  assert.deepEqual(inventory.visibleOperationDelta,[...'后场恢或显景曲木样沙真示积箱系维设采靶预'].map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')));
  for(const src of Object.values(inventory.sourceFiles))assert.equal(sha(file(src.path)),src.sha256);
  assert.equal(inventory.cmapGlyphCount,178);assert.equal(inventory.rawMaxBytes,55_360);
  assert.equal(new Set(inventory.glyphs).size,178);assert.equal(inventory.woff2.sha256,FONT_SHA);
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
    approvedEmbeddedFont:{sha256:FONT_SHA,bytes:a.font.length,family:FAMILY,postScript:PS,cmapGlyphs:178},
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
    const clips=[], neighbors=[], underlays=[], unsupportedPaint=[];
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
        if(q.width&&q.height){
          const record={element:id(other),rect:box(q),textFragments:bounds(other).slice(0,18)};
          // In the deliberately empty t=0 scope, the opaque caption is an
          // authored sibling overlay of this one plot underlay. Its actual
          // screenshot must still show a solid collar/ink, and all other sibling
          // occlusion checks are unchanged.
          if(n.dataset.testid==='sf-scope-empty'&&c.position==='absolute'&&other.dataset.testid==='sf-uplot')
            underlays.push(record);
          else neighbors.push(record);
        }
      }
    }
    return {actual:n.textContent,nodeCount:texts.length,rect:box(n.getBoundingClientRect()),range:bounds(n),
      panel:p?box(p.getBoundingClientRect()):null,clips,neighbors,underlays,unsupportedPaint,backdrop,
      style:{visibility:c.visibility,display:c.display,textOverflow:c.textOverflow,fontSize:c.fontSize,
        position:c.position,lineHeight:c.lineHeight,color:c.color,overflow:[c.overflowX,c.overflowY],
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

function priorSnapshot(dir){
  const root=path.join(dir,'prior');
  assert.deepEqual(json(path.join(root,'archive-input.json')),PRIOR);
  const related={'builder-mechanics-lab.html':PRIOR.htmlSha256,'standalone-report.json':PRIOR.packSha256,
    'file-url-subject-han-report.json':PRIOR.browserSha256,'artifact-receipt.json':PRIOR.receiptSha256};
  for(const [n,d] of Object.entries(related))assert.equal(sha(file(path.join(root,n))),d);
  const browser=json(path.join(root,'file-url-subject-han-report.json'));
  const receipt=json(path.join(root,'artifact-receipt.json'));
  assert.equal(receipt.browser.sha256,PRIOR.browserSha256);
  assert.equal(browser.status,'STANDALONE_B4_SUBJECT_HAN_FILE_URL_SCOPE_PASS');
  assert.deepEqual([browser.source,browser.workflowSource,browser.run],[PRIOR.product,PRIOR.workflow,PRIOR.run]);
  assert.equal(browser.actualSubjectLabels,13);assert.equal(browser.strict,false);
  const old=file(path.join(root,HTML));assert.equal(old.length,PRIOR.htmlBytes);
  return {old,browser};
}
function unembedB4(text){
  const style=one(text,/<style id="pf-b4-standalone-han-style">([\s\S]*?)<\/style>/g,'scoped B4 font style');
  const asset=one(style[1],/src:url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\) format\("woff2"\)/g,'scoped font payload');
  const marker=one(text,/<meta name="pf-b4-standalone-han-sha256" content="[a-f0-9]{64}">/g,'font SHA marker');
  const lic=one(text,/<meta name="pf-b4-standalone-han-ofl-sha256" content="[a-f0-9]{64}">/g,'OFL SHA marker');
  const license=one(text,/<template id="pf-b4-standalone-han-notice">([\s\S]*?)<\/template>/g,'complete inert notice');
  const b=canonical64(asset[1]);
  const rest=text.replace(style[0],'').replace(marker[0],'').replace(lic[0],'').replace(license[0],'');
  return {rest,fontSha:sha(b),fontBytes:b.length,license:license[0],oflMarker:lic[0]};
}
function compareActualPack(dir,r,prior){
  const actual=file(path.join(dir,HTML));
  const a=unembedB4(prior.old.toString('utf8')),b=unembedB4(actual.toString('utf8'));
  assert.equal(a.fontBytes,50256);assert.equal(a.fontSha,PRIOR.approvedPreviousFont);
  assert.equal(b.fontBytes,55360);assert.equal(b.fontSha,FONT_SHA);
  assert.equal(sha(actual),r.htmlSha256);assert.ok(actual.length<LIMIT);
  assert.equal(sha(Buffer.from(b.rest)),sha(Buffer.from(a.rest)),'unexpected output difference outside B4 font/notice insertion');
  assert.equal(sha(Buffer.from(b.license)),sha(Buffer.from(a.license)),'archived distributable OFL template changed');
  assert.equal(b.oflMarker,a.oflMarker);
  r.projection=PROJECTION;
  r.actualAudit={measuredRawBytes:actual.length,measuredSha256:sha(actual),extraBytesComparedToObservedPrior:actual.length-PRIOR.htmlBytes,
    matchesProjectionBytes:actual.length===PROJECTION.bytes,matchesProjectionSha256:sha(actual)===PROJECTION.sha256,
    rawOutsideFontLayerSha256:sha(Buffer.from(b.rest)),priorRawOutsideFontLayerSha256:sha(Buffer.from(a.rest)),
    unchangedOutsideFontLayer:true,unchangedActualInertOflTemplate:true,
    sameKaTeXAndRapier:'Actual output byte equality outside font insertion plus exact existing KaTeX/WASM payload gates.',
    glyphPreservation:'Current and prior actual embedded font hashes pin the separately reproduced 158 retained CFF glyph/hint-program and advance comparison; it is not a new glyph-count browser claim.'};
  r.previousEvidence=PRIOR;
}

function observeSelection(){
  const interactions=[];
  for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{
    const b=e.target.closest?.('[data-testid="sf-preset-list"] > button[data-preset-id]');
    if(b&&interactions.length<48)interactions.push({type,id:b.dataset.presetId,trusted:e.isTrusted});
  },true);
  window.__pfOperationalTrustedClicks=()=>interactions.slice();
}
const readClicks=page=>page.evaluate(()=>window.__pfOperationalTrustedClicks());
async function workbenchState(page){
  return page.evaluate(({s,p,k,l})=>{
    const panel=document.querySelector(p),picker=document.querySelector(k),clock=document.querySelector('[data-testid="sf-summary-clock"]');
    const bounds=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
    const visibility=(x,f)=>x.width>0&&x.height>0&&x.x>=f.x-0.5&&x.y>=f.y-0.5&&
      x.x+x.width<=f.x+f.width+0.5&&x.y+x.height<=f.y+f.height+0.5;
    const correctViewport={x:0,y:0,width:innerWidth,height:innerHeight}, box=bounds(panel);
    const sliders=Array.from(panel.querySelectorAll('input[type="range"][data-testid^="sf-param-"]')).map(e=>{
      const caption=e.parentElement?.firstElementChild?.firstElementChild;
      const rect=bounds(e),labelRect=caption?bounds(caption):null;
      return {key:e.dataset.testid.slice('sf-param-'.length),copy:caption?.textContent.trim()??null,rect,labelRect,
        fullyShown:!!labelRect&&visibility(rect,box)&&visibility(labelRect,box)&&
          visibility(rect,correctViewport)&&visibility(labelRect,correctViewport)};
    });
    const selected=Array.from(document.querySelectorAll(l+' > button[data-preset-id]'))
      .filter(b=>b.style.borderColor==='var(--pf-accent)').map(b=>b.dataset.presetId);
    return {viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,scroll:[scrollX,scrollY,panel.scrollTop],
      panel:box,panelOpen:!panel.hidden,model:document.querySelector(s).dataset.modelId,
      playCopy:document.querySelector('[data-testid="sf-play-pause"]')?.textContent.trim(),
      displayedTime:Number(clock?.dataset.sampleTime),selected,scenario:picker?.value,
      closedScenarioCopy:picker?.selectedOptions[0]?.textContent.trim()??null,
      choiceValues:Array.from(picker?.options??[],o=>[o.value,o.textContent.trim()]),
      sliders,emptyShowing:document.querySelector('[data-testid="sf-scope-empty"]')?.checkVisibility()??false};
  },{s:SHELL,p:PANEL,k:PICKER,l:LIST});
}
async function selectTheActualCase(page,c){
  const at=(await readClicks(page)).length;
  await page.locator(LIST+' > button[data-preset-id="'+c.id+'"]').click();
  await page.waitForFunction(({list,c,picker})=>{
    const option=document.querySelector(picker);
    const clock=document.querySelector('[data-testid="sf-summary-clock"]');
    const active=[...document.querySelectorAll(list+' > button[data-preset-id]')].filter(b=>b.style.borderColor==='var(--pf-accent)');
    return active.length===1&&active[0].dataset.presetId===c.id&&option?.value===c.option&&
      Number(clock?.dataset.sampleTime)===0&&document.querySelector('[data-testid="sf-play-pause"]')?.textContent.trim()==='运行';
  },{list:LIST,c,picker:PICKER});
  return (await readClicks(page)).slice(at);
}
function verifyWorkbenchCase(v,c,events){
  assert.deepEqual(events,[{type:'pointerdown',id:c.id,trusted:true},{type:'click',id:c.id,trusted:true}]);
  assert.deepEqual(v.viewport,VIEW);assert.equal(v.dpr,1);
  assert.deepEqual(v.scroll,[0,0,0]);assert.ok(v.panelOpen&&v.emptyShowing);
  assert.equal(v.model,MODEL);assert.equal(v.playCopy,'运行');assert.equal(v.displayedTime,0);
  assert.deepEqual(v.selected,[c.id]);assert.equal(v.scenario,c.option);
  assert.equal(v.closedScenarioCopy,SCENARIOS[c.option]);
  assert.deepEqual(v.choiceValues,Object.entries(SCENARIOS));
  const shown=v.sliders.filter(t=>t.fullyShown);
  assert.deepEqual(shown.map(t=>t.key),c.sliders,
    'actual fully visible slider subset changed; the proof does not assume an underfold field was visible');
  for(const t of shown)assert.equal(t.copy,COPY[t.key]);
}

async function nativeOption(page,cdp,w,img,diagnostic,dir,id,original,a){
  // Use the real closed select's native Text child, not the author OPTION node
  // and not the host's aggregate CDP fallback count.
  const host=await page.locator(PICKER).evaluate(n=>{
    const s=getComputedStyle(n),b=n.getBoundingClientRect();
    return {rect:{x:b.x,y:b.y,width:b.width,height:b.height},value:n.value,copy:n.selectedOptions[0]?.textContent.trim(),
      multiple:n.multiple,size:n.size,clientWidth:n.clientWidth,scrollWidth:n.scrollWidth,font:s.fontFamily,
      visibility:s.visibility,display:s.display,popupOpen:CSS.supports('selector(:open)')?n.matches(':open'):null};
  });
  const g=await observeDom(page,PICKER);
  const result={host,layout:g,sourceOriginal:original};
  Object.assign(diagnostic,result);
  const {root}=await cdp.send('DOM.getDocument',{depth:1,pierce:true});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:PICKER});
  assert.ok(nodeId);
  const {node}=await cdp.send('DOM.describeNode',{nodeId,depth:5,pierce:true});
  const roots=(node.shadowRoots??[]).filter(r=>r.shadowRootType==='user-agent');
  const candidates=roots.flatMap(r=>(r.children??[]).flatMap(inner=>{
    const attrs=inner.attributes??[], hidden=attrs.some((a,i)=>i%2===0&&a==='aria-hidden'&&attrs[i+1]==='true');
    const children=inner.children??[], text=children[0];
    return hidden&&inner.nodeType===1&&children.length===1&&text?.nodeType===3&&inner.backendNodeId&&text.backendNodeId
      &&normalize(text.nodeValue)===w.closedScenarioCopy?[{inner,text}]:[];
  }));
  diagnostic.nativeCandidateCount=candidates.length;
  emit(dir,id+'-native-option-pre-gate.json',diagnostic);
  assert.equal(candidates.length,1,'cannot attribute actual closed Chromium select Text uniquely');
  const {inner,text}=candidates[0];
  const obj=(await cdp.send('DOM.resolveNode',{backendNodeId:inner.backendNodeId})).object.objectId;
  assert.ok(obj);
  try{
    const {result,exceptionDetails}=await cdp.send('Runtime.callFunctionOn',{
      objectId:obj,returnByValue:true,silent:true,functionDeclaration:String(function(){
        const rectangle=r=>({x:r.x,y:r.y,width:r.width,height:r.height});
        const c=getComputedStyle(this),r=document.createRange();
        if(this.firstChild?.nodeType!==3)return null;
        r.selectNodeContents(this.firstChild);
        return {copy:this.firstChild.nodeValue,rect:rectangle(this.getBoundingClientRect()),
          fullRange:rectangle(r.getBoundingClientRect()),clientWidth:this.clientWidth,scrollWidth:this.scrollWidth,
          overflow:[c.overflowX,c.overflowY],ellipsis:c.textOverflow,direction:c.direction,font:c.fontFamily};
      }),
    });
    assert.ok(!exceptionDetails&&result.value);
    diagnostic.inner=result.value;
  }finally{await cdp.send('Runtime.releaseObject',{objectId:obj}).catch(()=>{});}
  const ua=diagnostic.inner;
  diagnostic.imageInk=screenshotInk(img,{...g,range:[ua.fullRange]});
  emit(dir,id+'-native-option-pre-gate.json',diagnostic);
  assert.equal(host.value,w.scenario);assert.equal(host.copy,w.closedScenarioCopy);
  assert.equal(host.multiple,false);assert.equal(host.size,0);
  assert.equal(host.popupOpen,false,'a native picker popup is not part of this closed control proof');
  assert.equal(host.visibility,'visible');assert.notEqual(host.display,'none');
  assert.ok(sameFamily(host.font.split(',')[0]));
  assert.ok(sameFamily(ua.font.split(',')[0]));assert.equal(ua.direction,'ltr');
  assert.equal(normalize(ua.copy),host.copy);
  assert.ok(ua.clientWidth>0&&ua.scrollWidth<=ua.clientWidth&&ua.fullRange.width<=ua.clientWidth&&
    ua.fullRange.x>=ua.rect.x-0.5&&ua.fullRange.x+ua.fullRange.width<=ua.rect.x+ua.rect.width+0.5,
    'native selected option has actual horizontal clipping or an ellipsis risk');
  const vp={x:0,y:0,width:VIEW[0],height:VIEW[1]};
  assert.ok(inside(host.rect,vp)&&inside(host.rect,w.panel)&&inside(ua.rect,host.rect)&&inside(ua.fullRange,host.rect));
  assert.deepEqual(g.unsupportedPaint,[]);
  const ip=diagnostic.imageInk;
  assert.ok(ip.measurable&&ip.ink&&ip.strongPixels>=8&&ip.collarChanged===0&&ip.weakCollarChanged===0,
    'native selected text pixels not proven on the original');
  assert.ok(inside(ip.ink,host.rect,0)&&inside(ip.ink,ua.rect,0)&&inside(ip.ink,vp,0)&&withinAxes(ip.ink,g.clips,0),
    'actual selected option ink is clipped');
  const {nodeIds}=await cdp.send('DOM.pushNodesByBackendIdsToFrontend',{backendNodeIds:[text.backendNodeId]});
  assert.ok(nodeIds[0]);
  const direct=(await cdp.send('DOM.describeNode',{nodeId:nodeIds[0],depth:0})).node;
  assert.equal(direct.nodeType,3);assert.equal(normalize(direct.nodeValue),host.copy);
  diagnostic.actualNativeFonts=(await cdp.send('CSS.getPlatformFontsForNode',{nodeId:nodeIds[0]})).fonts;
  return {fontProof:realFonts(host.copy,diagnostic.actualNativeFonts,a),
    selectedValue:host.value,copy:host.copy,popupExercised:false,
    placement:{nativeInnerWidth:ua.clientWidth,fullTextWidth:ua.fullRange.width,actualInk:ip.ink,fullTextFits:true}};
}

function savePng(dir,name,bytes){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],VIEW);
  fs.writeFileSync(path.join(dir,name),bytes);
  return {file:name,bytes:bytes.length,sha256:sha(bytes),dimensions:VIEW};
}
async function actualScreenshot(cdp){
  const img=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  return Buffer.from(img.data,'base64');
}
async function collectCase(page,cdp,c,a,dir,r){
  const events=await selectTheActualCase(page,c);
  const at=await workbenchState(page);
  const bytes=await actualScreenshot(cdp);
  const row={id:c.id,events,workbench:at,original:savePng(dir,c.id+'-operation-page.png',bytes),dom:[],holds:[]};
  r.cases.push(row);
  emit(dir,c.id+'-selected-pre-gate.json',row);
  verifyWorkbenchCase(at,c,events);
  const img=decodeProofPng(bytes);
  const labels=[
    ['scenario',NATIVE_TITLE,COPY.scenario],
    ...c.sliders.map(k=>[k,slider(k),COPY[k]]),
  ];
  if(r.cases.length===1)labels.push(
    ['presetHeading',HEADER,COPY.presetHeading],['pausedScopeEmpty',EMPTY,COPY.pausedScopeEmpty]);
  for(const [key,sel,copy] of labels){
    const rec={key,diagnostic:{}};
    row.dom.push(rec);
    try{
      Object.assign(rec,await domLabel(page,cdp,sel,copy,a,img,rec.diagnostic,dir,c.id+'-'+key,row.original));
      if(key==='pausedScopeEmpty'){
        assert.equal(at.displayedTime,0);
        assert.equal(rec.diagnostic.layout.style.position,'absolute');
        assert.ok(rec.diagnostic.layout.underlays.length<=1);
      }
    }catch(e){row.holds.push({key,error:String(e.message??e)});}
  }
  row.nativeDiagnostic={};
  try{row.native=await nativeOption(page,cdp,at,img,row.nativeDiagnostic,dir,c.id,row.original,a);}
  catch(e){row.holds.push({key:'closedNativeScenario',error:String(e.message??e)});}
  assert.deepEqual(await workbenchState(page),at,'workbench geometry/selection changed while its original was attested');
  if(row.holds.length===0)row.status='VISIBLE_OPERATION_CASE_PROVEN';
}
async function runFile(dir,r){
  const a=inputAssets(), prior=priorSnapshot(dir);
  const p=json(path.join(dir,'standalone-report.json'));
  assert.equal(p.status,PACK_PASS);assert.deepEqual([p.source,p.run,p.workflowSource],[r.source,r.run,r.workflowSource]);
  assert.equal(p.actualAudit.unchangedOutsideFontLayer,true);
  assert.equal(p.actualAudit.unchangedActualInertOflTemplate,true);
  assert.deepEqual(p.previousEvidence,PRIOR);
  const actual=file(path.join(dir,HTML));
  assert.equal(sha(actual),p.htmlSha256);assert.equal(actual.length,p.rawHtmlBytes);assert.ok(actual.length<LIMIT);
  r.package={measuredRawBytes:actual.length,measuredSha256:sha(actual),reportSha256:sha(file(path.join(dir,'standalone-report.json'))),
    measuredMaxAdditionalBytes:LIMIT-1-actual.length,projectionWasNotABuild:PROJECTION};
  r.readOnlyPrior={...PRIOR,scopesReusedWithoutRepetition:['accepted authored core', 'body label coverage','previous true Step/Reset','physics/motion not in this scope']};
  r.systemProfile=latinOnly(a);r.fileReads=[];r.otherFileReads=[];r.httpAttempts=[];r.pageErrors=[];
  const entry=process.env.PHYSFORGE_PLAYWRIGHT_ENTRY,chrome=process.env.PHYSFORGE_CHROME;
  assert.ok(path.isAbsolute(entry??'')&&fs.existsSync(entry));
  assert.equal(json(path.join(path.dirname(entry),'package.json')).version,'1.65.1');
  assert.ok(path.isAbsolute(chrome??'')&&fs.existsSync(chrome));
  const {chromium}=await import(pathToFileURL(entry)),sink=await denyNetwork();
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
    await context.addInitScript(observeSelection);
    context.on('request',req=>{
      const u=new URL(req.url());
      if(/^(http|https):$/.test(u.protocol))r.httpAttempts.push(u.origin+u.pathname);
      if(u.protocol==='file:')(u.href===url?r.fileReads:r.otherFileReads).push(req.resourceType());
    });
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',err=>r.pageErrors.push(err.message));
    const cdp=await context.newCDPSession(page);
    await cdp.send('DOM.enable');await cdp.send('CSS.enable');
    r.browser=await cdp.send('Browser.getVersion');
    await page.goto(url,{waitUntil:'load'});
    const observed=await page.evaluate(()=>({protocol:location.protocol,origin:location.origin,
      documentNavigationName:performance.getEntriesByType('navigation')[0]?.name??null,online:navigator.onLine}));
    const frame=(await cdp.send('Page.getFrameTree')).frameTree.frame;
    assert.equal(page.url(),url);assert.equal(frame.url,url);assert.equal(observed.documentNavigationName,url);
    assert.equal(observed.protocol,'file:');r.protocol='file:';r.observedNavigation=observed;r.remoteHttpHardDenied=true;
    await page.locator(SHELL+'[data-model-id="'+MODEL+'"]').waitFor({state:'visible'});
    await page.waitForFunction(f=>[...document.fonts].some(x=>x.status==='loaded'&&x.family.trim().replace(/^["']|["']$/g,'')===f),FAMILY);
    for(const s of [PANEL,PICKER,NATIVE_TITLE,HEADER,EMPTY])assert.equal(await page.locator(s).count(),1,'non-unique actual scoped workbench target '+s);
    const ids=await page.locator(LIST+' > button[data-preset-id]').evaluateAll(nodes=>nodes.map(x=>x.dataset.presetId));
    assert.deepEqual(ids,CASES.map(c=>c.id));
    r.holds=[];r.withheldOriginals=[];
    for(const i of [4,0,1,2,3,5]){
      const c=CASES[i],start=r.cases.length;
      try{
        await collectCase(page,cdp,c,a,dir,r);
        for(const h of r.cases.at(-1).holds)r.holds.push({id:c.id,...h});
      }catch(e){
        r.holds.push({id:c.id,error:String(e.message??e)});
        if(r.cases.length===start&&page.url()===url)
          r.withheldOriginals.push(savePng(dir,c.id+'-withheld-operation-page.png',await actualScreenshot(cdp)));
      }
    }
    r.backgroundProxyDenials={...sink.denied};
    assert.deepEqual(r.httpAttempts,[]);assert.deepEqual(r.otherFileReads,[]);assert.deepEqual(r.pageErrors,[]);
    assert.deepEqual(r.holds,[],'held visible operation gates: '+r.holds.map(h=>h.id+' '+(h.key??'')).join(', '));
    assert.equal(new Set(r.cases.map(x=>x.original.sha256)).size,6);
    assert.equal(new Set(r.cases.map(x=>x.native.selectedValue)).size,5);
    r.visibleSliderNames=r.cases.flatMap(c=>c.dom).filter(l=>['restitution','massRatio','gravity'].includes(l.key)).length;
    assert.equal(r.visibleSliderNames,10);
    const expectedCommon=['pausedScopeEmpty','presetHeading'];
    const provenCommon=r.cases.flatMap(c=>c.dom).filter(x=>expectedCommon.includes(x.key)&&x.fontProof).map(x=>x.key);
    assert.deepEqual(provenCommon.sort(),expectedCommon);
    r.status=FILE_PASS;
  }finally{await root?.close();await sink.close();}
}
async function main(){
  const [mode,dirArg]=process.argv.slice(2);
  assert.ok(['package','browser'].includes(mode)&&dirArg&&process.argv.length===4);
  const dir=path.resolve(dirArg);fs.mkdirSync(dir,{recursive:true});
  const report=mode==='package'?'standalone-report.json':'file-url-visible-operation-han-report.json';
  const r={status:'INCOMPLETE',strict:false,scope:'B4 paused standalone visible operation DOM only',
    excluded:OUTSIDE,model:MODEL,browser:mode==='package'?'NOT_RUN':'PENDING',cases:[]};
  try{
    Object.assign(r,context());
    if(mode==='package'){const previous=priorSnapshot(dir);exportOne(dir,r);compareActualPack(dir,r,previous);}
    else await runFile(dir,r);
  }catch(e){
    r.status='FAILED_NOT_COUNTABLE';r.error=String(e.message??e);
    process.exitCode=1;
  }finally{
    emit(dir,report,r);
    console.log(JSON.stringify({mode,status:r.status,source:r.source,error:r.error}));
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
