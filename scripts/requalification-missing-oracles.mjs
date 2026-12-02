import assert from 'node:assert/strict';

const near=(x,y,tol=1e-6)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol,JSON.stringify({x,y,tol}));
const radians=d=>d*Math.PI/180;
const degrees=r=>r*180/Math.PI;
export async function auditRemaining(page,origin,code,select,screenshot){
 const ids={E04:['em-induction-double-rod','inductionRendered'],B2:['builder-circuit-mna','b2Rendered'],B3:['builder-optics-ray','b3Rendered']};
 const [model,attr]=ids[code];
 const url=new URL('/PhysForge/',origin);url.searchParams.set('model',model);
 await page.goto(url.href,{waitUntil:'domcontentloaded'});
 const presets=page.getByTestId('preset-select'); await presets.waitFor();
 assert.equal(await page.getByTestId('app-shell').getAttribute('data-model-id'),model);
 const canvas=page.getByTestId('simulation-canvas');
 const read=()=>canvas.evaluate((e,k)=>JSON.parse(e.dataset[k]||'null'),attr);
 const keys=await presets.locator('option').evaluateAll(os=>os.filter(e=>e.value&&!e.disabled).map(e=>e.value));
 const afterFrames=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const top=page.getByTestId('topbar');const play=top.getByTestId('btn-play-pause');
 const rows=[];
 for (const preset of keys){
   await select(page,preset,true);
   await page.waitForFunction(k=>!!document.querySelector('[data-testid="simulation-canvas"]')?.dataset[k],attr);
   await afterFrames();
   const x=await read();assert.equal(await presets.inputValue(),preset);
   const row={preset,initial:x,oracles:[]};rows.push(row);
   if(code==='B2'){
     const expected={
       'closed-circuit-max-power':{totalCurrent:3,terminalVoltage:6,outputPower:18},
       'series-parallel-branches':{totalCurrent:1.5,branchCurrent1:.5,branchCurrent2:1},
       'rc-charging-curve':{capVoltage:0,capCurrent:1,capCharge:0},
       'rc-discharging-curve':{capVoltage:10,capCurrent:-10/9,capCharge:.5},
       'bridge-capacitor-polarity':{capVoltage:-144/89,capCurrent:0,capCharge:-14.4/89}
     }[preset];
     if(expected){for(const [k,v] of Object.entries(expected))near(x[k],v,.0015);row.oracles.push('independent circuit starting solution');}
     if(preset==='nonlinear-diode-iv'||preset==='nonlinear-lamp-iv'){
       const u=x.terminalVoltage,i=x.totalCurrent;
       near(5-10.5*i,u,.008);
       near(i,preset==='nonlinear-diode-iv'?1e-12*Math.expm1(u/.026):.25*Math.pow(u+1e-6,-.35)*u,.012);
       row.oracles.push('independent KVL and nonlinear element I-V');
     }
     if(preset==='closed-power-short-circuit'){
       await page.getByTestId('b2-invalid').waitFor({state:'visible'});
       assert.equal((await page.getByTestId('b2-totalCurrent').textContent()).trim(),'—');
       row.oracles.push('singular topology correctly refuses scalar current');
     }
     if(x.solutionDefined===1){near(x.capacitorEnergy,.5*x.capCharge*x.capVoltage);row.oracles.push('capacitor energy closure');}
   }
   if(code==='B3'){
     if(preset==='parallel-glass-slab'){
       near(x.refractedAngleDeg,degrees(Math.asin(Math.sin(radians(50))/1.5)));
       near(x.lateralShift,Math.sin(radians(50-x.refractedAngleDeg))/Math.cos(radians(x.refractedAngleDeg)));
       row.oracles.push('Snell and parallel slab lateral displacement');
     }
     if(preset==='optical-fiber'){near(x.criticalAngleDeg,degrees(Math.asin(1.4/1.6)));row.oracles.push('fiber critical angle');}
     if(preset==='double-slit-interference'){near(x.fringeSpacingMm,1e3*600e-9*1.5/.0005);row.oracles.push('double-slit fringe spacing');}
     if(preset==='thin-lens-real-image'){
       const img=1/(1/.65-1/1.5);near(x.imageDistanceM,img);near(x.magnification,-img/1.5);
       row.oracles.push('Gaussian thin-lens equation and inversion');
     }
     if(preset==='tir-water-air'){
       near(x.criticalAngleDeg,degrees(Math.asin(1/1.5)),.02);
       near(x.interfaceReflectance+x.interfaceTransmittance,1);
       row.oracles.push('critical angle and interface power closure');
     }
   }
   if(code==='E04'){
     const isPlaying=await play.getAttribute('aria-label')==='暂停';
     if(!isPlaying)await play.click();
     await page.waitForFunction(k=>Number(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset[k]||'null')?.t)>=1.1,attr);
     if(await play.getAttribute('aria-label')==='暂停')await play.click();
     await afterFrames();const y=await read();row.paused=y;
     if(preset==='double-rod-momentum-conservation'){near(2*y.v1+y.v2,12,.002);row.oracles.push('independent equal rail longitudinal momentum');}
     if(preset==='unequal-double-rod-momentum'){near(2*.6*y.v1+1.2*y.v2,4.8,.002);row.oracles.push('independent generalized momentum');}
     if(preset==='single-rod-battery-drive'){near(y.current,(6-1.5*y.v1)/2,.002);row.oracles.push('battery and back EMF current');}
     await page.getByTestId('btn-fullscreen-speech').click();await afterFrames();
     assert.deepEqual(await read(),y);
     await screenshot(preset+'-fullscreen');
     await page.getByTestId('btn-exit-fullscreen-speech').click(); await presets.waitFor();
   }
   await screenshot(preset+'-workbench');
 }
 assert.equal(rows.length,{E04:6,B2:9,B3:6}[code]);
 return rows;
}
