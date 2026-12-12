import {useEffect,useRef} from 'react';
import type uPlot from 'uplot';
import './licensedPupilProjection.css';

/** Only an explicit, admitted native stock owns the presentation layout. Edits
 * inside that classroom keep its context; selecting a different named lesson
 * updates ownership immediately, including when the new ID is not admitted. */
export function useLicensedProjection(stock:string|null,allowed:readonly string[],active:boolean,panel:boolean,setActive:(v:boolean)=>void,setPanel:(v:boolean)=>void):[boolean,()=>void] {
  const origin=useRef<string|null>(null),saved=useRef<boolean|null>(null);
  if(stock!==null)origin.current=stock;
  const eligible=origin.current!==null&&allowed.includes(origin.current);
  useEffect(()=>{
    if(!active && saved.current!==null) {setPanel(saved.current);saved.current=null;}
  },[active,setPanel]);
  useEffect(()=>{if(!eligible&&saved.current!==null){setPanel(saved.current);saved.current=null;setActive(false);}},[eligible,setPanel,setActive]);
  const toggle=()=>{if(eligible&&!active&&matchMedia('(min-width:900px)').matches){saved.current=panel;setPanel(false);}
    else if(active&&saved.current!==null){setPanel(saved.current);saved.current=null;}setActive(!active);};
  return [eligible&&active,toggle];
}
function projected(wrap:HTMLElement) {
  const shell=wrap.closest('[data-licensed-pupil-projection="yes"]');
  return !!shell && matchMedia('(min-width:900px)').matches && shell.querySelector<HTMLElement>('[data-testid="sf-parameter-panel"]')?.hidden===true;
}
export function licensedPupilSize(wrap:HTMLElement) {
  return projected(wrap)?{width:Math.max(160,wrap.clientWidth),height:Math.max(168,Math.min(440,Math.round(innerHeight*.24)))}:{width:Math.max(280,wrap.clientWidth),height:150};
}
export function licensedPupilOptions(opts:uPlot.Options,wrap:HTMLElement):uPlot.Options {
  if(!projected(wrap))return opts;
  const px=Math.max(12,Math.min(24,Math.round(innerWidth*.0094))),s=px/12;
  return {...opts,...licensedPupilSize(wrap),axes:opts.axes?.map(a=>({...a,font:px+'px system-ui',labelFont:'bold '+px+'px system-ui',size:typeof a.size==='function'?a.size:Math.round((typeof a.size==='number'?a.size:49)*s),...(typeof a.space==='number'?{space:Math.round(a.space*s)}:{})}))};
}
