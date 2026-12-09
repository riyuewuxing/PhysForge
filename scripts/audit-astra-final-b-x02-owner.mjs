import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {execFileSync} from 'node:child_process';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/astra-b-x02',html=path.resolve(out,'x02.html'),model='exp-electrical-error-lab',preset='emf-voltmeter-across-source';
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={source:process.env.GITHUB_SHA,product:process.env.PF_PRODUCT_X02,preset,viewport:{width:390,height:640,dpr:1},status:'HOLD',rows:[]};
fs.mkdirSync(out,{recursive:true});let browser,server;
try{
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),report.source);
 execFileSync('node',['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{stdio:'inherit',timeout:300000});
 let b=fs.readFileSync(html);report.html={bytes:b.length,sha256:sha(b)};let st=await startDistServer();server=st.server;browser=await launchBrowser();report.browser=browser.version();
 for(let spec of [{host:'web',width:390,height:640},{host:'file',width:390,height:640},{host:'web',width:1280,height:720},{host:'file',width:1280,height:720}]){let {host,width,height}=spec;let row={host,width,height,status:'HOLD',shots:[],errors:[]},ctx,page;report.rows.push(row);
  try{
   ctx=await browser.newContext({viewport:{width,height},hasTouch:width===390,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:host==='file'});
   await ctx.route('**/*',r=>{let u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&(host==='file'||u.origin!==st.origin)){row.errors.push('external '+u.href);return r.abort()}return r.continue()});
   page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>row.errors.push(e.message));
   await page.addInitScript(()=>{
    const original=CanvasRenderingContext2D.prototype, traces=new WeakMap(),paths=new WeakMap();
    const ok=c=>c.canvas instanceof HTMLCanvasElement&&/^(simulation-canvas|sf-canvas)$/.test(c.canvas.getAttribute('data-testid')||'');
    const memo=c=>{let v=traces.get(c.canvas);if(!v){v={labels:new Map(),lines:new Map(),dots:new Map()};traces.set(c.canvas,v)}return v};
    const screen=(c,x,y)=>{const a=c.getTransform(),e=c.canvas,r=e.getBoundingClientRect();return {x:r.x+(a.a*x+a.c*y+a.e)*r.width/e.width,y:r.y+(a.b*x+a.d*y+a.f)*r.height/e.height}};
    const clear=original.clearRect;original.clearRect=function(){if(ok(this))traces.delete(this.canvas);return clear.apply(this,arguments)};
    const begin=original.beginPath,move=original.moveTo,line=original.lineTo,arc=original.arc,stroke=original.stroke,fill=original.fill,txt=original.fillText;
    original.beginPath=function(){if(ok(this))paths.set(this,[]);return begin.apply(this,arguments)};
    original.moveTo=function(x,y){if(ok(this))paths.get(this)?.push(screen(this,x,y));return move.apply(this,arguments)};
    original.lineTo=function(x,y){if(ok(this))paths.get(this)?.push(screen(this,x,y));return line.apply(this,arguments)};
    original.arc=function(x,y,r){if(ok(this)){const p=screen(this,x,y);paths.get(this)?.push({...p,r:Math.abs(screen(this,x+r,y).x-p.x)})}return arc.apply(this,arguments)};
    original.stroke=function(){if(ok(this)){const p=paths.get(this)||[];if(p.length===2&&this.strokeStyle==='#e2e8f0'){const key=p.map(a=>[a.x.toFixed(1),a.y.toFixed(1)]).join(';');memo(this).lines.set(key,p)}}return stroke.apply(this,arguments)};
    original.fill=function(){if(ok(this)&&this.fillStyle==='#4ade80'){const p=(paths.get(this)||[]).find(z=>z.r>0);if(p)memo(this).dots.set(p.x.toFixed(1)+','+p.y.toFixed(1),p)}return fill.apply(this,arguments)};
    original.fillText=function(label,x,y){if(ok(this)){if(/^E=.+ V$/.test(String(label)))traces.delete(this.canvas);const p=screen(this,x,y),e=this.canvas,r=e.getBoundingClientRect(),k=this.getTransform().a*r.width/e.width,m=this.measureText(label);const t={s:String(label),x:p.x,y:p.y,l:p.x-k*m.actualBoundingBoxLeft,r:p.x+k*m.actualBoundingBoxRight,t:p.y-k*m.actualBoundingBoxAscent,b:p.y+k*m.actualBoundingBoxDescent,c:this.fillStyle};memo(this).labels.set(t.s+'@'+t.x.toFixed(1)+','+t.y.toFixed(1),t)}return txt.apply(this,arguments)};
    window.__readXPlot=c=>{const m=traces.get(c);return m?{labels:[...m.labels.values()],lines:[...m.lines.values()],dots:[...m.dots.values()]}:null};
   });
   if(host==='web'){let u=new URL(st.origin);u.searchParams.set('model',model);u.searchParams.set('preset',preset);await page.goto(u.href,{waitUntil:'networkidle'});await page.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model)}
   else {await page.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});await page.getByTestId('singlefile-shell').waitFor()}
   const selector=host==='web'?'simulation-canvas':'sf-canvas',canvas=page.getByTestId(selector);
   await page.waitForFunction(id=>{let f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null');return f?.mode==='emf-inner-outer'&&f?.t===0&&f?.r===1.5},selector,{timeout:20000});
   const read=()=>canvas.evaluate(e=>JSON.parse(e.dataset.electricalErrorRendered||'null'));
   row.before=await read();let d=row.before;
   assert.equal(d.E,3);assert.equal(d.r,1.5);assert.equal(d.rA,.4);assert.equal(d.rV,150);
   let expected={eFittedV:d.E*d.rV/(d.rV+d.r),rFittedOhm:d.r*d.rV/(d.rV+d.r)};
   assert.ok(Math.abs(d.emf.eFittedV-expected.eFittedV)<2e-6);assert.ok(Math.abs(d.emf.rFittedOhm-expected.rFittedOhm)<2e-6);row.oracle=expected;
   const shot=async n=>{let b=await page.screenshot({animations:'disabled'}),file=host+'-'+width+'x'+height+'-'+n+'.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})};
   await shot('initial');
   const screenshot=fs.readFileSync(path.join(out,row.shots[0].file));
   const plot=await page.evaluate(async ({id,encoded,points})=>{
     const c=document.querySelector('[data-testid="'+id+'"]'),p=window.__readXPlot(c);
     if(!p)throw Error('missing real canvas paint');
     const pool=p.labels;
     const last=s=>pool.filter(z=>z.s===s).at(-1);
     const ly=last('U / V'),lx=last('I / A'),ref=last('理想参照'),fit=last('实测拟合'),mna=last('MNA 测点'),sum=pool.filter(z=>z.s.startsWith('真值 E=')).at(-1);
     if(![ly,lx,ref,fit,mna,sum].every(Boolean))throw Error('missing actual label');
     const h=p.lines.filter(a=>Math.abs(a[0].y-a[1].y)<.3&&a[1].x-a[0].x>75&&Math.abs(a[1].x-lx.x)<2&&a[0].y<lx.y-3&&a[0].y>lx.y-90).sort((a,b)=>b[0].y-a[0].y)[0];
     if(!h)throw Error('no axis with its own painted unit at '+JSON.stringify({lx,ly,lines:p.lines.filter(a=>Math.abs(a[0].y-a[1].y)<.3&&a[1].x-a[0].x>75)}));
     const end=pool.filter(z=>z.s==='1'&&z.y<lx.y&&z.y>h[0].y&&Math.abs(z.x-h[1].x)<25).sort((a,b)=>b.x-a.x)[0];
     if(!end)throw Error('no actual abscissa endpoint '+JSON.stringify({h,lx,ones:pool.filter(z=>z.s==='1')}));
     const im=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src='data:image/png;base64,'+encoded;});
     const cn=document.createElement('canvas');cn.width=im.width;cn.height=im.height;const ctx=cn.getContext('2d');ctx.drawImage(im,0,0);
     const d=ctx.getImageData(0,0,cn.width,cn.height).data;
     const rgb=(x,y)=>{const z=4*(Math.floor(y)*cn.width+Math.floor(x));return Array.from(d.subarray(z,z+3))};
     const neut=v=>Math.min(...v)>83&&Math.max(...v)-Math.min(...v)<63;
     const selected=v=>v[0]>110&&v[0]>v[2]+60&&v[1]>v[2]+35;
     const green=v=>v[1]>80&&v[1]-v[0]>40&&v[1]-v[2]>18;
     const all=(l,r,t,b,match)=>{let n=0;for(let y=Math.max(0,Math.floor(t));y<Math.min(cn.height,Math.ceil(b));y++)for(let x=Math.max(0,Math.floor(l));x<Math.min(cn.width,Math.ceil(r));x++)if(match(rgb(x,y)))n++;return n;};
     const ink=(box,test)=>all(box.l-1,box.r+1,box.t-1,box.b+1,test);
     const axis=h[0].y,blank=[];let longest=0,run=0;
     for(let y=Math.ceil(axis+1);y<Math.floor(end.t);y++){const n=all(end.l-1,end.r+1,y,y+1,neut);blank.push([y,n]);if(n===0)run++;else run=0;longest=Math.max(longest,run)}
     const cr=c.getBoundingClientRect();const clipped=z=>z.l<Math.max(cr.left,0)+1||z.r>Math.min(cr.right,im.width)-1||z.t<Math.max(cr.top,0)+1||z.b>Math.min(cr.bottom,im.height)-1||document.elementFromPoint((z.l+z.r)/2,(z.t+z.b)/2)!==c;
     const overlaps=(a,b)=>a.r>b.l&&b.r>a.l&&a.b>b.t&&b.b>a.t;
     const dots=p.dots.filter(z=>z.x>=h[0].x-1&&z.x<h[1].x&&z.y<h[0].y+1&&z.y>ly.y-30);
     const marks=dots.map(z=>({...z,pixels:all(z.x-z.r-1,z.x+z.r+1,z.y-z.r-1,z.y+z.r+1,green)}));
     const ymax=pool.filter(z=>z.s==='3'&&z.x<h[0].x&&z.y<axis).sort((a,b)=>Math.abs(a.y-ly.y)-Math.abs(b.y-ly.y))[0];if(!ymax)throw Error('missing vertical endpoint tick');
     const mapped=points.map(q=>{const x=h[0].x+(end.x-h[0].x)*q.currentA,y=axis+(ymax.y-axis)*q.voltageV/3;const match=marks.filter(z=>Math.hypot(z.x-x,z.y-y)<.55&&z.pixels>=2);return {x,y,matches:match.length}});
     return {axis:h,mapped,end,lx,ly,ref,fit,mna,sum,blank,longestBlank:longest,ink:{end:ink(end,neut),lx:ink(lx,neut),ly:ink(ly,neut),summary:ink(sum,selected)},marks,legendGap1:fit.l-ref.r,legendGap2:mna.l-fit.r,clipped:[end,lx,ly,ref,fit,mna,sum].filter(clipped).map(z=>z.s),summaryUnitOverlap:overlaps(sum,ly),tickUnitOverlap:overlaps(end,lx),unitLegendOverlap:[ref,fit,mna].some(z=>overlaps(lx,z)),allUnits:[lx.s,ly.s]};
   },{id:selector,encoded:screenshot.toString('base64'),points:d.emf.uiCurve});
   row.plot=plot;
   assert.equal(d.emf.uiCurve.length,5);row.worstVoltageResidual=Math.max(...d.emf.uiCurve.map(p=>Math.abs(p.voltageV-(expected.eFittedV-expected.rFittedOhm*p.currentA))));
   assert.ok(row.worstVoltageResidual<1e-11);
   assert.ok(plot.longestBlank>=3,'native tip/tick and actual numeral need >=3 empty neutral-ink rows');
   assert.ok(plot.marks.filter(z=>z.pixels>=2).length===5&&plot.mapped.length===5&&plot.mapped.every(z=>z.matches===1),'five actual measured dots, each with green native ink');
   assert.ok(plot.legendGap1>=10&&plot.legendGap2>=10,'distinct legend groups');
   assert.ok(!plot.summaryUnitOverlap&&!plot.tickUnitOverlap&&!plot.unitLegendOverlap,'labels do not intersect');
   assert.ok(Object.values(plot.ink).every(n=>n>3),'required labels have physical pixels');
   assert.deepEqual(plot.clipped,[]);
   if(width===390){
    const ids=['emf-source-parameters','emf-ammeter-resistance','emf-voltmeter-resistance'],actors=ids.map(v=>page.getByTestId('direct-scalar-'+v));
    const science=(pane=null)=>canvas.evaluate((c,panel)=>{
      const tr=window.__readXPlot(c),data=JSON.parse(c.dataset.electricalErrorRendered),cr=c.getBoundingClientRect().toJSON(),ppm=data.pxPerCaliperMm/.034,ox=cr.x+data.caliperHandle.x-(-1.85+data.targetV*.034)*ppm,oy=cr.y+data.caliperHandle.y+.76*ppm;
      const rects=[...document.querySelectorAll('[data-testid^="direct-scalar-emf-"]')].filter(el=>el.getClientRects().length).map(el=>({name:el.getAttribute('data-testid'),...el.getBoundingClientRect().toJSON()}));
      if(panel)rects.push({name:'complete outer form',...panel});
      const cross=(r,b,g=1)=>!(r.x+r.width+g<=b.l||b.r+g<=r.x||r.y+r.height+g<=b.t||b.b+g<=r.y);
      const labels=tr.labels.filter(p=>/^(E=|r=|R_A|R_V|R_L|A$|V$|真值|U \/ V|I \/ A|理想参照|实测拟合|MNA 测点|[0-9]+(?:\.[0-9]+)?$)/.test(p.s));
      const diagram={l:ox-1.73*ppm-5,r:ox+1.73*ppm+5,t:oy-1.3*ppm-5,b:oy-.32*ppm+5};
      let conflicts=[];for(const r of rects){for(const s of labels)if(cross(r,s))conflicts.push([r.name,s.s]);if(cross(r,diagram))conflicts.push([r.name,'circuit outline']);for(const pt of tr.dots.filter(z=>z.r&&z.y>oy))if(cross(r,{l:pt.x-pt.r,r:pt.x+pt.r,t:pt.y-pt.r,b:pt.y+pt.r}))conflicts.push([r.name,'datum'])}
      let circuitInk=null;if(cr.width>=360&&cr.width<=380&&cr.height>=215&&cr.height<=230){
        const source=labels.find(p=>p.s.startsWith('E=')),voltmeter=labels.find(p=>p.s==='V'),ammeter=labels.find(p=>p.s==='A'),aLabel=labels.find(p=>p.s.startsWith('R_A=')),rLabel=labels.find(p=>p.s.startsWith('r='));
        if(![source,voltmeter,ammeter,aLabel,rLabel].every(Boolean))throw Error('missing actual circuit caption or meter letter');
        circuitInk={sourceToParallelVoltmeter:voltmeter.x-.15*ppm-source.r,sourceLeft:source.l-cr.x,ammeterTop:ammeter.y-.15*ppm-aLabel.b,internalRTop:ammeter.y-.08*ppm-rLabel.b,sourceLabel:source.s};
      }
      return {canvas:cr,circuitInk,ownerBoxes:rects,labels:labels.map(q=>({text:q.s,left:q.l,right:q.r,top:q.t,bottom:q.b})),circuit:diagram,conflicts};
    },pane);
    row.ownerCheck={closed:await science(),hits:[]};for(const actor of actors)row.ownerCheck.hits.push(await actor.evaluate(el=>{let r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el}));
    const trigger=actors[0];await trigger.click();const target=await trigger.getAttribute('aria-controls'),outer=page.locator('[id="'+target+'"]');await outer.waitFor({state:'visible'});
    row.ownerCheck.open=await science(await outer.boundingBox());await shot('source-open');
    const onTop=await trigger.evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el});row.ownerCheck.openTriggerHit=onTop;assert.ok(onTop,'open form prevents native tap-to-cancel');
    await trigger.evaluate(el=>{window.__xTouch=[];el.addEventListener('pointerdown',e=>window.__xTouch.push({trusted:e.isTrusted,kind:e.pointerType}))});
    await trigger.tap();await outer.waitFor({state:'hidden'});assert.deepEqual(await read(),d);await trigger.tap();await outer.waitFor({state:'visible'});row.ownerCheck.touch=await page.evaluate(()=>window.__xTouch);assert.equal(row.ownerCheck.touch.length,2);assert.ok(row.ownerCheck.touch.every(x=>x.trusted&&x.kind==='touch'));
    const both=[];const fields=outer.locator('input');for(let i=0;i<await fields.count();i++){const f=fields.nth(i);await f.scrollIntoViewIfNeeded();both.push(await f.evaluate(el=>{let b=el.getBoundingClientRect();return {field:el.name,value:el.value,hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===el}}))}
    row.ownerCheck.fields=both;assert.deepEqual(row.ownerCheck.closed.conflicts,[],'closed owners obscure actual science');assert.deepEqual(row.ownerCheck.open.conflicts,[],'entire open form obscures actual science');assert.ok(row.ownerCheck.hits.length===3&&row.ownerCheck.hits.every(Boolean));assert.ok(both.length===2&&both.every(q=>q.hit));
    const verifyCircuit=(p)=>{if(host==='file'){assert.ok(p&&p.sourceLeft>5&&p.sourceToParallelVoltmeter>=3.5&&p.ammeterTop>=3.5&&p.internalRTop>=3.5,'clipped/crowded device caption '+JSON.stringify(p))}};verifyCircuit(row.ownerCheck.closed.circuitInk);verifyCircuit(row.ownerCheck.open.circuitInk);
    const fld=page.getByTestId('direct-scalar-value-emfVolts');await fld.scrollIntoViewIfNeeded();await fld.fill('3.5');await fld.locator('..').getByRole('button',{name:'应用'}).click();
    await page.waitForFunction(i=>JSON.parse(document.querySelector('[data-testid="'+i+'"]').dataset.electricalErrorRendered).E===3.5,selector);
    const changed=await read(),expE=3.5*150/(150+1.5),expr=1.5*150/(150+1.5);
    const diffs=changed.emf.uiCurve.map(q=>Math.abs(q.voltageV-(expE-expr*q.currentA)));
    assert.equal(changed.t,0);assert.equal(changed.emf.uiCurve.length,5);assert.ok(Math.abs(changed.emf.eFittedV-expE)<1e-10&&Math.abs(changed.emf.rFittedOhm-expr)<1e-10&&Math.max(...diffs)<1e-10);assert.notDeepEqual(changed.emf.uiCurve,d.emf.uiCurve);
    row.ownerCheck.changedBody=(await science()).circuitInk;verifyCircuit(row.ownerCheck.changedBody);row.ownerCheck.changed={E:changed.E,t:changed.t,fitE:changed.emf.eFittedV,fitR:changed.emf.rFittedOhm,expected:[expE,expr],data:changed.emf.uiCurve,maxResidual:Math.max(...diffs)};await shot('applied');
    await trigger.click();const fld2=page.getByTestId('direct-scalar-value-emfVolts');await fld2.fill('3');await fld2.locator('..').getByRole('button',{name:'应用'}).click();
    await page.waitForFunction(i=>JSON.parse(document.querySelector('[data-testid="'+i+'"]').dataset.electricalErrorRendered).E===3,selector);const restored=await read();assert.deepEqual(restored,d);row.ownerCheck.restored=true;
   }
   assert.deepEqual(row.errors,[]); row.status='SCOPED_PASS';
  }catch(e){row.error=String(e?.stack||e);if(page)try{let b=await page.screenshot();let file=host+'-HOLD.png';fs.writeFileSync(path.join(out,file),b);row.shots.push({file,bytes:b.length,sha256:sha(b)})}catch{}}
  finally{await ctx?.close()}
 }
 report.status=report.rows.length===4&&report.rows.every(x=>x.status==='SCOPED_PASS')?'SCOPED_PASS':'HOLD';
}catch(e){report.error=String(e?.stack||e)}finally{
 await browser?.close();if(server)await new Promise(r=>server.close(r));
 let raw=JSON.stringify(report,null,2)+'\n';fs.writeFileSync(path.join(out,'report.json'),raw);fs.writeFileSync(path.join(out,'report.sha256'),sha(Buffer.from(raw))+'  report.json\n');console.log(raw);for(const row of report.rows)for(const shot of row.shots.filter(x=>!x.file.includes('HOLD'))){const str=fs.readFileSync(path.join(out,shot.file)).toString('base64'),parts=str.match(/.{1,3000}/g)||[];parts.forEach((p,i)=>console.log('X02_NATIVE '+shot.file+' '+i+' '+parts.length+' '+p))}if(report.status==='HOLD')process.exitCode=1;
}

// Recheck corrected label lanes against the four same host/size controls.
