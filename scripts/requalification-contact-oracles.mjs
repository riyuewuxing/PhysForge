// Re-run existing analytically checked physics/card/plot browser contracts in isolation.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {auditRemaining} from './requalification-missing-oracles.mjs';
import * as audits from './visual-audit.mjs';

const names={M01:'auditM01Chase',M02:'auditM02Equilibrium',M03:'auditM03Constraints',M04:'auditM04Projectile',
  M05:'auditM05Contact',M06:'auditM06Vertical',M07:'auditM07Turntable',M08:'auditM08Spring',M09:'auditM09Collision',
  M10:'auditM10Physics',M11:'auditM11Shm',B1:'auditB1Physics',B4:'auditB4Analytic',B5:'auditB5Ode',
  E01:'auditE01Electrostatic',E02:'auditE02Capacitor',E03:'auditE03AcScope',E05:'auditE05Wireframe',
  E06:'auditE06Eddy',E07:'auditE07Generator',E08:'auditE08Transformer',E09:'auditE09Lc',E10:'auditE10Magnetic',
  W01:'auditW01',W02:'auditW02',O01:'auditO01',F01:'auditF01',F02:'auditF02',S01:'auditS01Physics',S02:'auditV3DeviceGeometry'};
const specialized={
 F03:['modern-photoelectric-compton','auditF03Cases'],F04:['modern-rutherford-bohr','auditF04Cases'],
 F05:['modern-nuclear-recoil-decay','auditF05Cases'],
 F06:['stse-em-launch-regen-brake','auditF06Braking'],
 F07:['stse-gravity-assist-rendezvous','auditF07Conceptual'],F08:['exp-mechanics-error-lab','auditF08Mechanics'],
 F09:['exp-electrical-error-lab','auditF09Electrical'],F10:['comp-rigid-rolling-slip','auditF10Rolling'],
 F11:['comp-chaos-normal-coriolis','auditF11Advanced'],F12:['comp-relativity-quantum-tunneling','auditF12Relativity'],
};
const target=process.argv[2],a=Object.fromEntries(Object.entries(names).map(([k,n])=>[k,audits[n]]));
const extra=['E04','B2','B3'];
assert.ok(Object.hasOwn(a,target)||Object.hasOwn(specialized,target)||extra.includes(target));
const root='artifacts/ui-audit';
fs.mkdirSync(root,{recursive:true});
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const build=process.env.GITHUB_ACTIONS==='true'?JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8')):null;
if(build){
  assert.equal(build.source,process.env.PHYSFORGE_PRODUCT_SHA);
  const dist='apps/web/dist', hash=b=>createHash('sha256').update(b).digest('hex');
  assert.equal(build.indexSha256,hash(fs.readFileSync(dist+'/index.html')));
  const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),hash(fs.readFileSync(f))]];
  });
  assert.equal(build.distSha256,hash(JSON.stringify(walk(dist))));
  assert.equal(execFileSync('git',['merge-base',build.source,source],{encoding:'utf8'}).trim(),build.source);
  const diff=execFileSync('git',['diff','--name-only',build.source,source],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
  assert.ok(diff.every(s=>/^(scripts\/|docs\/|\.github\/workflows\/)/.test(s)));
}
const {server,origin}=await audits.startDistServer();
let browser;
const errors=[],external=[];
let results=null;
try {
  browser=await audits.launchBrowser();
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',locale:'zh-CN'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  const screenshot=name=>page.screenshot({path:root+'/'+target+'-'+name+'.png'});
  if(extra.includes(target))results=await auditRemaining(page,origin,target,audits.selectPreset,screenshot);
  else if(Object.hasOwn(specialized,target)){
    const [model,oracle]=specialized[target];
    const url=new URL('/PhysForge/',origin);
    url.searchParams.set('model',model);
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.getByTestId('preset-select').waitFor();
    assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),model);
    const select=id=>{
      if(target==='F06')assert.ok(['ev-pure-em-regen-brake','ev-blended-regen-mech'].includes(id),'only civilian mode can be tested');
      return audits.selectPreset(page,id,true);
    };
    results=await audits[oracle](page,false,select);
  }else results=await a[target](page,origin,screenshot);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(root+'/'+target+'-focused.json',JSON.stringify({target,source,build,browser:browser?.version(),errors,external,results},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
