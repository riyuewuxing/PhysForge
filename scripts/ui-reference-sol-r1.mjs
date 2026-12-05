import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';
const out=path.resolve('artifacts/ui-reference-sol-r1');
fs.mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const report={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),references:[],cases:[],holds:[]};
let browser,server,origin;
const settle=async p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)});
const patches01=[['stage-background',.095,.16,.009],['rail',.013,.69,.005],['transport-face',.582,.035,.006],['inspector-top-face',.807,.141,.006],['inspector-bottom-face',.809,.789,.005],['scope-face',.289,.768,.005],['formula-background',.815,.536,.005]];
const patches02=[['stage-background',.095,.16,.009],['rail',.013,.69,.005],['transport-face',.582,.035,.006],['inspector-top-face',.807,.141,.006],['upper-medium',.39,.405,.006]];
const patches03=[['stage-background',.095,.16,.009],['rail',.013,.69,.005],['transport-face',.582,.035,.006],['inspector-top-face',.807,.141,.006]];
const patches04=[['stage-background',.095,.16,.009],['formula-top-face',.832,.041,.006],['formula-bottom-face',.835,.35,.006],['controls-face',.615,.933,.006]];
async function imageMetrics(page,bytes,patches=[]){
 await page.goto('about:blank');
 return page.evaluate(async({data,patches})=>{
  const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
  return {width:c.width,height:c.height,patches:patches.map(([name,x,y,r])=>{
   const px=Math.round(x*c.width),py=Math.round(y*c.height),d=Math.max(1,Math.round(r*c.width));
   const {data}=ctx.getImageData(px-d,py-d,2*d+1,2*d+1);
   const channels=[[],[],[]];for(let i=0;i<data.length;i+=4)for(let j=0;j<3;j++)channels[j].push(data[i+j]);
   const median=channels.map(a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)]);
   return {name,center:[px,py],radius:d,median};
  })};
 },{data:bytes.toString('base64'),patches});
}
// Exact source size in addition to the 16:9 benchmark. Do not rescale a screenshot.
const specs=[
 {name:'E04',model:'em-induction-double-rod',preset:'single-rod-battery-drive',sizes:[[1024,571],[1024,576],[1280,720],[1745,863],[1920,1080],[2560,1440],[3840,2160]]},
 {name:'X01',model:'exp-mechanics-error-lab',preset:'af-under-compensated-f-intercept',sizes:[[1024,571],[1024,576],[1280,720],[1745,863],[1920,1080],[2560,1440],[3840,2160]]},
 {name:'B2',model:'builder-circuit-mna',preset:'divider-lamp-measurement',sizes:[[1024,571],[1024,576],[1920,1080],[3840,2160]]},
 {name:'B3',model:'builder-optics-ray',preset:'tir-water-air',sizes:[[1024,571],[1024,576],[1920,1080],[3840,2160]]},
 {name:'E10',model:'em-3d-magnetic-fields',preset:'finite-solenoid-3d',sizes:[[1024,571],[1024,576],[1920,1080],[3840,2160]],fullscreen:true},
 {name:'E01',model:'em-electrostatic-field',preset:'equal-same-sign-charges',sizes:[[1024,571],[1024,576],[1920,1080],[3840,2160]]}
];
async function geometry(p){
 return p.evaluate(()=>{
  const ids=['left-catalog-rail','topbar','topbar-transport','topbar-actions','right-control-panel','preset-select','floating-scope-dock','stage-tool-dock','simulation-canvas','fullscreen-title','fullscreen-formula','fullscreen-controls','three-stage-container','three-axis-widget','uplot-container'];
  const boxes={};for(const id of ids){const e=document.querySelector('[data-testid="'+id+'"]');if(!e||!e.getClientRects().length)continue;const b=e.getBoundingClientRect(),s=getComputedStyle(e);if(!b.width||!b.height)continue;boxes[id]={x:b.x,y:b.y,w:b.width,h:b.height,font:s.fontSize,family:s.fontFamily,color:s.color,bg:s.backgroundColor,gradient:s.backgroundImage,radius:s.borderRadius,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight};}
  const elements={};
  for(const [key,selector] of Object.entries({title:'[data-testid="topbar"] > div:first-child > div:first-child',label:'[data-testid="right-control-panel"] label[for^="param-"]',value:'[data-testid^="param-value-"]',slider:'input[type="range"].pf-slider',formula:'[data-testid="formula-card"] .katex',scopeLabel:'[data-testid="floating-scope-dock"] > div:first-child > span',scopePlot:'[data-testid="uplot-container"]',railIcon:'[data-testid="left-catalog-rail"] svg'})){const n=document.querySelector(selector);if(n){const s=getComputedStyle(n),b=n.getBoundingClientRect();elements[key]={font:s.fontSize,family:s.fontFamily,weight:s.fontWeight,color:s.color,w:b.width,h:b.height};}}
  const root=document.querySelector('[data-testid="app-shell"]'),s=getComputedStyle(root);
  return {viewport:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio},boxes,elements,unit:s.getPropertyValue('--pf-ref-unit'),plot:document.querySelector('[data-testid="uplot-container"]')?.dataset,ink:window.__referenceInk,scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],fonts:document.fonts.status};
 });
}
// CIE L*a*b* D65 from actual screenshot medians. Dynamic content and
// differently tall cards are explicitly diagnostic rather than pixel-match gates.
function lab(rgb){
 const [r,g,b]=rgb.map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});
 const f=x=>x>216/24389?Math.cbrt(x):(24389/27*x+16)/116;
 const X=f((.4124564*r+.3575761*g+.1804375*b)/.95047),Y=f(.2126729*r+.7151522*g+.072175*b),Z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
 return [116*Y-16,500*(X-Y),200*(Y-Z)];
}
function deltaE(a,b){const A=lab(a),B=lab(b);return Math.round(100*Math.hypot(...A.map((v,i)=>v-B[i])))/100}
function rectOverlap(a,b){return a&&b&&Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))}
function assess(row,mode){
 const g=row[mode],{w,h}=g.viewport,boxes=g.boxes;
 const problems=[];
 const test=(key,expected,tolerance=.02)=>{const b=boxes[key];if(!b){problems.push(key+' missing');return}const actual=b.w/w;if(Math.abs(actual-expected)>tolerance)problems.push(key+' width ratio '+actual.toFixed(4)+' expected '+expected)};
 for(const [key,b] of Object.entries(boxes)){if(b.x< -2||b.y< -2||b.x+b.w>w+2||b.y+b.h>h+2)problems.push(key+' beyond viewport')}
 if(mode==='studio'&&w>=1000&&h>=500&&w>h){
  test('left-catalog-rail',52/1024,.003);test('right-control-panel',200/1024,.003);test('topbar-transport',208/1024,.003);
  if(boxes['floating-scope-dock']&&row.name!=='B2')test('floating-scope-dock',369/1024,.003);
  for(const [a,b] of [['topbar-transport','topbar-actions'],['right-control-panel','floating-scope-dock'],['stage-tool-dock','floating-scope-dock']])if(rectOverlap(boxes[a],boxes[b])>4)problems.push(a+' overlaps '+b);
  const u=Math.min(w/1024,h/571);for(const [key,size] of [['title',18],['label',13],['scopeLabel',13]])if(g.elements[key]&&Math.abs(parseFloat(g.elements[key].font)/u-size)>1.3)problems.push(key+' font ratio '+g.elements[key].font);
  if(boxes['left-catalog-rail']?.y!==0)problems.push('rail does not reach top of reference');
 }else if(mode==='direct'){
  if(!boxes['fullscreen-controls'])problems.push('missing fullscreen controls');
  if(rectOverlap(boxes['fullscreen-controls'],boxes['fullscreen-formula'])>4)problems.push('presentation formula overlaps transport');
 }
 row[mode+'Problems']=problems;
 return problems;
}
try{
 browser=await launchBrowser();report.browser=browser.version();const site=await startDistServer();server=site.server;origin=site.origin;
 const referenceCtx=await browser.newContext();const referencePage=await referenceCtx.newPage();
 const refDir='docs/ui-benchmark';fs.mkdirSync(path.join(out,'reference'),{recursive:true});
 const refs=fs.readdirSync(refDir).filter(f=>/\.(png)$/i.test(f)).sort();
 assert.ok(refs.length>=4,'original references must be present');
 for(const file of refs){const bytes=fs.readFileSync(path.join(refDir,file));const m=await imageMetrics(referencePage,bytes,file.startsWith('01')?patches01:file.startsWith('02')?patches02:file.startsWith('03')?patches03:file.startsWith('04')?patches04:[]);fs.copyFileSync(path.join(refDir,file),path.join(out,'reference',file));report.references.push({file,sha256:hash(bytes),...m});}
 for(const spec of specs)for(const [width,height] of spec.sizes){
  const row={name:spec.name,model:spec.model,preset:spec.preset,width,height,errors:[],photos:[]};report.cases.push(row);
  const ctx=await browser.newContext({viewport:{width,height},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  await ctx.addInitScript(()=>{
   const proto=CanvasRenderingContext2D.prototype,stroke=proto.strokeRect,fill=proto.fillRect,text=proto.fillText,clear=proto.clearRect;
   const active=c=>c.canvas.dataset.testid==='simulation-canvas';
   const box=(c,x,y,w,h)=>{const m=c.getTransform(),r=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*r.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*r.height/c.canvas.height,w:m.a*w*r.width/c.canvas.width,h:m.d*h*r.height/c.canvas.height}};
   const data=c=>{if(!active(c))return null;return window.__referenceInk??={rects:[],texts:[]}};
   const whole=(c,x,y,w,h)=>x===0&&y===0&&w*c.getTransform().a>=c.canvas.width-2&&h*c.getTransform().d>=c.canvas.height-2;
   proto.clearRect=function(...a){if(active(this)&&whole(this,...a))window.__referenceInk={rects:[],texts:[]};return clear.apply(this,a)};
   proto.fillRect=function(...a){if(active(this)&&whole(this,...a))window.__referenceInk={rects:[],texts:[]};const d=data(this);if(d&&d.rects.length<500&&a[2]>20&&a[3]>10)d.rects.push({kind:'fill',color:this.fillStyle,...box(this,...a)});return fill.apply(this,a)};
   proto.strokeRect=function(...a){const d=data(this);if(d&&d.rects.length<500)d.rects.push({kind:'stroke',color:this.strokeStyle,...box(this,...a)});return stroke.apply(this,a)};
   proto.fillText=function(t,x,y,...a){const d=data(this);if(d&&d.texts.length<1200){const m=this.measureText(t);d.texts.push({text:String(t),font:this.font,color:this.fillStyle,...box(this,x,y,m.width,m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)})}return text.call(this,t,x,y,...a)};
  });
  const p=await ctx.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>row.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))row.errors.push('external: '+r.url())});
  const capture=async mode=>{await settle(p);row[mode]=await geometry(p);const file=spec.name+'-'+width+'x'+height+'-'+mode+'.png',b=await p.screenshot({path:path.join(out,file)});row.photos.push({file,sha256:hash(b)});if(width===1024&&height===571){
    const ref=spec.name==='E04'&&mode==='studio'?['01',patches01]:spec.name==='B3'&&mode==='studio'?['02',patches02]:spec.name==='B2'&&mode==='studio'?['03',patches03]:spec.name==='E10'&&mode==='direct'?['04',patches04]:null;
    if(ref){row.runtimePatches=await imageMetrics(referencePage,b,ref[1]);const source=report.references.find(x=>x.file.startsWith(ref[0]));row.colorComparison=row.runtimePatches.patches.map(p=>{const a=source.patches.find(x=>x.name===p.name);return {name:p.name,reference:a.median,runtime:p.median,deltaE76:deltaE(a.median,p.median)};});}
   }return assess(row,mode);};
  try{
   await p.goto(origin+'/PhysForge/?model='+spec.model,{waitUntil:'domcontentloaded'});await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,spec.model);
   await p.getByTestId('preset-select').waitFor({state:'visible'});await selectPreset(p,spec.preset,true);
   const scope=p.getByTestId('btn-expand-oscilloscope');if(await scope.isVisible())await scope.click();
   if(spec.name==='E04'||spec.name==='B2'||spec.name==='X01'){
    const step=p.getByTestId('topbar-transport').getByTestId('btn-step');
    if(await step.isEnabled()){for(let k=0;k<4;k++)await step.click();}
   }
   if(spec.name==='E04'){const play=p.getByTestId('topbar-transport').getByTestId('btn-play-pause');await play.click();await p.waitForFunction(()=>{const t=document.querySelector('[data-testid="topbar"] > div:first-child > div:nth-child(2)')?.textContent||'';return Number(t.match(/[\d.]+/)?.[0])>=1.4});await play.click()}
   await capture('studio');
   if(spec.fullscreen||spec.name==='X01'||spec.name==='E04'||spec.name==='E01'){
    await p.getByTestId('btn-fullscreen-speech').click();await p.getByTestId('fullscreen-controls').waitFor();
    if(spec.fullscreen){const body=p.getByTestId('e10-frame-body');if(await body.isVisible())await body.click();}
    await capture('direct');
    await p.getByTestId('btn-exit-fullscreen-speech').click();
    await p.getByTestId('topbar-transport').waitFor({state:'visible'});
   }
   if(width===1024&&height===571){
    const rail=p.getByTestId('rail-btn-catalog');await rail.click();
    const catalog=p.getByTestId('left-catalog-sidebar');await catalog.waitFor();
    const file=spec.name+'-1024x571-catalog.png',b=await p.screenshot({path:path.join(out,file)});
    row.photos.push({file,sha256:hash(b)});
    row.catalog=await catalog.evaluate(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),input=e.querySelector('input');return {x:r.x,y:r.y,w:r.width,h:r.height,font:input&&getComputedStyle(input).fontSize,background:s.backgroundImage};});
    assert.ok(row.catalog.x>=51&&row.catalog.x<=53&&row.catalog.y===0&&row.catalog.w>300&&row.catalog.h===571,'real reference catalogue geometry');
    await catalog.getByRole('searchbox').fill('电磁');
    assert.ok(await catalog.getByTestId('model-card-em-induction-double-rod').isVisible(),'catalog filtering works');
    await catalog.getByRole('button',{name:'收起模型目录',exact:true}).click();
    await catalog.waitFor({state:'hidden'});
   }
   if(row.errors.length||row.studioProblems?.length||row.directProblems?.length)throw Error(JSON.stringify({errors:row.errors,studio:row.studioProblems,direct:row.directProblems}));
   row.status='SHELL_GEOMETRY_CANDIDATE';
  }catch(e){row.status='HOLD';row.error=String(e.stack||e);report.holds.push(spec.name+'-'+width);try{await p.screenshot({path:path.join(out,spec.name+'-'+width+'-hold.png')})}catch{}}
  finally{await ctx.close()}
 }
 await referenceCtx.close();
}finally{
 report.status=report.holds.length?'HOLD':'SCOPED_SHELL_GEOMETRY_PASS_NOT_REFERENCE_SIGNOFF';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({source:report.source,status:report.status,references:report.references,holds:report.holds,cases:report.cases.map(r=>({name:r.name,width:r.width,height:r.height,status:r.status,error:r.error,colorComparison:r.colorComparison,catalog:r.catalog,studioProblems:r.studioProblems,directProblems:r.directProblems,studio:r.studio&&{boxes:r.studio.boxes,elements:r.studio.elements},direct:r.direct&&{boxes:r.direct.boxes,elements:r.direct.elements}}))}));
 await browser?.close();if(server)await new Promise(r=>server.close(r));
}
if(report.holds.length)process.exitCode=1;
