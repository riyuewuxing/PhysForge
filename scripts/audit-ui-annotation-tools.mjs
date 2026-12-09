// Actual drawing toolbar geometry and functional draw/clear/export on scoped overlay.
// Do not alter the third-party canvas transform, scene, or data.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const phase=process.env.PF_UI_PHASE,product=process.env.PF_UI_PRODUCT,entry=process.env.PF_SHELL_EXPECTED_ENTRY;
assert.ok(['baseline','candidate'].includes(phase)&&product&&entry);
const out=path.resolve('artifacts/ui-t02-annotation-tools-'+phase);fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const rows=[],errors=[],report={source:process.env.GITHUB_SHA,phase,product,entry,rows,errors};
const allExports=process.env.PF_UI_ANNOTATION_ALL_EXPORTS==='1';
report.allExports=allExports;
const {server,origin}=await startDistServer(),browser=await launchBrowser();
try{
 for(const [width,height,touch] of [[1024,571,false],[1733,864,false],[3840,2160,false],[1024,571,true],[820,1180,true]])for(const theme of ['chalkboard','projector']){
  const row={width,height,touch,theme,issues:[],errors:[],external:[],screenshots:[],exports:[]};rows.push(row);
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:true});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(15000);
   p.on('pageerror',e=>row.errors.push(e.message));
   p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
   await ctx.route('**/*',r=>{const u=r.request().url();if(/^https?:/.test(u)&&new URL(u).origin!==new URL(origin).origin){row.external.push(u);return r.abort();}return r.continue();});
   const gate=(ok,msg)=>{if(!ok)row.issues.push(msg);};
   const settle=()=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const shot=async name=>{const file=[width+'x'+height,touch?'touch':'pointer',theme,name].join('--')+'.png';const b=await p.screenshot({path:path.join(out,file)});row.screenshots.push({file,sha256:sha(b)});};
   await p.goto(origin+'/PhysForge/?model=builder-optics-ray',{waitUntil:'domcontentloaded'});
   await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='builder-optics-ray');
   const actual=await p.evaluate(()=>[...document.scripts].map(e=>e.src).find(s=>/\/assets\/index-[^/]+\.js$/.test(s)));
   gate(!!actual&&new URL(actual).pathname===entry,'served entry mismatch');
   if(await p.locator('html').getAttribute('data-theme')!==theme){await p.getByTestId('btn-tools-menu').click();await p.getByTestId('btn-theme').click();await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);}
   if(!await p.getByTestId('tools-menu').isVisible())await p.getByTestId('btn-tools-menu').click();
   await p.getByTestId('btn-annotation').click();
   const overlay=p.getByTestId('excalidraw-overlay'),ed=overlay.locator('.excalidraw');
   await ed.locator('canvas').first().waitFor({state:'visible'});
   await p.waitForFunction(()=>{const e=document.querySelector('[data-testid="export-annotated-png"]');return e&&!e.disabled;});
   await settle();
   const free=ed.getByTestId('toolbar-freedraw'),label=free.locator('xpath=ancestor::label[1]'),button=label.locator('.ToolIcon__icon');
   await button.waitFor({state:'visible'});
   row.chrome=await ed.evaluate(e=>{
    const box=n=>{if(!n)return null;const r=n.getBoundingClientRect(),s=getComputedStyle(n),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {x:r.x,y:r.y,w:r.width,h:r.height,font:s.fontSize,hit:h===n||n.contains(h)};};
    const toolbar=e.querySelector('.App-toolbar'),icons=[...toolbar.querySelectorAll('.ToolIcon__icon')].filter(n=>n.getBoundingClientRect().width>0).map(n=>({testId:n.closest('label')?.querySelector('[data-testid]')?.getAttribute('data-testid')??n.closest('[data-testid]')?.getAttribute('data-testid'),...box(n),svg:box(n.querySelector('svg'))}));
    return {editor:box(e),toolbar:box(toolbar),icons,menu:box(e.querySelector('.App-menu_top')),zoom:box(e.querySelector('.zoom-in-button')),mobile:toolbar.classList.contains('App-toolbar--mobile'),variables:Object.fromEntries(['--lg-button-size','--default-button-size','--lg-icon-size','--default-icon-size','--space-factor'].map(k=>[k,getComputedStyle(e).getPropertyValue(k).trim()]))};
   });
   const u=Math.min(width/1024,height/571);
   for(const q of row.chrome.icons){gate(q.x>=-2&&q.y>=-2&&q.x+q.w<=width+2&&q.y+q.h<=height+2,'tool outside viewport '+q.testId);gate(q.hit,'tool blocked '+q.testId);}
   if(phase==='candidate'&&width>=1500&&width>height){const q=row.chrome.icons.find(i=>i.testId==='toolbar-freedraw');gate(!!q&&q.w>=36*u-2&&q.h>=36*u-2&&q.svg?.w>=16*u-2,'scaled drawing action not met');}
   await shot('before');
   const download=async name=>{const dp=p.waitForEvent('download');await p.getByTestId('export-annotated-png').click();const dl=await dp;const file=[width+'x'+height,touch?'touch':'pointer',theme,name].join('--')+'.png';await dl.saveAs(path.join(out,file));const b=fs.readFileSync(path.join(out,file));gate(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a','invalid PNG export');row.exports.push({file,sha256:sha(b),width:b.readUInt32BE(16),height:b.readUInt32BE(20),bytes:b.length});};
   if(allExports||(width===1024&&!touch))await download('empty-export');
   if(touch)await button.tap();else await button.click();gate(await free.isChecked(),'free draw tool not selected');
   const region=await ed.evaluate(e=>{const a=e.getBoundingClientRect();for(const y of [.55,.48,.65,.4])for(const x of [.45,.4,.5,.35]){const r={x:Math.floor(a.x+a.width*x),y:Math.floor(a.y+a.height*y),width:Math.floor(a.width*.12),height:Math.floor(a.height*.13)};const hit=(x,y)=>document.elementFromPoint(x,y)?.tagName==='CANVAS';if(hit(r.x+10,r.y+10)&&hit(r.x+r.width-10,r.y+r.height-10)&&hit(r.x+r.width/2,r.y+r.height/2))return r;}return null;});
   assert.ok(region,'no safe drawable canvas region');row.region=region;
   const clip=async name=>{const file=[width+'x'+height,touch?'touch':'pointer',theme,name].join('--')+'.png';const b=await p.screenshot({clip:region,path:path.join(out,file)});row.screenshots.push({file,sha256:sha(b)});return sha(b);};
   const alpha=()=>ed.locator('canvas.excalidraw__canvas.static').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return {nonTransparent:n,width:c.width,height:c.height};});
   const before=await clip('region-empty');row.alpha={before:await alpha()};
   gate(row.alpha.before.nonTransparent===0,'initial drawing canvas not transparent');
   const x=region.x+12,y=region.y+12;
   if(touch){
    const cd=await ctx.newCDPSession(p);
    const dispatch=(type,points)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y])=>({x,y,id:1,radiusX:2,radiusY:2,force:1}))});
    await dispatch('touchStart',[[x,y]]);
    const targets=[[region.x+region.width-12,y+region.height*.35],[x+region.width*.4,region.y+region.height-12]];
    let prev=[x,y];for(const target of targets){for(let i=1;i<=12;i++)await dispatch('touchMove',[[prev[0]+(target[0]-prev[0])*i/12,prev[1]+(target[1]-prev[1])*i/12]]);prev=target;}
    await dispatch('touchEnd',[]);await cd.detach();
   }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(region.x+region.width-12,y+region.height*.35,{steps:12});await p.mouse.move(x+region.width*.4,region.y+region.height-12,{steps:12});await p.mouse.up();await p.mouse.move(4,4);}
   await settle();
   const drawn=await clip('region-drawn');gate(before!==drawn,'draw did not alter canvas region');row.alpha.drawn=await alpha();gate(row.alpha.drawn.nonTransparent>0,'no actual painted annotation pixels');await shot('drawn');
   if(allExports||(width===1024&&!touch))await download('drawn-export');
   if(allExports)gate(row.exports.length===2,'required before/after export missing');
   if(row.exports.length===2){
    const [a,b]=row.exports;gate(a.sha256!==b.sha256&&a.width===b.width&&a.height===b.height,'nonempty export unchanged or dimensions changed');
    const sim=await p.getByTestId('simulation-canvas').boundingBox();assert.ok(sim);row.simRect=sim;
    const urls=[a,b].map(q=>'data:image/png;base64,'+fs.readFileSync(path.join(out,q.file)).toString('base64'));
    row.exportDiff=await p.evaluate(async urls=>{
     const rasters=await Promise.all(urls.map(async u=>{const im=new Image();im.src=u;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);return {w:c.width,h:c.height,data:ctx.getImageData(0,0,c.width,c.height).data};}));
     const [a,b]=rasters;let minX=a.w,minY=a.h,maxX=-1,maxY=-1,count=0;
     for(let i=0;i<a.data.length;i+=4)if(Math.max(...[0,1,2,3].map(k=>Math.abs(a.data[i+k]-b.data[i+k])))>10){const n=i/4,x=n%a.w,y=Math.floor(n/a.w);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);count++;}
     return {minX,minY,maxX,maxY,count};
    },urls);
    const sx=a.width/sim.width,sy=a.height/sim.height;
    const expected={minX:(region.x-sim.x)*sx,minY:(region.y-sim.y)*sy,maxX:(region.x+region.width-sim.x)*sx,maxY:(region.y+region.height-sim.y)*sy};
    row.expectedExportRegion=expected;const d=row.exportDiff;
    gate(d.count>20&&d.minX>=expected.minX-8*sx&&d.maxX<=expected.maxX+8*sx&&d.minY>=expected.minY-8*sy&&d.maxY<=expected.maxY+8*sy,'export annotation pixels misplaced relative to simulation');
   }
   await overlay.getByRole('button',{name:'清空板书',exact:true}).click();await settle();
   const cleared=await clip('region-cleared');row.regionRestoredByteExact=cleared===before;row.alpha.cleared=await alpha();
   gate(row.alpha.cleared.nonTransparent===0,'clear left opaque background or painted annotation pixels');
   if(!row.regionRestoredByteExact){
    const prefix=[width+'x'+height,touch?'touch':'pointer',theme].join('--')+'--';
    const urls=['region-empty','region-cleared'].map(n=>'data:image/png;base64,'+fs.readFileSync(path.join(out,prefix+n+'.png')).toString('base64'));
    row.clearRegionDiff=await p.evaluate(async urls=>{const a=await Promise.all(urls.map(async u=>{const im=new Image();im.src=u;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);return g.getImageData(0,0,c.width,c.height).data;}));let changed=0;for(let i=0;i<a[0].length;i+=4)if(Math.max(...[0,1,2,3].map(k=>Math.abs(a[0][i+k]-a[1][i+k])))>10)changed++;return {changed,pixels:a[0].length/4};},urls);
    // A transparent static layer plus near-identical background is required.
    // Allow a few antialiased UI pixels, never opaque replacement of the model.
    gate(row.clearRegionDiff.changed<=Math.max(4,row.clearRegionDiff.pixels*.01),'clear did not restore physical backdrop');
   }
   await shot('cleared');
   await overlay.getByRole('button',{name:'退出板书',exact:true}).click();await overlay.waitFor({state:'hidden'});
  }catch(e){row.errors.push(String(e));}
  finally{await ctx.close();}
  console.log(width,height,touch,theme,row.issues,row.errors);
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 }
}catch(e){errors.push(String(e));}
finally{await browser.close();await new Promise(r=>server.close(r));report.status=errors.length||rows.length!==10||rows.some(r=>r.issues.length||r.errors.length||r.external.length)?'FAIL':'PASS';fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');if(report.status==='FAIL')process.exitCode=1;}
