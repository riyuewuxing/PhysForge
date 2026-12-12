import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Stage layout and browser fullscreen are independent. Request only in a
 * teacher's activation handler; never on URL restore, model load or story
 * transitions. The original window layout still works in restricted frames.
 * No permission changes. Never dismiss another element's fullscreen session.
 */
export function usePresentationSurface(active:boolean, onExit:()=>void) {
  const [mode,setMode]=useState<'window'|'requesting'|'fullscreen'>('window');
  const owns=useRef(false);
  const wanted=useRef(false);
  const busy=useRef(false);
  const exit=useRef(onExit);
  const release=useCallback(()=>{
    if (!owns.current) return;
    owns.current=false;
    if (document.fullscreenElement===document.documentElement)
      void document.exitFullscreen().catch(()=>{ /* user agent retains Escape */ });
  },[]);
  useLayoutEffect(()=>{
    exit.current=onExit;
    wanted.current=active;
    if (!active) { release(); setMode('window'); }
  },[active,onExit,release]);
  useEffect(()=>{
    function changed() {
      if (owns.current && document.fullscreenElement!==document.documentElement) {
        owns.current=false; setMode('window');
        if (wanted.current) exit.current();
      }
    }
    document.addEventListener('fullscreenchange',changed);
    return ()=>{
      document.removeEventListener('fullscreenchange',changed);
      wanted.current=false; release();
    };
  },[release]);
  const request=useCallback(()=>{
    if (busy.current||wanted.current||document.fullscreenElement||!document.fullscreenEnabled) return;
    const root=document.documentElement;
    if (typeof root.requestFullscreen!=='function') return;
    wanted.current=true; busy.current=true; setMode('requesting');
    void (async()=>{
      try {
        await root.requestFullscreen();
        owns.current=document.fullscreenElement===root;
        if (!wanted.current) release();
        else setMode(owns.current?'fullscreen':'window');
      } catch {
        if (wanted.current) setMode('window');
      } finally { busy.current=false; }
    })();
  },[release]);
  return { request, mode:active ? mode : 'off' };
}
