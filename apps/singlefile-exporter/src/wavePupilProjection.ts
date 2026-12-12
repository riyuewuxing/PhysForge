import { useEffect, useRef } from 'react';
import type uPlot from 'uplot';
import './wavePupilProjection.css';

/** Only the two classroom wave exporters compile this component extension. */
export function useWaveProjection(active: boolean, panel: boolean, setActive: (v:boolean)=>void, setPanel:(v:boolean)=>void) {
  const saved = useRef<boolean | null>(null);
  useEffect(()=>{
    if(!active && saved.current!==null) {setPanel(saved.current);saved.current=null;}
  },[active,setPanel]);
  return () => {
    if (!active && window.matchMedia('(min-width: 900px)').matches) { saved.current = panel; setPanel(false); }
    else if (active && saved.current !== null) { setPanel(saved.current); saved.current = null; }
    setActive(!active);
  };
}
function projected(wrap: HTMLElement) {
  const shell=wrap.closest('[data-testid="singlefile-shell"].big-screen-mode');
  return !!shell && window.matchMedia('(min-width: 900px)').matches && shell.querySelector<HTMLElement>('[data-testid="sf-parameter-panel"]')?.hidden===true;
}
export function wavePupilSize(wrap:HTMLElement) {
  return projected(wrap) ? {width:Math.max(160,wrap.clientWidth),height:Math.max(168,Math.min(440,Math.round(innerHeight*.24)))} : {width:Math.max(280,wrap.clientWidth),height:150};
}
export function wavePupilOptions(opts:uPlot.Options,wrap:HTMLElement):uPlot.Options {
  if (!projected(wrap)) return opts;
  const px=Math.max(12,Math.min(24,Math.round(innerWidth*.0094))), scale=px/12;
  const axes=opts.axes?.map(a=>({...a,font:px+'px system-ui',labelFont:'bold '+px+'px system-ui',size:typeof a.size==='function'?a.size:Math.round((typeof a.size==='number'?a.size:49)*scale), ...(typeof a.space==='number'?{space:Math.round(a.space*scale)}:{})}));
  return {...opts,...wavePupilSize(wrap),axes};
}
