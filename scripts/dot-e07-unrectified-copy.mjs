import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';
const out='artifacts/e07-unrectified-copy',model='em-ac-generator-rms',stock='sine-ac-neutral-plane';
fs.mkdirSync(out,{recursive:true});const r={source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),status:'HOLD',errors:[],http:[],web:[],file:[]};
const rows=[['sine-ac-neutral-plane',/未整流.*u=e/,/理想整流器/],['half-wave-rectifier-rms',/理想整流器/,/未整流/],['full-wave-rectifier-rms',/理想整流器/,/未整流/],['duty-square-wave-rms',/独立教学波形/,/恒定转速/]];
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;for(let n=0;n<4;n++)await new Promise(requestAnimationFrame);});
const snap=async(p,tag)=>{const file=tag+'.png',buf=await p.screenshot();fs.writeFileSync(path.join(out,file),buf);return{file,sha256:createHash('sha256').update(buf).digest('hex')}};
const measure=async(p,id,key,yes,no,arr)=>{
 const section=p.getByTestId(id);await section.waitFor();await settle(p);const item=section.getByText(yes);
 await item.scrollIntoViewIfNeeded();
 const text=await item.innerText();assert.match(text,yes);assert.ok(!no.test(text));assert.equal(await section.getByText(no).count(),0);
 arr.push({key,text,png:await snap(p,(id.startsWith('sf-')?'file-':'web-')+key)});
};
let browser,server;
try{
 const v=await startDistServer();server=v.server;browser=await launchBrowser();
 const w=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN'});w.on('pageerror',e=>r.errors.push(e.message));
 await w.goto(v.origin+'/PhysForge/?model='+model);await w.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
 for(const [key,yes,no] of rows){await w.getByTestId('preset-select').selectOption(key);await measure(w,'generator-readouts',key,yes,no,r.web);}
 await w.close();
 const ctx=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN',offline:true,serviceWorkers:'block'}),p=await ctx.newPage();
 p.on('pageerror',e=>r.errors.push(e.message));await p.route(/^https?:\/\//,x=>{r.http.push(x.request().url());return x.abort();});
 const local=path.resolve(out,'actual-sine-stock.html'), bytes=fs.readFileSync(local);
 await p.goto(pathToFileURL(local).href);r.fileHtml={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 await measure(p,'sf-generator-readouts',stock,rows[0][1],rows[0][2],r.file);
 await p.getByRole('button',{name:/半波整流/}).first().click();await measure(p,'sf-generator-readouts',rows[1][0],rows[1][1],rows[1][2],r.file);
 assert.deepEqual(r.http,[]);assert.deepEqual(r.errors,[]);r.status='PASS_SCOPED';
}catch(err){r.error=String(err.stack??err);process.exitCode=1;}
finally{await browser?.close();await new Promise(x=>server?.close(x)??x());fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify({status:r.status,error:r.error,web:r.web.length,file:r.file.length,http:r.http.length}));}
