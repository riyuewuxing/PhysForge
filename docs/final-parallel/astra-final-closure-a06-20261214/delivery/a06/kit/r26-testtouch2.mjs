// MIT. Consume shared geometry probes from the Git checkout, not an old product.
import fs from 'node:fs';
const path=new URL('./header-cases.mjs',import.meta.url);
const src=fs.readFileSync(new URL('./defaults.mjs',import.meta.url),'utf8').split('const selected=scope.allowed')[0];
if(!src.includes('const newtrial=')||!src.includes('const controlsLayout='))throw Error('missing geometry probes');
const trial="/* Standalone compact-host rules; inactive on the adopted desktop layout. */\n@media (min-width:601px) and (max-width:999px) {\n  /* Half the 188px playback strip, title offset 68px and a real gap.\n     Leave extra room for full action labels just after the 760px breakpoint. */\n  #root [data-testid=topbar]>div:first-child { max-width:calc(50vw - 181px) }\n  #root [data-testid=topbar]>div:first-child>div { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }\n}\n@media (min-width:761px) and (max-width:799px) {\n  #root [data-testid=topbar-transport] { margin-inline-start:-15px }\n  #root [data-testid=topbar]>div:first-child { max-width:calc(50vw - 188px) }\n}\n/* An open parameter panel must never cover the actuation target after\n   rotation. The same inspector remains scrollable and owns a physical row. */\n@media (max-width:680px) and (orientation:portrait) {\n  #root :is([data-model-id=\"em-transformer-grid\"],[data-model-id=\"em-3d-magnetic-fields\"])[data-app-mode=studio] > main:has(> [data-testid=right-control-panel]) {\n    --pf-narrow-dock:clamp(112px,calc(100dvh - 720px),192px);\n  }\n  #root :is([data-model-id=\"em-transformer-grid\"],[data-model-id=\"em-3d-magnetic-fields\"])[data-app-mode=studio] > main:has(> [data-testid=right-control-panel]) > section {\n    margin-bottom:calc(var(--pf-narrow-dock) + 8px);\n  }\n  #root :is([data-model-id=\"em-transformer-grid\"],[data-model-id=\"em-3d-magnetic-fields\"])[data-app-mode=studio] > main > [data-testid=right-control-panel] {\n    position:absolute; inset:auto 6px 4px 52px; width:auto; min-width:0; max-width:none;\n    height:var(--pf-narrow-dock); max-height:var(--pf-narrow-dock);\n  }\n}\n";
const inspect=String.raw`
const probe=async({p,row,shot})=>{
 for(const [w,h] of [[390,844],[600,980],[601,980],[681,990],[720,960],[760,1014],[761,1014],[768,1024],[820,1180],[844,390],[900,1230],[1000,1310]]){
  await p.setViewportSize({width:w,height:h});
  for(const [i,s] of variants.entries()){
   const css=s?await p.addStyleTag({content:s}):null;
   const view=await shot(w+'-'+i,false);
   const detail=await p.getByTestId('topbar').evaluate(el=>{
    const rect=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
    const title=el.firstElementChild;
    return {title:rect(title),labels:[...title.children].map(e=>[e.textContent?.slice(0,60),rect(e),e.clientWidth,e.scrollWidth,getComputedStyle(e).textOverflow]),
     tools:[...el.querySelectorAll('button,select')].filter(e=>e.getClientRects().length).map(e=>[e.dataset.testid,rect(e)])};
   });
   const {missed,headerCollisions}=view.controlsLayout;
   console.log('PF_NARROW',JSON.stringify([row.key,w,i,detail.title,detail.labels.map(a=>a.slice(-3)),missed,headerCollisions]));
   if([390,600,601,681,768].includes(w))await shot('test-'+w+'-'+i);
   if([390,600,601,681,768].includes(w)&&row.key.includes('multi-tap')){
     const details=await p.evaluate(()=>[...document.querySelectorAll('[data-scalar-group]')].map(e=>{
      const {x,y,width,height}=e.getBoundingClientRect();const path=[];let a=e;if(e.dataset.scalarGroup==='e08-primary-source'){while(a){const c=getComputedStyle(a);const b=a.getBoundingClientRect();path.push([a.tagName,a.dataset.testid,a.className.slice(0,72),c.display,c.visibility,c.opacity,b.width,b.height]);a=a.parentElement}}
      return [e.dataset.scalarGroup,x,y,width,height,path];
     }));
     console.log('PF_COILS',JSON.stringify({w,i,details}));
   }
   if(css)await css.evaluate(style=>style.remove());
  }
 }
};
try{
 for(const key of [thermal+'/md-400-pollen',grid+'/multi-tap-dual-secondary','builder-circuit-mna/divider-lamp-measurement','em-3d-magnetic-fields/finite-solenoid-3d'])await newtrial(key,768,1024,true,probe);
}finally{await finish()}
assert.ok(report.rows.every(r=>r.status==='CHECKED'));
`;
fs.writeFileSync(path,src+'const variants='+JSON.stringify(['',trial])+';'+inspect,{flag:'wx'});
await import(path);
