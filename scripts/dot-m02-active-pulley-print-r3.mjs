import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser,startDistServer } from './visual-audit.mjs';

const id='mech-dynamic-equilibrium',active='active-pulley-symmetry';
const base='6e9cc26e5d650c1f076bdead7eb78da559489cc3';
const model='simulations/'+id+'/';
const sealed='47425698205/15889383684';
const before=path.resolve('m02-hinge-originals'),dist=path.resolve('apps/web/dist');
const dir=path.resolve('artifacts/v4-m02-active-pulley-print-r3');
const strictExpected={
  "active-pulley-symmetry": "46f7c8ace0f68d3bca426994eee0dc83f02a776a3fc288d1e69733d8ee0a7830",
  "dead-knot-triangle": "1a712406cd7be328e6e69ee322c8f33dc3e9c74abb74cd2b4eb376a019f581af",
  "fixed-rod-support-moment": "bedb2140663d6e35ad02fdbc2b69dd2c1aa271e18ddca7d0de2dce998d02ad40",
  "hemisphere-suspended-rope": "b862ba8ed20cc285d6830134bf7905f6ac7a34dd49597a101ece9e0a6cc16b9a",
  "hinged-rod-compression-tension": "c54eb458c88d9e4e3cac80fc99932eac9e97cec44c71a999865057a9fb0dac3b",
  "similar-triangle-support": "f1b8e953ab511eb1b3691b3c04db49d7c52c2e95e8129ef737e3be2034b582ca"
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
const out={base,head:git('rev-parse','HEAD'),run:process.env.GITHUB_RUN_ID,beforeSeal:sealed,rows:[],errors:[],network:[]};
const tid=(p,k)=>p.getByTestId(k);
const output=f=>path.join(dir,f);
fs.mkdirSync(dir,{recursive:true});
const save=()=>fs.writeFileSync(output('report.json'),JSON.stringify(out,null,2)+'\n');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(x=>{
  const n=path.join(d,x.name);
  return x.isDirectory()?walk(n):[[path.relative(dist,n),hash(fs.readFileSync(n))]];
});
const withoutFirstRopeText=svg=>svg.replace(/<text\b[^>]*>T₁=13\.86N<\/text>/,'').replace(/<text\b[^>]*>T₂=13\.86N<\/text>/,'');

let b,server;
async function imageEvidence(context,file,phase){
  const p=await context.newPage();
  try {
    await p.goto(pathToFileURL(file).href,{waitUntil:'load'});
    await p.evaluate(()=>document.fonts.ready);
    const dest=output(phase+'-active-worksheet-native.png');
    await p.screenshot({path:dest});
    const sample=await p.evaluate(()=>{
      const s=document.querySelector('svg');
      const letters=[...s.querySelectorAll(':scope > text')];
      const lines=[...s.querySelectorAll(':scope > line')].slice(0,2);
      const lc=(l,k)=>+l.getAttribute(k);
      return ['T₁=13.86N','T₂=13.86N'].map((value,i)=>{
        const matching=letters.filter(x=>x.textContent===value);
        const label=matching[0], rope=lines[i], box=label.getBBox();
        const [x1,y1,x2,y2]=['x1','y1','x2','y2'].map(k=>lc(rope,k));
        const dx=x2-x1,dy=y2-y1,side=i===0?1:-1;
        const signed=(x,y)=>side*(dy*(x-x1)-dx*(y-y1))/Math.hypot(dx,dy);
        const d=[signed(box.x,box.y),signed(box.x+box.width,box.y),
          signed(box.x,box.y+box.height),signed(box.x+box.width,box.y+box.height)];
        return {value,occurrences:matching.length,
          label:{x:lc(label,'x'),y:lc(label,'y'),fontSize:lc(label,'font-size'),align:label.getAttribute('text-anchor')},
          box:[box.x,box.y,box.width,box.height],rope:[x1,y1,x2,y2],distance:[Math.min(...d),Math.max(...d)],
          width:innerWidth,height:innerHeight,devicePixelRatio};
      });
    });
    out[phase]={sample,sha256:hash(fs.readFileSync(dest)),file:path.basename(dest)};
    save();
    return sample;
  } finally {await p.close();}
}

try{
  assert.equal(git('diff','--name-only',base,out.head,'--','packages/export-studio','packages/sim-sdk','apps/web',
    'apps/singlefile-exporter',model+'engine.ts',model+'analysis.ts',model+'presets.ts','pnpm-lock.yaml'),'');
  out.pluginBlob=git('rev-parse',out.head+':'+model+'plugin.ts');
  const files=walk(dist);
  out.dist={files:files.length,sha256:hash(JSON.stringify(files)),indexSha256:hash(fs.readFileSync(path.join(dist,'index.html')))};
  for(const [stock,sha] of Object.entries(strictExpected)){
    const original=fs.readFileSync(path.join(before,'after-'+stock+'.svg'));
    assert.equal(hash(original),sha,'wrong baseline '+stock);
    fs.writeFileSync(output('before-'+stock+'.svg'),original);
  }
  save();
  const host=await startDistServer();server=host.server;
  b=await launchBrowser();out.browser=b.version();
  const native=await b.newContext({viewport:{width:900,height:860},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const first=await imageEvidence(native,output('before-'+active+'.svg'),'before');
  const app=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
  for(const stock of Object.keys(strictExpected)){
    const p=await app.newPage();
    try{
      p.setDefaultTimeout(13000);
      p.on('pageerror',e=>out.errors.push(e.message));
      p.on('request',r=>{const u=r.url();if(/^https?:/.test(u)&&!u.startsWith(host.origin+'/'))out.network.push(u);});
      await p.addInitScript(()=>{window.__clicks=[];document.addEventListener('click',e=>{
        const name=e.target.closest('[data-testid]')?.dataset.testid;
        if(name)window.__clicks.push([name,e.isTrusted]);
      },true);});
      await p.goto(host.origin+'/PhysForge/?model='+id,{waitUntil:'domcontentloaded'});
      await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,id);
      await tid(p,'preset-select').selectOption(stock);
      await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.equilibriumRendered||'null')?.t===0);
      const state=await tid(p,'simulation-canvas').evaluate(e=>JSON.parse(e.dataset.equilibriumRendered));
      if(stock===active){
        assert.equal(state.angleDeg,45);
        assert.equal(state.force1,state.force2);
        assert.ok(Math.abs(state.force1-19.6/(2*Math.sin(Math.PI/4)))<1e-12);
      }
      if(await tid(p,'btn-export-studio').isVisible())await tid(p,'btn-export-studio').click();
      else{await tid(p,'btn-tools-menu').click();await tid(p,'btn-export-studio-menu').click();}
      await tid(p,'tab-export-svg').click();
      const preview=tid(p,'svg-preview-box').locator('svg').first();await preview.waitFor();
      await p.evaluate(()=>document.fonts.ready);
      const pending=p.waitForEvent('download');await tid(p,'btn-download-svg').click();
      const d=await pending, file=output('after-'+stock+'.svg');await d.saveAs(file);
      const raw=fs.readFileSync(file), svg=raw.toString(), sha256=hash(raw);
      const trusted=await p.evaluate(()=>window.__clicks.some(q=>q[0]==='btn-download-svg'&&q[1]===true));
      const row={stock,state,sha256,bytes:raw.length,beforeSha256:strictExpected[stock],trusted,file:d.suggestedFilename()};
      out.rows.push(row);save();
      assert.ok(trusted);
      assert.match(svg,/<svg[^>]*viewBox="0 0 900 860"/);assert.ok(!/\b(?:NaN|Infinity)\b/.test(svg));
      if(stock!==active)assert.equal(sha256,strictExpected[stock],stock+' changed');
      else{
        const second=await imageEvidence(native,file,'after');
        row.onlyTwoRopeTextElements=withoutFirstRopeText(svg)===withoutFirstRopeText(fs.readFileSync(output('before-'+active+'.svg'),'utf8'));
        row.sameInkElsewhereSha256=hash(withoutFirstRopeText(svg));
        save();
        assert.ok(row.onlyTwoRopeTextElements,'geometry or other caption unexpectedly changed');
        for(let i=0;i<2;i++){
          assert.equal(first[i].occurrences,2);assert.equal(second[i].occurrences,2);
          assert.deepEqual(first[i].rope,second[i].rope);
          assert.deepEqual([second[i].label.fontSize,second[i].label.align],[first[i].label.fontSize,first[i].label.align]);
          assert.ok(first[i].distance[0]<0&&first[i].distance[1]>0,'reference stroke does not cross text bounds');
          assert.ok(second[i].distance[0]>8,'less than 8 px to the rope centerline');
        }
      }
    }finally{await p.close();}
  }
  assert.equal(out.rows.length,6);
  assert.deepEqual(out.network,[]);assert.deepEqual(out.errors,[]);
  out.status='native_svg_readback_complete';
}catch(e){out.failure=String(e.stack||e);process.exitCode=1;}
finally{save();await b?.close();if(server)await new Promise(r=>server.close(r));}
