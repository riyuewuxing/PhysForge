import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const dir='artifacts/dot-direct-c01-view';
fs.mkdirSync(dir,{recursive:true});
const report={source:process.env.GITHUB_SHA,rows:[],images:[],errors:[]};
const browser=await launchBrowser();
const context=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,offline:true,serviceWorkers:'block',locale:'zh-CN'});
const p=await context.newPage();p.setDefaultTimeout(8000);
p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))report.errors.push(r.url());});
const canvas=p.getByTestId('sf-canvas');
const now=()=>canvas.evaluate(e=>JSON.parse(e.dataset.measuredMechanics||'null'));
const near=(a,b,tol=.02)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol,String(a)+' vs '+String(b));
async function shot(file){
 const b=await p.screenshot({path:dir+'/'+file});
 report.images.push({file,sha256:createHash('sha256').update(b).digest('hex')});
}
const pause=ms=>p.waitForTimeout(ms);
try{
 await p.goto(pathToFileURL(process.cwd()+'/artifacts/direct-offline-html/c01-nav.html').href);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.measuredMechanics||'null')?.physics.t===0);
 const init=await now();near(init.physics.v,7,1e-8);
 const box=await canvas.boundingBox();
 assert.ok(box?.width>300&&box.height>260);
 const x=Math.round(box.x+.76*box.width),y=Math.round(box.y+.19*box.height);
 const hit=()=>p.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid'),{x,y});
 assert.equal(await hit(),'sf-canvas');
 await p.mouse.move(x,y);assert.notEqual(await canvas.evaluate(e=>getComputedStyle(e).cursor),'pointer','background must not hit a handle');
 await shot('c01-automatic-view.png');
 await p.mouse.down();await p.mouse.move(x+33,y+24,{steps:6});await p.mouse.up();
 const pan=await now();near(pan.offsetX-init.offsetX,33);near(pan.offsetY-init.offsetY,24);near(pan.scale,init.scale,1e-10);
 await canvas.evaluate(el=>el.addEventListener('wheel',e=>{
    el.dataset.auditWheelPoint=JSON.stringify({x:e.clientX,y:e.clientY});
 },{once:true}));
 await p.mouse.wheel(0,-160);
 await p.waitForFunction(s=>JSON.parse(document.querySelector('[data-testid="sf-canvas"]').dataset.measuredMechanics).scale>s,pan.scale);
 const wheel=await now();assert.ok(wheel.scale>pan.scale);
 const dispatched=await canvas.evaluate(el=>JSON.parse(el.dataset.auditWheelPoint||'null'));
 assert.ok(dispatched&&Number.isFinite(dispatched.x)&&Number.isFinite(dispatched.y));
 const wx=dispatched.x-box.x,wy=dispatched.y-box.y;
 const getWorld=(v)=>{const ppm=.24*Math.min(v.width,v.height)*v.scale;return [(wx-.45*v.width-v.offsetX)/ppm,(.5*v.height+v.offsetY-wy)/ppm];};
 const a=getWorld(pan),b=getWorld(wheel);near(a[0],b[0],1e-8);near(a[1],b[1],1e-8);
 const cx=box.x+.77*box.width,cy=box.y+.24*box.height;
 const cd=await context.newCDPSession(p);
 const pair=d=>[{x:cx-d,y:cy,id:1},{x:cx+d,y:cy,id:2}];
 await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pair(23)});
 for(let i=1;i<=8;i++)await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pair(23+2*i)});
 await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const pinch=await now();assert.ok(pinch.scale>wheel.scale,'two native touch contacts must grow the canvas zoom');
 near(pinch.scale/wheel.scale,39/23,.035);
 assert.deepEqual(pinch.physics,init.physics,'background camera motions must not change physical input, output, or time');
 await shot('c01-after-native-pan-wheel-pinch.png');
 await p.mouse.dblclick(x,y);await pause(50);
 const reset=await now();
 near(reset.scale,init.scale,1e-9);near(reset.offsetX,init.offsetX,1e-6);near(reset.offsetY,init.offsetY,1e-6);
 assert.deepEqual(reset.physics,init.physics);
 report.rows.push({model:'comp-rigid-rolling-slip',preset:'solid-sphere-slip-to-roll',status:'PASS_SCOPED',panDelta:[pan.offsetX-init.offsetX,pan.offsetY-init.offsetY],wheelZoom:wheel.scale/pan.scale,pinchZoom:pinch.scale/wheel.scale,physicsUnchanged:true,cameraReset:true});
 assert.deepEqual(report.errors,[]);
}catch(e){
 report.error=String(e.stack??e);
 try{await shot('c01-view-HOLD.png');}catch{}
 throw e;
}finally{fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));await context.close();await browser.close();}
