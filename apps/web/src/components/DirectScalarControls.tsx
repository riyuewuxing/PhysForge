import { useId, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { worldToScreen, type NumberParamSpec, type ParamRecord, type SimulationPluginV2, type Viewport } from '@physforge/sim-sdk';

export type DirectScalarSurface = {
  source: SimulationPluginV2;
  params: ParamRecord;
  viewport: Viewport;
  layers: ReadonlySet<string>;
  editable: boolean;
};

export function positionDirectScalarControls(root: HTMLDivElement | null, surface: DirectScalarSurface | null) {
  if (!root) return;
  const groups = surface?.editable ? surface.source.getDirectScalarGroups?.(surface.params) ?? [] : [];
  for (const child of root.children) {
    if (!(child instanceof HTMLElement)) continue;
    const group = groups.find(item => item.id === child.dataset.scalarGroup);
    if (!surface || !group || !surface.layers.has(group.requiredLayer)) {
      child.hidden = true;
      continue;
    }
    const { viewport } = surface;
    const { x, y } = worldToScreen(group.position.x, group.position.y, viewport);
    if (!(x >= 5 && x <= viewport.width - 5 && y >= 5 && y <= viewport.height - 5)) {
      child.hidden = true;
      continue;
    }
    // Only the local control moves with the painted frame; React does not re-render at frame rate.
    const left = Math.max(5, Math.min(viewport.width - 119, x + 12));
    const editorWidth = Math.min(218, viewport.width - 10);
    child.style.left = left + 'px';
    child.style.setProperty('--pf-direct-local-editor-width', editorWidth + 'px');
    child.style.setProperty('--pf-direct-local-editor-left', (Math.max(5, Math.min(viewport.width - editorWidth - 5, left)) - left) + 'px');
    child.style.top = Math.max(5, Math.min(viewport.height - 36, y - 15)) + 'px';
    child.style.setProperty('--pf-direct-local-rise', y > viewport.height / 2 ? 'auto' : '100%');
    child.style.setProperty('--pf-direct-local-fall', y > viewport.height / 2 ? '100%' : 'auto');
    child.hidden = false;
  }
}

type Props = {
  source: SimulationPluginV2;
  params: ParamRecord;
  rootRef: MutableRefObject<HTMLDivElement | null>;
  surfaceRef: MutableRefObject<DirectScalarSurface | null>;
  onCommit: (key: string, value: number, label: string) => void;
};

export function DirectScalarControls({ source, params, rootRef, surfaceRef, onCommit }: Props) {
  const groups = source.getDirectScalarGroups?.(params) ?? [];
  const [expanded, setExpanded] = useState<string | null>(null);
  const prefix = useId();
  const trigger = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => positionDirectScalarControls(rootRef.current, surfaceRef.current));
  if (!groups.length) return null;
  const declarations = source.getParamFields?.(params) ?? source.paramSchema;
  const fields = declarations.filter((field): field is NumberParamSpec => field.kind === 'number');
  return <div ref={rootRef} aria-label="模型局部参数" style={{position:'absolute',inset:0,zIndex:11,pointerEvents:'none'}}>
    {groups.map(group => <div key={group.id} data-scalar-group={group.id} hidden style={{position:'absolute',width:114,pointerEvents:'none'}}>
      <button type="button" data-testid={'direct-scalar-'+group.id} aria-expanded={expanded===group.id} aria-controls={prefix+group.id}
        style={{minHeight:30,maxWidth:114,pointerEvents:'auto',border:'1px solid var(--pf-border)',borderRadius:8,padding:'2px 7px',
          background:'var(--pf-surface-elevated)',color:'var(--pf-text)',fontSize:12}}
        onClick={e=>{
          const surface=surfaceRef.current;
          if(!surface?.editable||!surface.layers.has(group.requiredLayer))return;
          trigger.current=e.currentTarget;
          setExpanded(expanded===group.id?null:group.id);
        }}>{group.label}</button>
      {expanded===group.id&&<div id={prefix+group.id} style={{position:'absolute',left:'var(--pf-direct-local-editor-left)',top:'var(--pf-direct-local-rise)',bottom:'var(--pf-direct-local-fall)',
        width:'var(--pf-direct-local-editor-width)',maxHeight:185,overflow:'auto',pointerEvents:'auto',
        border:'1px solid var(--pf-border)',borderRadius:8,padding:8,background:'var(--pf-surface-elevated)',color:'var(--pf-text)',fontSize:12}}
        onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();setExpanded(null);trigger.current?.focus();}e.stopPropagation();}}>
        {fields.filter(f=>group.keys.includes(f.key)).map(field=><form key={field.key+'='+params[field.key]} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto',gap:4,marginBottom:4}}
          onSubmit={e=>{
            e.preventDefault();
            const surface=surfaceRef.current;
            const active=surface?.source===source&&surface.source.getDirectScalarGroups?.(surface.params).some(g=>g.id===group.id&&g.keys.includes(field.key));
            if(!surface?.editable||!active||!surface.layers.has(group.requiredLayer)){setExpanded(null);return;}
            const input=e.currentTarget.elements.namedItem(field.key);
            if(!(input instanceof HTMLInputElement)||!input.checkValidity())return;
            const value=input.valueAsNumber;
            if(Number.isFinite(value)&&value>=field.min&&value<=field.max&&value!==surface.params[field.key])onCommit(field.key,value,field.label);
            setExpanded(null);trigger.current?.focus();
          }}>
          <label style={{gridColumn:'1 / -1'}} htmlFor={prefix+field.key}>{field.label}{field.unit?' ('+field.unit+')':''}</label>
          <input id={prefix+field.key} data-testid={'direct-scalar-value-'+field.key} name={field.key} type="number" required min={field.min} max={field.max} step={field.step}
            defaultValue={Number(params[field.key])} style={{width:'100%',minWidth:0,border:'1px solid var(--pf-border)',padding:'2px 4px',background:'var(--pf-canvas-bg)',color:'var(--pf-text)'}}/>
          <button type="submit" style={{border:'1px solid var(--pf-border)',borderRadius:4,padding:'1px 6px'}}>应用</button>
        </form>)}
      </div>}
    </div>)}
  </div>;
}
