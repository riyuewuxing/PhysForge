import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, readDisplayedTime } from './visual-audit.mjs';

const out = process.env.PHYSFORGE_T02R_OUT || 'artifacts/t02r';
fs.mkdirSync(out,{recursive:true});
const report = {sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  indexSha256:createHash('sha256').update(fs.readFileSync('apps/web/dist/index.html')).digest('hex'),
  runs:[], errors:[]};
const provenanceFile='apps/web/dist/t02-build-provenance.json';
if(process.env.GITHUB_ACTIONS==='true'){
  const p=JSON.parse(fs.readFileSync(provenanceFile,'utf8'));
  const root='apps/web/dist';
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
  const scan=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name < b.name ? -1 : a.name > b.name ? 1 : 0).flatMap(e=>{
    const name=path.join(dir,e.name);
    return e.isDirectory()?scan(name):name===provenanceFile?[]:[[path.relative(root,name),hash(fs.readFileSync(name))]];
  });
  assert.equal(p.source,report.sha);assert.equal(p.indexSha256,report.indexSha256);
  assert.equal(p.distSha256,hash(JSON.stringify(scan(root))));report.dist=p;
}
const {server,origin} = await startDistServer();
let browser;
const image=async(page,name)=> {
  const data=await page.screenshot({path:path.join(out,name+'.png')});
  return createHash('sha256').update(data).digest('hex');
};
const settled=page=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<4;i++)await new Promise(requestAnimationFrame);});
const by=(p,id)=>p.getByTestId(id);
const raw=page=>by(page,'uplot-container').evaluate(n=>({
  count:Number(n.dataset.sampleCount), t:Number(n.dataset.lastSampleT || JSON.parse(n.dataset.e04LastSample||'null')?.t),
  channels:[n.dataset.plotChannelA,n.dataset.plotChannelB], sample:JSON.parse(n.dataset.e04LastSample||'null'),
  axis:n.dataset.scopeAxisCssPx, geometry:n.dataset.scopePlotSize, instances:n.querySelectorAll('.uplot').length,
}));
const approx=(a,b,tol=0.02)=>Math.abs(a-b)<=tol;
try {
  browser=await launchBrowser();report.browser=browser.version();
  for(const dpr of [1,2]){
    const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:dpr,locale:'zh-CN'});
    await context.addInitScript(()=>{
      const draw=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(str,...args){
        if(this.canvas.closest('.uplot') || this.canvas.dataset.testid==='simulation-canvas'){
          const marks=window.__pfT02rPaint ||= [];
          marks.push({which:this.canvas.closest('.uplot')?'plot':'stage',str:String(str),font:this.font});
          if(marks.length>1024)marks.splice(0,512);
        }
        return draw.call(this,str,...args);
      };
    });
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.errors.push('external '+r.url());});
    const row={dpr,styles:[]};report.runs.push(row);
    await page.goto(origin+'/PhysForge/?model=em-induction-double-rod');
    await by(page,'preset-select').selectOption('single-rod-battery-drive');
    await settled(page);
    const play=by(page,'topbar').getByTestId('btn-play-pause');
    if(await play.getAttribute('aria-label')!=='暂停')await play.click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid=uplot-container]')?.dataset.sampleCount)>12);
    await play.click();await settled(page);
    const base=await raw(page);
    assert.ok(base.sample && base.count>12 && base.t>0);
    const time=await readDisplayedTime(page);
    for(const [width,height,axis] of [[1280,720,'uplot-default'],[1920,1080,'15'],[1680,840,'uplot-default'],[2560,1440,'20'],[3840,2160,'26'],[1280,720,'uplot-default']]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(a=>document.querySelector('[data-testid=uplot-container]')?.dataset.scopeAxisCssPx===a,axis);
      await settled(page);
      const now=await raw(page);
      assert.deepEqual([now.count,now.t,now.channels,now.sample,now.instances],[base.count,base.t,base.channels,base.sample,1]);
      assert.equal(await readDisplayedTime(page),time);
      const style=await page.evaluate(()=>{
        const panel=document.querySelector('[data-testid=right-control-panel]').getBoundingClientRect();
        const header=document.querySelector('[data-testid=topbar]').getBoundingClientRect();
        const cover=document.querySelector('[data-testid=stage-canvas-box]').getBoundingClientRect();
        const mark=window.__pfT02rPaint?.filter(m=>m.which==='plot'&&m.str.endsWith('s')).at(-1);
        return {panel:panel.width,header:header.height,dpr:devicePixelRatio,stageRatio:cover.width*cover.height/(innerWidth*innerHeight),mark};
      });
      assert.equal(style.dpr,dpr);
      if(width===1280){assert.equal(style.panel,272);assert.equal(style.header,48);}
      if(width===3840){assert.ok(style.panel/width>.16&&style.panel/width<.18);assert.ok(style.header/height>.05);assert.ok(style.stageRatio>.86);}
      if (axis!=='uplot-default') {
        const paintedPx=Number(style.mark?.font.match(/([0-9.]+)px/)?.[1]);
        assert.ok(approx(paintedPx/dpr,Number(axis),1),JSON.stringify(style.mark));
      }
      row.styles.push({width,height,axis,style,now});
      if([1280,3840].includes(width)&&dpr===1)
        row.styles.at(-1).screenshot=await image(page,'e04-dpr1-'+width+'-'+row.styles.length);
    }
    const toFull=by(page,'btn-fullscreen-speech');
    await toFull.click(); await by(page,'btn-exit-fullscreen-speech').click();
    await settled(page);const back=await raw(page);
    assert.deepEqual([back.count,back.t,back.channels,back.sample],[base.count,base.t,base.channels,base.sample]);
    assert.equal(await readDisplayedTime(page),time);
    if(dpr===1){
      await page.setViewportSize({width:1920,height:1080});
      await by(page,'topbar').getByTestId('btn-reset').click();
      const b=by(page,'param-slider-magneticB');
      await by(page,'btn-toggle-formula-values').click();
      await b.focus();await b.press('ArrowRight');
      await page.waitForFunction(()=>window.__pfT02rPaint?.some(x=>x.which==='stage'&&x.str.includes('F安 =')));
      const value=Number(await b.inputValue());
      const expected=(3*value).toFixed(2);
      assert.ok(value>1.5);
      await page.waitForFunction(expected=>{
        const dom=document.querySelector('[data-testid=formula-card] [data-formula-id=faraday-emf]')?.textContent??'';
        const painted=window.__pfT02rPaint?.filter(x=>x.which==='stage'&&x.str.startsWith('F安 =')).at(-1)?.str;
        return dom.includes(expected)&&painted?.includes(expected);
      },expected);
      const visible=await by(page,'param-value-magneticB').textContent();
      assert.ok(approx(parseFloat(visible),value));
      row.analytic={value,readout:visible,force:expected,oracle:'at v=0, I=E/R=3 A; |F|=B L I, L=1 m'};
      await page.setViewportSize({width:3840,height:2160});
      await toFull.click();await settled(page);
      const math=await by(page,'fullscreen-formula').evaluate(card=>{
        const r=card.getBoundingClientRect(),s=card.querySelector('.katex-html'),m=s?.getBoundingClientRect();
        const buttons=Array.from(document.querySelectorAll('[data-testid=fullscreen-controls] button')).filter(b=>!b.disabled)
          .map(b=>{const q=b.getBoundingClientRect(); const hit=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return {hit:b===hit||b.contains(hit),h:q.height};});
        return {within:!!m&&m.left>=r.left&&m.right<=r.right&&m.top>=r.top&&m.bottom<=r.bottom,buttons};
      });
      assert.ok(math.within && math.buttons.every(b=>b.hit&&b.h>=72),JSON.stringify(math));
      row.fullscreen=math;row.screenshot=await image(page,'e04-uhd-fullscreen');
      await by(page,'btn-exit-fullscreen-speech').click();
    }
    await context.close();
  }
  assert.deepEqual(report.errors,[]);
  console.log('T02R PASS',JSON.stringify(report.runs.map(r=>({dpr:r.dpr,transitions:r.styles.length,analytic:r.analytic}))));
} catch(e) {
  report.errors.push(String(e));
  console.error(e);
  process.exitCode=1;
} finally {
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
}

