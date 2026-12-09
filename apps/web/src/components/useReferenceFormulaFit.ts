import { useLayoutEffect, type RefObject } from 'react';

/**
 * Fit the original KaTeX markup inside a real available row. This is a
 * typography adjustment, never a raster transform or replacement of live
 * variable elements. Long expressions retain an ordinary horizontal
 * scrollbar if fitting would make the mathematics unreadable.
 */
export function useReferenceFormulaFit(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    let pending = 0, disposed = false;
    let last = new WeakMap<HTMLElement, { width: number; text: string; base: number; fitted: number }>();
    // A horizontal overflow container also clips vertical ink. The stage
    // scales math independently of the parent line box, so tall glyphs may
    // extend above the scroll origin. Reserve only the measured missing
    // space; do not change the actual font, width, or authored TeX.
    const clearance = new Map<HTMLElement, { original: string; priority: string; applied: string }>();
    const restoreTop = (row: HTMLElement) => {
      const previous = clearance.get(row);
      if (!previous) return;
      if (row.style.getPropertyValue('padding-top') === previous.applied) {
        if (previous.original) row.style.setProperty('padding-top', previous.original, previous.priority);
        else row.style.removeProperty('padding-top');
      }
      clearance.delete(row);
    };
    const fitStageInk = (row: HTMLElement, html: HTMLElement) => {
      restoreTop(row);
      const range = document.createRange();
      range.selectNodeContents(html);
      const ink = range.getBoundingClientRect();
      const rowTop = row.getBoundingClientRect().top + row.clientTop;
      const missing = rowTop - (ink.top + row.scrollTop);
      if (!Number.isFinite(missing) || missing <= 0.5) return;
      const base = parseFloat(getComputedStyle(row).paddingTop) || 0;
      const original = row.style.getPropertyValue('padding-top');
      const priority = row.style.getPropertyPriority('padding-top');
      const applied = Math.ceil(base + missing + 1) + 'px';
      row.style.setProperty('padding-top', applied, priority);
      clearance.set(row, { original, priority, applied });
    };
    const fit = () => {
      pending = 0;
      if (disposed || !root.isConnected) return;
      for (const row of clearance.keys()) if (!root.contains(row) && row !== root) restoreTop(row);
      const inHost = root.closest('[data-testid="right-control-panel"],[data-testid="fullscreen-formula"]');
      if (!inHost) return;
      const stage = inHost.getAttribute('data-testid') === 'fullscreen-formula';
      const rows = root.matches('.pf-katex-row,.pf-live-formula-markup') ? [root]
        : Array.from(root.querySelectorAll<HTMLElement>('.pf-katex-row,.pf-live-formula-markup'));
      const reference = window.matchMedia('(min-width:1000px) and (min-height:500px) and (orientation:landscape)').matches;
      const minReadable = reference ? 12.5 * Math.min(innerWidth / 1024, innerHeight / 571) : 11;
      for (const row of rows) {
        const math = row.querySelector<HTMLElement>('.katex');
        const html = math?.querySelector<HTMLElement>('.katex-html');
        if (!math || !html || row.clientWidth <= 0) continue;
        // The CSS cascade defines the reference base, including media changes.
        const previousSize = math.style.fontSize;
        math.style.removeProperty('font-size');
        const base = parseFloat(getComputedStyle(math).fontSize);
        const available = row.clientWidth - 4;
        if (!Number.isFinite(base) || base <= 0 || available <= 0) {
          math.style.fontSize = previousSize; continue;
        }
        const text = html.textContent ?? '';
        const previous = last.get(math);
        if (previous && previous.width === available && previous.text === text && Math.abs(previous.base-base)<.05) {
          math.style.fontSize = previous.fitted < base-.05 ? previous.fitted + 'px' : '';
          if (stage) fitStageInk(row, html); else restoreTop(row);
          continue;
        }
        const range = document.createRange();
        range.selectNodeContents(html);
        const ink = range.getBoundingClientRect().width;
        let fitted = base;
        if (ink > available) {
          fitted = Math.min(base, Math.max(Math.min(minReadable,base), base * available / ink));
          math.style.fontSize = fitted + 'px';
          // KaTeX contains fixed paddings and nested struts, so verify the
          // measured ink again rather than assuming exact linear scaling.
          const actual = range.getBoundingClientRect().width;
          if (actual > available + 1 && fitted > minReadable) {
            fitted = Math.max(Math.min(minReadable,base), fitted * available / actual);
            math.style.fontSize = fitted + 'px';
          }
        }
        last.set(math,{width:available,text,base,fitted});
        row.dataset.referenceFormulaFont = fitted.toFixed(2);
        if (stage) fitStageInk(row, html); else restoreTop(row);
      }
    };
    const schedule = () => { if (!pending && !disposed) pending = requestAnimationFrame(fit); };
    const resize = new ResizeObserver(schedule);
    resize.observe(root);
    const host = root.closest('[data-testid="right-control-panel"],[data-testid="fullscreen-formula"]');
    if (host) resize.observe(host);
    const changes = new MutationObserver(schedule);
    changes.observe(root,{childList:true,subtree:true,characterData:true});
    window.addEventListener('resize',schedule);
    void document.fonts.ready.then(()=>{last=new WeakMap();schedule();});
    fit();
    return () => {
      disposed = true;
      if (pending) cancelAnimationFrame(pending);
      resize.disconnect();changes.disconnect();window.removeEventListener('resize',schedule);
      for (const row of clearance.keys()) restoreTop(row);
      for (const node of root.querySelectorAll<HTMLElement>('.katex')) node.style.removeProperty('font-size');
    };
  },[ref]);
}
