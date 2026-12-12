import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const W=Number(process.env.PF_WIDTH),H=({1024:571,1280:720,1729:863,1920:1080,2560:1440,3840:2160})[W],sha=b=>createHash('sha256').update(b).digest('hex'),model='em-capacitor-millikan',out='evidence';assert.ok(H);
const cases=[{"id":"em-capacitor-millikan/capacitor-reversed-polarity","key":"capacitor-reversed-polarity","file":"proposed/files/em-capacitor-millikan--capacitor-reversed-polarity.html","sha256":"bf532f392e162dbea7fe8e7a4d33ab3e5242361326dcfeda80e842249b8d08ae","bytes":2201273},{"id":"em-capacitor-millikan/open-switch-distance-invariant","key":"open-switch-distance-invariant","file":"proposed/files/em-capacitor-millikan--open-switch-distance-invariant.html","sha256":"48a45f3521e674cc6bcdb161544c0264290529a362af2b7c0f742ff028665f6d","bytes":2201276},{"id":"em-capacitor-millikan/millikan-free-fall","key":"millikan-free-fall","file":"proposed/files/em-capacitor-millikan--millikan-free-fall.html","sha256":"37aa21f41d603c6ad13b6778dd1bceb6ed8063eebb489d28eb876418a7f42421","bytes":2201264},{"id":"em-capacitor-millikan/capacitor-reference-double-gap","key":"capacitor-reference-double-gap","file":"proposed/files/em-capacitor-millikan--capacitor-reference-double-gap.html","sha256":"b7838a7dd9625860705310248f86dd439de1f212c01d46e414051dc97a39377b","bytes":2201276},{"id":"em-capacitor-millikan/millikan-oil-drop-balance","key":"millikan-oil-drop-balance","file":"proposed/files/em-capacitor-millikan--millikan-oil-drop-balance.html","sha256":"f2ec05c973ce9b774a1bc6651dbd3fb1e47be6b5ca347336886bcd15228cee9d","bytes":2201271},{"id":"em-capacitor-millikan/millikan-rise-contact","key":"millikan-rise-contact","file":"proposed/files/em-capacitor-millikan--millikan-rise-contact.html","sha256":"b974d5877c7b592551862cb8d62d14e41fbc62300ea9499b0ba9f8b6d98589dc","bytes":2201267},{"id":"em-capacitor-millikan/top-plate-grounded-potential","key":"top-plate-grounded-potential","file":"proposed/files/em-capacitor-millikan--top-plate-grounded-potential.html","sha256":"343bd1b498e753aa420f16f0128b79f5ec755783b1858ac052b00254272767dd","bytes":2201274},{"id":"em-capacitor-millikan/closed-switch-const-u","key":"closed-switch-const-u","file":"proposed/files/em-capacitor-millikan--closed-switch-const-u.html","sha256":"46579d05ac8bb4332d68cbd36f9e9bf1ccd84acb588613a35d3f6a2008a56517","bytes":2201267}],R={baseProduct:process.env.PF_PRODUCT,trial:sha(fs.readFileSync("evidence/proposal.diff")),runner:process.env.GITHUB_SHA,width:W,height:H,base:sha(fs.readFileSync('evidence/bound-files.txt')),rows:[]};assert.match(R.base,/^[a-f0-9]{64}$/);
for(const t of cases){const d=fs.readFileSync(t.file);assert.notEqual(sha(d),t.sha256);assert.ok(d.length<2500000);t.emitted=sha(d);}
R.tested=cases;const server=await startDistServer(),browser=await launchBrowser(),save=()=>fs.writeFileSync('evidence/report.json',JSON.stringify(R));
async function run(t,file,theme){
 const c=await browser.newContext({viewport:{width:W,height:H},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:file}),p=await c.newPage(),g=x=>p.getByTestId(x),btn=t=>p.getByRole('button',{name:t,exact:true}),cv=g(file?'sf-canvas':'simulation-canvas'),r={key:t.key,host:file?'file':'web',theme,errors:[],slots:[]};R.rows.push(r);p.setDefaultTimeout(8500);p.on('pageerror',e=>r.errors.push(String(e)));p.on('request',q=>{if(/^https?:/.test(q.url())&&(file||!q.url().startsWith(server.origin+'/')))r.errors.push(q.url())});
 const settle=async()=>{await p.mouse.move(2,2);await p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);await Promise.all(document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().endTime<=800).map(a=>a.finished.catch(()=>{})));for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)})};
 async function inspect(slot){
  await settle();const q=await cv.evaluate(el=>{
   const rect=e=>{const t=e.getBoundingClientRect();return [t.x,t.y,t.width,t.height]},box=rect(el),sx=el.width/box[2],sy=el.height/box[3],ctx=el.getContext('2d'),groups=[];
   for(const x of document.querySelectorAll('[aria-label="模型局部参数"] [data-scalar-group]:not([hidden])>button')){
    const [l,t,w,h]=rect(x);if(w<=0||h<=0)continue;const L=Math.ceil((l-box[0])*sx),T=Math.ceil((t-box[1])*sy),u=Math.floor((l+w-box[0])*sx)-L,v=Math.floor((t+h-box[1])*sy)-T;
    const sample=ctx.getImageData(L,T,u,v).data;let peak=0,edges=0,points=0;
    for(let y=0;y<v;y++)for(let i=0;i<u;i++){
     const b=4*(y*u+i);let m=0;for(const d of [i?4:0,y?4*u:0])for(let j=0;j<3;j++)m=Math.max(m,Math.abs(sample[b+j]-sample[b-d+j]));peak=Math.max(peak,m);if(m>12)edges++;if(m>32)points++;
    }
    groups.push({id:x.parentElement.dataset.scalarGroup,enabled:!x.disabled,hit:document.elementFromPoint(l+w/2,t+h/2)===x,rect:[l,t,w,h],local:[L,T,u,v],inside:L>=0&&T>=0&&L+u<=el.width&&T+v<=el.height,peak,edges,points,text:x.textContent});
   }
   return {box,groups,dims:[el.width,el.height],png:el.toDataURL('image/png')};
  });const image=await p.screenshot(),raw=Buffer.from(q.png.split(',')[1],'base64');delete q.png;
  for(const [tag,b]of [['screen',image],['bare',raw]]){const h=sha(b);q[tag]=h;fs.writeFileSync(out+'/'+h+'.png',b);}
  q.slot=slot;r.slots.push(q);save();
  const geometry=await cv.evaluate(el=>({view:JSON.parse(el.dataset.capacitorView),state:JSON.parse(el.dataset.capacitorRendered)}));
  const {view,state}=geometry,boxes=view.boxes,upper=boxes.find(x=>x.id==='top-plate'),lower=boxes.find(x=>x.id==='bottom-plate'),drop=boxes.find(x=>x.id==='drop-dot');
  const cx=(lower.left+lower.right)/2,cy=(upper.bottom+lower.top)/2,ppm=(lower.right-lower.left-4)/3,labelY=upper.bottom-2-.35*ppm;
  const uv=[cx,labelY<(view.safe?.top??28)+15?upper.bottom-2:labelY],eps=[(Math.max(upper.left,lower.left)+Math.min(upper.right,lower.right))/2,cy];
  const controls=['capacitor-dielectric',...(state.switchMode==='closed-const-u'?['capacitor-source-u0']:[]),...(state.oilDropEnabled?['millikan-drop-properties']:[])];
  q.state=state;q.expected=controls;q.boxes=boxes;q.safe=view.safe;
  for(const control of q.groups){
    const button=g('direct-scalar-'+control.id),m=control.id==='capacitor-dielectric'?eps:control.id==='capacitor-source-u0'?uv:[(drop.left+drop.right)/2,(drop.top+drop.bottom)/2];
    control.anchor=m;control.distance=Math.hypot(control.rect[0]-q.box[0]+control.rect[2]/2-m[0],control.rect[1]-q.box[1]+control.rect[3]/2-m[1]);
    if(!control.hit||!control.enabled)continue;
    await button.click();await p.waitForFunction(id=>document.querySelector('[data-testid="direct-scalar-'+id+'"]')?.getAttribute('aria-expanded')==='true',control.id,{timeout:1500});
    control.open=await button.evaluate(b=>{const e=document.getElementById(b.getAttribute('aria-controls')),t=e.getBoundingClientRect();return {fields:[...e.querySelectorAll('input,select')].map(x=>[x.name,x.value]),rect:[t.x,t.y,t.width,t.height],scroll:[e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight],free:document.elementFromPoint(t.x+t.width/2,t.y+t.height/2)?.closest('[id]')?.id===e.id||e.contains(document.elementFromPoint(t.x+t.width/2,t.y+t.height/2))}});
    const [x,y,w,h]=control.open.rect,l=x-q.box[0],u=y-q.box[1];control.open.conflicts=boxes.filter(z=>l<z.right&&l+w>z.left&&u<z.bottom&&u+h>z.top).map(z=>z.id);
    control.open.inside=x>=0&&y>=0&&x+w<=W+1&&y+h<=H+1;
    if(W===1024&&t.key==='millikan-rise-contact'&&slot==='projection'){
      const px=await p.screenshot();control.open.screenshot=sha(px);fs.writeFileSync(out+'/'+control.open.screenshot+'.png',px);
    }
    const entry=g('direct-scalar-value-'+control.open.fields[0][0]);await entry.press('Escape');assert.equal(await button.getAttribute('aria-expanded'),'false');assert.equal(await button.evaluate(e=>document.activeElement===e),true);control.restored=true;
  }
  assert.deepEqual(await cv.evaluate(e=>JSON.parse(e.dataset.capacitorRendered)),state);save();
 }
 try{
  if(file){await p.goto(pathToFileURL(path.resolve(t.file)).href);await g('singlefile-shell').waitFor();assert.equal(await p.evaluate(()=>navigator.onLine),false);}
  else{await p.goto(server.origin+'/PhysForge/?model='+model+'&preset='+t.key);await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);if(!await g('preset-select').isVisible())await g('rail-btn-parameters').click();assert.equal(await g('preset-select').inputValue(),t.key);}
  await cv.waitFor();if(theme==='projector'){if(file)await btn('黑板深蓝').click();else{if(!await g('btn-theme').isVisible())await g('btn-tools-menu').click();await g('btn-theme').click();if(await g('tools-menu').isVisible())await g('btn-tools-menu').click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');}}
  await inspect('studio');
  if(file){await btn('大屏模式').click();await p.locator('[data-licensed-pupil-projection="yes"]').waitFor();}
  else{await g('btn-fullscreen-speech').click();await g('fullscreen-controls').waitFor();}
  await inspect('projection');assert.deepEqual(r.errors,[]);
 }catch(e){r.error=String(e.stack||e);await p.screenshot({path:out+'/'+r.host+'-'+theme+'-'+t.key+'-failed.png'}).catch(()=>{})}finally{await c.close();save()}
}
try{for(const t of cases)for(const file of [true,false])for(const theme of ['projector','chalkboard'])await run(t,file,theme);const states=R.rows.flatMap(x=>x.slots);assert.equal(states.length,64);assert.ok(R.rows.every(x=>!x.error));const chips=states.flatMap(t=>t.groups);R.count={buttons:chips.length,blocked:chips.filter(t=>!t.hit||!t.inside||!t.enabled).length,ink:chips.filter(t=>t.edges>0).length};save();assert.equal(chips.length,128);assert.ok(states.every(s=>JSON.stringify(s.expected)===JSON.stringify(s.groups.map(c=>c.id))));assert.equal(R.count.blocked,0);assert.equal(R.count.ink,0,'measured stroke edges under a parameter control');assert.ok(chips.every(t=>t.restored&&t.open.inside&&t.open.free&&t.open.fields.length>0&&t.distance<=150&&t.open.conflicts.length===0),'local editor placement or attachment failed');}finally{await browser.close();await new Promise(ok=>server.server.close(ok));save()}
