import { compactPicker } from '../store/lessonLabels.js';
import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { WidgetControls, useWidgetTransform } from './WidgetControls.js';
import { classroomCompressionStep } from '../../../../simulations/mech-spring-separation/classroomCompression.js';
import { mToMm } from '@physforge/physics-core';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import type { ParamRecord } from '@physforge/sim-sdk';
import { resolveParamControl } from '@physforge/sim-sdk';
import type { TelemetrySummary } from '../store/useClassroomStore.js';
import { B4_CLASSROOM_HAN_FAMILY, B4_CLASSROOM_HAN_MODEL } from '../stage/b4ClassroomHan.js';
import { KatexFormulaCard } from './KatexFormulaCard.js';
import { EnergyBarChart } from './EnergyBarChart.js';

const MechanicsReadouts = React.lazy(()=>import('./MechanicsReadouts.js'));
const FieldReadouts=React.lazy(()=>import('./FieldReadouts.js'));
const fieldInstruments=new Set(["thermo-cycles-kinetic-md","thermo-piston-gas-laws","optics-wave-interference","em-transformer-grid","wave-2d-ripple-fdtd","wave-vibration-coupling"]);

const measuredMechanics=new Set(["mech-dynamic-equilibrium","mech-kinematics-chase","mech-block-conveyor","mech-vertical-circular","mech-conical-turntable","mech-spring-separation"]);

interface RightControlPanelProps {
  plugin: AnySimulationPlugin;
  activePresetId: string | null;
  params: ParamRecord;
  activeLayers: readonly string[];
  telemetry: TelemetrySummary;
  onApplyPreset: (presetId: string) => void;
  onUpdateParam: (key: string, value: number | boolean | string) => void;
  onToggleLayer: (layerId: string) => void;
  onTriggerAction?: (actionId: string) => void;
  onClose: () => void;
}

const CONTEXT_CORE_KEYS: Readonly<Record<string, readonly string[]>> = {
  'builder-optics-ray': ['incidentAngleDeg', 'n1', 'n2', 'objectDistanceM'],
  'optics-ray-studio': ['incidentAngleDeg', 'n1', 'n2', 'objectDistanceM'],
  'builder-circuit-mna': ['emf', 'sliderR', 'internalR'],
  'circuit-dc-capacitor-mna': ['emf', 'sliderR', 'internalR'],
  'em-3d-magnetic-fields': ['currentI', 'radiusR', 'solenoidTurns'],
  'mech-kinematics-chase':['xB0','vA0','aA']
};

// Keep the wide inspector's legacy copy and match its existing index.css breakpoint.
const WIDE_WORKBENCH_INSPECTOR = '(min-width: 1600px) and (min-height: 850px)';
const legacyPresetSnapshot = () => false;

// All compact Han glyphs already belong to the authored B4 web font subset.
// Leave unknown IDs on the original option path rather than guessing.
const B4_COMPACT_PRESET_LABELS: ReadonlyMap<string, string> = new Map([
  ['elastic-equal-mass', '等质量弹性碰撞'],
  ['inelastic-collision', '完全非弹性碰撞'],
  ['incline-slide-impact', '斜面滑块撞击'],
  ['newtons-cradle-chain', '多球连锁动量传递'],
  ['atwood-udwadia-analytical', '阿特伍德机张力'],
  ['ideal-spring-oscillator', '理想弹簧振子'],
]);

export const RightControlPanel: React.FC<RightControlPanelProps> = ({
  plugin,
  activePresetId,
  params,
  activeLayers,
  telemetry,
  onApplyPreset,
  onUpdateParam,
  onToggleLayer,
  onTriggerAction,
  onClose
}) => {
  const [showLiveSubstituted, setShowLiveSubstituted] = useState(false);
  const presetInspector = useMemo(() => {
    const query = plugin.meta.id === B4_CLASSROOM_HAN_MODEL &&
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(WIDE_WORKBENCH_INSPECTOR) : undefined;
    return {
      getSnapshot: () => query?.matches === false,
      subscribe: (changed: () => void) => {
        query?.addEventListener?.('change', changed);
        return () => query?.removeEventListener?.('change', changed);
      },
    };
  }, [plugin.meta.id]);
  const compactB4Picker = useSyncExternalStore(presetInspector.subscribe, presetInspector.getSnapshot, legacyPresetSnapshot);
  const activePreset = activePresetId ? plugin.presets.find((preset) => preset.id === activePresetId) : undefined;
  const fullB4PresetName = compactB4Picker && activePreset && B4_COMPACT_PRESET_LABELS.has(activePreset.id)
    ? activePreset.name : undefined;
  const x01 = plugin.meta.id==='exp-mechanics-error-lab';
  const x01Synthetic = x01&&params.scenario==='synthetic-tape';
  const x01ZeroNoise = x01Synthetic||Number(params.readingNoiseMm)===0;
  const visibleLayers = x01Synthetic?plugin.layers.filter(layer=>layer.id==='tape'):plugin.layers;
  const x01DiffError = telemetry.observables.diffErrorMps2;

  const { coreFields, extraFields } = useMemo(() => {
    const circuit=plugin.meta.id==='builder-circuit-mna'||plugin.meta.id==='circuit-dc-capacitor-mna';
    const x01Legacy=plugin.meta.id==='exp-mechanics-error-lab'&&params.scenario!=='synthetic-tape';
    const induction=plugin.meta.id==='em-induction-double-rod';
    const inductionSingle=params.rodMode==='single';
    const inductionLoad=params.circuitLoad;
    if(!circuit&&!x01Legacy&&!induction&&plugin.getParamFields){
      const fields=plugin.getParamFields(params);
      const isWaveOptics=plugin.meta.id==='optics-wave-interference';
      const maxNumbers=plugin.meta.id==='modern-photoelectric-compton'?3:plugin.meta.id==='thermo-cycles-kinetic-md'?4:plugin.meta.id==='thermo-piston-gas-laws'?5:isWaveOptics?4:3;
      const nonNumbers=isWaveOptics?fields.filter(f=>f.key==='mode'):fields.filter(f=>f.kind!=='number');
      const core=[...nonNumbers,...fields.filter(f=>f.kind==='number').slice(0,maxNumbers)];
      const keys=new Set(core.map(f=>f.key));
      return {coreFields:core,extraFields:fields.filter(f=>!keys.has(f.key))};
    }
    const displayFields=circuit||x01Legacy||induction?(plugin.getParamFields?.(params)??plugin.paramSchema):plugin.paramSchema;
    const inductionPreferred=!induction?undefined:!inductionSingle?['magneticB','resistorR','externalForce']
      :inductionLoad==='battery'?['batteryEmf','magneticB','resistorR']
      :inductionLoad==='capacitor'?['capacitance','magneticB','resistorR']
      :['magneticB','resistorR','v1Initial'];
    const circuitFields:Record<string,string[]>={
      'divider-lamp':['emf','sliderR','internalR','topology'],
      'closed-power':['emf','sliderR','internalR','topology'],
      'series-parallel-dynamic':['emf','sliderR','internalR','r1','r2','topology'],
      'rc-transient':['emf','r1','capacitance','internalR','switchClosed','topology'],
      'rc-bridge-charge':['emf','sliderR','internalR','r1','r2','capacitance','topology'],
      'nonlinear-lamp-diode':['emf','sliderR','internalR','switchClosed','topology']
    };
    const optics=plugin.meta.id==='builder-optics-ray';
    const opticsFields:Record<string,string[]>={
      'tir-interface':['incidentAngleDeg','n1','n2','sceneMode','animateSweep'],
      'parallel-slab':['incidentAngleDeg','n1','slabThickness','sceneMode','animateSweep'],
      'prism-dispersion':['incidentAngleDeg','n1','prismApexDeg','sceneMode','animateSweep'],
      'optical-fiber':['incidentAngleDeg','n1','n2','fiberHalfWidth','sceneMode','animateSweep'],
      'double-slit':['wavelengthNm','slitSeparationMm','screenDistanceM','sceneMode'],
      'thin-lens-imaging':['objectDistanceM','focalLengthM','sceneMode']
    };
    const mechanics=plugin.meta.id==='builder-mechanics-lab';
    const mechanicsFields:Record<string,string[]>={
      'elastic-collision':['restitution','massRatio','gravity','scenario'],
      'incline-slide':['inclineDeg','friction','massRatio','restitution','gravity','scenario'],
      'spring-oscillator':['springK','gravity','scenario'],
      'newtons-cradle':['restitution','gravity','scenario'],
      'atwood-constrained':['massRatio','gravity','scenario']
    };
    const valid=circuit?circuitFields[String(params.topology)]:optics?opticsFields[String(params.sceneMode)]:mechanics?mechanicsFields[String(params.scenario)]:undefined;
    const preferred = valid ?? inductionPreferred ?? (plugin.meta.id === 'modern-photoelectric-compton'
      ? params.mode === 'compton' ? ['xrayWavelengthNm', 'scatterAngleDeg'] : ['wavelengthNm', 'intensityRel', 'anodeVoltageV']
      : CONTEXT_CORE_KEYS[plugin.meta.id]);
    const numericFields = displayFields.filter((field) => field.kind === 'number');
    const core = preferred
      ? preferred.flatMap((key) => {
          const field = displayFields.find((candidate) => candidate.key === key);
          return field?.kind === 'number' ? [field] : [];
        }).slice(0, 3)
      : numericFields.slice(0, 3);
    const coreKeys = new Set(core.map((field) => field.key));
    return {
      coreFields: core,
      extraFields: displayFields.filter((field) => !coreKeys.has(field.key) && (!valid||valid.includes(field.key)))
    };
  }, [plugin, params.rodMode, params.circuitLoad, params.mode, params.driveMode, params.topology, params.sceneMode, params.scenario, params.template,params.radiusM,params.anchorHeightM,params.systemMode,params.trackMode,params.switchMode,params.switchClosed,params.oilDropEnabled,params.geometryType,params.slitCountN,params.cathodeMetal,params.freezeRefEnabled,params.internalR,params.r1,params.capacitance,params.slitWidthMicron,params.gratingPitchMicron,params.emfVolts]);

  const renderField = (field: (typeof plugin.paramSchema)[number]) => {
    const value = params[field.key] ?? field.defaultValue;
    if (field.kind === 'number') {
      const numberValue = typeof value === 'number' ? value : field.defaultValue;
      const min = field.min ?? 0;
      const max = field.max ?? 100;
      const progress = max > min ? Math.max(0, Math.min(100, ((numberValue - min) / (max - min)) * 100)) : 0;
      const effectiveStep = classroomCompressionStep(plugin.meta.id==='mech-spring-separation',field.key,params,numberValue,field.step);
      const showHallThicknessMm = plugin.meta.id === 'stse-em-devices-suite' &&
        params.device === 'hall-sensor' && field.key === 'hallThicknessM';
      const control = resolveParamControl(field, params, numberValue, {
        stepOverride: effectiveStep,
        ...(showHallThicknessMm ? { transform: mToMm, displayUnit: 'mm', fixedDecimals: 2 } : {}),
      });
      const interfaceIndex=plugin.meta.id==='builder-optics-ray'&&params.sceneMode==='tir-interface'&&
        (field.key==='n1' || field.key==='n2');
      const shortLabel = interfaceIndex ? (field.key==='n1'?'折射率 n₁':'折射率 n₂') :
        plugin.meta.id==='builder-circuit-mna' && params.topology==='divider-lamp' && field.key==='sliderR' ? '滑片下段 Rₚ' : control.label.replace(/（[^）]*）/g, '');
      return (
        <div key={field.key} className="space-y-0.5">
          <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium">
            <label htmlFor={`param-${field.key}`} title={control.label} className="min-w-0 truncate text-slate-300">{shortLabel}</label>
            <span data-testid={`param-value-${field.key}`} className="shrink-0 font-mono tabular-nums text-slate-100">
              {control.formattedValue}
            </span>
          </div>
          <input
            id={`param-${field.key}`}
            type="range"
            data-testid={`param-slider-${field.key}`}
            min={control.min}
            max={control.max}
            step={control.step}
            value={control.value}
            onChange={(event) => onUpdateParam(field.key, Number(event.target.value))}
            className="pf-slider pf-touch-target"
            style={{ '--pf-progress': `${progress}%` } as React.CSSProperties}
          />
          {control.criticalStatus && (
            <div
              data-testid={`param-critical-${field.key}`}
              data-critical-kind={control.criticalStatus.kind}
              className="flex flex-wrap items-center justify-between gap-1 text-[10px] leading-tight"
              style={{
                color:
                  control.criticalStatus.kind === 'exact'
                    ? '#4ade80'
                    : control.criticalStatus.kind === 'near-below'
                      ? '#fb7185'
                      : '#fbbf24',
              }}
            >
              <span>{control.criticalStatus.badge}</span>
              <span className="font-mono tabular-nums opacity-90">{control.criticalStatus.deltaText}</span>
            </div>
          )}
          {control.exactActions && control.exactActions.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {control.exactActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  data-testid={`btn-exact-${field.key}-${act.id}`}
                  title={act.description}
                  onClick={() => onUpdateParam(field.key, act.value)}
                  className="rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }
    if (field.kind === 'boolean') {
      const checked = typeof value === 'boolean' ? value : field.defaultValue;
      return (
        <label key={field.key} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/35 px-2.5 py-1.5 text-[11px] text-slate-200">
          <span>{plugin.meta.id==='builder-circuit-mna'&&field.key==='switchClosed'?(params.topology==='rc-transient'?'充电初态（取消为放电；重置时间）':'二极管（取消为灯泡）'):field.label}</span>
          <input type="checkbox" checked={checked} onChange={(event) => onUpdateParam(field.key, event.target.checked)} className="h-4 w-4 accent-sky-400" />
        </label>
      );
    }
    const selected = typeof value === 'string' ? value : field.defaultValue;
    if(field.customTextMaxLength!==undefined)return <div key={field.key} className="space-y-1"><label htmlFor={'param-'+field.key} className="block text-[10px] text-slate-400">{field.label}</label><select aria-label="示例方程" value={field.options.some(o=>o.value===selected)?selected:''} onChange={e=>{if(e.target.value)onUpdateParam(field.key,e.target.value);}} className="w-full rounded border px-2 py-1 text-xs" style={{background:'var(--pf-surface-elevated)'}}><option value="">自定义表达式</option>{field.options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><form key={selected} onSubmit={e=>{e.preventDefault();onUpdateParam(field.key,String(new FormData(e.currentTarget).get('expression')??''));}} className="space-y-1"><textarea id={'param-'+field.key} data-testid="ode-expression-input" name="expression" defaultValue={selected} maxLength={field.customTextMaxLength} rows={3} className="w-full rounded border p-2 font-mono text-xs" style={{background:'var(--pf-surface-elevated)'}}/><button type="submit" data-testid="ode-expression-apply" className="w-full rounded bg-sky-500/20 px-2 py-1 text-xs text-sky-300">应用方程并复位</button></form><div className="text-[10px] text-slate-400">显式乘法 *；变量 x,v,t,k,m,g,A,w,gamma；最多256字符，量纲由建模者指定。</div></div>;
    return (
      <div key={field.key} className="pf-parameter-select-row flex items-center gap-2">
        <label htmlFor={`param-${field.key}`} title={field.label} className="max-w-[78px] shrink-0 truncate text-[11px] text-slate-400">{field.label}</label>
        <select id={`param-${field.key}`} value={selected} onChange={(event) => onUpdateParam(field.key, event.target.value)} className="h-7 min-w-0 flex-1 truncate rounded-lg border border-white/10 bg-slate-950/60 px-2 text-xs text-slate-100">
          {field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
    );
  };

  // The long parameter and detailed readout sections remain intact.
  // These two dense panels alone get a compact, mode-specific teaching
  // summary above the fold, sourced from the same telemetry snapshot.
  const isCapacitorPanel = plugin.meta.id === 'em-capacitor-millikan';
  const isWirePanel = plugin.meta.id === 'em-wireframe-rotation';
  const panelRef = useRef<HTMLElement>(null);
  const panelWidget = useWidgetTransform('right-control-panel', 'top right');
  const keyReadouts: readonly (readonly [string, string, string])[] = isCapacitorPanel
    ? params.oilDropEnabled === true
      ? [['dropHeightMm','油滴高度','mm'],['dropVyMmS','有向速度','mm/s'],['dropAcceleration','有向加速度','m/s²'],['fieldEy','有向场强 Eᵧ','V/m']]
      : [['capacitancePF','电容 C','pF'],['chargeNC','有符号电荷 Q','nC'],['voltageV','电压 U','V'],['fieldEy','有向场强 Eᵧ','V/m']]
    : isWirePanel
      ? [['fluxWb','磁通 Φ','Wb'],['emfV','感应电动势','V'],['currentA','有向电流 I','A'],
         params.mode === 'wireframe-gravity-fall' ? ['ampereForceN','有向安培力','N'] : ['emTorqueNm','制动力矩','N·m']]
      : [];
  const revealDetailedReadouts = (button: HTMLButtonElement) => {
    const panel = button.closest('aside');
    const scroller = panel?.querySelector<HTMLElement>('[data-testid="right-control-scroll"]');
    const detail = panel?.querySelector<HTMLElement>(isCapacitorPanel ? '[data-testid="capacitor-readouts"]' : '[data-testid="wire-readouts"]');
    if (scroller && detail) scroller.scrollTo({
      top: scroller.scrollTop + detail.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 8,
      behavior: 'auto'
    });
  };

  const isCircuit = plugin.meta.id === 'builder-circuit-mna' || plugin.meta.id === 'circuit-dc-capacitor-mna';
  const emf = typeof params.emf === 'number' ? params.emf : 12;
  const divider = isCircuit && params.topology==='divider-lamp';
  // A700 is a tone mark, not a subscript C. Use ordinary glyphs even on fallback fonts.
  const circuitReadouts:Record<string,{key:string;label:React.ReactNode;unit:string}[]>={
    'closed-power':[{key:'totalCurrent',label:'干路 I',unit:'A'},{key:'terminalVoltage',label:'路端 U',unit:'V'},{key:'outputPower',label:'负载功率 P',unit:'W'}],
    'series-parallel-dynamic':[{key:'totalCurrent',label:'干路 I',unit:'A'},{key:'branchCurrent1',label:'R₂ 支路 I₂',unit:'A'},{key:'branchCurrent2',label:'Rₚ 支路 Iₚ',unit:'A'}],
    'rc-transient':[{key:'capVoltage',label:<>电容 U<sub>C</sub></>,unit:'V'},{key:'capCurrent',label:<>电容 I<sub>C</sub></>,unit:'A'},{key:'capCharge',label:'电荷 Q',unit:'C'}],
    'rc-bridge-charge':[{key:'capVoltage',label:<>左−右电势差 U<sub>C</sub></>,unit:'V'},{key:'capCurrent',label:<>左→右 I<sub>C</sub></>,unit:'A'},{key:'capCharge',label:'左板电荷 Q',unit:'C'}],
    'nonlinear-lamp-diode':[{key:'totalCurrent',label:'干路 I',unit:'A'},{key:'terminalVoltage',label:'器件电压 U',unit:'V'},{key:'outputPower',label:'器件功率 P',unit:'W'}]
  };
  const isInduction = plugin.meta.id === 'em-induction-double-rod';
  const isOpticalInterface = plugin.meta.id === 'builder-optics-ray' && params.sceneMode === 'tir-interface';
  const energyReadouts = [
    { key: 'kineticEnergy', label: '总动能 Eₖ' },
    { key: 'jouleHeat', label: '累计焦耳热 Q' },
    ...(params.rodMode === 'single' && params.circuitLoad === 'capacitor' ? [{ key: 'capacitorEnergy', label: <>电容储能 E<sub>C</sub></> }] : []),
    ...(params.rodMode === 'single' && params.circuitLoad === 'battery' ? [{ key: 'sourceWork', label: '电源做功 W' }] : [])
  ];
  const kineticEnergy = telemetry.observables.kineticEnergy;
  const dissipatedOrStoredEnergy = telemetry.observables.jouleHeat ?? telemetry.observables.capacitorEnergy;
  const hasEnergyMetrics = (typeof kineticEnergy === 'number' && Number.isFinite(kineticEnergy))
    || (typeof dissipatedOrStoredEnergy === 'number' && Number.isFinite(dissipatedOrStoredEnergy));
  const kineticPct = Math.max(0, Math.min(100, Math.round(((kineticEnergy ?? 0) / 10) * 100)));
  const heatPct = Math.max(0, Math.min(100, Math.round(((dissipatedOrStoredEnergy ?? 0) / 10) * 100)));

  return (
    <aside
      ref={panelRef}
      id="workbench-parameter-panel"
      data-testid="right-control-panel"
      aria-label="实验参数栏"
      className="pf-floating-glass absolute right-3 top-[22px] z-20 flex max-h-[calc(100%-34px)] w-[272px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-white/10 text-slate-100 shadow-2xl"
      style={{ borderColor: 'var(--pf-border)', ...panelWidget.style }}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3" style={{borderColor:'var(--pf-border)',color:'var(--pf-text)'}}>
        <span className="text-xs font-semibold">实验参数</span>
        <button type="button" data-testid="btn-close-parameter-panel" aria-label="收起参数栏" title="收起参数栏，查看完整舞台" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"><X className="h-4 w-4"/></button>
      </div>
      {plugin.meta.id==='thermo-cycles-kinetic-md'&&<div id="pf-thermal-direct-editor-dock" className="pf-direct-editor-dock" aria-label="热学课堂局部参数" />}
      <div data-testid={keyReadouts.length ? "right-control-scroll" : undefined} className="pf-parameter-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/45 px-2.5 py-1.5">
          <label htmlFor="preset-select" className="shrink-0 text-[11px] font-medium text-slate-400">预设</label>
          <select
            id="preset-select"
            data-testid="preset-select" title={activePreset?.name}
            aria-label="课堂预设"
            aria-describedby={fullB4PresetName ? 'b4-preset-full-name' : undefined}
            value={activePresetId ?? ''}
            onChange={(event) => onApplyPreset(event.target.value)}
            className="min-w-0 flex-1 truncate bg-transparent text-xs font-medium text-slate-100 outline-none cursor-pointer"
          >
            {!activePresetId && <option value="" className="bg-slate-900">自定义参数</option>}
            {plugin.presets.map((preset, index) => {
              const shortLabel = compactPicker.get(preset.id) ?? (compactB4Picker ? B4_COMPACT_PRESET_LABELS.get(preset.id) : undefined);
              const label = shortLabel ? `${preset.name.match(/^([0-9]+)\s*[.、]/)?.[1] ?? index + 1}. ${shortLabel}`
                : /^[0-9]+\s*[.、]/.test(preset.name) ? preset.name : `${index + 1}. ${preset.name}`;
              return (
                <option title={preset.name} key={preset.id} value={preset.id} data-testid={`preset-btn-${preset.id}`} className="bg-slate-900 text-slate-100">
                  {label}
                </option>
              );
            })}
          </select>
          {activePresetId && <span data-testid="active-preset-description" className="sr-only">{activePreset?.description}</span>}
        </div>
        {fullB4PresetName && (
          <details data-testid="b4-preset-full-detail" className="rounded-lg border px-2.5 text-sm"
            style={{borderColor: 'var(--pf-border)', color: 'var(--pf-text)',
              fontFamily: `"${B4_CLASSROOM_HAN_FAMILY}", system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`}}>
            <summary className="cursor-pointer rounded py-1 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400">完整预设</summary>
            <p id="b4-preset-full-name" data-testid="b4-preset-full-name" className="mt-1 pb-1.5 leading-relaxed [overflow-wrap:anywhere]">
              {fullB4PresetName}
            </p>
          </details>
        )}

        {keyReadouts.length > 0 && (
          <section data-testid="panel-key-readouts" data-sample-time={telemetry.t}
            className="space-y-1.5 rounded-xl border px-2.5 py-2" style={{borderColor:'var(--pf-border)',color:'var(--pf-text)'}}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold">核心读数</span>
              <button type="button" data-testid="btn-panel-detail-readouts" aria-label="查看下方完整实验读数"
                className="rounded px-1.5 py-1 text-[10px] font-medium text-sky-400 hover:bg-sky-500/10 focus-visible:outline focus-visible:outline-2"
                onClick={event => revealDetailedReadouts(event.currentTarget)}>完整读数 ↓</button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {keyReadouts.map(([key,label,unit]) => {
                const v = telemetry.observables[key];
                return <div key={key} className="min-w-0 rounded-lg border px-1.5 py-1" style={{borderColor:'var(--pf-border)'}}>
                  <div className="text-[10px]" style={{color:'var(--pf-text-muted)'}}>{label}</div>
                  <div data-testid={'panel-key-'+key} className="break-words text-xs font-medium tabular-nums">
                    {typeof v === 'number' && Number.isFinite(v) ? v.toFixed(isCapacitorPanel ? 3 : 4)+' '+unit : '—'}
                  </div>
                </div>;
              })}
            </div>
          </section>
        )}

        <section className="pf-parameter-core space-y-1.5">{coreFields.map(renderField)}</section>

        <section data-testid="formula-card" className="relative rounded-xl border border-white/10 bg-slate-950/75 px-3 pb-3 pt-7 shadow-inner">
          <button
            type="button"
            data-testid="btn-toggle-formula-values"
            aria-label={showLiveSubstituted ? '隐藏代入数值' : '显示代入数值'}
            aria-pressed={showLiveSubstituted}
            onClick={() => setShowLiveSubstituted((shown) => !shown)}
            title={showLiveSubstituted ? '切换纯符号公式' : '显示实时代入数值'}
            className="absolute right-2 top-1.5 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-white/10 hover:text-sky-300 cursor-pointer"
          >
            {showLiveSubstituted ? '仅符号' : '显示数值'}
          </button>
          {plugin.meta.id==='builder-custom-ode-lab' && telemetry.formulaItems[0] && <div data-testid="ode-equation-caption" className="mb-2 break-all text-xs" style={{color:telemetry.observables.solverValid===0?'#fb7185':'var(--pf-text-muted)'}}>{telemetry.formulaItems[0].label}</div>}
          <KatexFormulaCard items={telemetry.formulaItems} compact compactReflow showSubstituted={showLiveSubstituted} />
        </section>

        {isCircuit ? (
          <div className="space-y-1">
            {divider && <section data-testid="b2-divider-readouts" className="grid grid-cols-2 gap-x-2 gap-y-0.5" style={{color:'var(--pf-text-muted)'}}>
              {([{key:'sourceTerminalVoltage',label:'路端 Uₛ',unit:'V'},{key:'lampVoltage',label:'灯泡 Uₗ',unit:'V'},{key:'lampCurrent',label:'灯泡 Iₗ',unit:'A'},{key:'outputPower',label:'功率 Pₗ',unit:'W'}] as const).map(({key,label,unit})=>{
                const value=telemetry.observables[key];
                return <div key={key} className="flex min-w-0 items-baseline justify-between gap-1 text-[11px]"><span className="truncate">{label}</span><span data-testid={'b2-'+key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof value==='number'&&Number.isFinite(value)?value.toFixed(3)+' '+unit:'—'}</span></div>;
              })}
            </section>}
            {!divider&&<section data-testid="b2-topology-readouts" data-sample-time={telemetry.t} className="space-y-1" style={{color:'var(--pf-text-muted)'}}>
              {telemetry.observables.solutionDefined===0&&<div data-testid="b2-invalid" className="text-xs text-rose-400">{params.topology==='nonlinear-lamp-diode'?'超出模型适用范围':emf===0?'理想零阻回路：电流不唯一':'理想短路：无有限解'}</div>}
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
              {(circuitReadouts[String(params.topology)]??[]).map(({key,label,unit})=>{const value=telemetry.observables[key];return <div key={key} className="flex min-w-0 items-baseline justify-between gap-1 text-[11px]"><span className="truncate">{label}</span><span data-testid={'b2-'+key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{telemetry.observables.solutionDefined!==0&&typeof value==='number'&&Number.isFinite(value)?((Number(params.capacitance)<.01||Number(params.r1)>20||Number(params.internalR)>5)&&key==='capCurrent'?(value*1000).toPrecision(4)+' mA':(Number(params.capacitance)<.01||Number(params.r1)>20||Number(params.internalR)>5)&&key==='capCharge'?(value*1e6).toPrecision(4)+' µC':value.toFixed(3)+' '+unit):'—'}</span></div>;})}
              </div>
            </section>}
            <div className="flex justify-between font-mono text-[10px]" style={{color:'var(--pf-text-muted)'}}><span>0V</span><span>电势分布</span><span>{emf.toFixed(0)}V</span></div>
            <div data-testid="b2-inspector-potential" data-divider-palette={divider?(emf===0?'zero':'range'):undefined} className="h-1.5 w-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-rose-400 shadow-[0_0_8px_rgba(56,189,248,0.4)]" />
          </div>
        ) : isInduction ? (
          <section data-testid="e04-energy-readouts" className="pf-energy-readouts space-y-2 pt-1">
            {energyReadouts.map(({key,label}) => {
              const value = telemetry.observables[key];
              return <div key={key} className="flex justify-between gap-2 text-xs">
                <span>{label}</span>
                <span data-testid={`e04-energy-${key}`} className="tabular-nums font-medium">{typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(3)} J` : '—'}</span>
              </div>;
            })}
          </section>
        ) : isOpticalInterface ? (
          <section data-testid="b3-interface-power" className="space-y-2 pt-0.5" style={{color:'var(--pf-text-muted)'}}>
            <div className="text-[11px]">非偏振光 · 界面功率分配</div>
            {([{key:'interfaceReflectance',label:'反射率 R',color:'#e8ba76'},{key:'interfaceTransmittance',label:'透射率 T',color:'#38bdf8'}] as const).map(({key,label,color})=>{
              const value=telemetry.observables[key],valid=typeof value==='number'&&Number.isFinite(value);
              const percent=valid?Math.max(0,Math.min(100,value*100)):0;
              return <div key={key}>
                <div className="mb-1 flex justify-between text-xs"><span title={label} aria-label={label}>{key==='interfaceReflectance'?'反射':'透射'}</span><span data-testid={key==='interfaceReflectance'?'b3-interface-R':'b3-interface-T'} className="tabular-nums" style={{color:'var(--pf-text)'}}>{valid?percent.toFixed(1)+'%':'—'}</span></div>
                <div className="h-1.5 w-full overflow-hidden rounded-full" style={{background:'var(--pf-border)'}}><div className="h-full rounded-full" style={{width:percent+'%',background:color}}/></div>
              </div>;
            })}
          </section>
        ) : plugin.meta.id==='builder-optics-ray' ? (
          <section data-testid="b3-mode-readouts" className="space-y-1.5" style={{color:'var(--pf-text-muted)'}}>
            {(params.sceneMode==='parallel-slab'?[['refractedAngleDeg','折射角','°'],['lateralShift','侧移量','m']]:
              params.sceneMode==='prism-dispersion'?[['prismDeviationDeg','黄光偏向角','°']]:
              params.sceneMode==='optical-fiber'?[['fiberAcceptanceDeg','空气接受半角','°']]:
              params.sceneMode==='double-slit'?[['fringeSpacingMm','条纹间距','mm']]:
              [['imageDistanceM','像距','m'],['magnification','倍率','']]).map(([key,label,unit])=>{
                const value=telemetry.observables[key!];
                return <div key={key} className="flex justify-between gap-2 text-xs"><span>{label}</span><span data-testid={'b3-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof value==='number'&&Number.isFinite(value)?value.toFixed(3)+' '+unit:'—'}</span></div>;
              })}
            {params.sceneMode==='thin-lens-imaging'&&telemetry.observables.imageAtInfinity===1&&<div data-testid="b3-focus-infinity" className="text-xs">物在焦平面 · 无有限像</div>}
            {params.sceneMode==='optical-fiber'&&Number(params.n1)<=Number(params.n2)&&<div className="text-xs">无全反射导光条件</div>}
          </section>
        ) : measuredMechanics.has(plugin.meta.id) ? (
          <React.Suspense fallback={<div role="status" aria-busy="true" className="text-xs">正在载入力学读数…</div>}>
            <MechanicsReadouts modelId={plugin.meta.id} params={params} telemetry={telemetry} />
          </React.Suspense>
        ) : plugin.meta.id==='mech-collision-recoil' ? (
          <section data-testid="collision-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='boat-recoil'?(telemetry.observables.phase===2?'到达右端 · 平滑静止':'人船 · 内部驱动'):params.mode==='bullet-block'?(['入靶前','穿行 · 恒定内力','共速 · 阻力停止','穿出 · 阻力停止'][telemetry.observables.phase??0]??'—'):(telemetry.observables.collided===1?'冲量后 · 自由运动':'碰撞前 / 未命中')}</div>{([...[ ['px','总动量 pₓ','kg·m/s'],['py','总动量 pᵧ','kg·m/s'],['xCm','质心 x','m'],['yCm','质心 y','m'],['ek','总动能 K','J'] ],...(params.mode==='boat-recoil'?[ ['relativePosition','人相对船位置','m'],['relativeSpeed','相对速度','m/s'],['vx1','人的地面速度','m/s'],['vx2','船的地面速度','m/s'],['walkDuration','行走总时长','s'] ]:params.mode==='bullet-block'?[ ['relativeSpeed','沿 x 相对速度','m/s'],['penetrationDist','实际穿行深度','m'],['heatLostJ','内能损耗 Q','J'],['entryTime','入靶时刻','s'],['phaseEndTime','结束时刻','s'] ]:[ ['vx1','v₁ₓ','m/s'],['vy1','v₁ᵧ','m/s'],['vx2','v₂ₓ','m/s'],['vy2','v₂ᵧ','m/s'],['heatLostJ','内能损耗 Q','J'],['impactTime','碰撞时刻','s'],['normalImpulse','法向冲量 Jₙ','N·s'],['gap','实际球间隙','m'] ])] as readonly (readonly string[])[]).filter(([key])=>key!==undefined&&typeof telemetry.observables[key]==='number').map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'collision-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='boat-recoil'?'水平质心固定；机械动能由内部驱动改变，不作守恒报告。':params.mode==='bullet-block'?'理想质点，标记半径不参与接触；Q=f d。':'真实瞄准距与球半径；擦边无法向冲量；动量矢量采用地面系。'}</div></section>
        ) : plugin.meta.id==='modern-photoelectric-compton' ? (
          <section data-testid="f03-readouts" className="space-y-0.5 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <details className="group">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
      <span data-testid="f03-status" className="min-w-0 truncate font-semibold">{params.mode==='compton'?telemetry.observables.recoilAngleDefined===0?'正向散射 · 无反冲':'静止自由电子 · 相对论解析':telemetry.observables.thresholdPassed===0?'未超过阈频 · 无光电子':params.intensityRel===0?'无入射光 · 无光电流':telemetry.observables.currentMa===0?'有逸出 · 未收集':'有逸出 · 有收集电流'}</span>
      <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">详细 ▾</span>
    </summary>
    <p className="pt-0.5 text-[10px] leading-snug">{params.mode==='compton'?'能量、动量为解析单次散射结果，不含束缚电子、截面或散射概率；箭长按共同动量标尺。':'I–U 为经验响应；虚线为同材料参考，强度只改变固定频率的电流尺度；无光时不测得遏止电压。装置电子符号为示意。'}</p>
    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-0.5">
    {((params.mode==='compton'?[['incidentWavelengthNm','入射 λ','nm'],['scatteredWavelengthNm','散射 λ′','nm'],['deltaLambdaPm','Δλ','pm'],['incidentEnergyKev','E₀','keV'],['scatteredEnergyKev','E′','keV'],['electronKineticKev','Kₑ','keV'],['recoilAngleDeg','反冲 φ','°'],['pElectron','|pₑ|','kg·m/s'],['pElectronX','pₓ','kg·m/s'],['pElectronY','pᵧ','kg·m/s'],['momentumResidualRel','动量残差',''],['massShellResidualRel','质壳残差','']]:[['photonEnergyEv','hν','eV'],['workFunctionEv','W₀','eV'],['cutoffFreqHz','ν₀','Hz'],['cutoffWavelengthNm','λ₀','nm'],['maxKineticEv','Eₖₘ','eV'],['anodeVoltageV','U_AK','V'],['stoppingVoltageV','U_c','V'],['currentMa','I','mA'],['saturationCurrentMa','Iₛ','mA']]) as readonly (readonly string[])[]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex min-w-0 items-baseline justify-between gap-1 text-[11px]"><span className="truncate">{label}</span><span data-testid={'f03-'+key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(key==='cutoffFreqHz'||key==='pElectron'||key==='pElectronX'||key==='pElectronY'||key?.endsWith('ResidualRel')?v.toExponential(2):v.toFixed(3))+(unit?' '+unit:''):key==='recoilAngleDeg'?'未定义':key==='stoppingVoltageV'?'未测得':'不适用'}</span></div>;})}
    </div>
  </details>
</section>
        ) : fieldInstruments.has(plugin.meta.id) ? (
          <React.Suspense fallback={<div role="status">正在载入课堂读数…</div>}>
            <FieldReadouts modelId={plugin.meta.id} params={params} telemetry={telemetry} />
          </React.Suspense>
        ) : plugin.meta.id==='em-3d-magnetic-fields' ? (
          <section data-testid="magnetic-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div className="font-semibold" data-testid="magnetic-status">{telemetry.observables.domainHalted===1?'理想丝线奇异域 · 已暂停':params.geometryType==='uniform-helix'?'匀强场 · 有向轨迹':'有限稳恒电流 · 试探粒子'}</div>
  <div className="flex justify-between gap-2"><span>实际荷质比 q/m</span><span data-testid="magnetic-qm" style={{color:'var(--pf-text)'}}>{(Number(params.qOverM)*(params.geometryType==='uniform-helix'?1:1e6)).toExponential(2)} C/kg</span></div>
  {([['x','x 坐标','m'],['y','y 坐标','m'],['z','z 坐标','m'],['vx','有向 vx','m/s'],['vy','有向 vy','m/s'],['vz','有向 vz','m/s'],['bMagT','磁感应强度 |B|','T'],['bMagMicroT','磁感应强度 |B|','μT'],['ke','比动能','J/kg'],['vDotF','磁力比功率','W/kg']] as const).filter(([k])=>k==='bMagT'?params.geometryType==='uniform-helix':k==='bMagMicroT'?params.geometryType!=='uniform-helix':true).map(([k,label,unit])=>{const v=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'magnetic-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(k==='vDotF'?v.toExponential(2):v.toFixed(3))+' '+unit:'—'}</span></div>;})}
  <div className="text-[10px]">矢量长度只示意方向；非匀强场局部回旋公式不代表整条实际轨迹。理想丝线奇点不提供场值。</div>

</section>
        ) : plugin.meta.id==='em-lc-rlc-oscillation' ? (
          <section data-testid="lc-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div className="font-semibold" data-testid="lc-status">{params.mode==='rlc-ac-resonance'?(['—','有吸引的周期稳态参考','无阻尼特解参考 · 非吸引','理想精确谐振 · 无有限周期稳态','零驱动 · 退化无激发'][telemetry.observables.responseKind??0]??'—'):(['无阻尼自由振荡','欠阻尼自由振荡','临界阻尼 · 非振荡','过阻尼 · 非振荡'][telemetry.observables.dampingRegime??0]??'—')}</div>
  {([['chargeQ','上板有向电荷 q','C'],['currentI','有向电流 i','A'],['uCapV','电容有向电压','V'],['uIndV','电感有向电压','V'],['energyElectricJ','电场能 E_C','J'],['energyMagneticJ','磁场能 E_L','J'],['totalEmEnergyJ','电磁储能','J'],['jouleHeatJ','累计焦耳热','J'],['sourceWorkJ','有符号源功','J'],['energyResidualJ','实际功—热残差','J'],['naturalPeriod','无阻尼理论周期','s'],['dampedPeriod','齐次振荡理论周期','s'],['measuredPeriod','实测向上过零间隔','s'],['uDriveV','有向源电压','V'],['referenceCurrentPeak','解析特解电流幅值','A'],['impedanceMag','参考阻抗模','Ω']] as const).filter(([k])=>(k!=='uDriveV'&&k!=='sourceWorkJ'||params.mode==='rlc-ac-resonance')&&(k!=='dampedPeriod'||params.mode==='rlc-damped')&&(k==='measuredPeriod'||typeof telemetry.observables[k]==='number')).map(([k,label,unit])=>{const v=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'lc-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(k==='energyResidualJ'?v.toExponential(2):v.toFixed(3))+' '+unit:'—'}</span></div>;})}
  <div className="text-[10px]">q 为上板有向电荷；i 正向流入上板。解析特解与实测瞬时量分离，未测周期与无定义幅值不填零。</div>

  </section>
        ) : plugin.meta.id==='em-ac-generator-rms' ? (
          <section data-testid="generator-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">纯电阻负载 · 实际采样</div>{([['uInstV','有向负载电压 u','V'],['uRmsV','有效值 Uᵣₘₛ','V'],['currentA','有向负载电流 i','A'],['pInstW','瞬时功率 p','W'],['pAvgW','平均功率 P','W'],['jouleHeatJ','累计焦耳热 Q','J'],['sourceEmfV','参考源电动势 e','V'],['fluxWb','单匝磁通 Φ','Wb']] as const).filter(([k])=>k!=='sourceEmfV'&&k!=='fluxWb'||['sine','half-wave','full-wave'].includes(String(params.waveform))).map(([k,label,unit])=>{const v=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'generator-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.waveform==='sine'?'恒定转速 · 未整流；纯电阻直连理想交流源，负载电压 u=e。':['half-wave','full-wave'].includes(String(params.waveform))?'恒定转速、理想整流器；负载电压不总等于源电动势。':'独立教学波形，幅值由 NBSω 标定，不是该线圈直接输出。'}</div></section>
        ) : plugin.meta.id==='em-eddy-vortex-field' ? (
          <section data-testid="eddy-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='betatron-vortex'?(telemetry.observables.boundaryAmbiguous===1?'理想边界切向不适定 · 暂停':'有向试探荷质比 · 单位质量功—能'):'整块/开槽 · 各自单位质量能量'}</div>{(params.mode==='betatron-vortex'?[['bCurrent','柱内有向 B','T'],['bLocal','所在处 Bz','T'],['Ex','感生 Eₓ','V/m'],['Ey','感生 Eᵧ','V/m'],['particleRadius','实际径向位置 r','m'],['particleSpeed','速率','m/s'],['specificKineticEnergy','单位质量动能','J/kg'],['specificElectricWork','单位质量电功','J/kg'],['specificEnergyResidual','功—能残差','J/kg']]:[['solidAngleDeg','整块板有向角','°'],['slottedAngleDeg','开槽板有向角','°'],['solidOmega','整块板角速度','rad/s'],['slottedOmega','开槽板角速度','rad/s'],['solidEnergySpecific','整块板机械能/m','J/kg'],['slottedEnergySpecific','开槽板机械能/m','J/kg'],['solidHeatSpecific','整块板耗散热/m','J/kg'],['slottedHeatSpecific','开槽板耗散热/m','J/kg'],['solidResidualSpecific','整块板能量残差','J/kg'],['slottedResidualSpecific','开槽板能量残差','J/kg']]).filter(([k])=>typeof telemetry.observables[k!]==='number').map(([k,label,unit])=>{const v=telemetry.observables[k!]!;return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'eddy-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{Number.isFinite(v)?(k!.toLowerCase().includes('residual')?v.toExponential(2):v.toFixed(4))+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='betatron-vortex'?'外加线性时变磁场；示教荷质比并非真实电子值，磁力不做功。':'有限极区与剩余阻尼为等效模型，不从 B 虚构涡流分布。'}</div></section>
        ) : plugin.meta.id==='em-wireframe-rotation' ? (
          <section data-testid="wire-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='wireframe-gravity-fall'?'平动 · 向上为正 · 磁通解析积分':'恒速转动 · 外部驱动功与力矩'}</div>{(params.mode==='wireframe-gravity-fall'?[['centerY','线框中心 y','m'],['vy','有向速度','m/s'],['fluxWb','实际磁通','Wb'],['cuttingFactorWbPerM','磁通梯度','Wb/m'],['emfV','有向感应电动势','V'],['currentA','有向电流','A'],['ampereForceN','有向安培力','N'],['jouleHeatJ','焦耳热','J'],['energyResidualJ','能量残差','J']]:[['fluxWb','实际盘面磁通','Wb'],['sweptFluxWb','累计扫过磁通','Wb'],['emfV','轴心到外缘电动势','V'],['currentA','有向电流','A'],['emTorqueNm','制动力矩','N·m'],['drivePowerW','外部驱动功率','W'],['driveWorkJ','外部驱动功','J'],['jouleHeatJ','焦耳热','J'],['energyResidualJ','功—热残差','J']]).filter(([k])=>typeof telemetry.observables[k!]==='number').map(([k,label,unit])=>{const v=telemetry.observables[k!]!;return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'wire-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{Number.isFinite(v)?v.toFixed(4)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='wireframe-gravity-fall'?'忽略线框自感；安培力反向于速度。':'恒角速度由外部驱动维持；扫过磁通不等于真实闭合回路磁通。'}</div></section>
        ) : plugin.meta.id==='em-ac-field-oscilloscope' ? (
          <section data-testid="ac-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='oscilloscope-lissajous'?(['实际屏幕命中','未加速 · 无电子束','X 板触板 · 断光','Y 板触板 · 断光','两轴触板 · 断光','超出屏幕 · 断光'][telemetry.observables.beamStatus??0]??'—'):params.mode==='equivalent-gravity'?'单位质量刚性杆摆 · 有向反力':'四相位 · 释放后才有实际读数'}</div>{(params.mode==='oscilloscope-lissajous'?[['signalUxV','X 信号','V'],['signalUyV','Y 信号','V'],['screenXCm','实际屏点 X','cm'],['screenYCm','实际屏点 Y','cm'],['xContactNs','X板首次接触','ns'],['yContactNs','Y板首次接触','ns']]:params.mode==='equivalent-gravity'?[['gEffX','合场加速度 x','m/s²'],['gEffY','合场加速度 y','m/s²'],['gEffMag','合场加速度大小','m/s²'],['eqLowestAngleDeg','等效低点角度','°'],['eqThetaDeg','有向摆角','°'],['eqOmega','角速度','rad/s'],['rodForceN','有向杆反力','N'],['eqTotalEnergy','总能量','J']]:[['fieldAcceleration','当前加速度','m/s²'],['x0','0 相位位移','m'],['v0','0 相位速度','m/s'],['xEighth','T/8 相位位移','m'],['vEighth','T/8 相位速度','m/s'],['xQuarter','T/4 相位位移','m'],['vQuarter','T/4 相位速度','m/s'],['xThreeEighths','3T/8 相位位移','m'],['vThreeEighths','3T/8 相位速度','m/s']]).filter(([k])=>typeof telemetry.observables[k!]==='number').map(([k,label,unit])=>{const v=telemetry.observables[k!]!;return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'ac-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='oscilloscope-lissajous'?'准静态独立双轴；屏半径6cm，断光不产生假坐标。':params.mode==='equivalent-gravity'?('向杆内为正，负值为受压。'+(Number.isFinite(telemetry.observables.eqLowestAngleDeg)?'合场加速度方向对应等效最低点。':'g_eff=0 无唯一等效高低点。')):'无限匀强交变场；竖向四分道仅示意，横向为真实位移。'}</div></section>
        ) : plugin.meta.id==='em-capacitor-millikan' ? (
          <section data-testid="capacitor-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{telemetry.observables.terminal===1?(telemetry.observables.dropContact===1?'首次触上板 · 停止':'首次触下板 · 停止'):params.switchMode==='open-const-q'?'固定断开前参考电荷 Qref':'恒压电源 · U 不变'}</div>{([['capacitancePF','电容 C','pF'],['chargeNC','上板有符号电荷 Q','nC'],['referenceChargeNC','固定参考电荷 Qref','nC'],['voltageV','电压 U=φ上−φ下','V'],['fieldEy','有向场强 Eᵧ','V/m'],['phiPV','探针 P 电势','V'],['storedEnergyUJ','电容储能','μJ'],['dropHeightMm','油滴高度','mm'],['dropVyMmS','有向速度','mm/s'],['dropAcceleration','有向加速度','m/s²'],['dropChargeC','油滴真实电荷 q','C'],['dropMassKg','示教质量 m','kg'],['dropElectricForceN','有向电场力','N'],['dropWeightN','重力大小','N'],['dropDragForceN','有向线性阻力','N'],['terminalVelocityMmS','无限板间理论终速','mm/s']] as const).filter(([k])=>typeof telemetry.observables[k]==='number').map(([k,label,unit])=>{const v=telemetry.observables[k]!;return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'capacitor-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{Number.isFinite(v)?((k==='dropChargeC'||k==='dropMassKg'||k.endsWith('ForceN')||k==='dropWeightN')?v.toExponential(3):v.toFixed(3))+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.switchMode==='open-const-q'?'参考量重设初态；调当前 d/S/εr 才是恒荷比较。':'U 的正负决定上板极性；向上为正。'}{params.oilDropEnabled?' 油滴采用真实 q=−ne、校准质量、线性阻尼；触板不模拟碰撞。':''} 静电计指针仅示意。</div></section>
        ) : plugin.meta.id==='em-electrostatic-field' ? (
          <section data-testid="electro-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='deflection-tube'?(['加速后入射','理想板内','已出板 · 匀速','首次触板 · 已停止'][telemetry.observables.tubePhase??0]??'—'):params.mode==='dipole-point-charges'?'归一化场量 · 单位质量粒子':'匀强场 · SI 场量'}</div>{(params.mode==='deflection-tube'?[['px','位置 x','m'],['py','偏转 y','m'],['vx','速度 vx','m/s'],['vy','速度 vy','m/s'],['ek','动能 K','J'],['tubeWork','板内电场功','J'],['yExit','实际出射偏转','m'],['energyResidual','功—能残差','J']]:[['phi','所在点电势',params.mode==='dipole-point-charges'?'Φ₀':'V'],['Ex','有向 Eₓ',params.mode==='dipole-point-charges'?'E₀':'V/m'],['Ey','有向 Eᵧ',params.mode==='dipole-point-charges'?'E₀':'V/m'],['eMag','场强大小',params.mode==='dipole-point-charges'?'E₀':'V/m'],['ek','动能 K','J'],['totalEnergy','总能量','J'],['energyResidual','能量残差','J']]).filter(row=>typeof telemetry.observables[row[0]!] === 'number').map(([k,label,unit])=>{const v=telemetry.observables[k!];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'electro-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(k==='energyResidual'?v.toExponential(2):v.toFixed(3))+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='deflection-tube'?'忽略边缘场；单位质量；触板终止，不模拟碰撞。':params.mode==='dipole-point-charges'?'Φ₀=kₑ·1μC/1m，E₀=Φ₀/1m；软化长度 0.01m。':'三点等势时 E=0；等势线随电势次序重新构造。'}</div></section>
        ) : plugin.meta.id==='mech-shm-resonance' ? (
          <section data-testid="shm-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">实测角运动与功—能账本</div>{([['thetaDeg','实际摆角 θ','°'],['thetaLinearDeg','线性摆 θlin','°'],['omega','角速度 ω','rad/s'],['tensionN','杆反力 R（向内正）','N'],['mechanicalEnergy','机械能 E','J'],['heatLostJ','累计耗散 Q','J'],['driveWorkJ','有符号外功 W','J'],['energyResidual','功—能残差','J'],['measuredPeriod','相邻向上穿零间隔','s'],['linearResponseAmplitude','线性特解振幅','rad']] as const).filter(([k])=>k==='heatLostJ'?params.mode!=='pendulum-compare':k==='driveWorkJ'?params.mode==='forced-resonance':k==='measuredPeriod'?(telemetry.observables.measuredPeriod??0)>0:k==='linearResponseAmplitude'?params.mode==='forced-resonance'&&telemetry.observables.linearResponseDefined===1:true).map(([k,label,unit])=>{const v=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'shm-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(k==='energyResidual'?v.toExponential(2):v.toFixed(3))+' '+unit:'—'}</span></div>;})}{params.mode==='forced-resonance'&&telemetry.observables.linearResponseDefined===0&&<div data-testid="shm-unbounded">线性理论无有限周期特解</div>}<div className="text-[10px]">理想刚性杆；参考圆与幅频曲线均属线性理论，不是非线性摆的实测曲线。</div></section>
        ) : plugin.meta.id==='comp-relativity-quantum-tunneling' && plugin.getTelemetryChannels ? (
          <section data-testid="f12-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
            {params.mode==='minkowski-relativity' ? (
              <>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
                    <span className="min-w-0 truncate font-semibold">闵可夫斯基时空读数</span>
                    <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">说明 ▾</span>
                  </summary>
                  <p className="pt-0.5 text-[10px] leading-snug">等比例时空坐标；理想瞬时折返；无运行时钟。</p>
                </details>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                  {plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];const short:Record<string,string>={gammaFactor:'γ',eventXPrime:'x′',eventCtPrime:'ct′',intervalS2:'s²',intervalPrimeS2:'s′²',intervalError:'δ',twinStayProperTime:'留守',twinTravelerProperTime:'远行'};return <div key={c.key} title={c.label} aria-label={c.label} className="flex min-w-0 items-baseline justify-between gap-1"><span className="shrink-0">{short[c.key]??c.label}</span><span data-testid={'f12-'+c.key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(2):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}
                </div>
              </>
            ) : (
              <>
                {plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f12-'+c.key} className="tabular-nums">{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(3):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}
                <div className="text-[10px]">有限反射盒；左中右占据概率，不是即时 R/T。</div>
              </>
            )}
          </section>
        ) : plugin.meta.id==='comp-chaos-normal-coriolis' && plugin.getTelemetryChannels ? (
          <section data-testid="f11-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f11-'+c.key} className="tabular-nums">{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(3):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='normal-modes'?'等质量；独立本征模能量守恒。':params.mode==='coriolis-disk'?'无界自由平面，参考圆不代表碰撞边界。':'独立邻近轨线；主值角距不是李雅普诺夫指数。'}</div></section>
        ) : plugin.meta.id==='stse-gravity-assist-rendezvous' && plugin.getTelemetryChannels ? (
          <section data-testid="f07-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f07-'+c.key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(c.key==='planetFrameSpeedRelErr'?v.toExponential(3):v.toFixed(4))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">归一化教学近似；非真实任务轨迹、非交会对接判据。</div></section>
        ) : plugin.meta.id==='stse-em-launch-regen-brake' && params.mode==='regen-brake' && plugin.getTelemetryChannels ? (
          <section data-testid="f06-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">等效再生制动 · 能量分账</div>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f06-'+c.key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(c.key==='ledgerResidualJ'?v.toExponential(3):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">等效负载能量不等于真实电池储能；纯电磁阻尼仅渐近趋零。</div></section>
        ) : plugin.meta.id==='modern-nuclear-recoil-decay' && plugin.getTelemetryChannels ? (
          <section data-testid="f05-readouts" data-sample-time={telemetry.t} className="space-y-0.5 text-xs" style={{color:'var(--pf-text-muted)'}}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 select-none">
                <span className="truncate font-semibold">核反应与云室读数</span>
                <span className="shrink-0 text-[10px] opacity-80 group-hover:opacity-100">说明 ▾</span>
              </summary>
              <p className="pt-0.5 text-[10px] leading-snug">{params.mode==='cloud-chamber-recoil'?(params.decayKind==='beta-minus'?'β⁻：反中微子能量趋零的端点理想化。':'α：理想静止母核二体运动。')+' 半径为数值拟合；示意标记不按实物尺寸。':params.mode==='half-life-mc'?'样本数与理论期望不同；固定种子可复现。':'仅抽象期望示意。'}</p>
            </details>
            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
              {plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex min-w-0 items-baseline justify-between gap-1 text-[11px]"><span className="truncate" title={c.label}>{c.label}</span><span data-testid={'f05-'+c.key} className="shrink-0 tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(2):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}
            </div>
          </section>
        ) : plugin.getTelemetryChannels&&plugin.meta.id!=='stse-em-launch-regen-brake'&&!(plugin.meta.id==='exp-mechanics-error-lab'&&params.scenario!=='synthetic-tape') ? (
          <section data-testid="ode-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{telemetry.observables.solverValid===0&&<div data-testid="ode-invalid" className="text-rose-400">方程未定义或积分失败 · 已停止</div>}{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+c.unit:'—'}</span></div>;})}</section>
        ) : hasEnergyMetrics ? (
          <div className="space-y-2 pt-0.5">
            <div>
              <div className="mb-1 flex justify-between text-[10px] text-slate-400"><span>动能 / 场能</span><span className="font-mono">{kineticPct}%</span></div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky-400/80 transition-all" style={{ width: `${kineticPct}%` }} /></div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[10px] text-slate-400"><span>耗散 / 储能转化</span><span className="font-mono">{heatPct}%</span></div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-400/75 transition-all" style={{ width: `${heatPct}%` }} /></div>
            </div>
          </div>
        ) : null}

        {(plugin.actions?.length ?? 0) > 0 && onTriggerAction && (
          <div className="flex flex-wrap gap-1.5 pt-1" data-testid="panel-runtime-actions">
            {plugin.actions!.map((act) => (
              <button
                key={act.id}
                type="button"
                data-testid={`btn-action-${act.id}`}
                title={act.description}
                onClick={() => onTriggerAction(act.id)}
                className="flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
                style={{
                  backgroundColor:
                    act.variant === 'danger' ? '#e11d48' : act.variant === 'primary' ? '#0284c7' : '#334155',
                }}
              >
                {act.label}
              </button>
            ))}
          </div>
        )}

        {(extraFields.length > 0 || telemetry.invariants.length > 0 || visibleLayers.length > 0 || Boolean(activePreset&&compactPicker.has(activePreset.id))) && (
          <details className="rounded-xl border border-white/10 bg-slate-950/35 px-2.5">
            <summary className="cursor-pointer list-none py-2 text-[11px] font-medium text-slate-400 hover:text-slate-200">更多参数与图层 <span className="float-right">⌄</span></summary>
            {activePreset&&!fullB4PresetName&&compactPicker.has(activePreset.id)&&<p data-testid="preset-full-name" className="mb-2 text-xs leading-relaxed">{activePreset.name}</p>}
            <div className="space-y-2.5 pb-3">
              {extraFields.map(renderField)}
              {x01?<section data-testid="x01-diagnostics" data-mode={x01Synthetic?'synthetic-tape':x01ZeroNoise?'zero-noise':'noisy'} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
                <div className="font-semibold">纸带逐差误差</div>
                <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5"><span>绝对误差 |a逐差 − a真|</span><span data-testid="x01-diff-error" data-value={Number.isFinite(x01DiffError)?x01DiffError:undefined} className="tabular-nums" style={{color:'var(--pf-text)'}}>{Number.isFinite(x01DiffError)?x01DiffError!.toExponential(3)+' m/s²':'—'}</span></div>
                {x01ZeroNoise?telemetry.invariants.map(i=><div key={i.name} data-testid="x01-zero-noise-check" data-passed={i.passed} className={i.passed?'text-emerald-400':'text-rose-400'}>零噪声一致性：{i.passed?'通过':'未通过'}（容差 {i.tolerance.toExponential(0)} m/s²）</div>):<div>非零读数噪声：逐差值可以偏离理论值，不以零噪声容差判定。</div>}
                <div>{x01Synthetic?'独立合成运动学纸带 · 非实测；无受力或 a-F 拟合。':'仿真测点与理论值比较；CSV 教学样例并非已核实实测。'}</div>
              </section>:['mech-block-conveyor','mech-vertical-circular','mech-conical-turntable','mech-spring-separation','mech-collision-recoil','mech-shm-resonance','em-electrostatic-field','em-capacitor-millikan','em-ac-field-oscilloscope','em-wireframe-rotation','em-eddy-vortex-field','em-ac-generator-rms','em-transformer-grid','em-lc-rlc-oscillation','em-3d-magnetic-fields','wave-vibration-coupling','wave-2d-ripple-fdtd'].includes(plugin.meta.id)?<div className="space-y-1 text-xs">{telemetry.invariants.map(i=><div key={i.name} className={i.passed?'text-emerald-400':'text-rose-400'}>{i.name}：{i.measuredError.toExponential(2)} {i.unit??''}</div>)}</div>:<EnergyBarChart observables={telemetry.observables} invariants={telemetry.invariants} />}
              <div className="space-y-1 pt-1">
                {visibleLayers.map((layer) => (
                  <label key={layer.id} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-[11px] text-slate-300 hover:bg-white/5">
                    <input type="checkbox" data-testid={x01?'x01-layer-'+layer.id:plugin.meta.id==='mech-dynamic-equilibrium'?'equilibrium-layer-'+layer.id:undefined} checked={activeLayers.includes(layer.id)} onChange={() => onToggleLayer(layer.id)} className="h-3.5 w-3.5 accent-sky-400" />
                    <span>{layer.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </details>
        )}
      </div>
      <WidgetControls
        id="right-control-panel"
        label="参数面板"
        corner="sw"
        movePosition="top-center"
        targetRef={panelRef}
      />
    </aside>
  );
};
