// Re-run existing analytically checked physics/card/plot browser contracts in isolation.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,startDistServer,auditM05Contact,auditM06Vertical,auditM08Spring} from './visual-audit.mjs';

const target=process.argv[2],a={M05:auditM05Contact,M06:auditM06Vertical,M08:auditM08Spring};
assert.ok(Object.hasOwn(a,target));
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
const {server,origin}=await startDistServer();
let browser;
const errors=[],external=[];
let results=null;
try {
  browser=await launchBrowser();
  const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',locale:'zh-CN'});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
  results=await a[target](page,origin);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
} finally {
  fs.writeFileSync(root+'/'+target+'-focused.json',JSON.stringify({target,source,build,browser:browser?.version(),errors,external,results},null,2));
  if(browser)await browser.close();
  await new Promise(r=>server.close(r));
}
