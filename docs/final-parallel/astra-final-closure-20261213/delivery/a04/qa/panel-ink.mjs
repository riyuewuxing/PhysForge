// MIT. Check that the first partially visible readout of the finite-height
// projector card is a scroll cue, not a hidden tail. Genuine browser input.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {startSubpathServer,launchBrowser,basePrefix,isAllowedRequest} from './server.mjs';
const { PF_UI_PRODUCT:product,PF_ART_SOURCE:build,GITHUB_SHA:runner,PF_HOST:host }=process.env;
const out='artifacts/panel';fs.mkdirSync(out,{recursive:true});
assert.equal(product,'465538eb9fafb229af0cedaf04566d06e9a52065');
assert.equal(build,'169841aae402cfc269276a394e0bd9d734af0c31');
const report={product,build,runner,host,rows:[]},save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2));
const {server,origin}=await startSubpathServer(),browser=await launchBrowser();
const model='em-transformer-grid',preset='high-voltage-10x-vs-20x';
const wait=async p=>{await p.waitForTimeout(280);await p.evaluate(()=>document.fonts.ready.then(()=>true));};
try{
 report.version=browser.version();
 for(const [width,height,hasTouch] of [[1024,571,false],[1280,720,true],[820,1180,true],[1920,1080,false]]){
  const row={width,height,hasTouch,model,preset,errors:[],outside:[],shots:[]};report.rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},hasTouch,deviceScaleFactor:1,serviceWorkers:'block'});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(12500);
   p.on('pageerror',err=>row.errors.push(err.message));
   await p.route('**/*',route=>{const url=route.request().url();if(isAllowedRequest(url,origin))return route.continue();row.outside.push(url);return route.abort();});
   const use=el=>hasTouch?el.tap():el.click();
   const tap=name=>use(p.getByTestId(name).filter({visible:true}).first());
   await p.goto(origin+basePrefix+'?model='+model+'&preset='+preset);
   await p.locator('[data-testid=app-shell][data-model-id="'+model+'"][data-active-preset="'+preset+'"]').waitFor();
   if(!await p.getByTestId('btn-theme').isVisible())await tap('btn-tools-menu');
   await tap('btn-theme');if(await p.getByTestId('tools-menu').isVisible())await tap('btn-tools-menu');
   await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
   await tap('btn-fullscreen-speech');
   await p.waitForFunction(()=>!!document.fullscreenElement);
   const outer=p.getByTestId('fullscreen-formula');
   const values=p.getByTestId('stage-formula-values');
   await outer.waitFor();await values.waitFor();await wait(p);
   const shot=async phase=>{
     const file=width+'-'+phase+'.png',bytes=await p.screenshot({path:out+'/'+file});
     row.shots.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
   };
   const measure=()=>outer.evaluate(card=>{
    const read=card.querySelector('[data-testid=stage-formula-values]'), entries=[...read.children];
    const box=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]};
    const scroll=e=>[e.scrollTop,e.clientHeight,e.scrollHeight,getComputedStyle(e).overflowY];
    return {box:box(card),readBox:box(read),outer:scroll(card),inner:scroll(read),lines:entries.length,
     last:box(entries.at(-1)),first:box(entries[0]),widthOverflow:card.scrollWidth-card.clientWidth,
     errors:card.querySelectorAll('.katex-error').length,rows:entries.map(e=>e.innerText?.slice(0,80))};
   });
   row.open=await measure();await shot('initial');
   const session=await ctx.newCDPSession(p);
   const down=async locator=>{
     const box=await locator.boundingBox();assert.ok(box);
     const x=Math.round(box.x+Math.min(10,box.width*.1)),y=Math.round(Math.min(height-6,box.y+box.height*.84));
     if(hasTouch){
      const input=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points});
      await input('touchStart',[{x,y}]);
      for(let j=1;j<=8;j++){await input('touchMove',[{x,y:y-j*Math.floor(Math.min(y-10,Math.max(140,box.height*.75))/8)}]);await p.waitForTimeout(23);}
      await input('touchEnd',[]);
     }else{await p.mouse.move(x,y);await p.mouse.wheel(0,Math.ceil(box.height+800));}
     await wait(p);
   };
   // Start with the outer gutter, then reach the final readout inside it.
   for(let i=0;i<6;i++){const a=await measure();if(a.outer[2]-a.outer[1]-a.outer[0]<2)break;await down(outer);}
   row.scrolledOuter=await measure();
   for(let i=0;i<5;i++){const a=await measure();if(a.inner[2]-a.inner[1]-a.inner[0]<2)break;await down(values);}
   row.scrolled=await measure();await shot('last');
   const a=row.scrolled;
   assert.equal(a.errors,0);assert.ok(a.lines>1);
   assert.ok(a.last[1]>=Math.max(0,a.box[1],a.readBox[1])-2&&a.last[3]<=Math.min(height,a.box[3],a.readBox[3])+2,JSON.stringify(a));
   assert.ok(a.last[0]>=a.box[0]-2&&a.last[2]<=a.box[2]+2);
   const line=values.locator('[data-readout-id]').last();
   const geometry=()=>line.evaluate(e=>{
     const box=e.getBoundingClientRect(),math=e.querySelector('.katex-html');
     const r=document.createRange();r.selectNodeContents(math);const ink=r.getBoundingClientRect();
     return {id:e.dataset.readoutId,text:math.textContent,width:e.clientWidth,scrollWidth:e.scrollWidth,x:e.scrollLeft,
       font:e.dataset.referenceFormulaFont,scrollStyle:getComputedStyle(e).overflowX,left:ink.left-box.left,right:ink.right-box.right};
   });
   row.balanceFirst=await geometry();
   const b=row.balanceFirst;
   assert.ok(b.text.includes('92000.0')&&b.text.includes('8000.0')&&b.text.includes('W'));
   assert.ok(b.left>=-2,'unreachable beginning '+JSON.stringify(b));
   if(b.scrollWidth>b.width+1){
     const box=await line.boundingBox(),x=box.x+box.width*.8,y=box.y+box.height*.68;
     if(hasTouch){
       const input=(type,points)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points});
       await input('touchStart',[{x,y}]);
       for(let j=1;j<=10;j++){await input('touchMove',[{x:x-j*box.width*.063,y}]);await p.waitForTimeout(20);}
       await input('touchEnd',[]);
     }else{await p.mouse.move(x,y);await p.mouse.wheel(400,0);}
     await wait(p);await shot('units');
   }
   row.balanceLast=await geometry();
   assert.ok(row.balanceLast.right<=2,'unreachable end '+JSON.stringify(row.balanceLast));

   await tap('btn-stage-readouts');await values.waitFor({state:'detached'});
   await tap('btn-stage-readouts');await values.waitFor();await wait(p);
   row.reopen=await measure();assert.equal(row.reopen.lines,a.lines);
   await tap('btn-exit-fullscreen-speech');await p.waitForFunction(()=>!document.fullscreenElement);
   await p.getByTestId('topbar').waitFor();assert.deepEqual(row.outside,[]);assert.deepEqual(row.errors,[]);
   row.status='REACHABLE';
  }catch(err){row.status='HOLD';row.reason=String(err.stack).slice(0,700)}
  finally{save();await ctx.close();}
 }
}finally{save();await browser.close();await new Promise(r=>server.close(r))}
console.log(JSON.stringify(report.rows.map(r=>[r.width,r.status,r.reason,r.open?.outer,r.scrolled?.outer])));
assert.ok(report.rows.length===4&&report.rows.every(r=>r.status==='REACHABLE'));
