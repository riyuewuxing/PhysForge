// MIT. Real portrait transitions, touch events, scalar fields and spatial picking.
// Use exactly the original net-area and header probes without mutating the host.
import fs from 'node:fs';
const path=new URL('./compact-cases.mjs',import.meta.url);
const src=fs.readFileSync(new URL('./defaults.mjs',import.meta.url),'utf8').split('const selected=scope.allowed')[0];
if(!src.includes('const newtrial=')||!src.includes('const controlsLayout='))throw Error('missing geometry probes');
const cases=String.raw`
const base=grid+'/multi-tap-dual-secondary', hero='em-3d-magnetic-fields/finite-solenoid-3d';
const turns=[[390,844],[600,980],[601,980],[681,990],[720,960],[760,1014],[761,1014],[768,1024],[820,1180],[844,390],[900,1230],[1000,1310]];
const probe=async({p,visible,tap,use,tools,row,shot,model})=>{
 const results=[],key=row.key;
 const compact=lane.startsWith('rotate'), fresh=lane.startsWith('phone');
 const inspect=async(w,h,label,detail)=>{
  const q=await shot(label,detail), scalar=p.locator('[data-scalar-group^="e08-"]>button');
  const height=await scalar.evaluateAll(xs=>xs.map(e=>e.getBoundingClientRect().height));
  const zoom=await p.locator('[data-viewport-zoom-percent]').first().getAttribute('data-viewport-zoom-percent',{timeout:500}).catch(()=>null);
  const {missed,headerCollisions,wanted}=q.controlsLayout;
  const item={key,w,h,label,raw:q.raw,net:q.net,actual:q.strict,wanted,missed,headerCollisions,height,zoom,actions:[]};
  results.push(item);console.log('PF_ROTATE',JSON.stringify(item));
  if(missed.length||headerCollisions.length)await shot(label+'-issue');
  if(w>=1000||w>=h)return;
  if(model===grid){
   assert.ok(height.length>0&&height.every(v=>v>=40),'lost local transformer controls: '+JSON.stringify(height));
   if(key===base)assert.equal(height.length,8);
   if(detail){
    for(const button of await scalar.all()){
     await use(button);
     const grp=button.locator('..');
     const editor=grp.locator('input,select').first();
     await editor.waitFor();
     if(await editor.getAttribute('type')!=='checkbox')await use(editor);
     else await editor.focus();
     const name=await editor.getAttribute('name');
     await editor.press('Escape');
     await editor.waitFor({state:'hidden'});
     assert.ok(await button.evaluate(e=>document.activeElement===e),'escape must restore trigger');
     item.actions.push(name);
    }
   }
  }
  if(key===hero&&detail){
   const pick=visible('e10-spatial-pick');
   await use(pick);assert.equal(await pick.getAttribute('aria-pressed'),'true');
   await use(pick);assert.equal(await pick.getAttribute('aria-pressed'),'false');
   item.actions.push('arm+cancel');
  }
  if(detail)console.log('PF_TOUCH',JSON.stringify([key,label,item.actions]));
 };
 if(fresh){
   await inspect(390,844,'initial',true);
   if(!await visible('right-control-panel').isVisible()) await tools('btn-tools-parameter-panel');
   await visible('right-control-panel').waitFor();
   await inspect(390,844,'panel',true);
   const panel=visible('right-control-panel'),last=panel.locator('select:visible,input:visible').last();
   await last.scrollIntoViewIfNeeded();assert.ok(await last.isVisible());
   await tap('btn-close-parameter-panel');await p.getByTestId('right-control-panel').waitFor({state:'hidden'});
   await inspect(390,844,'closed',false);
 }else{
  const viewportList=compact?turns:[[390,844],[600,980],[768,1024]];
  for(const [w,h] of viewportList){
   await p.setViewportSize({width:w,height:h});
   await inspect(w,h,'visit-'+w,[390,600,768].includes(w));
  }
 }
 assert.ok(results.every(r=>!r.missed.length&&!r.headerCollisions.length),'control obstruction');
};
try {
 const keylist=lane.startsWith('others')?keys(grid).filter(k=>k!==base):lane.startsWith('phone')?[base,hero]:[thermal+'/md-400-pollen',base,'builder-circuit-mna/divider-lamp-measurement',hero];
 for(const key of keylist){
   if(lane.startsWith('phone'))await newtrial(key,390,844,true,probe);
   else await newtrial(key,768,1024,true,probe);
 }
}finally{await finish()}
assert.ok(report.rows.every(r=>r.status==='CHECKED'));
`;
fs.writeFileSync(path,src+cases,{flag:'wx'});
await import(path);
