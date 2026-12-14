// MIT. Consume shared geometry probes from the Git checkout, not an old product.
import fs from 'node:fs';
const path=new URL('./header-cases.mjs',import.meta.url);
const src=fs.readFileSync(new URL('./defaults.mjs',import.meta.url),'utf8').split('const selected=scope.allowed')[0];
if(!src.includes('const newtrial=')||!src.includes('const controlsLayout='))throw Error('missing geometry probes');
const trial='@media(min-width:601px) and (max-width:999px){#root [data-testid=topbar]>div:first-child{max-width:calc(50vw - 182px)} #root [data-testid=topbar]>div:first-child>div {text-overflow:ellipsis;white-space:nowrap;overflow:hidden}}';
const inspect=String.raw`
const probe=async({p,row,shot})=>{
 for(const [w,h] of [[390,844],[600,980],[601,980],[720,960],[760,1014],[761,1014],[768,1024],[820,1180],[844,390],[900,1230],[1000,1310]]){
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
   if((missed.length||headerCollisions.length)&&!i&&[601,761,768,820,844].includes(w))await shot('conflict-'+w);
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
