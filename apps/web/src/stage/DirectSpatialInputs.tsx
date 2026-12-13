import {useId,useLayoutEffect,useRef} from 'react';
import type {NumberParamSpec, ParamRecord} from '@physforge/sim-sdk';

type Props = {
  enabled: boolean; armed: boolean; label?:string; layoutKey?:string; testIdPrefix?:string; pickHelp?:string; anchor?:{x:number;y:number;vectors:readonly {l:number;t:number;r:number;b:number}[]}|null;
  fields: readonly NumberParamSpec[]; params: ParamRecord;
  onArm: () => void; onDismiss: () => void;
  onCommit: (key:string,value:number,label:string)=>void;
};

export function DirectSpatialInputs({enabled,armed,label,fields,params,onArm,onDismiss,onCommit,anchor,layoutKey,testIdPrefix='e10-spatial',pickHelp='点按可见粒子、导体或中心场线，空白处不改参数。'}:Props){
 const id=useId();
 const overlayRef=useRef<HTMLDivElement|null>(null);
 useLayoutEffect(()=>{
  const panel=overlayRef.current,stage=panel?.parentElement;
  if(!enabled||!panel||!stage)return;
  const shell=stage.closest('[data-testid="app-shell"]')??stage;
  const obstacles=Array.from(shell.querySelectorAll([
    'right-control-panel','stage-tool-dock','floating-scope-dock','fullscreen-title',
    'fullscreen-controls','fullscreen-formula','three-vector-legend','e10-focus-legend',
    'mirror-loss-cone','three-axis-widget','s01-torus-status'
  ].map(x=>'[data-testid="'+x+'"]').join(',')));
  const place=()=>{
   const v=stage.getBoundingClientRect(),{width:w,height:h}=panel.getBoundingClientRect();
   const gap=12;
   const avail=obstacles.map(e=>e.getBoundingClientRect())
    .filter(r=>r.width>0&&r.height>0&&r.right>v.left&&r.left<v.right&&r.bottom>v.top&&r.top<v.bottom)
    .map(r=>({l:r.left-v.left,t:r.top-v.top,r:r.right-v.left,b:r.bottom-v.top}));
   const x=anchor?anchor.x*v.width:v.width*.52,y=anchor?anchor.y*v.height:gap;
   if(anchor){
    avail.push({l:x-18,r:x+18,t:y-18,b:y+18});
    for(const b of anchor.vectors){
      avail.push({l:b.l*v.width-12,t:b.t*v.height-12,r:b.r*v.width+12,b:b.b*v.height+12});
    }
   }
   panel.dataset.vectorObstacles=String(anchor?.vectors.length??0);
   const candidates=anchor
    ? [[x+28,y-h*.36],[x-w-28,y-h*.36],[x+26,y+24],[x-w-26,y+24],[x-w/2,y-h-24]]
    : [[x-w/2,y],[v.width*.34-w/2,y],[v.width*.70-w/2,y]];
   for(const t of [gap,v.height*.22,v.height*.48,v.height-h-gap]){
    for(const l of [gap,v.width*.30-w/2,v.width*.56-w/2,v.width*.74-w/2,v.width-w-gap])candidates.push([l,t]);
   }
   const score=(l:number,t:number)=>avail.reduce((a,b)=>a+
    Math.max(0,Math.min(l+w+4,b.r)-Math.max(l-4,b.l))*Math.max(0,Math.min(t+h+4,b.b)-Math.max(t-4,b.t)),0);
   let best={l:gap,t:gap,overlap:Infinity};
   for(const [left=gap,top=gap] of candidates){
    const l=Math.max(gap,Math.min(v.width-w-gap,left)),t=Math.max(gap,Math.min(v.height-h-gap,top));
    const overlap=score(l,t);
    if(overlap<best.overlap)best={l,t,overlap};
    if(overlap===0)break;
   }
   panel.style.left=best.l+'px';panel.style.top=best.t+'px';
   panel.dataset.overlap=String(best.overlap);
  };
  place();
  const observer=new ResizeObserver(place);
  [stage,panel,...obstacles].forEach(e=>observer.observe(e));
  // A scene can change shell without changing the stage or picker's size.
  // React replaces the inspector on speech exit. The camera then releases
  // its measured legend inset, another position-only change. Observe THAT
  // inset, not moving objects, and never remount the editor or lose focus.
  const stack=layoutKey ? stage.querySelector('[data-testid="e10-legend-stack"]') : null;
  const inset=stack ? new MutationObserver(place) : null;
  if(stack&&inset)inset.observe(stack,{attributes:true,attributeFilter:['style']});
  return ()=>{observer.disconnect();inset?.disconnect();};
 },[enabled,armed,anchor,label,layoutKey]);
 if(!enabled)return null;
 return <div ref={overlayRef} data-testid={testIdPrefix+'-overlay'} style={{position:'absolute',left:12,top:12,zIndex:12,color:'var(--pf-text)',background:'var(--pf-surface-elevated)',
   border:'1px solid var(--pf-border)',borderRadius:8,fontSize:12,padding:6,maxWidth:'min(230px, 90%)'}}
   onKeyDown={e=>{if(e.key==='Escape'){onDismiss();e.preventDefault();}if(e.key===' '||e.key==='Enter')e.stopPropagation();}}>
  <button type="button" data-testid={testIdPrefix+'-pick'} aria-pressed={armed} onClick={onArm} style={{padding:5}}>{armed?'取消点选':'点选场景参数'}</button>
  {armed&&<div aria-live="polite">{pickHelp}</div>}
  {!!label&&<div role="group" aria-label={label} data-testid={testIdPrefix+'-selected'} style={{maxHeight:140,overflow:'auto'}}>
   <strong>{label}</strong> <button type="button" onClick={onDismiss}>关闭</button>
   {fields.map(f=><form key={f.key+'='+params[f.key]} style={{display:'grid',gridTemplateColumns:'1fr auto',marginTop:4,gap:4}} onSubmit={e=>{
    e.preventDefault();const input=e.currentTarget.elements.namedItem(f.key);
    if(!enabled||!(input instanceof HTMLInputElement)||!input.checkValidity()||!Number.isFinite(input.valueAsNumber))return;
    onCommit(f.key,input.valueAsNumber,f.label);
   }}>
    <label htmlFor={id+f.key} style={{gridColumn:'1 / -1'}}>{f.label}{f.unit?' ('+f.unit+')':''}</label>
    <input id={id+f.key} data-testid={testIdPrefix+'-value-'+f.key} type="number" name={f.key} required min={f.min} max={f.max} step={f.step}
     defaultValue={Number(params[f.key])} style={{width:'100%',minWidth:0,border:'1px solid var(--pf-border)',background:'var(--pf-canvas-bg)',color:'var(--pf-text)'}}/>
    <button type="submit" style={{padding:'2px 4px'}}>应用</button>
   </form>)}
  </div>}
 </div>;
}
