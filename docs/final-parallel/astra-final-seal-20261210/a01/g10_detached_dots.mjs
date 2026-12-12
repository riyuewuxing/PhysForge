// Measure unclipped teacher section and *actual* detached PNG drawing.
// We read each frame inside the real canvas API, without rewriting product bytes.
import assert from 'node:assert/strict';
import fs from 'node:fs';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const H=b=>createHash('sha256').update(b).digest('hex');
const family=process.env.PF_KIND,product=process.env.PF_PRODUCT,runner=process.env.PF_ARTIFACT_SHA;
const keys={"E01":["dipole-opposite-charges","equal-same-sign-charges","uniform-three-point-trisection","uniform-reordered-potential","uniform-equal-potential","deflection-capacitor-tube","deflection-plate-contact","deflection-negative-charge","deflection-neutral"],"E10":["uniform-zero-field","uniform-parallel-only","finite-wire-reverse","helmholtz-uniform-core-3d","single-loop-biot-savart","finite-solenoid-3d","uniform-3d-helical-pitch","uniform-negative-charge","uniform-negative-field"]}[family];assert.equal(keys.length,9);
const magnetic=family==='E10',model=magnetic?'em-3d-magnetic-fields':'em-electrostatic-field',binding=magnetic?'magneticRendered':'electroRendered';
const base=JSON.parse(fs.readFileSync('proof/p03-closure-build/pages.json'));
assert.ok(base.product===product&&base.source===runner&&base.manifestSha256===H(fs.readFileSync('evidence/bound-files.txt')));
const d='evidence/dots-'+family;fs.mkdirSync(d,{recursive:true});
const server=await startDistServer(),browser=await launchBrowser(),result={source:process.env.GITHUB_SHA,product,runner,model,base,rows:[]};
const instrument=()=>{
 const P=CanvasRenderingContext2D.prototype;
 const cold=new WeakMap(),meta=new WeakMap();
 const detached=c=>!c.isConnected&&c.width===960&&c.height===560;
 const get=c=>{let a=meta.get(c);if(!a){a={pens:[],centers:[]};meta.set(c,a);}return a};
 const rect=P.strokeRect,start=P.beginPath,move=P.moveTo,line=P.lineTo,stroke=P.stroke;
 const paths=new WeakMap(),columns=new WeakMap(),observed=new WeakMap();
 P.beginPath=function(...a){if(this.canvas.dataset?.testid==='simulation-canvas')paths.set(this,[]);return start.apply(this,a)};
 P.moveTo=function(...a){paths.get(this)?.push(a);return move.apply(this,a)};
 P.lineTo=function(...a){paths.get(this)?.push(a);return line.apply(this,a)};
 P.stroke=function(...a){
   const c=this.canvas,p=paths.get(this);
   if(c.dataset?.testid==='simulation-canvas'&&p?.length>=8){
    const xs=p.map(z=>z[0]),ys=p.map(z=>z[1]);
    if(Math.max(...xs)-Math.min(...xs)<.05&&Math.max(...ys)-Math.min(...ys)>25){
     const t=this.getTransform(),xx=xs[0]*t.a+t.e,cc=columns.get(c)||[];
     if(!cc.some(x=>Math.abs(xx-x)<.2))cc.push(xx);columns.set(c,cc);
    }
   }
   return stroke.apply(this,a);
 };
 P.strokeRect=function(x,y,w,h){
   const c=this.canvas;if(c.dataset?.testid==='simulation-canvas'&&w>30&&Math.abs(w-h)<1e-3){
     const t=this.getTransform();cold.set(c,[x*t.a+t.e,y*t.d+t.f,w*t.a,h*t.d]);
     observed.set(c,columns.get(c)||[]);columns.set(c,[]);
   } return rect.apply(this,arguments);
 };
 const arc=P.arc,fill=P.fillText,blob=HTMLCanvasElement.prototype.toBlob;
 P.arc=function(x,y,r){
   if(detached(this.canvas))get(this.canvas).centers.push([x,y,r,this.globalAlpha,this.fillStyle]);
   return arc.apply(this,arguments);
 };
 P.fillText=function(t,x,y){
   if(detached(this.canvas))get(this.canvas).pens.push([String(t),x,y,this.globalAlpha]);
   return fill.apply(this,arguments);
 };
 HTMLCanvasElement.prototype.toBlob=function(){
   if(detached(this)&&meta.has(this))window.__a01Paper=get(this);
   return blob.apply(this,arguments);
 };
 window.__a01Frame=c=>cold.get(c);window.__a01Columns=c=>observed.get(c);
};
try{
 for(const key of keys){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true,serviceWorkers:'block',locale:'zh-CN'});
   const p=await ctx.newPage();p.setDefaultTimeout(14500);
   const row={key,errors:[],stock:[],http:[],issues:[]};result.rows.push(row);const b=k=>p.getByTestId(k);
   p.on('pageerror',e=>row.errors.push(e.message));await p.addInitScript(instrument);
   await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==server.origin){row.http.push(u.host);return r.abort()}return r.continue()});
   try{
    await p.goto(server.origin+'/PhysForge/?model='+model+'&preset='+key);
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();
    assert.equal(await b('preset-select').inputValue(),key);
    if(magnetic){await b('three-stage-container').waitFor({state:'visible'});if(!await b('btn-view-3d').isVisible())await b('btn-tools-menu').click();await b('btn-view-3d').click();if(await b('tools-menu').isVisible())await b('btn-tools-menu').click();}
    await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k]||'null')?.t===0,binding);
    const cv=b('simulation-canvas'),state=()=>cv.evaluate((c,k)=>JSON.parse(c.dataset[k]),binding);
    if(key==='finite-wire-reverse'){
      for(const [width,height] of [[1440,900],[1024,640],[1280,720],[1729,863],[1920,1080],[3840,2160]]){
        await p.setViewportSize({width,height});await p.waitForTimeout(460);
        const m=await cv.evaluate(c=>{
          const r=c.getBoundingClientRect(),b=[r.x,r.y,r.width,r.height],f=window.__a01Frame(c);
          const o=document.querySelector('[data-testid=right-control-panel]')?.getBoundingClientRect();
          if(!o||!f)return {canvas:b};
          const box=[r.x+f[0]*r.width/c.width,r.y+f[1]*r.height/c.height,f[2]*r.width/c.width,f[3]*r.height/c.height];
          const lines=window.__a01Columns(c).map(x=>r.x+x*r.width/c.width);
          return {canvas:b,box,lines,separation:Math.min(...lines)-box[0]-box[2],panel:[o.x,o.y,o.width,o.height],horizontal:o.x-box[0]-box[2],above:box[1]-r.y,below:r.height/2+r.y-box[1]-box[3]};
        });
        const file=key+'-'+width+'.png',hash=H(await p.screenshot({path:d+'/'+file}));
        row.stock.push({width,height,file,hash,...m});
        if(!m.box||m.lines.length!==3||m.separation<8||!(m.panel[2]>0&&m.horizontal>=6&&m.above>=20&&m.below>=18))row.issues.push('inset:'+width);
      }
      await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(360);
    }
    row.initial=await state();assert.equal(row.initial.t,0);
    const transport=b('topbar').getByTestId('btn-play-pause');await transport.click();
    await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset[k]).t>.22,binding);
    await p.waitForTimeout(key==='deflection-plate-contact'?950:1850);
    if(key!=='deflection-plate-contact')await transport.click();
    const pre=await state();await p.waitForTimeout(100);row.end=await state();
    assert.equal(pre.t,row.end.t);assert.ok(row.end.t>0);
    await b('btn-export-studio').click();await b('tab-export-media').click();
    const [dl]=await Promise.all([p.waitForEvent('download'),b('btn-strobe-composite').click()]);
    const f=key+'-moving.png';await dl.saveAs(d+'/'+f);const buf=fs.readFileSync(d+'/'+f);
    assert.equal(buf.readUInt32BE(16),960);assert.equal(buf.readUInt32BE(20),560);
    row.output={file:f,hash:H(buf),bytes:buf.length};row.draw=await p.evaluate(()=>window.__a01Paper);
    const a=row.draw.centers.filter(t=>t[3]<.99999);
    row.history=a;row.dots=a.length;row.positionText=await b('export-studio-drawer').getByText(/圆点为各次位置/).count();
    if(row.positionText!==1||a.length!==11||a.some(([x,y,r,t],i)=>Math.abs(t-(.25+.75*i/11))>1e-5||x<r||y<r||x>960-r||y>560-r))row.issues.push('historical-centres');
    if(!row.draw.pens.length||row.draw.pens.some(t=>t[3]!==1))row.issues.push('historic type');
    if(row.errors.length||row.http.length)row.issues.push('network or browser error');
   }catch(e){row.failure=String(e.stack||e).slice(0,1200);console.log(key,row.failure);await p.screenshot({path:d+'/'+key+'-failure.png'}).catch(()=>{});}
   finally{await ctx.close();fs.writeFileSync(d+'/report.json',JSON.stringify(result));}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
assert.ok(result.rows.length===9&&result.rows.every(r=>!r.failure&&!r.issues.length),JSON.stringify(result.rows.map(t=>[t.key,t.issues,t.failure?.slice(0,120)])));
