import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const requested=process.argv[2]??'both';
if(!['both','web','offline'].includes(requested)) throw new Error('Usage: node scripts/audit-dot-direct-labs.mjs [both|web|offline]');
const hosts=requested==='both'?['web','offline']:[requested];
const outRoot='artifacts/dot-direct-labs';
fs.mkdirSync(outRoot,{recursive:true});
const x01File=path.resolve(process.env.PF_X01_OFFLINE_HTML??'artifacts/direct-offline-html/x01-under-compensated.html');
const x02File=path.resolve(process.env.PF_X02_OFFLINE_HTML??'artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html');
const report={schema:'physforge.dot-direct-labs.v1',source:process.env.GITHUB_SHA??null,branch:process.env.GITHUB_REF_NAME??null,requested,rows:[],errors:[],images:[],offlineFiles:{}};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
if(hosts.includes('offline')){
  for(const [key,file] of [['x01',x01File],['x02',x02File]]){
    assert.ok(fs.existsSync(file),'Missing standalone input '+file);
    const bytes=fs.readFileSync(file);
    report.offlineFiles[key]={path:file,bytes:bytes.length,sha256:hash(bytes)};
  }
}
const site=hosts.includes('web')?await startDistServer():null;
const browser=await launchBrowser();
const closeServer=async()=>{if(site)await new Promise(resolve=>site.server.close(resolve));};
const webCases=[
  {host:'web',model:'x01',input:x01File},
  {host:'web',model:'x02',wiring:'voltage-divider',input:x02File},
  {host:'web',model:'x02',wiring:'current-limit',input:x02File}
];
const offlineCases=[
  {host:'offline',model:'x01',input:x01File},
  {host:'offline',model:'x02',wiring:'voltage-divider',input:x02File},
  {host:'offline',model:'x02',wiring:'current-limit',input:x02File}
];
const cases=[...hosts.flatMap(h=>h==='web'?webCases:offlineCases)];
const closeTo=(actual,expected,tol,label)=>{
  assert.ok(Number.isFinite(actual),label+' is not finite: '+actual);
  assert.ok(Math.abs(actual-expected)<=tol,label+' expected '+expected+' ± '+tol+', got '+actual);
};
const parseCanvas=async(page,host,key)=>{
  const testId=host==='web'?'simulation-canvas':'sf-canvas';
  return page.getByTestId(testId).evaluate((el,k)=>{
    const raw=el.dataset[k];
    if(!raw)throw new Error('Missing canvas dataset '+k);
    return {data:JSON.parse(raw),rect:el.getBoundingClientRect().toJSON(),width:el.width,height:el.height,cursor:getComputedStyle(el).cursor};
  },key);
};
const canvasPoint=(info,xy)=>{
  const sx=info.rect.width/info.width,sy=info.rect.height/info.height;
  return {x:info.rect.x+xy.x*sx,y:info.rect.y+xy.y*sy};
};
const waitDataset=async(page,host,key,model)=>{
  const id=host==='web'?'simulation-canvas':'sf-canvas';
  await page.waitForFunction(({id,key,model})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    if(!c?.dataset[key])return false;
    const d=JSON.parse(c.dataset[key]);
    return model==='x01'?d.scenario==='under-compensated':d.mode==='bulb-iv-curve';
  },{id,key,model},{timeout:15000});
};
const x01StartAndEnd=(info)=>{
  const d=info.data,b=d.screenBounds;
  assert.ok(Array.isArray(b)&&b.length===2,'X01 render must expose two finite scene bounds');
  const ppm=(b[1].x-b[0].x)/3.5;
  assert.ok(Number.isFinite(ppm)&&ppm>0,'X01 canvas transform must be finite');
  const start={x:b[0].x+(d.zeroX+1.75)*ppm,y:b[0].y+(1.34-1.20)*ppm};
  const end={x:start.x+(1.2*d.scale)*ppm,y:start.y};
  return {start,end,ppm};
};
const x02WorldToScreen=(info,world)=>{
  const d=info.data,ppm=d.pxPerCaliperMm/.034;
  assert.ok(Number.isFinite(ppm)&&ppm>0,'X02 rendered caliper calibration must be finite');
  const calX=-1.85+Number(d.targetV)*.034;
  const origin={x:d.caliperHandle.x-calX*ppm,y:d.caliperHandle.y+.76*ppm};
  return {x:origin.x+world.x*ppm,y:origin.y-world.y*ppm};
};
const x02Handle=(wiring,f)=>wiring==='voltage-divider'
  ?{x:-.25,y:.32+f*(1.30-.32)}
  :{x:-1.73+f*(1.73-(-1.73)),y:1.30};
const rawDotsAcceleration=d=>{
  const dots=d.rawDots;
  assert.ok(Array.isArray(dots)&&dots.length===7,'X01 expected seven source tape points');
  const ds=[];
  for(let i=1;i<dots.length;i++)ds.push((dots[i].posCm-dots[i-1].posCm)*.01);
  return ((ds[3]+ds[4]+ds[5])-(ds[0]+ds[1]+ds[2]))/(9*.1*.1);
};
const lampCurrent=u=>.14*Math.pow(Math.abs(u)+1e-6,.62-1)*u;
const independentBulbPoint=(E,R,wiring,f)=>{
  const Rtop=(1-f)*R;
  assert.ok(Rtop>0,'The audit target must retain a nonzero upper series section');
  const residual=u=>{
    if(wiring==='voltage-divider'){
      const Rbottom=f*R;
      return (E-u)/Rtop-u/Rbottom-lampCurrent(u);
    }
    return (E-u)/Rtop-lampCurrent(u);
  };
  let lo=0,hi=E;
  for(let i=0;i<120;i++){
    const mid=(lo+hi)/2;
    if(residual(mid)>0)lo=mid;else hi=mid;
  }
  const voltage=(lo+hi)/2,current=lampCurrent(voltage);
  return {voltageV:voltage,currentA:current,RtopOhm:Rtop,RbottomOhm:wiring==='voltage-divider'?f*R:null,RseriesOhm:wiring==='current-limit'?Rtop:null,kclResidualA:Math.abs(residual(voltage))};
};
const expectedX01=d=>{
  const g=9.8,M=d.M,m=d.m,theta=d.theta*Math.PI/180;
  const a=(m*g+M*g*Math.sin(theta)-d.f)/(M+m);
  return {aTrueMps2:a,aDiffMeasuredMps2:rawDotsAcceleration(d)};
};
const screenshot=async(page,host,key)=>{
  const name=host+'-'+key+'.png',file=path.join(outRoot,name),bytes=await page.screenshot({path:file});
  report.images.push({file,bytes:bytes.length,sha256:hash(bytes)});
};
const dragMouse=async(page,host,point,finish)=>{
  const testId=host==='web'?'simulation-canvas':'sf-canvas';
  assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),point)===testId,'Native pointer target is occluded or outside the expected canvas');
  await page.mouse.move(point.x,point.y);
  await page.waitForFunction(({testId})=>getComputedStyle(document.querySelector('[data-testid="'+testId+'"]')).cursor==='pointer',{testId},{timeout:5000});
  await page.mouse.down();
  try{await page.mouse.move(finish.x,finish.y,{steps:10});}finally{await page.mouse.up();}
};
const openPage=async(c)=>{
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const allowedOrigin=site?.origin??null;
  page.on('pageerror',e=>report.errors.push({host:c.host,model:c.model,type:'pageerror',message:e.message}));
  page.on('request',r=>{
    if(!/^https?:/.test(r.url()))return;
    if(!allowedOrigin||!r.url().startsWith(allowedOrigin+'/'))report.errors.push({host:c.host,model:c.model,type:'external-request',url:r.url()});
  });
  if(c.host==='web'){
    await page.goto(site.origin+'/PhysForge/?model='+(c.model==='x01'?'exp-mechanics-error-lab':'exp-electrical-error-lab'));
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,c.model==='x01'?'exp-mechanics-error-lab':'exp-electrical-error-lab');
    const preset=c.model==='x01'?'af-under-compensated-f-intercept':'bulb-divider-vs-limit';
    await page.getByTestId('preset-select').selectOption(preset);
  }else{
    await page.goto(pathToFileURL(c.input).href);
  }
  return {context,page};
};
const ensureLayer=async(page,host,model,layer)=>{
  const testId=host==='web'?(model==='x01'?'x01-layer-'+layer:'x02-layer-'+layer):'sf-layer-'+layer;
  const locator=page.getByTestId(testId);
  if(await locator.count()){
    if(!(await locator.isChecked()))await locator.check();
  }
};
const run=async(c)=>{
  let context,page;
  const key=c.model==='x01'?'mechanicsErrorRendered':'electricalErrorRendered';
  try{
    ({context,page}=await openPage(c));
    await waitDataset(page,c.host,key,c.model);
    await ensureLayer(page,c.host,c.model,c.model==='x01'?'tape':'main');
    if(c.model==='x02'){
      const selector=c.host==='web'?page.locator('#param-bulbWiring'):page.getByTestId('sf-param-bulbWiring');
      await selector.selectOption(c.wiring);
      await page.waitForFunction(({id,wiring})=>{
        const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null');
        return d?.mode==='bulb-iv-curve'&&d.bulbWiring===wiring&&Math.abs(d.bulb?.tap-.5)<1e-9;
      },{id:c.host==='web'?'simulation-canvas':'sf-canvas',wiring:c.wiring},{timeout:10000});
    }
    await waitDataset(page,c.host,key,c.model);
    const before=await parseCanvas(page,c.host,key);
    if(c.model==='x01'){
      assert.equal(before.data.scenario,'under-compensated');
      closeTo(before.data.offset,0,1e-9,'X01 initial ruler offset');
      const oracle=expectedX01(before.data);
      closeTo(before.data.aTrue,oracle.aTrueMps2,1e-9,'X01 independently derived Newton acceleration');
      closeTo(before.data.aDiff,oracle.aDiffMeasuredMps2,1e-9,'X01 independent six-interval tape estimator');
      closeTo(oracle.aDiffMeasuredMps2,oracle.aTrueMps2,1e-9,'X01 zero-noise six-interval identity');
      const {start,end}=x01StartAndEnd(before);
      const startCss=canvasPoint(before,start),endCss=canvasPoint(before,end);
      await dragMouse(page,c.host,startCss,endCss);
      await page.waitForFunction(({id,target})=>{
        const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
        return d&&Math.abs(d.offset-target)<1e-9;
      },{id:c.host==='web'?'simulation-canvas':'sf-canvas',target:1.2},{timeout:10000});
      const after=await parseCanvas(page,c.host,key);
      closeTo(after.data.offset,1.2,1e-9,'X01 moved ruler zero');
      closeTo(after.data.aTrue,oracle.aTrueMps2,1e-9,'X01 acceleration invariant under coordinate-only drag');
      closeTo(after.data.aDiff,oracle.aDiffMeasuredMps2,1e-9,'X01 measured acceleration invariant under coordinate-only drag');
      assert.deepEqual(after.data.rawDots,before.data.rawDots,'ruler drag must not move source dots');
      assert.deepEqual(after.data.curve,before.data.curve,'ruler drag must not alter the measured a-F sweep');
      assert.equal(after.data.dots.length,before.data.dots.length);
      for(let i=0;i<after.data.dots.length;i++){
        closeTo(after.data.dots[i].reading,before.data.dots[i].reading-1.2,1e-9,'X01 shifted reading '+i);
        closeTo(after.data.dots[i].x,before.data.dots[i].x,1e-9,'X01 fixed physical mark '+i);
      }
      const row={host:c.host,model:c.model,preset:'af-under-compensated-f-intercept',input:'Playwright native mouse/pointer drag',from:0,target:1.2,expected:oracle,actual:{offset:after.data.offset,aTrue:after.data.aTrue,aDiff:after.data.aDiff,t:after.data.t},status:'PASS_SCOPED'};
      report.rows.push(row);
      await screenshot(page,c.host,'x01-ruler-zero');
    }else{
      assert.equal(before.data.mode,'bulb-iv-curve');
      closeTo(before.data.bulb?.tap,.5,1e-9,'X02 initial physical tap');
      const stateBefore=before.data;
      const startWorld=x02Handle(c.wiring,.5),finishWorld=x02Handle(c.wiring,.75);
      const startCss=canvasPoint(before,x02WorldToScreen(before,startWorld));
      const finishCss=canvasPoint(before,x02WorldToScreen(before,finishWorld));
      await dragMouse(page,c.host,startCss,finishCss);
      await page.waitForFunction(({id,wiring,target})=>{
        const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.electricalErrorRendered||'null');
        return d?.mode==='bulb-iv-curve'&&d.bulbWiring===wiring&&Math.abs(d.bulb?.tap-target)<1e-9;
      },{id:c.host==='web'?'simulation-canvas':'sf-canvas',wiring:c.wiring,target:.75},{timeout:10000});
      const after=await parseCanvas(page,c.host,key),d=after.data;
      const expected=independentBulbPoint(Number(d.E),Number(d.R),c.wiring,.75);
      closeTo(d.bulb.tap,.75,1e-9,'X02 pointer-set wiper fraction');
      closeTo(d.bulb.voltageV,expected.voltageV,2e-4,'X02 independently solved lamp voltage');
      closeTo(d.bulb.currentA,expected.currentA,2e-4,'X02 independently solved lamp current');
      assert.ok(expected.kclResidualA<1e-10,'X02 independent nonlinear KCL root did not converge');
      assert.ok(Math.abs(d.bulb.voltageV-stateBefore.bulb.voltageV)>.03,'X02 actual wiper drag must change the lamp operating voltage');
      if(c.wiring==='voltage-divider'){
        closeTo(expected.RtopOhm,5,1e-12,'X02 divider upper segment');
        closeTo(expected.RbottomOhm,15,1e-12,'X02 divider lower segment');
      }else closeTo(expected.RseriesOhm,5,1e-12,'X02 current-limit active series segment');
      const row={host:c.host,model:c.model,preset:'bulb-divider-vs-limit',wiring:c.wiring,input:'Playwright native mouse/pointer drag',from:.5,target:.75,expected,actual:{tap:d.bulb.tap,voltageV:d.bulb.voltageV,currentA:d.bulb.currentA,t:d.t},status:'PASS_SCOPED'};
      report.rows.push(row);
      await screenshot(page,c.host,'x02-'+c.wiring);
    }
    await context.close();context=null;
  }catch(error){
    report.rows.push({host:c.host,model:c.model,wiring:c.wiring??null,status:'HOLD',error:String(error?.stack??error)});
    if(page)try{await screenshot(page,c.host,c.model+(c.wiring?'-'+c.wiring:'')+'-HOLD');}catch{}
    if(context)await context.close();
  }
};
try{
  for(const c of cases)await run(c);
  const expectedCount=cases.length;
  assert.equal(report.rows.length,expectedCount,'Each host/model/wiring case must leave a durable row');
  assert.ok(report.rows.every(r=>r.status==='PASS_SCOPED'),'One or more X01/X02 real pointer audits are held');
  assert.deepEqual(report.errors,[],'Unexpected external request or browser exception');
  if(requested==='both'){
    for(const key of ['x01','x02:voltage-divider','x02:current-limit']){
      const pick=key==='x01'?r=>r.model==='x01':r=>r.model==='x02'&&r.wiring===key.slice(4);
      const rows=report.rows.filter(pick);
      assert.equal(rows.length,2,'Web/file parity requires exactly two hosts for '+key);
      const web=rows.find(r=>r.host==='web'),offline=rows.find(r=>r.host==='offline');
      if(key==='x01'){
        closeTo(web.actual.offset,offline.actual.offset,1e-9,'X01 web/file offset parity');
        closeTo(web.actual.aTrue,offline.actual.aTrue,1e-9,'X01 web/file analytic physics parity');
        closeTo(web.actual.aDiff,offline.actual.aDiff,1e-9,'X01 web/file measured physics parity');
      }else{
        closeTo(web.actual.tap,offline.actual.tap,1e-9,'X02 web/file slider parity');
        closeTo(web.actual.voltageV,offline.actual.voltageV,2e-4,'X02 web/file lamp-voltage parity');
        closeTo(web.actual.currentA,offline.actual.currentA,2e-4,'X02 web/file lamp-current parity');
      }
    }
    report.parity='web/offline cases passed for X01 and both X02 rheostat topologies';
  }
  report.result='PASS_SCOPED';
}catch(error){
  report.result='HOLD';
  report.fatal=String(error?.stack??error);
  throw error;
}finally{
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
  await closeServer();
}
