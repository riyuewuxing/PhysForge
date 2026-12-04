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
const BROWSER_REPORT='file-url-visible-operation-han-report.json';
const FILE_PASS='STANDALONE_B4_VISIBLE_OPERATION_HAN_R2_SEVEN_HOLDS_CLOSED';
const ARCHIVE_PASS='ARCHIVED_RAW_RASTER_HOLDS_ADJUDICATED_FONT_ATTRIBUTION_PENDING';
const STEM='apps/singlefile-exporter/typography/b4-standalone-han';
const SHELL='[data-testid="singlefile-shell"]', PANEL='[data-testid="sf-parameter-panel"]',
  LIST='[data-testid="sf-preset-list"]', PICKER=PANEL+' select:has(option[value="atwood-constrained"])';
const CAPTION=PANEL+' div:has(> select:has(option[value="atwood-constrained"])) > span:first-child';
const GRAVITY=PANEL+' div:has(> input[data-testid="sf-param-gravity"]) > div:first-child > span:first-child';
const CDP_CASES=[
  ['atwood-udwadia-analytical','atwood-constrained'],['elastic-equal-mass','elastic-collision'],
  ['inelastic-collision','elastic-collision'],['incline-slide-impact','incline-slide'],
  ['newtons-cradle-chain','newtons-cradle'],['ideal-spring-oscillator','spring-oscillator'],
];
const FIELDS={
  scenario:{selector:CAPTION,copy:'沙箱力学积木场景',hn:8,oldError:'actual text pixels or clear screenshot collar not established'},
  gravity:{selector:GRAVITY,copy:'重力加速度 g',hn:5,oldError:'actual glyph ink outside visible bounds'},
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
function prior(dir){
  const root=path.join(dir,'prior'), read=n=>file(path.join(root,n));
  assert.deepEqual(JSON.parse(read('archive-input.json')),BASE);
  const h=read(HTML), p=read('standalone-report.json'), b=read(BROWSER_REPORT), a=read('artifact-receipt.json');
  assert.equal(h.length,BASE.htmlBytes);assert.equal(sha(h),BASE.htmlSha256);
  assert.equal(sha(p),BASE.packSha256);assert.equal(sha(b),BASE.browserSha256);assert.equal(sha(a),BASE.receiptSha256);
  const pack=JSON.parse(p), old=JSON.parse(b), ack=JSON.parse(a);
  assert.equal(pack.status,'PACKAGING_SCOPED_STANDALONE_HAN_PASS');
  assert.equal(pack.rawHtmlBytes,BASE.htmlBytes);assert.equal(pack.htmlSha256,BASE.htmlSha256);
  assert.equal(pack.actualAudit.unchangedOutsideFontLayer,true);
  assert.equal(pack.actualAudit.unchangedActualInertOflTemplate,true);
  assert.deepEqual([pack.source,pack.workflowSource,pack.run],[BASE.product,BASE.workflow,BASE.run]);
  assert.equal(old.status,'FAILED_NOT_COUNTABLE');
  assert.deepEqual([old.source,old.workflowSource,old.run],[BASE.product,BASE.workflow,BASE.run]);
  assert.equal(ack.browser.sha256,BASE.browserSha256);assert.equal(ack.packaging.sha256,BASE.packSha256);
  assert.equal(old.holds.length,7);assert.equal(old.cases.length,6);assert.equal(ack.originals.length,6);
  const keys=CDP_CASES.flatMap(([id])=>[[id,'scenario'],...(id==='ideal-spring-oscillator'?[[id,'gravity']]:[])]);
  assert.deepEqual(old.holds.map(h=>[h.id,h.key]).sort(),keys.sort());
  for(const h of old.holds)assert.equal(h.error,FIELDS[h.key].oldError);
  for(const [id,choice] of CDP_CASES){
    const c=old.cases.find(c=>c.id===id);
    assert.ok(c);
    assert.deepEqual(c.events,[{type:'pointerdown',id,trusted:true},{type:'click',id,trusted:true}]);
    assert.deepEqual(c.workbench.viewport,VIEW);assert.equal(c.workbench.dpr,1);
    assert.equal(c.workbench.displayedTime,0);assert.deepEqual(c.workbench.scroll,[0,0,0]);
    assert.equal(c.workbench.scenario,choice);assert.deepEqual(c.workbench.selected,[id]);
    assert.equal(c.original.file,id+'-operation-page.png');
    const rgb=read(c.original.file);
    assert.equal(sha(rgb),c.original.sha256);assert.equal(rgb.length,c.original.bytes);
    assert.ok(ack.originals.some(p=>p.sha256===c.original.sha256&&p.file===c.original.file));
    assert.deepEqual([rgb.readUInt32BE(16),rgb.readUInt32BE(20)],VIEW);
    for(const item of old.holds.filter(h=>h.id===id)){
      const t=c.dom.find(t=>t.key===item.key);
      assert.ok(t?.diagnostic?.layout&&t.diagnostic.imageInk);
      assert.equal(t.fontProof,undefined,'no live glyph attribution was archived for this hold');
      assert.deepEqual(t.diagnostic.sourceOriginal,c.original);
    }
  }
  return {root,old,pack,read};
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
function archivedLayout(c,key){
  const cell=c.dom.find(d=>d.key===key);
  assert.equal(cell.diagnostic.selector,FIELDS[key].selector);
  assert.equal(cell.diagnostic.expected,FIELDS[key].copy);
  return cell.diagnostic.layout;
}
function pickerEvidence(c){
  const n=c.nativeDiagnostic;
  assert.equal(c.native.placement.fullTextFits,true);
  const paint=n.imageInk.backdrop;
  assert.equal(paint.rgba[3],255);assert.ok(n.host.rect);
  return {dpr:c.workbench.dpr,picker:n.host.rect,nativeFill:paint.rgba.slice(0,3)};
}
function cloneImage(i){return {...i,pixels:Buffer.from(i.pixels)};}
function setPixel(i,x,y,values){
  const k=(y*i.width+x)*i.channels;
  for(let c=0;c<3;c++)i.pixels[k+c]=values[c];
}
function rejectionControls(p){
  const c=p.old.cases.find(c=>c.id==='elastic-equal-mass');
  const a=decodeProofPng(p.read(c.original.file)), g=archivedLayout(c,'scenario'), e=pickerEvidence(c);
  const res=adjudicate(a,g,'scenario',e), s=res.scan;
  const noInk=cloneImage(a), clipped=cloneImage(a), crossing=cloneImage(a);
  const before=Math.ceil(e.picker.y-0.5);
  for(let y=s.y;y<before;y++)for(let x=s.x;x<s.x+s.width;x++)
    setPixel(noInk,x,y,g.backdrop.rgba);
  assert.throws(()=>adjudicate(noInk,g,'scenario',e),/no own glyph ink/);
  setPixel(clipped,Math.floor(g.rect.x)-1,res.textInkPixelRect.y+1,[241,245,249]);
  assert.throws(()=>adjudicate(clipped,g,'scenario',e),/clipped or outside/);
  setPixel(crossing,Math.floor(g.rect.x)+10,before,[241,245,249]);
  assert.throws(()=>adjudicate(crossing,g,'scenario',e),/bright or out-of-band/);
  assert.throws(()=>adjudicate(a,g,'scenario',{...e,dpr:2}),/DPR 1/);
  assert.equal(sha(p.read(c.original.file)),c.original.sha256);
  return {neighborOnlyRejected:true,clippedForegroundRejected:true,crossingForegroundRejected:true,incorrectDprRejected:true,
    appliedOnlyToInMemoryClonesOrGeometry:true,scope:'All modified cases are deliberately synthetic rejection controls; originals were not rewritten.'};
}
function archiveReadback(dir,r){
  const p=prior(dir);
  r.archivedOriginals=p.old.cases.map(c=>c.original);
  r.rows=[];
  for(const [id,choice] of CDP_CASES){
    const c=p.old.cases.find(t=>t.id===id), e=pickerEvidence(c), img=decodeProofPng(p.read(c.original.file));
    for(const key of id==='ideal-spring-oscillator'?['scenario','gravity']:['scenario']){
      const g=archivedLayout(c,key), pixelProof=adjudicate(img,g,key,e);
      r.rows.push({id,choice,key,sourceOriginal:c.original,previousEvents:c.events,recordedCssLine:g.rect,
        rasterProof:pixelProof,cdpGlyphAttribution:'NOT_RECORDED_IN_R1; live direct author Text attribution still pending'});
    }
  }
  assert.equal(r.rows.length,7);
  r.rejectionControls=rejectionControls(p);
  r.status=ARCHIVE_PASS;
  return p;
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
async function directFont(cdp,spec){
  const {root}=await cdp.send('DOM.getDocument',{depth:1,pierce:true});
  const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector:spec.selector});
  assert.ok(nodeId);
  const n=(await cdp.send('DOM.describeNode',{nodeId,depth:1})).node;
  const ts=(n.children??[]).filter(t=>t.nodeType===3&&normalize(t.nodeValue)===spec.copy);
  assert.equal(ts.length,1,'the missing font attestation must use real direct author Text');
  const {nodeIds}=await cdp.send('DOM.pushNodesByBackendIdsToFrontend',{backendNodeIds:[ts[0].backendNodeId]});
  assert.ok(nodeIds[0]);
  const d=(await cdp.send('DOM.describeNode',{nodeId:nodeIds[0],depth:0})).node;
  assert.equal(d.nodeType,3);assert.equal(normalize(d.nodeValue),spec.copy);
  return (await cdp.send('CSS.getPlatformFontsForNode',{nodeId:nodeIds[0]})).fonts;
}
function countGlyphs(rows,spec,a){
  const chars=[...spec.copy];
  const accepted=rows.filter(f=>f.isCustomFont&&f.familyName===FONT&&f.postScriptName===PS);
  const latin=rows.filter(f=>!f.isCustomFont&&f.familyName==='DejaVu Sans'&&/^DejaVuSans(?:-Bold)?$/.test(f.postScriptName));
  assert.ok(chars.filter(c=>/\p{Script=Han}/u.test(c)).every(c=>a.covered.has(c.codePointAt(0))));
  assert.equal(chars.filter(c=>a.covered.has(c.codePointAt(0))).length,spec.hn);
  assert.equal(accepted.length+latin.length,rows.length);
  const sum=r=>r.reduce((a,b)=>a+b.glyphCount,0), count=sum(accepted);
  assert.equal(count,spec.hn,'exact live author Text did not use the expected embedded approved font count');
  assert.ok(sum(latin)<=chars.length-count);
  return {expectedApproved:spec.hn,approved:count,latin:sum(latin),actual:rows,attribution:'actual unique direct author Text via Chromium CDP'};
}
async function collectHeld(page,cdp,id,choice,r,p,a,dir){
  const old=p.old.cases.find(t=>t.id===id);
  const trusted=await actualCaseSelect(page,id,choice), before=await holdContext(page);
  const raw=Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false})).data,'base64');
  const pageProof={id,choice,sourceOriginal:old.original,
    newOriginal:capturePng(dir,id+'-held-r2-page.png',raw),trusted,before,held:[]};
  r.cases.push(pageProof);
  assert.deepEqual(trusted,old.events);
  assert.equal(before.fileProtocol,'file:');assert.equal(before.model,MODEL);
  assert.deepEqual(before.viewport,VIEW);assert.equal(before.dpr,1);
  assert.equal(before.time,0);assert.equal(before.transport,'运行');assert.deepEqual(before.scroll,[0,0,0]);
  assert.equal(before.scenario,choice);assert.deepEqual(before.selected,[id]);
  assert.deepEqual(before.neighboringPicker,old.nativeDiagnostic.host.rect);
  assert.deepEqual(before.nativeFill,pickerEvidence(old).nativeFill);
  const img=decodeProofPng(raw);
  for(const key of id==='ideal-spring-oscillator'?['scenario','gravity']:['scenario']){
    const spec=FIELDS[key];
    const h={key,selector:spec.selector,copy:spec.copy};pageProof.held.push(h);
    try{
      assert.equal(await page.locator(spec.selector).count(),1);
      h.currentCss=await observeDom(page,spec.selector);
      h.directLiveFonts=await directFont(cdp,spec);
      write(dir,id+'-'+key+'-live-pre-gate.json',{...h,sourceOriginal:old.original,newOriginal:pageProof.newOriginal});
      h.provenFonts=countGlyphs(h.directLiveFonts,spec,a);
      const earlier=archivedLayout(old,key);
      for(const k of ['rect','range','panel','clips'])assert.deepEqual(h.currentCss[k],earlier[k],'different actual viewport line placement: '+k);
      h.rasterProof=adjudicate(img,h.currentCss,key,{dpr:before.dpr,picker:before.neighboringPicker,nativeFill:before.nativeFill});
      h.status='EXACT_HELD_LABEL_FONT_AND_RASTER_PROVEN';
    }catch(e){h.error=String(e.message??e);r.holds.push({id,key,error:h.error});}
  }
  assert.deepEqual(await holdContext(page),before,'selection/t=0/viewport changed around the real frame and CDP observations');
}
async function live(dir,r){
  const p=prior(dir),a=assets();
  const archiveName=path.join(dir,'archived-raster-readback.json'), proof=json(archiveName);
  assert.equal(proof.status,ARCHIVE_PASS);
  assert.deepEqual([proof.source,proof.workflowSource,proof.run,proof.verifierSha256],[r.source,r.workflowSource,r.run,r.verifierSha256]);
  assert.equal(proof.rows.length,7);
  assert.ok(proof.rejectionControls.neighborOnlyRejected&&proof.rejectionControls.clippedForegroundRejected&&proof.rejectionControls.incorrectDprRejected);
  r.archiveProofHash=sha(file(archiveName));
  r.originalsAlreadyArchived=p.old.cases.map(c=>c.original);
  r.status='ACTUAL_LIVE_ATTRIBUTION_PENDING';
  r.systemProfile=latinOnly(a);r.holds=[];
  r.fileReads=[];r.otherFileReads=[];r.httpAttempts=[];r.pageErrors=[];
  const entry=process.env.PHYSFORGE_PLAYWRIGHT_ENTRY,chrome=process.env.PHYSFORGE_CHROME;
  assert.ok(path.isAbsolute(entry??'')&&fs.existsSync(entry));
  assert.ok(path.isAbsolute(chrome??'')&&fs.existsSync(chrome));
  assert.equal(json(path.join(path.dirname(entry),'package.json')).version,'1.65.1');
  const {chromium}=await import(pathToFileURL(entry)), sink=await denyNetwork();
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
    page.on('pageerror',e=>r.pageErrors.push(e.message));
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('DOM.enable');await cdp.send('CSS.enable');
    r.browser=await cdp.send('Browser.getVersion');
    await page.goto(url,{waitUntil:'load'});
    r.observedNavigation=await page.evaluate(()=>({protocol:location.protocol,origin:location.origin,
      navigation:performance.getEntriesByType('navigation')[0]?.name??null}));
    assert.equal(r.observedNavigation.protocol,'file:');assert.equal(r.observedNavigation.navigation,url);
    assert.equal(page.url(),url);assert.equal((await cdp.send('Page.getFrameTree')).frameTree.frame.url,url);
    r.remoteHttpHardDenied=true;
    await page.waitForFunction(f=>[...document.fonts].some(x=>x.status==='loaded'&&x.family.trim().replace(/^["']|["']$/g,'')===f),FONT);
    for(const [id,choice] of CDP_CASES){
      try{await collectHeld(page,cdp,id,choice,r,p,a,dir);}
      catch(e){r.holds.push({id,key:'held-case-context',error:String(e.message??e)});}
    }
    r.backgroundProxyDenials={...sink.denied};
    assert.deepEqual(r.httpAttempts,[]);assert.deepEqual(r.otherFileReads,[]);assert.deepEqual(r.pageErrors,[]);
    assert.deepEqual(r.holds,[],'held live author labels remain unclosed');
    assert.equal(r.cases.length,6);
    const held=r.cases.flatMap(c=>c.held);
    assert.equal(held.length,7);
    assert.ok(held.every(h=>h.status==='EXACT_HELD_LABEL_FONT_AND_RASTER_PROVEN'));
    r.liveAuthorFontsProven=held.length;
    r.status=FILE_PASS;
  }finally{await browser?.close();await sink.close();}
}
async function main(){
  const [mode,dirArg]=process.argv.slice(2);
  assert.ok(['archive','browser'].includes(mode)&&dirArg&&process.argv.length===4);
  const dir=path.resolve(dirArg);fs.mkdirSync(dir,{recursive:true});
  const target=mode==='archive'?'archived-raster-readback.json':'held-live-attribution-report.json';
  const r={status:'INCOMPLETE',scope:'Archived B4 t=0 operation DOM; only six scenario captions and Spring gravity',
    excluded:'No new export or unrelated controls, no native option attribution, no body/physics or dynamic replay, no broader signoff.',
    exactApprovedArchive:BASE,noBuild:true,cases:[]};
  try{
    Object.assign(r,context());
    if(mode==='archive')archiveReadback(dir,r);else await live(dir,r);
  }catch(e){r.status='FAILED_NOT_COUNTABLE';r.error=String(e.message??e);process.exitCode=1;}
  finally{write(dir,target,r);console.log(JSON.stringify({mode,status:r.status,error:r.error}));}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
