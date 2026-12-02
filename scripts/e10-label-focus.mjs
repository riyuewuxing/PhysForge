import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';

const origin=process.env.AUDIT_ORIGIN;
if(!origin)throw Error('AUDIT_ORIGIN required');
const dir='artifacts/e10-label-focus';fs.mkdirSync(dir,{recursive:true});
const results=[],errors=[];
const browser=await chromium.launch({headless:true});
try{
  for(const test of [{name:'desktop',width:1440,height:900},{name:'compact',width:1024,height:768}]){
    const context=await browser.newContext({viewport:{width:test.width,height:test.height},deviceScaleFactor:1,serviceWorkers:'block'});
    try{
      const page=await context.newPage();
      page.on('pageerror',e=>errors.push(String(e)));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))errors.push('external '+r.url());});
      await page.addInitScript(()=>{
        const proto=CanvasRenderingContext2D.prototype,records=new WeakMap();
        const target=c=>c.canvas.dataset.testid==='simulation-canvas';
        const state=c=>{if(!records.has(c))records.set(c,{segments:[],path:[],lastArc:null,labels:[]});return records.get(c);};
        const wrap=(name,observe)=>{const original=proto[name];proto[name]=function(...args){if(target(this))observe(this,args);return Reflect.apply(original,this,args);};};
        wrap('fillRect',(c,[x,y,w,h])=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1)records.set(c,{segments:[],path:[],lastArc:null,labels:[]});});
        wrap('beginPath',c=>{state(c).path=[];});
        wrap('moveTo',(c,[x,y])=>state(c).path.push({x,y,move:true}));
        wrap('lineTo',(c,[x,y])=>state(c).path.push({x,y}));
        wrap('arc',(c,[x,y,r])=>{state(c).lastArc={x,y,r};});
        wrap('stroke',c=>{if(['#67e8f9','#0369a1'].includes(c.strokeStyle)){const s=state(c);for(let i=1;i<s.path.length;i++){if(!s.path[i].move)s.segments.push([s.path[i-1].x,s.path[i-1].y,s.path[i].x,s.path[i].y]);}}});
        wrap('fillText',(c,[text,x,y])=>{
          const s=state(c),m=c.measureText(text);
          const box={left:x-m.actualBoundingBoxLeft,right:x+m.actualBoundingBoxRight,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent};
          if(text==='B'||text==='v'||text==='a洛')s.labels.push({text,...box});
          if(/^v⊥=/.test(text)){window.__e10LabelFrame={text,x,y,box,anchor:s.lastArc,segments:s.segments.slice(),labels:s.labels.slice(),font:c.font,color:c.fillStyle,width:c.canvas.width,height:c.canvas.height};}
        });
      });
      const url=new URL(origin+'/PhysForge/');url.searchParams.set('model','em-3d-magnetic-fields');
      await page.goto(url.href,{waitUntil:'networkidle'});
      await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId==='em-3d-magnetic-fields');
      await page.getByTestId('btn-fullscreen-speech').click();
      const toggle=page.getByTestId('btn-view-3d-fullscreen');
      await toggle.waitFor({state:'visible'});
      if((await toggle.textContent())?.includes('3D 空间'))await toggle.click();
      const stage=page.getByTestId('three-stage-container');await stage.waitFor({state:'visible',timeout:20000});
      await page.waitForFunction(()=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT)===0,null,{timeout:15000});
      const t=await page.getByTestId('topbar').textContent();
      await toggle.click();await stage.waitFor({state:'detached',timeout:20000});
      const canvas=page.getByTestId('simulation-canvas');await canvas.waitFor({state:'visible'});
      await page.mouse.move(3,3);
      await page.waitForFunction(()=>window.__e10LabelFrame?.anchor&&window.__e10LabelFrame?.segments.length>0);
      const result=await page.evaluate(()=>window.__e10LabelFrame);
      await page.screenshot({path:dir+'/'+test.name+'.png'});
      const {box,anchor,segments,labels}=result;
      assert.equal(anchor.r,7,'idle handle should remain visible');
      assert(result.y-anchor.y>=18,'label baseline must clear axial line');
      assert(box.top-anchor.y>=6,'actual text ink must clear drag anchor axis');
      assert(box.left>=0&&box.right<=result.width&&box.top>=0&&box.bottom<=result.height,'label clipped');
      const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
      assert(!labels.some(l=>overlap(box,l)),'vector label overlap');
      // Clip each actual painted magnetic-field segment against the label's ink rectangle.
      const intersects=([x,y,X,Y])=>{
        const dx=X-x,dy=Y-y;let lo=0,hi=1;
        for(const [p,q] of [[-dx,x-box.left],[dx,box.right-x],[-dy,y-box.top],[dy,box.bottom-y]]){
          if(Math.abs(p)<1e-12){if(q<0)return false;continue;}
          const a=q/p;if(p<0)lo=Math.max(lo,a);else hi=Math.min(hi,a);if(lo>hi)return false;
        }return true;
      };
      const intersections=segments.filter(intersects);
      results.push({name:test.name,text:result.text,anchor,box,labels,segments:segments.length,intersections,viewport:[result.width,result.height]});
      console.log('E10_LABEL',JSON.stringify(results.at(-1)));
      assert.equal(intersections.length,0,'field line crosses actual label ink');
      const timeOf=s=>s?.match(/t\s*=\s*([0-9.]+)\s*s/)?.[1];
      assert(timeOf(t)!==undefined&&timeOf(await page.getByTestId('topbar').textContent())===timeOf(t),'paused time changed');
      await toggle.click();await stage.waitFor({state:'visible',timeout:20000});
      await page.waitForFunction(()=>Number(document.querySelector('[data-testid="three-stage-container"]')?.dataset.morphT)===0,null,{timeout:15000});
    }finally{await context.close();}
  }
  assert.deepEqual(errors,[]);
}finally{
  fs.writeFileSync(dir+'/report.json',JSON.stringify({results,errors},null,2));
  await browser.close();
}
