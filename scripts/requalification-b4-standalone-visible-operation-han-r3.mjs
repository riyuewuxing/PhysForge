import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';

const MODEL='builder-mechanics-lab', HTML=MODEL+'.html', VIEW=[1280,720];
const FONT='PhysForge B4 Standalone Han', PS='PhysForgeB4StandaloneHan-Regular';
const BASE={
  product:'ea419bd9f560bd5e0c74346b976f0102e67b4156',workflow:'ede14529189d6aff2a0d919e6d161c91e498f4b4',
  run:'47267883705',artifact:'15809714013',archiveBytes:2237148,
  archiveSha256:'3073b5559d34b1704267cc5184daf36b5746f64331eda6a1862a268754f95154',
  htmlSha256:'4e0beeb96624a61a34ee4b1b73fc17b954ca9a99fbc0d4ee42f472e4eabffba3',htmlBytes:2493107,
  packSha256:'a06cfc61d26c4ffdf43d468ced73b97495d0c4992810d8e2c4975be928486d85',
  browserSha256:'70b9b617b7874b25d3b9bf45bab74d9592b184516a5fcf42254daa3cdd5f11f4',
  receiptSha256:'29c25a4daca1408931425684b2d945adad51486dc7ad2f94420ce73939e767ab',
  fontSha256:'b6836149ca97c136a522d8b5c175483ecc69bfff9c55a5555664eebe4ae784c1',
  oflSha256:'6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2',
  manifestSha256:'e3643342237fe07c5312f835c3069240aba799bd5fa6908176e16dea3c47d6e7',
};
const R2={
  workflow:'70c2aa72a268de38581bad33bfba5995ff2facb9',run:'47269074603',artifact:'15810023117',archiveBytes:2800900,
  archiveSha256:'26c695efbf3f03b06bb5b30f3ca69bcd8c6edcf117683c52439f5af2d6bd883f',
  offlineReportSha256:'7ef1b5fc868b870fe7ffd053ec4d884bc3259f5559ba52f755274b0fbe175159',
  liveReportSha256:'177c203a180ab1c0bae1a8e5b3268c30c1e239c0bdca1c93a73a7124fc414f6c',
  receiptSha256:'9fc91ea59c03cb841c99a358a8d9e6e83e600b340091739474f6a050555a1603',
};
const BROWSER_REPORT='file-url-visible-operation-han-report.json';
const FILE_PASS='STANDALONE_B4_VISIBLE_OPERATION_HAN_R3_SIX_SCENARIO_CAPTIONS_PROVEN';
const ARCHIVE_PASS='SCENARIO_SOURCE_ARCHIVE_AND_BINDING_REJECTIONS_VERIFIED';
const STEM='apps/singlefile-exporter/typography/b4-standalone-han';
const SHELL='[data-testid="singlefile-shell"]', PANEL='[data-testid="sf-parameter-panel"]',
  LIST='[data-testid="sf-preset-list"]', PICKER=PANEL+' select:has(option[value="atwood-constrained"])';
const R1_CAPTION=PANEL+' div:has(> select:has(option[value="atwood-constrained"])) > span:first-child';
const CAPTION=PANEL+' div:has(> select option[value="atwood-constrained"]) > span:first-child';
const CDP_CASES=[
  ['atwood-udwadia-analytical','atwood-constrained'],['elastic-equal-mass','elastic-collision'],
  ['inelastic-collision','elastic-collision'],['incline-slide-impact','incline-slide'],
  ['newtons-cradle-chain','newtons-cradle'],['ideal-spring-oscillator','spring-oscillator'],
];
const FIELDS={
  scenario:{selector:CAPTION,copy:'沙箱力学积木场景',hn:8,oldError:'actual text pixels or clear screenshot collar not established'},
};
const sha=b=>createHash('sha256').update(b).digest('hex'), file=p=>fs.readFileSync(p), json=p=>JSON.parse(file(p));
const normalize=s=>String(s??'').trim().replace(/\s+/g,' ');
const sameFamily=s=>normalize(s).replace(/^["']|["']$/g,'')===FONT;
const hex=c=>c.codePointAt(0).toString(16);
const write=(dir,name,v)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(v,null,2)+'\n');
function context(){
  const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  assert.equal(source,BASE.product);assert.equal(process.env.PHYSFORGE_PRODUCT_SHA,source);
  execFileSync('git',['diff','--exit-code','HEAD','--']);
  assert.match(process.env.GITHUB_RUN_ID??'',/^\d+$/);
  assert.match(process.env.GITHUB_SHA??'',/^[0-9a-f]{40}$/);
  return {source,run:process.env.GITHUB_RUN_ID,workflowSource:process.env.GITHUB_SHA,
    verifierSha256:sha(file(fileURLToPath(import.meta.url))),strict:false};
}
function assets(){
  const f=file(STEM+'.woff2'), m=file(STEM+'.json'), o=file(STEM+'.OFL.txt');
  assert.equal(f.length,55360);assert.equal(sha(f),BASE.fontSha256);
  assert.equal(o.length,4301);assert.equal(sha(o),BASE.oflSha256);assert.equal(sha(m),BASE.manifestSha256);
  const inv=JSON.parse(m);
  assert.equal(inv.cmapGlyphCount,178);assert.equal(inv.family,FONT);assert.equal(inv.postScriptName,PS);
  return {covered:new Set(inv.glyphs.map(s=>Number.parseInt(s.slice(2),16)))};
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



function inside(a,b,tol=0.5){
  return a.width>0&&a.height>0&&a.x>=b.x-tol&&a.y>=b.y-tol&&
    a.x+a.width<=b.x+b.width+tol&&a.y+a.height<=b.y+b.height+tol;
}
function pixel(image,x,y){
  assert.ok(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<image.width&&y<image.height);
  const i=(y*image.width+x)*image.channels;
  assert.ok(image.channels!==4||image.pixels[i+3]===255,'foreground evidence needs the opaque original');
  return [image.pixels[i],image.pixels[i+1],image.pixels[i+2]];
}
const maxDelta=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
const centerInside=(x,y,r)=>x>=r.x&&y>=r.y&&x<r.x+r.width&&y<r.y+r.height;
function centerInClips(x,y,clips){
  return clips.every(({rect:r,x:cx,y:cy})=>(!cx||x>=r.x&&x<r.x+r.width)&&(!cy||y>=r.y&&y<r.y+r.height));
}
function bbox(points){
  if(!points.length)return null;
  const x=points.map(t=>t[0]),y=points.map(t=>t[1]);
  const l=Math.min(...x),t=Math.min(...y);
  return {x:l,y:t,width:Math.max(...x)-l+1,height:Math.max(...y)-t+1};
}
function supportedPicker(image,layout,select,nativeFill,panelFill){
  const {rect}=layout;
  const matching=layout.neighbors.filter(n=>n.element==='select'&&['x','y','width','height'].every(k=>n.rect[k]===select[k]));
  assert.equal(matching.length,1,'adjacent native picker was not uniquely measured for this specific caption');
  assert.equal(select.x,rect.x);
  assert.equal(select.y,rect.y+rect.height,'the measured caption bottom must touch only the known following control');
  assert.ok(rect.width>0&&rect.width<select.width);
  const far=[0.54,0.61,0.68].map(f=>Math.floor(select.x+select.width*f));
  const rows=[Math.ceil(select.y-0.5),Math.ceil(select.y-0.5)+1];
  const sampled=rows.map(y=>{const samples=far.map(x=>pixel(image,x,y));
    assert.ok(samples.every(p=>maxDelta(p,samples[0])<=1),'nearby control top has nonuniform paint');
    return {y,rgb:samples[0]};
  });
  assert.ok(sampled.some(s=>maxDelta(s.rgb,nativeFill)<=1)||sampled.every(s=>maxDelta(s.rgb,sampled[0].rgb)<=1));
  const palette=[panelFill,nativeFill,...sampled.map(s=>s.rgb)];
  // Native top-corner antialiasing is composited from the verified panel,
  // select fill, and straight top-edge samples from the same original.
  const ceiling=[0,1,2].map(k=>Math.max(...palette.map(p=>p[k]))+2);
  const floor=[0,1,2].map(k=>Math.min(...palette.map(p=>p[k]))-2);
  return {rect:select,sampled,paletteCeiling:ceiling,paletteFloor:floor,allowedRows:rows};
}
function adjudicate(image,layout,variant,evidence){
  assert.deepEqual([image.width,image.height],VIEW);
  assert.equal(evidence.dpr,1,'original/device-pixel CSS geometry require DPR 1');
  assert.equal(layout.actual.trim(),FIELDS[variant].copy);
  assert.equal(layout.nodeCount,1);assert.equal(layout.style.visibility,'visible');
  assert.notEqual(layout.style.display,'none');
  assert.notEqual(layout.style.textOverflow,'ellipsis');
  assert.ok(layout.style.scrollWidth<=layout.style.clientWidth&&layout.style.scrollHeight<=layout.style.clientHeight);
  assert.deepEqual(layout.unsupportedPaint,[]);
  assert.ok(sameFamily(layout.style.family.split(',')[0]));
  const stage={x:0,y:0,width:VIEW[0],height:VIEW[1]};
  const {rect,range,panel,clips,neighbors}=layout;
  assert.ok(inside(rect,stage)&&panel&&inside(rect,panel)&&range.length===1);
  const t=range[0];
  const excess=Math.max(0,rect.y-t.y,t.y+t.height-rect.y-rect.height);
  const cap=Math.min(2,Math.ceil(Math.max(0,1.448*parseFloat(layout.style.fontSize)-parseFloat(layout.style.lineHeight))));
  assert.ok(excess<=0.5||excess<=cap,'font metric range exceeds measured line-height allowance');
  assert.ok(t.x>=rect.x-0.5&&t.x+t.width<=rect.x+rect.width+0.5);
  assert.ok(inside(t,stage)&&inside(t,panel)&&withinAxes(t,clips,0.5),'actual CSS range outside viewport, inspector or ancestor clip');
  assert.ok(layout.backdrop?.rgba?.[3]===255);
  const matte=layout.backdrop.rgba.slice(0,3);
  const picker=variant==='scenario'?supportedPicker(image,layout,evidence.picker,evidence.nativeFill,matte):null;
  const x0=Math.floor(t.x)-1,y0=Math.floor(t.y)-1,x1=Math.ceil(t.x+t.width)+1,y1=Math.ceil(t.y+t.height)+1;
  const scan={x:x0,y:y0,width:x1-x0,height:y1-y0};
  assert.ok(inside(scan,stage,0));
  const own=[],borrowed=[],collar=[];
  let strong=0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const rgb=pixel(image,x,y), delta=maxDelta(rgb,matte);
    if(delta<=2)continue;
    const X=x+0.5,Y=y+0.5;
    if(picker&&centerInside(X,Y,picker.rect)){
      assert.ok(picker.allowedRows.includes(y)&&rgb.every((v,i)=>v>=picker.paletteFloor[i]&&v<=picker.paletteCeiling[i]),
        'unexplained bright or out-of-band pixels in the immediately adjacent select; not allowed as neighbor paint');
      borrowed.push([x,y,rgb]);
      continue;
    }
    const croppedBottom=picker&&y===picker.allowedRows[0]-1;
    if(x===x0||x===x1-1||y===y0||!picker&&y===y1-1||croppedBottom)collar.push([x,y]);
    if(delta<8)continue;
    const cX=x+0.5,cY=y+0.5;
    assert.ok(centerInside(cX,cY,rect)&&centerInside(cX,cY,stage)&&centerInside(cX,cY,panel)
      &&centerInClips(cX,cY,clips),'actual author-colored pixel center is clipped or outside the visible line');
    assert.ok(neighbors.every(n=>!centerInside(cX,cY,n.rect)),'actual author-colored pixel center sits inside a neighboring control');
    own.push([x,y,rgb]);if(delta>=32)strong++;
  }
  assert.ok(own.length>0&&strong>=8,'the label has no own glyph ink; neighboring paint is not evidence');
  assert.deepEqual(collar,[],'actual author glyph pixels touch outer or isolated bottom collar');
  if(picker)assert.ok(borrowed.length>0,'no real neighboring native control paint measured in the old oracle crop');
  const ink=bbox(own),ignored=bbox(borrowed);
  return {verifiedOriginalInk:true,scan,foregroundPixelCount:own.length,strongPixelCount:strong,textInkPixelRect:ink,
    firstPixelCenter:{x:ink.x+0.5,y:ink.y+0.5},
    lastPixelCenter:{x:ink.x+ink.width-0.5,y:ink.y+ink.height-0.5},nominalCssLineRect:rect,
    metricRangeOverhangPx:excess,metricRangeCapPx:cap,clearOwnCollar:true,neighborControl:picker,
    ignoredKnownNeighborPixelCount:borrowed.length,ignoredKnownNeighborPixelRect:ignored,actualClipRects:clips,
    rule:'All ink cell centers remain within measured CSS line, viewport, enclosing clip and off siblings; only the measured immediate select paint may be excluded.'};
}

function observeSelections(){
  const clicks=[];
  for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{
    const b=e.target.closest?.('[data-testid="sf-preset-list"] > button[data-preset-id]');
    if(b)clicks.push({type,id:b.dataset.presetId,trusted:e.isTrusted});
  },true);
  window.__pfB4HeldLabelsInputs=()=>clicks.slice();
}
const readInput=page=>page.evaluate(()=>window.__pfB4HeldLabelsInputs());
async function holdContext(page){
  return page.evaluate(({s,l,k,p})=>{
    const select=document.querySelector(k), panel=document.querySelector(p);
    const clock=document.querySelector('[data-testid="sf-summary-clock"]');
    const b=select.getBoundingClientRect(),color=getComputedStyle(select).backgroundColor;
    const m=/^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
    return {fileProtocol:location.protocol,model:document.querySelector(s).dataset.modelId,
      viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,time:Number(clock?.dataset.sampleTime),
      transport:document.querySelector('[data-testid="sf-play-pause"]')?.textContent.trim(),
      scroll:[scrollX,scrollY,panel.scrollTop],scenario:select.value,
      selected:[...document.querySelectorAll(l+' > button[data-preset-id]')].filter(n=>n.style.borderColor==='var(--pf-accent)').map(n=>n.dataset.presetId),
      neighboringPicker:{x:b.x,y:b.y,width:b.width,height:b.height},nativeFill:m?m.slice(1).map(Number):null};
  },{s:SHELL,l:LIST,k:PICKER,p:PANEL});
}
async function actualCaseSelect(page,id,choice){
  const n=(await readInput(page)).length;
  await page.locator(LIST+' > button[data-preset-id="'+id+'"]').click();
  await page.waitForFunction(({id,choice,list,picker})=>{
    const b=document.querySelector(list+' > button[data-preset-id="'+id+'"]');
    return b?.style.borderColor==='var(--pf-accent)'&&document.querySelector(picker)?.value===choice
      &&Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime)===0
      &&document.querySelector('[data-testid="sf-play-pause"]')?.textContent.trim()==='运行';
  },{id,choice,list:LIST,picker:PICKER});
  return (await readInput(page)).slice(n);
}
function capturePng(dir,name,bytes){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],VIEW);
  fs.writeFileSync(path.join(dir,name),bytes);
  return {file:name,bytes:bytes.length,sha256:sha(bytes),dimensions:VIEW};
}

function prior(dir){
  const root=path.join(dir,'prior'), read=n=>file(path.join(root,n));
  assert.deepEqual(JSON.parse(read('archive-input.json')),{r1:BASE,r2:R2});
  const hashes={
    [HTML]:BASE.htmlSha256,'standalone-report.json':BASE.packSha256,
    [BROWSER_REPORT]:BASE.browserSha256,'r1-artifact-receipt.json':BASE.receiptSha256,
    'archived-raster-readback.json':R2.offlineReportSha256,'held-live-attribution-report.json':R2.liveReportSha256,
    'r2-artifact-receipt.json':R2.receiptSha256};
  for(const [n,h] of Object.entries(hashes))assert.equal(sha(read(n)),h);
  assert.equal(read(HTML).length,BASE.htmlBytes);assert.ok(BASE.htmlBytes<2_500_000);
  const rawPack=JSON.parse(read('standalone-report.json'));
  const r1=JSON.parse(read(BROWSER_REPORT)),r1ack=JSON.parse(read('r1-artifact-receipt.json'));
  const offline=JSON.parse(read('archived-raster-readback.json')),r2=JSON.parse(read('held-live-attribution-report.json')),r2ack=JSON.parse(read('r2-artifact-receipt.json'));
  assert.equal(rawPack.status,'PACKAGING_SCOPED_STANDALONE_HAN_PASS');
  assert.deepEqual([rawPack.source,rawPack.workflowSource,rawPack.run],[BASE.product,BASE.workflow,BASE.run]);
  assert.equal(rawPack.htmlSha256,BASE.htmlSha256);assert.equal(rawPack.rawHtmlBytes,BASE.htmlBytes);
  assert.equal(rawPack.approvedEmbeddedFont.sha256,BASE.fontSha256);assert.equal(rawPack.exactInertOfl.sha256,BASE.oflSha256);
  assert.equal(rawPack.actualAudit.unchangedOutsideFontLayer,true);
  assert.equal(rawPack.actualAudit.unchangedActualInertOflTemplate,true);
  assert.equal(r1.status,'FAILED_NOT_COUNTABLE');assert.equal(r1ack.browser.sha256,BASE.browserSha256);
  assert.equal(offline.status,'ARCHIVED_RAW_RASTER_HOLDS_ADJUDICATED_FONT_ATTRIBUTION_PENDING');
  assert.equal(r2.status,'FAILED_NOT_COUNTABLE');
  assert.deepEqual([r2.source,r2.workflowSource,r2.run],[BASE.product,R2.workflow,R2.run]);
  assert.equal(r2.archiveProofHash,R2.offlineReportSha256);
  assert.equal(r2ack.archive.sha256,R2.offlineReportSha256);assert.equal(r2ack.live.sha256,R2.liveReportSha256);
  assert.ok(offline.rejectionControls.neighborOnlyRejected&&offline.rejectionControls.clippedForegroundRejected&&
    offline.rejectionControls.crossingForegroundRejected&&offline.rejectionControls.incorrectDprRejected);
  assert.deepEqual(r2.holds.map(h=>[h.id,h.key,h.error]),CDP_CASES.map(([id])=>[id,'scenario',
    'cdpSession.send: Protocol error (DOM.querySelector): DOM Error while querying']));
  for(const [id,choice] of CDP_CASES){
    const earlier=r1.cases.find(c=>c.id===id), b=r2.cases.find(c=>c.id===id);
    assert.ok(earlier&&b);assert.equal(earlier.workbench.scenario,choice);assert.equal(b.before.scenario,choice);
    assert.deepEqual(earlier.events,b.trusted);
    assert.deepEqual(b.trusted,[{type:'pointerdown',id,trusted:true},{type:'click',id,trusted:true}]);
    assert.deepEqual(b.before.viewport,VIEW);assert.equal(b.before.dpr,1);assert.equal(b.before.time,0);
    assert.deepEqual(earlier.original,b.sourceOriginal);
    assert.equal(earlier.original.file,id+'-operation-page.png');
    const data=read(earlier.original.file);
    assert.equal(sha(data),earlier.original.sha256);assert.equal(data.length,earlier.original.bytes);
    const earlierCaption=earlier.dom.find(x=>x.key==='scenario'), r2Caption=b.held.find(x=>x.key==='scenario');
    assert.equal(earlierCaption.diagnostic.selector,R1_CAPTION);
    assert.equal(r2Caption.selector,R1_CAPTION);
    assert.equal(r2Caption.directLiveFonts,undefined);
    assert.equal(r2Caption.currentCss.actual,FIELDS.scenario.copy);
    for(const k of ['rect','range','panel','clips'])assert.deepEqual(r2Caption.currentCss[k],earlierCaption.diagnostic.layout[k]);
    const r=offline.rows.find(z=>z.id===id&&z.key==='scenario');
    assert.deepEqual(r.sourceOriginal,earlier.original);
    assert.equal(r.rasterProof.verifiedOriginalInk,true);
  }
  // Read back the successful historical gravity attestation without sampling
  // its pixels, asking for its font, or running any gravity check again.
  const recordedSpring=r2.cases.find(x=>x.id==='ideal-spring-oscillator');
  const oldG=recordedSpring.held.find(x=>x.key==='gravity');
  assert.equal(oldG.status,'EXACT_HELD_LABEL_FONT_AND_RASTER_PROVEN');
  assert.equal(oldG.provenFonts.approved,5);assert.equal(oldG.rasterProof.verifiedOriginalInk,true);
  const sg=recordedSpring.newOriginal;
  assert.equal(sg.file,'ideal-spring-oscillator-held-r2-page.png');
  assert.equal(sha(read(sg.file)),sg.sha256);
  return {root,read,r1,r2,offline,
    priorGravity:{run:R2.run,sourceOriginal:sg,approvedGlyphs:oldG.provenFonts.approved,state:'REUSED_EXACT_R2; not measured here'}};
}
function targetScenarioText(doc,pickerSelector,expected,captionSelector){
  const all=doc.querySelectorAll(pickerSelector);
  if(all.length!==1||all[0].tagName!=='SELECT')
    throw new Error('exact scenario picker must be a unique real SELECT');
  const picker=all[0], caption=picker.previousElementSibling;
  if(!caption||caption.tagName!=='SPAN'||caption.parentElement!==picker.parentElement
     ||picker.parentElement.firstElementChild!==caption||caption.nextElementSibling!==picker)
    throw new Error('scenario caption is not the direct first SPAN before the real picker');
  if(captionSelector&&doc.querySelector(captionSelector)!==caption)
    throw new Error('runtime native declaration/geometry selector identified a different SPAN');
  if(caption.childNodes.length!==1||caption.firstChild?.nodeType!==3||caption.firstChild.nodeValue!==expected)
    throw new Error('unexpected scenario caption label: need the sole exact direct eight-character Text');
  return caption.firstChild;
}
function requireScenarioFonts(rows,a){
  const spec=FIELDS.scenario;
  const chars=[...spec.copy];
  assert.equal(chars.length,8);assert.ok(chars.every(c=>/\p{Script=Han}/u.test(c)&&a.covered.has(c.codePointAt(0))));
  assert.ok(rows.length&&rows.every(f=>f.isCustomFont&&f.familyName===FONT&&f.postScriptName===PS),
    'unexpected glyph family on actual scenario author Text');
  const owned=rows.reduce((n,f)=>n+f.glyphCount,0);
  assert.equal(owned,8,'actual embedded Han count on the scenario direct Text is not 8');
  return {expectedApproved:8,approved:owned,actual:rows,attribution:'Runtime.evaluate direct author Text + DOM.requestNode + actual Chromium CSS fonts'};
}
function bindingRejections(a){
  const make=(opts={})=>{
    const label={nodeType:3,nodeValue:opts.label??FIELDS.scenario.copy};
    const group={},span={tagName:opts.tag??'SPAN',parentElement:group,childNodes:[label],firstChild:label};
    const select={tagName:'SELECT',parentElement:group,previousElementSibling:span};
    group.firstElementChild=opts.wrongFirst?{}:span;span.nextElementSibling=select;
    if(opts.extra)span.childNodes.push({nodeType:1});
    return {doc:{querySelectorAll:()=>opts.extraPicker?[select,{}]:[select],
      querySelector:()=>opts.wrongMatch?{}:span},label};
  };
  const valid=make(), call=m=>targetScenarioText(m.doc,PICKER,FIELDS.scenario.copy,CAPTION);
  assert.strictEqual(call(valid),valid.label);
  assert.throws(()=>call(make({tag:'DIV'})),/direct first SPAN/);
  assert.throws(()=>call(make({wrongFirst:true})),/direct first SPAN/);
  assert.throws(()=>call(make({wrongMatch:true})),/different SPAN/);
  assert.throws(()=>call(make({extraPicker:true})),/unique real SELECT/);
  assert.throws(()=>call(make({label:'沙箱力学积木情境'})),/unexpected scenario caption label/);
  assert.throws(()=>call(make({extra:true})),/unexpected scenario caption label/);
  const match={isCustomFont:true,familyName:FONT,postScriptName:PS,glyphCount:8};
  assert.equal(requireScenarioFonts([match],a).approved,8);
  assert.throws(()=>requireScenarioFonts([{...match,postScriptName:'Other'}],a),/unexpected glyph family/);
  assert.throws(()=>requireScenarioFonts([{...match,glyphCount:7}],a),/not 8/);
  assert.throws(()=>requireScenarioFonts([{...match,isCustomFont:false}],a),/unexpected glyph family/);
  return {wrongSiblingRejected:true,wrongLabelRejected:true,wrongFontRejected:true,wrongCountRejected:true,
    noArchiveMutation:true,scope:'Synthetic resolver/attribution rejection fixtures only, not browser evidence.'};
}
function legacyCaption(c){return c.dom.find(x=>x.key==='scenario').diagnostic.layout;}
function pickerEvidence(c){
  return {dpr:c.workbench.dpr,picker:c.nativeDiagnostic.host.rect,nativeFill:c.nativeDiagnostic.imageInk.backdrop.rgba.slice(0,3)};
}
function preflight(dir,r){
  const p=prior(dir),a=assets();
  r.retainedGravity=p.priorGravity;
  r.heldArchiveSource=R2;
  r.bindingRejections=bindingRejections(a);
  r.rows=[];
  for(const [id,choice] of CDP_CASES){
    const c=p.r1.cases.find(t=>t.id===id);
    const img=decodeProofPng(p.read(c.original.file));
    const pixels=adjudicate(img,legacyCaption(c),'scenario',pickerEvidence(c));
    const earlier=p.offline.rows.find(t=>t.id===id&&t.key==='scenario');
    assert.deepEqual(pixels,earlier.rasterProof);
    r.rows.push({id,choice,sourceOriginal:c.original,rasterProof:pixels,liveAttribution:'PENDING'});
  }
  assert.equal(r.rows.length,6);
  r.status=ARCHIVE_PASS;
  return p;
}

async function bindFont(cdp,diag){
  const spec=FIELDS.scenario;
  await cdp.send('DOM.getDocument',{depth:1,pierce:true});
  const expression='('+targetScenarioText.toString()+')(document,'+
    [PICKER,spec.copy,CAPTION].map(x=>JSON.stringify(x)).join(',')+')';
  const res=await cdp.send('Runtime.evaluate',{expression,returnByValue:false,includeCommandLineAPI:false,silent:true});
  assert.ok(!res.exceptionDetails&&res.result.objectId,'Runtime could not return the verified direct child Text');
  const oid=res.result.objectId;
  try{
    const decl=await cdp.send('Runtime.callFunctionOn',{objectId:oid,returnByValue:true,silent:true,
      functionDeclaration:String(function(font){
        const span=this.parentElement,d=this.ownerDocument,s=d.getElementById('pf-b4-standalone-han-style');
        const norm=x=>String(x??'').trim().replace(/^["']|["']$/g,'');
        const declared=[...s.sheet.cssRules].filter(r=>r.type===CSSRule.FONT_FACE_RULE&&norm(r.style.getPropertyValue('font-family'))===font)
          .map(r=>({family:norm(r.style.getPropertyValue('font-family')),
            nativeDataWoff2:r.style.getPropertyValue('src').includes('data:font/woff2;base64,')}));
        return {declared,actualCss:getComputedStyle(span).fontFamily,model:span.closest('[data-testid="singlefile-shell"]').dataset.modelId,
          fontMarker:d.querySelector('meta[name="pf-b4-standalone-han-sha256"]').content,
          oflMarker:d.querySelector('meta[name="pf-b4-standalone-han-ofl-sha256"]').content,
          documentFontLoaded:[...d.fonts].some(f=>norm(f.family)===font&&f.status==='loaded')};
      }),arguments:[{value:FONT}]});
    assert.ok(!decl.exceptionDetails&&decl.result.value);
    diag.declaration=decl.result.value;
    const {nodeId}=await cdp.send('DOM.requestNode',{objectId:oid});
    assert.ok(nodeId);
    const {node}=await cdp.send('DOM.describeNode',{nodeId,depth:0});
    assert.equal(node.nodeType,3);assert.equal(node.nodeValue,spec.copy);
    diag.actualNode={nodeType:node.nodeType,exactCopy:node.nodeValue};
    diag.fonts=(await cdp.send('CSS.getPlatformFontsForNode',{nodeId})).fonts;
  }finally{await cdp.send('Runtime.releaseObject',{objectId:oid}).catch(()=>{});}
}
function verifiedDeclaration(d){
  assert.deepEqual(d.declared,[{family:FONT,nativeDataWoff2:true}]);
  assert.equal(d.model,MODEL);
  assert.equal(d.fontMarker,BASE.fontSha256);assert.equal(d.oflMarker,BASE.oflSha256);
  assert.equal(d.documentFontLoaded,true);
  assert.ok(sameFamily(d.actualCss.split(',')[0]));
}
async function collect(page,cdp,id,choice,r,p,a,dir){
  const old=p.r1.cases.find(t=>t.id===id);
  const trust=await actualCaseSelect(page,id,choice), before=await holdContext(page);
  const raw=Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})).data,'base64');
  const row={id,choice,trusted:trust,before,
    sourceOriginal:old.original,freshOriginal:capturePng(dir,id+'-scenario-r3-page.png',raw),fresh:{}};
  r.cases.push(row);
  assert.deepEqual(trust,old.events);
  assert.equal(before.fileProtocol,'file:');assert.equal(before.model,MODEL);
  assert.deepEqual(before.viewport,VIEW);assert.equal(before.dpr,1);
  assert.equal(before.time,0);assert.equal(before.transport,'运行');assert.deepEqual(before.scroll,[0,0,0]);
  assert.equal(before.scenario,choice);assert.deepEqual(before.selected,[id]);
  assert.deepEqual(before.neighboringPicker,pickerEvidence(old).picker);
  assert.deepEqual(before.nativeFill,pickerEvidence(old).nativeFill);
  try{
    row.fresh.geometry=await observeDom(page,CAPTION);
    // Read it before raster predicates so genuine font evidence is retained even
    // if an independent frame or placement guard finds a new hold.
    await bindFont(cdp,row.fresh);
  }finally{write(dir,id+'-scenario-r3-pre-gate.json',row);}
  verifiedDeclaration(row.fresh.declaration);
  row.provenFonts=requireScenarioFonts(row.fresh.fonts,a);
  const priorGeometry=legacyCaption(old), g=row.fresh.geometry;
  for(const key of ['rect','range','panel','clips'])assert.deepEqual(g[key],priorGeometry[key],'changed actual label placement: '+key);
  row.rasterProof=adjudicate(decodeProofPng(raw),g,'scenario',
    {dpr:before.dpr,picker:before.neighboringPicker,nativeFill:before.nativeFill});
  assert.deepEqual(await holdContext(page),before,'selected paused viewport changed around capture or attribution');
  row.status='EXACT_SCENARIO_DECLARATION_FONT_AND_RASTER_PROVEN';
}
async function live(dir,r){
  const p=prior(dir),a=assets(), filePre=path.join(dir,'scenario-binding-preflight.json'), pre=json(filePre);
  assert.equal(pre.status,ARCHIVE_PASS);
  assert.deepEqual([pre.source,pre.workflowSource,pre.run,pre.verifierSha256],[r.source,r.workflowSource,r.run,r.verifierSha256]);
  assert.equal(pre.rows.length,6);assert.ok(pre.bindingRejections.wrongSiblingRejected&&pre.bindingRejections.wrongLabelRejected&&pre.bindingRejections.wrongFontRejected);
  r.preflightHash=sha(file(filePre));
  r.retainedGravity=p.priorGravity;
  r.systemProfile=latinOnly(a);r.holds=[];
  r.fileReads=[];r.otherFileReads=[];r.httpAttempts=[];r.pageErrors=[];
  const entry=process.env.PHYSFORGE_PLAYWRIGHT_ENTRY,chrome=process.env.PHYSFORGE_CHROME;
  assert.ok(path.isAbsolute(entry??'')&&fs.existsSync(entry));
  assert.ok(path.isAbsolute(chrome??'')&&fs.existsSync(chrome));
  assert.equal(json(path.join(path.dirname(entry),'package.json')).version,'1.65.1');
  const {chromium}=await import(pathToFileURL(entry)),sink=await denyNetwork();
  const url=pathToFileURL(path.join(p.root,HTML)).href;
  let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:chrome,
      env:{...process.env,FONTCONFIG_FILE:process.env.FONTCONFIG_FILE},
      args:['--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-sync',
        '--proxy-server='+sink.origin,'--proxy-bypass-list=<-loopback>']});
    const ctx=await browser.newContext({viewport:{width:VIEW[0],height:VIEW[1]},deviceScaleFactor:1,
      locale:'zh-CN',offline:true,serviceWorkers:'block'});
    await ctx.route(/^https?:\/\//,route=>route.abort('internetdisconnected'));
    await ctx.addInitScript(observeSelections);
    ctx.on('request',req=>{
      const u=new URL(req.url());
      if(/^https?:$/.test(u.protocol))r.httpAttempts.push(u.origin+u.pathname);
      if(u.protocol==='file:')(u.href===url?r.fileReads:r.otherFileReads).push(req.resourceType());
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>r.pageErrors.push(error.message));
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Runtime.enable');await cdp.send('DOM.enable');await cdp.send('CSS.enable');
    r.browser=await cdp.send('Browser.getVersion');
    await page.goto(url,{waitUntil:'load'});
    r.observedNavigation=await page.evaluate(()=>({protocol:location.protocol,origin:location.origin,
      navigation:performance.getEntriesByType('navigation')[0]?.name??null}));
    assert.equal(r.observedNavigation.protocol,'file:');assert.equal(r.observedNavigation.navigation,url);
    assert.equal(page.url(),url);assert.equal((await cdp.send('Page.getFrameTree')).frameTree.frame.url,url);
    r.remoteHttpHardDenied=true;
    await page.waitForFunction(f=>[...document.fonts].some(x=>x.status==='loaded'&&x.family.trim().replace(/^["']|["']$/g,'')===f),FONT);
    for(const [id,choice] of CDP_CASES){
      try{await collect(page,cdp,id,choice,r,p,a,dir);}
      catch(e){r.holds.push({id,key:'scenario',error:String(e.message??e)});}
    }
    r.backgroundProxyDenials={...sink.denied};
    assert.deepEqual(r.httpAttempts,[]);assert.deepEqual(r.otherFileReads,[]);assert.deepEqual(r.pageErrors,[]);
    assert.deepEqual(r.holds,[],'held scenario captions remain unclosed');
    assert.equal(r.cases.length,6);
    assert.ok(r.cases.every(c=>c.status==='EXACT_SCENARIO_DECLARATION_FONT_AND_RASTER_PROVEN'));
    r.sixScenarioOnly=true;r.status=FILE_PASS;
  }finally{await browser?.close();await sink.close();}
}
async function main(){
  const [mode,dirArg]=process.argv.slice(2);
  assert.ok(['archive','browser'].includes(mode)&&dirArg&&process.argv.length===4);
  const dir=path.resolve(dirArg);fs.mkdirSync(dir,{recursive:true});
  const target=mode==='archive'?'scenario-binding-preflight.json':'scenario-only-live-report.json';
  const r={status:'INCOMPLETE',scope:'Only six paused scenario author captions on exact archived B4 HTML',
    excluded:'No build, no native option attribution, no gravity replay, no other controls, bodies, physics, dynamic or broader signoff.',
    r1:BASE,r2:R2,noBuild:true,cases:[]};
  try{
    Object.assign(r,context());
    if(mode==='archive')preflight(dir,r);else await live(dir,r);
  }catch(e){r.status='FAILED_NOT_COUNTABLE';r.error=String(e.message??e);process.exitCode=1;}
  finally{write(dir,target,r);console.log(JSON.stringify({mode,status:r.status,error:r.error}));}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
