// Real teacher downloads, from the named stock only. All contexts are
// anonymous, local to the public runner and have no saved teaching data.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {startSubpathServer,launchBrowser,basePrefix,oppositeIndex,isAllowedRequest} from '../../../../../../scripts/e2e-subpath-and-export.mjs';
const {PF_HOST:host,PF_UI_PRODUCT:product,PF_ART_SOURCE:source,GITHUB_SHA:runner}=process.env;
const id='builder-mechanics-lab/newtons-cradle-chain';
const roster=JSON.parse(fs.readFileSync(new URL('./shards.json',import.meta.url)));
assert.equal(['native-0','native-1','native-2','native-3'].flatMap(k=>roster[k]).filter(s=>s===id).length,1);
assert.ok(['root','pages'].includes(host));
assert.equal(basePrefix,host==='root'?'/':'/PhysForge/');
const sha=b=>createHash('sha256').update(b).digest('hex');
const out='evidence/rail';fs.mkdirSync(out,{recursive:true});
const report={source,product,runner,host,basePrefix,scope:id,rows:[]};
const save=()=>fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
const {server,origin}=await startSubpathServer();
assert.equal((await fetch(origin+oppositeIndex)).status,404);
const browser=await launchBrowser();report.browser=browser.version();
async function paperAt(step){
  const [model,key]=id.split('/');
  const d=out+'/'+step;fs.mkdirSync(d,{recursive:true});
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  const p=await ctx.newPage();p.setDefaultTimeout(12000);
  const row={id,model,key,objects:[],errors:[],status:'HOLD'};report.rows.push(row);
  p.on('pageerror',e=>row.errors.push(e.message.slice(0,190)));
  p.on('response',r=>{if(r.status()>=400)row.errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname);});
  await ctx.route('**/*',route=>isAllowedRequest(route.request().url(),origin)?route.continue():(row.errors.push('outside local base'),route.abort()));
  const b=k=>p.getByTestId(k),scene=b('simulation-canvas');
  const transport=p.locator('header [data-testid=btn-play-pause]:visible').first();
  const settle=()=>p.evaluate(()=>document.fonts.ready.then(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true))))));
  async function grab(label){
    const frame=await scene.evaluate(el=>({
      w:el.width,h:el.height,src:el.toDataURL('image/png').split(',')[1],
      clock:document.querySelector('header .tabular-nums')?.textContent??'',
      traces:Object.entries(el.dataset).filter(([k,v])=>k.endsWith('Rendered')&&v?.startsWith('{')).map(([k,v])=>{
        const state=JSON.parse(v);return {k,t:state.t??null,kind:state.mode??state.device??null,
          outer:state.outerTime??null,count:state.remainingCount??null,expected:state.expectedRemainingCount??null};
      })
    }));
    const bytes=Buffer.from(frame.src,'base64'),file=label+'.png';fs.writeFileSync(d+'/'+file,bytes);
    return {file,sha256:sha(bytes),bytes:bytes.length,width:frame.w,height:frame.h,clock:frame.clock,traces:frame.traces};
  }
  async function dl(button,format){
    const [download]=await Promise.all([p.waitForEvent('download',{timeout:26000}),b(button).click()]);
    const original=download.suggestedFilename();assert.equal(path.basename(original),original);
    const file=format+path.extname(original);assert.match(file,/^[\w-]+\.[A-Za-z0-9]+$/);
    await download.saveAs(d+'/'+file);const bytes=fs.readFileSync(d+'/'+file);
    assert.ok(bytes.length>64);row.objects.push({file,format,original,sha256:sha(bytes),bytes:bytes.length});return bytes;
  }
  async function open(){
    await b('btn-export-studio').click();await b('export-studio-drawer').waitFor({state:'visible'});
  }
  try{
    row.phase='entry';await p.goto(origin+basePrefix+'?model='+model+'&preset='+key,{waitUntil:'load',timeout:28000});
    const shell=p.locator('[data-testid="app-shell"][data-model-id="'+model+'"][data-active-preset="'+key+'"]');
    await shell.waitFor();await settle();
    const read=()=>scene.evaluate(c=>JSON.parse(c.dataset.b4Rendered));
    const stepButton=b('btn-step');await stepButton.waitFor({state:'visible'});await stepButton.focus();
    row.step=step;row.initial=await read();assert.equal(row.initial.t,0);
    for(let i=1;i<=step;i++){
      await stepButton.press('Enter');
      if(i===1){
        await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]').dataset.b4Rendered).rapierActive===1);
        await settle();row.first=await read();
      }
    }
    await settle();const actual=row.actual=await read();
    assert.ok(Math.abs(actual.t-step/60)<1e-10,'exact frame');
    assert.equal(actual.rapierActive,1);
    assert.ok(Math.abs(actual.mechanicalEnergyJ-actual.kineticEnergy-actual.potentialEnergy)<1e-10);
    assert.ok(Math.abs(actual.railOffsetM-actual.railClearanceM-.24)<1e-5);
    if(step===180){
      assert.ok(actual.railClearanceM>2&&actual.lastBallVy < -10&&actual.lastBallY < -4);
      assert.ok(actual.potentialEnergy<0&&actual.kineticEnergy>actual.mechanicalEnergyJ);
    } else assert.ok(actual.railOffsetM<0);
    row.live=await grab('canvas');
    row.phase='paper';await open();const svg=await dl('btn-download-svg','document');
    row.geometry=await p.evaluate(xml=>{
      const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
      const a=(e,k)=>Number(e.getAttribute(k));
      const balls=Array.from(doc.querySelectorAll('circle')).map(e=>[a(e,'cx'),a(e,'cy'),a(e,'r')]);
      const lines=Array.from(doc.querySelectorAll('text')).map(e=>({label:e.textContent,x:a(e,'x'),y:a(e,'y'),size:a(e,'font-size')}));
      return {balls,lines,box:doc.documentElement.getAttribute('viewBox'),error:!!doc.querySelector('parsererror')};
    },svg.toString('utf8'));
    const {balls,lines,box,error}=row.geometry;
    assert.ok(!error&&box==='0 0 720 440'&&balls.length===4&&lines.length===2);
    assert.ok(balls.every(([x,y,r])=>x>r&&x+r<720&&y-r>lines[1].y+8&&y+r<440));
    assert.ok(lines[1].y-lines[0].y>18&&lines[0].y>lines[0].size);
    assert.ok(lines[0].label.includes('t = '+actual.t.toFixed(3)+' s'));
    assert.ok(lines[0].label.endsWith(step===180?'末球已越过轨端':'末球中心未过轨端'));
    assert.ok(lines[1].label.includes('vx = '+actual.lastBallVx.toFixed(2))&&
      lines[1].label.includes('vy = '+actual.lastBallVy.toFixed(2))&&lines[1].label.includes('向右、向上为正'));
    if(step===180)assert.ok(balls[3][1]>balls[2][1]+60,'projected drop');
    const png=await dl('btn-download-png-600','print6x');
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[4320,2640]);
    await b('tab-export-tikz').click();
    const tex=(await dl('btn-download-tikz','tikz')).toString('utf8');
    assert.ok(tex.includes('tikzpicture')&&!tex.includes('NaN')&&tex.includes(actual.lastBallVy.toFixed(2)));
    assert.deepEqual(await read(),actual);
    assert.deepEqual(row.errors,[]);row.status='PASS';row.phase='complete';
  }catch(err){row.why=String(err.stack??err).slice(0,900);}
  finally{await ctx.close();save();console.log(JSON.stringify([row.step,row.phase,row.why?.slice(0,360)]));}
}
try{await paperAt(60);await paperAt(180);}finally{await browser.close();server.close();save();}
assert.equal(report.rows.filter(r=>r.status==='PASS').length,2);
