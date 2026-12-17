import { isStockConstantForceTwoRod } from './stockConstantForce.js';
import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import {inductionScreenBounds,inductionBoundsFit,fitInductionViewport,resolveInductionSliceCamera,inductionAnnotationWidth,inductionCapacitorWindowLabels,isDrivenIdealSingleCapacitor,type InductionSafeRect} from './viewport.js';
import {drawInductionLabels,inductionSegmentBox,type InductionLabel} from './labelLayout.js';
import { inductionStoryDecks } from './storyDecks.js';
import { drawInductionRail,drawInductionRod,inductionArrowLength,inductionVisualPalette,inductionFieldLabel,inductionLabelSizes,inductionFixedLabelSizes,inductionSecondaryLabelSize } from './visualStyle.js';
import { rodDisplayX, inductionDiagramGeometry, inductionDiagramCurrent, inductionFieldPoints, inductionLoadDimensions } from './diagramGeometry.js';
export { rodDisplayX } from './diagramGeometry.js';
import {
  createWorldMapper,
  defineSimulationPlugin,
  drawGlowVectorArrow,
  type ControlHandle,
  type DiagramPrimitive,
  type DirectScalarGroup,
  type ParamFieldSpec
} from '@physforge/sim-sdk';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  getEffectiveL2,
  stepInduction,
  type InductionParams,
  type InductionState
} from './engine.js';

// This model has no external longitudinal force in the passive,
// horizontal, smooth unequal-rod lesson. The equal-width Story is separate.
function isPassiveUnequalResistiveRods(p:InductionParams):boolean{
  return p.rodMode==='double'&&p.circuitLoad==='resistor'&&
    Math.abs(p.railWidth-getEffectiveL2(p))>1e-10&&p.externalForce===0&&
    p.frictionMu===0&&(p.inclineDeg??0)===0;
}

/** Direct gestures edit initial inputs only; changing a parameter after integration would
 * silently rewrite the meaning of charge, impulse, work and event history. */
function isDirectInitialState(s:InductionState):boolean {
  return Number.isFinite(s.t)&&s.t===0&&s.events.length===0;
}
function snapDirectInput(raw:number,min:number,max:number,step:number):number|undefined {
  if(!Number.isFinite(raw)||!Number.isFinite(min)||!Number.isFinite(max)||!Number.isFinite(step)||step<=0)return undefined;
  const bounded=Math.max(min,Math.min(max,raw));
  const decimals=(String(step).split('.')[1]??'').length;
  return Number((min+Math.round((bounded-min)/step)*step).toFixed(decimals));
}

const EXTERNAL_RESISTOR_STEP_OHM = .1;

const paramSchema: readonly ParamFieldSpec<InductionParams>[] = [
  {
    key: 'rodMode',
    kind: 'select',
    label: '导轨与杆构型',
    options: [
      { label: '双杆联动切割（动量/共速）', value: 'double' },
      { label: '单杆切割（左端接负载）', value: 'single' }
    ],
    defaultValue: 'double'
  },
  {
    key: 'circuitLoad',
    kind: 'select',
    label: '电路负载（单杆模式）',
    options: [
      { label: '纯电阻负载 R', value: 'resistor' },
      { label: '电容器负载 C（储能充电）', value: 'capacitor' },
      { label: '恒定直流电源 E（电磁驱动）', value: 'battery' }
    ],
    defaultValue: 'resistor'
  },
  {
    key: 'magneticB',
    kind: 'number',
    label: '磁感应强度 B',
    unit: 'T',
    min: 0,
    max: 3,
    step: 0.1,
    defaultValue: 1.5
  },
  {
    key: 'railWidth',
    kind: 'number',
    label: '杆 1 导轨间距 L₁',
    unit: 'm',
    min: 0.5,
    max: 2.0,
    step: 0.1,
    defaultValue: 1.0
  },
  {
    key: 'railWidth2',
    kind: 'number',
    label: '杆 2 导轨间距 L₂ (0=同 L₁)',
    unit: 'm',
    min: 0,
    max: 2.0,
    step: 0.1,
    defaultValue: 0
  },
  {
    key: 'inclineDeg',
    kind: 'number',
    label: '导轨倾角 θ',
    unit: '°',
    min: 0,
    max: 45,
    step: 5,
    defaultValue: 0
  },
  {
    key: 'mass1',
    kind: 'number',
    label: '杆 1 质量 m₁',
    unit: 'kg',
    min: 0.5,
    max: 5,
    step: 0.5,
    defaultValue: 2.0
  },
  {
    key: 'mass2',
    kind: 'number',
    label: '杆 2 质量 m₂',
    unit: 'kg',
    min: 0.5,
    max: 5,
    step: 0.5,
    defaultValue: 1.0
  },
  {
    key: 'resistorR',
    kind: 'number',
    label: '外接电阻 R',
    unit: 'Ω',
    min: 0,
    max: 6,
    step: EXTERNAL_RESISTOR_STEP_OHM,
    defaultValue: 1.5
  },
  {
    key: 'rodResistance1',
    kind: 'number',
    label: '杆 1 内阻 r₁',
    unit: 'Ω',
    min: 0,
    max: 3,
    step: 0.1,
    defaultValue: 0.5
  },
  {
    key: 'rodResistance2',
    kind: 'number',
    label: '杆 2 内阻 r₂',
    unit: 'Ω',
    min: 0,
    max: 3,
    step: 0.1,
    defaultValue: 0.5
  },
  {
    key: 'capacitance',
    kind: 'number',
    label: '电容 C（电容模式）',
    unit: 'F',
    min: 0.05,
    max: 1.0,
    step: 0.05,
    defaultValue: 0.25
  },
  {
    key: 'batteryEmf',
    kind: 'number',
    label: '电源电动势 E（电源模式）',
    unit: 'V',
    min: 0,
    max: 12,
    step: 0.5,
    defaultValue: 6.0
  },
  {
    key: 'externalForce',
    kind: 'number',
    label: '杆 1 恒定外力 F',
    unit: 'N',
    min: 0,
    max: 12,
    step: 0.5,
    defaultValue: 0
  },
  {
    key: 'frictionMu',
    kind: 'number',
    label: '导轨动摩擦因数 μ',
    unit: '',
    min: 0,
    max: 0.5,
    step: 0.02,
    defaultValue: 0
  },
  {
    key: 'v1Initial',
    kind: 'number',
    label: '杆 1 初速度 v₁₀',
    unit: 'm/s',
    min: 0,
    max: 8,
    step: 0.5,
    defaultValue: 6.0
  },
  {
    key: 'v2Initial',
    kind: 'number',
    label: '杆 2 初速度 v₂₀',
    unit: 'm/s',
    min: 0,
    max: 6,
    step: 0.5,
    defaultValue: 0
  }
];



const unequalRodMomentumId='unequal-rod-weighted-momentum';
const unequalRodMomentumLatex='\\begin{aligned}P_{\\mathrm w}&=m_1L_2v_1+m_2L_1v_2\\\\&=\\mathrm{const}\\end{aligned}';
const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "rod-emf",
    "title": "杆长、速度与磁场互相垂直",
    "latex": "|\\mathcal E_1|=\\htmlClass{pf-live-var}{\\htmlData{param=magneticB}{B}}\\htmlClass{pf-live-var}{\\htmlData{param=railWidth}{L_1}}|v_1|",
    "bindings": [
      {
        "tokenKey": "magneticB",
        "paramKey": "magneticB",
        "label": "磁感应强度 B",
        "unit": "T",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "railWidth",
        "paramKey": "railWidth",
        "label": "杆 1 导轨间距 L₁",
        "unit": "m",
        "min": 0.5,
        "max": 2,
        "step": 0.1,
        "precision": 2
      }
    ]
  },
  {
    "id": "single-resistor-ampere",
    "title": "单杆纯电阻闭合回路安培力（总电阻非零）",
    "latex": "|F_{\\rm 安}|=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=magneticB}{B}}^2\\htmlClass{pf-live-var}{\\htmlData{param=railWidth}{L_1}}^2|v_1|}{\\htmlClass{pf-live-var}{\\htmlData{param=resistorR}{R}}+\\htmlClass{pf-live-var}{\\htmlData{param=rodResistance1}{r_1}}}",
    "bindings": [
      {
        "tokenKey": "magneticB",
        "paramKey": "magneticB",
        "label": "磁感应强度 B",
        "unit": "T",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "railWidth",
        "paramKey": "railWidth",
        "label": "杆 1 导轨间距 L₁",
        "unit": "m",
        "min": 0.5,
        "max": 2,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "resistorR",
        "paramKey": "resistorR",
        "label": "外接电阻 R",
        "unit": "Ω",
        "min": 0,
        "max": 6,
        "step": EXTERNAL_RESISTOR_STEP_OHM,
        "precision": 2
      },
      {
        "tokenKey": "rodResistance1",
        "paramKey": "rodResistance1",
        "label": "杆 1 内阻 r₁",
        "unit": "Ω",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "rodMode": [
        "single"
      ],
      "circuitLoad": [
        "resistor"
      ]
    }
  },
  {
    "id": "double-rod-current",
    "title": "双杆回路电流（L₂ 为有效杆长，总电阻非零）",
    "latex": "I=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=magneticB}{B}}(\\htmlClass{pf-live-var}{\\htmlData{param=railWidth}{L_1}}v_1-L_2v_2)}{\\htmlClass{pf-live-var}{\\htmlData{param=resistorR}{R}}+r_1+r_2}",
    "bindings": [
      {
        "tokenKey": "magneticB",
        "paramKey": "magneticB",
        "label": "磁感应强度 B",
        "unit": "T",
        "min": 0,
        "max": 3,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "railWidth",
        "paramKey": "railWidth",
        "label": "杆 1 导轨间距 L₁",
        "unit": "m",
        "min": 0.5,
        "max": 2,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "resistorR",
        "paramKey": "resistorR",
        "label": "外接电阻 R",
        "unit": "Ω",
        "min": 0,
        "max": 6,
        "step": EXTERNAL_RESISTOR_STEP_OHM,
        "precision": 2
      }
    ],
    "when": {
      "rodMode": [
        "double"
      ]
    }
  },
  {
    id: unequalRodMomentumId,
    title: '水平、无摩擦、无外力：加权动量守恒',
    latex: unequalRodMomentumLatex,
    readOnly: true,
    bindings: [],
    // The classroom live card uses exact declarative conditions. This adds
    // the symbolic law only for these two stock widths, not any equal rod.
    when: {
      rodMode: ['double'], circuitLoad: ['resistor'],
      railWidth: [1.2], railWidth2: [0.6],
      inclineDeg: [0], frictionMu: [0], externalForce: [0]
    }
  }
];
export const emInductionDoubleRodPlugin = Object.assign(defineSimulationPlugin<
  InductionParams,
  InductionState
>({
  meta: {
    id: 'em-induction-double-rod',
    title: '电磁感应单杆与双杆切割综合模型',
    textbookRef: '人教版 选择性必修二 第二章 第2–4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  renderMode: 'hybrid',
  defaultView: {
    // The inspector occupies the right 272 px. Fit the initial circuit
    // (including the single-rod load and rail ends) into the unobscured area.
    scale: (_params, { width, height }) =>
      Math.min(1.5, Math.max(0.1, (width - 320) / (4.8 * Math.min(width, height) * 0.24))),
    offsetRatioX: (_params, { width }) => (width - 280) / (2 * width) - 0.45,
    offsetRatioY: -0.105
  },
  paramSchema,
  // Presentation only: the persisted schema and model values remain intact.
  // Both the workbench and the offline slice use the same applicable fields.
  getParamFields: p => paramSchema.filter(field => {
    const single = p.rodMode === 'single';
    if (['railWidth2', 'mass2', 'rodResistance2', 'v2Initial'].includes(field.key)) return !single;
    if (field.key === 'circuitLoad') return single;
    if (field.key === 'batteryEmf') return single && p.circuitLoad === 'battery';
    if (field.key === 'capacitance') return single && p.circuitLoad === 'capacitor';
    return true;
  }),
  getDirectScalarGroups: (p, viewport) => {
    const initial=createInitialState(p),g=inductionDiagramGeometry(initial,p);
    const rod1Keys:string[]=['mass1','rodResistance1',...(p.externalForce===0||p.externalForce>5?['externalForce']:[])];
    const groups:DirectScalarGroup[]=[
      {id:'rod1-inputs',label:p.externalForce===0||p.externalForce>5?'杆 1 · 物性与外力':'杆 1 · 质量与内阻',keys:rod1Keys,
        // Single-rod stock positions can coincide with the field's centre.
        // Separate the anchored triggers without moving the rod or its handle.
        position:{x:g.x1,y:p.rodMode==='single'?Math.max(.70,p.railWidth*.5+.24):0},requiredLayer:'rods'}
    ];
    if(p.rodMode==='double')groups.push({
      id:'rod2-inputs',label:'杆 2 · 质量与内阻',keys:['mass2','rodResistance2'],
      position:{x:g.x2,y:0},requiredLayer:'rods'
    });
    // Attach B to an actual field mark, not to the red force label. On the
    // battery drawing the centre mark shares the rod/current/force region.
    // A lower-right field mark gives the chip its own lane without moving
    // the rod, arrows, labels, field grid, or (for any other stock) controls.
    const marks=inductionFieldPoints(p);
    const field=p.rodMode==='single'&&p.circuitLoad==='battery'
      ? marks.find(q=>Math.abs(q.x-1.2)<1e-9&&q.y<0)
      : marks.find(q=>q.x===0&&q.y===0);
    if(Number.isFinite(p.magneticB)&&field){
      // On a very shallow landscape canvas the default upward-opening
      // editor crosses the force label. Keep the chip at its real field mark;
      // put only the native, 68px-tall editor in the lower shelf.
      const shortCanvas=p.rodMode==='single'&&p.circuitLoad==='battery'&&
        viewport&&viewport.height>=185&&viewport.height<=260&&viewport.width>=600&&viewport.width>2.6*viewport.height;
      const lane=shortCanvas&&viewport?{...createWorldMapper(viewport).toScreen(field.x,field.y),
        top:viewport.height-70,bottom:viewport.height-2}:undefined;
      groups.push({id:'field-B',label:'匀强磁场 B',keys:['magneticB'],position:{x:field.x,y:field.y},requiredLayer:'railsAndField',
        ...(lane?{ownerLane:lane}:{})});
    }
    if(p.rodMode==='single')groups.push({
      id:'single-load-input',label:p.circuitLoad==='resistor'?'外接电阻 R':p.circuitLoad==='capacitor'?'电容 C':'电源 E',
      keys:p.circuitLoad==='resistor'?['resistorR']:p.circuitLoad==='capacitor'?['capacitance']:['batteryEmf'],
      position:{x:g.x2,y:0},requiredLayer:'rods'
    });
    return groups;
  },
  presets: [
    {
      id: 'double-rod-momentum-conservation',
      name: '1. 光滑双杆无外力切割（动量守恒）',
      description: '杆 1 以 6 m/s 向右初速进入磁场，安培力等大反向使系统总动量守恒，最终共速 4 m/s 并产生 12 J 焦耳热。',
      params: {
        rodMode: 'double',
        circuitLoad: 'resistor',
        magneticB: 1.5,
        railWidth: 1.0,
        mass1: 2.0,
        mass2: 1.0,
        resistorR: 1.5,
        rodResistance1: 0.5,
        rodResistance2: 0.5,
        externalForce: 0,
        frictionMu: 0,
        v1Initial: 6.0,
        v2Initial: 0
      },
      visibleLayers: ['railsAndField', 'rods', 'currentFlow', 'forceVectors']
    },
    {
      id: 'double-rod-constant-force',
      name: '2. 恒力拉动双杆（等加速度稳定差）',
      description: '对杆 1 施加恒力 6 N，两杆最终达到共同加速度 a = F/(m1+m2) 并保持恒定速度差与恒定电流。',
      params: {
        rodMode: 'double',
        circuitLoad: 'resistor',
        magneticB: 1.5,
        railWidth: 1.0,
        mass1: 2.0,
        mass2: 1.0,
        resistorR: 1.5,
        rodResistance1: 0.5,
        rodResistance2: 0.5,
        externalForce: 6.0,
        frictionMu: 0,
        v1Initial: 0,
        v2Initial: 0
      },
      visibleLayers: ['railsAndField', 'rods', 'currentFlow', 'forceVectors']
    },
    {
      id: 'single-rod-capacitor',
      name: '3. 单杆接电容器（电荷与动能分配）',
      description: '初速度 4 m/s 滑入磁场对电容器充电，当 BLv = q/C 时电流归零，稳定匀速运动。',
      params: {
        rodMode: 'single',
        circuitLoad: 'capacitor',
        magneticB: 2.0,
        railWidth: 1.0,
        mass1: 1.0,
        resistorR: 1.0,
        rodResistance1: 0,
        capacitance: 0.25,
        externalForce: 0,
        frictionMu: 0,
        v1Initial: 4.0
      },
      visibleLayers: ['railsAndField', 'rods', 'currentFlow', 'forceVectors']
    },
    {
      id: 'single-rod-battery-drive',
      name: '4. 单杆接恒定电源（电磁驱动/反电动势）',
      description: '电源驱动静止导体棒加速切割，随着反电动势 BLv 增大，电流减小直至 BLv = E 达稳定速度。',
      params: {
        rodMode: 'single',
        circuitLoad: 'battery',
        magneticB: 1.5,
        railWidth: 1.0,
        mass1: 4.5,
        resistorR: 2.0,
        rodResistance1: 0,
        batteryEmf: 6.0,
        externalForce: 0,
        frictionMu: 0,
        v1Initial: 0
      },
      visibleLayers: ['railsAndField', 'rods', 'currentFlow', 'forceVectors']
    },
    {
      id: 'unequal-double-rod-momentum',
      name: '5. 不等距双杆切割（L₁≠L₂ 广义动量守恒）',
      description: '水平、无摩擦、无外力的双杆闭合电阻回路：宽轨 L₁=1.2 m，窄轨 L₂=0.6 m。普通机械总动量不守恒，而 m₁L₂v₁+m₂L₁v₂ 守恒。在本预设的非零磁场和有限正电阻下，t→∞ 时 L₁v₁−L₂v₂→0，两杆不必等速。',
      params: {
        rodMode: 'double',
        circuitLoad: 'resistor',
        magneticB: 1.5,
        railWidth: 1.2,
        railWidth2: 0.6,
        mass1: 2.0,
        mass2: 1.0,
        resistorR: 1.5,
        rodResistance1: 0.5,
        rodResistance2: 0.5,
        externalForce: 0,
        frictionMu: 0,
        v1Initial: 4.0,
        v2Initial: 0
      },
      visibleLayers: ['railsAndField', 'rods', 'currentFlow', 'forceVectors']
    },
    {
      id: 'single-rod-ideal-cap-constant-force',
      name: '6. 零阻单杆接电容器恒力驱动（a=F/(m+CB²L²)）',
      description: '零内阻条件下恒力拉动产生等价惯量匀加速，充电电流恒定且电荷量 q=∫Idt 线性增长。',
      params: {
        rodMode: 'single',
        circuitLoad: 'capacitor',
        magneticB: 2.0,
        railWidth: 1.0,
        mass1: 1.0,
        resistorR: 0,
        rodResistance1: 0,
        capacitance: 0.25,
        externalForce: 4.0,
        frictionMu: 0,
        v1Initial: 0
      },
      visibleLayers: ['railsAndField', 'rods', 'currentFlow', 'forceVectors']
    }
  ],
  engine: {
    createInitialState,
    step: stepInduction,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'railsAndField', label: '金属导轨与匀强磁场', defaultVisible: true },
    { id: 'rods', label: '导体棒与电路元件', defaultVisible: true },
    { id: 'currentFlow', label: '感应电流方向箭头', defaultVisible: true },
    { id: 'forceVectors', label: '安培力与外力矢量', defaultVisible: true }
  ],
  telemetryChannels: [
    { key: 'v1', label: '杆 1 速度 v₁', unit: 'm/s', color: '#38bdf8' },
    { key: 'v2', label: '杆 2 速度 v₂', unit: 'm/s', color: '#f472b6' },
    { key: 'current', label: '回路电流 I', unit: 'A', color: '#fbbf24' },
    { key: 'kineticEnergy', label: '总动能 Ek', unit: 'J', color: '#4ade80' },
    { key: 'jouleHeat', label: '累计焦耳热 Q', unit: 'J', color: '#fb7185' }
  ],
  getControlHandles: (state, params, viewport) => {
    if(!isDirectInitialState(state)||
      ![state.x1,state.x2,params.railWidth,params.externalForce].every(Number.isFinite))return [];
    const g=inductionDiagramGeometry(state,params),handles:ControlHandle[]=[];
    const rail1:ControlHandle={
      id:'rail-width-rod1',label:`L₁=${params.railWidth.toFixed(1)} m`,
      position:g.rod1.end,origin:{x:g.x1,y:0},
      hitSegment:{from:{x:g.x1-.16,y:g.rod1.end.y},to:{x:g.x1+.16,y:g.rod1.end.y}},
      handleKind:'radius',showWhenIdle:false,requiredLayer:'rods',
      onDrag:(wp):Record<string,number>=>{const value=snapDirectInput(2*Math.abs(wp.y),.5,2,.1);return value===undefined?{}:{railWidth:value};}
    };
    handles.push(rail1);
    if(params.rodMode==='double'){
      const width2=getEffectiveL2(params);
      handles.push({
        id:'rail-width-rod2',label:`L₂=${width2.toFixed(1)} m`,
        position:g.rod2.end,origin:{x:g.x2,y:0},
        hitSegment:{from:{x:g.x2-.16,y:g.rod2.end.y},to:{x:g.x2+.16,y:g.rod2.end.y}},
        handleKind:'radius',showWhenIdle:false,requiredLayer:'rods',
        onDrag:(wp):Record<string,number>=>{const value=snapDirectInput(2*Math.abs(wp.y),.5,2,.1);return value===undefined?{}:{railWidth2:value};}
      });
    }
    // The existing green force arrow has a 24 px/N scale and is capped at 120 px.
    // Only expose its actual visible, invertible range. Larger forces stay precisely editable
    // through the object-local numeric group / ordinary inspector instead of a saturated grip.
    if(viewport&&params.externalForce>0&&params.externalForce<=5&&
      [viewport.width,viewport.height,viewport.scale,viewport.offsetX,viewport.offsetY].every(Number.isFinite)&&
      viewport.width>0&&viewport.height>0&&viewport.scale>0){
      const pxPerWorld=createWorldMapper(viewport).len(1);
      const safe=(viewport as typeof viewport & {inductionLabelSafe?:InductionSafeRect}).inductionLabelSafe;
      const availableWidth=inductionAnnotationWidth(viewport.width,safe);
      const compact=Math.max(.5,Math.min(1,availableWidth/600));
      if(Number.isFinite(pxPerWorld)&&pxPerWorld>0&&Number.isFinite(compact)){
        const origin={x:g.x1,y:-37/pxPerWorld};
        const rendered=inductionArrowLength(params.externalForce,24,120,availableWidth);
        const fTip={x:origin.x+rendered/pxPerWorld,y:origin.y};
        handles.push({
          id:'external-force-rod1',label:`F外=${params.externalForce.toFixed(1)} N`,
          position:fTip,origin,hitSegment:{from:origin,to:fTip},handleKind:'vector',
          showWhenIdle:false,requiredLayer:'forceVectors',color:'#4ade80',
          onDrag:(wp):Record<string,number>=>{
            if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
            const value=snapDirectInput((wp.x-origin.x)*pxPerWorld/(24*compact),0,5,.5);
            return value===undefined?{}:{externalForce:value};
          }
        });
      }
    }
    return handles;
  },
  getForceVectors: (state, params) => {
    const BL1 = params.magneticB * params.railWidth;
    const fAmp = BL1 * state.current;
    const netElectro1 =
      params.rodMode === 'single' && params.circuitLoad === 'battery' ? fAmp : -fAmp;
    return [
      {
        id: 'ampere-1',
        label: 'F安₁',
        origin: { x: rodDisplayX(state, state.x1), y: 0 },
        force: { x: netElectro1, y: 0 },
        category: 'magnetic',
        color: '#fb7185'
      },
      ...(params.rodMode === 'double' ? [{
        id: 'ampere-2',
        label: 'F安₂',
        origin: { x: rodDisplayX(state, state.x2), y: 0 },
        force: { x: params.magneticB * getEffectiveL2(params) * state.current, y: 0 },
        category: 'magnetic' as const,
        color: '#f472b6'
      }] : []),
      {
        id: 'ext-1',
        label: 'F外',
        origin: { x: rodDisplayX(state, state.x1), y: 0 },
        force: { x: params.externalForce, y: 0 },
        category: 'other',
        color: '#4ade80'
      }
    ];
  },
  referenceFrames: [
    {
      id: 'rod1',
      label: '杆 1 随动参考系',
      getOrigin: (s) => ({ x: rodDisplayX(s, s.x1), y: 0 }),
      getVelocity: (s) => ({ x: s.v1, y: 0 })
    }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'em-induction-double-rod',
      title: '电磁感应单杆与双杆模型',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<InductionParams>
  },
  exportDiagramIR: (state, params, options) => {
    const g=inductionDiagramGeometry(state,params),current=inductionDiagramCurrent(state,params).current;
    const currentStock=isStockConstantForceTwoRod(params);
    const primitives:DiagramPrimitive[]=g.rails.map(seg=>({kind:'line',x1:seg.start.x,y1:seg.start.y,x2:seg.end.x,y2:seg.end.y,strokeWidth:2}));
    for(const seg of [g.rod1,...(g.double?[g.rod2]:[])])primitives.push({kind:'line',x1:seg.start.x,y1:seg.start.y,x2:seg.end.x,y2:seg.end.y,strokeWidth:3});
    if(!g.double){
      const battery=params.circuitLoad==='battery';
      // The worksheet battery's first terminal draws the long (+) plate.
      // The 2D circuit has that terminal on the upper (+y) rail; it stays
      // there independently of the sign of the actual circuit current.
      const firstTerminalY=battery?g.l1/2:-g.l1/2;
      primitives.push({kind:'circuitElement',element:battery?'battery':params.circuitLoad==='capacitor'?'capacitor':'resistor',
        x1:g.x2,y1:firstTerminalY,x2:g.x2,y2:-firstTerminalY,label:battery?'E':params.circuitLoad==='capacitor'?'C':'R'});
    }
    // Preserve raw IR for legacy consumers. The monochrome paper request
    // uses output pixels (0.035 px collapsed both field signs into dots).
    const paper=options?.monochrome===true;
    const printFieldRadius=(paper||currentStock||isPassiveUnequalResistiveRods(params))?6.5:0.035;
    const halfHeight=Math.max(g.l1,g.l2)/2+0.65;
    const px=Math.min(664/(g.maxX-g.minX+.6),324/(2*halfHeight));
    for(const p of inductionFieldPoints(params)){
      // Samples in a uniform field are not point sources. If a moving rod
      // falls on a symbol, shift the glyph, never the apparatus or the wave.
      let x=p.x;
      if(paper){
        const margin=11/px;
        const rods=[g.x1,g.x2];
        const possible=[p.x,...rods.flatMap(r=>[r-margin,r+margin])]
          .filter(v=>v>g.minX&&v<g.maxX&&rods.every(r=>Math.abs(v-r)>=margin-1e-10));
        x=possible.sort((a,b)=>Math.abs(a-p.x)-Math.abs(b-p.x))[0]??p.x;
      }
      primitives.push({kind:'fieldMarker',x,y:p.y,symbol:params.magneticB>=0?'cross':'dot',radius:printFieldRadius});
    }
    if(Math.abs(current)>0.02)for(const [index,seg] of g.currentGuides.entries()){
      if(index===1&&!g.double)continue;
      const dx=seg.end.x-seg.start.x,dy=seg.end.y-seg.start.y,length=Math.hypot(dx,dy);
      if(length<0.08)continue;
      const cx=(seg.start.x+seg.end.x)/2,cy=(seg.start.y+seg.end.y)/2;
      const scale=Math.sign(current)*Math.min(0.32,length*0.6)/length;
      primitives.push({kind:'arrow',x1:cx-dx*scale/2,y1:cy-dy*scale/2,x2:cx+dx*scale/2,y2:cy+dy*scale/2});
    }
    if(g.schematicStep)primitives.push({kind:'text',x:(g.minX+g.maxX)/2,y:Math.max(g.l1,g.l2)/2+0.2,text:'不同杆长 · 连接线为示意',align:'middle'});
    if(currentStock){
      const tags=[{x:g.x1,y:.73,text:'杆 1 · 恒力向右 6.0 N'},{x:g.x2,y:.73,text:'杆 2'},{x:(g.minX+g.maxX)/2,y:-.80,text:'× 磁场垂直纸面向里；箭头为实际电流方向'}];
      for(const tag of tags)primitives.push({kind:'mathLabel',...tag,align:'middle',fontSize:15});
    }
    if(paper&&!currentStock){
      const middle=(g.minX+g.maxX)/2;
      const field=Math.abs(params.magneticB)<1e-9?'B = 0':('B = '+Math.abs(params.magneticB).toFixed(2)+' T · '+(params.magneticB>0?'垂直纸面向里':'垂直纸面向外'));
      const v='v1 = '+state.v1.toFixed(2)+(g.double?'   v2 = '+state.v2.toFixed(2):'')+' m/s';
      if(!g.schematicStep)primitives.push({kind:'mathLabel',x:middle,y:halfHeight-.25,
        text:(g.double?(g.x1<g.x2?'左杆 1 · 右杆 2':g.x1>g.x2?'左杆 2 · 右杆 1':'两杆投影重合'):'单杆')+' · '+field,align:'middle',fontSize:16});
      primitives.push({kind:'mathLabel',x:middle,y:-halfHeight+.17,
        text:'t = '+state.t.toFixed(3)+' s · '+v+(g.schematicStep?' · '+field:''),align:'middle',fontSize:15});
    }
    return {width:720,height:380,viewBox:{minX:g.minX-0.3,minY:-halfHeight,maxX:g.maxX+0.3,maxY:halfHeight},
      title:'电磁感应单杆双杆切割配图',primitives};
  },
  formatFormulas: (state, params) => {
    const BL1 = params.magneticB * params.railWidth;
    const BL2 = params.magneticB * getEffectiveL2(params);
    const double = params.rodMode === 'double';
    const emf = double ? BL1 * state.v1 - BL2 * state.v2 : BL1 * state.v1;
    const force1 = Math.abs(BL1 * state.current);
    const force2 = Math.abs(BL2 * state.current);
    return [
      {
        id: 'faraday-emf',
        label: '动生感应电动势与安培力',
        latex: double
          ? '\\begin{aligned}\\mathcal{E}_{\\rm mot}&=B(L_1v_1-L_2v_2)\\\\ |F_{\\text{安},1}|&=|BIL_1|\\\\ |F_{\\text{安},2}|&=|BIL_2|\\end{aligned}'
          : '\\begin{aligned}\\mathcal{E}_{\\rm mot}&=BLv\\\\ |F_{\\text{安}}|&=|BIL|\\end{aligned}',
        substitutedLatex: double
          ? `\\begin{aligned}\\mathcal{E}_{\\rm mot}&=${emf.toFixed(2)}\\text{ V}\\\\ I&=${state.current.toFixed(2)}\\text{ A}\\\\ |F_{\\text{安},1}|&=${force1.toFixed(2)}\\text{ N}\\\\ |F_{\\text{安},2}|&=${force2.toFixed(2)}\\text{ N}\\end{aligned}`
          : `\\begin{aligned}\\mathcal{E}_{\\rm mot}&=${emf.toFixed(2)}\\text{ V}\\\\ I&=${state.current.toFixed(2)}\\text{ A}\\\\ |F_{\\text{安}}|&=${force1.toFixed(2)}\\text{ N}\\end{aligned}`
      },
      ...(isPassiveUnequalResistiveRods(params) ? [{
        id: unequalRodMomentumId,
        label: '水平、无摩擦、无外力：加权动量 m₁L₂v₁+m₂L₁v₂ 守恒',
        latex: unequalRodMomentumLatex,
        substitutedLatex: `P_{\\mathrm w}=${computeObservables(state, params).generalizedMomentum!.toFixed(3)}\\,\\mathrm{kg}\\cdot\\mathrm{m}^2/\\mathrm{s}`
      }] : []),
      ...(double ? [{
        id: 'double-rod-energy-state', label: '两杆速度、总动能和累计焦耳热',
        latex: 'K=\\tfrac12m_1v_1^2+\\tfrac12m_2v_2^2',
        substitutedLatex: `\\begin{aligned}v_1&=${state.v1.toFixed(3)}\\text{ m/s}\\\\v_2&=${state.v2.toFixed(3)}\\text{ m/s}\\\\K&=${(0.5 * params.mass1 * state.v1 ** 2 + 0.5 * params.mass2 * state.v2 ** 2).toFixed(3)}\\text{ J}\\\\Q&=${state.jouleHeat.toFixed(3)}\\text{ J}\\end{aligned}`
      }] : [])
    ];
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    const m = createWorldMapper(viewport);
    const toX = (worldX: number) => m.toX(rodDisplayX(state, worldX));
    const center = m.toScreen(0, 0);
    const g=inductionDiagramGeometry(state,params);
    const railMidY = center.y;
    const railTopY = m.toY(g.l1/2);
    const railBotY = m.toY(-g.l1/2);
    const projector=viewport.theme==='projector',palette=inductionVisualPalette(projector);
    const rodWidth=Math.max(projector?10:12,Math.min(14,m.len(.06)));
    const inductionViewport = viewport as typeof viewport & {
      inductionLabelSafe?: InductionSafeRect;
      inductionFallbackLabels?: InductionSafeRect[];
      inductionIdealForceConnector?: readonly InductionSafeRect[];
    };
    const supplied=inductionViewport.inductionLabelSafe;
    const safe=supplied&&supplied.right>supplied.left&&supplied.bottom>supplied.top?supplied:
      {left:8,right:viewport.width-8,top:8,bottom:viewport.height-8};
    const annotationWidth=inductionAnnotationWidth(viewport.width,supplied);
    const labelSizes=inductionLabelSizes(viewport.width,viewport.height);
    const fixedLabelSizes=inductionFixedLabelSizes(viewport.width,viewport.height);
    const secondaryLabelSize=inductionSecondaryLabelSize(viewport.width,viewport.height);
    const secondaryLabelFont='600 '+secondaryLabelSize+'px system-ui, sans-serif';
    const labels: InductionLabel[] = [];
    const isSingleBattery = params.rodMode==='single' && params.circuitLoad==='battery';
    // The zero-resistance, driven capacitor's compact canvas can put the
    // Ampère text over a cross. Leave roomy views and other circuits alone.
    const drivenIdealCap = isDrivenIdealSingleCapacitor(params);
    const compactIdealCapForceLabel = viewport.width<=1100 && viewport.height<=600 && drivenIdealCap;
    // The authored isolated horizontal two-rod lesson has two numeric
    // force labels on top of the fixed field diagram. Reserve the same
    // painted cross boxes for these labels only, in studio and flat Story.
    const stockDoubleAmpereLabels = params.rodMode==='double'&&params.circuitLoad==='resistor'&&
      params.magneticB===1.5&&params.railWidth===1&&params.railWidth2===0&&params.inclineDeg===0&&
      params.mass1===2&&params.mass2===1&&params.resistorR===1.5&&params.rodResistance1===.5&&
      params.rodResistance2===.5&&params.externalForce===0&&params.frictionMu===0&&params.v1Initial===6&&params.v2Initial===0;
    const unequalAmpereLabels = isPassiveUnequalResistiveRods(params);
    const drivenDoubleAmpereLabels=isStockConstantForceTwoRod(params);
    const avoidDoubleAmpereCrosses = stockDoubleAmpereLabels || unequalAmpereLabels || drivenDoubleAmpereLabels;
    const ampereFieldMarkObstacles: InductionSafeRect[] = [];
    const capacitorWindow=inductionCapacitorWindowLabels(state,params,viewport);
    const obstacles: InductionSafeRect[]=[];
    const avoid=(x1:number,y1:number,x2:number,y2:number,pad:number)=>obstacles.push(inductionSegmentBox(x1,y1,x2,y2,pad));
    const arrow=(x1:number,y1:number,x2:number,y2:number,color:string,width:number,head:number)=>{
      drawGlowVectorArrow(ctx,x1,y1,x2,y2,color,width,head);
      avoid(x1,y1,x2,y2,Math.max(width/2,head*.35)+2);
    };

    if (activeLayers.has('railsAndField')) {
      for(const rail of g.rails)avoid(m.toX(rail.start.x),m.toY(rail.start.y),m.toX(rail.end.x),m.toY(rail.end.y),7);
      ctx.save();ctx.strokeStyle=palette.field;ctx.fillStyle=palette.field;ctx.globalAlpha=palette.fieldAlpha;ctx.lineWidth=1.4;ctx.lineCap='round';
      for(const p of inductionFieldPoints(params)){
        const q=m.toScreen(p.x,p.y);
        ctx.beginPath();
        if(params.magneticB>=0){
          ctx.moveTo(q.x-4,q.y-4);ctx.lineTo(q.x+4,q.y+4);ctx.moveTo(q.x+4,q.y-4);ctx.lineTo(q.x-4,q.y+4);ctx.stroke();
          // The current and field are real drawing marks. Find open
          // space for text, never move an arrow or delete a field point.
          if(isSingleBattery||compactIdealCapForceLabel||avoidDoubleAmpereCrosses)
            ampereFieldMarkObstacles.push(inductionSegmentBox(q.x-4,q.y-4,q.x+4,q.y+4,
              (unequalAmpereLabels||drivenDoubleAmpereLabels)?(viewport.height>=1500?6:5):stockDoubleAmpereLabels&&viewport.height>=1500?5:2));
        }else{
          ctx.arc(q.x,q.y,2.2,0,Math.PI*2);ctx.fill();
          if(isSingleBattery)ampereFieldMarkObstacles.push(inductionSegmentBox(q.x,q.y,q.x,q.y,4.2));
        }
      }
      ctx.restore();
      labels.push({id:'magnetic-field-label',x:center.x,y:capacitorWindow?.fieldY??m.toY(Math.max(g.l1,g.l2)/2)-(g.schematicStep?76:44),text:inductionFieldLabel(params.magneticB),color:palette.note,font:'600 '+fixedLabelSizes.field+'px system-ui, sans-serif'});
      if(!g.schematicStep){
        const left=m.toX(Math.min(g.x1,g.x2)),right=m.toX(Math.max(g.x1,g.x2));
        for(const rail of g.rails)drawInductionRail(ctx,m.toX(rail.start.x),m.toY(rail.start.y),m.toX(rail.end.x),left,right,9,projector);
      }else{
        ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=projector?'#475569':'#64748b';ctx.lineWidth=8;
        for(const rail of g.rails){const a=m.toScreen(rail.start.x,rail.start.y),b=m.toScreen(rail.end.x,rail.end.y);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
        ctx.strokeStyle=projector?'#cbd5e1':'#e2e8f0';ctx.lineWidth=2;
        for(const rail of g.rails){const a=m.toScreen(rail.start.x,rail.start.y),b=m.toScreen(rail.end.x,rail.end.y);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
        ctx.restore();
        labels.push({id:'unequal-rail-note',x:center.x,y:m.toY(Math.max(g.l1,g.l2)/2)-26,text:'不同杆长 · 连接线为示意',color:palette.note,font:secondaryLabelFont});
      }
    }

    if (activeLayers.has('rods')) {
      if (params.rodMode === 'single') {
        const loadX=m.toX(g.x2),{halfGap,halfPlateWidth}=inductionLoadDimensions(g.l1);
        const upper=m.toY(halfGap),lower=m.toY(-halfGap),halfPlate=m.len(halfPlateWidth);
        avoid(loadX,railTopY,loadX,railBotY,4);avoid(loadX-halfPlate,upper,loadX+halfPlate,lower,4);
        ctx.save();ctx.strokeStyle=palette.load;ctx.lineWidth=2.8;ctx.shadowColor=palette.load;ctx.shadowBlur=projector?0:9;
        ctx.beginPath();ctx.moveTo(loadX,railTopY);ctx.lineTo(loadX,upper);
        if(params.circuitLoad==='capacitor'||params.circuitLoad==='battery'){
          const lowerPlate=params.circuitLoad==='battery'?halfPlate*0.55:halfPlate;
          ctx.moveTo(loadX-halfPlate,upper);ctx.lineTo(loadX+halfPlate,upper);
          ctx.moveTo(loadX-lowerPlate,lower);ctx.lineTo(loadX+lowerPlate,lower);
        }else{
          for(let i=1;i<=6;i++)ctx.lineTo(loadX+(i===6?0:(i%2===0?1:-1)*halfPlate*0.65),upper+(lower-upper)*i/6);
        }
        ctx.moveTo(loadX,lower);ctx.lineTo(loadX,railBotY);ctx.stroke();ctx.restore();
        labels.push({ id: 'load-label', x: loadX, y: railBotY + 28, text: params.circuitLoad === 'battery' ? '电源 E' : params.circuitLoad === 'capacitor' ? '电容 C' : '电阻 R', color: palette.loadLabel, font: '600 '+fixedLabelSizes.load+'px system-ui, sans-serif' });
        for(const {fontPx,...note} of capacitorWindow?.labels??[]){
          labels.push({...note,color:note.id==='capacitor-ground-position'?palette.velocity:palette.note,
            font:`600 ${fontPx}px system-ui, sans-serif`});
        }
      }

      if (params.rodMode === 'double') {
        const x2 = toX(state.x2);
        avoid(x2-rodWidth/2,m.toY(g.l2/2)-12,x2+rodWidth/2,m.toY(-g.l2/2)+12,3);
        drawInductionRod(ctx, x2, m.toY(g.l2/2), m.toY(-g.l2/2), state.v2, palette.rod2, palette.rod2Core, rodWidth,projector);
        labels.push({ id: 'rod2-label', x: x2, y: m.toY(-g.l2/2) + 31, text: `杆2 v₂=${state.v2.toFixed(2)} m/s`, color: palette.rod2Label, font: secondaryLabelFont });
      }
      const x1 = toX(state.x1);
      avoid(x1-rodWidth/2,railTopY-12,x1+rodWidth/2,railBotY+12,3);
      drawInductionRod(ctx, x1, railTopY, railBotY, state.v1, palette.rod, palette.rodCore, rodWidth,projector);
      if (Math.abs(state.v1) > 0.05 || params.rodMode === 'single') {
        const velocityLength = inductionArrowLength(state.v1,60,135,annotationWidth);
        if (Math.abs(velocityLength) >= 6) {
          arrow(x1, railMidY + 18, x1 + velocityLength, railMidY + 18, palette.velocity, 5, 17);
          const velocityText = `${params.rodMode === 'double' ? 'v₁' : 'v'} = ${Math.abs(state.v1).toFixed(2)} m/s`;
          const velocityFont='600 '+labelSizes.velocity+'px system-ui, sans-serif';
          ctx.save(); ctx.font=velocityFont;
          const labelWidth=ctx.measureText(velocityText).width; ctx.restore();
          labels.push({id:'velocity-label',x:annotationWidth<600?x1+velocityLength/2:x1+velocityLength+Math.sign(velocityLength)*(labelWidth/2+12),y:railMidY+(annotationWidth<600?44:18),text:velocityText,color:palette.velocity,font:velocityFont,
            localObstacles:isSingleBattery ? [...ampereFieldMarkObstacles,...(inductionViewport.inductionIdealForceConnector??[])]
              : inductionViewport.inductionIdealForceConnector});
        }
      }
    }

    const signedCurrent=inductionDiagramCurrent(state,params).current;
    if (activeLayers.has('currentFlow') && Math.abs(signedCurrent) > 0.02) {
      for(const [index,seg] of g.currentGuides.entries()){
        if(index===1&&!g.double)continue;
        const a=m.toScreen(seg.start.x,seg.start.y),b=m.toScreen(seg.end.x,seg.end.y);
        const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
        if(length<16)continue;
        const scale=Math.sign(signedCurrent)*Math.min(70,length*0.65)/length;
        const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
        arrow(cx-dx*scale/2,cy-dy*scale/2,cx+dx*scale/2,cy+dy*scale/2,palette.current,3.6,12);
      }
      labels.push({id:'current-label',x:(m.toX(g.x1)+m.toX(g.x2))/2,y:m.toY(-Math.max(g.l1,g.l2)/2)+24,text:`I = ${Math.abs(state.current).toFixed(2)} A`,color:palette.currentLabel,font:'600 '+labelSizes.current+'px system-ui, sans-serif'});
    }

    if (activeLayers.has('forceVectors')) {
      const x1 = toX(state.x1);
      const bl = params.magneticB * params.railWidth;
      const ampereForce = bl * state.current;
      const netForce = params.rodMode === 'single' && params.circuitLoad === 'battery' ? ampereForce : -ampereForce;
      if (Math.abs(netForce) > 0.05) {
        const length = inductionArrowLength(netForce,35,145,annotationWidth);
        const forceY = railMidY - (params.rodMode==='double'?10:18);
        arrow(x1 - 6 * Math.sign(length), forceY, x1 + length, forceY, palette.force, 5, 17);
        const forceLabel = `F安 = ${Math.abs(ampereForce).toFixed(2)} N`;
        const forceLabelFont = '600 '+labelSizes.force+'px system-ui, sans-serif';
        ctx.save();
        ctx.font = forceLabelFont;
        const forceLabelWidth = ctx.measureText(forceLabel).width + 12;
        ctx.restore();
        labels.push({
          id: 'ampere-force',
          x: annotationWidth<600?x1+length/2:x1 + Math.sign(length) * (forceLabelWidth * 0.5 + 14),
          y: forceY + (params.rodMode==='double'?18:-24),
          text: forceLabel,
          color: palette.force,
          font: forceLabelFont,
          ...(ampereFieldMarkObstacles.length?{localObstacles:ampereFieldMarkObstacles}:{})
        });
      }
      if (params.rodMode === 'double') {
        const x2 = toX(state.x2);
        const force2 = params.magneticB * getEffectiveL2(params) * state.current;
        if (Math.abs(force2) > 0.05) {
          const length = inductionArrowLength(force2,35,145,annotationWidth);
          const forceY = railMidY - 38;
          arrow(x2 - 6 * Math.sign(length), forceY, x2 + length, forceY, palette.rod2, 5, 17);
          labels.push({ id: 'ampere-force-2', x: x2 + length * 0.5, y: forceY - 20, text: `F安₂ = ${Math.abs(force2).toFixed(2)} N`, color: palette.rod2Label, font: secondaryLabelFont,
            ...(avoidDoubleAmpereCrosses&&ampereFieldMarkObstacles.length?{localObstacles:ampereFieldMarkObstacles}:{}) });
        }
      }
      if (Math.abs(params.externalForce) > 0.05) {
        const length = inductionArrowLength(params.externalForce,24,120,annotationWidth);
        arrow(x1, railMidY + 37, x1 + length, railMidY + 37, palette.external, 3.5, 12);
        labels.push({ id: 'external-force', x: x1 + length * 0.55, y: railMidY + 57, text: 'F外', color: palette.external, font: secondaryLabelFont,
          ...(drivenDoubleAmpereLabels&&ampereFieldMarkObstacles.length?{localObstacles:ampereFieldMarkObstacles}:{}) });
      }
    }

    const paintedLabels = drawInductionLabels(ctx,labels,obstacles,safe);
    if (inductionViewport.inductionFallbackLabels && (isSingleBattery || drivenIdealCap)) {
      for (const label of paintedLabels) inductionViewport.inductionFallbackLabels.push(label.box);
    }
  }
}), { inductionScreenBounds,inductionBoundsFit,fitInductionViewport,resolveInductionSliceCamera,storyDecks: inductionStoryDecks, liveFormulas, spatial3D: { flattenPlane: 'xz' as const, defaultVisibleHeight: 4.8, sceneDepthRadius: 6, default3DAzimuthRad: 0.65, default3DPolarRad: 0.9 } });

export default emInductionDoubleRodPlugin;
