import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const mode=process.argv[2],out='artifacts/c014-t03-q02-print-eddy-final-'+mode,dist='apps/web/dist',baselineProductSha='a9871de7ddaef763817803c3d1d9a5c715b89208';assert.ok(['wire','eddy'].includes(mode));
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']),build=JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8'));
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),sha(fs.readFileSync(f))]];
});
assert.equal(build.distSha256,sha(JSON.stringify(walk(dist))));
assert.equal(build.indexSha256,sha(fs.readFileSync(dist+'/index.html')));
assert.equal(git(['merge-base',baselineProductSha,source]),baselineProductSha);
assert.ok(git(['diff','--name-only',baselineProductSha,source]).split('\n').filter(Boolean).every(s=>['scripts/v4-c014-t03-q02-print.mjs','.github/workflows/v4-c014-t03-q02-print.yml','.github/workflows/v4-c014-t03-q02-print-eddy-final.yml','simulations/em-wireframe-rotation/plugin.ts','simulations/em-eddy-vortex-field/plugin.ts'].includes(s)));
assert.equal(build.source,source);
assert.equal(build.run,process.env.GITHUB_RUN_ID);

assert.equal(source,process.env.GITHUB_SHA);
fs.mkdirSync(out,{recursive:true});
const assigned={
  'em-eddy-vortex-field':['betatron-vortex-acceleration','eddy-solid-vs-slotted-pendulum','outer-region-1overr-decay','vortex-negative-charge','vortex-neutral-crossing','vortex-zero-ramp','eddy-zero-damping'],
  'em-wireframe-rotation':['dual-opposite-field-2x-emf','triangle-loop-linear-emf','rotating-rod-cutting','faraday-copper-disk','wireframe-offgrid-flux','disk-driven-power','disk-reverse-drive','circle-gradient-flux']
};
const errors=[],external=[],rows={},photos={};
const {server,origin}=await startDistServer();
let browser;
try{
  browser=await launchBrowser();
  for(const [model,ids] of Object.entries(assigned).filter(([m])=>mode==='wire'?m==='em-wireframe-rotation':m==='em-eddy-vortex-field')){
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN',serviceWorkers:'block'});
    page.on('pageerror',e=>errors.push(model+':'+e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
    await page.goto(origin+'/PhysForge/?model='+model,{waitUntil:'networkidle'});
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,model);
    const isEddy=model==='em-eddy-vortex-field';
    const dataKey=isEddy?'eddyRendered':'wireRendered';
    const readoutKey=isEddy?'eddy-readouts':'wire-readouts';
    const canvas=page.getByTestId('simulation-canvas');
    const play=page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
    const records=[];
    for(const id of ids){
      await selectPreset(page,id,true);
      await page.waitForFunction(([id,key])=>{
        const c=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(c?.dataset[key]||'null');
        return document.querySelector('[data-testid="preset-select"]')?.value===id&&s?.t===0;
      },[id,dataKey],{timeout:10000});
      const capture=async(phase,state,target)=>{
      const key=model+'--'+id+'--'+phase;
      await page.getByTestId('btn-export-studio').click();
      const preview=page.getByTestId('svg-preview-box');await preview.waitFor({state:'visible',timeout:7000});
      const previewSha256=sha(await preview.screenshot({path:out+'/'+key+'--preview.png'}));
      const download=page.waitForEvent('download');await page.getByTestId('btn-download-svg').click();
      const file=await download,svgPath=out+'/'+key+'.svg';await file.saveAs(svgPath);
      const svg=fs.readFileSync(svgPath,'utf8');assert.match(svg,/<svg[\s>]/i);assert.doesNotMatch(svg,/NaN|Infinity/);
      const native=await browser.newPage({viewport:{width:960,height:680},deviceScaleFactor:1});
      native.on('pageerror',e=>errors.push(e.message));native.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
      let structure,nativeSha256;
      try{
        await native.setContent('<style>html,body{margin:0;padding:0}svg{display:block}</style>'+svg);
        await native.evaluate(()=>document.fonts.ready);
        structure=await native.evaluate(()=>{
          const root=document.querySelector('svg');const r=root.getBoundingClientRect();
          return {width:r.width,height:r.height,elements:[...root.children].filter(e=>!['title','defs'].includes(e.localName)).map(e=>{
            const b=e.getBBox();return {tag:e.localName,attrs:Object.fromEntries([...e.attributes].map(a=>[a.name,a.value])),text:e.textContent,b:{left:b.x,top:b.y,right:b.x+b.width,bottom:b.y+b.height}};
          })};
        });
        nativeSha256=sha(await native.screenshot({path:out+'/'+key+'--native.png'}));
        const elems=structure.elements.slice(1),texts=elems.filter(e=>e.tag==='text'),geom=elems.filter(e=>e.tag!=='text'&&!(e.tag==='line'&&Math.abs(Number(e.attrs.y1)-542)<1&&Math.abs(Number(e.attrs.y2)-542)<1));
        const issues=[];assert.equal(structure.width,960);assert.equal(structure.height,680);
        for(const t of texts){
          if(Number(t.attrs['font-size'])<18||t.b.left<12||t.b.right>948||t.b.top<12||t.b.bottom>672)issues.push({type:'glyph size/clip',t});
        }
        for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){
          const a=texts[i].b,b=texts[j].b;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)issues.push({type:'glyph overlap',a:texts[i],b:texts[j]});
        }
        for(const e of geom)if(e.b.top<100||e.b.bottom>510||e.b.left<20||e.b.right>940)issues.push({type:'apparatus outside reserved lane',e});
        const has=t=>texts.some(e=>e.text.includes(t)),near=(a,b,tol=.002)=>Math.abs(a-b)<tol,circles=elems.filter(e=>e.tag==='circle'),lines=elems.filter(e=>e.tag==='line'),polys=elems.filter(e=>e.tag==='polyline');
        if(state.mode==='wireframe-gravity-fall'){
          assert.ok(has('y='+state.centerY.toFixed(3)+'m')&&has('Φ='+state.fluxWb.toFixed(3)+' Wb')&&has('ℰ='+state.emfV.toFixed(3)+' V')&&has('I='+state.currentA.toFixed(3)+' A')&&has('Fᵧ='+state.ampereForceN.toFixed(3)+' N'));
          assert.ok(has('B=')||has('B₁=')||has('B(y)'));
          assert.ok(elems.some(e=>e.tag===(state.loopShape==='circle'?'circle':'polyline')));
          if(state.centerY < -2*2-2.5*state.loopSizeL)assert.ok(has('磁区已在上方'));
        }else if(state.mode==='faraday-disk'||state.mode==='rotating-rod'){
          assert.ok(has('ℰ='+state.emfV.toFixed(3)+'V')&&has('τ='+state.emTorqueNm.toFixed(3)+'N·m')&&has('P='+state.drivePowerW.toFixed(3)+' W'));
          const c=circles.find(e=>e.attrs.fill==='none'),rod=lines.find(e=>e.attrs['stroke-width']==='4');
          assert.ok(c&&rod,'actual full sweep circle and rod');
          const R=Number(c.attrs.r),cx=Number(c.attrs.cx),cy=Number(c.attrs.cy);
          assert.ok(near(Number(rod.attrs.x1),cx)&&near(Number(rod.attrs.y1),cy)&&near(Number(rod.attrs.x2),cx+R*Math.cos(state.angleRad),.004)&&near(Number(rod.attrs.y2),cy-R*Math.sin(state.angleRad),.004),'same-state rod endpoint');
          assert.ok(has('固定电刷')&&has('负载')&&has('盘面磁通'));
        }else if(state.mode==='eddy-damping-compare'){
          assert.ok(has('整块铜板')&&has('开槽铜板')&&has('等效阻尼极区')&&has('Q/m='+state.solidHeatSpecific.toFixed(3)+' J/kg')&&has('Q/m='+state.slottedHeatSpecific.toFixed(3)+' J/kg'));
          const rods=lines.filter(e=>e.attrs['stroke-width']==='2');assert.equal(rods.length,2);
          for(const [i,r] of rods.entries()){const th=(i===0?state.solidAngleDeg:state.slottedAngleDeg)*Math.PI/180;const dx=Number(r.attrs.x2)-Number(r.attrs.x1),dy=Number(r.attrs.y2)-Number(r.attrs.y1);assert.ok(near(Math.atan2(dx,dy),th,1e-5),'pendulum angle');}
          assert.ok(near(Math.hypot(Number(rods[0].attrs.x2)-Number(rods[0].attrs.x1),Number(rods[0].attrs.y2)-Number(rods[0].attrs.y1)),Math.hypot(Number(rods[1].attrs.x2)-Number(rods[1].attrs.x1),Number(rods[1].attrs.y2)-Number(rods[1].attrs.y1)),.004),'equal physical rod lengths');
        }else{
          assert.ok(has('局部 B='+state.bLocal.toFixed(3)+' T')&&has('|E|='+state.eVortexMag.toFixed(3)+' V/m')&&has('r='+state.particleRadius.toFixed(3)+' m'));
          const core=circles.find(e=>e.attrs.fill==='none'&&Number(e.attrs.r)>15),particle=circles.find(e=>e.attrs.fill==='#111827'&&e.attrs['stroke-width']==='1.5');
          assert.ok(core&&particle,'actual cylinder and particle');const R=Number(core.attrs.r),ppm=R/state.cylinderRadiusR;assert.ok(near(Number(particle.attrs.r),.04*R,.004),'actual particle radius');
          assert.ok(near(Number(particle.attrs.cx),Number(core.attrs.cx)+ppm*state.px,.004)&&near(Number(particle.attrs.cy),Number(core.attrs.cy)-ppm*state.py,.004),'same-state particle center');
          if(phase==='late')assert.ok(polys.length>0,'actual trajectory');
          if(state.bDotRate===0)assert.ok(has('无感生电场环')&&!circles.some(e=>e.attrs['stroke-dasharray']),'no fictitious induced rings');
          if(id==='vortex-neutral-crossing'&&phase==='late')assert.ok(has('最近出界')&&has('柱外')&&has('空心点'),'actual exit context');
        }
        records.push({model,preset:id,phase,target,pausedState:state,svgFile:key+'.svg',svgSha256:sha(svg),previewFile:key+'--preview.png',previewSha256,nativeFile:key+'--native.png',nativeSha256,structure,issues});
        rows[key]=records.at(-1);fs.writeFileSync(out+'/report.json',JSON.stringify({baselineProductSha,source,build,mode,rows,errors,external},null,2));
      }finally{await native.close();await page.getByTestId('btn-close-export-studio').click();}
      assert.deepEqual(await canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]),dataKey),state,id+' export changed paused state');
      };
      const initial=await canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]),dataKey);
      await capture('initial',initial,0);
      const targets={'dual-opposite-field-2x-emf':4.5,'triangle-loop-linear-emf':3.5,'rotating-rod-cutting':1.65,'faraday-copper-disk':1.4,'wireframe-offgrid-flux':5.25,'disk-driven-power':2.2,'disk-reverse-drive':2.2,'circle-gradient-flux':4.5,'betatron-vortex-acceleration':2.25,'eddy-solid-vs-slotted-pendulum':3.8,'outer-region-1overr-decay':2.25,'vortex-negative-charge':2.25,'vortex-neutral-crossing':9,'vortex-zero-ramp':3.25,'eddy-zero-damping':3.8};
      const target=targets[id];assert.ok(target);
      // Keep parameter/readout panel mounted for the three-clock audit.
      await play.click();
      await page.waitForFunction(({key,target})=>JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key]||'null')?.t>=target,{key:dataKey,target},{timeout:45000});
      await play.click();
      await page.waitForFunction(([key,readoutKey])=>{
        const c=document.querySelector('[data-testid="simulation-canvas"]'),s=JSON.parse(c?.dataset[key]||'null'),
          r=Number(document.querySelector('[data-testid="'+readoutKey+'"]')?.dataset.sampleTime),
          p=Number(document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT);
        return s&&Number.isFinite(r)&&Number.isFinite(p)&&Math.abs(s.t-r)<1e-9&&Math.abs(s.t-p)<1e-9;
      },[dataKey,readoutKey],{timeout:7000}).catch(async e=>{const diagnostic=await page.evaluate(([key,rk])=>({canvas:document.querySelector('[data-testid="simulation-canvas"]')?.dataset[key],readout:document.querySelector('[data-testid="'+rk+'"]')?.dataset.sampleTime,plot:document.querySelector('[data-testid="uplot-container"]')?.dataset.lastSampleT}),[dataKey,readoutKey]);fs.writeFileSync(out+'/clock-failure.json',JSON.stringify({id,target,diagnostic,error:String(e)},null,2));await page.screenshot({path:out+'/clock-failure.png'});throw e;});
      const lateState=await canvas.evaluate((c,key)=>JSON.parse(c.dataset[key]||'null'),dataKey);
      assert.ok(lateState.t>=target,'dynamic export state must be physically representative late/paused');
      await capture('late',lateState,target);
    }

    await page.close();
  }
  assert.equal(Object.keys(rows).length,mode==='wire'?16:14);
  assert.ok(Object.values(rows).every(r=>!r.issues.length),JSON.stringify(Object.values(rows).filter(r=>r.issues.length).map(r=>({preset:r.preset,phase:r.phase,issues:r.issues}))));
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  const report={baselineProductSha,source,build,browser:browser.version(),assigned,rows,errors,external};
  fs.writeFileSync(out+'/report.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({source,buildSource:build.source,rows:Object.keys(rows).length,browser:browser.version(),errors,external},null,2));
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
