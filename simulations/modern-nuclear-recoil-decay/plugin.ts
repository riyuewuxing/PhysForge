import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type DiagramPrimitive, type ParamFieldSpec } from '@physforge/sim-sdk';
import { nuclearRecoilPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepNuclearRecoilDecay,
  type NuclearRecoilDecayParams,
  type NuclearRecoilDecayState
} from './engine.js';

import {halfLifePortrait,halfLifeGraphOffset,halfLifeGridLayout,halfLifeViewBounds,HALF_LIFE_RAIL_Y,halfLifeRail,halfLifeCompactColumnFrame} from './portraitLayout.js';

const paramSchema: readonly ParamFieldSpec<NuclearRecoilDecayParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '实验场景',
    defaultValue: 'cloud-chamber-recoil',
    options: [
      { label: '磁云室反冲径迹与质能亏损', value: 'cloud-chamber-recoil' },
      { label: '半衰期蒙特卡洛统计演化', value: 'half-life-mc' },
      { label: '代际倍增期望（抽象示意）', value: 'chain-fission' }
    ]
  },
  {
    key: 'decayKind',
    kind: 'select',
    label: '衰变类型',
    defaultValue: 'alpha',
    options: [
      { label: 'α 衰变 (外切双圆)', value: 'alpha' },
      { label: 'β⁻ 端点理想化 (内切双圆)', value: 'beta-minus' }
    ]
  },
  { key: 'parentZ', kind: 'number', label: '母核电荷数 Z', defaultValue: 88, min: 6, max: 98, step: 1 },
  { key: 'parentMassU', kind: 'number', label: '母核静质量 M', unit: 'u', defaultValue: 226.0254, min: 10, max: 250, step: 0.0001 },
  { key: 'massDefectU', kind: 'number', label: '质量亏损 Δm', unit: 'u', defaultValue: 0.00522, min: 0.0001, max: 0.02, step: 0.00001 },
  { key: 'magneticFieldT', kind: 'number', label: '磁感应强度 B_z', unit: 'T', defaultValue: 1.2, min: -3.0, max: 3.0, step: 0.1 },
  { key: 'nucleiCountN0', kind: 'number', label: '初始原子核数 N₀', defaultValue: 1600, min: 16, max: 4000, step: 4 },
  { key: 'halfLifeS', kind: 'number', label: '半衰期 T_{1/2}', unit: 's', defaultValue: 2.0, min: 0.5, max: 6.0, step: 0.5 },
  { key: 'seed', kind: 'number', label: 'PRNG 随机种子', defaultValue: 20261122, min: 1, max: 99999999, step: 1 },
  { key: 'kEffectiveRaw', kind: 'number', label: '抽象倍增参数', defaultValue: 2.2, min: 1.2, max: 2.8, step: 0.1 },
  { key: 'controlRodAbsorption', kind: 'number', label: '抽象移除比例', defaultValue: 0.545, min: 0, max: 0.85, step: 0.005 }
];

// Recoil tracks are bounded by radius 1.2 drawing units. The shared
// legend lives below that envelope, for either field polarity or B=0.
const RECOIL_LEGEND_POSITION={x:0.55,y:-1.43} as const;
const RECOIL_EXPORT_BOUNDS={minX:-2.4,minY:-1.84,maxX:2.4,maxY:1.6} as const;

export function generationCaptionAnchor(index:number,count:number) {
  return {x:-1.8+(index+0.5)*3.8/count,y:-1.1};
}

export function generationCaptionBaseline(anchorY:number,barBottom:number,ascent:number,mark:number) {
  return Math.max(anchorY,barBottom+ascent+4*mark);
}

function recoilScale(state: NuclearRecoilDecayState): number {
  return 1.2 / Math.max(1, ...state.recoil.emittedTrackCm.map(p => Math.hypot(p.x,p.y)),
    ...state.recoil.daughterTrackCm.map(p => Math.hypot(p.x,p.y)));
}

// One geometry source for Canvas and DiagramIR. The primary two tracks remain
// at one scale; a separately framed daughter inset uses only a similarity transform.
function recoilDiagramGeometry(state: NuclearRecoilDecayState) {
  const k = recoilScale(state);
  const project = (points: readonly {x:number;y:number}[]) => points.map(p=>({x:p.x*k,y:p.y*k}));
  const emitted=project(state.recoil.emittedTrackCm),daughter=project(state.recoil.daughterTrackCm);
  const extent=Math.max(0,...daughter.map(p=>Math.hypot(p.x,p.y)));
  const inset=extent>0&&extent<0.22 ? {
    factor:0.65/extent,origin:{x:-1.0,y:0},
    points:daughter.map(p=>({x:-1.0+p.x*(0.65/extent),y:p.y*(0.65/extent)}))
  }:undefined;
  return {emitted,daughter,inset};
}

function halfLifePlot(state: NuclearRecoilDecayState) {
  const maxT = Math.max(4 * state.halfLifeS, state.t);
  const coord = (t: number, fraction: number) => ({x: 0.15 + t / maxT * 1.95, y: -0.9 + fraction * 1.8});
  const sample = state.decayCurve.flatMap((d,i) => i === 0 ? [coord(d.t,d.fraction)] :
    [coord(d.t,state.decayCurve[i-1]!.fraction),coord(d.t,d.fraction)]);
  const expected = Array.from({length: 121}, (_,i) => {
    const t = maxT * i / 120;
    return coord(t, 2 ** (-t / state.halfLifeS));
  });
  const ticksX=[0,maxT/2,maxT].map(t=>({x:coord(t,0).x,text:Number(t.toPrecision(4)).toString()}));
  const ticksY=[0,.5,1].map(f=>({y:coord(0,f).y,text:String(f)}));
  return {sample,expected,maxT,ticksX,ticksY,cursor:coord(state.t,state.remainingCount/state.decayedFlags.length)};
}

function computeN03DefaultView(params: NuclearRecoilDecayParams, viewport: { width: number; height: number }) {
  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const base = Math.max(1, 0.24 * Math.min(w, h));
  // The viewport is the actual drawable canvas, not the outer window. Leave
  // a real perimeter for fixed-pixel labels instead of reserving a second inspector.
  const availW = 0.88 * w;
  const frame = params.mode === 'half-life-mc' ? halfLifeCompactColumnFrame(viewport) : undefined;
  const availH = frame?.height ?? 0.82 * h;
  const bounds = params.mode === 'cloud-chamber-recoil'
    ? { minX: -2.02, maxX: 2.02, minY: -1.56, maxY: 1.66 }
    : params.mode === 'half-life-mc'
      ? (halfLifePortrait(viewport)?halfLifeViewBounds(viewport):{ minX: -1.92, maxX: 2.24, minY: -1.40, maxY: frame ? 1.08 : 1.64 })
      : { minX: -1.92, maxX: 2.22, minY: -1.24, maxY: 1.22 };
  const ppm = Math.min(availW / (bounds.maxX - bounds.minX), availH / (bounds.maxY - bounds.minY));
  const scale = ppm / base;
  const cxScreen = 0.5 * w;
  const cyScreen = frame?.centerY ?? 0.5 * h;
  const cxWorld = 0.5 * (bounds.minX + bounds.maxX);
  const cyWorld = 0.5 * (bounds.minY + bounds.maxY);
  return {
    scale,
    offsetRatioX: (cxScreen - 0.45 * w - cxWorld * ppm) / w,
    offsetRatioY: (cyScreen - 0.5 * h + cyWorld * ppm) / h
  };
}

export const modernNuclearRecoilDecayPlugin = defineSimulationPlugin<
  NuclearRecoilDecayParams,
  NuclearRecoilDecayState
>({
  meta: {
    id: 'modern-nuclear-recoil-decay',
    title: '核衰变反冲径迹与半衰期蒙特卡洛 (N03)',
    textbookRef: '人教版 选择性必修三 第五章第 2–4 节',
    curriculumTags: ['物理观念', '科学思维', '科学态度与责任'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  defaultView: {
    scale: (p, v) => computeN03DefaultView(p, v).scale,
    offsetRatioX: (p, v) => computeN03DefaultView(p, v).offsetRatioX,
    offsetRatioY: (p, v) => computeN03DefaultView(p, v).offsetRatioY
  },
  paramSchema,
  presets: nuclearRecoilPresets,
  timeSemantics: p => p.mode === 'half-life-mc' ? 'evolving' : 'static-analytic',
  getParamFields: p => (
    p.mode === 'cloud-chamber-recoil' ? ['mode','decayKind','magneticFieldT','massDefectU','parentZ','parentMassU'] :
    p.mode === 'half-life-mc' ? ['mode','nucleiCountN0','halfLifeS','seed'] :
    ['mode','kEffectiveRaw','controlRodAbsorption']
  ).flatMap(key => paramSchema.filter(f=>f.key===key)),
  // The decay source and the initial half-life sample are the only directly
  // addressable scalar groups in this benign N03 slice. The host opens explicit
  // parameter values at t=0; no value is inferred from a drawn trajectory.
  getDirectScalarGroups: (p, viewport) => {
    if (p.mode === 'cloud-chamber-recoil') return [{
      id: 'n03-decay-initial-condition',
      label: '衰变初始条件',
      keys: ['decayKind', 'parentZ', 'parentMassU', 'massDefectU'],
      position: { x: 0, y: 0 },
      requiredLayer: 'main'
    }];
    if (p.mode === 'half-life-mc') {
      // Portrait rendering translates the graph in screen space; convert its
      // exact t=0 endpoint back into the base world frame for the host overlay.
      const shift = halfLifeGraphOffset(viewport);
      // At t=0, leave the trace origin, its ordinate and its legend visible.
      // A wide chart has a real gutter beside the sample grid. Portrait is unchanged.
      const shelf = viewport && viewport.width > 500 ? (() => {
        const m = createWorldMapper(viewport);
        const left = m.toScreen(-1.8, .9).x - (viewport.height<315 && !viewport.canvasControlHandles ? 10 : 0);
        if (left < 134) return undefined;
        const width = Math.min(182, left - 33), top = Math.max(6, m.toY(0) - 84);
        return {x:Math.max(6,left-width-22),y:top+20,top:top+44,bottom:Math.min(viewport.height-6, top+193),editorWidth:width,measuredEditorLeft:left-width-10};
      })() : undefined;
      return [{
        id: 'n03-half-life-initial-sample',
        label: 't=0 初始样本',
        keys: ['nucleiCountN0'],
        position: { x: 0.15 + shift.x, y: 0.9 + shift.y },
        ...(shelf ? { ownerLane: shelf } : {}),
        requiredLayer: 'main'
      }];
    }
    return [];
  },
  getTelemetryChannels: p => p.mode === 'half-life-mc'
    ? [{ key: 'remainingCount', label: '样本未衰变核数', unit: '个', color: '#38bdf8' },
       { key: 'expectedRemainingCount', label: '理论期望核数', unit: '个', color: '#f59e0b' }]
    : p.mode === 'cloud-chamber-recoil'
    ? [{ key: 'qValueMev', label: '理想释能 Q', unit: 'MeV', color: '#f59e0b' },
       { key: 'emittedKineticMev', label: '出射动能', unit: 'MeV', color: '#38bdf8' },
       { key: 'daughterKineticMev', label: '反冲动能', unit: 'MeV', color: '#4ade80' },
       ...(p.magneticFieldT === 0 ? [] : [{ key: 'radiusRatio', label: '数值拟合半径比', unit: '', color: '#a855f7' }, { key: 'radiusEmittedM', label: '出射拟合半径', unit: 'm', color: '#38bdf8' }, { key: 'radiusDaughterM', label: '反冲拟合半径', unit: 'm', color: '#f59e0b' }])]
    : [{ key: 'kEff', label: '抽象代际期望系数', unit: '', color: '#a855f7' }],
  engine: {
    createInitialState,
    step: stepNuclearRecoilDecay,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'main', label: '云室轨迹 / 半衰期网格 / 链式倍增', defaultVisible: true }
  ],
  telemetryChannels: [
    { key: 'qValueMev', label: '核反应释能 Q', unit: 'MeV', color: '#f59e0b' },
    { key: 'radiusRatio', label: '半径比 R₁/R₂', unit: '', color: '#38bdf8' },
    { key: 'remainingCount', label: '未衰变核数 N(t)', unit: '个', color: '#4ade80' },
    { key: 'kEff', label: '倍增系数 k_eff', unit: '', color: '#a855f7' }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'modern-nuclear-recoil-decay',
      title: '核衰变反冲径迹与半衰期',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<NuclearRecoilDecayParams>
  },
  exportDiagramIR: (state, params) => {
    const primitives: DiagramPrimitive[] = [];
    if (params.mode === 'cloud-chamber-recoil') {
      const g=recoilDiagramGeometry(state);
      primitives.push({kind:'polyline', points:g.emitted},
        {kind:'polyline',points:g.daughter,dashed:true},
        {kind:'circle',cx:0,cy:0,r:0.009,fill:false},
        {kind:'text',x:0,y:1.45,text:params.decayKind==='alpha'?'α 二体理想化':'β⁻ 端点理想化（反中微子能量趋零）',align:'middle'},
        {kind:'text',x:0,y:-1.69,text:params.magneticFieldT===0?'B=0：无有限曲率半径；同一比例':'同一比例的轨迹截段；非同时刻',align:'middle'},
        {kind:'text',...RECOIL_LEGEND_POSITION,text:'实线：出射粒子；虚线：反冲子核',align:'middle'});
      if(g.inset)primitives.push(
        {kind:'rect',x:-1.85,y:-0.81,width:1.60,height:1.62,dashed:true},
        {kind:'polyline',points:g.inset.points,dashed:true},
        {kind:'circle',cx:g.inset.origin.x,cy:g.inset.origin.y,r:0.012},
        {kind:'text',x:-1.05,y:1.02,text:'子核局部放大',align:'middle'},
        {kind:'text',x:-1.05,y:-1.02,text:'×'+g.inset.factor.toPrecision(4)+'（相对主图）',align:'middle'}
      );
    } else if (params.mode === 'half-life-mc') {
      const plot=halfLifePlot(state);
      primitives.push({kind:'line',x1:.15,y1:-.9,x2:2.1,y2:-.9},
        {kind:'line',x1:.15,y1:-.9,x2:.15,y2:.9},
        {kind:'polyline',points:plot.sample},
        {kind:'polyline',points:plot.expected,dashed:true},
        {kind:'text',x:1.1,y:1.25,text:'样本阶梯 / 理论期望（虚线）',align:'middle'},
        {kind:'text',x:.15,y:1.04,text:'N/N₀',align:'middle'},
        {kind:'text',x:2.1,y:-1.30,text:'t / s',align:'end'},
        {kind:'circle',cx:plot.cursor.x,cy:plot.cursor.y,r:.025,fill:true},
        {kind:'text',x:-1.1,y:.5,text:'N(t) = '+state.remainingCount+' / '+state.decayedFlags.length,align:'middle'},
        {kind:'text',x:-1.1,y:.22,text:'t = '+state.t.toFixed(3)+' s',align:'middle'});
      for(const tick of plot.ticksX)primitives.push({kind:'line',x1:tick.x,y1:-.9,x2:tick.x,y2:-.95},{kind:'text',x:tick.x,y:-1.1,text:tick.text,align:'middle'});
      for(const tick of plot.ticksY)primitives.push({kind:'line',x1:.1,y1:tick.y,x2:.15,y2:tick.y},{kind:'text',x:.06,y:tick.y,text:tick.text,align:'end'});
    } else {
      const maxN=Math.max(10,...state.chainGenerations.map(g=>g.neutrons));
      const barW=3.8/state.chainGenerations.length;
      for(const [i,g] of state.chainGenerations.entries()){
        primitives.push({kind:'rect',x:-1.8+i*barW+.05,y:-.9,width:barW-.1,height:g.neutrons/maxN*1.55});
        primitives.push({kind:'text',...generationCaptionAnchor(i,state.chainGenerations.length),text:'G'+g.generation,align:'middle'});
      }
      primitives.push({kind:'text',x:0,y:1.05,text:'抽象代际期望（非时间轨迹）',align:'middle'});
    }
    return {
      // Print-size aspect: preserve one physical scale while reducing unused side paper.
      width: 580,
      height: 440,
      viewBox: params.mode==='cloud-chamber-recoil'?RECOIL_EXPORT_BOUNDS:{ minX: -2.4, minY: -1.6, maxX: 2.4, maxY: 1.6 },
      title: params.mode === 'half-life-mc' ? '半衰期：合成样本与理论期望' : '云室衰变径迹与核反应配图',
      primitives: primitives.map(prim => prim.kind === 'text' ? {
        ...prim,
        svgFontSize: /^(?:G\d+|[\d.]+|N\/N₀|t \/ s)$/.test(prim.text) ? 14 :
          /^(?:α 二体|β⁻ 端点|样本阶梯|抽象代际)/.test(prim.text) ? 18 : 16
      } : prim)
    };
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    const m = createWorldMapper(viewport);
    if (!activeLayers.has('main')) return;
    ctx.save();
    // N03 teaching text is screen-space ink, not a physical length. Match
    // the actual canvas density of its host handles on large classroom screens.
    const mark = Math.max(classroomMarkScale(viewport.width, viewport.height), Math.min(2.5, viewport.width/1000, viewport.height/600));
    const strokeScale = Math.max(1, mark * 0.85);
    const titlePx = Math.round(15 * mark);
    const bodyPx = Math.round(14 * mark);
    const smallPx = Math.round(13 * mark);
    const tickPx = Math.round(12 * mark);
    const hostObstacles = viewport.hostLabelObstacles ?? [];
    const labels: CanvasLabel[] = [];

    if (params.mode === 'cloud-chamber-recoil') {
      const g=recoilDiagramGeometry(state);
      const projector=viewport.theme==='projector';
      const ink=projector?'#1e293b':'#e2e8f0';
      const emittedColor=projector?'#0369a1':'#38bdf8';
      const daughterColor=projector?'#b45309':'#f59e0b';

      ctx.strokeStyle = 'rgba(56,189,248,0.35)';
      ctx.lineWidth = strokeScale;
      ctx.beginPath();
      const magneticTop = m.toScreen(1.65, 0.4);
      const magneticBottom = m.toScreen(1.65, -0.8);
      ctx.moveTo(magneticTop.x, magneticTop.y);
      ctx.lineTo(magneticBottom.x, magneticBottom.y);
      ctx.stroke();

      const drawTrack = (pts: readonly { x: number; y: number }[], color: string, lw: number, dashed=false) => {
        if (pts.length < 2) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.setLineDash(dashed?[5*strokeScale,3*strokeScale]:[]);
        ctx.beginPath();
        pts.forEach((p, idx) => {
          const point = m.toScreen(p.x, p.y);
          const sx = point.x;
          const sy = point.y;
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();ctx.setLineDash([]);
      };

      drawTrack(g.emitted,emittedColor,Math.max(1.25*strokeScale,m.len(0.014)));
      drawTrack(g.daughter,daughterColor,Math.max(1*strokeScale,m.len(0.012)),true);
      const origin=m.toScreen(0,0);
      ctx.strokeStyle=projector?'#be123c':'#f43f5e';ctx.lineWidth=strokeScale;
      ctx.beginPath();ctx.arc(origin.x,origin.y,Math.max(2*mark,m.len(0.009)),0,2*Math.PI);ctx.stroke();
      if(g.inset){
        const tl=m.toScreen(-1.85,.81),br=m.toScreen(-.25,-.81);
        ctx.strokeStyle=projector?'#94a3b8':'rgba(148,163,184,.55)';ctx.lineWidth=strokeScale;ctx.setLineDash([5*strokeScale,4*strokeScale]);
        ctx.strokeRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);ctx.setLineDash([]);
        drawTrack(g.inset.points,daughterColor,Math.max(1.5*strokeScale,m.len(.015)),true);
        const o=m.toScreen(g.inset.origin.x,g.inset.origin.y);
        ctx.strokeStyle=projector?'#be123c':'#f43f5e';ctx.beginPath();ctx.arc(o.x,o.y,Math.max(2*mark,m.len(.012)),0,2*Math.PI);ctx.stroke();
        labels.push(
          {id:'daughter-inset-title',...m.toScreen(-1.05,1.02),text:'子核局部放大',color:ink,font:`bold ${bodyPx}px ui-sans-serif, system-ui`,height:bodyPx+6},
          {id:'daughter-inset-factor',...m.toScreen(-1.05,-1.02),text:'×'+g.inset.factor.toPrecision(4)+'（相对主图）',color:ink,font:`${smallPx}px ui-sans-serif, system-ui`,height:smallPx+6}
        );
      }
      labels.push({id:'recoil-legend',...m.toScreen(RECOIL_LEGEND_POSITION.x,RECOIL_LEGEND_POSITION.y),text:'实线：出射粒子；虚线：反冲子核',color:ink,font:`${smallPx}px ui-sans-serif, system-ui`,height:smallPx+6});

      labels.push(
        { id: 'cloud-chamber-summary', ...m.toScreen(-0.1, 1.55), text: `${params.decayKind === 'alpha' ? 'α 二体理想化' : 'β⁻ 端点理想化'} | Q = ${state.recoil.qValueMev.toFixed(3)} MeV`, color: ink, font: `bold ${titlePx}px ui-sans-serif, system-ui`, height: titlePx + 6 },
      );
      const radiusText = state.recoil.radiusRatioMeasured === undefined ? '无有限圆半径／无法拟合' : `数值拟合 R₁/R₂ = ${state.recoil.radiusRatioMeasured.toFixed(6)}`;
      const radiusNote = state.recoil.radiusRatioMeasured === undefined ? '' : '（同一比例，轨迹截段）';
      const radiusFont = `${bodyPx}px ui-sans-serif, system-ui`;
      ctx.font = radiusFont;
      const radiusAnchor = m.toScreen(-0.1, 1.32);
      const wrapRadius = radiusNote !== '' && ctx.measureText(radiusText + radiusNote).width + 28 > viewport.width;
      labels.push({id:'cloud-chamber-radius', ...radiusAnchor, text:wrapRadius ? radiusText : radiusText + radiusNote, color:ink,font:radiusFont,height:bodyPx+6});
      if(wrapRadius) labels.push({id:'cloud-chamber-radius-note',x:radiusAnchor.x,y:radiusAnchor.y-bodyPx-12,text:radiusNote,color:ink,font:radiusFont,height:bodyPx+6});
      resolveAndDrawLabels(ctx, labels, viewport.width, viewport.height, hostObstacles);
      ctx.restore();
      return;
    }

    if (params.mode === 'half-life-mc') {
      const projector=viewport.theme==='projector';
      const ink=projector?'#1e293b':'#e2e8f0';
      const muted=projector?'#475569':'#94a3b8';
      const n = state.decayedFlags.length,portrait=halfLifePortrait(viewport);
      const {cols,cell,x:gx0,y:gy0}=halfLifeGridLayout(n,viewport);
      const shift=halfLifeGraphOffset(viewport),graph=createWorldMapper({...viewport,offsetX:viewport.offsetX+shift.x*m.ppm,offsetY:viewport.offsetY-shift.y*m.ppm});

      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        ctx.fillStyle = state.decayedFlags[i] ? (projector?'#cbd5e1':'#334155') : (projector?'#15803d':'#4ade80');
        const point = m.toScreen(gx0 + c * cell, gy0 - r * cell);
        // Leave real ink clearance for the 0.5 tick in the short, wide file.
        if(viewport.width>500 && viewport.height<315 && !viewport.canvasControlHandles)point.x-=10;
        ctx.fillRect(point.x, point.y, m.len(cell * 0.78), m.len(cell * 0.78));
      }

      const graphTopLeft = graph.toScreen(0.15, 0.9);
      const graphBottomRight = graph.toScreen(2.1, -0.9);
      const px0 = graphTopLeft.x;
      const py0 = graphBottomRight.y;
      const pw = graphBottomRight.x - px0;
      const ph = py0 - graphTopLeft.y;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5 * strokeScale;
      ctx.beginPath();
      ctx.moveTo(px0, py0 - ph);
      ctx.lineTo(px0, py0);
      ctx.lineTo(px0 + pw, py0);
      ctx.stroke();
      // The standalone exporter uses its parameter panel, not host-painted
      // handles. Do not reserve or paint an inert rail in that canvas.
      if (viewport.canvasControlHandles) {
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = strokeScale;
        ctx.beginPath();
        const halfLifeRailA = graph.toScreen(0.15, HALF_LIFE_RAIL_Y);
        const halfLifeRailB = graph.toScreen(2.1, HALF_LIFE_RAIL_Y);
        ctx.moveTo(halfLifeRailA.x, halfLifeRailA.y);
        ctx.lineTo(halfLifeRailB.x, halfLifeRailB.y);
        ctx.stroke();
      }

      const plot=halfLifePlot(state);
      const drawPoly = (points: readonly {x:number;y:number}[], col:string, dash:boolean) => {
        ctx.strokeStyle=col;ctx.lineWidth=2.5*strokeScale;ctx.setLineDash(dash?[5*strokeScale,4*strokeScale]:[]);
        ctx.beginPath();
        points.forEach((d,i)=>{const p=graph.toScreen(d.x,d.y);if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);});
        ctx.stroke();ctx.setLineDash([]);
      };
      drawPoly(plot.expected,projector?'#b45309':'#f59e0b',true);
      drawPoly(plot.sample,projector?'#0369a1':'#38bdf8',false);
      const cursor=graph.toScreen(plot.cursor.x,plot.cursor.y);
      ctx.fillStyle=projector?'#0369a1':'#38bdf8';ctx.beginPath();ctx.arc(cursor.x,cursor.y,Math.max(3*mark,m.len(.025)),0,2*Math.PI);ctx.fill();
      // Axis ticks have fixed anchors; the graph and exported diagram use the same tick coordinates.
      ctx.font=`${tickPx}px ui-sans-serif, system-ui`;ctx.fillStyle=muted;ctx.strokeStyle=muted;ctx.lineWidth=strokeScale;
      for(const tick of plot.ticksX){const a=graph.toScreen(tick.x,-.9),b=graph.toScreen(tick.x,-.95),p=graph.toScreen(tick.x,-1.1);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.textAlign='center';ctx.fillText(tick.text,p.x,p.y);}
      for(const tick of plot.ticksY){const a=graph.toScreen(.1,tick.y),b=graph.toScreen(.15,tick.y),p=graph.toScreen(.06,tick.y);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.textAlign='right';ctx.fillText(tick.text,p.x,p.y+4*mark);}
      const yl=graph.toScreen(.15,1.04),xl=graph.toScreen(2.1,-1.3);ctx.textAlign='center';ctx.fillText('N/N₀',yl.x,yl.y);ctx.textAlign='right';ctx.fillText('t / s',xl.x,xl.y);
      // CSS lettering is not part of the physical scale. In a short wide pupil
      // canvas reserve two real caption rows instead of spilling N(t) onto the data.
      const compact = halfLifeCompactColumnFrame(viewport) ??
        (viewport.width > 500 && viewport.height < 315 && !viewport.canvasControlHandles ? {
          summary:{x:viewport.width*.5,y:19},
          gridLegend:{x:viewport.width*.32,y:47},
          graphLegend:{x:viewport.width*.68,y:47}
        } : undefined);
      const gridLegendAnchor=compact?.gridLegend ?? (portrait?m.toScreen(0,1.77):m.toScreen(-1.05,1.16));
      // Keep the unscaled grid legend clear of the anchored ordinate label.
      const yAxisObstacle={x:yl.x,y:yl.y-tickPx*.35,width:ctx.measureText('N/N₀').width+8,height:tickPx+8};
      const graphLegendText = '样本 / 理论（虚线）';
      const graphLegendFont = `${smallPx}px ui-sans-serif, system-ui`;
      let graphLegendAnchor = compact?.graphLegend ?? m.toScreen(1.15, 1.16);
      if (portrait) {
        // The chart heading occupies the gap below the last grid row. Keep it
        // beside, not above, the ordinate; the generic collision resolver can
        // otherwise move it up by a full line into the green grid.
        const bottom = gy0 - (Math.ceil(n / cols) - 1 + .78) * cell;
        const gridBottomY = m.toScreen(gx0, bottom).y;
        ctx.font = graphLegendFont;
        const halfWidth = (ctx.measureText(graphLegendText).width + 12) / 2;
        graphLegendAnchor = {
          x: Math.max(m.toScreen(.25, .62).x, yl.x + yAxisObstacle.width / 2 + halfWidth + 3),
          y: (gridBottomY + graphTopLeft.y) / 2
        };
      }
      labels.push({id:'half-life-grid-legend',...gridLegendAnchor,text:'绿：未衰变 · 灰：已衰变',font:`${smallPx}px ui-sans-serif, system-ui`,color:muted,height:smallPx+6});
      labels.push({id:'half-life-legend',...graphLegendAnchor,text:graphLegendText,font:graphLegendFont,color:muted,height:smallPx+6});

      labels.push({ id: 'half-life-summary', ...(compact?.summary ?? (portrait?m.toScreen(0,2.07):m.toScreen(.12, 1.56))), text: `N(t) = ${state.remainingCount}/${n} · t/T₁/₂ = ${(state.t / state.halfLifeS).toFixed(2)}`, color: ink, font: `bold ${titlePx}px ui-sans-serif, system-ui`, height: titlePx + 6 });
      resolveAndDrawLabels(ctx, labels, viewport.width, viewport.height, [...hostObstacles,yAxisObstacle]);
      ctx.restore();
      return;
    }

    const chainPaper=viewport.theme==='projector';
    const bx0 = -1.8;
    const by0 = -0.9;
    const bw = 3.8;
    const bh = 1.55;
    const maxN = Math.max(10, ...state.chainGenerations.map((g) => g.neutrons));
    const barW = bw / state.chainGenerations.length;
    state.chainGenerations.forEach((g, idx) => {
      const h = (g.neutrons / maxN) * bh;
      const barTopLeft = m.toScreen(bx0 + idx * barW + 0.05, by0 + h);
      ctx.fillStyle = state.kEff > 1.02 ? (chainPaper?'#b91c1c':'#ef4444') : state.kEff < 0.98 ? (chainPaper?'#0369a1':'#38bdf8') : (chainPaper?'#15803d':'#4ade80');
      ctx.fillRect(barTopLeft.x, barTopLeft.y, m.len(Math.max(0.04, barW - 0.1)), m.len(h));
      ctx.fillStyle = chainPaper?'#334155':'#e2e8f0';
      ctx.font = `${smallPx}px ui-sans-serif, system-ui`;
      const anchor = generationCaptionAnchor(idx,state.chainGenerations.length);
      const label = m.toScreen(anchor.x,anchor.y);
      const caption = `G${g.generation}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      const ascent = ctx.measureText(caption).actualBoundingBoxAscent || smallPx;
      ctx.fillText(caption,label.x,generationCaptionBaseline(label.y,m.toScreen(0,by0).y,ascent,mark));
    });
    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = strokeScale;
    ctx.beginPath();
    const rodRailTop = m.toScreen(1.85, 0.65);
    const rodRailBottom = m.toScreen(1.85, -0.9);
    ctx.moveTo(rodRailTop.x, rodRailTop.y);
    ctx.lineTo(rodRailBottom.x, rodRailBottom.y);
    ctx.stroke();
    const regime = state.kEff > 1.02 ? '期望增长' : state.kEff < 0.98 ? '期望下降' : '期望近似不变';
    labels.push({ id: 'chain-reaction-summary', ...m.toScreen(0, 1.05), text: `抽象代际期望（非时间仿真） → ${regime}`, color: chainPaper?'#1e293b':'#e2e8f0', font: `bold ${titlePx}px ui-sans-serif, system-ui`, height: titlePx + 6 });
    resolveAndDrawLabels(ctx, labels, viewport.width, viewport.height, hostObstacles);
    ctx.restore();
  },
  getControlHandles: (state, params, viewport) => {
    if (params.mode === 'cloud-chamber-recoil') {
      return [
        {
          id: 'cloud-magnetic-field',
          label: `B=${params.magneticFieldT.toFixed(1)} T`,
          position: { x: 1.65, y: -0.8 + ((params.magneticFieldT + 3) / 6) * 1.2 },
          handleKind: 'point',
          color: '#38bdf8',
          onDrag: (world) => ({
            magneticFieldT: Number(Math.max(-3, Math.min(3, Math.round((-3 + ((world.y + 0.8) / 1.2) * 6) * 10) / 10)).toFixed(1))
          })
        }
      ];
    }
    if (params.mode === 'half-life-mc') {
      return [
        {
          id: 'half-life-slider',
          label: `T₁/₂=${params.halfLifeS.toFixed(1)} s`,
          position: { x: halfLifeRail(viewport).left + (params.halfLifeS / 6) * 1.95, y: halfLifeRail(viewport).y },
          handleKind: 'point',
          color: '#fbbf24',
          onDrag: (world) => ({
            halfLifeS: Number(Math.max(0.5, Math.min(6, Math.round((((world.x - halfLifeRail(viewport).left) / 1.95) * 6) * 2) / 2)).toFixed(1))
          })
        }
      ];
    }
    return [
      {
        id: 'control-rod-absorption',
        label: `移除比例=${(params.controlRodAbsorption * 100).toFixed(0)}%`,
        position: { x: 1.85, y: -0.9 + (params.controlRodAbsorption / 0.85) * 1.55 },
        handleKind: 'point',
        color: '#4ade80',
        onDrag: (world) => ({
          controlRodAbsorption: Number(Math.max(0, Math.min(0.85, Math.round((((world.y + 0.9) / 1.55) * 0.85) * 50) / 50)).toFixed(2))
        })
      }
    ];
  },
  getForceVectors: (state, params) => {
    if (params.mode !== 'cloud-chamber-recoil' || params.magneticFieldT === 0) return [];
    const points = state.recoil.emittedTrackCm;
    if (points.length < 2) return [];
    const index = Math.min(points.length - 1, Math.max(1, Math.floor(points.length * 0.25)));
    const point = points[index]!;
    const previous = points[index - 1]!;
    const tangentX = point.x - previous.x;
    const tangentY = point.y - previous.y;
    const tangentLength = Math.hypot(tangentX, tangentY);
    if (tangentLength < 1e-12) return [];

    const chargeNumber = params.decayKind === 'alpha' ? 2 : -1;
    const massKg = params.decayKind === 'alpha' ? 6.6446573357e-27 : 9.1093837139e-31;
    const momentum = state.recoil.momentumSi;
    const gamma = Math.sqrt(1 + (momentum / (massKg * 299792458)) ** 2);
    const speed = momentum / (gamma * massKg);
    const charge = chargeNumber * 1.602176634e-19;
    const forceMagnitude = Math.abs(charge) * speed * Math.abs(params.magneticFieldT);
    const worldScale = recoilScale(state);
    const tangentXUnit = tangentX / tangentLength;
    const tangentYUnit = tangentY / tangentLength;
    return [
      {
        id: 'emitted-lorentz-force',
        label: 'F洛 = qv×B',
        origin: { x: point.x * worldScale, y: point.y * worldScale },
        force: {
          x: charge * speed * params.magneticFieldT * tangentYUnit,
          y: -charge * speed * params.magneticFieldT * tangentXUnit
        },
        color: '#38bdf8',
        category: 'magnetic' as const,
        unit: 'N'
      }
    ].map((vector) => ({
      ...vector,
      force: {
        x: vector.force.x * (forceMagnitude / Math.max(1e-300, Math.hypot(vector.force.x, vector.force.y))),
        y: vector.force.y * (forceMagnitude / Math.max(1e-300, Math.hypot(vector.force.x, vector.force.y)))
      }
    }));
  },
  formatFormulas: (state, params) => {
    if(params.mode==='half-life-mc')return [{id:'half-life',label:'样本与理论期望',latex:'\\mathbb{E}[N(t)]=\\allowbreak N_0\\,2^{-t/T_{1/2}}',substitutedLatex:'N_{\\rm sample}='+state.remainingCount+',\\allowbreak\\; \\mathbb{E}[N]='+ (state.decayedFlags.length*2**(-state.t/state.halfLifeS)).toFixed(2)}];
    if(params.mode==='chain-fission')return [{id:'generation-expectation',label:'抽象代际期望；非时间轨迹',latex:'\\mathbb{E}[N_g]'}];
    const r=state.recoil;
    return [{id:'nuclear-einstein',label:params.decayKind==='alpha'?'α 二体理想化':'β⁻ 端点理想化',latex:'Q=\\Delta m c^2\\allowbreak=K_1+K_2',substitutedLatex:'Q='+r.qValueMev.toFixed(4)+'\\,\\mathrm{MeV},\\allowbreak\\; K_1+K_2='+(r.emittedKineticMev+r.daughterKineticMev).toFixed(4)+'\\,\\mathrm{MeV}'},
      ...(r.radiusRatioMeasured===undefined?[]:[{id:'recoil-ratio',label:'同动量大小的理想磁轨迹',latex:'R_1/R_2=|q_2/q_1|',substitutedLatex:'R_1/R_2='+r.radiusRatioMeasured.toFixed(6)}])];
  }
});

export default modernNuclearRecoilDecayPlugin;
