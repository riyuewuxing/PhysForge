import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, resolveLabelBoxes, type LabelObstacle, type CanvasLabel, type ParamFieldSpec, type DiagramPrimitive, type TelemetryChannelSpec } from '@physforge/sim-sdk';
import { mechanicsErrorPresets } from './presets.js';
import { exactHeavyHangerLesson, heavyHangerSummary } from './heavyHangerLesson.js';
import { exactIdealCompensatedLesson, idealCompensatedIntercepts } from './idealCompensatedLesson.js';
import { exactOverCompensatedLesson, overCompensatedIntercepts } from './overCompensatedLesson.js';
import { afGeometry, graphItems, tapeGeometry, tapeY, type GraphRole } from './geometry.js';
import { compactEndpointTickIndices } from './compactGraphTicks.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepMechanicsErrorLab,
  tapeReplayFrame,
  type MechanicsErrorParams,
  type MechanicsErrorState
} from './engine.js';


// Preserve a common world transform for graph, paper tape and draggable ruler.
 // Compact labels reserve measured screen margins; the wide layout is unchanged.
function compactPpm(width:number,height:number){return Math.max(8,Math.min((width-74)/3.8,(height-172)/2.44));}
const underCompensatedStock=mechanicsErrorPresets.find(x=>x.id==='af-under-compensated-f-intercept')?.params;
/** The active hanger control and ruler zero do not alter this same calibrated sweep. */
function exactUnderLesson(params:MechanicsErrorParams):boolean{
  return !!underCompensatedStock&&Object.entries(underCompensatedStock).every(([key,value])=>
    key==='hangerMassKg'||params[key as keyof MechanicsErrorParams]===value);
}
function underIntercepts(s:MechanicsErrorState):string{
  return '理论 F₀='+s.analyticInterceptF.toFixed(3)+' N（未采点） · OLS 外推 F='+s.interceptFitF.toFixed(4)+' N';
}
const paramSchema: readonly ParamFieldSpec<MechanicsErrorParams>[] = [
  {
    key: 'scenario',
    kind: 'select',
    label: '扫测范围与预设类型',
    defaultValue: 'under-compensated',
    options: [
      { value: 'ideal-compensated', label: '恰当平衡阻力（小质量近似过原点）' },
      { value: 'under-compensated', label: '平衡不足/水平阻力 (正 F 截距)' },
      { value: 'over-compensated', label: '过度平衡倾角过大 (正 a 截距)' },
      { value: 'heavy-hanger-bend', label: '钩码质量过大 m≈M (末端弯曲)' },
      { value: 'synthetic-tape', label: '独立合成运动学纸带（非实测）' }
    ]
  },
  { key: 'cartMassKg', kind: 'number', label: '小车质量 M', unit: 'kg', defaultValue: 0.4, min: 0.1, max: 1.5, step: 0.05 },
  { key: 'hangerMassKg', kind: 'number', label: '当前悬挂钩码 m', unit: 'kg', defaultValue: 0.04, min: 0, max: 0.5, step: 0.01 },
  { key: 'trackTiltDeg', kind: 'number', label: '木板倾角 θ', unit: '°', defaultValue: 0, min: 0, max: 10, step: 0.5 },
  { key: 'frictionForceN', kind: 'number', label: '轨道阻力 f', unit: 'N', defaultValue: 0.06, min: 0, max: 0.3, step: 0.01 },
  { key: 'readingNoiseMm', kind: 'number', label: '刻度读数高斯噪声 σ', unit: 'mm', defaultValue: 0, min: 0, max: 0.8, step: 0.05 },
  { key: 'seed', kind: 'number', label: 'PRNG 随机种子', defaultValue: 20261122, min: 1, max: 99999999, step: 1 },
  { key: 'syntheticAccelerationMps2', kind: 'number', label: '指定匀加速度 a', unit: 'm/s²', defaultValue: 2.5, min: 0, max: 5, step: .1 },
  { key: 'rulerOffsetCm', kind: 'number', label: '纸带刻度尺零点偏移', unit: 'cm', defaultValue: 0, min: -5, max: 20, step: 0.1 },
  {
    key: 'phyphoxOverlayCsv',
    kind: 'select',
    label: 'CSV 对照（内置示例）',
    defaultValue: '',
    options: [
      { value: '', label: '不叠加对照散点' },
      { value: '0.1;0.08\n0.2;0.31\n0.4;0.79', label: '分号 CSV 教学示例（非已核实实测）' }
    ]
  }
];

const standardChannels:readonly TelemetryChannelSpec[]=[
    { key: 'aTrueMps2', label: '真实加速度 a_true', unit: 'm/s²', color: '#4ade80' },
    { key: 'aDiffMeasuredMps2', label: '逐差法测得加速度', unit: 'm/s²', color: '#38bdf8' },
    { key: 'interceptFitA', label: '拟合 a 轴截距', unit: 'm/s²', color: '#f59e0b' },
    { key: 'rSquared', label: '线性拟合决定系数 R²', unit: '', color: '#a855f7' }
];
const tapeChannels:readonly TelemetryChannelSpec[]=[
  {key:'aTrueMps2',label:'指定合成加速度',unit:'m/s²',color:'#4ade80'},
  {key:'aDiffMeasuredMps2',label:'六段逐差加速度',unit:'m/s²',color:'#38bdf8'},
  {key:'tapeEndpointM',label:'末点 x(0.6 s)',unit:'m',color:'#fbbf24'}
];
function syntheticTapeIR(state:MechanicsErrorState,params:MechanicsErrorParams){
  const tape=tapeGeometry(state,params);
  const primitives:DiagramPrimitive[]=[
    {kind:'line',x1:-1.75,y1:0,x2:1.75,y2:0},
    {kind:'text',x:0,y:.72,text:'50 Hz 合成纸带 · T=0.10 s · 非实测',align:'middle'},
    {kind:'text',x:0,y:-.74,text:'x(0.6 s)='+ (state.tapeDots[6]!.posCm*.01).toFixed(4)+' m',align:'middle'}
  ];
  for(const dot of tape.dots){
    primitives.push({kind:'circle',cx:dot.x,cy:0,r:.022,fill:true},
      {kind:'line',x1:dot.x,y1:0,x2:dot.x,y2:dot.index%2?.22:-.22},
      {kind:'text',x:-1.75+3.5*(dot.index+.5)/7,y:-.48,text:'x'+dot.index+'='+dot.reading.toFixed(2),align:'middle'});
  }
  return {width:760,height:310,viewBox:{minX:-2,minY:-.95,maxX:2,maxY:.95},title:'合成纸带 · 读数 cm',primitives};
}
export const expMechanicsErrorLabPlugin = defineSimulationPlugin<MechanicsErrorParams, MechanicsErrorState>({
  meta: {
    id: 'exp-mechanics-error-lab',
    title: '力学实验真误差与纸带逐差仿真台 (X01)',
    textbookRef: '人教版 必修第一册 第四章 · 探究 a-F 异常图线溯源',
    curriculumTags: ['科学探究', '科学思维', '物理观念'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  paramSchema,
  presets: mechanicsErrorPresets,
  timeSemantics:params=>params.scenario==='synthetic-tape'?'static-analytic':'evolving',
  getParamFields:params=>paramSchema.filter(f=>params.scenario==='synthetic-tape'?['scenario','syntheticAccelerationMps2','rulerOffsetCm'].includes(f.key):f.key!=='syntheticAccelerationMps2'),
  getTelemetryChannels:params=>params.scenario==='synthetic-tape'?tapeChannels:standardChannels,
  // The synthetic tape has a visible apparatus and a genuine scalar initial
  // condition. Other a-F inputs stay in the inspector because no cart, hanger,
  // or incline is drawn in those views.
  getDirectScalarGroups: params => params.scenario==='synthetic-tape' ? [{
    id: 'synthetic-tape-acceleration',
    label: '指定加速度 a',
    keys: ['syntheticAccelerationMps2'],
    position: { x: -1.6, y: tapeY + .22 },
    requiredLayer: 'tape'
  }] : [],
  engine: {
    createInitialState,
    step: stepMechanicsErrorLab,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'tape', label: '50Hz 打点纸带缩放刻度', defaultVisible: true },
    { id: 'afCurve', label: 'a-F 拟合曲线与 CSV 实验叠加', defaultVisible: true }
  ],
  telemetryChannels: standardChannels,
  defaultView: {
    scale: (_p,v)=>v.width<600?compactPpm(v.width,v.height)/(.24*Math.min(v.width,v.height)):.78,
    offsetRatioX: (_p,v)=>v.width<600?.05:0,
    offsetRatioY: (_p,v)=>{
      if(v.width>=600)return -.045;
      const ppm=compactPpm(v.width,v.height);
      const origin=Math.max(78+1.34*ppm,Math.min(v.height*.40,v.height-94-1.1*ppm));
      return origin/v.height-.5;
    }
  },
  getControlHandles: (state, params, viewport) => {
    const g=tapeGeometry(state,params);
    const mapper=viewport?createWorldMapper(viewport):null;
    const ppm=mapper?.len(1)??0;
    const tiny=!!viewport&&viewport.width>0&&viewport.height>0&&Number.isFinite(viewport.scale)&&viewport.scale>0&&viewport.width<600&&exactUnderLesson(params)&&Number.isFinite(ppm)&&ppm>0&&ppm*3.5<120;
    // Keep the control at the same ruler x, but above the paper dots. The
    // horizontal inverse mapping remains exactly g.offsetAtX(worldPos.x).
    const handleY=tapeY+(tiny?11/ppm:0);
    return [{
      id: 'tape-ruler-origin',
      label: `零点 ${g.offset.toFixed(1)}cm`,
      position: {x:g.zeroX,y:handleY},
      handleKind: 'point',
      color: '#fbbf24',
      requiredLayer: 'tape',
      onDrag: worldPos => ({rulerOffsetCm:Number(g.offsetAtX(worldPos.x).toFixed(1))})
    }];
  },
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'exp-mechanics-error-lab',
      title: '力学核心实验真误差仿真台',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<MechanicsErrorParams>
  },
  exportDiagramIR: (state,params) => state.syntheticTapeOnly?syntheticTapeIR(state,params):({
    width: 760, height: 460,
    viewBox: {minX:-2.3,minY:-1.75,maxX:2.2,maxY:.92},
    title:'a-F 实验：精确理论、拟合与测点',
    primitives:[...graphItems(state,params).map(i=>i.primitive),...(exactUnderLesson(params)?[
      {kind:'mathLabel' as const,x:0,y:.80,text:underIntercepts(state),align:'middle' as const,fontSize:13}
    ]:[])]
  }),
  renderCanvas: (ctx,state,params,viewport,activeLayers) => {
    const m=createWorldMapper(viewport), toScreen=m.toScreen;
    const projector=viewport.theme==='projector';
    const ink=projector?'#172033':'#e2e8f0';
    const labels:CanvasLabel[]=[];
    // Report only the ink already painted, never relocate calibrated ticks.
    const reportInk=(viewport as typeof viewport & {reportHostCaptionObstacle?:(box:LabelObstacle)=>void}).reportHostCaptionObstacle;
    const reportBounds=(left:number,top:number,right:number,bottom:number)=>{
      if(reportInk&&[left,top,right,bottom].every(Number.isFinite))
        reportInk({x:(left+right)/2,y:(top+bottom)/2,width:right-left,height:bottom-top});
    };
    const reportText=(text:string,x:number,y:number)=>{
      if(!reportInk)return;
      const b=ctx.measureText(text);
      reportBounds(x-b.actualBoundingBoxLeft,y-b.actualBoundingBoxAscent,x+b.actualBoundingBoxRight,y+b.actualBoundingBoxDescent);
    };
    const compact=viewport.width<600;
    const overLesson=exactOverCompensatedLesson(params);
    const heavyLesson=exactHeavyHangerLesson(params);
    const idealLesson=exactIdealCompensatedLesson(params);
    const numericInkLesson=overLesson||heavyLesson||idealLesson;
    const lesson=exactUnderLesson(params)||numericInkLesson;
    const referenceInk=viewport.referenceChartLane?Math.max(12,Math.round(12*Math.min(viewport.width/972,viewport.height/514))):0;
    const baselineLegible=Math.max(referenceInk,lesson?Math.round(12*classroomMarkScale(viewport.width,viewport.height)*100)/100:Math.max(10,Math.round(11*classroomMarkScale(viewport.width,viewport.height))));
    // The dense quantitative graph has fixed physical tick/cell anchors.
    // Grow text progressively without rescaling any world geometry.
    const textScale=Math.max(1,Math.min(viewport.width/1024,viewport.height/571));
    const standardLegible=baselineLegible>=25?baselineLegible:Math.round(baselineLegible*(1+.35*Math.min(1,Math.max(0,(textScale-1)/2)))*100)/100;
    const legible=idealLesson?Math.max(standardLegible,Math.min(34,Math.round(viewport.height/60))):standardLegible;
    const compactBoxes:{id:string;text:string;left:number;right:number;top:number;bottom:number}[]=[];
    // Measure the text actually painted, not a proxy based on string length.
    const compactText=(id:string,text:string,x:number,y:number,color=ink,size=11,align:CanvasTextAlign='center')=>{
      ctx.save();ctx.fillStyle=color;ctx.font=size+'px ui-sans-serif, system-ui';ctx.textAlign=align;ctx.textBaseline='middle';
      const metrics=ctx.measureText(text),width=metrics.width;
      const fallbackLeft=align==='left'?x:align==='right'?x-width:x-width/2;
      const left=Number.isFinite(metrics.actualBoundingBoxLeft)?x-metrics.actualBoundingBoxLeft:fallbackLeft;
      const right=Number.isFinite(metrics.actualBoundingBoxRight)?x+metrics.actualBoundingBoxRight:fallbackLeft+width;
      const top=Number.isFinite(metrics.actualBoundingBoxAscent)?y-metrics.actualBoundingBoxAscent:y-size/2;
      const bottom=Number.isFinite(metrics.actualBoundingBoxDescent)?y+metrics.actualBoundingBoxDescent:y+size/2;
      compactBoxes.push({id,text,left,right,top,bottom});
      reportBounds(left,top,right,bottom);
      ctx.fillText(text,x,y);ctx.restore();
    };
    const tapeTop=toScreen(0,tapeY+.14).y,graphBottom=toScreen(0,-1.10).y;
    const compactTape=activeLayers.has('tape'),compactGraph=!state.syntheticTapeOnly&&activeLayers.has('afCurve');
    const nativeEdge=toScreen(-1.75,0).x,nativePlotWidth=m.len(3.5);
    // On the exact tiny lesson the visible zero handle overlaps the numeric
    // zero. Keep every ruler mark and every real sample; omit that redundant
    // number only and identify the yellow control as a non-sample.
    const tinyUnderTape=compact&&exactUnderLesson(params)&&nativePlotWidth<120;
    const lane=viewport.referenceChartLane;
    // N and m/s² are distinct physical axes; their screen scales are independent.
    // Do not apply this transform to the actual paper ruler, handles or exported geometry.
    const graphWidth=lane&&compactGraph?Math.max(nativePlotWidth,Math.min((lane.right-lane.left)*.87,nativePlotWidth*2.15)):nativePlotWidth;
    const graphLeft=lane&&graphWidth>nativePlotWidth?lane.left+(lane.right-lane.left-graphWidth)*.5:nativeEdge;
    const graphToScreen=(x:number,y:number)=>{const q=toScreen(x,y);return {x:graphLeft+(q.x-nativeEdge)*graphWidth/nativePlotWidth,y:q.y};};
    const edgeX=graphLeft,plotWidth=graphWidth;
    const labelText=(idx:number,reading:number)=>'x'+idx+'='+reading.toFixed(2);
    const lessonTape=lesson&&compactTape?tapeGeometry(state,params):undefined;
    const widths=(items:readonly string[])=>{
      ctx.save();ctx.font=legible+'px ui-sans-serif, system-ui';
      const z=Math.max(...items.map(x=>ctx.measureText(x).width));ctx.restore();return z;
    };
    const legendT=['实线：理论','虚线：OLS','圆点：模拟逐差'] as const;
    const readWidth=lessonTape?widths(lessonTape.dots.map(x=>labelText(x.index,x.reading))):0;
    const bottomInk=(text:string)=>{
      ctx.save();ctx.font=legible+'px ui-sans-serif, system-ui';ctx.textBaseline='middle';
      const d=ctx.measureText(text).actualBoundingBoxDescent;ctx.restore();
      return Number.isFinite(d)?Math.max(0,d):legible/2;
    };
    const standardLegendY=graphBottom+m.len(.085)+legible+6;
    const standardCsvY=standardLegendY+legible+4;
    const legendWide=lesson&&!compact&&compactGraph?widths(legendT):0;
    const csvWide=lesson&&state.csvOverlayPoints.length?widths(['方点：CSV 教学样例（非实测）']):0;
    // On the short ideal story the physical plot is narrower than three
    // readable legend cells. Let the text footer use the adjacent empty space.
    const footerWidth=idealLesson?Math.min(viewport.width-24,Math.max(plotWidth,3*(legendWide+8),4*(readWidth+8),csvWide+8)):plotWidth;
    const footerX=idealLesson?Math.max(12,Math.min(viewport.width-12-footerWidth,edgeX+(plotWidth-footerWidth)/2)):edgeX;
    const normalFooter=lesson&&!compact&&compactGraph&&legendWide+6<=footerWidth/3&&
      (!state.csvOverlayPoints.length||csvWide+8<=footerWidth)&&
      (state.csvOverlayPoints.length?standardCsvY:standardLegendY)+legible<=viewport.height-8;
    const readStep=legible+5;
    const rightX=edgeX+plotWidth+m.len(.12)+26+legible;
    const rightWidth=viewport.width-rightX-12;
    const rightTop=Math.max(66,tapeTop+22);
    const rightCsvY=rightTop+2*(legible+4);
    const rightReadTop=(state.csvOverlayPoints.length?rightCsvY:rightTop+legible+4)+legible+6;
    const activeA='a 真/逐差='+state.aTrueMps2.toFixed(4)+'/'+state.aDiffMeasuredMps2.toFixed(4)+' m/s²';
    const shortTapeNote=heavyLesson?
      '预先正向 · 50 Hz 每5点取样 · T=0.10 s · x/cm · '+activeA:
      '预先正向运动 · 恒阻力 · 50 Hz 每5点取样 · T=0.10 s · x/cm';
    const lessonIntercepts=idealLesson?idealCompensatedIntercepts(state):overLesson?overCompensatedIntercepts(state):underIntercepts(state);
    const fineSummary=heavyLesson?heavyHangerSummary(state,params):activeA+' · '+lessonIntercepts;
    const shortYTitleRight=edgeX-m.len(.06)-3*legible-8;
    // The validated short numeric-ink lessons leave room for actual ruler glyphs.
    const noteY=tapeTop-(numericInkLesson&&viewport.height<300?18:16);
    const shortSummaryY=noteY-legible-4;
    const summaryCss=Math.max(13,legible);
    // The generic label resolver is intentionally not used for these two
    // texts when their true ink fits above the paper and the ruler's ticks.
    // Otherwise it can place white summary glyphs on the white tape.
    const pinnedHead=(()=>{
      if(!lesson||compact||!lessonTape||viewport.height<300)return null;
      const measure=(value:string,size:number)=>{
        ctx.save();ctx.font=size+'px ui-sans-serif, system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        const b=ctx.measureText(value);ctx.restore();
        return {a:Number.isFinite(b.actualBoundingBoxAscent)?b.actualBoundingBoxAscent:size*.58,
          d:Number.isFinite(b.actualBoundingBoxDescent)?b.actualBoundingBoxDescent:size*.52,w:b.width};
      };
      const h=measure(fineSummary,summaryCss),n=measure(shortTapeNote,legible);
      const rulerAsc=Math.max(0,...lessonTape.ticks.filter(x=>x.major).map(x=>
        measure(Number(x.reading.toPrecision(5)).toString()+' cm',legible).a));
      const summaryY=6+h.a,noteY=summaryY+h.d+5+n.a;
      const rulerInkTop=tapeTop-m.len(.05)-rulerAsc;
      if(Math.max(h.w,n.w)+24>viewport.width)return null;
      if(noteY+n.d+4<=rulerInkTop)return {summaryY,noteY,...(lane?{centerX:(lane.left+lane.right)/2}:{})};
      // The true compact heavy-hanger workbench is about 1px short of
      // the standard two-row reserve. Use only real remaining ink space;
      // otherwise an unpinned heading is sent across the white paper.
      if(heavyLesson){
        const measuredGap=Math.min(5,rulerInkTop-3-(summaryY+h.d+n.a+n.d));
        if(measuredGap>=3){
          const edge=Math.max(h.w,n.w)/2+12;
          const centerX=Math.max(edge,Math.min(viewport.width-edge,edgeX+plotWidth/2));
          return {summaryY,noteY:summaryY+h.d+measuredGap+n.a,centerX};
        }
      }
      return null;
    })();
    // The wide workbench's two descriptive rows need not share the ruler's
    // vertical strip. Use measured ink above and below the physical paper;
    // retain every ruler mark and the actual zero-handle anchor.
    const referenceHeader=(()=>{
      if(!lane||!lessonTape||!lesson||compact||pinnedHead||viewport.height<300)return null;
      const left=Math.max(8,lane.left),right=Math.min(viewport.width-8,lane.right),x=(left+right)/2;
      const note=heavyLesson?shortTapeNote:'预先正向运动 · 恒阻力 · 50 Hz每5点取样 · T=0.10 s · x/cm';
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+summaryCss+'px ui-sans-serif, system-ui';const h=ctx.measureText(fineSummary);
      ctx.font=legible+'px ui-sans-serif, system-ui';const n=ctx.measureText(note);
      const rulerAsc=Math.max(0,...lessonTape.ticks.filter(t=>t.major).map(t=>ctx.measureText(Number(t.reading.toPrecision(5)).toString()+' cm').actualBoundingBoxAscent));
      ctx.restore();
      const summaryY=6+h.actualBoundingBoxAscent;
      const paperBottom=toScreen(0,tapeY-.32).y;
      const noteY=paperBottom+5+n.actualBoundingBoxAscent;
      const rulerTop=tapeTop-m.len(.05)-rulerAsc;
      const fits=(m:TextMetrics,y:number)=>x-m.actualBoundingBoxLeft>=left&&x+m.actualBoundingBoxRight<=right&&
        y-m.actualBoundingBoxAscent>=4&&y+m.actualBoundingBoxDescent<=viewport.height-4&&
        !(viewport.hostLabelObstacles??[]).some(o=>x+m.actualBoundingBoxRight+2>o.x-o.width/2&&x-m.actualBoundingBoxLeft-2<o.x+o.width/2&&y+m.actualBoundingBoxDescent+2>o.y-o.height/2&&y-m.actualBoundingBoxAscent-2<o.y+o.height/2);
      if(summaryY+h.actualBoundingBoxDescent+3>rulerTop||!fits(h,summaryY)||!fits(n,noteY))return null;
      // Note sits below the paper, not across its tick numbers. Keep it
      // above the highest plotted data curve; its center is not a data anchor.
      return {x,summaryY,noteY,note};
    })();
    // A real short standalone canvas can have less than 80px below a
    // 145px-wide chart despite ample unused width at its right edge.
    // Only use this side slot when the readings stay within the viewport.
    const rightReadCols=rightWidth/4>=readWidth+6?4:3;
    const rightLastReadY=rightReadTop+(Math.ceil((lessonTape?.dots.length??0)/rightReadCols)-1)*readStep;
    const shortSide=lesson&&!compact&&compactGraph&&!!lessonTape&&!normalFooter&&viewport.height<300&&
      shortSummaryY>=10&&shortYTitleRight-widths(['a / (m/s²)'])>=12&&
      rightWidth/2>=legendWide+8&&rightWidth/rightReadCols>=readWidth+6&&
      (!state.csvOverlayPoints.length||rightWidth>=csvWide+8)&&
      rightLastReadY+legible/2<=viewport.height-9;
    const stockLegend=normalFooter||shortSide;
    const legendTop=shortSide?rightTop:standardLegendY,csvTop=shortSide?rightCsvY:standardCsvY;
    const readTop=shortSide?rightReadTop:(state.csvOverlayPoints.length?csvTop:legendTop)+legible+6;
    const bandX=shortSide?rightX:footerX,bandW=shortSide?rightWidth:footerWidth;
    const bandMid=bandX+bandW/2,legendCols=shortSide?2:3;
    const normalReadingCols=shortSide?rightReadCols:4;
    const readoutObstacles=viewport.hostLabelObstacles??[];
    const readingCellsFit=(cols:number,y:number)=>{
      if(!lessonTape||readWidth+6>bandW/cols)return false;
      ctx.save();ctx.font=legible+'px ui-sans-serif, system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const fits=lessonTape.dots.every(d=>{
        const x=bandX+bandW*((d.index%cols)+.5)/cols,cy=y+Math.floor(d.index/cols)*readStep,b=ctx.measureText(labelText(d.index,d.reading));
        return !readoutObstacles.some(o=>x+b.actualBoundingBoxRight+2>o.x-o.width/2&&x-b.actualBoundingBoxLeft-2<o.x+o.width/2&&cy+b.actualBoundingBoxDescent+2>o.y-o.height/2&&cy-b.actualBoundingBoxAscent-2<o.y+o.height/2);
      });ctx.restore();return fits;
    };
    // A seven-cell readout band is not a physical ruler. Reflow the complete
    // sequence into one row if the actual scope covers the second row.
    const oneRowReadings=!!lane&&!!lessonTape&&stockLegend&&!shortSide&&
      !readingCellsFit(normalReadingCols,readTop)&&readingCellsFit(lessonTape.dots.length,readTop-4);
    const readingCols=oneRowReadings?lessonTape!.dots.length:normalReadingCols;
    const readingTop=oneRowReadings?readTop-4:readTop;
    // When seven physical cells cannot fit 12px labels, use a verified
    // readout band. The paper itself and its hit targets stay put.
    const readAsBand=!!lessonTape&&stockLegend&&readWidth+6>nativePlotWidth/7&&
      readWidth+6<=bandW/readingCols&&readingTop+(Math.ceil(lessonTape.dots.length/readingCols)-1)*readStep+legible/2<=viewport.height-9;
    const put=(id:string,x:number,y:number,text:string,color=ink,font='11px ui-sans-serif, system-ui')=>{
      const q=(id.startsWith('axis-')?graphToScreen:toScreen)(x,y),r=lesson&&font==='11px ui-sans-serif, system-ui'?legible+'px ui-sans-serif, system-ui':font;
      labels.push({id,x:q.x,y:q.y,text,color,font:r});
    };
    // Quantitative labels must never be moved by collision avoidance.
    const anchored=(x:number,y:number,text:string,align:CanvasTextAlign='center',size=10,color=ink,project=toScreen)=>{
      const q=project(x,y);
      ctx.save();ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
      ctx.font=size+'px ui-sans-serif, system-ui';ctx.fillText(text,q.x,q.y);reportText(text,q.x,q.y);ctx.restore();
    };
    const line=(x1:number,y1:number,x2:number,y2:number,project=toScreen)=>{
      const a=project(x1,y1),b=project(x2,y2);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    };
    const replay=activeLayers.has('tape') ? tapeReplayFrame(state) : null;
    let replayPainted: { x:number;y:number } | null=null;
    ctx.save();
    if(activeLayers.has('tape')){
      const g=tapeGeometry(state,params), a=toScreen(g.x(g.min),tapeY+.14),b=toScreen(g.x(g.max),tapeY-.32);
      ctx.fillStyle='#e2e8f0';ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
      reportBounds(a.x,a.y,b.x,b.y);
      ctx.strokeStyle='#334155';ctx.lineWidth=1;
      for(const t of g.ticks){
        line(t.x,tapeY+.12,t.x,tapeY+(t.major?-.015:.045));
        if(t.major){
          const reading=Number(t.reading.toPrecision(5)).toString();
          if(compact){if(!(tinyUnderTape&&Math.abs(t.reading)<1e-12)){const q=toScreen(t.x,tapeY+.19);compactText('ruler-tick-'+t.reading,reading,q.x,q.y-4,ink,10);}}
          else if(numericInkLesson&&shortSide){
            // One explicit x/cm in the header covers every ruler number. Repeating cm
            // at 29 px tick pitch makes the original numeric labels collide.
            const q=toScreen(t.x,tapeY+.19);
            compactText((heavyLesson?'x01-heavy-short-ruler-':'x01-over-short-ruler-')+t.reading,reading,q.x,Math.min(q.y,tapeTop-bottomInk(reading)-2),ink,legible);
          }else anchored(t.x,tapeY+.19,reading+' cm','center',legible);
        }
      }
      for(const d of g.dots){
        const q=toScreen(d.x,tapeY-.19);
        ctx.fillStyle='#0f172a';ctx.beginPath();ctx.arc(q.x,q.y,tinyUnderTape?1.2:3,0,Math.PI*2);ctx.fill();
        // Seven reading cells remain complete even when physical dots cluster.
        const cell=(3.5/g.dots.length),cx=-1.75+cell*(d.index+.5);
        const cellPx=Math.abs(toScreen(cx+cell,tapeY).x-toScreen(cx,tapeY).x);
        if(!compact&&!readAsBand){
          const cellSize=lesson&&readWidth+6<=cellPx?legible:Math.min(10,Math.max(6,cellPx/6.2));
          anchored(cx,tapeY-.40,labelText(d.index,d.reading),'center',cellSize);
        }
      }
      // On the tiny ruler the zero cursor is a scale mark, not tape data. End
      // at the true major-tick depth so it cannot overpaint a coincident dot.
      ctx.strokeStyle='#d97706';ctx.lineWidth=2;
      line(g.zeroX,tapeY+.14,g.zeroX,tapeY+(tinyUnderTape?-.015:-.32));
      if(replay){
        const q=toScreen(g.x(replay.displayPositionCm),tapeY-.19);
        replayPainted=q;
        ctx.save();ctx.strokeStyle='#0369a1';ctx.lineWidth=2.2;
        ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.stroke();
        ctx.restore();
      }
      if(compact)compactText('tape-note',tinyUnderTape?'50 Hz · 每5点 · T=0.10 s · x/cm · 黄柄=尺零（非测点）':'50 Hz · 每5点取样 · T=0.10 s · x/cm',viewport.width/2,tapeTop-23);
      else if(!shortSide&&!pinnedHead&&!referenceHeader)put('tape-note',0,1.57,state.syntheticTapeOnly?'合成运动学纸带 · 非实测 · 50 Hz每5点取样 · T=0.10 s · x/cm':heavyLesson?shortTapeNote:'预先正向运动 · 恒阻力 · 50 Hz每5点取样 · T=0.10 s · x/cm');
    }
    if(state.syntheticTapeOnly){
      put('tape-law',0,.23,'x(t) = 0.15t + ½at² · SI',ink,'bold 16px ui-sans-serif, system-ui');
      put('tape-end',0,-.16,'末点 x(0.6 s) = '+(state.tapeDots[6]!.posCm*.01).toFixed(4)+' m');
      put('tape-diff',0,-.54,'六段逐差 a = '+state.aDiffMeasuredMps2.toFixed(4)+' m/s²');
      put('tape-no-force',0,-.90,'不给定小车质量或受力 · 不生成 a-F 拟合');
    }else if(activeLayers.has('afCurve')){
      const colors:Record<Exclude<GraphRole,'worksheet-note'>,string>={axis:ink,tick:ink,theory:projector?'#075985':'#38bdf8',fit:projector?'#6d28d9':'#c4b5fd',measured:projector?'#92400e':'#fbbf24',overlay:projector?'#be123c':'#f43f5e',legend:projector?'#92400e':'#fbbf24'};
      const items=graphItems(state,params,!compact&&!stockLegend);
      // When the actual plot has insufficient room for regular numeric labels,
      // retain all physical tick marks and all data, but label only both axis
      // endpoints. Never apply this screen-only rule to exported DiagramIR.
      const tinyPlot=compact&&exactUnderLesson(params)&&(plotWidth<120||m.len(1.62)<80);
      const endpointTicks=tinyPlot?compactEndpointTickIndices(items):null;
      items.forEach(({role,primitive:p},idx)=>{
        if(role==='worksheet-note')return; // true paper export text, separate from the Canvas header
        const color=colors[role];ctx.strokeStyle=color;ctx.fillStyle=color;
        ctx.lineWidth=role==='theory'?2.3:1.25;ctx.setLineDash('dashed' in p&&p.dashed?[5,4]:[]);
        if(p.kind==='line'||p.kind==='arrow'){
          line(p.x1,p.y1,p.x2,p.y2,graphToScreen);
          if(p.kind==='arrow'){
            const a=graphToScreen(p.x1,p.y1),b=graphToScreen(p.x2,p.y2),angle=Math.atan2(b.y-a.y,b.x-a.x);
            ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-7*Math.cos(angle-.45),b.y-7*Math.sin(angle-.45));ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-7*Math.cos(angle+.45),b.y-7*Math.sin(angle+.45));ctx.stroke();
            if(p.label&&shortSide){
              if(p.label.startsWith('a /'))compactText('under-short-axis-y',p.label,shortYTitleRight,b.y,color,legible,'right');
              else compactText('under-short-axis-x',p.label,b.x,b.y-legible-2,color,legible,'right');
            }else if(p.label&&!compact){
              const originalY=graphToScreen(p.x2,p.y2+.055).y;
              const clearY=numericInkLesson&&p.label.startsWith('F=mg')?b.y-bottomInk(p.label)-4:originalY;
              if(clearY<originalY)compactText(heavyLesson?'x01-heavy-force-axis':'x01-over-force-axis',p.label,b.x,clearY,color,legible);
              else put('axis-'+idx,p.x2,p.y2+.055,p.label,color);
            }
          }
        }else if(p.kind==='polyline'){
          ctx.beginPath();p.points.forEach((v,i)=>{const q=graphToScreen(v.x,v.y);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);});ctx.stroke();
        }else if(p.kind==='circle'){
          const q=graphToScreen(p.cx,p.cy);ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2,m.len(p.r)),0,Math.PI*2);ctx.fill();
        }else if(p.kind==='rect'){
          const a=graphToScreen(p.x,p.y+p.height);ctx.strokeRect(a.x,a.y,m.len(p.width)*graphWidth/nativePlotWidth,m.len(p.height));
         }else if(p.kind==='text'){
          if(compact){
            if(tinyPlot&&role==='tick'&&!endpointTicks?.has(idx))return;
            const q=graphToScreen(p.x,p.y);
            const yAxis=p.align==='end';
            // Give the two origin-corner labels a real gap; tick positions
            // and data points stay exactly where the physical axes put them.
            const dx=tinyPlot&&yAxis?-5:0;
            const align=tinyPlot&&!yAxis?(p.x<0?'left':'right'):yAxis?'right':p.align==='start'?'left':'center';
            compactText('graph-tick-'+idx,p.text,q.x+dx,q.y,color,tinyPlot?12:10,align);
          }
          else if(shortSide&&role==='tick'&&p.align==='middle'){
            const q=graphToScreen(p.x,p.y);compactText('under-short-force-tick-'+idx,p.text,q.x,q.y+8,color,legible);
          }else anchored(p.x,p.y,p.text,p.align==='end'?'right':p.align==='start'?'left':'center',legible,color,graphToScreen);
        }
      });
      ctx.setLineDash([]);
    }
    if(stockLegend){
      const legColors=projector?['#075985','#6d28d9','#92400e']:['#38bdf8','#c4b5fd','#fbbf24'];
      legendT.forEach((text,i)=>compactText('under-legend-'+i,text,bandX+bandW*((i%legendCols)+.5)/legendCols,
        legendTop+Math.floor(i/legendCols)*(legible+4),legColors[i],legible));
      if(state.csvOverlayPoints.length)compactText('under-csv','方点：CSV 教学样例（非实测）',bandMid,csvTop,
        projector?'#be123c':'#f43f5e',legible);
    }
    if(readAsBand&&lessonTape){
      for(const d of lessonTape.dots){
        const row=Math.floor(d.index/readingCols),col=d.index%readingCols;
        compactText('under-reading-'+d.index,labelText(d.index,d.reading),bandX+bandW*(col+.5)/readingCols,readingTop+row*readStep,ink,legible);
      }
    }
    if(compact){
      const mid=viewport.width/2;
      const intercept=heavyLesson?'a=F/(M+F/g) · OLS 斜率≠1/M':lesson?lessonIntercepts:'拟合 F 截距='+state.interceptFitF.toFixed(4)+' N';
      ctx.save();ctx.font='11px ui-sans-serif, system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const interceptInk=ctx.measureText(intercept),parts=intercept.split(' · ');
      const wrapIntercept=!state.syntheticTapeOnly&&parts.length>1&&
        interceptInk.actualBoundingBoxLeft+interceptInk.actualBoundingBoxRight>viewport.width-8;
      ctx.restore();
      const extra=wrapIntercept?14*(parts.length-1):0;
      compactText('summary-mode',state.syntheticTapeOnly?'合成纸带（非实测）':'预先正向运动 · 恒阻力',mid,tapeTop-65-extra);
      compactText('summary-acceleration',(state.syntheticTapeOnly?'a 指定=':'a 真=')+state.aTrueMps2.toFixed(4)+' · a 逐差='+state.aDiffMeasuredMps2.toFixed(4)+' m/s²',mid,tapeTop-51-extra);
      if(!state.syntheticTapeOnly){
        if(wrapIntercept)parts.forEach((part,i)=>compactText(i?'summary-intercept-continued-'+i:'summary-intercept',part,mid,tapeTop-37-extra+14*i));
        else compactText('summary-intercept',intercept,mid,tapeTop-37);
      }
      if(compactGraph){
        const yAxis=toScreen(-1.75,.52);
        compactText('axis-y','a / (m/s²)',yAxis.x,yAxis.y-10,ink,10,'left');
        compactText('axis-x','F=mg / N',mid,graphBottom+19,ink,10);
        const legend=[['实线：理论',projector?'#075985':'#38bdf8'],['虚线：OLS 拟合',projector?'#6d28d9':'#c4b5fd'],[numericInkLesson?'圆点：模拟逐差':'圆点：纸带测点',projector?'#92400e':'#fbbf24']] as const;
        legend.forEach(([text,color],i)=>compactText('legend-'+i,text,viewport.width*(i+.5)/3,graphBottom+33,color,10));
        if(state.csvOverlayPoints.length)compactText('legend-csv','方点：CSV 教学示例（非已核实实测）',mid,graphBottom+47,projector?'#be123c':'#f43f5e',10);
      }
      if(compactTape){
        const rowTop=graphBottom+(compactGraph?63:19);
        for(const d of tapeGeometry(state,params).dots){
          const row=Math.floor(d.index/4),col=d.index%4;
          compactText('reading-'+d.index,labelText(d.index,d.reading),viewport.width*(col+.5)/4,rowTop+row*14,ink,lesson?legible:11);
        }
      }
    }else if(referenceHeader){
      ctx.save();ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold '+summaryCss+'px ui-sans-serif, system-ui';ctx.fillText(fineSummary,referenceHeader.x,referenceHeader.summaryY);reportText(fineSummary,referenceHeader.x,referenceHeader.summaryY);
      ctx.restore();
      compactText('reference-note',referenceHeader.note,referenceHeader.x,referenceHeader.noteY,ink,legible);
    }else if(shortSide||pinnedHead){
      const headerX=pinnedHead?.centerX??viewport.width/2;
      compactText('under-pinned-summary',fineSummary,headerX,pinnedHead?.summaryY??shortSummaryY,ink,summaryCss);
      compactText('under-pinned-note',shortTapeNote,headerX,pinnedHead?.noteY??noteY,ink,legible);
    }else{
    labels.push({id:'mechanics-error-summary',x:lane?(lane.left+lane.right)/2:viewport.width*.45,y:26,text:state.syntheticTapeOnly?'合成纸带 · 指定 a='+state.aTrueMps2.toFixed(4)+' m/s²':
      lesson?fineSummary:
      'a 真='+state.aTrueMps2.toFixed(4)+' | a 逐差='+state.aDiffMeasuredMps2.toFixed(4)+' m/s² | 拟合 F 截距='+state.interceptFitF.toFixed(4)+' N',
      color:ink,font:lesson?'bold '+Math.max(13,legible)+'px ui-sans-serif, system-ui':'bold 13px ui-sans-serif, system-ui'});
    }
    const measuredLabels=standardLegible>baselineLegible?labels.map(label=>{
      ctx.font=label.font??'11px ui-sans-serif, system-ui';ctx.textBaseline='middle';
      const ink=ctx.measureText(label.text);
      return {...label,height:Math.max(22,2*Math.max(ink.actualBoundingBoxAscent,ink.actualBoundingBoxDescent)+6*textScale)};
    }):labels;
    resolveAndDrawLabels(ctx,measuredLabels,viewport.width,viewport.height);
    if(reportInk){
      ctx.save();
      const boxes=resolveLabelBoxes(measuredLabels,(text,font)=>{
        ctx.font=font??'600 13px system-ui, sans-serif';return ctx.measureText(text).width;
      },viewport.width,viewport.height);
      ctx.textAlign='center';ctx.textBaseline='middle';
      for(const box of boxes){ctx.font=box.font??'600 13px system-ui, sans-serif';reportText(box.text,box.x,box.y);}
      ctx.restore();
    }
    ctx.restore();
    if(ctx.canvas?.dataset){if(compact)ctx.canvas.dataset.x01CompactLabels=JSON.stringify(compactBoxes);else delete ctx.canvas.dataset.x01CompactLabels;}
    const tape=tapeGeometry(state,params);
    if(state.syntheticTapeOnly){if(ctx.canvas?.dataset)ctx.canvas.dataset.mechanicsErrorRendered=JSON.stringify({t:state.t,scenario:params.scenario,syntheticTapeOnly:true,aTrue:state.aTrueMps2,aDiff:state.aDiffMeasuredMps2,dots:tape.dots,rawDots:state.tapeDots,layers:[...activeLayers]});return;}
    const graph=afGeometry(state,params);
    if(ctx.canvas?.dataset)ctx.canvas.dataset.mechanicsErrorRendered=JSON.stringify({t:state.t,scenario:params.scenario,M:params.cartMassKg,m:params.hangerMassKg,theta:params.trackTiltDeg,f:params.frictionForceN,noise:params.readingNoiseMm,aTrue:state.aTrueMps2,aDiff:state.aDiffMeasuredMps2,fitA:state.interceptFitA,fitF:state.interceptFitF,rSquared:state.rSquared,analyticA:state.analyticInterceptA,analyticF:state.analyticInterceptF,offset:tape.offset,zeroX:tape.zeroX,scale:tape.scale,dots:tape.dots,rawDots:state.tapeDots,curve:state.afCurve,graphZero:graph.map(0,0),graphBounds:graph.bounds,graphRange:{fMax:graph.fMax,aMin:graph.aMin,aMax:graph.aMax},measured:graph.data.measured.map(q=>graph.map(q.f,q.a)),screenBounds:[toScreen(-1.75,1.34),toScreen(1.75,-1.10)],layers:[...activeLayers],...(replayPainted&&replay?{tapeReplay:{...replay,screen:replayPainted}}:{})});
  },
  formatFormulas: (state) => state.syntheticTapeOnly?[{id:'synthetic-tape-motion',label:'无噪声合成纸带（非实测）',latex:'x(t)=0.15t+\\tfrac12 at^2',substitutedLatex:`x(0.6)=${(state.tapeDots[6]!.posCm*.01).toFixed(4)}\\text{ m}`},{id:'synthetic-tape-diff',label:'六段逐差（T=0.10 s）',latex:'a=\\frac{(s_4+s_5+s_6)-(s_1+s_2+s_3)}{9T^2}',substitutedLatex:`a=${state.aDiffMeasuredMps2.toFixed(4)}\\text{ m/s}^2`}]:[
    {
      id: 'mechanics-error-diff',
      label: '预先向正方向运动：恒阻力加速度',
      latex: 'a_{\\text{真}}=\\frac{mg+Mg\\sin\\theta-f}{M+m}',
      substitutedLatex: `a_{\\text{真}}=${state.aTrueMps2.toFixed(4)}\\text{ m/s}^2`
    },
    {
      id: 'mechanics-error-tape-diff',
      label: '六段纸带逐差（T=0.10 s）',
      latex: 'a=\\frac{(s_4+s_5+s_6)-(s_1+s_2+s_3)}{9T^2}',
      substitutedLatex: `a_{\\text{逐}}=${state.aDiffMeasuredMps2.toFixed(4)}\\text{ m/s}^2,\\;R^2=${state.rSquared.toFixed(5)}`
    }
  ]
});

export default expMechanicsErrorLabPlugin;
