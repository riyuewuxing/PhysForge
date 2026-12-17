import { emDevicesStoryDecks } from './storyDecks.js';
import { flightReadout } from './particleFlight.js';
import { cyclotronReadout, cyclotronHistory, CYCL_DISPLAY_RADIUS } from './cyclotronFlight.js';
import { deviceTeachingMark, deviceDiagramPoint, getDeviceSchematic, deeOutline, deviceCueColor, deviceClassroomGeometry, placeMhdLoadCaption, placeMhdDuctCaption } from './deviceGeometry.js';
import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import { createWorldMapper, defineSimulationPlugin, type ControlHandle, type DirectScalarGroup, type DiagramPrimitive, type ParamFieldSpec } from '@physforge/sim-sdk';
import { emDevicesPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  isSensorDevice,
  sensorReadout,
  createInitialState,
  stepEmDevices,
  type EmDevicesParams,
  type EmDevicesState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<EmDevicesParams>[] = [
  {
    key: 'device',
    kind: 'select',
    label: '电磁器件模块',
    defaultValue: 'cyclotron',
    options: [
      { value: 'velocity-selector', label: '速度选择器 (v = E/B)' },
      { value: 'mass-spectrometer', label: '质谱仪 (R = mv/qB)' },
      { value: 'cyclotron', label: '回旋加速器 (E_km)' },
      { value: 'hall-sensor', label: '霍尔元件 (U_H = IB/nqd)' },
      { value: 'mhd-generator', label: '磁流体发电机 (R=r 峰)' },
      { value: 'em-flowmeter', label: '电磁流量计 (Q = πDU/4B)' }
    ]
  },
  { key: 'eFieldVPerM', kind: 'number', label: '电场强度 E', unit: 'V/m', defaultValue: 2e5, min: 1e4, max: 5e5, step: 1e4 },
  { key: 'bFieldT', kind: 'number', label: '主磁场 B', unit: 'T', defaultValue: 1.5, min: 0.2, max: 4.0, step: 0.1 },
  { key: 'bDeflectT', kind: 'number', label: '偏转磁场 B₂', unit: 'T', defaultValue: 0.5, min: 0.2, max: 2.0, step: 0.1 },
  { key: 'particleSpeedMps', kind: 'number', label: '入射/流速 v', unit: 'm/s', defaultValue: 2e5, min: 100, max: 4e5, step: 100 },
  { key: 'chargeC', kind: 'number', label: '粒子电荷 q', unit: 'C', defaultValue: 1.602176634e-19, min: 1e-20, max: 1e-18, step: 1e-20 },
  { key: 'massKg', kind: 'number', label: '粒子质量 m', unit: 'kg', defaultValue: 1.67262192369e-27, min: 1e-28, max: 1e-25, step: 1e-28 },
  { key: 'cyclotronRadiusM', kind: 'number', label: 'D 形盒半径 R_max', unit: 'm', defaultValue: 0.45, min: 0.15, max: 1.2, step: 0.05 },
  { key: 'cyclotronVoltageV', kind: 'number', label: '加速高频电压 U', unit: 'V', defaultValue: 25000, min: 5000, max: 60000, step: 5000 },
  { key: 'relativisticDetune', kind: 'boolean', label: '启用相对论质速失谐', defaultValue: false },
  { key: 'hallCurrentA', kind: 'number', label: '霍尔控制电流 I', unit: 'A', defaultValue: 3.0, min: 0.5, max: 8.0, step: 0.5 },
  { key: 'hallDensityPerM3', kind: 'number', label: '载流子浓度 n', unit: '/m³', defaultValue: 2e24, min: 1e22, max: 1e26, step: 1e22 },
  { key: 'hallThicknessM', kind: 'number', label: '元件厚度 d', unit: 'm', defaultValue: 0.0005, min: 0.0002, max: 0.003, step: 0.0001 },
  {
    key: 'carrierType',
    kind: 'select',
    label: '载流子类型',
    defaultValue: 'electron',
    options: [
      { value: 'electron', label: '电子 (N 型, q=-e)' },
      { value: 'hole', label: '空穴 (P 型, q=+e)' }
    ]
  },
  { key: 'mhdDuctWidthM', kind: 'number', label: 'MHD 通道极间距 d', unit: 'm', defaultValue: 0.4, min: 0.1, max: 1.0, step: 0.05 },
  { key: 'mhdDuctAreaM2', kind: 'number', label: 'MHD 极板面积 S', unit: 'm²', defaultValue: 0.1, min: 0.02, max: 0.5, step: 0.02 },
  { key: 'mhdPlasmaResOhmM', kind: 'number', label: '等离子体电阻率 ρ', unit: 'Ω·m', defaultValue: 0.2, min: 0.05, max: 1.0, step: 0.05 },
  { key: 'mhdLoadOhm', kind: 'number', label: '外电路负载电阻 R', unit: 'Ω', defaultValue: 0.8, min: 0.1, max: 3.0, step: 0.1 },
  { key: 'flowDiameterM', kind: 'number', label: '流量计管径 D', unit: 'm', defaultValue: 0.2, min: 0.05, max: 0.6, step: 0.05 }
];

function snapDeviceInput(raw:number,min:number,max:number,step:number):number|undefined{
  if(![raw,min,max,step].every(Number.isFinite)||step<=0||min>max)return undefined;
  const bounded=Math.max(min,Math.min(max,raw)),decimals=(String(step).split('.')[1]??'').length;
  return Number((min+Math.round((bounded-min)/step)*step).toFixed(decimals));
}
/** Do not rewrite an integrated beam, cyclotron, or sensor history through an initial-input drag. */
function isDirectInitialDeviceState(state:EmDevicesState):boolean{
  return Number.isFinite(state.t)&&state.t===0;
}

/** KaTeX-friendly notation for microscopic and macroscopic SI readouts. */
function scientificLatex(value: number): string {
  if (!Number.isFinite(value)) return '\\text{未定义}';
  if (value === 0) return '0';
  const [mantissa, exponent] = value.toExponential(3).split('e');
  if (mantissa === undefined || exponent === undefined) return '\\text{未定义}';
  return Number(exponent) === 0 ? mantissa : `${mantissa}\\times10^{${Number(exponent)}}`;
}

const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "velocity-selector",
    "title": "正交电磁速度选择器（电磁力平衡）",
    "latex": "v_s=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=eFieldVPerM}{E}}}{\\htmlClass{pf-live-var}{\\htmlData{param=bFieldT}{B}}}",
    "bindings": [
      {
        "tokenKey": "eFieldVPerM",
        "paramKey": "eFieldVPerM",
        "label": "电场强度 E",
        "unit": "V/m",
        "min": 10000,
        "max": 500000,
        "step": 10000,
        "precision": 0
      },
      {
        "tokenKey": "bFieldT",
        "paramKey": "bFieldT",
        "label": "主磁场 B",
        "unit": "T",
        "min": 0.2,
        "max": 4,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "device": [
        "velocity-selector"
      ]
    }
  },
  {
    "id": "cyclotron-energy",
    "title": "经典回旋加速器极限动能（非相对论）",
    "latex": "E_{\\max}=\\allowbreak\\frac{q^2 \\htmlClass{pf-live-var}{\\htmlData{param=bFieldT}{B}}^2 \\htmlClass{pf-live-var}{\\htmlData{param=cyclotronRadiusM}{R}}^2}{2m}",
    "bindings": [
      {
        "tokenKey": "bFieldT",
        "paramKey": "bFieldT",
        "label": "主磁场 B",
        "unit": "T",
        "min": 0.2,
        "max": 4,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "cyclotronRadiusM",
        "paramKey": "cyclotronRadiusM",
        "label": "D 形盒半径 R_max",
        "unit": "m",
        "min": 0.15,
        "max": 1.2,
        "step": 0.05,
        "precision": 2
      }
    ],
    "when": {
      "device": [
        "cyclotron"
      ]
    }
  },
  {
    "id": "cyclotron-gap-energy",
    "title": "同步过狭缝的单次能量增量",
    "latex": "\\Delta K=|q|\\htmlClass{pf-live-var}{\\htmlData{param=cyclotronVoltageV}{U}}",
    "bindings": [
      {
        "tokenKey": "cyclotronVoltageV",
        "paramKey": "cyclotronVoltageV",
        "label": "加速高频电压 U",
        "unit": "V",
        "min": 5000,
        "max": 60000,
        "step": 5000,
        "precision": 0
      }
    ],
    "when": {
      "device": [
        "cyclotron"
      ]
    }
  },
  {
    "id": "spectrometer-radius",
    "title": "质谱仪偏转磁场中的经典回旋半径",
    "latex": "r=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=massKg}{m}}\\htmlClass{pf-live-var}{\\htmlData{param=particleSpeedMps}{v}}}{\\htmlClass{pf-live-var}{\\htmlData{param=chargeC}{q}}\\htmlClass{pf-live-var}{\\htmlData{param=bDeflectT}{B_2}}}",
    "bindings": [
      {
        "tokenKey": "massKg",
        "paramKey": "massKg",
        "label": "粒子质量 m",
        "unit": "kg",
        "min": 1e-28,
        "max": 1e-25,
        "step": 1e-28,
        "precision": 3
      },
      {
        "tokenKey": "particleSpeedMps",
        "paramKey": "particleSpeedMps",
        "label": "入射/流速 v",
        "unit": "m/s",
        "min": 100,
        "max": 400000,
        "step": 100,
        "precision": 0
      },
      {
        "tokenKey": "chargeC",
        "paramKey": "chargeC",
        "label": "粒子电荷 q",
        "unit": "C",
        "min": 1e-20,
        "max": 1e-18,
        "step": 1e-20,
        "precision": 3
      },
      {
        "tokenKey": "bDeflectT",
        "paramKey": "bDeflectT",
        "label": "偏转磁场 B₂",
        "unit": "T",
        "min": 0.2,
        "max": 2,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "device": [
        "mass-spectrometer"
      ]
    }
  },
  {
    "id": "hall-voltage",
    "title": "霍尔电压（下−上，q_c=±e）",
    "latex": "U_H=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=hallCurrentA}{I}}\\htmlClass{pf-live-var}{\\htmlData{param=bFieldT}{B}}}{\\htmlClass{pf-live-var}{\\htmlData{param=hallDensityPerM3}{n}}q_c\\htmlClass{pf-live-var}{\\htmlData{param=hallThicknessM}{d}}}",
    "bindings": [
      {
        "tokenKey": "hallCurrentA",
        "paramKey": "hallCurrentA",
        "label": "霍尔控制电流 I",
        "unit": "A",
        "min": 0.5,
        "max": 8,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "bFieldT",
        "paramKey": "bFieldT",
        "label": "主磁场 B",
        "unit": "T",
        "min": 0.2,
        "max": 4,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "hallDensityPerM3",
        "paramKey": "hallDensityPerM3",
        "label": "载流子浓度 n",
        "unit": "/m³",
        "min": 1e+22,
        "max": 1e+26,
        "step": 1e+22,
        "precision": 3
      },
      {
        "tokenKey": "hallThicknessM",
        "paramKey": "hallThicknessM",
        "label": "元件厚度 d",
        "unit": "m",
        "min": 0.0002,
        "max": 0.003,
        "step": 0.0001,
        "precision": 4
      }
    ],
    "when": {
      "device": [
        "hall-sensor"
      ]
    }
  },
  {
    "id": "mhd-emf",
    "title": "磁流体发电机开路电动势",
    "latex": "\\mathcal E=\\htmlClass{pf-live-var}{\\htmlData{param=bFieldT}{B}}\\htmlClass{pf-live-var}{\\htmlData{param=mhdDuctWidthM}{d}}\\htmlClass{pf-live-var}{\\htmlData{param=particleSpeedMps}{v}}",
    "bindings": [
      {
        "tokenKey": "bFieldT",
        "paramKey": "bFieldT",
        "label": "主磁场 B",
        "unit": "T",
        "min": 0.2,
        "max": 4,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "mhdDuctWidthM",
        "paramKey": "mhdDuctWidthM",
        "label": "MHD 通道极间距 d",
        "unit": "m",
        "min": 0.1,
        "max": 1,
        "step": 0.05,
        "precision": 2
      },
      {
        "tokenKey": "particleSpeedMps",
        "paramKey": "particleSpeedMps",
        "label": "入射/流速 v",
        "unit": "m/s",
        "min": 100,
        "max": 400000,
        "step": 100,
        "precision": 0
      }
    ],
    "when": {
      "device": [
        "mhd-generator"
      ]
    }
  },
  {
    "id": "mhd-load-power",
    "title": "磁流体发电机外负载功率与内阻",
    "latex": "\\begin{aligned}r&=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=mhdPlasmaResOhmM}{\\rho}}\\htmlClass{pf-live-var}{\\htmlData{param=mhdDuctWidthM}{d}}}{\\htmlClass{pf-live-var}{\\htmlData{param=mhdDuctAreaM2}{S}}}\\\\P_R&=\\frac{\\mathcal E^2\\htmlClass{pf-live-var}{\\htmlData{param=mhdLoadOhm}{R}}}{(R+r)^2}\\end{aligned}",
    "bindings": [
      {
        "tokenKey": "mhdPlasmaResOhmM",
        "paramKey": "mhdPlasmaResOhmM",
        "label": "等离子体电阻率 ρ",
        "unit": "Ω·m",
        "min": 0.05,
        "max": 1,
        "step": 0.05,
        "precision": 2
      },
      {
        "tokenKey": "mhdDuctWidthM",
        "paramKey": "mhdDuctWidthM",
        "label": "MHD 通道极间距 d",
        "unit": "m",
        "min": 0.1,
        "max": 1,
        "step": 0.05,
        "precision": 2
      },
      {
        "tokenKey": "mhdDuctAreaM2",
        "paramKey": "mhdDuctAreaM2",
        "label": "MHD 极板面积 S",
        "unit": "m²",
        "min": 0.02,
        "max": 0.5,
        "step": 0.02,
        "precision": 2
      },
      {
        "tokenKey": "mhdLoadOhm",
        "paramKey": "mhdLoadOhm",
        "label": "外电路负载电阻 R",
        "unit": "Ω",
        "min": 0.1,
        "max": 3,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "device": [
        "mhd-generator"
      ]
    }
  },
  {
    "id": "flowmeter-rate",
    "title": "电磁流量计体积流量与开路电压（下−上）",
    "latex": "\\begin{aligned}Q&=\\frac{\\pi \\htmlClass{pf-live-var}{\\htmlData{param=flowDiameterM}{D}}^2 \\htmlClass{pf-live-var}{\\htmlData{param=particleSpeedMps}{v}}}{4}\\\\U&=\\htmlClass{pf-live-var}{\\htmlData{param=bFieldT}{B}}Dv\\end{aligned}",
    "bindings": [
      {
        "tokenKey": "flowDiameterM",
        "paramKey": "flowDiameterM",
        "label": "流量计管径 D",
        "unit": "m",
        "min": 0.05,
        "max": 0.6,
        "step": 0.05,
        "precision": 2
      },
      {
        "tokenKey": "particleSpeedMps",
        "paramKey": "particleSpeedMps",
        "label": "入射/流速 v",
        "unit": "m/s",
        "min": 100,
        "max": 400000,
        "step": 100,
        "precision": 0
      },
      {
        "tokenKey": "bFieldT",
        "paramKey": "bFieldT",
        "label": "主磁场 B",
        "unit": "T",
        "min": 0.2,
        "max": 4,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "device": [
        "em-flowmeter"
      ]
    }
  }
];
function computeS02DefaultView(params: EmDevicesParams, viewport: { width: number; height: number }) {
  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const base = Math.max(1, 0.24 * Math.min(w, h));
  const availW = 0.62 * w;
  const availH = 0.62 * h;
  const bounds = params.device === 'cyclotron'
    ? { minX: -1.45, maxX: 1.48, minY: -1.22, maxY: 1.32 }
    : params.device === 'mass-spectrometer'
      ? { minX: -1.52, maxX: 1.48, minY: -1.25, maxY: 0.72 }
      : { minX: -1.78, maxX: 1.48, minY: -1.28, maxY: 1.44 };
  const ppm = Math.max(
    0.55 * base,
    Math.min(1.65 * base, Math.min(availW / (bounds.maxX - bounds.minX), availH / (bounds.maxY - bounds.minY)))
  );
  const scale = ppm / base;
  const cxScreen = 0.42 * w;
  const cyScreen = 0.48 * h;
  const cxWorld = 0.5 * (bounds.minX + bounds.maxX);
  const cyWorld = 0.5 * (bounds.minY + bounds.maxY);
  return {
    scale,
    offsetRatioX: (cxScreen - 0.45 * w - cxWorld * ppm) / w,
    offsetRatioY: (cyScreen - 0.5 * h + cyWorld * ppm) / h
  };
}

export const stseEmDevicesSuitePlugin = Object.assign(defineSimulationPlugin<EmDevicesParams, EmDevicesState>({
  meta: {
    id: 'stse-em-devices-suite',
    title: '现代电磁科技器件集成台 (S02)',
    textbookRef: '人教版 选择性必修二 第一章 · 电磁六大科技器件集成',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  renderMode: 'hybrid',
  defaultView: {
    scale: (p, v) => computeS02DefaultView(p, v).scale,
    offsetRatioX: (p, v) => computeS02DefaultView(p, v).offsetRatioX,
    offsetRatioY: (p, v) => computeS02DefaultView(p, v).offsetRatioY
  },
  paramSchema,
  presets: emDevicesPresets,
  engine: {
    createInitialState,
    step: stepEmDevices,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'main', label: '电磁器件工作原理动态视图', defaultVisible: true }
  ],
  telemetryChannels: [
    { key: 'selectedSpeed', label: '选择速度 E/B', unit: 'm/s', color: '#38bdf8' },
    { key: 'hallVoltageMv', label: '霍尔电压 U_H', unit: 'mV', color: '#f59e0b' },
    { key: 'mhdOutputWatt', label: 'MHD 输出功率', unit: 'W', color: '#4ade80' },
    { key: 'flowVoltageMv', label: '流量计感生电压', unit: 'mV', color: '#a855f7' },
    { key:'cyclotronEnergyJ', label:'回旋粒子当前动能', unit:'J', color:'#fbbf24' },
    { key:'cyclotronPhaseSlipRad', label:'过缝相位差', unit:'rad', color:'#c084fc' },
    { key:'particleSpeedMps',label:'粒子实际速率',unit:'m/s',color:'#4ade80' },
    { key:'spectrometerRadiusM',label:'质谱偏转半径',unit:'m',color:'#fbbf24' },
    { key:'hallCurrentA',label:'霍尔控制电流',unit:'A',color:'#4ade80' },
    { key:'mhdLoadCurrentA',label:'MHD 负载电流',unit:'A',color:'#fbbf24' },
    { key:'mhdTerminalVoltageV',label:'MHD 端电压',unit:'V',color:'#38bdf8' },
    { key:'flowRateM3ps',label:'体积流量',unit:'m³/s',color:'#4ade80' }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'stse-em-devices-suite',
      title: '现代电磁器件集成台',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<EmDevicesParams>
  },
  exportDiagramIR: (state, params) => {
    const diagram = getDeviceSchematic(params.device,params);
    const primitives: DiagramPrimitive[] = [];
    for (const part of diagram.parts) {
      if (part.kind === 'dee') primitives.push({ kind:'polyline', points:deeOutline(part), closed:true });
      else primitives.push({ kind:'rect', x:part.x-part.width/2, y:part.y-part.height/2,
        width:part.width,height:part.height, hatch:part.material==='rail' });
    }
    for (const p of diagram.fields) primitives.push({kind:'fieldMarker',x:p.x,y:p.y,symbol:'dot',radius:0.04});
    // Print-only caption placement: physical apparatus and arrow endpoints stay unchanged.
    for (const cue of diagram.cues) {
      const hallDrift=cue.id==='hall-carrier-drift';
      primitives.push({kind:'arrow',x1:cue.x,y1:cue.y,x2:cue.x+cue.dx,y2:cue.y+cue.dy,...(hallDrift?{}:{label:cue.label})});
      if(hallDrift)primitives.push({kind:'text',x:-.10,y:-.18,text:cue.label,align:'middle',svgFontSize:16});
    }
    for (const label of diagram.labels) {
      if(label.text==='RF'&&state.cyclotron&&Math.abs(state.cyclotron.rfVoltageV)>1e-6)continue;
      const terminal=isSensorDevice(params.device)&&/^(上|下) /.test(label.text);
      primitives.push({kind:'text',...label,...(terminal?{x:1.35}:{}),align:'middle',svgFontSize:16});
    }
    if(state.cyclotron){
      const history=cyclotronHistory(params,state.cyclotron);
      for(const arc of history)primitives.push({kind:'trajectory',points:arc.points.map(v=>deviceDiagramPoint(v.x,v.y)),strokeWidth:0.6});
      if(history.length)primitives.push({kind:'text',x:-0.25,y:-1.08,text:'细线：抽样历史圆弧；粗线：最近实际轨迹',align:'middle',svgFontSize:16});
    }
    primitives.push({kind:'trajectory',points:state.trail.slice(-121).map(p=>deviceDiagramPoint(p.x,p.y)),strokeWidth:1.5});
    if(state.cyclotron){
      const sign=Math.sign(state.cyclotron.rfVoltageV);
      if(Math.abs(state.cyclotron.rfVoltageV)>1e-6)primitives.push({kind:'arrow',x1:-0.25-sign*0.13,y1:1.04,x2:-0.25+sign*0.13,y2:1.04,label:'RF'});
    }
    const position=deviceDiagramPoint(state.particlePos.x,state.particlePos.y);
    primitives.push({kind:'circle',cx:position.x,cy:position.y,r:0.035,fill:true});
    // Keep quantitative state and sign convention, but use two real text
    // lines instead of shrinking the entire SVG to accommodate one caption.
    const summary=state.flight?flightReadout(state.flight):state.cyclotron?cyclotronReadout(params,state.cyclotron):isSensorDevice(params.device)?sensorReadout(state,params):'归一化原理示意（不按 SI 尺度）';
    const segments=summary.split(' · '),middle=Math.ceil(segments.length/2);
    const lines=[segments.slice(0,middle).join(' · '),segments.slice(middle).join(' · ')].filter(Boolean);
    lines.forEach((text,i)=>primitives.push({kind:'text',x:0,y:-1.49-i*.21,text,align:'middle',svgFontSize:16}));
    return {
      width: 580, height: 510, viewBox: { minX: -2.05, minY: -1.88, maxX: 1.85, maxY: 1.6 },
      title: '现代电磁器件原理配图', primitives
    };
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    if (!activeLayers.has('main')) return;
    ctx.save();
    const m = createWorldMapper(viewport);
    // Screen-space classroom ink follows the real canvas, not its DPR or the world coordinates.
    const mark = deviceTeachingMark(viewport.width, viewport.height);
    const strokeScale = Math.max(1, mark * 0.85);
    const bodyPx = Math.round(12 * mark);
    const terminalPx = Math.round(14 * mark);
    const summaryPx = Math.round(14 * mark);
    const subPx = Math.round(11.5 * mark);
    const diagram = getDeviceSchematic(params.device,params);
    // Presentation palette is local to Canvas; keep the chalkboard, 3D and
    // exported diagram's semantic colors and geometry unchanged.
    const projector = viewport.theme === 'projector';
    const annotation = projector ? '#334155' : '#94a3b8';
    const magnetic = projector ? '#075985' : '#38bdf8';
    const electric = projector ? '#92400e' : '#fbbf24';
    const projectorCueColors = {
      electric: '#92400e', flow: '#047857', current: '#166534',
      'magnetic-force': '#be123c'
    } as const;

    ctx.strokeStyle = projector ? '#64748b' : 'rgba(148,163,184,0.35)';
    ctx.lineWidth = strokeScale;
    const bRailTop = m.toScreen(1.28, 0.6);
    const bRailBottom = m.toScreen(1.28, -0.6);
    const eRailTop = m.toScreen(-1.65, 0.6);
    const eRailBottom = m.toScreen(-1.65, -0.6);
    ctx.beginPath();
    ctx.moveTo(bRailTop.x, bRailTop.y);
    ctx.lineTo(bRailBottom.x, bRailBottom.y);
    if(params.device==='velocity-selector'){ctx.moveTo(eRailTop.x,eRailTop.y);ctx.lineTo(eRailBottom.x,eRailBottom.y);}
    ctx.stroke();

    // All hardware outlines share the same normalized footprint as the spatial stage and exported diagram.
    for (const part of diagram.parts) {
      ctx.strokeStyle = part.material==='copper'?(projector?'#b45309':'#d97706'):part.material==='glass'?(projector?'#475569':'#64748b'):(projector?'#475569':'#94a3b8');
      ctx.fillStyle = part.material==='copper'?'rgba(217,119,6,0.18)':part.material==='glass'?'rgba(56,189,248,0.035)':'rgba(148,163,184,0.12)';
      ctx.lineWidth=2*strokeScale;
      ctx.beginPath();
      if (part.kind==='dee') {
        deeOutline(part).forEach((p,i)=>{const q=m.toScreen(p.x,p.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});
        ctx.closePath();
      } else {
        const corner=m.toScreen(part.x-part.width/2,part.y+part.height/2);
        ctx.rect(corner.x,corner.y,m.len(part.width),m.len(part.height));
      }
      ctx.fill();ctx.stroke();
    }
    for (const field of diagram.fields) {
      const point=m.toScreen(field.x,field.y),radius=Math.max(3*mark,m.len(0.045));
      ctx.strokeStyle=magnetic;ctx.fillStyle=magnetic;ctx.lineWidth=1.25*strokeScale;
      ctx.beginPath();ctx.arc(point.x,point.y,radius,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.arc(point.x,point.y,1.5*mark,0,Math.PI*2);ctx.fill();
    }
    // In the 370×220 classroom file canvas, screen-sized labels no longer fit
    // inside the scale-mapped sketch. Keep the arrows/data at their physical coordinates.
    const shallowSchoolFrame=(!viewport.presentationReadoutArea&&viewport.width>=360&&viewport.width<=380&&viewport.height>=215&&viewport.height<=235) ||
      ((params.device==='hall-sensor'||params.device==='em-flowmeter')&&viewport.width>500&&viewport.height<=310);
    for (const cue of diagram.cues) {
      const a=m.toScreen(cue.x,cue.y),b=m.toScreen(cue.x+cue.dx,cue.y+cue.dy);
      const angle=Math.atan2(b.y-a.y,b.x-a.x),size=8*strokeScale;
      ctx.strokeStyle=projector?projectorCueColors[cue.kind]:deviceCueColor(cue.kind);ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=2*strokeScale;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      ctx.moveTo(b.x-size*Math.cos(angle-.45),b.y-size*Math.sin(angle-.45));ctx.lineTo(b.x,b.y);
      ctx.lineTo(b.x-size*Math.cos(angle+.45),b.y-size*Math.sin(angle+.45));ctx.stroke();
      ctx.font=`600 ${bodyPx}px system-ui, sans-serif`;
      // The MHD current arrow sits immediately below the presentation readout.
      // Label its right end instead of painting into the readout's second line.
      if(cue.id==='mhd-load-current'){
        ctx.fillText(cue.label,Math.max(a.x,b.x)+8*mark,(a.y+b.y)/2+4*mark);
      }else if(shallowSchoolFrame&&params.device==='hall-sensor'&&['hall-equilibrium-electric','hall-magnetic-force','hall-carrier-drift'].includes(cue.id)){
        // Use the two visible margins for the force/field names. The central
        // carrier-direction label stays over its own arrow, without covering either name.
        ctx.save();
        if(cue.id==='hall-carrier-drift'){
          if(viewport.width>500){
            ctx.textAlign='right';ctx.fillText(cue.label,m.toScreen(-1.31,0).x-6,m.toY(0)-23*mark);
          }else{
            ctx.textAlign='center';ctx.fillText(cue.label,(a.x+b.x)/2,(a.y+b.y)/2-8*mark);
          }
        }else{
          const left=cue.id==='hall-equilibrium-electric',end=diagram.parts.find(q=>q.id===(left?'hall-current-left':'hall-current-right'))!;
          const edge=m.toScreen(end.x+(left?-1:1)*end.width/2,end.y).x,gap=5*mark;
          ctx.textAlign=left?'right':'left';ctx.fillText(cue.label,edge+(left?-gap:gap),(a.y+b.y)/2-4*mark);
        }
        ctx.restore();
      }else{
        if(shallowSchoolFrame&&viewport.width>500&&params.device==='hall-sensor'&&cue.id==='hall-current'){
          ctx.save();ctx.textAlign='left';ctx.fillText(cue.label,Math.max(a.x,b.x)+8,(a.y+b.y)/2-6);ctx.restore();
        }else if(shallowSchoolFrame&&viewport.width>500&&params.device==='em-flowmeter'&&cue.id==='flowmeter-flow'){
          ctx.save();ctx.textAlign='right';ctx.fillText(cue.label,m.toScreen(-1.45,0).x-7,(a.y+b.y)/2+4);ctx.restore();
        }else{
          ctx.fillText(cue.label,(a.x+b.x)/2+6*mark,(a.y+b.y)/2-8*mark);
        }
      }
    }
    ctx.fillStyle=annotation;ctx.font=`${bodyPx}px system-ui, sans-serif`;ctx.textAlign='center';
    const measureInk=(text:string)=>{const q=ctx.measureText(text);return {left:q.actualBoundingBoxLeft,right:q.actualBoundingBoxRight,ascent:q.actualBoundingBoxAscent,descent:q.actualBoundingBoxDescent};};
    for (const label of diagram.labels) {
      const p=m.toScreen(label.x,label.y);
      const terminal=/^(上|下) /.test(label.text);
      ctx.fillStyle=terminal?(projector?'#0f172a':'#f8fafc'):annotation;
      ctx.font=terminal?`bold ${terminalPx}px system-ui, sans-serif`:`${bodyPx}px system-ui, sans-serif`;
      let baseline=p.y;
      if(shallowSchoolFrame && viewport.width>500 && params.device==='hall-sensor' && label.text.startsWith('横向电势差')){
        // Upper terminal has a separate sign; never make it part of the U_H caption.
        const upper=diagram.labels.find(q=>q.text.startsWith('上 '));
        if(upper){
          ctx.save();ctx.font=`bold ${terminalPx}px system-ui, sans-serif`;const ascent=measureInk(upper.text).ascent;ctx.restore();
          baseline=Math.min(baseline,m.toScreen(upper.x,upper.y).y-ascent-measureInk(label.text).descent-5*mark);
        }
      }
      if(shallowSchoolFrame && viewport.width>500 && params.device==='hall-sensor' && terminal){
        const pen=measureInk(label.text);
        baseline=label.text.startsWith('上 ')?m.toY(.375)-pen.descent-3:m.toY(-.375)+pen.ascent+2;
      }
      // Keep the cyclotron hardware caption separate from the two live readout lines.
      // This is a Canvas-only placement; the shared 3D/export geometry stays unchanged.
      if(params.device==='cyclotron'&&label.text.startsWith('D 形盒')&&viewport.presentationReadoutArea){
        baseline=Math.max(baseline,viewport.presentationReadoutArea.top+summaryPx+subPx+22);
      }
      if((params.device==='mhd-generator'||params.device==='em-flowmeter')&&label.text.startsWith('下 ')){
        // Clear the actual lower electrode and its conductor, in CSS pixels.
        // Leave the shared world geometry (including 3D and DiagramIR) intact.
        const electrode=diagram.parts.find(part=>part.id===(params.device==='mhd-generator'?'mhd-electrode-lower':'flowmeter-lower-electrode'));
        if(electrode){
          const edge=m.toScreen(label.x,electrode.y-electrode.height/2).y;
          baseline=edge+ctx.measureText(label.text).actualBoundingBoxAscent+4*mark;
        }
      }
      if(shallowSchoolFrame&&params.device==='em-flowmeter'&&(label.text.startsWith('圆管截面')||label.text.startsWith('U=V'))){
        // The lower electrode is followed by a polarity glyph and two actual captions.
        // Stack by measured font ink; world-space y spacing alone is only 11–12 CSS px here.
        const electrode=diagram.parts.find(q=>q.id==='flowmeter-lower-electrode');
        const terminal=diagram.labels.find(q=>q.text.startsWith('下 ')),first=diagram.labels.find(q=>q.text.startsWith('圆管截面'));
        if(electrode&&terminal&&first){
          const edge=m.toScreen(electrode.x,electrode.y-electrode.height/2).y;
          ctx.save();ctx.font=`bold ${terminalPx}px system-ui, sans-serif`;
          const t=measureInk(terminal.text);ctx.restore();
          const f=measureInk(first.text),current=measureInk(label.text),gap=3*mark;
          const terminalBottom=edge+t.ascent+4*mark+t.descent;
          const firstBase=Math.max(m.toScreen(first.x,first.y).y,terminalBottom+gap+f.ascent);
          baseline=label===first?firstBase:Math.max(baseline,firstBase+f.descent+gap+current.ascent);
        }
      }
      let x=p.x;
      if(shallowSchoolFrame&&viewport.width>500&&params.device==='hall-sensor'&&terminal)x=m.toScreen(.35,0).x;
      if(params.device==='mhd-generator'&&(label.text==='外负载 R'||label.text==='导电流体通道')){
        const ink=measureInk(label.text),gap=Math.max(3,3*mark);
        const part=(id:string)=>diagram.parts.find(q=>q.id===id)!;
        const polarity=diagram.labels.find(q=>q.text.startsWith(label.text==='外负载 R'?'上 ':'下 '))!;
        const terminalPoint=m.toScreen(polarity.x,polarity.y);
        ctx.save();ctx.font=`bold ${terminalPx}px system-ui, sans-serif`;const terminalInk=measureInk(polarity.text);ctx.restore();
        if(label.text==='外负载 R'){
          const load=part('mhd-load'),lead=part('mhd-lead-left'),current=diagram.cues.find(q=>q.id==='mhd-load-current');
          const q=placeMhdLoadCaption(p,ink,{arrowY:current?m.toScreen(current.x,current.y).y:null,loadTop:m.toScreen(load.x,load.y+load.height/2).y,loadBottom:m.toScreen(load.x,load.y-load.height/2).y,leadRight:m.toScreen(lead.x+lead.width/2,lead.y).x,upperTerminalLeft:terminalPoint.x-terminalInk.left,gap:gap+strokeScale});
          x=q.x;baseline=q.y;
        }else{
          const duct=part('mhd-duct'),electrode=part('mhd-electrode-lower');
          const edge=m.toScreen(electrode.x,electrode.y-electrode.height/2).y;
          const terminalBaseline=edge+terminalInk.ascent+4*mark;
          const q=placeMhdDuctCaption(p,ink,{ductLeft:m.toScreen(duct.x-duct.width/2,duct.y).x,electrodeBottom:edge,terminalLeft:terminalPoint.x-terminalInk.left,terminalBottom:terminalBaseline+terminalInk.descent,terminalBaseline,gap});
          x=q.x;baseline=q.y;
        }
      }
      ctx.fillText(label.text,x,baseline);
    }
    ctx.textAlign='left';

    // RF arrow above the actual gap; direction from the current RF voltage.
    if(state.cyclotron){
      const sign=Math.sign(state.cyclotron.rfVoltageV),a=m.toScreen(-0.25-sign*0.14,CYCL_DISPLAY_RADIUS+0.12),b=m.toScreen(-0.25+sign*0.14,CYCL_DISPLAY_RADIUS+0.12);
      if(Math.abs(state.cyclotron.rfVoltageV)>1e-6){
        ctx.strokeStyle=electric;ctx.lineWidth=2*strokeScale;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(b.x-sign*7*strokeScale,b.y-4*strokeScale);ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-sign*7*strokeScale,b.y+4*strokeScale);ctx.stroke();
      }
    }
    if(state.cyclotron){
      const history=cyclotronHistory(params,state.cyclotron);
      ctx.strokeStyle=projector?'#a16207':'rgba(251,191,36,0.46)';ctx.lineWidth=1.2*strokeScale;
      for(const arc of history){
        ctx.beginPath();arc.points.forEach((v,i)=>{const w=deviceDiagramPoint(v.x,v.y),q=m.toScreen(w.x,w.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});ctx.stroke();
      }
      if(history.length){const q=m.toScreen(-0.25,-1.08);ctx.textAlign='center';ctx.fillStyle=projector?'#334155':'#cbd5e1';ctx.font=`${subPx}px system-ui, sans-serif`;ctx.fillText(projector?'细线：抽样历史圆弧 · 粗线：最近实际轨迹':'浅色：抽样历史圆弧 · 亮色：最近实际轨迹',q.x,q.y);ctx.textAlign='left';}
    }
    // Draw particle trail & head
    if (state.trail.length > 1) {
      ctx.strokeStyle = state.cyclotron?(projector?'#78350f':'#ffd37a'):magnetic;
      ctx.lineWidth = (state.cyclotron?2.8:2.4)*strokeScale;
      if(state.cyclotron&&!projector){ctx.shadowColor='#f59e0b';ctx.shadowBlur=5;}
      ctx.beginPath();
      state.trail.forEach((p, idx) => {
        const world = deviceDiagramPoint(p.x,p.y);
        const point = m.toScreen(world.x,world.y);
        const sx = point.x;
        const sy = point.y;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();ctx.shadowBlur=0;
    }
    ctx.fillStyle = state.cyclotron?(projector?'#78350f':'#fff1c7'):params.device === 'hall-sensor' && params.carrierType === 'hole' ? (projector?'#be123c':'#f43f5e') : (projector?'#166534':'#4ade80');
    ctx.beginPath();
    const world = deviceDiagramPoint(state.particlePos.x,state.particlePos.y);
    const particle = m.toScreen(world.x,world.y);
    ctx.arc(particle.x, particle.y, Math.max(3.5*mark, m.len(0.03)), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = viewport.theme === 'projector' ? '#0f172a' : '#e2e8f0';
    ctx.font = `bold ${summaryPx}px ui-sans-serif, system-ui`;
    const summaryMap: Record<EmDevicesParams['device'], string> = {
      'velocity-selector': `速度选择器 v_sel = E/B = ${state.selectedSpeed.toFixed(0)} m/s`,
      'mass-spectrometer': `质谱仪偏转半径 R = ${state.spectrometerRadiusM.toExponential(3)} m`,
      'cyclotron': `当前 K=${((state.cyclotron?.energyJ??0)/1.602176634e-13).toFixed(3)} MeV · 理想经典上限 ${(state.cyclotronAnalyticalEnergyJ/1.602176634e-13).toFixed(3)} MeV`,
      'hall-sensor': `霍尔电压 U_H = ${(state.hallVoltageV * 1000).toFixed(4)} mV （下−上）`,
      'mhd-generator': `磁流体发电机 · P_R=${state.mhdOutputWatt.toFixed(0)} W · r=${state.mhdInternalOhm.toFixed(2)} Ω`,
      'em-flowmeter': `电磁流量计 · 开路测量 · 均匀流速理想模型`
    };
    ctx.textAlign = 'center';
    const area = viewport.presentationReadoutArea;
    const x = area ? (area.left + area.right) / 2 : viewport.width * 0.5;
    const y = area ? area.top + summaryPx : Math.max(28, summaryPx + 14);
    const paintReadout = (text: string, baseline: number) => {
      if (area) ctx.fillText(text, x, baseline, Math.max(1, area.right - area.left));
      else ctx.fillText(text, x, baseline);
    };
    const subtitle=state.flight?flightReadout(state.flight):state.cyclotron?cyclotronReadout(params,state.cyclotron):sensorReadout(state,params)+' · 示意慢放';
    const subFont=`${subPx}px system-ui, sans-serif`,subColor=viewport.theme==='projector'?'#475569':'#94a3b8';
    const shortStudioSensor=Boolean(area&&area.left<=24&&area.top<=24&&viewport.width>=330&&viewport.width<=350&&viewport.height>520&&viewport.height<=590);
    const narrowFileSensor=((!area&&viewport.width<=500&&viewport.height<=520)||shortStudioSensor)&&(params.device==='hall-sensor'||params.device==='em-flowmeter');
    let paintedInLeftColumn=false;
    if(narrowFileSensor){
      // Match the right-hand compact local editor lane. Word wrapping keeps
      // the complete measured summary above and to the left of actual ink.
      const left=shortStudioSensor&&area?Math.max(10,area.left):10,top=5,w=viewport.width-159-left;
      const bound=m.toY(deviceClassroomGeometry(params).bounds.maxY)-5;
      const wrap=(source:string)=>{
        const tokens=source.match(/\s+|[\u3400-\u9fff]|[^\s\u3400-\u9fff]+/gu)??[source];
        const rows:string[]=[];let line='';
        for(const part of tokens){
          if(line&&ctx.measureText(line+part).width>w){rows.push(line.trimEnd());line=part.trimStart();}
          else line+=part;
        }
        if(line.trim())rows.push(line.trimEnd());
        return rows;
      };
      // Flow's complete open-circuit readout is longer than the Hall line. On the
      // compact file canvas, keep the instrument identity as the short heading
      // and move every remaining title fact into the full, unchanged-value
      // subtitle before wrapping. This removes only duplicate "开路", not data.
      const shallowFileSensor=!area&&viewport.width>=360&&viewport.width<=380&&viewport.height>=215&&viewport.height<=235;
      const shortPanelSensor=shortStudioSensor||shallowFileSensor;
      const compactTitle=shortPanelSensor
        ? (params.device==='em-flowmeter'?'电磁流量计 · 开路测量':'霍尔电压 U_H（下−上）')
        : params.device==='em-flowmeter'?'电磁流量计':summaryMap[params.device];
      const compactSubtitle=params.device==='em-flowmeter'
        ? `开路测量 · 均匀流速理想模型 · ${subtitle.replace(/^开路\s+/,'')}`
        : subtitle;
      const titleFont=ctx.font,ink=ctx.fillStyle,titles=wrap(compactTitle);
      const titleFits=!shortStudioSensor||titles.every(line=>ctx.measureText(line).width<=w);
      ctx.font=subFont;
      // Preserve the very same formatted quantities and polarity. Breaking at their semantic
      // boundaries avoids a duplicated Hall number or repeated open-circuit label in a 170px column.
      // No number is recomputed from display geometry and the original long layout stays intact.
      const facts=subtitle.split(' · ');
      let brief:string[]|undefined;
      if(shortPanelSensor&&facts.at(-1)==='示意慢放'){
        if(params.device==='hall-sensor'&&facts.length===5)
          brief=[facts[0]+' · '+facts[1],facts[2]!,facts[3]+' · '+facts[4]];
        else if(params.device==='em-flowmeter'&&facts.length===4)
          brief=['均匀流速理想模型 · '+facts[2],facts[0]!.replace(/^开路\s+/,''),facts[1]+' · '+facts[3]];
      }
      const secondary=brief?brief.flatMap(wrap):wrap(compactSubtitle);
      const finalY=top+titles.length*(summaryPx+1)+secondary.length*(subPx+1)+2;
      if(w>=110&&titleFits&&titles.length>0&&secondary.length>0&&finalY<=bound&&
        secondary.every(line=>ctx.measureText(line).width<=w)){
        ctx.textAlign='left';ctx.font=titleFont;ctx.fillStyle=ink;
        titles.forEach((line,i)=>ctx.fillText(line,left,top+(i+1)*summaryPx+i));
        ctx.font=subFont;ctx.fillStyle=subColor;
        secondary.forEach((line,i)=>ctx.fillText(line,left,top+titles.length*(summaryPx+1)+2+(i+1)*subPx+i));
        paintedInLeftColumn=true;
      }else{ctx.font=titleFont;ctx.fillStyle=ink;}
    }
    if(!paintedInLeftColumn){
      paintReadout(summaryMap[params.device], y);
      ctx.font=subFont;ctx.fillStyle=subColor;
      paintReadout(subtitle, y + summaryPx + 5);
    }
    ctx.restore();
  },
  getDirectScalarGroups:(params,viewport)=>{
    type OwnerLane = {x:number;y:number;top:number;bottom:number;editorWidth?:number;measuredEditorLeft?:number};
    const groups:(DirectScalarGroup & {ownerLane?:OwnerLane})[]=[];
    // Hall/flow controls retain their real model anchors. At a narrow screen
    // the idle chip and its scrollable editor take only a blank local lane.
    const sensorLane=():OwnerLane|undefined=>{
      // Reserve real space beside the left terminal, not on top of the field,
      // voltage signs or drift arrows. These two classroom controls only.
      if(viewport && viewport.width>500 && (params.device==='hall-sensor'||params.device==='em-flowmeter')){
        const m=createWorldMapper(viewport);
        const hall=params.device==='hall-sensor';
        const left=m.toScreen(hall?-1.31:-1.45,0).x-(hall&&viewport.height<=310?36:0);
        if(hall&&left<130&&viewport.width>=900&&viewport.height>=500){
          // Narrow Web presentation: the formula occupies the far right.
          // The inner shelf is after the B rail, not over the semiconductor.
          const rail=m.toScreen(1.28,0).x,y=m.toY(0);
          const top=y-140,bottom=y-28;
          return {x:rail+4,y:y-6,top,bottom,editorWidth:116,measuredEditorLeft:rail+16};
        }
        if(left>=130){
          const short=viewport.height<=310,editorWidth=short?114:Math.min(184,left-31),y=m.toY(0),up=y>=245;
          const top=up?y-221:Math.max(6,y-115),bottom=up?y-30:y-25;
          if(bottom-top>=66){
            return {x:short?6:Math.max(6,left-editorWidth-21),y:y-6,top,bottom,editorWidth,measuredEditorLeft:short?18:left-editorWidth-9};
          }
        }
      }
      // The real short file canvas is 370×220, not the page's 390×640.
      // Its top/right shelf has the same visible height as the taller file's shelf.
      const shallowFile=viewport&&viewport.width>=360&&viewport.width<=380&&viewport.height>=215&&viewport.height<=235&&
        (params.device==='hall-sensor'||params.device==='em-flowmeter');
      if(!viewport||viewport.width>500||(viewport.height<250&&!shallowFile))return undefined;
      const m=createWorldMapper(viewport),b=deviceClassroomGeometry(params).bounds;
      const upper=m.toY(b.maxY)-9,lower=m.toY(b.minY)+12;
      const x=Math.max(8,viewport.width-160);
      // At narrow tall Web stages the lower lane overlaps the floating chart.
      // Prefer the measured blank band above the sensor schematic; the editor
      // scrolls within that band. Short standalone layouts keep their proven lane.
      if((params.device==='hall-sensor'||params.device==='em-flowmeter') && viewport.width>=330 && viewport.width<=350 &&
         viewport.height>=700 && viewport.height<=800 && upper>=140){
        const top=70,bottom=Math.min(upper,175);
        return {x,y:top+20,top,bottom,editorWidth:132};
      }
      if(viewport.height-195-lower>=148){
        const top=Math.max(10,lower);
        return {x,y:top+18,top,bottom:Math.min(top+185,viewport.height-195)};
      }
      if(upper>=66){
        const top=5,bottom=Math.min(upper,76);
        return {x,y:bottom-28,top,bottom,...(params.device==='hall-sensor'||params.device==='em-flowmeter'?{editorWidth:132}:{})};
      }
      return undefined;
    };
    const finiteKeys=(keys:readonly (keyof EmDevicesParams)[])=>keys.every(key=>{
      const value=params[key];return typeof value==='number'&&Number.isFinite(value);
    });
    const anchor=(partId:string)=>{
      const part=getDeviceSchematic(params.device,params).parts.find(item=>item.id===partId);
      return part&&Number.isFinite(part.x)&&Number.isFinite(part.y)?{x:part.x,y:part.y}:undefined;
    };
    if(params.device==='velocity-selector'||params.device==='mass-spectrometer'){
      const keys=['particleSpeedMps','chargeC','massKg'] as const;
      if(finiteKeys(keys)&&params.chargeC>0&&params.massKg>0){
        const initial=createInitialState(params),position=deviceDiagramPoint(initial.particlePos.x,initial.particlePos.y);
        if([position.x,position.y].every(Number.isFinite))
          groups.push({id:'beam-particle-inputs',label:'入射粒子 · v / q / m',keys,position,requiredLayer:'main'});
      }
    }else if(params.device==='cyclotron'){
      if(finiteKeys(['cyclotronVoltageV'])&&typeof params.relativisticDetune==='boolean'){
        // The location is the painted RF crossing above the actual D-gap, not the static D-radius sketch.
        groups.push({id:'cyclotron-rf-inputs',label:'RF 缝隙 · 加速电压 / 失谐',keys:['cyclotronVoltageV','relativisticDetune'],
          position:{x:-.25,y:CYCL_DISPLAY_RADIUS+.12},requiredLayer:'main'});
      }
    }else if(params.device==='hall-sensor'){
      const keys=['hallCurrentA','hallDensityPerM3','hallThicknessM'] as const,position=anchor('hall-semiconductor');
      if(position&&finiteKeys(keys)&&(params.carrierType==='electron'||params.carrierType==='hole'))
        {
          const ownerLane=sensorLane();
          groups.push({id:'hall-material-inputs',label:'霍尔元件 · I / n / d / 载流子',
            keys:[...keys,'carrierType'],position,requiredLayer:'main',ownerLane});
        }
    }else if(params.device==='mhd-generator'){
      const ductKeys=['particleSpeedMps','mhdDuctWidthM','mhdDuctAreaM2','mhdPlasmaResOhmM'] as const;
      const duct=anchor('mhd-duct');
      if(duct&&finiteKeys(ductKeys))
        groups.push({id:'mhd-channel-inputs',label:'导电流体通道 · v / d / S / ρ',keys:ductKeys,position:duct,requiredLayer:'main'});
      const load=anchor('mhd-load');
      if(load&&finiteKeys(['mhdLoadOhm']))
        groups.push({id:'mhd-load-input',label:'外负载电阻 R',keys:['mhdLoadOhm'],position:load,requiredLayer:'main'});
    }else if(params.device==='em-flowmeter'){
      const keys=['particleSpeedMps','flowDiameterM'] as const,position=anchor('flowmeter-pipe');
      if(position&&finiteKeys(keys))
        {
          const ownerLane=sensorLane();
          groups.push({id:'flowmeter-inputs',label:'测量管 · 流速 / 管径',
            keys,position,requiredLayer:'main',ownerLane});
        }
    }
    return groups;
  },
  getControlHandles:(state,params)=>{
    if(!isDirectInitialDeviceState(state)||![params.bFieldT,params.bDeflectT,params.eFieldVPerM].every(Number.isFinite))return [];
    const controlsDeflectionField=params.device==='mass-spectrometer',magneticMin=.2,
      magneticMax=controlsDeflectionField?2:4,magneticField=controlsDeflectionField?params.bDeflectT:params.bFieldT;
    const controls:ControlHandle[]=[{
      id:'device-b-field',label:`B=${magneticField.toFixed(1)} T`,
      position:{x:1.28,y:-.6+((magneticField-magneticMin)/(magneticMax-magneticMin))*1.2},
      hitSegment:{from:{x:1.28,y:-.6},to:{x:1.28,y:.6}},
      handleKind:'point',color:'#38bdf8',requiredLayer:'main',
      // Preserve the original B-rail calibration: y=−0.6…+0.6 maps to the full
      // device-appropriate schema range; non-finite pointer samples are a no-op.
      onDrag:(world):Record<string,number>=>{
        if(!Number.isFinite(world.x)||!Number.isFinite(world.y))return {};
        const value=snapDeviceInput(magneticMin+((world.y+.6)/1.2)*(magneticMax-magneticMin),magneticMin,magneticMax,.1);
        if(value===undefined)return {};
        return controlsDeflectionField?{bDeflectT:value}:{bFieldT:value};
      }
    }];
    if(params.device==='velocity-selector'){
      controls.push({
        id:'device-e-field',label:`E=${(params.eFieldVPerM/1e5).toFixed(1)}×10⁵ V/m`,
        position:{x:-1.65,y:-.6+((params.eFieldVPerM-1e4)/4.9e5)*1.2},
        hitSegment:{from:{x:-1.65,y:-.6},to:{x:-1.65,y:.6}},
        handleKind:'point',color:'#fbbf24',requiredLayer:'main',
        // Preserve the prior E-rail calibration and its 10⁴ V/m schema step.
        onDrag:(world):Record<string,number>=>{
          if(!Number.isFinite(world.x)||!Number.isFinite(world.y))return {};
          const value=snapDeviceInput(1e4+((world.y+.6)/1.2)*4.9e5,1e4,5e5,1e4);
          return value===undefined?{}:{eFieldVPerM:value};
        }
      });
    }
    return controls;
  },
  getForceVectors: (state, params) => {
    if(state.cyclotron){
      if(state.cyclotron.status!=='running')return [];
      const v=state.cyclotron.velocityMps,q=Math.abs(params.chargeC),B=params.bFieldT;
      return [{id:'cyclotron-magnetic-force',label:'F洛=qv×B（盒内）',origin:deviceDiagramPoint(state.particlePos.x,state.particlePos.y),force:{x:q*B*v.y,y:-q*B*v.x},color:'#38bdf8',category:'magnetic',unit:'N'}];
    }
    if (!state.flight || state.flight.status !== 'flying' || state.flight.region==='entry') return [];
    // chargeC is a positive particle charge; carrierType is specific to the Hall sensor.
    const charge = Math.abs(params.chargeC);
    const field = params.device === 'mass-spectrometer' ? params.bDeflectT : params.bFieldT;
    const origin = deviceDiagramPoint(state.particlePos.x,state.particlePos.y);
    const v=state.flight.velocityMps;
    const magneticForce={x:charge*field*v.y,y:-charge*field*v.x};
    if (params.device === 'velocity-selector') {
      return [
        {
          id: 'selector-electric-force',
          label: 'F电=qE',
          origin,
          force: { x: 0, y: charge * params.eFieldVPerM },
          color: '#fbbf24',
          category: 'electric',
          unit: 'N'
        },
        {
          id: 'selector-magnetic-force',
          label: 'F洛=qv×B',
          origin,
          force: magneticForce,
          color: '#38bdf8',
          category: 'magnetic',
          unit: 'N'
        }
      ];
    }
    return [{
      id: 'spectrometer-magnetic-force',
      label: 'F洛=qv×B',
      origin,
      force: magneticForce,
      color: '#38bdf8',
      category: 'magnetic',
      unit: 'N'
    }];
  },
  referenceFrames: [{
    id: 'carrier-particle',
    label: '粒子/载流子随动参考系',
    getOrigin: (state) => ({ x: -0.25 + state.particlePos.x * 0.7, y: state.particlePos.y * 0.7 }),
    getVelocity: (state) => ({ x: state.particleVel.x * 0.7, y: state.particleVel.y * 0.7 })
  }],
  formatFormulas: (state, params) => {
    const id = 'em-devices-law';
    switch (params.device) {
      case 'velocity-selector': return [{ id, label: '正交电磁场速度选择条件',
        latex: 'v_s=E/B',
        substitutedLatex: `v_s=${scientificLatex(state.selectedSpeed)}\\text{ m/s}` }];
      case 'mass-spectrometer': return [{ id, label: '质谱仪偏转磁场回旋半径',
        latex: 'r=\\frac{mv}{|q|B_2}',
        substitutedLatex: `r=${scientificLatex(state.spectrometerRadiusM)}\\text{ m}` }];
      case 'cyclotron': return [{ id, label: '理想经典上限 / 当前动能 / 终止预测（有限装置）',
        latex: '\\begin{gathered}K_{\\mathrm{lim}}=\\frac{q^2B^2R^2}{2m}\\\\\\Delta K=qU\\cos\\phi\\end{gathered}',
        substitutedLatex: `\\begin{aligned}K_{\\mathrm{lim}}&=${scientificLatex(state.cyclotronAnalyticalEnergyJ)}\\text{ J},\\\\K_{\\mathrm{now}}&=${scientificLatex(state.cyclotron?.energyJ??0)}\\text{ J},\\\\K_{\\mathrm{end}}&=${scientificLatex(state.cyclotronMaxEnergyJ)}\\text{ J},\\\\\\phi&=${(state.cyclotron?.phaseSlip??0).toFixed(3)}\\text{ rad}\\end{aligned}` }];
      case 'hall-sensor': return [{ id, label: '霍尔电势差 U_H=V下−V上（载流子电荷含符号）',
        latex: 'U_H=\\frac{IB}{nq_cd}',
        substitutedLatex: `U_H=${scientificLatex(state.hallVoltageV * 1000)}\\text{ mV}` }];
      case 'mhd-generator': return [{ id, label: '磁流体发电机输出功率与实际负载端电压',
        latex: 'P_R=\\frac{(Bdv)^2R}{(R+r)^2},\\allowbreak\\quad r=\\rho d/S',
        substitutedLatex: `\\begin{aligned}P_R&=${scientificLatex(state.mhdOutputWatt)}\\text{ W},\\\\r&=${state.mhdInternalOhm.toFixed(3)}\\ \\Omega,\\\\U_R&=${scientificLatex(state.mhdTerminalVoltageV)}\\text{ V},\\\\I_R&=${scientificLatex(state.mhdLoadCurrentA)}\\text{ A}\\end{aligned}` }];
      case 'em-flowmeter': return [{ id, label: '电磁流量计体积流量与开路电压 U=V下−V上',
        latex: 'Q=\\frac{\\pi D^2v}{4}\\allowbreak=\\frac{\\pi DU}{4B}',
        substitutedLatex: `\\begin{aligned}Q&=${scientificLatex(state.flowRateM3ps)}\\text{ m}^3/\\text{s},\\\\U&=${scientificLatex(state.flowVoltageV)}\\text{ V}\\end{aligned}` }];
    }
  }
}), { deviceClassroomGeometry, deviceTeachingMark, storyDecks: emDevicesStoryDecks, liveFormulas, spatial3D: { flattenPlane: 'xz' as const, defaultVisibleHeight: 3.4, sceneDepthRadius: 4, default3DAzimuthRad: 0.6, default3DPolarRad: 0.9 } });

export default stseEmDevicesSuitePlugin;
