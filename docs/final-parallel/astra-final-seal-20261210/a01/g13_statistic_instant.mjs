// Measure unclipped teacher section and *actual* detached PNG drawing.
// We read each frame inside the real canvas API, without rewriting product bytes.
import assert from 'node:assert/strict';
import fs from 'node:fs';import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const H=b=>createHash('sha256').update(b).digest('hex');
const family="F02",product=process.env.PF_PRODUCT,runner=process.env.PF_ARTIFACT_SHA;
const keys=['kinetic-md-300-maxwell','md-400-pollen','md-fast-sample'], model='thermo-cycles-kinetic-md', binding='thermalRendered';
const expectation=process.env.PF_KIND;assert.ok(['before','current'].includes(expectation));
const route=process.env.PF_BASE;assert.ok(['root','pages'].includes(route));
const base=JSON.parse(fs.readFileSync('proof/p03-closure-build/'+route+'.json'));
assert.ok(base.product===product&&base.source===runner&&base.manifestSha256===H(fs.readFileSync('evidence/bound-files.txt')));
const d='evidence/dots-'+family;fs.mkdirSync(d,{recursive:true});
const server=await startDistServer(),browser=await launchBrowser(),result={source:process.env.GITHUB_SHA,product,runner,model,base,rows:[]};
const instrument=()=>{
 const P=CanvasRenderingContext2D.prototype;

 const detached=c=>!c.isConnected&&c.width===960&&c.height===560;
 const meta=new WeakMap();const get=c=>{let a=meta.get(c);if(!a){a={pens:[],centers:[],boxes:[]};meta.set(c,a);}return a};
 const outline=P.strokeRect;
 P.strokeRect=function(x,y,w,h){if(detached(this.canvas))get(this.canvas).boxes.push([x,y,w,h,this.globalAlpha]);return outline.apply(this,arguments)};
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
};
try{
 for(const key of keys){
   const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,acceptDownloads:true,serviceWorkers:'block',locale:'zh-CN'});
   const p=await ctx.newPage();p.setDefaultTimeout(14500);
   const row={key,errors:[],stock:[],http:[],issues:[]};result.rows.push(row);const b=k=>p.getByTestId(k);
   p.on('pageerror',e=>row.errors.push(e.message));await p.addInitScript(instrument);
   await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==server.origin){row.http.push(u.host);return r.abort()}return r.continue()});
   try{
    await p.goto(server.origin+(route==='root'?'/?model=':'/PhysForge/?model=')+model+'&preset='+key);
    await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
    if(!await b('preset-select').isVisible())await b('rail-btn-parameters').click();
    assert.equal(await b('preset-select').inputValue(),key);

    const cv=b('simulation-canvas'),state=()=>cv.evaluate((c,k)=>JSON.parse(c.dataset[k]),binding);
    await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k]||'null')?.t===0,binding);
    const init=await state(),n=({'kinetic-md-300-maxwell':300,'md-400-pollen':400,'md-fast-sample':200})[key],tracer=n===200?0:1;
    assert.equal(init.gasSpeeds.length,n);assert.equal(init.mode,'kinetic-md-box');row.initial=init;
    await b('btn-play-pause').click();
    await p.waitForFunction(k=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]').dataset[k]).t>1.25,binding);
    await b('btn-play-pause').click();
    await p.waitForTimeout(250);row.end=await state();
    assert.ok(row.end.t>1.25&&row.end.t===(await state()).t);
    await b('btn-export-studio').click();await b('tab-export-media').click();
    const [dl]=await Promise.all([p.waitForEvent('download'),b('btn-strobe-composite').click()]);
    const f=key+'-moving.png';await dl.saveAs(d+'/'+f);const buf=fs.readFileSync(d+'/'+f);
    assert.equal(buf.readUInt32BE(16),960);assert.equal(buf.readUInt32BE(20),560);
    row.output={file:f,hash:H(buf),bytes:buf.length};row.draw=await p.evaluate(()=>window.__a01Paper);

    const {pens,centers,boxes}=row.draw,A=pens.filter(t=>t[0].startsWith('D='));
    const [x,y,w,h]=boxes[0],inside=centers.filter(([a,b])=>a>=x&&a<=x+w&&b>=y&&b<=y+h);
    row.n=n;row.tracer=tracer;row.histograms=A.map(t=>t[0]);row.inside=inside.length;
    const speeds=[...row.end.gasSpeeds].sort((a,b)=>a-b),u=speeds.reduce((s,t)=>s+t*t,0)/n;
    const dmax=Math.max(...speeds.map((s,j)=>{const F=1-Math.exp(-s*s/u);return Math.max(Math.abs(j/n-F),Math.abs((j+1)/n-F))}));
    const maxv=Math.max(3*Math.sqrt(u),speeds[n-1]*1.000001),tail=100*Math.exp(-maxv*maxv/u);
    row.expected='D='+dmax.toFixed(3)+' · 理论尾部 '+tail.toFixed(3)+'%';
    row.current=A.at(-1)?.[0];
    row.indicator=await b('export-studio-drawer').getByText(/统计与刻度取末帧/).count();
    if(inside.length!==12*(n+tracer))row.issues.push('wrong disk count');
    if(expectation==='before'){
      if(A.length!==12||new Set(row.histograms).size<2||boxes.length!==12*13)row.issues.push('old double exposure not reproduced');
    }else{
      if(A.length!==1||boxes.length!==13||pens.some(a=>a[3]!==1)||row.indicator!==1)row.issues.push('nonterminal mark');
      if(row.current!==row.expected)row.issues.push('final CDF/(tail) vs rendered gas sample');
      if(inside.some(([a,b,r,t],i)=>Math.abs(t-(.25+.75*Math.floor(i/(n+tracer))/11))>1e-5 || !Number.isFinite(a+b+r)||r<=0))row.issues.push('time weighting or position');
      for(let i=0;i<12;i++){const dots=inside.slice(i*(n+tracer),(i+1)*(n+tracer));
       if(dots.filter(z=>z[4]==='#075985').length!==n||dots.filter(z=>z[4]==='#a16207').length!==tracer)row.issues.push('gas/tracer ratio at '+i);
      }
    }
    if(row.errors.length||row.http.length)row.issues.push('network or console');
   }catch(e){row.failure=String(e.stack||e).slice(0,1200);console.log(key,row.failure);await p.screenshot({path:d+'/'+key+'-failure.png'}).catch(()=>{});}
   finally{await ctx.close();fs.writeFileSync(d+'/report.json',JSON.stringify(result));}
 }
}finally{await browser.close();await new Promise(r=>server.server.close(r));}
assert.ok(result.rows.length===3&&result.rows.every(r=>!r.failure&&!r.issues.length),JSON.stringify(result.rows.map(t=>[t.key,t.issues,t.failure?.slice(0,120)])));
