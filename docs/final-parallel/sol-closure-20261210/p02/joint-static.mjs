// Two exact, stationary, allowlisted classroom workflows. Never select another preset or play.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from '../../../../scripts/visual-audit.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),out=path.resolve('artifacts/p02-joint-static');
const product=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(product,process.env.PF_PRODUCT_SHA);
const entry=fs.readFileSync('apps/web/dist/index.html','utf8').match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(entry?.startsWith('/PhysForge/assets/'));
const report={schema:'physforge.p02.sol.static-native.v1',product,probe:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,entry,
  distManifest:sha(fs.readFileSync(path.join(out,'dist.SHA256SUMS'))),
  scope:'Independent integrated compact actual Apply/Edit round-trips; only the existing Bohr probe and static Minkowski event.',rows:[],status:'HOLD'};
const fixtures=[
  {id:'N02',model:'modern-rutherford-bohr',stock:'bohr-photon-vs-electron-excitation',k:'atomicRendered',
    group:'n02-bohr-probe-kind',key:'probeKind',baseline:'electron',edit:'photon',viewport:{width:390,height:844}},
  {id:'C03',model:'comp-relativity-quantum-tunneling',stock:'minkowski-lorentz-twins',k:'relativityQuantumRendered',
    group:'minkowski-boost-speed',key:'lorentzBeta',baseline:0.6,edit:0.2,viewport:{width:390,height:844}},
];
const stable=p=>p.evaluate(async()=>{await document.fonts.ready;for(let j=0;j<4;j++)await new Promise(requestAnimationFrame);});
const near=(a,b,err=1e-9)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=err,a+' not within '+err+' of '+b);
const ui=p=>p.evaluate(()=>window.__p02Trusted);
function proof(a,s,expected){
  if(a.id==='N02'){
    assert.equal(s.mode,'bohr');assert.equal(s.outerTime,0);assert.equal(s.t,0);assert.equal(s.probeKind,expected);
    assert.equal(s.excitedLevelN,4);assert.equal(s.populationMode,'single-atom');assert.equal(s.bohrLinesCount,3);
    assert.equal(s.probeEnergyEv,12.5);assert.equal(s.ionized,0);
    // Independent classroom hydrogen level energies and h*c conversion.
    near(s.hAlphaNm,1239.841984/(13.6*(1/4-1/9)),.00001);
    if(expected==='electron'){
      const exc=13.6*(1-1/9),next=13.6*(1-1/16);
      assert.ok(s.probeEnergyEv>exc&&s.probeEnergyEv<next);
      assert.equal(s.reachedLevel,3);assert.equal(s.excitationAccepted,1);
      near(s.absorbedEnergyEv,exc);near(s.residualElectronEv,s.probeEnergyEv-exc);
      assert.ok(!Object.hasOwn(s,'transmittedPhotonEv'));
    }else{
      for(let n=2;n<=8;n++)assert.ok(Math.abs(s.probeEnergyEv-13.6*(1-1/n**2))>.005);
      assert.equal(s.reachedLevel,1);assert.equal(s.excitationAccepted,0);near(s.transmittedPhotonEv,s.probeEnergyEv);
      assert.ok(!Object.hasOwn(s,'residualElectronEv'));
    }
    return {kind:s.probeKind,eV:s.probeEnergyEv,n:s.reachedLevel,accepted:s.excitationAccepted,visibleEmissionCount:s.bohrLinesCount,
      HAlphaNm:s.hAlphaNm,absorbed:s.absorbedEnergyEv,electronResidual:s.residualElectronEv,photonTransmitted:s.transmittedPhotonEv};
  }
  assert.equal(s.mode,'minkowski-relativity');assert.equal(s.t,0);near(s.params.lorentzBeta,expected);near(s.params.eventX,3);near(s.params.eventCt,5);
  const gamma=1/Math.sqrt(1-expected*expected),xPrime=gamma*(3-5*expected),ctPrime=gamma*(5-3*expected);
  near(s.obs.gammaFactor,gamma);near(s.obs.eventXPrime,xPrime);near(s.obs.eventCtPrime,ctPrime);
  near(s.obs.intervalS2,16);near(s.obs.intervalPrimeS2,16);near(s.obs.intervalError,0);
  near(s.lorentz.xPrime,xPrime);near(s.lorentz.ctPrime,ctPrime);
  return {beta:expected,gamma:s.obs.gammaFactor,x:s.params.eventX,ct:s.params.eventCt,xPrime:s.obs.eventXPrime,ctPrime:s.obs.eventCtPrime,
    s2:s.obs.intervalS2,s2Prime:s.obs.intervalPrimeS2};
}
async function screenshot(p,r,suffix){const b=await p.screenshot({animations:'disabled'}),file=r.id+'-'+r.host+'-'+suffix+'.png';
  fs.writeFileSync(path.join(out,file),b);r.images.push({file,bytes:b.length,sha256:sha(b)});}
async function change(p,cv,a,r,value,phase){
  const owner=p.getByTestId('direct-scalar-'+a.group),field=p.getByTestId('direct-scalar-value-'+a.key);
  await owner.click();await field.waitFor({state:'visible'});const id=await owner.getAttribute('aria-controls');
  assert.equal(await owner.getAttribute('aria-expanded'),'true');
  const form=field.locator('xpath=ancestor::form'),apply=form.getByRole('button',{name:'应用',exact:true});
  await field.scrollIntoViewIfNeeded();
  if(typeof value==='string'){await field.press(value==='photon'?'Home':'End');assert.equal(await field.inputValue(),value);}
  else{await field.fill(String(value));assert.equal(await field.evaluate(f=>f.checkValidity()),true);}
  const layout=await p.evaluate(({id,key})=>{
    const popup=document.getElementById(id),f=popup.querySelector('[data-testid="direct-scalar-value-'+key+'"]'),a=popup.querySelector('button[type=submit]');
    const check=e=>{const q=e.getBoundingClientRect(),x=q.x+q.width/2,y=q.y+q.height/2,hit=document.elementFromPoint(x,y);
      return {rect:[q.x,q.y,q.width,q.height],hit:!!(hit&&e.contains(hit)),viewport:x>0&&y>0&&x<innerWidth&&y<innerHeight};};
    return {field:check(f),apply:check(a)};
  },{id,key:a.key});
  r.editors.push({phase,layout});assert.ok(layout.field.hit&&layout.apply.hit&&layout.field.viewport&&layout.apply.viewport,'native entry or apply occluded');
  if(phase==='edited')await screenshot(p,r,'editor');
  await apply.click();await stable(p);
  const actual=await cv.evaluate((e,n)=>JSON.parse(e.dataset[n]),a.k);r[phase]=proof(a,actual,value);
  assert.equal(await owner.getAttribute('aria-expanded'),'false');assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'direct-scalar-'+a.group);
  await screenshot(p,r,phase);
}
let browser,server;
async function run(a,host){
  const file=host==='file',r={id:a.id,stock:a.stock,host,viewport:a.viewport,status:'HOLD',images:[],editors:[],errors:[],external:[]};
  report.rows.push(r);const ctx=await browser.newContext({viewport:a.viewport,deviceScaleFactor:1,locale:'zh-CN',offline:file,serviceWorkers:'block'});
  let p;
  try{
    await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(['http:','https:'].includes(u.protocol)&&(file||u.origin!==server.origin)){r.external.push(u.origin);return route.abort();}return route.continue();});
    p=await ctx.newPage();p.setDefaultTimeout(11000);p.on('pageerror',e=>r.errors.push(e.message));
    await p.addInitScript(()=>{
      window.__p02Trusted=[];
      for(const type of ['click','keydown','input','change','submit'])document.addEventListener(type,e=>{
        if(!e.isTrusted||!e.target?.closest)return;
        const el=e.target.closest('[data-testid^=direct-scalar-]')??e.target.closest('form')?.querySelector('[data-testid^=direct-scalar-value-]');
        if(el)window.__p02Trusted.push({type,id:el.getAttribute('data-testid'),k:e.key??null});
      },true);
    });
    const html=path.join(out,a.stock+'.html'),url=file?pathToFileURL(html).href:server.origin+'/PhysForge/?model='+a.model+'&preset='+a.stock;
    await p.goto(url,{waitUntil:'load'});assert.equal(p.url(),url);
    await p.locator('[data-testid="'+(file?'singlefile-shell':'app-shell')+'"][data-model-id="'+a.model+'"]').waitFor({state:'visible'});
    const cv=p.getByTestId(file?'sf-canvas':'simulation-canvas');
    await cv.waitFor({state:'visible'});await stable(p);
    if(file){
      assert.equal(await p.getByTestId('singlefile-shell').getAttribute('data-model-id'),a.model);
      const b=fs.readFileSync(html);assert.ok(b.length>200000&&b.length<2500000);
      r.html={bytes:b.length,sha256:sha(b)};
      if(a.id==='N02')assert.equal(await p.getByTestId('sf-f04-presets').inputValue(),a.stock);
      else assert.equal(await p.getByTestId('sf-preset-list').locator('button[aria-pressed="true"]').getAttribute('data-preset-id'),a.stock);
    }else{
      const preset=p.getByTestId('preset-select'), inspector=p.getByTestId('right-control-panel'), tools=p.getByTestId('btn-tools-menu'), toggle=p.getByTestId('btn-tools-parameter-panel');
      const mounted=await preset.count()===1;
      if(!mounted){await tools.click();await toggle.click();await inspector.waitFor({state:'visible'});}
      assert.equal(await preset.inputValue(),a.stock);
      if(!mounted){await tools.click();await toggle.click();await inspector.waitFor({state:'detached'});await stable(p);}
      r.presetPrecondition={exact:a.stock,compactPanelDefaultMounted:mounted,restoredOriginalPanelState:true};
      assert.ok((await p.locator('script[src]').evaluateAll(ss=>ss.map(s=>new URL(s.src).pathname))).includes(entry));
    }
    const read=()=>cv.evaluate((e,n)=>JSON.parse(e.dataset[n]),a.k),
          play=p.getByTestId(file?'sf-play-pause':'btn-play-pause'),step=file?p.getByRole('button',{name:'单步',exact:true}):p.getByTestId('btn-step');
    assert.ok(await play.isDisabled()&&await step.isDisabled());
    r.initial=proof(a,await read(),a.baseline);await screenshot(p,r,'initial');
    await change(p,cv,a,r,a.edit,'edited');await change(p,cv,a,r,a.baseline,'restored');assert.deepEqual(r.restored,r.initial);
    assert.ok(await play.isDisabled()&&await step.isDisabled());
    await p.waitForTimeout(300);assert.deepEqual(proof(a,await read(),a.baseline),r.initial);
    r.native=await ui(p);assert.equal(r.native.filter(e=>e.type==='submit'&&e.id==='direct-scalar-value-'+a.key).length,2);
    assert.deepEqual(r.errors,[]);assert.deepEqual(r.external,[]);r.status='PASS';
  }catch(e){r.error=String(e.stack??e);if(p)await screenshot(p,r,'failure').catch(()=>{});}
  finally{await ctx.close();}
}
try{
  browser=await launchBrowser();server=await startDistServer();report.browser=browser.version();
  for(const a of fixtures){
    const h=path.join(out,a.stock+'.html');
    execFileSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',a.model,'--preset',a.stock,'--out',h],{stdio:'inherit'});
    for(const host of ['web','file'])await run(a.id==='N02'&&host==='web'?{...a,viewport:{width:390,height:640}}:a,host);
  }
  if(report.rows.length===4&&report.rows.every(r=>r.status==='PASS'))report.status='PASS_REAL_BOTH_HOSTS_4_STATIC_ROUNDTRIPS';
}
finally{
  if(browser)await browser.close();if(server)await new Promise(r=>server.server.close(r));
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('P02_SOL_STATIC_NATIVE '+JSON.stringify(report));
  if(report.status==='HOLD')process.exitCode=1;
}
