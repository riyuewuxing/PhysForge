import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const source='444296688798939f0b646ca972f719587d3f6dcd',model='optics-wave-interference',preset='wedge-zero-angle';
const script='scripts/requalification-o01-zero-contact-native-r2.mjs',workflow='.github/workflows/v4-o01-zero-contact-native-r2.yml';
const out='artifacts/requalification-o01-zero-contact-native-r2',dist='apps/web/dist',stamp='t02-build-provenance.json';
const viewport=[1024,576,2],pngSize=[2048,1152],ticks=['0.0','5.0','10.0','15.0','20.0'];
const exactPaths={
  'simulations/optics-wave-interference/plugin.ts':'c0a340ab4ca9a4bd7c4f0e78571171b9676f4eb5',
  'simulations/optics-wave-interference/sceneGeometry.ts':'ba3c79811da75305088087c0ca8ec9897683646f',
  'simulations/optics-wave-interference/sceneGeometry.zeroContact.test.ts':'e79a8a52c118f2ed2bc9ff8a5c1a977d4bca86b5',
  'simulations/optics-wave-interference/flatContactCaptions.ts':'7fd509f2b7e6de97ddc31f64f01647bc16942b5b',
  'simulations/optics-wave-interference/flatContactCaptions.test.ts':'401bfdad9948d3a3395732d2dbc444e21119e627',
  'simulations/optics-wave-interference/engine.ts':'d367b362ea9024128a56a06e35942a9fe539c27a',
  'simulations/optics-wave-interference/presets.ts':'c5eff48375cfe37128e4cceb4176df68e4c65ee6',
  'packages/sim-sdk/src/visualKit.ts':'fd2964fd757e77b2473f167a4df79a81a3540832',
  'apps/web/src/components/SimulationStage.tsx':'b87318a94b46938ce358726d8dac6547d1bba130',
  'apps/web/src/components/KatexFormulaCard.tsx':'975dc69f6fff714695b116ce0f154febaf6493f2',
  'scripts/visual-audit.mjs':'0d9a4a2978774de326ff8d2836a24884a941e6bb'
};
const reused={
  directed:{source:'e9fdce528c1aebd1e801fb43bc7727d615cbed01',run:47084119564,artifact:15705854936,
    zip:'0fd8f10ebc1d383e345c393eae452694311b99780d0861ca388240dea6b9fee4',
    report:'230769e54dda27633f01e20c3a23588dd67f4e9f6171527b1c702bc3b150d95d',
    original:'fbc0988a5d28ab2b3d9eea515ba894c5058ad6c4072a9ee1e7f60dea69ef15f0',
    scope:'actual 1440×900 uniform dark case; old first lifted x tick 27 CSS px; not replayed'},
  boundary:{source:'e01c4f0ac045b1271dd9f03732647743e2cc57f5',run:46931703389,artifact:15634478330,
    zip:'3869d19c365902043445164eac1bb40699c9e886df831fdc7006fae71405766f',
    report:'08ae42b55958c1aef0737c35b079e4f1627c8c5a7744fb47ccf222541be90887',
    original:'9c1f93b32321568421e3e5084e026745d925cc25aa252b73826caf7dd34f2d8a',
    scope:'actual 1920×1080 λ589→595→589, all original x ticks aligned; not replayed'},
  emeraldPalette:{run:47276885407,artifact:15814237017,original:'83a9184edf0ac40a8363f54ae671771ff56755af114ad2829260ee7e9d446756',
    scope:'375 opaque pixels at RGB(94,233,181) in the shared StageFormulaReadouts emerald-300 glyphs only; no Newton replay'},
};
const prior={
  run:47286456169,artifact:15817233267,name:'v4-O01-compact-zero-contact-42f252a7',
  zip:'399bd54c34223fe5cade137756c8ea5e6f52c9974465d6d211a63196c247c529',
  product:'42f252a718f117964da8bad26f4cf97d9f680027',
  head:'406c67ccd30266542d3ad9cfdf62a2748f6536d6',
  report:'8c86551ca53dad54263eb4aeea071f3b1955260ddfc161dbd48e30c22aa24f1e',
  original:'c88cb7bae111d14cdc260b7706d5349989638a1e9d5214b90f98f57d645b3c22',
  file:'wedge-zero-angle--1024x576-dpr2.png',bytes:1273232,entries:12,
};
const fontPins={run:47230312704,id:15785562503,name:'requalification-runner-fonts',
  zip:'733c9bfd5a33f2de819501d80cfa597baf5ca3d2e46ec0a31cfb6bc34c245254',
  ttc:'b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a'};
const palette={
  neutral:{hex:'#cbd5e1',rgb:[203,213,225],max:38,sum:90},
  cyan:{hex:'#67e8f9',rgb:[103,232,249],max:42,sum:100},
  amber:{hex:'#fbbf24',rgb:[251,191,36],max:42,sum:100},
  formula:{cssClass:'text-emerald-300',rgb:[94,233,181],max:38,sum:90},
};
const labels={
  contact:{text:'理想平行接触 · h(x) ≡ 0',role:'neutral'},angle:{text:'α=0.000°  n=1.00',role:'neutral'},
  gap:{text:'h(10 mm) = 0.00 μm',role:'neutral'},left:{text:'左端',role:'neutral'},right:{text:'右端',role:'neutral'},
  patternLeft:{text:'x=0',role:'neutral'},patternRight:{text:'20 mm',role:'neutral'},patternTitle:{text:'等厚干涉俯视图',role:'neutral'},
  noPeriod:{text:'无有限周期间距',role:'cyan'},profile:{text:'I/I₀ · 中心截面',role:'neutral'},
  axis:{text:'x / mm',role:'neutral'},rail:{text:'波长 λ=589 nm',role:'amber'},scaleZero:{text:'0',role:'neutral'},
  scaleOne:{text:'1',role:'neutral'},...Object.fromEntries(ticks.map(x=>['x:'+x,{text:x,role:'neutral'}])),
};
const pureState={mode:'thin-film-wedge',wavelengthNm:589,refractiveIndexN2:1,wedgeAngleDeg:0,defectMode:'flat',
  halfWaveLoss:true,t:0,outerTime:0,centerIntensity:0};
const noFiniteTex='\\alpha=0,\\quad \\Delta x\\text{ undefined}';
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=p=>fs.readFileSync(p);
const json=p=>JSON.parse(read(p));
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const width=b=>b.right-b.left,height=b=>b.bottom-b.top;
const near=(a,b,tolerance,what)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tolerance,what+': '+a+' / '+b);
const gap=(a,b)=>Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom);
const inflate=(b,n)=>({left:b.left-n,right:b.right+n,top:b.top-n,bottom:b.bottom+n});
const contains=(a,b)=>[a.left,a.right,a.top,a.bottom].every(Number.isFinite)&&a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
const span=xs=>Math.max(...xs)-Math.min(...xs);
function verifyState(s){
  assert.ok(s,'No actual painted O01 state');
  for(const [k,v] of Object.entries(pureState))assert.equal(s[k],v,k);
  for(const k of ['wedgeFringeSpacingMm','fringeSpacingM'])assert.ok(!Object.hasOwn(s,k),'Undefined spacing must not be reported as a finite value: '+k);
}
function proveBuild(){
  const head=git('rev-parse','HEAD');
  assert.equal(head,process.env.GITHUB_SHA);assert.equal(git('merge-base',source,head),source);
  assert.deepEqual(git('diff','--name-only',source,head).split('\n'),[workflow,script]);
  for(const [p,b] of Object.entries(exactPaths))for(const c of [source,head])assert.equal(git('rev-parse',c+':'+p),b,p);
  for(const f of [script,workflow,'scripts/visual-audit.mjs','scripts/presentation-renderer-audit.mjs'])
    assert.deepEqual(read(f),execFileSync('git',['show',head+':'+f]),'Changed verified source: '+f);
  const inputs=json(path.join(out,'rehydrated-inputs.json')),pkg=inputs.dist,fonts=inputs.fonts;
  assert.ok(/^[1-9]\d+$/.test(String(pkg.id))&&/^[1-9]\d+$/.test(process.env.GITHUB_RUN_ID));
  assert.equal(String(pkg.id),process.env.O01_ZERO_DIST_ID);
  assert.equal(String(pkg.workflow_run.id),process.env.GITHUB_RUN_ID);
  assert.equal(pkg.name,'o01-zero-contact-header-exact-dist');
  assert.equal(pkg.digest,'sha256:'+process.env.O01_ZERO_DIST_DIGEST);
  assert.match(pkg.digest,/^sha256:[a-f0-9]{64}$/); assert.equal(pkg.expired,false);
  assert.equal(hash(read(process.env.O01_ZERO_DIST_ZIP)),process.env.O01_ZERO_DIST_DIGEST);
  assert.equal(fonts.id,fontPins.id); assert.equal(fonts.workflow_run.id,fontPins.run);
  assert.equal(fonts.name,fontPins.name);assert.equal(fonts.digest,'sha256:'+fontPins.zip);assert.equal(fonts.expired,false);
  assert.equal(hash(read(process.env.O01_ZERO_FONTS_ZIP)),fontPins.zip);
  assert.equal(hash(read(process.env.O01_ZERO_FONT_TTC)),fontPins.ttc);
  const raw=read(path.join(dist,stamp));
  assert.deepEqual(raw,read(path.join(out,'build','provenance.json')));
  const p=JSON.parse(raw);assert.equal(p.source,source);assert.equal(p.run,process.env.GITHUB_RUN_ID);
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name);assert.ok(e.isFile()||e.isDirectory());
    return e.isDirectory()?walk(f):e.name===stamp?[]:[[path.relative(dist,f),hash(read(f))]];
  });
  const members=walk(dist),index=read(path.join(dist,'index.html'));
  assert.equal(hash(index),p.indexSha256);
  assert.equal(hash(JSON.stringify(members)),p.distSha256);assert.equal(members.length,p.files);
  assert.ok(Number.isSafeInteger(p.entryGzipBytes)&&p.entryGzipBytes>0&&p.entryGzipBytes<350*1024);
  return {head,source,exactPaths,package:{id:pkg.id,digest:pkg.digest,stampSha256:hash(raw),...p},fonts:fontPins};
}

// Observes actual paints, without setting the store, viewport, clock, or any Canvas style.
function installTape({name,wanted}) {
  const get=id=>document.querySelector('[data-testid="'+id+'"]');
  const frames=new WeakMap(),events=[],mapped=Object.fromEntries(Object.entries(wanted).map(([k,v])=>[v.text,k]));
  const rect=e=>e?.getBoundingClientRect().toJSON()??null;
  const to=(m,x,y)=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
  const bounds=ps=>({left:Math.min(...ps.map(p=>p[0])),right:Math.max(...ps.map(p=>p[0])),
    top:Math.min(...ps.map(p=>p[1])),bottom:Math.max(...ps.map(p=>p[1]))});
  const box=(m,x,y,w,h)=>bounds([to(m,x,y),to(m,x+w,y),to(m,x,y+h),to(m,x+w,y+h)]);
  const isCanvas=c=>c?.dataset?.testid==='simulation-canvas'&&get('app-shell')?.dataset.modelId===name;
  let serial=0;
  const proto=CanvasRenderingContext2D.prototype;
  for(const op of ['fillRect','beginPath','moveTo','lineTo','stroke','fillText','drawImage','strokeRect']){
    const actual=proto[op];
    proto[op]=function(...args){
      const c=this.canvas;
      if(isCanvas(c)){
        const m=this.getTransform();
        if(op==='fillRect'&&args[0]===0&&args[1]===0&&Math.abs(m.a*args[2]-c.width)<2&&Math.abs(m.d*args[3]-c.height)<2)
          frames.set(c,{serial:++serial,text:{},legacyTexts:[],plane:[],ticks:[],path:[]});
        const f=frames.get(c);
        if(f&&!f.ended){
          if(op==='beginPath')f.path=[];
          if(op==='moveTo'||op==='lineTo')f.path.push(to(m,args[0],args[1]));
          if(op==='drawImage'&&args[0] instanceof HTMLCanvasElement&&args.length===5&&args[0].width>=32&&args[0].height>=32){
            f.pattern={box:box(m,...args.slice(1)),size:[args[0].width,args[0].height]};
          }
          if(op==='strokeRect'&&f.pattern&&!f.patternBorder)
            f.patternBorder={...box(m,...args),color:this.strokeStyle,half:this.lineWidth*Math.hypot(m.a,m.b)/2};
          if(op==='stroke'&&f.path.length){
            const g={...bounds(f.path),color:this.strokeStyle,half:this.lineWidth*Math.hypot(m.a,m.b)/2,count:f.path.length};
            const horizontal=g.count===2&&g.right-g.left>20&&g.bottom-g.top<.1;
            const at=w=>Math.abs(w-this.lineWidth)<.02;
            if(!f.pattern&&at(1.7)&&g.color==='#67e8f9'&&g.count===101)f.plane.push({...g,points:f.path.slice()});
            if(f.pattern&&!f.profile&&horizontal&&at(1)){
              if(g.color==='#cbd5e1'&&!f.base)f.base=g;
              if(g.color==='#334155'&&!f.top)f.top=g;
            }
            if(f.pattern&&at(1.6)&&g.color==='#67e8f9'&&g.count>=40)f.profile=g;
            if(f.profile&&!f.rail){
              if(at(1)&&g.color==='#cbd5e1'&&g.count===2&&g.right-g.left<.1&&g.bottom-g.top>1&&this.getLineDash().length===0)f.ticks.push(g);
              if(at(2)&&g.color==='#fbbf24'&&horizontal&&this.getLineDash().length===0)f.rail=g;
            }
          }
          if(op==='fillText'&&f.rail){
            const word=String(args[0]),key=mapped[word];
            if(word==='薄端'||word==='厚端'||word==='劈尖剖面 · 厚度夸大')f.legacyTexts.push(word);
            if(key){
              const q=this.measureText(word),p=to(m,args[1],args[2]);
              (f.text[key]??=[]).push({word,p,advance:q.width*Math.hypot(m.a,m.b),color:this.fillStyle,
                baseline:this.textBaseline,align:this.textAlign,font:Number(this.font.match(/([\d.]+)px/)?.[1])*Math.hypot(m.a,m.b),
                box:box(m,args[1]-q.actualBoundingBoxLeft,args[2]-q.actualBoundingBoxAscent,
                  q.actualBoundingBoxLeft+q.actualBoundingBoxRight,q.actualBoundingBoxAscent+q.actualBoundingBoxDescent)});
            }
            if(word.startsWith('波长 λ='))f.ended=true;
          }
        }
      }
      return actual.apply(this,args);
    };
  }
  for(const type of ['click','change'])document.addEventListener(type,e=>{
    const node=e.target,id=type==='click'?node?.closest?.('button')?.dataset.testid:node?.dataset?.testid;
    if(type==='change'&&id==='preset-select')events.push({type,id,value:node.value,trusted:e.isTrusted});
    if(type==='click'&&['btn-fullscreen-speech','btn-play-pause','btn-step','btn-tools-menu','btn-theme'].includes(id))
      events.push({type,id,value:null,trusted:e.isTrusted});
  },true);
  function capture(){
    const c=get('simulation-canvas'),f=c&&frames.get(c),state=c?.dataset.waveOpticsRendered;
    const panel=get('fullscreen-formula'),line=panel?.querySelector('[data-readout-id="wave-optics-eq"]');
    const math=line?.querySelector('.katex .katex-html');
    const names=['fullscreen-title','fullscreen-controls','fullscreen-formula','right-control-panel','stage-tool-dock'];
    const chrome=Object.fromEntries(names.flatMap(k=>{
      const node=get(k);if(!node)return [];
      const style=getComputedStyle(node),b=rect(node);
      return style.visibility==='visible'&&Number(style.opacity)>0&&b?.width>0&&b?.height>0?[[k,b]]:[];
    }));
    const selected=get('preset-select')?.value??null;
    let frame=null;
    if(f&&state){
      const {path,...paint}=f;
      frame={...paint,state:JSON.parse(state),canvas:rect(c),backing:[c.width,c.height],
        theme:document.documentElement.dataset.theme,chrome};
    }
    const formula={tex:line?.querySelector('annotation[encoding="application/x-tex"]')?.textContent??null,
      font:math?getComputedStyle(math).fontFamily:null,color:math?getComputedStyle(math).color:null,
      emerald:line?.classList.contains('text-emerald-300')??false,
      ink:rect(math),box:rect(line),overflow:line?line.scrollWidth>line.clientWidth+1:null,
      errors:panel?.querySelectorAll('.katex-error').length??null};
    const fonts={status:document.fonts.status,used:[...document.fonts].filter(x=>x.family.includes('KaTeX'))
      .map(x=>[x.family,x.style,x.weight,x.status])};
    const root=document.documentElement,v=window.visualViewport,scroll=document.scrollingElement??root;
    const lens={layout:[innerWidth,innerHeight,devicePixelRatio,scrollX,scrollY,root.clientWidth,root.clientHeight],
      visual:v?[v.width,v.height,v.pageLeft,v.pageTop,v.offsetLeft,v.offsetTop,v.scale]:null,
      content:[scroll.scrollWidth,scroll.scrollHeight]};
    return {frame,formula,fonts,lens,selected};
  }
  window.__o01ZeroProof={capture,events};
}
function samePaint(s){
  const {serial,...frame}=s.frame??{};
  return {...s,frame};  // The paint sequence number is the only ignored field.
}
function verifyViewport(s){
  assert.deepEqual(s.lens.layout,[1024,576,2,0,0,1024,576]);
  assert.deepEqual(s.lens.visual,[1024,576,0,0,0,0,1]);
  assert.deepEqual(s.lens.content,[1024,576]);
  const f=s.frame; assert.ok(f?.canvas?.width>0&&f.canvas?.height>0);
  near(f.backing[0]/f.canvas.width,2,.004,'Canvas backing X');
  near(f.backing[1]/f.canvas.height,2,.004,'Canvas backing Y');
}
const capture=p=>p.evaluate(()=>window.__o01ZeroProof.capture());
async function waitStable(p,want){
  return p.evaluate(async({tex,minimumMs,minimumFrames,boundMs})=>{
    const started=performance.now(),trail=[];
    let sig='',first=0,n=0,last=null,timer,done=false;
    return new Promise(resolve=>{
      function finish(ready){if(done)return;done=true;clearTimeout(timer);resolve({ready,trail,last});}
      function check(now){
        if(done)return;
        last=window.__o01ZeroProof.capture();
        const {frame,formula,fonts}=last;
        const good=frame?.ended&&frame.pattern?.box&&frame.chrome?.['fullscreen-formula']&&
          formula.tex===tex&&formula.ink?.width>0&&formula.ink?.height>0&&formula.font?.includes('KaTeX')&&
          fonts.status==='loaded'&&fonts.used.some(v=>v[3]==='loaded')&&fonts.used.every(v=>v[3]!=='error');
        const {serial,...paint}=frame??{};
        const next=good?JSON.stringify({...last,frame:paint}):'';
        if(!next||next!==sig||trail.length===0){
          if(trail.length<36)trail.push({at:now-started,good:!!good,serial,fonts:fonts.status,
            formula:frame?.chrome?.['fullscreen-formula']??null,tex:formula.tex,math:formula.ink,lens:last.lens});
          sig=next;first=now;n=next?1:0;
        }else n++;
        if(n>=minimumFrames&&now-first>=minimumMs)return finish(true);
        requestAnimationFrame(check);
      }
      timer=setTimeout(()=>finish(false),boundMs);
      document.fonts.ready.then(()=>requestAnimationFrame(check));
    });
  },{tex:want,minimumMs:130,minimumFrames:5,boundMs:7500});
}

function geometry(s){
  verifyState(s.frame.state);
  verifyViewport(s);
  const f=s.frame,c=f.canvas,dpr=viewport[2],sx=c.width/f.backing[0],sy=c.height/f.backing[1];
  assert.equal(f.theme,'chalkboard');assert.ok(f.ended);
  assert.deepEqual(f.legacyTexts,[],'No apparent thin/thick contrast in ideal contact');
  const convert=b=>({left:c.left+b.left*sx,right:c.left+b.right*sx,top:c.top+b.top*sy,bottom:c.top+b.bottom*sy});
  const pathBox=x=>inflate(convert(x),x.half*Math.max(sx,sy));
  const issues=[],probes=[],actual={};
  const require=(ok,kind,data={})=>{if(!ok)issues.push({kind,...data});};
  const plane=f.plane;assert.equal(plane.length,4,'Expected both physical contact paths and two material outlines');
  assert.deepEqual(plane[0].points,plane[1].points,'Two real interface strokes coincide along every recorded vertex');
  for(const [i,q] of plane.entries()){
    assert.equal(q.color,palette.cyan.hex);assert.equal(q.count,101);
    near(q.bottom,q.top,.15,'Flat physical interface/outline '+i);
    near(q.left,plane[0].left,.15,'Material extends over the same left point '+i);
    near(q.right,plane[0].right,.15,'Material extends over the same right point '+i);
  }
  const physicalLine=pathBox(plane[0]),moduleShape={};
  const {base,top,profile,pattern,patternBorder,rail}=f;
  assert.ok(base&&top&&profile&&pattern?.box&&patternBorder&&rail,'Missing actual rendered optical plot or rail');
  assert.equal(base.color,palette.neutral.hex);assert.equal(top.color,'#334155');
  assert.equal(profile.color,palette.cyan.hex);assert.equal(rail.color,palette.amber.hex);
  assert.equal(patternBorder.color,'#475569');
  const ppu=width(convert(base))/4;
  near(plane[0].left,plane[0].points[0][0],.15,'Actual contact stroke starts at the left endpoint');
  near(top.left,base.left,.15,'Plot left axis');near(top.right,base.right,.15,'Plot right axis');
  near((base.top-top.top)*sy,.76*ppu,.15,'The two intensity ordinates remain attached to the original profile span');
  near(profile.top,base.top,.15,'Zero-valued rendered profile on I=0 axis');
  near(profile.bottom,base.top,.15,'All real profile segments are on the same zero-intensity ordinate');
  near(profile.left,base.left,.15,'Physical curve left extents');near(profile.right,base.right,.15,'Physical curve right extents');
  near(width(convert(plane[0])),2.06*ppu,.15,'Unchanged apparatus subject width');
  near((plane[0].top-plane[2].top)*sy,.10*ppu,.15,'Upper substrate outline offset preserved');
  near((plane[3].top-plane[0].top)*sy,.10*ppu,.15,'Lower substrate outline offset preserved');
  const field=convert(pattern.box);
  for(const k of ['left','right','top','bottom'])near(field[k],convert(patternBorder)[k],.25,'Actual dark display rectangle '+k);
  near(pattern.size[0],Math.min(1600,Math.max(32,Math.ceil(width(pattern.box)))),1,'Raster X backing footprint');
  near(pattern.size[1],Math.min(1200,Math.max(32,Math.ceil(height(pattern.box)))),1,'Raster Y backing footprint');
  assert.ok(width(field)>145&&height(field)>75&&ppu>73,'Full invariant scene did not shrink to clear labels');
  const requiredChrome=['fullscreen-title','fullscreen-formula','fullscreen-controls'];
  for(const k of requiredChrome)assert.ok(f.chrome[k],'Missing actual chrome '+k);
  const visible={left:Math.max(0,c.left),right:Math.min(viewport[0],c.right),top:Math.max(0,c.top),bottom:Math.min(viewport[1],c.bottom)};
  const painted={field:pathBox(patternBorder),profile:pathBox(profile),contact:physicalLine,
    upper:pathBox(plane[2]),lower:pathBox(plane[3]),rail:pathBox(rail)};
  for(const [k,{text,role}] of Object.entries(labels)){
    const glyph=f.text[k];
    assert.equal(glyph?.length,1,'Expected one actual Canvas glyph: '+k);
    const g=glyph[0];
    assert.equal(g.word,text);assert.equal(g.color,palette[role].hex,'Canvas paint role '+k);
    near(g.font*sx,12,.1,'Actual CSS glyph size '+k);
    assert.equal(g.align,'center');assert.equal(g.baseline,'middle');
    const ink=convert(g.box);assert.ok(width(ink)>0&&height(ink)>0,'Actual glyph dimensions '+k);
    actual[k]={text,role,ink,x:c.left+g.p[0]*sx,y:c.top+g.p[1]*sy,advance:g.advance*sx};
    probes.push({key:'text:'+k,role,box:ink,min:k==='scaleZero'||k==='scaleOne'?4:6});
  }
  const chromeGaps={};
  for(const [item,b] of [...Object.entries(painted).map(([k,v])=>['shape:'+k,v]),
    ...Object.entries(actual).map(([k,v])=>['label:'+k,v.ink])]){
    require(contains(b,visible),'native-canvas-clip',{item,box:b});
    chromeGaps[item]=Object.fromEntries(Object.entries(f.chrome).map(([name,r])=>[name,gap(b,r)]));
    for(const [name,space] of Object.entries(chromeGaps[item]))require(space>=.5,'native-chrome-contact',{item,chrome:name,space});
  }
  const ls=Object.entries(actual);
  for(let i=0;i<ls.length;i++)for(let j=i+1;j<ls.length;j++){
    const [a,one]=ls[i],[b,two]=ls[j],space=gap(one.ink,two.ink);
    require(space>=.25,'native-label-contact',{a,b,space});
  }
  assert.equal(f.ticks.length,ticks.length,'Five real intact x axis marker strokes');
  const graph=convert(base),row=[],firstX=actual['x:0.0'];
  for(const [i,s] of f.ticks.entries()){
    const x=ticks[i],b=convert(s),q=actual['x:'+x];
    near(b.left,graph.left+ppu*i,.15,'Physical tick x '+x);
    near(b.top,graph.top,.15,'Physical tick start on real baseline '+x);
    near(b.bottom-b.top,.035*ppu,.15,'Physical tick length '+x);
    near(q.x,b.left,.15,'Label center stays attached to its physical tick '+x);
    near(q.y,graph.top+.11*ppu,.15,'Authored label baseline offset '+x);
    const rowGap=q.ink.top-b.bottom;
    require(rowGap>=1&&rowGap<=8,'tick-detached-or-touching',{tick:x,rowGap});
    row.push({tick:x,ink:q.ink,x:q.x,y:q.y,rowGap,stroke:b});
    // Use only the lower half of the neutral stroke, away from the real
    // cyan profile sharing the main y=0 line at the upper end.
    probes.push({key:'tick-stroke:'+x,role:'neutral',min:2,box:inflate({...b,top:(b.top+b.bottom)/2},.4)});
  }
  const rowSpread={baseline:span(row.map(x=>x.y)),top:span(row.map(x=>x.ink.top)),bottom:span(row.map(x=>x.ink.bottom))};
  for(const [name,v] of Object.entries(rowSpread))require(v<=1,'x-ticks-not-one-native-row',{name,observed:v,max:1});
  const columnWidth=Math.max(actual.scaleZero.advance,actual.scaleOne.advance);
  const separation=(columnWidth+firstX.advance)/2+12+3;
  const legacyX=graph.left-.13*ppu,fittedX=Math.min(legacyX,graph.left-separation);
  const nativeGutter={legacyX,fittedX,actualX:actual.scaleZero.x,requiredSeparation:separation,
    padRemaining:fittedX-(columnWidth+12)/2-c.left,scope:'untouched default camera; no user panning coverage'};
  require(nativeGutter.padRemaining>=8,'no-feasible-left-gutter-in-this-default-frame',nativeGutter);
  near(actual.scaleZero.x,nativeGutter.padRemaining>=8?fittedX:legacyX,.15,'Measured width-reserved ordinate column');
  near(actual.scaleOne.x,actual.scaleZero.x,.15,'Independent intensity 0/1 column remains tied');
  near(actual.scaleZero.y,graph.top,.15,'Actual intensity 0 ordinate');
  near(actual.scaleOne.y,convert(top).top,.15,'Actual intensity 1 ordinate');
  require(gap(actual.scaleZero.ink,firstX.ink)>=.5,'intensity-zero-touching-x-zero',{space:gap(actual.scaleZero.ink,firstX.ink)});
  for(const [key,box,role] of [['contact',physicalLine,'cyan'],['profile',painted.profile,'cyan'],
    ['rail',painted.rail,'amber']])probes.push({key:'stroke:'+key,role,box,min:18});
  const formula=s.formula;
  assert.equal(formula.tex,noFiniteTex);assert.equal(formula.emerald,true);
  assert.match(formula.font,/KaTeX/);assert.equal(formula.errors,0);
  require(!formula.overflow&&contains(formula.ink,f.chrome['fullscreen-formula']),'native-formula-clip',{formula});
  probes.push({key:'readout:undefined',role:'formula',box:formula.ink,min:50});
  moduleShape.field=field;moduleShape.pixelsPerDisplayUnit=ppu;
  return {actual,painted,moduleShape,chromeGaps,nativeGutter,rows:row,rowSpread,issues,probes,field,dpr};
}

function pngDimensions(b){
  assert.ok(b.length>=33&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.subarray(12,16).toString()==='IHDR');
  assert.equal(b.readUInt32BE(8),13);
  return [b.readUInt32BE(16),b.readUInt32BE(20)];
}
function archive(bytes,file,role) {
  fs.writeFileSync(path.join(out,file),bytes);  // Raw bytes survive even a wrong-size or failed gate.
  const receipt={file,role,sha256:hash(bytes),bytes:bytes.length};
  try{receipt.size=pngDimensions(bytes);}
  catch(e){receipt.headerError=String(e);}
  return receipt;
}
async function originalInk({encoded,probes,roles,field,dpr}){
  const raw=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
  const bitmap=await createImageBitmap(new Blob([raw],{type:'image/png'}));
  const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
  const ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('No original PNG decoder canvas');
  ctx.drawImage(bitmap,0,0);bitmap.close();
  const box=(r,expand=0)=>[Math.max(0,Math.floor(r.left*dpr)-expand),Math.max(0,Math.floor(r.top*dpr)-expand),
    Math.min(c.width,Math.ceil(r.right*dpr)+expand),Math.min(c.height,Math.ceil(r.bottom*dpr)+expand)];
  const seen=probes.map(({key,role,box:css,min})=>{
    const [l,t,r,b]=box(css,1),target=roles[role];
    if(!target)throw Error('Unknown expected color role '+role);
    if(l>=r||t>=b)return {key,role,min,native:[l,t,r,b],count:0};
    const rgba=ctx.getImageData(l,t,r-l,b-t).data;
    let count=0,left=r,right=l,top=b,bottom=t;
    for(let i=0;i<rgba.length;i+=4){
      if(rgba[i+3]!==255)continue;
      const d=target.rgb.map((v,j)=>Math.abs(v-rgba[i+j]));
      if(Math.max(...d)>target.max||d.reduce((v,w)=>v+w,0)>target.sum)continue;
      count++;const x=l+i/4%(r-l),y=t+Math.floor((i/4)/(r-l));
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return {key,role,min,native:[l,t,r,b],count,visibleInk:count?[left,top,right+1,bottom+1]:null};
  });
  // Inspect the real field's entire interior, not one arbitrary black dot.
  // Only the 3 CSS px around its intentionally drawn border are excluded.
  const [l,t,r,b]=box({left:field.left+3,right:field.right-3,top:field.top+3,bottom:field.bottom-3});
  if(l>=r||t>=b)throw Error('No clipped-in visible optical interior');
  const rgba=ctx.getImageData(l,t,r-l,b-t).data;
  let black=0,alphaOther=0,bright=0;
  for(let i=0;i<rgba.length;i+=4){
    const mx=Math.max(rgba[i],rgba[i+1],rgba[i+2]);
    if(rgba[i+3]!==255)alphaOther++;
    else if(mx<=3)black++;
    if(mx>12)bright++;
  }
  return {size:[c.width,c.height],seen,field:{native:[l,t,r,b],total:rgba.length/4,black,alphaOther,bright}};
}
function inkIssues(r){
  const issues=r.seen.filter(x=>x.count<x.min).map(x=>({kind:'missing-expected-native-ink',...x}));
  const f=r.field;
  if(f.total<=0||f.black/f.total<.995||f.alphaOther!==0||f.bright>0)
    issues.push({kind:'expected-opaque-uniform-dark-field-not-visible',...f});
  return issues;
}


function verifiedReference(){
  const inputs=json(path.join(out,'rehydrated-inputs.json')),m=inputs.baseline;
  assert.equal(m.id,prior.artifact);assert.equal(m.name,prior.name);
  assert.equal(m.workflow_run.id,prior.run);assert.equal(m.workflow_run.head_sha,prior.head);
  assert.equal(m.digest,'sha256:'+prior.zip);assert.equal(m.expired,false);
  const raw=read(process.env.O01_ZERO_PRIOR_ZIP);
  assert.equal(raw.length,prior.bytes);assert.equal(hash(raw),prior.zip);
  const root=process.env.O01_ZERO_PRIOR_ROOT,report=read(path.join(root,'report.json'));
  const native=read(path.join(root,prior.file));
  assert.equal(hash(report),prior.report);assert.equal(hash(native),prior.original);
  assert.deepEqual(pngDimensions(native),pngSize);
  const old=JSON.parse(report);
  assert.equal(old.product.source,prior.product);assert.equal(old.product.head,prior.head);
  assert.equal(old.product.package.run,String(prior.run));assert.equal(old.preset,preset);
  assert.equal(old.verdict,'HOLD_AUTHENTIC_SCOPED_ORIGINAL_RETAINED');
  assert.deepEqual(old.issues.map(i=>[i.kind,i.item,i.chrome]),[
    ['native-chrome-contact','label:contact','fullscreen-title'],
    ['native-chrome-contact','label:patternTitle','fullscreen-title']
  ]);
  assert.equal(old.originals.length,1);assert.equal(old.originals[0].sha256,prior.original);
  assert.deepEqual(samePaint(old.before),samePaint(old.after));
  verifyViewport(old.before);verifyState(old.before.frame.state);
  assert.equal(old.pixels.nativeRow.topCSS,0);assert.equal(old.pixels.nativeRow.bottomCSS,0);
  return old;
}

function measuredHeaderGaps(f,g){
  const {contact,patternTitle,angle}=g.actual,title=f.chrome['fullscreen-title'];
  assert.ok(title&&contact&&patternTitle&&angle&&g.painted.field&&g.painted.upper);
  return {
    contactBelowWholeTitle:contact.ink.top-title.bottom,
    patternBelowWholeTitle:patternTitle.ink.top-title.bottom,
    contactBeforeAngle:angle.ink.top-contact.ink.bottom,
    patternBeforeOpticalFrame:g.painted.field.top-patternTitle.ink.bottom,
    angleBeforePhysicalApparatus:g.painted.upper.top-angle.ink.bottom
  };
}

// Compare physically unchanged trace blocks, not a whole-frame image gold hash.
// The two captions and, preferably minimally, the angle/index row may translate in y only.
function compareHeaderProof(s,g,old){
  const f=s.frame,ref=old.before.frame,orig=old.layout,issues=[];
  const req=(ok,kind,detail)=>{if(!ok)issues.push({kind,...detail});};
  const header=['contact','patternTitle','angle','axis'],retained=[],epsCSS=.15,epsNative=.30;
  const ar=(k,a,b,max)=>{
    assert.ok(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.length>0&&a.every(Number.isFinite)&&b.every(Number.isFinite),
      'Missing actual and prior trace vectors for '+k);
    const delta=Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
    const row={item:k,delta,maximum:max};retained.push(row);
    req(delta<=max,'retained-scope-geometry-drift',row);
    return delta;
  };
  const box=b=>[b.left,b.top,b.right,b.bottom];
  ar('canvas css rect',box(f.canvas),box(ref.canvas),epsCSS);
  assert.deepEqual(f.backing,ref.backing);
  for(const id of ['fullscreen-title','fullscreen-controls','fullscreen-formula'])
    ar('unchanged chrome '+id,box(f.chrome[id]),box(ref.chrome[id]),.5);
  assert.deepEqual(f.pattern.size,ref.pattern.size);
  ar('actual unaltered optical bitmap placement',box(f.pattern.box),box(ref.pattern.box),epsNative);
  for(const name of ['patternBorder','base','top','profile','rail']){
    const a=f[name],b=ref[name];
    assert.equal(a.color,b.color,name+' retained paint style');assert.equal(a.count,b.count,name+' retained point count');
    ar('retained stroke '+name,[...box(a),a.half],[...box(b),b.half],epsNative);
  }
  assert.equal(f.plane.length,4);assert.equal(ref.plane.length,4);
  for(let i=0;i<f.plane.length;i++){
    const a=f.plane[i],b=ref.plane[i];
    assert.equal(a.color,b.color);assert.equal(a.points.length,101);assert.equal(b.points.length,101);
    ar('actual and prior apparatus vertices '+i,a.points.flat(),b.points.flat(),epsNative);
    ar('apparatus painted bounds '+i,[...box(a),a.half],[...box(b),b.half],epsNative);
  }
  assert.equal(f.ticks.length,5);assert.equal(ref.ticks.length,5);
  for(let i=0;i<f.ticks.length;i++){
    const a=f.ticks[i],b=ref.ticks[i];
    assert.equal(a.color,b.color);assert.equal(a.count,b.count);
    ar('intact physical tick stroke '+ticks[i],[...box(a),a.half],[...box(b),b.half],epsNative);
  }
  assert.deepEqual(Object.keys(g.actual).sort(),Object.keys(orig.actual).sort());
  const movements={};
  for(const [key,now] of Object.entries(g.actual)){
    const old=orig.actual[key],a=f.text[key][0],b=ref.text[key][0];
    assert.equal(now.text,old.text,'No missing or replaced optical label '+key);
    assert.equal(now.role,old.role);
    assert.equal(a.color,b.color);assert.equal(a.font,b.font);assert.equal(a.align,b.align);assert.equal(a.baseline,b.baseline);
    ar('unchanged glyph x '+key,[now.x],[old.x],epsCSS);
    if(header.includes(key))movements[key]={from:old.y,to:now.y,delta:now.y-old.y};
    else ar('unchanged glyph y '+key,[now.y],[old.y],epsCSS);
  }
  for(const k of ['contact','patternTitle'])
    req(movements[k].delta>.5,'headline-did-not-move-below-old-content',{item:k,...movements[k]});
  req(movements.angle.delta>=-epsCSS,'moved-angle-up-into-heading',{item:'angle',...movements.angle});
  const afterTicks=g.actual.axis.ink.top-Math.max(...ticks.map(t=>g.actual['x:'+t].ink.bottom));
  const aboveRail=g.painted.rail.top-g.actual.axis.ink.bottom;
  req(movements.axis.delta<-5&&afterTicks>=4&&aboveRail>=4,'axis-caption-real-clearance',{afterTicks,aboveRail,relocation:movements.axis.delta});
  const mismatch=Math.abs(g.actual.contact.y-g.actual.patternTitle.y);
  req(mismatch<=epsCSS,'two-headlines-not-on-one-actual-row',{mismatch,maximum:epsCSS});
  const spaces=measuredHeaderGaps(f,g);
  for(const [name,v] of Object.entries(spaces)){
    const minimum=4-.05; // 4 CSS px authored gutter, 0.05 CSS px measurement tolerance only.
    req(v>=minimum,'insufficient-real-header-gutter',{item:name,observed:v,minimum});
  }
  return {issues,retained,movements,spaces,afterTicks,aboveRail,priorSpaces:measuredHeaderGaps(ref,orig),
    priorHash:prior.original,measuredHeaderAnchorMismatch:mismatch};
}

function corroboratePixels(result,g){
  assert.deepEqual(result.size,pngSize);
  const issues=inkIssues(result);
  const row=ticks.map(t=>result.seen.find(v=>v.key==='text:x:'+t));
  if(row.every(x=>x?.visibleInk)){
    const topCSS=span(row.map(x=>x.visibleInk[1]))/g.dpr,bottomCSS=span(row.map(x=>x.visibleInk[3]))/g.dpr;
    result.nativeRow={topCSS,bottomCSS,maxCSS:1};
    if(topCSS>1||bottomCSS>1)issues.push({kind:'decoded-native-x-ticks-not-aligned',topCSS,bottomCSS,maxCSS:1});
  }
  return issues;
}
function verifyEvents(events){
  assert.deepEqual(events.filter(x=>x.id==='preset-select').map(x=>[x.type,x.value]),[['change',preset]]);
  assert.deepEqual(events.filter(x=>x.id==='btn-fullscreen-speech'),[{id:'btn-fullscreen-speech',type:'click',trusted:true,value:null}]);
  assert.ok(events.every(x=>['preset-select','btn-fullscreen-speech','btn-tools-menu','btn-theme'].includes(x.id)),
    'No physical change or playback interaction is permitted');
}
async function fixtures(){
  const receive={},selector={dataset:{testid:'preset-select'},value:preset};
  const nestedIcon=id=>({closest:name=>name==='button'?{dataset:{testid:id}}:null});
  globalThis.CanvasRenderingContext2D={prototype:{}};
  globalThis.window={};
  globalThis.document={addEventListener:(name,fn)=>{receive[name]=fn;}};
  try{
    installTape({name:model,wanted:labels});
    receive.change({target:selector,isTrusted:false});
    receive.click({target:nestedIcon('btn-fullscreen-speech'),isTrusted:true});
    verifyEvents(globalThis.window.__o01ZeroProof.events);
    receive.click({target:nestedIcon('btn-play-pause'),isTrusted:true});
    assert.throws(()=>verifyEvents(globalThis.window.__o01ZeroProof.events),/No physical change/);
  }finally{delete globalThis.window;delete globalThis.document;delete globalThis.CanvasRenderingContext2D;}
  const css={chrome:{'fullscreen-title':{bottom:76}}},mock={
    actual:{contact:{ink:{top:80,bottom:94}},patternTitle:{ink:{top:80,bottom:92}},angle:{ink:{top:98,bottom:109}}},
    painted:{field:{top:100.216},upper:{top:164.8767}}};
  assert.deepEqual(Object.values(measuredHeaderGaps(css,mock)).slice(0,3),[4,4,4]);
  assert.ok(measuredHeaderGaps(css,{...mock,actual:{...mock.actual,contact:{ink:{top:59.676,bottom:73.676}}}}).contactBelowWholeTitle<0);
  assert.equal(Object.keys(labels).length,19);
  assert.deepEqual(ticks,['0.0','5.0','10.0','15.0','20.0']);
  assert.throws(()=>verifyState({...pureState,wedgeFringeSpacingMm:0}),/Undefined spacing/);
  assert.throws(()=>verifyState({...pureState,t:.01}),/t/);
  assert.throws(()=>verifyState({...pureState,halfWaveLoss:false}),/halfWaveLoss/);
  verifyState(pureState);
  const aligned=[570.7968,570.7968,570.7968,570.7968,570.7968];
  assert.equal(span(aligned),0);assert.equal(span([597.7968,...aligned.slice(1)]),27);
  assert.ok(gap({left:10,right:18,top:20,bottom:40},{left:15,right:20,top:21,bottom:30})<0);
  const f={frame:{serial:14,chrome:{a:{right:50}}},formula:{tex:noFiniteTex}};
  assert.deepEqual(samePaint(f),samePaint({...f,frame:{...f.frame,serial:18}}));
  assert.notDeepEqual(samePaint(f),samePaint({...f,frame:{...f.frame,chrome:{a:{right:51}}}}));
  assert.throws(()=>pngDimensions(Buffer.alloc(33)));
  const mk=[...Object.keys(palette),'wrong-for-emerald'].map((key,i)=>({
    key,role:key==='wrong-for-emerald'?'formula':key,min:1,
    box:{left:i*12,right:i*12+5,top:0,bottom:1}
  }));
  // Exercise the exact browser pixel matcher with distinct synthetic role
  // samples. This is not native app evidence, glyph rendering, or a rerun.
  globalThis.createImageBitmap=async()=>({width:64,height:20,close(){}});
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData(l,t,w,h){
    const keys=Object.keys(palette),nth=Math.round(l/12);
    const rgb=t>1?[0,0,0]:palette[keys[nth]??'neutral'].rgb;
    return {data:Uint8ClampedArray.from({length:w*h*4},(_,i)=>i%4===3?255:rgb[i%4])};
  }})})};
  try{
    const r=await originalInk({encoded:'AA==',probes:mk,roles:palette,field:{left:2,right:22,top:2,bottom:14},dpr:1});
    const issues=inkIssues(r);
    assert.deepEqual(issues.map(x=>x.key),['wrong-for-emerald']);
    assert.equal(r.field.black,r.field.total);
  }finally{delete globalThis.createImageBitmap;delete globalThis.document;}
  const fake={size:pngSize,field:{total:1,black:1,alphaOther:0,bright:0},
    seen:ticks.map((x,i)=>({key:'text:x:'+x,min:1,count:1,visibleInk:[1,i===0?74:20,5,i===0?81:27]}))};
  assert.equal(corroboratePixels(fake,{dpr:2})[0].kind,'decoded-native-x-ticks-not-aligned');
  console.log('O01 zero-contact scaffold: exact state, 27px old row, expected colors, physical/visible row and stable paint guards; no native app run.');
}

async function main(){
  const result={requestedSource:source,model,preset,viewport,expectedPalette:palette,reused,priorReference:prior,phase:'NOT_RUN',verdict:'NOT_RUN',
    console:[],pageErrors:[],external:[],originals:[],limits:[
      'Exactly one paused direct 1024×576 CSS DPR2 Chalkboard named wedge. No time advance, comparison branch, λ/phase changes, or prior archive replay.',
      'One disclosed unscored warm-up, then real KaTeX/full paint settled and one unmodified same-page device-scale native screenshot. No separate CDP, document resizing, restaging, or retry.',
      'Sources of paint are rendered state/Canvas commands and exact PNG RGB/alpha corroboration, not OCR. A held screenshot is still an authentic original, not scored PASS evidence.',
      'Only the two headline y positions and necessary angle/index y clearance change. Raw pinned prior evidence anchors unchanged aperture, plate, real profile/axis/wavelength rail, and all five ticks; no perceptual whole-frame hash.',
      'The default view has the measured safe caption and left column gutters. No late pan/edge-clamp, Story, theme, broad preset or strict claim.'
    ]};
  fs.mkdirSync(path.join(out,'diagnostics'),{recursive:true});
  let page,browser,server;
  try{
    result.phase='exact-package-and-prior-held-bytes';result.product=proveBuild();
    const reference=verifiedReference();
    result.reference={oldVerdict:reference.verdict,oldIssues:reference.issues,
      source:prior.product,head:prior.head,archive:prior.artifact,previousNativeSha256:prior.original};
    const {startDistServer,launchBrowser}=await import('./visual-audit.mjs');
    const host=await startDistServer();server=host.server;
    browser=await launchBrowser();result.browser=browser.version();
    const [width,height,deviceScaleFactor]=viewport;
    page=await browser.newPage({viewport:{width,height},deviceScaleFactor,locale:'zh-CN',serviceWorkers:'block'});
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>result.pageErrors.push(String(e)));
    page.on('console',m=>{
      if(result.console.length<100)result.console.push({type:m.type(),text:m.text().slice(0,1500),location:m.location()});
    });
    await page.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin===host.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
      result.external.push(u.origin+u.pathname);return r.abort();
    });
    await page.addInitScript(installTape,{name:model,wanted:labels});
    result.phase='named-zero-contact-selector';
    await page.goto(host.origin+'/PhysForge/?model='+model,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(name=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===name,model);
    const get=k=>page.getByTestId(k),pick=get('preset-select');
    await pick.waitFor({state:'visible'});
    assert.equal(await pick.locator('option[value="'+preset+'"]').count(),1);
    if(await page.locator('html').getAttribute('data-theme')!=='chalkboard'){
      const tools=get('btn-tools-menu');await tools.click();await get('btn-theme').click();
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='chalkboard');
      if(await tools.getAttribute('aria-expanded')==='true')await tools.click();
    }
    await pick.selectOption(preset);
    assert.equal(await pick.inputValue(),preset);result.selected=await pick.inputValue();
    await page.waitForFunction(w=>{
      const a=window.__o01ZeroProof?.capture().frame;
      return a?.state&&Object.entries(w).every(([k,v])=>a.state[k]===v);
    },pureState);
    result.workbenchStepDisabled=await get('topbar').getByTestId('btn-step').isDisabled();
    assert.equal(result.workbenchStepDisabled,true);
    result.phase='enter-direct-fullscreen';
    await get('btn-fullscreen-speech').click();
    const controls=get('fullscreen-controls');
    await controls.waitFor({state:'visible'});await get('fullscreen-formula').waitFor({state:'visible'});
    result.playDisabled=await controls.getByTestId('btn-play-pause').isDisabled();
    assert.equal(result.playDisabled,true);
    result.events=await page.evaluate(()=>window.__o01ZeroProof.events.slice());
    verifyEvents(result.events);

    result.phase='unscored-first-native-warmup';
    const first=await waitStable(page,noFiniteTex);result.first={...first,consoleBefore:result.console.length};
    assert.equal(first.ready,true,'Initial actual font/chrome/preset never settled');
    verifyViewport(first.last);verifyState(first.last.frame.state);
    const warm=await page.screenshot({scale:'device'});
    result.first.original=archive(warm,'diagnostics/unscored-first-device.png','UNSCORED_FIRST_PLAYWRIGHT');
    result.first.after=await capture(page);result.first.consoleAfter=result.console.length;
    assert.deepEqual(result.first.original.size,pngSize);
    verifyViewport(result.first.after);verifyState(result.first.after.frame?.state);

    result.phase='post-warmup-same-paint-stability';
    const settled=await waitStable(page,noFiniteTex);result.settled=settled;
    assert.equal(settled.ready,true,'Post-warmup actual KaTeX + full visibility shape did not settle');
    const before=await capture(page);result.before=before;
    assert.deepEqual(samePaint(before),samePaint(settled.last),'Actual paint changed after stable window');
    verifyViewport(before);verifyState(before.frame.state);

    result.phase='sole-scored-native-device-original';
    const options={scale:'device',caret:'initial'};
    const native=await page.screenshot(options);
    const receipt=archive(native,'wedge-zero-angle--1024x576-dpr2.png','NATIVE_SCORED_CANDIDATE');
    result.originals.push(receipt);result.options=options;result.after=await capture(page);
    assert.deepEqual(receipt.size,pngSize,'Do not silently accept the CSS-size or any resized bitmap');
    verifyViewport(result.after);verifyState(result.after.frame?.state);
    assert.deepEqual(samePaint(result.after),samePaint(before),'Paint/full chrome/fonts/viewport moved around the scored native');
    result.eventsAfter=await page.evaluate(()=>window.__o01ZeroProof.events.slice());
    assert.deepEqual(result.eventsAfter,result.events,'No interaction can change the paused specimen during either PNG');
    result.phase='evaluate-authentic-glyphs-and-gutter';
    const g=geometry(before);result.layout=g;
    const header=compareHeaderProof(before,g,reference);result.headerAndUnchangedPhysicalGeometry=header;
    const r=await page.evaluate(originalInk,{encoded:native.toString('base64'),probes:g.probes,roles:palette,field:g.field,dpr:g.dpr});
    result.pixels=r;
    result.issues=[...g.issues,...header.issues,...corroboratePixels(r,g)];
    assert.deepEqual(result.pageErrors,[]);assert.deepEqual(result.external,[]);
    if(result.issues.length){
      result.verdict='HOLD_AUTHENTIC_SCOPED_ORIGINAL_RETAINED';process.exitCode=1;
    }else result.verdict='PASS_SCOPED_PAUSED_ZERO_CONTACT_HEADER_CLEARANCE_ONLY';
    result.phase='done';
  }catch(e){
    result.failure=String(e.stack??e);result.verdict='HOLD_OR_NOT_RUN';
    process.exitCode=1;
    if(page){
      result.actualAtFailure=await capture(page).catch(()=>null);
      if(!result.originals.length&&!result.first?.original){
        // If the run never reached the scheduled first capture, retain one
        // truthful unscored diagnostic (not another scored render/retry).
        try{const raw=await page.screenshot({scale:'device',caret:'initial',timeout:3000});
          result.failureOriginal=archive(raw,'diagnostics/failure-before-scored.png','UNSCORED_EARLY_FAILURE');}
        catch(error){result.failureOriginalError=String(error);}
      }
    }
  } finally {
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify({phase:result.phase,verdict:result.verdict,issues:result.issues,failure:result.failure}));
    if(browser)await browser.close();
    if(server)await new Promise(resolve=>server.close(resolve));
  }
}
if(process.argv.includes('--self-test'))await fixtures();
else await main();
