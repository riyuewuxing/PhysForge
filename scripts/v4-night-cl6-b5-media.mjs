import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const code='builder-custom-ode-lab',product='453365a4279b215a0aac2802737f8b9ba1d49522';
const root='apps/web/dist',priorDir='artifacts/cl6-b5-primary',out='artifacts/v4-night-cl6-b5-media';
fs.mkdirSync(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex');
const cl1=JSON.parse(fs.readFileSync(root+'/t02-build-provenance.json'));
const crawl=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?crawl(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(root,f),sha(fs.readFileSync(f))]];
});
assert.equal(cl1.source,product);
assert.equal(cl1.distSha256,'d5c1cb1fd21c32a8d0ada0f47158894ab8ff3e0002eb1aebdf19c6384b1899ee');
assert.equal(sha(JSON.stringify(crawl(root))),cl1.distSha256);
assert.equal(sha(fs.readFileSync(root+'/index.html')),cl1.indexSha256);
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const harness=git('rev-parse','HEAD');
assert.equal(git('merge-base',product,harness),product);
assert.ok(git('diff','--name-only',product,harness).split('\n').filter(Boolean).every(x=>
  x==='LUNA_CL6_RUN_STATE.json'||/^(scripts\/|docs\/|\.github\/workflows\/)v4-night-cl6-/.test(x)));
const old=fs.readFileSync(priorDir+'/report.json');
assert.equal(sha(old),'060fe98da51a2ac79c7db6db261d683be888734b09861db42a11f29e27cea90a');
const report=JSON.parse(old);assert.equal(report.product,product);
const allow=new Map([
 ['harmonic-undamped',['harmonic-custom',1.62]],['nonlinear-duffing-expr',['custom-expr',4.70]],
 ['kepler-elliptical-orbit',['kepler-2d',3.0]],['lagrangian-driven-pendulum',['lagrangian-pendulum',4.35]]
]);
const priorRun=47539473835,archive=15940827818, minimumFrames=25;
const checked=[],replays=[],failures=[];
function ffprobe(p,label){
  const args=['-v','error','-select_streams','v:0','-count_frames','-show_frames',
    '-show_entries','stream=codec_name,width,height,nb_read_frames:frame=best_effort_timestamp_time,pkt_duration_time',
    '-of','json',p];
  const probe=JSON.parse(execFileSync('ffprobe',args,{encoding:'utf8',maxBuffer:2_000_000}));
  const stream=probe.streams[0],count=Number(stream?.nb_read_frames);
  assert.equal(stream?.codec_name,'vp8');assert.ok(count>0&&probe.frames.length===count);
  const times=probe.frames.map(f=>Number(f.best_effort_timestamp_time));
  assert.ok(times.every((t,i)=>Number.isFinite(t)&&(i===0||t>times[i-1])),'invalid native frame timeline');
  const f=label+'-frames.json',raw=JSON.stringify(probe,null,2)+'\n';
  fs.writeFileSync(out+'/'+f,raw);
  return {codec:'vp8',width:stream.width,height:stream.height,frames:count,
    firstPTS:times[0],lastPTS:times.at(-1),maxPTSGap:times.length>1?Math.max(...times.slice(1).map((t,i)=>t-times[i])):null,
    probe:f,probeSha256:sha(raw),minimumFrames};
}
async function replay(browser,server,id,[template,end]){
  assert.ok(allow.has(id));const c=await browser.newContext({viewport:{width:1280,height:720},
    deviceScaleFactor:1,serviceWorkers:'block',locale:'zh-CN'});
  const p=await c.newPage(),errors=[],external=[];
  p.on('pageerror',e=>errors.push(String(e)));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==server.origin){external.push(u.origin);return r.abort()}return r.continue()});
  let r;
  try{
    const url=new URL('/PhysForge/',server.origin);url.searchParams.set('model',code);url.searchParams.set('preset',id);
    await p.goto(url.href);
    await p.waitForFunction(({id,code,template})=>{
      const q=k=>document.querySelector('[data-testid="'+k+'"]'),a=JSON.parse(q('simulation-canvas')?.dataset.odeRendered??'null');
      return q('app-shell')?.dataset.modelId===code&&q('preset-select')?.value===id&&a?.template===template&&a.t===0;
    },{id,code,template});
    const speed=p.getByTestId('topbar').getByRole('combobox',{name:'播放倍速'});
    await speed.selectOption('0.25');assert.equal(await speed.inputValue(),'0.25');
    await p.getByTestId('btn-fullscreen-speech').click();
    const play=p.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
    assert.equal(await play.getAttribute('aria-label'),'运行');
    await p.evaluate(template=>{
      const canvas=document.querySelector('[data-testid=simulation-canvas]'),
        stream=canvas.captureStream(30),rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:1800000});
      const started=performance.now(),r={stream,rec,chunks:[],samples:[],error:null,frame:0};
      rec.ondataavailable=e=>{if(e.data.size)r.chunks.push(e.data)};
      const read=now=>{
        const s=JSON.parse(canvas.dataset.odeRendered??'null'),tail=r.samples.at(-1);
        if(!s||s.template!==template||s.solverValid!==1||tail&&s.t<tail.t){r.error='wrong model/case or nonmonotone rendered state';return;}
        if(!tail||s.t!==tail.t)r.samples.push({...s,wallMs:now-started});
        r.frame=requestAnimationFrame(read);
      };
      read(started);rec.start(200);window.__pfCL6B5Media=r;
    },template);
    await play.click();
    await p.waitForFunction(end=>{
      const s=JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.odeRendered??'null');return s?.t>=end;
    },end,{timeout:35000});
    await play.click();assert.equal(await play.getAttribute('aria-label'),'运行');
    const v=await p.evaluate(async()=>{
      const r=window.__pfCL6B5Media;cancelAnimationFrame(r.frame);
      await new Promise((yes,no)=>{r.rec.onstop=yes;r.rec.onerror=no;r.rec.stop()});
      r.stream.getTracks().forEach(t=>t.stop());
      const file=new Blob(r.chunks,{type:'video/webm'});
      const url=await new Promise((yes,no)=>{const reader=new FileReader();reader.onload=()=>yes(reader.result);reader.onerror=no;reader.readAsDataURL(file)});
      return {samples:r.samples,error:r.error,encoded:url.split(',')[1]};
    });
    const f=id+'-recovered.webm',trace=id+'-recovered-rendered-states.json',png=id+'-recovered-late.png',
      bytes=Buffer.from(v.encoded,'base64'),raw=JSON.stringify(v.samples,null,2)+'\n';
    fs.writeFileSync(out+'/'+f,bytes);fs.writeFileSync(out+'/'+trace,raw);
    r={preset:id,file:f,sha256:sha(bytes),trace,traceSha256:sha(raw),renderedSamples:v.samples.length,
      finalT:v.samples.at(-1)?.t,error:v.error,errors,external,
      late:{file:png,sha256:sha(await p.screenshot({path:out+'/'+png}))}};
    replays.push(r);
    assert.equal(v.error,null);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    assert.ok(r.renderedSamples>=30&&r.finalT>=end);
    if(template==='harmonic-custom'){
      const worstX=Math.max(...v.samples.map(s=>Math.abs(s.x-1.5*Math.cos(4*s.t))));
      const worstV=Math.max(...v.samples.map(s=>Math.abs(s.v+6*Math.sin(4*s.t))));
      assert.ok(worstX<=3e-6&&worstV<=6e-6,'harmonic oracle on recovered actual states');
      r.harmonic={worstX,worstV};
    }
    r.decoded=ffprobe(out+'/'+f,id+'-recovered');
    assert.ok(r.decoded.frames>=minimumFrames,'recovered raw VP8 still below the unchanged minimum');
    console.log('CL6_B5_RECOVERED '+JSON.stringify(r));
  }finally{await c.close()}
}
let browser,served;
try{
  const originals=report.rows.filter(r=>r.viewport==='1920x1080');
  assert.equal(originals.length,allow.size);
  for(const r of originals){
    assert.ok(allow.has(r.preset));
    const f=r.record.file;assert.equal(f,path.basename(f));
    const p=path.join(priorDir,f),fileHash=sha(fs.readFileSync(p));assert.equal(fileHash,r.record.sha256);
    const record={preset:r.preset,file:f,sha256:fileHash,archive,priorRun,decoded:ffprobe(p,r.preset+'-original')};
    checked.push(record);console.log('CL6_B5_ORIGINAL '+JSON.stringify(record));
  }
  const deficient=checked.filter(x=>x.decoded.frames<minimumFrames);
  if(deficient.length){
    served=await startDistServer();browser=await launchBrowser();
    for(const x of deficient){
      try{await replay(browser,served,x.preset,allow.get(x.preset));}
      catch(e){failures.push({preset:x.preset,error:String(e.stack??e)});}
    }
  }
  assert.equal(replays.filter(r=>r.decoded?.frames>=minimumFrames).length,deficient.length);
}catch(e){failures.push({error:String(e.stack??e)});}
finally{
  const raw=JSON.stringify({product,harness,minimumFrames,checked,replays,failures},null,2)+'\n';
  fs.writeFileSync(out+'/report.json',raw);
  console.log('CL6_B5_MEDIA_REPORT '+JSON.stringify({product,harness,originals:checked.length,replays:replays.length,
    failures:failures.length,reportSha256:sha(raw)}));
  try{await browser?.close();}finally{if(served)await new Promise(resolve=>served.server.close(resolve));}
  assert.deepEqual(failures,[],'B5 media evidence did not meet frame-density requirement');
}
