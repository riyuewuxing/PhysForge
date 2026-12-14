// MIT. Reach the entire narrow shelf using actual focus, panel scroll, and taps.
import fs from 'node:fs';
const file=new URL('./cross-owner.mjs',import.meta.url);
const pre=fs.readFileSync(new URL('./defaults.mjs',import.meta.url),'utf8').split('const selected=scope.allowed')[0];
if(!pre.includes('const newtrial=')||!pre.includes('const controlsLayout='))throw Error('missing geometry probes');
const code=String.raw`
const probe=async({p,row,model,tap,use,visible,shot,tools})=>{
 const panel=visible('right-control-panel');
 await panel.waitFor();
 const panelInfo=async()=>panel.evaluate(e=>[e.clientHeight,e.getBoundingClientRect().top,document.querySelector('main').scrollHeight,document.querySelector('main').clientHeight]);
 let a=await shot('tablet');
 const rec={engine:browser.version(),key:row.key,tab:[a.net,a.strict,a.raw],before:await panelInfo()};
 if(model===grid){
   await p.setViewportSize({width:320,height:640});
   await shot('short');
   rec.compact=await panelInfo();
   const chips=p.locator('[data-scalar-group^=e08-]>button');
   assert.equal(await chips.count(),8);
   for(const el of await chips.all())assert.ok(await el.isVisible());
   const el=chips.nth(7);await use(el);
   const editor=visible('direct-scalar-value-loadR3');
   await editor.waitFor();const value=await editor.inputValue();await use(editor);
   await editor.press('Escape');await editor.waitFor({state:'hidden'});
   rec.returned=await el.evaluate(e=>document.activeElement===e);
   assert.ok(rec.returned);
   const bottom=panel.locator('select:visible,input:visible').last();
   await bottom.scrollIntoViewIfNeeded();assert.ok(await bottom.isVisible());
   rec.scrolled=await panelInfo();
   await tap('btn-close-parameter-panel');
   await p.getByTestId('right-control-panel').waitFor({state:'hidden'});
   await p.setViewportSize({width:390,height:844});
   const after=await shot('undock');
   assert.equal(after.controlsLayout.missed.length,0);
   await use(el);assert.equal(await editor.inputValue(),value);
   await editor.press('Escape');await editor.waitFor({state:'hidden'});
   rec.reopened=value;
   await tools('btn-tools-parameter-panel'); await panel.waitFor();
   await p.setViewportSize({width:768,height:1024});
   const back=await shot('return');assert.equal(back.controlsLayout.headerCollisions.length,0);
   rec.returnedTab=[back.net,back.strict,back.raw];
 }
 console.log('PF_DOCK',JSON.stringify(rec));
};
try {
 for(const k of [thermal+'/md-400-pollen',thermal+'/carnot-ideal-cycle',grid+'/multi-tap-dual-secondary'])await newtrial(k,768,1024,true,probe);
}finally{await finish()}
assert.ok(report.rows.every(r=>r.status==='CHECKED'));
`;
fs.writeFileSync(file,pre.replace('browser=await launchBrowser()',`browser=process.env.PF_BROWSER==='chromium'?await launchBrowser():await (await import('playwright'))[process.env.PF_BROWSER].launch({headless:false})`)+code,{flag:'wx'});
await import(file);
