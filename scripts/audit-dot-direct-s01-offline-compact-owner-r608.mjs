import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {launchBrowser} from './visual-audit.mjs';

const model='stse-tokamak-magnetic-mirror';
const preset='mirror-trapped-bounce';
const source=process.env.GITHUB_SHA;
assert.match(source??'',/^[a-f0-9]{40}$/);
const width=390,height=844,dpr=2;
const out=path.resolve('artifacts/dot-direct-s01-offline-compact-owner-r608');
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={source,status:'HOLD',scope:'Only the disconnected-file 390x844 t=0 visible owner placement/hit for the already-approved static classroom mirror-trapped-bounce snapshot after R599. No angle submit/edit, fields, coils, apparatus, escape, tokamak configuration, trajectory, playback, or other preset.',viewport:{width,height,dpr},exports:[],rows:[],errors:[],external:[]};
fs.mkdirSync(out,{recursive:true});

const readSafeState=page=>page.getByTestId('sf-canvas').evaluate(canvas=>{
 const state=JSON.parse(canvas.dataset.s01Rendered||'null');
 return state?{mode:state.mode,outerTime:state.outerTime,pitchAngleDeg:state.pitchAngleDeg}:null;
});

async function main(){
 const html=path.join(out,preset+'.html');
 const generated=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',model,'--preset',preset,'--out',html],{encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
 assert.ok(!generated.error&&generated.status===0,String(generated.error||generated.stderr||generated.stdout).slice(-2400));
 const htmlBytes=fs.readFileSync(html);
 report.exports.push({file:path.basename(html),bytes:htmlBytes.length,sha256:sha256(htmlBytes)});
 const row={preset,host:'file',viewport:{width,height,dpr},status:'HOLD',errors:[]};report.rows.push(row);
 const browser=await launchBrowser();
 try{
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,locale:'zh-CN',offline:true,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>row.errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())){row.errors.push('unexpected-network:'+r.url());report.external.push(r.url());}});
  try{
   await page.goto(pathToFileURL(html).href);
   const canvas=page.getByTestId('sf-canvas');
   await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector('[data-testid=sf-canvas]')?.dataset.s01Rendered||'null');return !!s&&Number.isFinite(s.outerTime);});
   const before=await readSafeState(page);
   assert.deepEqual(before,{mode:'magnetic-mirror',outerTime:0,pitchAngleDeg:52},'only the approved static preset initial-state keys are read');
   const big=page.getByRole('button',{name:'大屏模式',exact:true});
   await big.click();
   await page.waitForFunction(()=>document.querySelector('[data-testid=singlefile-shell]')?.classList.contains('big-screen-mode'));
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   const canvasBox=await canvas.boundingBox();
   assert.ok(canvasBox&&canvasBox.width>200&&canvasBox.height>250,'actual compact presentation canvas is visible: '+JSON.stringify(canvasBox));
   assert.ok(canvasBox.x>=0&&canvasBox.y>=0&&canvasBox.x+canvasBox.width<=width+1&&canvasBox.y+canvasBox.height<=height+1,'actual canvas fits compact viewport');

   const ownerId='direct-scalar-mirror-classroom-angle';
   const owner=page.getByTestId(ownerId);
   await owner.waitFor({state:'visible'});
   const ownerBox=await owner.boundingBox();
   assert.ok(ownerBox&&ownerBox.x>=0&&ownerBox.y>=0&&ownerBox.x+ownerBox.width<=width+1&&ownerBox.y+ownerBox.height<=height+1,'painted direction owner must be on-screen: '+JSON.stringify(ownerBox));
   assert.ok(ownerBox.x>=canvasBox.x&&ownerBox.y>=canvasBox.y&&ownerBox.x+ownerBox.width<=canvasBox.x+canvasBox.width+1&&ownerBox.y+ownerBox.height<=canvasBox.y+canvasBox.height+1,'owner must be placed over its actual teaching canvas');
   const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.getAttribute('data-testid'),{x:ownerBox.x+ownerBox.width/2,y:ownerBox.y+ownerBox.height/2});
   assert.equal(hit,ownerId,'real compact pointer hit target must be the actual initial-direction owner');
   row.owner={testId:ownerId,label:await owner.innerText(),box:ownerBox,canvasBox,centerHit:hit};

   await page.mouse.move(ownerBox.x+ownerBox.width/2,ownerBox.y+ownerBox.height/2);
   await page.mouse.click(ownerBox.x+ownerBox.width/2,ownerBox.y+ownerBox.height/2);
   const value=page.getByTestId('direct-scalar-value-pitchAngleDeg');
   await value.waitFor({state:'visible'});
   const nativeValue=await value.inputValue();
   assert.equal(Number(nativeValue),52,'read-only editor shows the existing authored angle; it is not changed or submitted');
   row.owner.nativeValue=nativeValue;
   await value.press('Escape');
   await value.waitFor({state:'hidden'});
   const after=await readSafeState(page);
   assert.deepEqual(after,before,'t=0 snapshot and angle remain unchanged after a real hit and read-only Escape');
   row.stateBefore=before;row.stateAfter=after;

   const shotName='mirror-trapped-bounce-file-390x844-dpr2-owner.png';
   const png=await page.screenshot({path:path.join(out,shotName)});
   row.screenshot={file:shotName,bytes:png.length,sha256:sha256(png)};
   assert.deepEqual(row.errors,[]);
   row.status='PASS_SCOPED_OWNER_PLACEMENT_AND_HIT';
  }catch(error){
   row.error=String(error.stack??error);
   await page.screenshot({path:path.join(out,'mirror-trapped-bounce-HOLD.png')}).catch(()=>{});
  }finally{
   await context.close();
   fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
 }finally{await browser.close();}
 if(row.status==='PASS_SCOPED_OWNER_PLACEMENT_AND_HIT'&&report.external.length===0)report.status='PASS_SCOPED_OWNER_PLACEMENT_AND_HIT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:row.status,preset,owner:row.owner,stateBefore:row.stateBefore,stateAfter:row.stateAfter,error:row.error}));
 if(report.status==='HOLD')process.exitCode=1;
}
main().catch(error=>{console.error(error);process.exitCode=1;});
