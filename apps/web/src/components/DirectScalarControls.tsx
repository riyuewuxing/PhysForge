import { useId, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactElement, type ReactNode } from 'react';
import { worldToScreen, type ControlHandle, type DirectScalarLayoutContext, type ParamRecord, type SimulationPluginV2, type Viewport } from '@physforge/sim-sdk';

import { placeByInk, reserveCaptionInk, type InkBox } from './directInk.js';

declare const __PHYSFORGE_E02_OWNER_VIEWPORT__: boolean;

export type DirectScalarSurface = {
  source: SimulationPluginV2;
  params: ParamRecord;
  viewport: Viewport;
  layers: ReadonlySet<string>;
  editable: boolean;
  handles: readonly ControlHandle[];
  right?: number;
  layoutContext?: DirectScalarLayoutContext;
};

// The exporter already binds the exact authorized family at build time.
// Do not put the other 29 model identifiers inside a pupil's one-model page.
declare const __PF_NATIVE_FAMILY__: string;
const inkOwners = typeof __PF_NATIVE_FAMILY__ === 'string'
  ? {has: (_id:string) => __PF_NATIVE_FAMILY__.length > 0}
  : new Set([
  "astro-orbital-mechanics",
  "builder-circuit-mna",
  "builder-custom-ode-lab",
  "builder-mechanics-lab",
  "builder-optics-ray",
  "comp-chaos-normal-coriolis",
  "comp-rigid-rolling-slip",
  "em-3d-magnetic-fields",
  "em-ac-generator-rms",
  "em-capacitor-millikan",
  "em-eddy-vortex-field",
  "em-electrostatic-field",
  "em-induction-double-rod",
  "em-lc-rlc-oscillation",
  "em-transformer-grid",
  "em-wireframe-rotation",
  "exp-electrical-error-lab",
  "exp-mechanics-error-lab",
  "mech-block-conveyor",
  "mech-conical-turntable",
  "mech-constrained-velocity",
  "mech-dynamic-equilibrium",
  "mech-kinematics-chase",
  "mech-shm-resonance",
  "mech-spring-separation",
  "mech-vertical-circular",
  "modern-rutherford-bohr",
  "optics-wave-interference",
  "stse-em-launch-regen-brake",
  "stse-gravity-assist-rendezvous",
  "thermo-cycles-kinetic-md",
  "thermo-piston-gas-laws",
  "wave-2d-ripple-fdtd",
  "wave-vibration-coupling"
]);
const diagramInk=new WeakMap<DirectScalarSurface,readonly InkBox[]>();

/** Enclose a product's existing drawing call in try/finally; never defer
 * physical application or require a second frame to measure the diagram. */
export function beginDirectCaptionPass(
  ctx:CanvasRenderingContext2D,
  root:HTMLDivElement|null,
  surface:DirectScalarSurface|null
){
  if(!root||!surface?.editable||!root.children.length)return;
  const isTextbookOrGaokao = surface.source.meta.id.startsWith('tb-') || surface.source.meta.id.startsWith('gk-');
  if(!isTextbookOrGaokao && !inkOwners.has(surface.source.meta.id)){
    // The only additional lanes belong to already-mounted, named
    // classroom inputs. Never ask a restricted plugin for other modes.
    if(typeof __PF_NATIVE_FAMILY__==='string'&&__PF_NATIVE_FAMILY__)return;
    const id=root.closest('[data-active-preset]')?.getAttribute('data-active-preset');
    if(!((id==='square-wave-four-phases'||id==='sine-wave-acceleration')&&root.querySelector('[data-scalar-group="ac-classroom-wave"]')||
       id==='flat-throw-onto-37deg'&&root.querySelector('[data-scalar-group="m04-incline-particle-inputs"]')||
       // On the static Bohr comparison reserve the painted eV scale, not
       // a fixed pixel offset. This predicate cannot select another lesson.
       id==='bohr-photon-vs-electron-excitation'&&root.querySelector('[data-scalar-group="n02-bohr-probe-kind"]')))return;
  }
  const {width,height}=surface.viewport;
  return reserveCaptionInk(ctx,width,height,boxes=>{
    const r=ctx.canvas.getBoundingClientRect();
    const shell=root.closest('[data-testid="app-shell"],[data-testid="singlefile-shell"]');
    if(shell)for(const e of shell.querySelectorAll<HTMLElement>('[data-testid="stage-tool-dock"],[data-testid="floating-scope-dock"],[data-testid="b2-component-toolbar"]')){
      const v=e.getBoundingClientRect();
      if(v.width>0&&v.height>0)boxes.push({l:v.left-r.left-3,r:v.right-r.left+3,t:v.top-r.top-3,b:v.bottom-r.top+3});
    }
    diagramInk.set(surface,boxes);
    positionDirectScalarControls(root,surface);
  });
}

export function positionDirectScalarControls(root: HTMLDivElement | null, surface: DirectScalarSurface | null) {
  if (!root) return;
  const groups = surface?.editable ? surface.source.getDirectScalarGroups?.(surface.params,surface.viewport,surface.layoutContext) ?? [] : [];
  const taken=surface?diagramInk.get(surface)?.slice():undefined;
  for (const child of root.children) {
    if (!(child instanceof HTMLElement)) continue;
    const group = groups.find(item => item.id === child.dataset.scalarGroup);
    if (!surface || !group || !surface.layers.has(group.requiredLayer)) {
      child.hidden = true;
      continue;
    }
    const { viewport } = surface;
    const compactLane = (group as typeof group & {ownerLane?:{x:number;y:number;top:number;bottom:number;editorWidth?:number;measuredEditorLeft?:number}}).ownerLane;
    const { x, y } = compactLane ?? worldToScreen(group.position.x, group.position.y, viewport);
    if (!(x >= 5 && x <= viewport.width - 5 && y >= 5 && y <= viewport.height - 5)) {
      child.hidden = true;
      continue;
    }
    // Only the local control moves with the painted frame; React does not re-render at frame rate.
    const right=Math.min(viewport.width,surface.right??viewport.width);
    const pad=24;
    let bw=114;
    let bh=30;
    if(taken&&!compactLane){
      child.hidden=false;
      const btn=child.querySelector('button');
      bw=Math.max(bw,Math.min(168,Math.ceil(btn?.offsetWidth??0)));
      bh=Math.max(bh,btn?.offsetHeight??0);
    }
    if(right<bw+10){child.hidden=true;continue;}
    const obstacles=surface.handles.map(h=>{
      const points=[h.position,...(h.hitSegment?[h.hitSegment.from,h.hitSegment.to]:[])]
        .map(p=>worldToScreen(p.x,p.y,viewport));
      return {l:Math.min(...points.map(p=>p.x))-pad,r:Math.max(...points.map(p=>p.x))+pad,
        t:Math.min(...points.map(p=>p.y))-pad,b:Math.max(...points.map(p=>p.y))+pad};
    });
    const candidates=[[x+12,y-15],[x-bw-12,y-15],[x+12,y-bh-32],[x-bw-12,y-bh-32],[x+12,y+32],[x-bw-12,y+32]]
      .map(([l=0,t=0])=>({l:Math.max(5,Math.min(right-bw-5,l)),t:Math.max(5,Math.min(viewport.height-bh-5,t))}));
    const fixedLane=compactLane&&!(typeof __PF_NATIVE_FAMILY__==='undefined'||!__PF_NATIVE_FAMILY__
      ? group.id==='ac-classroom-wave'||group.id==='m04-incline-particle-inputs':false);
    const place=placeByInk(candidates,fixedLane?[]:taken??[],obstacles,bw,bh,right,viewport.height);
    // If no safe lane exists, don't steal a real geometry gesture. The inspector stays available.
    if(!place){child.hidden=true;continue;}
    taken?.push({l:place.l-3,t:place.t-3,r:place.l+bw+3,b:place.t+bh+3});
    const left=place.l;
    const editorWidth = Math.min(compactLane?.editorWidth ?? 218, right - 10);
    child.style.left = left + 'px';
    child.style.setProperty('--pf-direct-local-editor-width', editorWidth + 'px');
    child.style.setProperty('--pf-direct-local-editor-left', (Math.max(5, Math.min(right - editorWidth - 5, (typeof __PHYSFORGE_E02_OWNER_VIEWPORT__ === 'undefined' || __PHYSFORGE_E02_OWNER_VIEWPORT__) ? compactLane?.measuredEditorLeft ?? left : left)) - left) + 'px');
    child.style.top = place.t + 'px';
    child.style.setProperty('--pf-direct-local-rise', compactLane ? (compactLane.top - place.t) + 'px' : y > viewport.height / 2 ? 'auto' : '100%');
    child.style.setProperty('--pf-direct-local-fall', !compactLane && y > viewport.height / 2 ? '100%' : 'auto');
    child.style.setProperty('--pf-direct-local-editor-height', compactLane ? Math.min(185, compactLane.bottom - compactLane.top) + 'px' : '185px');
    child.hidden = false;
  }
}

type Props = {
  source: SimulationPluginV2;
  params: ParamRecord;
  rootRef: MutableRefObject<HTMLDivElement | null>;
  surfaceRef: MutableRefObject<DirectScalarSurface | null>;
  renderEditor?: (element: ReactElement) => ReactNode;
  onCommit: (key: string, value: number | boolean | string, label: string) => void;
  layoutContext?: DirectScalarLayoutContext;
};

export function DirectScalarControls({ source, params, rootRef, surfaceRef, onCommit, layoutContext, renderEditor }: Props) {
  const groups = source.getDirectScalarGroups?.(params,undefined,layoutContext) ?? [];
  const [expanded, setExpanded] = useState<string | null>(null);
  const prefix = useId();
  const trigger = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => positionDirectScalarControls(rootRef.current, surfaceRef.current));
  if (!groups.length) return null;
  const declarations = source.getParamFields?.(params) ?? source.paramSchema;
  const fields = declarations.filter(field => field.kind !== 'select' || field.customTextMaxLength === undefined);
  return <div ref={rootRef} aria-label="模型局部参数" style={{position:'absolute',inset:0,zIndex:11,pointerEvents:'none'}}>
    {groups.map(group => <div key={group.id} data-scalar-group={group.id} hidden style={{position:'absolute',width:'max-content',pointerEvents:'none',zIndex:expanded===group.id&&group.id.startsWith('e08-')?2:undefined}}>
      <button type="button" data-testid={'direct-scalar-'+group.id} aria-expanded={expanded===group.id} aria-controls={prefix+group.id}
        style={{minHeight:30,maxWidth:168,whiteSpace:'nowrap',pointerEvents:'auto',border:'1px solid var(--pf-border)',borderRadius:8,padding:'2px 7px',
          background:'var(--pf-surface-elevated)',color:'var(--pf-text)',fontSize:12}}
        onClick={e=>{
          const surface=surfaceRef.current;
          if(!surface?.editable||!surface.layers.has(group.requiredLayer))return;
          trigger.current=e.currentTarget;
          setExpanded(expanded===group.id?null:group.id);
        }}>{group.label}</button>
      {expanded===group.id&&(renderEditor??(element=>element))(<div id={prefix+group.id} style={{position:'absolute',left:'var(--pf-direct-local-editor-left)',top:'var(--pf-direct-local-rise)',bottom:'var(--pf-direct-local-fall)',
        width:'var(--pf-direct-local-editor-width)',maxHeight:'var(--pf-direct-local-editor-height, 185px)',overflow:'auto',pointerEvents:'auto',
        border:'1px solid var(--pf-border)',borderRadius:8,padding:8,background:'var(--pf-surface-elevated)',color:'var(--pf-text)',fontSize:12}}
        onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();setExpanded(null);trigger.current?.focus();}e.stopPropagation();}}>
        {fields.filter(f=>group.keys.includes(f.key)).map(field=><form key={field.key+'='+params[field.key]} style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) auto',gap:4,marginBottom:4}}
          onSubmit={e=>{
            e.preventDefault();
            const surface=surfaceRef.current;
            const active=surface?.source===source&&surface.source.getDirectScalarGroups?.(surface.params,surface.viewport,surface.layoutContext).some(g=>g.id===group.id&&g.keys.includes(field.key));
            if(!surface?.editable||!active||!surface.layers.has(group.requiredLayer)){setExpanded(null);return;}
            const input=e.currentTarget.elements.namedItem(field.key);
            let value:number | boolean | string;
            if(field.kind==='select'){
              if(!(input instanceof HTMLSelectElement)||!field.options.some(o=>o.value===input.value))return;
              value=input.value;
            }else{
              if(!(input instanceof HTMLInputElement)||!input.checkValidity())return;
              value=field.kind==='boolean'?input.checked:input.valueAsNumber;
              if(field.kind==='number'&&(!Number.isFinite(value)||Number(value)<field.min||Number(value)>field.max))return;
            }
            if(value!==surface.params[field.key])onCommit(field.key,value,field.label);
            setExpanded(null);trigger.current?.focus();
          }}>
          <label style={{gridColumn:'1 / -1'}} htmlFor={prefix+field.key}>{field.label}{field.kind==='number'&&field.unit?' ('+field.unit+')':''}</label>
          {field.kind==='select'?<select id={prefix+field.key} data-testid={'direct-scalar-value-'+field.key} name={field.key}
            defaultValue={String(params[field.key])} style={{width:'100%',minWidth:0,background:'var(--pf-canvas-bg)',color:'var(--pf-text)'}}>
            {field.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
          </select>:field.kind==='boolean'?<input id={prefix+field.key} data-testid={'direct-scalar-value-'+field.key} name={field.key}
            type="checkbox" defaultChecked={params[field.key]===true} style={{justifySelf:'start',width:19,height:19}}/>:
          <input id={prefix+field.key} data-testid={'direct-scalar-value-'+field.key} name={field.key} type="number" required min={field.min} max={field.max} step={field.step}
            defaultValue={Number(params[field.key])} style={{width:'100%',minWidth:0,border:'1px solid var(--pf-border)',padding:'2px 4px',background:'var(--pf-canvas-bg)',color:'var(--pf-text)'}}/>}
          <button type="submit" style={{border:'1px solid var(--pf-border)',borderRadius:4,padding:'1px 6px'}}>应用</button>
        </form>)}
      </div>)}
    </div>)}
  </div>;
}
