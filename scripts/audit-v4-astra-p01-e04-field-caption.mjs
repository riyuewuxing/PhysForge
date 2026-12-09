import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {startDistServer,launchBrowser,selectPreset} from './visual-audit.mjs';
const phase=process.argv[2],out=path.resolve('artifacts/p01-e04/'+phase), model='em-induction-double-rod',preset='single-rod-battery-drive';
assert.ok(['before','after'].includes(phase));fs.mkdirSync(out,{recursive:true}); const hash=b=>createHash('sha256').update(b).digest('hex');
const report={product:phase==='before'?process.env.P01_BASE:process.env.P01_CANDIDATE,harness:process.env.GITHUB_SHA,phase,status:'HOLD',rows:[]};
const save=()=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
function canvasProbe(){
  const proto=CanvasRenderingContext2D.prototype,frames=new WeakMap(),fill=proto.fillRect,write=proto.fillText;
  const target=c=>['simulation-canvas','sf-canvas'].includes(c.canvas.dataset.testid);
  proto.fillRect=function(...args){
    if(target(this)&&args[0]===0&&args[1]===0){
      const t=this.getTransform();
      if(t.b===0&&t.c===0&&Math.abs(t.e)<1&&Math.abs(t.f)<1&&args[2]*t.a>=this.canvas.width-1&&args[3]*t.d>=this.canvas.height-1)frames.set(this,[]);
    }
    return Reflect.apply(fill,this,args);
  };
  proto.fillText=function(...args){
    if(target(this)){
      const m=this.getTransform(),metrics=this.measureText(String(args[0])),list=frames.get(this)??[];
      frames.set(this,list);
      if(list.length<600&&metrics.width>0){
        const scale=Math.min(1,Number.isFinite(args[3])?args[3]/Math.max(1,metrics.width):1);
        list.push({text:String(args[0]),font:this.font,color:this.fillStyle,
          left:(args[1]-metrics.actualBoundingBoxLeft*scale)*m.a+m.e,
          right:(args[1]+metrics.actualBoundingBoxRight*scale)*m.a+m.e,
          top:(args[2]-metrics.actualBoundingBoxAscent)*m.d+m.f,
          bottom:(args[2]+metrics.actualBoundingBoxDescent)*m.d+m.f});
      }
    }
    return Reflect.apply(write,this,args);
  };
  window.p04CanvasInk=(el)=>{
    const r=el.getBoundingClientRect(),sx=r.width/el.width,sy=r.height/el.height;
    return (frames.get(el.getContext('2d'))??[]).map(x=>({...x,left:r.left+x.left*sx,right:r.left+x.right*sx,
      top:r.top+x.top*sy,bottom:r.top+x.bottom*sy,fontPx:Number(x.font.match(/([0-9.]+)px/)?.[1]??0)}));
  };
}

async function main(){
 const site=await startDistServer(),browser=await launchBrowser(),html=path.resolve('artifacts/p01-e04/E04-fixed-classroom.html');
 report.browser=browser.version();
 const cases=phase==='before'?[[1024,571,1]]:[[1024,571,1],[1025,572,1],[1280,720,1],[1729,863,1],[1024,768,2]];
 if(phase==='after'){const b=fs.readFileSync(html);report.standalone={file:path.basename(html),bytes:b.length,sha256:hash(b)};assert.ok(b.length<2500000);}
 try{
 for(const [width,height,dpr] of cases)for(const offline of phase==='before'?[false]:[false,true]){
  const host=offline?'file':'web',canId=offline?'sf-canvas':'simulation-canvas',row={width,height,dpr,host,status:'HOLD',screenshots:[],errors:[]};report.rows.push(row);
  const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',offline,serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(9000);await p.addInitScript(canvasProbe);
  p.on('pageerror',e=>row.errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url())&&(offline||!q.url().startsWith(site.origin+'/')))row.errors.push(q.url())});
  const cap=async key=>{await settle(p);const file=host+'-'+width+'x'+height+'@'+dpr+'-'+key+'.png',b=await p.screenshot({path:path.join(out,file)});row.screenshots.push({file,bytes:b.length,sha256:hash(b)});};
  try{
   await p.goto(offline?pathToFileURL(html).href:site.origin+'/PhysForge/?model='+model+'&preset='+preset);
   if(!offline){await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);const sel=p.getByTestId('preset-select');await sel.locator('option[value="'+preset+'"]').waitFor({state:'attached'});await selectPreset(p,preset,true);assert.equal(await sel.inputValue(),preset);}
   const canvas=p.getByTestId(canId),owner=p.getByTestId('direct-scalar-field-B');await owner.waitFor({state:'visible'});await settle(p);
   const shape=async box=>canvas.evaluate((el,b)=>{
    const cr=el.getBoundingClientRect(),g=el.getContext('2d'),ink=window.p04CanvasInk(el),force=ink.filter(t=>/^F安\s*=/.test(t.text)).at(-1);
    if(!force)return {error:'no actual painted force label',texts:ink.slice(-16).map(t=>t.text)};
    const label={x:force.left,y:force.top,width:force.right-force.left,height:force.bottom-force.top};
    const sx=el.width/cr.width,sy=el.height/cr.height;
    const sample=r=>{const l=Math.max(0,Math.floor((r.x-cr.x)*sx)),u=Math.min(el.width,Math.ceil((r.x+r.width-cr.x)*sx)),t=Math.max(0,Math.floor((r.y-cr.y)*sy)),d=Math.min(el.height,Math.ceil((r.y+r.height-cr.y)*sy));if(u<=l||d<=t)return 0;const data=g.getImageData(l,t,u-l,d-t).data;let n=0;for(let i=0;i<data.length;i+=4){if(data[i+3]>80&&data[i]>=155&&data[i]-Math.max(data[i+1],data[i+2])>=45)n++;}return n;};
    const lbox={x:label.x-1,y:label.y-1,width:label.width+2,height:label.height+2};
    const dx=Math.max(label.x-b.x-b.width,b.x-label.x-label.width,0),dy=Math.max(label.y-b.y-b.height,b.y-label.y-label.height,0);
    const w=Math.max(0,Math.min(label.x+label.width,b.x+b.width)-Math.max(label.x,b.x)),h=Math.max(0,Math.min(label.y+label.height,b.y+b.height)-Math.max(label.y,b.y));
    const texts=[...new Set(ink.map(x=>x.text))];return {force:force.text,label,current:texts.find(v=>/^I\s*=/.test(v)),B:texts.find(v=>/^B\s*=/.test(v)),box:b,cssGap:Math.hypot(dx,dy),labelOverlap:w*h,labelRed:sample(lbox),redUnderBox:sample(b),canvas:{x:cr.x,y:cr.y,width:cr.width,height:cr.height}};
   },box);
   let b=await owner.boundingBox();assert.ok(b);row.closed=await shape(b);assert.ok(!row.closed.error,JSON.stringify(row.closed));assert.match(row.closed.force,/4\.50\s*N/);assert.match(row.closed.current,/3\.00\s*A/);assert.match(row.closed.B,/1\.5(?:0)?\s*T/);assert.ok(row.closed.labelRed>20,'nonvacuous red label pixels');await cap('closed');
   if(phase==='before'){assert.ok(row.closed.labelOverlap>0||row.closed.redUnderBox>0,'baseline did not reproduce');row.status='REPRODUCED';}
   else{
    assert.ok(row.closed.labelOverlap===0&&row.closed.cssGap>=4&&row.closed.redUnderBox===0,'chip covers or crowds physical force/arrow ink '+JSON.stringify(row.closed));
    const hit=await owner.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===el});assert.ok(hit,'real owner hit');
    await owner.click();const field=p.getByTestId('direct-scalar-value-magneticB');await field.waitFor({state:'visible'});assert.equal(Number(await field.inputValue()),1.5);const id=await owner.getAttribute('aria-controls'),popup=p.locator('[id='+JSON.stringify(id)+']');b=await popup.boundingBox();assert.ok(b);row.opened=await shape(b);await cap('opened');
    assert.ok(row.opened.labelOverlap===0&&row.opened.redUnderBox===0,'open editor hides force/arrow ink '+JSON.stringify(row.opened));await field.press('Escape');await field.waitFor({state:'hidden'});
    const restored=await shape(await owner.boundingBox());assert.deepEqual([restored.force,restored.current,restored.B],[row.closed.force,row.closed.current,row.closed.B]);assert.deepEqual(row.errors,[]);row.status='PASS_FIXED_INITIAL';
   }
  }catch(e){row.error=String(e.stack||e);await cap('HOLD').catch(()=>{});}finally{await c.close();save();}
 }
 }finally{await browser.close();await new Promise(r=>site.server.close(r));}
 const expected=phase==='before'?'REPRODUCED':'PASS_FIXED_INITIAL';if(report.rows.every(r=>r.status===expected))report.status=expected;save();console.log(JSON.stringify(report.rows.map(r=>({host:r.host,width:r.width,height:r.height,status:r.status,error:r.error,closed:r.closed,open:r.opened}))));if(report.status!==expected)process.exitCode=1;
}
main().catch(e=>{report.fatal=String(e.stack||e);save();console.error(e);process.exitCode=1;});