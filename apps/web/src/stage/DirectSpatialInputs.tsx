import {useId} from 'react';
import type {NumberParamSpec, ParamRecord} from '@physforge/sim-sdk';

type Props = {
  enabled: boolean; armed: boolean; label?:string; testIdPrefix?:string; pickHelp?:string;
  fields: readonly NumberParamSpec[]; params: ParamRecord;
  onArm: () => void; onDismiss: () => void;
  onCommit: (key:string,value:number,label:string)=>void;
};

export function DirectSpatialInputs({enabled,armed,label,fields,params,onArm,onDismiss,onCommit,testIdPrefix='e10-spatial',pickHelp='点按可见粒子、导体或中心场线，空白处不改参数。'}:Props){
 const id=useId();
 if(!enabled)return null;
 return <div style={{position:'absolute',left:12,bottom:18,zIndex:12,color:'var(--pf-text)',background:'var(--pf-surface-elevated)',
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
