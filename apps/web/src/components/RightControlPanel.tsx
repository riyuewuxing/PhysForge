import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { classroomCompressionStep } from '../../../../simulations/mech-spring-separation/classroomCompression.js';
import { mToMm } from '@physforge/physics-core';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import type { ParamRecord } from '@physforge/sim-sdk';
import type { TelemetrySummary } from '../store/useClassroomStore.js';
import { B4_CLASSROOM_HAN_FAMILY, B4_CLASSROOM_HAN_MODEL } from '../stage/b4ClassroomHan.js';
import { KatexFormulaCard } from './KatexFormulaCard.js';
import { EnergyBarChart } from './EnergyBarChart.js';

interface RightControlPanelProps {
  plugin: AnySimulationPlugin;
  activePresetId: string | null;
  params: ParamRecord;
  activeLayers: readonly string[];
  telemetry: TelemetrySummary;
  onApplyPreset: (presetId: string) => void;
  onUpdateParam: (key: string, value: number | boolean | string) => void;
  onToggleLayer: (layerId: string) => void;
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
    if(!circuit&&!x01Legacy&&!induction&&plugin.getParamFields){const fields=plugin.getParamFields(params);const core=[...fields.filter(f=>f.kind!=='number'),...fields.filter(f=>f.kind==='number').slice(0,plugin.meta.id==='modern-photoelectric-compton'?4:plugin.meta.id==='thermo-cycles-kinetic-md'?4:plugin.meta.id==='thermo-piston-gas-laws'?5:plugin.meta.id==='optics-wave-interference'?4:3)];const keys=new Set(core.map(f=>f.key));return {coreFields:core,extraFields:fields.filter(f=>!keys.has(f.key))};}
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
      // S02 stock physical constants are not multiples of the coarse editing step.
      // Native range 'any' preserves their actual value instead of silently rounding it.
      const s02ExactConstant=plugin.meta.id==='stse-em-devices-suite'&&['massKg','chargeC'].includes(field.key);
      const s02Scientific=s02ExactConstant||(plugin.meta.id==='stse-em-devices-suite'&&field.key==='hallDensityPerM3');
      const decimals = String(effectiveStep ?? '').split('.')[1]?.length ?? 1;
      const showForcedDriveFrequency=plugin.meta.id==='mech-shm-resonance'&&params.mode==='forced-resonance'&&field.key==='driveOmega';
      const showHallThicknessMm = plugin.meta.id === 'stse-em-devices-suite' &&
        params.device === 'hall-sensor' && field.key === 'hallThicknessM';
      const interfaceIndex=plugin.meta.id==='builder-optics-ray'&&params.sceneMode==='tir-interface'&&
        (field.key==='n1' || field.key==='n2');
      const shortLabel = interfaceIndex ? (field.key==='n1'?'折射率 n₁':'折射率 n₂') :
        plugin.meta.id==='builder-circuit-mna' && params.topology==='divider-lamp' && field.key==='sliderR' ? '滑片下段 Rₚ' : field.label.replace(/（[^）]*）/g, '');
      return (
        <div key={field.key} className="space-y-0.5">
          <div className="flex items-baseline justify-between gap-2 text-[11px] font-medium">
            <label htmlFor={`param-${field.key}`} title={field.label} className="min-w-0 truncate text-slate-300">{shortLabel}</label>
            <span data-testid={`param-value-${field.key}`} className="shrink-0 font-mono tabular-nums text-slate-100">
              {showHallThicknessMm
                ? `${mToMm(numberValue).toFixed(2)} mm`
                : s02Scientific ? `${numberValue.toPrecision(s02ExactConstant?12:6)} ${field.unit ?? ''}`
                : showForcedDriveFrequency ? `${numberValue.toFixed(3)} ${field.unit ?? ''}`
                : <>{plugin.meta.id==='builder-circuit-mna'&&field.key==='capacitance'&&numberValue<.01?numberValue.toPrecision(6):numberValue.toFixed(plugin.meta.id==='modern-nuclear-recoil-decay'&&field.key==='massDefectU'?6:Math.min(Math.max(decimals, 1), ['xrayWavelengthNm','targetVernierMm','targetMicrometerMm'].includes(field.key) ? 3 : 2))} {field.unit ?? ''}</>}
            </span>
          </div>
          <input
            id={`param-${field.key}`}
            type="range"
            data-testid={`param-slider-${field.key}`}
            min={field.min}
            max={field.max}
            step={s02ExactConstant?'any':effectiveStep}
            value={numberValue}
            onChange={(event) => onUpdateParam(field.key, Number(event.target.value))}
            className="pf-slider pf-touch-target"
            style={{ '--pf-progress': `${progress}%` } as React.CSSProperties}
          />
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
      <div key={field.key} className="space-y-1">
        <label htmlFor={`param-${field.key}`} className="block text-[10px] text-slate-400">{field.label}</label>
        <select id={`param-${field.key}`} value={selected} onChange={(event) => onUpdateParam(field.key, event.target.value)} className="h-8 w-full rounded-lg border border-white/10 bg-slate-950/60 px-2 text-xs text-slate-100">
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
  const circuitReadouts:Record<string,{key:string;label:string;unit:string}[]>={
    'closed-power':[{key:'totalCurrent',label:'干路 I',unit:'A'},{key:'terminalVoltage',label:'路端 U',unit:'V'},{key:'outputPower',label:'负载功率 P',unit:'W'}],
    'series-parallel-dynamic':[{key:'totalCurrent',label:'干路 I',unit:'A'},{key:'branchCurrent1',label:'R₂ 支路 I₂',unit:'A'},{key:'branchCurrent2',label:'Rₚ 支路 Iₚ',unit:'A'}],
    'rc-transient':[{key:'capVoltage',label:'电容 U꜀',unit:'V'},{key:'capCurrent',label:'电容 I꜀',unit:'A'},{key:'capCharge',label:'电荷 Q',unit:'C'}],
    'rc-bridge-charge':[{key:'capVoltage',label:'左−右电势差 U꜀',unit:'V'},{key:'capCurrent',label:'左→右 I꜀',unit:'A'},{key:'capCharge',label:'左板电荷 Q',unit:'C'}],
    'nonlinear-lamp-diode':[{key:'totalCurrent',label:'干路 I',unit:'A'},{key:'terminalVoltage',label:'器件电压 U',unit:'V'},{key:'outputPower',label:'器件功率 P',unit:'W'}]
  };
  const isInduction = plugin.meta.id === 'em-induction-double-rod';
  const isOpticalInterface = plugin.meta.id === 'builder-optics-ray' && params.sceneMode === 'tir-interface';
  const energyReadouts = [
    { key: 'kineticEnergy', label: '总动能 Eₖ' },
    { key: 'jouleHeat', label: '累计焦耳热 Q' },
    ...(params.rodMode === 'single' && params.circuitLoad === 'capacitor' ? [{ key: 'capacitorEnergy', label: '电容储能 E꜀' }] : []),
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
      id="workbench-parameter-panel"
      data-testid="right-control-panel"
      aria-label="实验参数栏"
      className="pf-floating-glass absolute right-3 top-[22px] z-20 flex max-h-[calc(100%-34px)] w-[272px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl border border-white/10 text-slate-100 shadow-2xl"
      style={{ borderColor: 'var(--pf-border)' }}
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
              const shortLabel = compactB4Picker ? B4_COMPACT_PRESET_LABELS.get(preset.id) : undefined;
              const label = shortLabel ? `${index + 1}. ${shortLabel}`
                : /^[0-9]+\s*[.、]/.test(preset.name) ? preset.name : `${index + 1}. ${preset.name}`;
              return (
                <option key={preset.id} value={preset.id} data-testid={`preset-btn-${preset.id}`} className="bg-slate-900 text-slate-100">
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
          <div className="space-y-2 pt-0.5">
            {divider && <section data-testid="b2-divider-readouts" className="space-y-1.5" style={{color:'var(--pf-text-muted)'}}>
              {([{key:'sourceTerminalVoltage',label:'电源路端 Uₛ',unit:'V'},{key:'lampVoltage',label:'灯泡电压 Uₗ',unit:'V'},{key:'lampCurrent',label:'灯泡电流 Iₗ',unit:'A'},{key:'outputPower',label:'灯泡功率 Pₗ',unit:'W'}] as const).map(({key,label,unit})=>{
                const value=telemetry.observables[key];
                return <div key={key} className="flex justify-between gap-2 text-xs"><span>{label}</span><span data-testid={'b2-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof value==='number'&&Number.isFinite(value)?value.toFixed(3)+' '+unit:'—'}</span></div>;
              })}
            </section>}
            {!divider&&<section data-testid="b2-topology-readouts" data-sample-time={telemetry.t} className="space-y-1.5" style={{color:'var(--pf-text-muted)'}}>
              {telemetry.observables.solutionDefined===0&&<div data-testid="b2-invalid" className="text-xs text-rose-400">{params.topology==='nonlinear-lamp-diode'?'超出模型适用范围':emf===0?'理想零阻回路：电流不唯一':'理想短路：无有限解'}</div>}
              {(circuitReadouts[String(params.topology)]??[]).map(({key,label,unit})=>{const value=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2 text-xs"><span>{label}</span><span data-testid={'b2-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{telemetry.observables.solutionDefined!==0&&typeof value==='number'&&Number.isFinite(value)?((Number(params.capacitance)<.01||Number(params.r1)>20||Number(params.internalR)>5)&&key==='capCurrent'?(value*1000).toPrecision(4)+' mA':(Number(params.capacitance)<.01||Number(params.r1)>20||Number(params.internalR)>5)&&key==='capCharge'?(value*1e6).toPrecision(4)+' µC':value.toFixed(3)+' '+unit):'—'}</span></div>;})}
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
        ) : plugin.meta.id==='mech-dynamic-equilibrium' ? (
          <section data-testid="equilibrium-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
            {telemetry.observables.solutionDefined===0&&<div data-testid="equilibrium-no-solution" className="font-semibold text-rose-500">当前构型无可靠有限平衡解</div>}
            {([['requestedInitialAngleDeg','初始请求角','°'],['initialAngleDeg','限幅后初始角','°'],['angleDeg','当前实际角','°'],['force1','F₁ 大小','N'],['force2','F₂ 大小','N'],['minPullForceN','理论拉力下界','N'],['ropeLengthM','实际绳长','m'],['rodAxialForceN','轴力 C（压正）','N'],['reactionXN','支承力 Rₓ','N'],['reactionYN','支承力 Rᵧ','N'],['supportMomentNm','固支力矩 M','N·m']] as const).filter(([key])=>key==='ropeLengthM'?params.mode==='hemisphere-suspension':key==='rodAxialForceN'?params.mode==='hinged-rod':['reactionXN','reactionYN','supportMomentNm'].includes(key)?params.mode==='fixed-rod':key==='minPullForceN'?params.mode!=='fixed-rod':true).map(([key,label,unit])=>{const v=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'equilibrium-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}
            <div className="text-[10px]">演示时间仅用于准静态扫描；无解处曲线留空。</div>
          </section>
        ) : plugin.meta.id==='mech-kinematics-chase' ? (
          <section data-testid="chase-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
            {([['deltaX','有向位置差 xB−xA','m'],['gap','实际间距','m'],['minGap','历史最小间距','m'],['deltaV','A 相对 B 速度','m/s'],['firstCoVelocityTime','首次共速','s'],['firstMeetTime','首次相遇','s'],['inferredForceAN','A 车推算合力','N'],['inferredForceBN','B 车推算合力','N']] as const).map(([key,label,unit])=>{const v=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'chase-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}
            <div className="text-[10px]">质点模型 · 相遇后继续数学轨迹，未模拟碰撞。合力仅由可调质量与规定加速度推算。</div>
          </section>
        ) : plugin.meta.id==='mech-block-conveyor' ? (
          <section data-testid="contact-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{([['xBlock','物块位置 x₁','m'],['xCarrier','带/板材料位移 x₂','m'],['relativeDisplacement','有向相对位移','m'],['relativeScratch','累计相对滑移路程','m'],['scratchSpanM','材料划痕覆盖跨度','m'],['frictionOnBlockN','有向摩擦力 f₁','N'],['groundFrictionN','地面对板摩擦力','N'],['kineticEnergy','系统动能 Eₖ','J'],['potentialEnergy','有向重力势能 Eₚ','J'],['frictionHeat','界面生热 Q₁','J'],['groundHeat','地面生热 Q₂','J'],['carrierWork','外力/电机功 W','J']] as const).filter(([key])=>!['groundHeat','groundFrictionN'].includes(key)||params.systemMode==='plank').map(([key,label,unit])=>{const v=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'contact-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">速度双曲线间阴影为可见采样区间的相对滑移路程近似；累计读数由物理事件积分给出。</div>{telemetry.observables.terminal===1&&<div className="font-semibold text-rose-500">已到承载面端点 · 接触模型结束</div>}</section>
        ) : plugin.meta.id==='mech-vertical-circular' ? (
          <section data-testid="vertical-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{telemetry.observables.derailed===1?'自由抛体 · 约束已解除':params.trackMode==='light-rod'?'双边约束 · 向内为正':'单边接触'}</div>{([['normalForceN','实际约束力','N'],['speed','速率 v','m/s'],['kineticEnergy','动能 Eₖ','J'],['potentialEnergy','有向势能 Eₚ','J'],['energy','机械能 E','J'],['derailTime','脱轨时刻','s'],['derailAngleDeg','脱轨角','°']] as const).filter(([key])=>!key.startsWith('derail')||telemetry.observables.derailed===1).map(([key,label,unit])=>{const v=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'vertical-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">外凸向外为正；内轨/杆向内为正，杆可为负。脱轨后不模拟再接触或落地。</div></section>
        ) : plugin.meta.id==='mech-conical-turntable' ? (
          <section data-testid="turntable-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='conical-pendulum'?(telemetry.observables.rotatingCone===1?'定态圆锥摆 · 正投影':'竖直静止支'):telemetry.observables.terminal===1?'接触模型已到边界':telemetry.observables.slippingOut===1?'二维滑移 · 库仑动摩擦':'共转 · 最小可行张力'}</div>{((params.mode==='conical-pendulum'?[['tensionN','真实绳张力 T','N'],['coneAngleDeg','真实半顶角 θ','°'],['rA','水平圆周半径','m'],['omega1','非零支临界 ω','rad/s'],['period','实际周期','s']]:[['tensionN','实际张力 T','N'],['frictionAN','A 向内摩擦分量','N'],['frictionBN','B 向内摩擦分量','N'],['staticTMin','共转需求 T下界','N'],['staticTMax','共转需求 T上界','N'],['omega1','首次饱和 ω₁','rad/s'],['omega2','摩擦反号 ω₂','rad/s'],['omega3','静态极限 ω₃','rad/s'],['actualSeparation','实际绳端间距','m'],['kineticEnergy','地面系动能','J'],['heat','摩擦热 Q','J'],['diskWork','盘面做功 W','J']]) as readonly (readonly [string,string,string])[]).filter(([key])=>key!=='period'||telemetry.observables.rotatingCone===1).map(([key,label,unit])=>{const v=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'turntable-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:(key==='omega2'||key==='omega3')?'不存在':'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='conical-pendulum'?'俯视与侧面同相位；正投影不改变真实 T。':'向内分量可为负；静态折线不是滑移力。动静 μ 暂同；盘边或松绳后停止。'}</div></section>
        ) : plugin.meta.id==='mech-spring-separation' ? (
          <section data-testid="spring-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{telemetry.observables.terminal===1?'再接触 · 碰撞前停止':telemetry.observables.separated===1?'自由相 · 无接触力':'共同运动 · 单边接触'}</div>{([['normalForceN','实际接触力 Fₙ','N'],['a1','m₁ 加速度','m/s²'],['a2','m₂ 加速度','m/s²'],['v1','m₁ 速度','m/s'],['v2','m₂ 速度','m/s'],['gap','实际间隙','m'],['separationTime','分离时刻','s'],['separationS','分离位置','m'],['separationV','分离共同速度','m/s'],['kineticEnergy','动能 K','J'],['springEnergy','弹性势能','J'],['gravityEnergy','有向重力势能','J'],['energy','实际机械能 E','J'],['externalWork','外力功 W','J']] as const).filter(([key])=>!key.startsWith('separation')||telemetry.observables.separated===1).map(([key,label,unit])=>{const v=telemetry.observables[key];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'spring-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">沿斜面向上为正。零力切触不必然分离；再接触时停止，不预设碰撞系数。图中光滑面为理想截段。</div></section>
        ) : plugin.meta.id==='mech-collision-recoil' ? (
          <section data-testid="collision-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">{params.mode==='boat-recoil'?(telemetry.observables.phase===2?'到达右端 · 平滑静止':'人船 · 内部驱动'):params.mode==='bullet-block'?(['入靶前','穿行 · 恒定内力','共速 · 阻力停止','穿出 · 阻力停止'][telemetry.observables.phase??0]??'—'):(telemetry.observables.collided===1?'冲量后 · 自由运动':'碰撞前 / 未命中')}</div>{([...[ ['px','总动量 pₓ','kg·m/s'],['py','总动量 pᵧ','kg·m/s'],['xCm','质心 x','m'],['yCm','质心 y','m'],['ek','总动能 K','J'] ],...(params.mode==='boat-recoil'?[ ['relativePosition','人相对船位置','m'],['relativeSpeed','相对速度','m/s'],['vx1','人的地面速度','m/s'],['vx2','船的地面速度','m/s'],['walkDuration','行走总时长','s'] ]:params.mode==='bullet-block'?[ ['relativeSpeed','沿 x 相对速度','m/s'],['penetrationDist','实际穿行深度','m'],['heatLostJ','内能损耗 Q','J'],['entryTime','入靶时刻','s'],['phaseEndTime','结束时刻','s'] ]:[ ['vx1','v₁ₓ','m/s'],['vy1','v₁ᵧ','m/s'],['vx2','v₂ₓ','m/s'],['vy2','v₂ᵧ','m/s'],['heatLostJ','内能损耗 Q','J'],['impactTime','碰撞时刻','s'],['normalImpulse','法向冲量 Jₙ','N·s'],['gap','实际球间隙','m'] ])] as readonly (readonly string[])[]).filter(([key])=>key!==undefined&&typeof telemetry.observables[key]==='number').map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'collision-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(3)+' '+unit:'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='boat-recoil'?'水平质心固定；机械动能由内部驱动改变，不作守恒报告。':params.mode==='bullet-block'?'理想质点，标记半径不参与接触；Q=f d。':'真实瞄准距与球半径；擦边无法向冲量；动量矢量采用地面系。'}</div></section>
        ) : plugin.meta.id==='modern-photoelectric-compton' ? (
          <section data-testid="f03-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="f03-status" className="font-semibold">{params.mode==='compton'?telemetry.observables.recoilAngleDefined===0?'正向散射 · 无反冲':'静止自由电子 · 相对论解析':telemetry.observables.thresholdPassed===0?'未超过阈频 · 无光电子':params.intensityRel===0?'无入射光 · 无光电流':telemetry.observables.currentMa===0?'有逸出 · 未收集':'有逸出 · 有收集电流'}</div>
  {((params.mode==='compton'?[['incidentWavelengthNm','入射 λ','nm'],['scatteredWavelengthNm','散射 λ′','nm'],['deltaLambdaPm','波长偏移 Δλ','pm'],['incidentEnergyKev','入射光子能量','keV'],['scatteredEnergyKev','散射光子能量','keV'],['electronKineticKev','电子动能','keV'],['recoilAngleDeg','电子反冲角 φ','°'],['pElectron','电子动量大小','kg·m/s'],['pElectronX','电子动量 pₓ','kg·m/s'],['pElectronY','电子动量 pᵧ','kg·m/s'],['momentumResidualRel','相对动量残差',''],['massShellResidualRel','相对质壳残差','']]:[['photonEnergyEv','单光子能量 hν','eV'],['workFunctionEv','逸出功 W₀','eV'],['cutoffFreqHz','阈频 ν₀','Hz'],['cutoffWavelengthNm','阈波长 λ₀','nm'],['maxKineticEv','许可最大初动能','eV'],['anodeVoltageV','实际电压 U_AK','V'],['stoppingVoltageV','遏止电压幅值','V'],['currentMa','实际经验光电流','mA'],['saturationCurrentMa','饱和渐近电流','mA']]) as readonly (readonly string[])[]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'f03-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(key==='cutoffFreqHz'||key==='pElectron'||key==='pElectronX'||key==='pElectronY'||key?.endsWith('ResidualRel')?v.toExponential(5):v.toFixed(6))+(unit?' '+unit:''):key==='recoilAngleDeg'?'未定义':key==='stoppingVoltageV'?'未测得':'不适用'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='compton'?'能量、动量为解析单次散射结果，不含束缚电子、截面或散射概率；箭长按共同动量标尺。':'I–U 为经验响应；虚线为同材料参考，强度只改变固定频率的电流尺度；无光时不测得遏止电压。装置电子符号为示意。'}</div>
</section>
        ) : plugin.meta.id==='thermo-cycles-kinetic-md' ? (
          <section data-testid="f02-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="f02-status" className="font-semibold">{params.mode==='kinetic-md-box'?'二维硬盘 · 约化单位 · 无热浴':telemetry.observables.cycleValid===0?'无有效热机循环 · 保留输入':telemetry.observables.cycleValid===1?'单原子理想气体 · 静态解析路径':'等待状态'}</div>
  {((params.mode==='kinetic-md-box'?[['gasCount','实际气体分子数',''],['particleCount','含花粉总数',''],['kineticEnergy','总动能 E*',''],['wallPressure','累计平均壁压 P*',''],['wallImpulseTotal','累计壁冲量 I*',''],['rmsSpeed','方均根速率 v*',''],['temperatureProxy','温度代理 kBT*',''],['maxwellKs','拟合 CDF 距离 D',''],['energyRelativeError','相对能量漂移',''],['maxPenetration','最大残余重叠（约化）',''],['collisions','圆盘碰撞计数','']]:telemetry.observables.cycleValid===1?[['sumWJ','净功 W','J'],['qInJ','吸热 Qᵢₙ','J'],['qOutJ','放热量 Qₒᵤₜ','J'],['sumDuJ','循环 ΔU','J'],['efficiencyPct','效率 η','%'],['carnotEfficiencyPct','实际温区上限','%'],['minTemperatureK','实际最低温','K'],['maxTemperatureK','实际最高温','K']]:[]) as readonly (readonly string[])[]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'f02-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{key==='wallPressure'&&telemetry.observables.pressureMeasured!==1?'尚未测量':typeof v==='number'&&Number.isFinite(v)?(['gasCount','particleCount','collisions'].includes(key!)?v.toFixed(0):key==='energyRelativeError'||key==='maxPenetration'?v.toExponential(3):v.toFixed(5))+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='kinetic-md-box'?'二维压强为累计壁冲量 / 周长 / 约化时间；不是 Pa。拟合偏差不是显著性检验。有限步长残余重叠可测，不宣称精确多体事件。':params.mode==='cycle-rect-pv'?'矩形最高温由实际角点决定；η 上限为同温区比较，非两热源可逆机。':'W>0 气体对外做功，Q>0 吸热；不为无效热源参数伪造效率。'}</div>
</section>
        ) : plugin.meta.id==='thermo-piston-gas-laws' ? (
          <section data-testid="f01-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="f01-status" className="font-semibold">{params.mode==='stop-pin-cylinder'?telemetry.observables.floating===1?'浮起 · 等压过程':'限位 · 等容过程':params.mode==='mercury-tube-tilt'?telemetry.observables.overflowed===1?'溢出平衡 · 独立等温比较':'无溢出 · 独立等温比较':'定容储气罐 · 离散操作级次'}</div>
  {([['pressureKPa','实际压强 P','kPa'],['volumeL','体积 V','L'],['temperatureK','温度 T','K'],['molesN','物质的量 n','mol'],...(params.mode==='stop-pin-cylinder'?[['criticalTempK','临界温度 Tc','K'],['pinReactionN','卡口支持力','N'],['workByGasJ','气体对外做功 W','J'],['lastEventTime','最近临界事件时刻','s']]:params.mode==='mercury-tube-tilt'?[['referenceAirCm','水平参考气柱 l₀','cm'],['airColumnCm','现气柱 l','cm'],['mercuryColumnCm','剩余水银柱 h','cm'],['spilledMercuryCm','溢出长度','cm']]:[['completedStrokes','已完成次数 k',''],['initialMolesN','初始物质的量 n₀','mol'],['transferredMolesN','净转移物质的量 Δn','mol']])] as readonly (readonly string[])[]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'f01-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(key==='completedStrokes'?0:5)+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='stop-pin-cylinder'?'W>0 为气体膨胀对外做功；未指定热容，不推断热量。':params.mode==='mercury-tube-tilt'?'每个角度均从相同水平参考独立比较，不是溢出后可逆回流。':'理想等温、无死体积；不是封闭系统的功或真实时间动画。'}</div>
</section>
        ) : plugin.meta.id==='optics-wave-interference' ? (
          <section data-testid="o01-readouts" className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="o01-status" className="font-semibold">{params.mode==='single-slit-grating'?telemetry.observables.gratingValid===0?'无效几何：d<a':params.slitCountN===1?'单缝远场 · 无光栅级次':'多缝远场 · 归一化光强':params.mode==='thin-film-wedge'?'薄膜 · 近法线等幅双束':'牛顿环 · 球面精确弓高'}</div>
  {((params.mode==='thin-film-wedge'?[['wedgeFringeSpacingMm','理想条纹间距 Δx','mm'],['centerIntensity','中心截面 I/I₀','']]:params.mode==='newtons-rings'?[['newtonFirstDarkMm','第一正暗环 r₁','mm'],['centerIntensity','中心 I/I₀','']]:telemetry.observables.gratingValid===0?[]:params.slitCountN===1?[['centerIntensity','中心 I/I₀','']]:[['missingOrderRatio','d/a',''],['gratingMaxOrder','最大可传播级',''],['missingOrderCount','正缺级数',''],['firstMissingOrder','首个正缺级',''],['centerIntensity','中心 I/I₀','']]) as readonly (readonly string[])[]).map(([k,label,unit])=>{const v=telemetry.observables[k!];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'o01-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(['gratingMaxOrder','missingOrderCount','firstMissingOrder'].includes(k!)?0:5)+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='single-slit-grating'?'横坐标 sin θ，非屏距；光强为相对值，未建模绝对照度。':'相对反射相移由开关设定；无吸收、近法线、等幅双束近似。颜色仅示意。'}</div>
</section>
        ) : plugin.meta.id==='em-transformer-grid' ? (
          <section data-testid="transformer-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div className="font-semibold" data-testid="transformer-status">{telemetry.observables.operatingPointValid===0?'请求无有效工作点':telemetry.observables.operatingPointValid===1?'稳态有效值 · 功率因数 1':'等待工作点'}</div>
  {(telemetry.observables.operatingPointValid===0?
    [['requestedPowerW','请求送端功率','W'],['maxPowerW','无源受端上限','W'],['requestedCurrentA','请求对应电流','A'],['requestedLossW','请求对应 I²R（非实测）','W']]:
    params.mode==='long-distance-grid'?
    [['lineVoltageV','送端电压','V'],['lineCurrentA','线路电流','A'],['voltageDropV','线路压降','V'],['u2','受端电压','V'],['u3','用户端电压','V'],['pInW','发电机输出','W'],['pLineLossW','线损','W'],['pUserW','用户功率','W'],['efficiencyPct','效率','%']]:
    [['uSourceV','电源电压 U₀','V'],['u1','原边电压 U₁','V'],['i1','原边电流 I₁','A'],['u2','副路2电压 U₂','V'],['i2','副路2总电流 I₂','A'],['u3','副路3电压 U₃','V'],['i3','副路3电流 I₃','A'],['pInW','电源总功率 P₀','W'],['pTransformerInW','理想原边 P₁','W'],['pLineLossW','R₀损耗','W'],['pUserW','副边总功率','W'],['efficiencyPct','系统效率','%']]).map(([key,label,unit])=>{const v=telemetry.observables[key!];return <div key={key} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'transformer-'+key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)&&(key!=='efficiencyPct'||telemetry.observables.efficiencyDefined===1)?v.toFixed(2)+' '+unit:'—'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='long-distance-grid'?'固定送端功率；受端可调匝比。零输入效率未定义；无解时只列请求，不列伪造测量值。':'理想一原双副；基准为指定户数、S 断开。R₀损耗不属于理想变压器。'}</div>

  </section>
        ) : plugin.meta.id==='wave-2d-ripple-fdtd' ? (
          <section data-testid="ripple-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="ripple-status" className="font-semibold">{telemetry.observables.geometryValid===0?'无有效几何 · 请求未执行':(telemetry.observables.screenAverageSamples??0)===0?'传播/等待 · 均方测量尚未开始':'实际屏幕均方采样中'}</div>
  {([['fieldTime','实际场时刻','s'],['fieldLag','未积分余量','s'],['solverDt','内部步长','s'],['stepsRun','内部步数',''],['courantNumber','实际 CFL',''],['incidentWavelength','入射波长','m'],['frequency','源频率','Hz'],['widthMeters','实际开口/障碍宽','m'],['separationMeters','实际双缝中心距','m'],['transmittedWavelength','低速介质波长（理论）','m'],['transmittedSpeed','低速介质波速','m/s'],['maxAmplitude','实际全场峰值','u'],['screenDistance','壁至屏距离','m'],['averageStartTime','计划测量窗起点','s'],['screenAverageSamples','实际平均样本数',''],['screenAverageDuration','实际平均时长','s'],['centerScreenDisplacement','屏中心瞬时位移','u'],['centerScreenIntensity','屏中心均方位移','u²'],['peakScreenIntensity','屏上峰值均方位移','u²']] as const).filter(([k])=>['fieldTime','solverDt','courantNumber','screenAverageSamples','centerScreenIntensity'].includes(k)||telemetry.observables[k]!==undefined).map(([k,label,unit])=>{const value=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'ripple-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof value==='number'&&Number.isFinite(value)?(['stepsRun','screenAverageSamples'].includes(k)?value.toFixed(0):['solverDt','fieldLag','centerScreenIntensity','peakScreenIntensity'].includes(k)?value.toFixed(5):value.toFixed(3))+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">u 为归一化标量位移；⟨u²⟩ 为有限测量窗均方值，并非能流或稳态证明。固定物理色标；海绵边界非无反射 PML。</div>

</section>
        ) : plugin.meta.id==='wave-vibration-coupling' ? (
          <section data-testid="wave-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>
  <div data-testid="wave-status" className="font-semibold">{params.mode==='doppler'?(telemetry.observables.probeSampleDefined===0?'源点/焦散 · 无定义':(telemetry.observables.arrivalCount??0)===0?'波尚未到达固定接收点':(telemetry.observables.arrivalCount??0)>1?'双分支叠加 · 无单一接收频率':'单支延迟接收'):params.mode==='interference'?'已到达波源 '+(telemetry.observables.activeCount??0)+'/2':params.mode==='standing'?'驻波 · 固定空间包络':'行波 · 固定质点'}</div>
  {([['waveSpeed','波速 c','m/s'],['probeY','实际位移 yP','m'],['probeVy','实际振动速度 vy','m/s'],['probeAy','实际振动加速度 ay','m/s²'],['analyticalAmplitude','局部振幅','m'],['spatialSlope','有符号空间斜率',''],['arrivalTime','首次到达时间','s'],['signedPathDifference','有符号波程差 r₂−r₁','m'],['phaseAtProbeDeg','两源到齐后的相差','°'],['sourceSpeed','波源速度','m/s'],['localFrequencyHz','单支接收频率','Hz'],['machAngleDeg','马赫半顶角','°'],['emittedCount','累计发射标记数','']] as const).filter(([k])=>['waveSpeed','probeY','probeVy','probeAy'].includes(k)||k==='localFrequencyHz'&&params.mode==='doppler'||telemetry.observables[k]!==undefined).map(([k,label,unit])=>{const v=telemetry.observables[k];return <div key={k} className="flex justify-between gap-2"><span>{label}</span><span data-testid={'wave-'+k} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?v.toFixed(k==='emittedCount'?0:3)+(unit?' '+unit:''):'—'}</span></div>;})}
  <div className="text-[10px]">{params.mode==='doppler'?'等幅标量信号；不含声压、扩散衰减或真实激波强度。':params.mode==='interference'?'瞬时位移颜色不等于稳定振幅。只有两波到达处有稳定条纹。':params.mode==='standing'?'包络为 ±2A|sin(kx)|，横坐标 x 与时间 t 不可混用。':'传播方向不是质点振动方向；起振前静止。'}</div>

</section>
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
          <section data-testid="f12-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f12-'+c.key} className="tabular-nums">{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(3):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='minkowski-relativity'?'等比例时空坐标；理想瞬时折返；无运行时钟。':'有限反射盒；左中右占据概率，不是即时 R/T。'}</div></section>
        ) : plugin.meta.id==='comp-chaos-normal-coriolis' && plugin.getTelemetryChannels ? (
          <section data-testid="f11-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f11-'+c.key} className="tabular-nums">{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(3):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='normal-modes'?'等质量；独立本征模能量守恒。':params.mode==='coriolis-disk'?'无界自由平面，参考圆不代表碰撞边界。':'独立邻近轨线；主值角距不是李雅普诺夫指数。'}</div></section>
        ) : plugin.meta.id==='stse-gravity-assist-rendezvous' && plugin.getTelemetryChannels ? (
          <section data-testid="f07-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f07-'+c.key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(c.key==='planetFrameSpeedRelErr'?v.toExponential(3):v.toFixed(4))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">归一化教学近似；非真实任务轨迹、非交会对接判据。</div></section>
        ) : plugin.meta.id==='stse-em-launch-regen-brake' && params.mode==='regen-brake' && plugin.getTelemetryChannels ? (
          <section data-testid="f06-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}><div className="font-semibold">等效再生制动 · 能量分账</div>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f06-'+c.key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(c.key==='ledgerResidualJ'?v.toExponential(3):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">等效负载能量不等于真实电池储能；纯电磁阻尼仅渐近趋零。</div></section>
        ) : plugin.meta.id==='modern-nuclear-recoil-decay' && plugin.getTelemetryChannels ? (
          <section data-testid="f05-readouts" data-sample-time={telemetry.t} className="space-y-1 text-xs" style={{color:'var(--pf-text-muted)'}}>{plugin.getTelemetryChannels(params).map(c=>{const v=telemetry.observables[c.key];return <div key={c.key} className="flex justify-between gap-2"><span>{c.label}</span><span data-testid={'f05-'+c.key} className="tabular-nums" style={{color:'var(--pf-text)'}}>{typeof v==='number'&&Number.isFinite(v)?(Math.abs(v)>0&&Math.abs(v)<.001?v.toExponential(4):v.toFixed(3))+(c.unit?' '+c.unit:''):'—'}</span></div>;})}<div className="text-[10px]">{params.mode==='cloud-chamber-recoil'?(params.decayKind==='beta-minus'?'β⁻：反中微子能量趋零的端点理想化。':'α：理想静止母核二体运动。')+' 半径为数值拟合；示意标记不按实物尺寸。':params.mode==='half-life-mc'?'样本数与理论期望不同；固定种子可复现。':'仅抽象期望示意。'}</div></section>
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

        {(extraFields.length > 0 || telemetry.invariants.length > 0 || visibleLayers.length > 0) && (
          <details className="rounded-xl border border-white/10 bg-slate-950/35 px-2.5">
            <summary className="cursor-pointer list-none py-2 text-[11px] font-medium text-slate-400 hover:text-slate-200">更多参数与图层 <span className="float-right">⌄</span></summary>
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
    </aside>
  );
};
