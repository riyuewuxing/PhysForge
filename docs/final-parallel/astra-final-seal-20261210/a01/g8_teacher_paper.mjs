// The teacher already offers a white 960x560 strobe. Exercise its real
// download on unmodified paused stock, with no transport, edits or other routes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const raw=fs.readFileSync(process.env.A01+'/g8_authorized_paper_subset.json');assert.equal(hash(raw),'2271ccefbc76b93394ce31d330f985bb109523a23f25d98d92767f2f295c1a61');
const all=JSON.parse(raw);assert.equal(all.length,1);const group=Number(process.env.PF_GROUP);
assert.ok(Number.isInteger(group)&&group>=0&&group<1);
const flat=all.flat();assert.equal(flat.length,11);assert.equal(new Set(flat.map(r=>r.join('/'))).size,11);
const original=fs.readFileSync(process.env.A01+'/g4_authorized_nonpassive.json');assert.equal(hash(original),'e8a572b9f0e654e1e03fe3827f6ec827afeb77d6a1ee054dd0ada79557ba2aa1');
const approved=new Set(JSON.parse(original).flat().map(r=>r.join('/')));assert.ok(flat.every(r=>approved.has(r.join('/'))),'scope extension');
const classes=all[group],out='evidence/stock-'+group,base=process.env.PF_BASE,origin=base==='root'?'/':'/PhysForge/';
fs.mkdirSync(out,{recursive:true});
const report={source:process.env.GITHUB_SHA,product:process.env.PF_PRODUCT,group,base,queue:hash(raw),rows:[],scope:'Teacher, explicit positive stock, initial state, white strobe only. No playback, no inputs or formal science claims. Every issue remains per-key. Text samples are the actual draw styles, positions and local pre-ink samples, not a numerical pass verdict on readability.'};
const browser=await launchBrowser(),server=await startDistServer();
async function run([model,preset],order){
 const row={model,preset,order,status:'HOLD',errors:[]};
 const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:true,locale:'zh-CN',viewport:{width:1440,height:900},deviceScaleFactor:1});
 const page=await ctx.newPage();page.setDefaultTimeout(12500);
 const by=k=>page.getByTestId(k);
 page.on('pageerror',e=>row.errors.push(String(e.message)));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(server.origin+'/'))row.errors.push('external-request');});
 try{
  await page.goto(server.origin+origin+'?model='+encodeURIComponent(model)+'&preset='+encodeURIComponent(preset));
  await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  if(!await by('preset-select').isVisible())await by('rail-btn-parameters').click();
  assert.equal(await by('preset-select').inputValue(),preset);
  const initial=await by('btn-play-pause').getAttribute('aria-label');row.transport=initial;assert.equal(initial,'运行','stock must stay paused');
  await by('btn-export-studio').click();await by('export-studio-drawer').waitFor({state:'visible'});
  await by('tab-export-media').click();
  await page.evaluate(async()=>{
   await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const sink=window.__paperData={text:[],draws:0};
   const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText,clear=proto.clearRect;
   const target=ctx=>!ctx.canvas.isConnected&&ctx.canvas.width===960&&ctx.canvas.height===560;
   proto.clearRect=function(...args){if(target(this))sink.clears=(sink.clears??0)+1;return Reflect.apply(clear,this,args)};
   proto.fillText=function(str,x,y,...rest){
    if(target(this)){
     sink.draws++;
     if(sink.text.length<160){
      const r=this.measureText(str),t=this.getTransform(),px=x+(r.actualBoundingBoxRight-r.actualBoundingBoxLeft)/2,py=y+(r.actualBoundingBoxDescent-r.actualBoundingBoxAscent)/2;
      const cx=t.a*px+t.c*py+t.e,cy=t.b*px+t.d*py+t.f;
      const bg=cx>=0&&cx<960&&cy>=0&&cy<560?Array.from(this.getImageData(Math.floor(cx),Math.floor(cy),1,1).data):null;
      sink.text.push({text:String(str).slice(0,120),x,y,cx,cy,bg,style:typeof this.fillStyle==='string'?this.fillStyle:'gradient',alpha:this.globalAlpha,font:this.font,matrix:[t.a,t.b,t.c,t.d,t.e,t.f],box:[-r.actualBoundingBoxLeft,-r.actualBoundingBoxAscent,r.actualBoundingBoxRight,r.actualBoundingBoxDescent],maxWidth:rest[0]??null});
     }
    }
    return Reflect.apply(fill,this,[str,x,y,...rest]);
   };
  });
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:17500}),by('btn-strobe-composite').click()]);
  const f=model+'--'+preset+'.png';await download.saveAs(out+'/'+f);const raw=fs.readFileSync(out+'/'+f);
  assert.equal(raw.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(raw.readUInt32BE(16),960);assert.equal(raw.readUInt32BE(20),560);
  row.image={f,sha256:hash(raw),bytes:raw.length};row.draw=await page.evaluate(()=>window.__paperData);
  assert.equal(await by('btn-play-pause').getAttribute('aria-label'),initial);
  assert.deepEqual(row.errors,[]);
  const text=row.draw.text.filter(t=>t.text.trim()&&t.alpha>=.75);
  assert.ok(text.length>0 && text.every(t=>t.bg!==null),'detached sheet lost its text');
  if(model==='mech-kinematics-chase')assert.ok(text.some(t=>t.text==='A')&&text.some(t=>t.text==='B')&&text.filter(t=>t.text.startsWith('x=')).length>=2,'both cars, own signed readouts');
  row.status='DOWNLOADED';
 }catch(e){row.error=String(e.stack||e).slice(0,1500);await page.screenshot({path:out+'/'+model+'--'+preset+'-error.png'}).catch(()=>{});}
 finally{await ctx.close();}
 return row;
}
try{for(const [i,entry]of classes.entries()){const row=await run(entry,i);report.rows.push(row);fs.writeFileSync(out+'/report.json',JSON.stringify(report));if(row.status!=='DOWNLOADED')console.warn(row.model,row.preset,row.error);}}
finally{await browser.close();await new Promise(resolve=>server.server.close(resolve));}
assert.equal(report.rows.length,classes.length);assert.ok(report.rows.every(row=>row.status==='DOWNLOADED'),'missing actual classroom strobe data');
