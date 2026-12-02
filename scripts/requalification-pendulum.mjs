import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';
const out='artifacts/requalification-m11';
fs.mkdirSync(out,{recursive:true});
const rows=[];
const cases=[['small-angle-pendulum-reference','pendulum-compare'],['large-angle-nonisochronous','pendulum-compare'],['damped-phase-spiral','damped-free'],['forced-resonance-peak','forced-resonance']];
const sizes=[[1280,720],[1920,1080],[2560,1440],[3840,2160]];
const {origin,server}=await startDistServer();
let browser;
try{
  browser=await launchBrowser();
  for(const [width,height] of sizes){
    const context=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block'});
    await context.addInitScript(()=>{
      const proto=CanvasRenderingContext2D.prototype, paths=new WeakMap(), rods=new WeakMap();
      const main=ctx=>ctx.canvas.getAttribute('data-testid')==='simulation-canvas';
      for(const k of ['beginPath','moveTo','lineTo','stroke','fillText']){
        const orig=proto[k];
        proto[k]=function(...a){
          if(main(this)){
            if(k==='beginPath')paths.set(this,[]);
            if(k==='moveTo'||k==='lineTo')paths.get(this)?.push(a.slice(0,2));
            if(k==='stroke'&&Math.abs(this.lineWidth/2.2-(1+Math.max(0,Math.min(.56,(Math.min(this.canvas.clientWidth/1600,this.canvas.clientHeight/850)-1)*.4))))<.02){
              const p=paths.get(this);
              if(p?.length===2)rods.set(this,p);
            }
            if(k==='fillText'&&a[0].startsWith('理想刚性杆')){
              const [text,x,y]=a, w=this.measureText(text).width, t=this.getTransform(), canvas=this.canvas.getBoundingClientRect();
              const css=(x,y)=>({x:canvas.x+(t.a*x+t.c*y+t.e)*canvas.width/this.canvas.width,
                y:canvas.y+(t.b*x+t.d*y+t.f)*canvas.height/this.canvas.height});
              this.canvas.dataset.m11Paint=JSON.stringify({label:{start:css(x-w/2,y-parseFloat(this.font)),end:css(x+w/2,y+4)},
                rod:rods.get(this)?.map(q=>css(...q)),font:parseFloat(this.font)});
            }
          }
          return orig.apply(this,a);
        };
      }
    });
    const page=await context.newPage();page.setDefaultTimeout(13000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    try{
      for(const [preset,mode] of cases){
        await page.goto(origin+'/PhysForge/?model=mech-shm-resonance');
        await page.getByTestId('preset-select').selectOption(preset);
        const read=()=>page.getByTestId('simulation-canvas').evaluate(e=>{
          const anchor=id=>document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect().toJSON();
          return {paint:JSON.parse(e.dataset.m11Paint),state:JSON.parse(e.dataset.shmRendered),
            title:anchor('fullscreen-title'),panel:anchor('fullscreen-formula'),dock:anchor('fullscreen-controls')};
        });
        const ready=async()=>{await page.waitForFunction(mode=>{
          const c=document.querySelector('[data-testid=simulation-canvas]');
          return c?.dataset.m11Paint&&JSON.parse(c.dataset.shmRendered??'null')?.mode===mode;
        },mode);await page.evaluate(async()=>{await document.fonts.ready; await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});};
        await ready();
        const pre=await read();
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.getByTestId('btn-exit-fullscreen-speech').waitFor();
        await ready();
        const post=await read();
        assert.deepEqual(post.state,pre.state,'fullscreen transition changed the paused physics');
        const {rod,label,font}=post.paint;
        assert.equal(rod?.length,2);
        for(const p of [...rod,label.start,label.end]){
          assert.ok(p.x>=12&&p.x<post.panel.left-5,'pendulum overlaps formula or is past left boundary');
          assert.ok(p.y>=post.title.bottom+2&&p.y<post.dock.top-4,'pendulum overlaps title or controls');
        }
        const length=Math.hypot(rod[0].x-rod[1].x,rod[0].y-rod[1].y);
        if(width>=1920)assert.ok(length>height*(mode==='forced-resonance'?.20:.29),'pendulum too small in large fullscreen');
        if(width===3840)assert.ok(font>=19,'UHD Canvas label not enlarged');
        const file=width+'-'+preset+'.png';
        const png=await page.screenshot({path:out+'/'+file});
        rows.push({width,height,preset,mode,length,font,stateTime:post.state.t,file,
          sha256:createHash('sha256').update(png).digest('hex'),bounds:post.paint});
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        assert.deepEqual(errors,[]);
      }
    }finally{await context.close();}
  }
  assert.equal(rows.length,16);
  console.log('M11: 16 measured real Canvas checks passed');
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),browser:browser?.version(),rows},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
