// MIT. Adapted from scripts/audit-v4-sol-closure-vault-async.mjs (e44ef85562a91558321657f48fd35a44e59f19b7); preserve original assertions. Anonymous local Chrome only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {launchBrowser,startSubpathServer,basePrefix} from './e2e-subpath-and-export.mjs';
// Deterministic synthetic envelopes only. They are never decrypted or sent as key material.
function envelope(byte) {
  return JSON.stringify({version:1,kdf:'PBKDF2-SHA256',iterations:600000,cipher:'AES-256-GCM',
    salt:Buffer.alloc(16,byte).toString('base64'),iv:Buffer.alloc(12,byte).toString('base64'),
    ciphertext:Buffer.alloc(24,byte).toString('base64')});
}
const baseline = process.env.PF_VAULT_VARIANT === 'baseline-root';
const base = process.env.PF_VAULT_VARIANT === 'candidate-pages' ? '/PhysForge/' : '/';
const {server,origin}=await startSubpathServer();
server.unref();assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const preview=origin+basePrefix;
assert.equal(base,basePrefix);assert.equal(baseline,false);const url=preview;
const out='synthetic/p03-vault-async';
const report={source:process.env.GITHUB_SHA,product:process.env.PF_TARGET_PRODUCT,variant:process.env.PF_VAULT_VARIANT,base,checks:{},fail:null};
await fs.mkdir(out,{recursive:true});
const browser=await launchBrowser();
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
  const errors=[];
  const external=[];
  await context.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(['http:','https:'].includes(u.protocol)&&u.origin!==origin){external.push(u.origin);return r.abort();}
    return r.continue();
  });
  const first=await context.newPage(), second=await context.newPage();
  for(const p of [first,second]) p.on('pageerror',e=>errors.push(e.message));
  async function open(p) {
    const response=await p.goto(url,{waitUntil:'domcontentloaded'});
    assert.equal(response?.status(),200);
    await p.getByTestId('app-shell').waitFor();
    await p.getByTestId('btn-tools-menu').click();
    await p.getByTestId('btn-ai-copilot-menu').click();
    await p.getByTestId('ai-vault-panel').locator('summary').click();
  }
  await open(first);await open(second);
  await first.evaluate(()=>{
    const original=File.prototype.text;
    const holds=new Map();
    File.prototype.text=function(){
      if(!this.name.startsWith('fixture-held-')) return original.call(this);
      const file=this;
      return new Promise((resolve,reject)=>holds.set(this.name,()=>original.call(file).then(resolve,reject)));
    };
    window.fixtureVaultReads={has:name=>holds.has(name),release:name=>{ const resume=holds.get(name); holds.delete(name); resume(); }};
  });
  async function file(p,name,raw){
    const event=p.waitForEvent('filechooser');
    await p.getByTestId('vault-file').click();
    const chooser=await event;
    await chooser.setFiles({name,mimeType:'application/json',buffer:Buffer.from(raw)});
  }
  const old='fixture-held-first.json', next='fixture-held-next.json';
  const status=p=>p.getByTestId('vault-status');
  const cached=p=>p.evaluate(()=>localStorage.getItem('physforge:ai-vault:encrypted:v1'));
  const waitStatus=async(p,part)=>{await p.waitForFunction(s=>document.querySelector('[data-testid=vault-status]')?.textContent?.includes(s),part)};
  const waitHeld=async name=>{await first.waitForFunction(n=>window.fixtureVaultReads.has(n),name)};
  const release=async name=>{await first.evaluate(n=>window.fixtureVaultReads.release(n),name);
    await first.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
  await file(first,old,envelope(1));await waitHeld(old);
  assert.equal(await first.getByTestId('vault-file').isDisabled(),true);
  await file(second,'fixture-newer.json',envelope(2));await waitStatus(first,'另一标签页');
  assert.equal(await cached(first),envelope(2));assert.equal(await first.getByTestId('byok-enabled').isChecked(),false);
  await file(first,next,envelope(3));await waitHeld(next);
  assert.equal(await first.getByTestId('vault-load-cloud').isDisabled(),true);
  await release(old);
  if(baseline) {
    await waitStatus(first,'密文已导入');
    assert.equal(await cached(first),envelope(1),'frozen baselines must actually reproduce the stale import');
    assert.equal(await first.getByTestId('vault-file').isDisabled(),false,'frozen baseline prematurely released another operation');
    report.checks.staleImport='REPRODUCED_OLD_REPLACEMENT_AND_BUSY_RELEASE';
    await first.screenshot({path:out+'/baseline-stale-status.png'});
    await release(next);
  }else{
    assert.equal(await cached(first),envelope(2),'stale result must not overwrite newer ciphertext');
    assert.equal(await first.getByTestId('vault-file').isDisabled(),true,'stale finally must not release the current operation');
    assert.equal(await first.getByTestId('vault-load-cloud').isDisabled(),true);
    await first.screenshot({path:out+'/newer-state-while-read-pending.png'});
    await release(next);
    await waitStatus(first,'密文已导入');
    assert.equal(await cached(first),envelope(3));
    assert.equal(await first.getByTestId('vault-file').isDisabled(),false);
    assert.equal(await first.getByTestId('vault-password').isVisible(),true);
    assert.equal(await first.getByTestId('byok-enabled').isChecked(),false);
    await waitStatus(second,'另一标签页');
    assert.equal(await cached(second),envelope(3));
    await second.getByTestId('vault-forget').click();
    await first.getByTestId('vault-password').waitFor({state:'detached'});
    assert.equal(await cached(first),null);
    assert.equal(await first.getByTestId('byok-enabled').isChecked(),false);
    await first.screenshot({path:out+'/cross-tab-removed-locked.png'});
    report.checks.staleImport='PASS_OLD_RESULT_DISCARDED';
    report.checks.concurrentBusy='PASS_CURRENT_READ_REMAINS_BUSY';
    report.checks.latestAndForget='PASS_LATEST_CIPHERTEXT_WINS_AND_REMOVAL_REMAINS_LOCKED';
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  report.checks.external='NO_REQUESTS';report.checks.realByok='NOT_RUN';
  await context.close();
}catch(e){report.fail=String(e?.stack??e).slice(0,1000);}
finally{await browser.close();await fs.writeFile(out+'/report.json',JSON.stringify(report,null,2)+'\n'); console.log(JSON.stringify(report,null,2));}
assert.equal(report.fail,null);
