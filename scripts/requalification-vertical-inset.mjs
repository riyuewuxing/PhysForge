import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const out='artifacts/requalification-m06-inset';
fs.mkdirSync(out,{recursive:true});
const {origin,server}=await startDistServer();
const chart=[];
let browser;
try{
  browser=await launchBrowser();
  for(const [width,height] of [[1440,900],[1920,1080]]){
    const c=await browser.newContext({viewport:{width,height},locale:'zh-CN',serviceWorkers:'block'});
    try{
      await c.addInitScript(()=>{
        const p=CanvasRenderingContext2D.prototype,original=p.fillText;
        p.fillText=function(text,x,y,...rest){
          if(text==='脱轨点局部放大'&&this.canvas.dataset.testid==='simulation-canvas'){
            this.canvas.dataset.releaseInsetPaint=JSON.stringify({x,y,clientWidth:this.canvas.clientWidth,clientHeight:this.canvas.clientHeight});
          }
          return original.call(this,text,x,y,...rest);
        };
      });
      const page=await c.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(origin+'/PhysForge/?model=mech-vertical-circular');
      await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='mech-vertical-circular' && document.querySelector('[data-testid=preset-select] option[value=outer-launch-release]'));
      await selectPreset(page,'outer-launch-release',true);
      await page.waitForFunction(()=>document.querySelector('[data-testid=simulation-canvas]')?.dataset.verticalRendered);
      const canvas=page.getByTestId('simulation-canvas');
      const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
      assert.equal(await canvas.getAttribute('data-release-inset-paint'),null,'unnecessary magnification at launch');
      await play.click();
      await page.waitForFunction(()=>{
        const e=document.querySelector('[data-testid=simulation-canvas]'),s=JSON.parse(e?.dataset.verticalRendered??'null');
        return e?.dataset.releaseInsetPaint&&s?.derailed===1&&s.t>2.12;
      },null,{timeout:15000});
      await play.click();
      const state=JSON.parse(await canvas.getAttribute('data-vertical-rendered'));
      const paint=JSON.parse(await canvas.getAttribute('data-release-inset-paint'));
      assert.equal(state.normalForceN,0);assert.equal(state.derailTime,0);
      assert.ok(paint.x>100&&paint.x<paint.clientWidth*.5&&paint.y>=45);
      const name=width+'-release-inset.png',png=await page.screenshot({path:out+'/'+name});
      chart.push({width,height,state,paint,name,hash:createHash('sha256').update(png).digest('hex')});
      assert.deepEqual(errors,[]);
    }finally{await c.close();}
  }
  assert.equal(chart.length,2);
}finally{
  fs.writeFileSync(out+'/report.json',JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),indexSha256:createHash('sha256').update(fs.readFileSync('apps/web/dist/index.html')).digest('hex'),browser:browser?.version(),chart},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
