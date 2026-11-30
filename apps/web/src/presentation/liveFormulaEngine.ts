import katex from 'katex';
import type { AnyParamFieldSpec, LiveFormulaSpec, LiveFormulaVarBinding } from '@physforge/sim-sdk';

export function renderInteractiveLatex(latex: string): string {
  return katex.renderToString(latex, {
    throwOnError: false, displayMode: true, strict: 'ignore',
    trust: (context) => context.command === '\\htmlClass' || context.command === '\\htmlData'
  });
}

export type GearLabel = '1×' | '0.25×' | '0.1×';
export interface ScrubVisualState {
  active: boolean;
  binding: LiveFormulaVarBinding | null;
  value: number;
  gearLabel: GearLabel;
  anchorX: number;
  anchorY: number;
}

export function getScrubGear(verticalDistance: number, shift = false): { factor: number; label: GearLabel } {
  const distance = Math.abs(verticalDistance);
  if (shift || distance > 110) return { factor: 0.1, label: '0.1×' };
  if (distance > 55) return { factor: 0.25, label: '0.25×' };
  return { factor: 1, label: '1×' };
}

export function clampAndQuantize(raw: number, min: number, max: number, step: number): number {
  if (![raw, min, max].every(Number.isFinite) || min > max) throw new RangeError('Invalid live formula range or value');
  const clamped = Math.max(min, Math.min(max, raw));
  if (!Number.isFinite(step) || step <= 0) return clamped;
  // Significant digits, not -log10(step): 0.25/2.5 and tiny SI values must stay on their grids.
  const grid = (clamped - min) / step;
  // An exact half-step can arrive a few ulps below its mathematical value
  // after pointer increments. Normalize only roundoff-sized half-step ties;
  // keep genuine sub-half-step values below the boundary.
  const half = Math.floor(grid) + 0.5;
  const tolerance = Math.min(1e-9, 8 * Number.EPSILON * Math.max(1, Math.abs(grid)));
  const stableGrid = Math.abs(grid - half) <= tolerance ? half : grid;
  const snapped = min + Math.round(stableGrid) * step;
  return Math.max(min, Math.min(max, Number(snapped.toPrecision(15))));
}

/** Preserve scientific magnitudes in the HUD rather than displaying nonzero SI values as 0.00. */
export function formatLiveFormulaValue(value: number, precision = 3): string {
  if (!Number.isFinite(value)) return '—';
  const digits = Math.min(12, Math.max(0, Math.trunc(precision)));
  const magnitude = Math.abs(value);
  return magnitude !== 0 && (magnitude < Math.pow(10, -digits) || magnitude >= 1e7)
    ? value.toExponential(Math.max(2, digits))
    : value.toFixed(digits);
}

/** Use the current classroom slider domain for the next gesture, while
 * the declaration retains the full canonical engine domain. */
export function resolveLiveFormulaBinding(binding: LiveFormulaVarBinding, fields?: readonly AnyParamFieldSpec[]): LiveFormulaVarBinding {
  const field=fields?.find(item=>item.key===binding.paramKey);
  if(field?.kind!=='number')return binding;
  const precision=Math.min(12,Math.max(binding.precision??3,Math.ceil(-Math.log10(field.step))));
  return {...binding,min:field.min,max:field.max,step:field.step,precision};
}

export interface FormulaScrubberHooks {
  resolveBinding?: (binding: LiveFormulaVarBinding) => LiveFormulaVarBinding;
  getParamValue: (key: string) => number;
  getDefaultValue: (key: string) => number;
  onParamChange: (key: string, value: number) => void;
  onVisualUpdate: (state: ScrubVisualState) => void;
  onBegin?: (key: string) => void;
  onEnd?: (key: string) => void;
}

/** Delegated pointer capture; never renders KaTeX or replaces token nodes. */
export function attachFormulaScrubber(container: HTMLElement, spec: LiveFormulaSpec, hooks: FormulaScrubberHooks): () => void {
  const bindings = new Map(spec.bindings.map((binding) => [binding.tokenKey, binding]));
  let active: { pointerId: number; binding: LiveFormulaVarBinding; element: HTMLElement; startX: number; startY: number; lastX: number; accum: number; emitted: number; moved: boolean; pointerType: string } | null = null;
  let raf = 0;
  let lastEmitAt = -Infinity;
  let pending: { key: string; value: number } | null = null;
  // Native double-click can be synthesized for adjacent touch targets. Only
  // consecutive completed, stationary gestures on the very same token qualify.
  let lastTap: { element: HTMLElement; pointerType: string } | null = null;
  let resetEligible: HTMLElement | null = null;
  const clearTaps = () => { lastTap = null; resetEligible = null; };
  const onOtherPointerDown = (event: PointerEvent) => {
    if (!(event.target instanceof Node) || !container.contains(event.target)) clearTaps();
  };

  const findToken = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return null;
    const wrapper = target.closest<HTMLElement>('.pf-live-var');
    const token = target.closest<HTMLElement>('[data-param]') ?? wrapper?.querySelector<HTMLElement>('[data-param]');
    if (!token || !container.contains(token)) return null;
    const binding = bindings.get(token.dataset.param ?? '');
    return binding ? { element: wrapper && container.contains(wrapper) ? wrapper : token, binding:hooks.resolveBinding?.(binding)??binding } : null;
  };
  const flush = (now: number) => {
    if (!pending) return;
    const { key, value } = pending;
    pending = null;
    lastEmitAt = now;
    if (active) active.emitted = value;
    hooks.onParamChange(key, value);
  };
  const onFrame = (now: number) => {
    raf = 0;
    if (!pending) return;
    if (now - lastEmitAt >= 1000 / 15) flush(now);
    else raf = requestAnimationFrame(onFrame);
  };
  const schedule = (key: string, value: number) => {
    pending = active?.emitted === value ? null : { key, value };
    if (pending && !raf) raf = requestAnimationFrame(onFrame);
  };
  const show = (binding: LiveFormulaVarBinding, element: HTMLElement, value: number, gearLabel: GearLabel) => {
    const rect = element.getBoundingClientRect();
    hooks.onVisualUpdate({ active: true, binding, value, gearLabel, anchorX: rect.left + rect.width / 2, anchorY: rect.top });
  };
  const hide = () => hooks.onVisualUpdate({ active: false, binding: null, value: 0, gearLabel: '1×', anchorX: 0, anchorY: 0 });

  const onPointerDown = (event: PointerEvent) => {
    if (active || event.isPrimary === false || event.button !== 0) return;
    resetEligible = null;
    const token = findToken(event.target);
    if (!token) { clearTaps(); return; }
    const { binding, element } = token;
    if (lastTap?.element !== element || lastTap.pointerType !== event.pointerType) lastTap = null;
    const value = hooks.getParamValue(binding.paramKey);
    if (!Number.isFinite(value) || !Number.isFinite(binding.min) || !Number.isFinite(binding.max) || binding.min > binding.max) return;
    event.preventDefault();
    event.stopPropagation();
    try { element.setPointerCapture(event.pointerId); } catch { clearTaps(); return; }
    active = { pointerId: event.pointerId, binding, element, startX: event.clientX, startY: event.clientY, lastX: event.clientX, accum: value, emitted: value, moved: false, pointerType: event.pointerType };
    lastEmitAt = -Infinity;
    element.classList.add('pf-live-var--dragging');
    hooks.onBegin?.(binding.paramKey);
    show(binding, element, value, '1×');
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    const { binding, element } = active;
    const dx = event.clientX - active.lastX;
    active.lastX = event.clientX;
    if (dx !== 0 || Math.abs(event.clientY - active.startY) > 3) active.moved = true;
    const gear = getScrubGear(event.clientY - active.startY, event.shiftKey);
    const sensitivity = binding.sensitivity ?? (binding.max - binding.min) / 240;
    active.accum = Math.max(binding.min, Math.min(binding.max, active.accum + dx * sensitivity * gear.factor));
    const value = clampAndQuantize(active.accum, binding.min, binding.max, binding.step);
    if (dx !== 0) schedule(binding.paramKey, value);
    show(binding, element, value, gear.label);
  };
  const end = (pointerId: number, commitPending = true) => {
    if (!active || active.pointerId !== pointerId) return;
    const { element, binding } = active;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (commitPending) flush(performance.now()); // Preserve final pointer-up input.
    else pending = null; // Unmount/mode switch must not mutate a now-hidden experiment.
    active = null;
    if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
    element.classList.remove('pf-live-var--dragging');
    hooks.onEnd?.(binding.paramKey);
    hide();
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (!active || active.pointerId !== event.pointerId) return;
    const { element, pointerType, moved, startX, startY } = active;
    const tap = event.type === 'pointerup' && !moved &&
      Math.hypot(event.clientX - startX, event.clientY - startY) <= 3;
    if (tap) {
      resetEligible = lastTap?.element === element && lastTap.pointerType === pointerType ? element : null;
      lastTap = { element, pointerType };
    } else clearTaps();
    end(event.pointerId);
  };
  const onDoubleClick = (event: MouseEvent) => {
    const token = findToken(event.target);
    const eligible = resetEligible;
    clearTaps();
    if (!token || token.element !== eligible || active) return;
    event.preventDefault();
    const value = hooks.getDefaultValue(token.binding.paramKey);
    if (Number.isFinite(value)) hooks.onParamChange(token.binding.paramKey, value);
  };

  container.ownerDocument.addEventListener('pointerdown', onOtherPointerDown, true);
  container.addEventListener('pointerdown', onPointerDown);
  container.addEventListener('pointermove', onPointerMove);
  container.addEventListener('pointerup', onPointerEnd);
  container.addEventListener('pointercancel', onPointerEnd);
  container.addEventListener('lostpointercapture', onPointerEnd);
  container.addEventListener('dblclick', onDoubleClick);
  return () => {
    if (active) end(active.pointerId, false);
    if (raf) cancelAnimationFrame(raf);
    pending = null;
    clearTaps();
    container.ownerDocument.removeEventListener('pointerdown', onOtherPointerDown, true);
    container.removeEventListener('pointerdown', onPointerDown);
    container.removeEventListener('pointermove', onPointerMove);
    container.removeEventListener('pointerup', onPointerEnd);
    container.removeEventListener('pointercancel', onPointerEnd);
    container.removeEventListener('lostpointercapture', onPointerEnd);
    container.removeEventListener('dblclick', onDoubleClick);
  };
}
