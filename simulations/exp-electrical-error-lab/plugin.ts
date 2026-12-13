import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, type ParamFieldSpec, type DiagramPrimitive, type Viewport } from '@physforge/sim-sdk';
import { electricalDiagram, electricalItems, caliperX, microX, CALIPER_ZERO_X, CALIPER_MM_WORLD, CALIPER_RULER_Y, MICRO_ZERO_X, MICRO_MM_WORLD, MICRO_RULER_Y, RHEOSTAT_DIVIDER_TOP, RHEOSTAT_DIVIDER_BOTTOM, RHEOSTAT_SERIES_TRACK_LEFT, RHEOSTAT_SERIES_TRACK_RIGHT, ELECTRICAL_DIRECT_ANCHORS, rheostatSliderPosition, type Role } from './geometry.js';
import { electricalErrorPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepElectricalErrorLab,
  type ElectricalErrorParams,
  type ElectricalErrorState
} from './engine.js';

export function electricalCameraLayout(mode:ElectricalErrorParams['mode'],width:number):{scale:number;offsetRatioX:number}{
  const compactInstrument=mode==='caliper-micrometer'&&width<=600;
  return {scale:compactInstrument?1:.83,offsetRatioX:compactInstrument?.035:0};
}

export function electricalCanvasTextSizes(viewport:Viewport,mode:ElectricalErrorParams['mode']):{regular:number;scale:number;detail:number}{
  const mapper=createWorldMapper(viewport),mark=classroomMarkScale(viewport.width,viewport.height);
  const legacy=Math.max(10,Math.min(Math.round(14.5*mark),mapper.len(.076)));
  if(mode!=='caliper-micrometer'||viewport.width>600)return {regular:legacy,scale:legacy,detail:legacy};
  return {
    regular:Math.max(11.5,Math.min(Math.round(14.5*mark),mapper.len(.16))),
    scale:Math.max(10.5,Math.min(12,mapper.len(.14))),
    detail:Math.max(10,Math.min(11.5,mapper.len(.12)))
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}
function snap(value:number,step:number,digits:number):number{
  const units=value/step;
  // Recover decimal-grid midpoints such as 0.375 / 0.05 that can round to 7.499999999999999 in binary.
  const nearest=Math.round(units+Number.EPSILON*Math.max(1,Math.abs(units))*4);
  return Number((nearest*step).toFixed(digits));
}

const paramSchema: readonly ParamFieldSpec<ElectricalErrorParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '电学实验模块',
    defaultValue: 'emf-inner-outer',
    options: [
      { value: 'emf-inner-outer', label: '测电源 E,r 内外接系统误差 (MNA)' },
      { value: 'bulb-iv-curve', label: '小灯泡非线性 I-U（分压/限流）' },
      { value: 'half-bias-rg', label: '半偏法测电流表内阻 R_g' },
      { value: 'caliper-micrometer', label: '游标卡尺与螺旋测微器读数' }
    ]
  },
  {
    key: 'emfWiring',
    kind: 'select',
    label: '测 E,r 电表接法',
    defaultValue: 'voltmeter-across-source',
    options: [
      { value: 'voltmeter-across-source', label: '电压表并接电源（E_测<E, r_测<r）' },
      { value: 'ammeter-in-series', label: '电流表串接电源（E_测=E, r_测=r+R_A）' }
    ]
  },
  { key: 'emfVolts', kind: 'number', label: '电源真电动势 E', unit: 'V', defaultValue: 3.0, min: 1.5, max: 12.0, step: 0.5 },
  { key: 'rInternalOhm', kind: 'number', label: '电源真内阻 r', unit: 'Ω', defaultValue: 1.5, min: 0.2, max: 4.0, step: 0.1 },
  { key: 'rAmmeterOhm', kind: 'number', label: '电流表内阻 R_A', unit: 'Ω', defaultValue: 0.4, min: 0.05, max: 2.0, step: 0.05 },
  { key: 'rVoltmeterOhm', kind: 'number', label: '电压表内阻 R_V', unit: 'Ω', defaultValue: 150, min: 20, max: 3000, step: 10 },
  {
    key: 'bulbWiring',
    kind: 'select',
    label: '滑动变阻器接法',
    defaultValue: 'voltage-divider',
    options: [
      { value: 'voltage-divider', label: '分压式（电压从 0 起连续可调）' },
      { value: 'current-limit', label: '限流式（存在最小底压）' }
    ]
  },
  { key: 'rheostatMaxOhm', kind: 'number', label: '变阻器总阻值 R_p', unit: 'Ω', defaultValue: 20, min: 5, max: 100, step: 5 },
  { key: 'rheostatTapFrac', kind: 'number', label: '滑片比例', defaultValue: 0.5, min: 0, max: 1.0, step: 0.05 },
  { key: 'rgTrueOhm', kind: 'number', label: '表头真内阻 R_g', unit: 'Ω', defaultValue: 100, min: 20, max: 300, step: 10 },
  { key: 'halfBiasSupplyV', kind: 'number', label: '半偏法电源 E', unit: 'V', defaultValue: 6.0, min: 1.5, max: 12.0, step: 1.5 },
  { key: 'targetVernierMm', kind: 'number', label: '卡尺待测长度（真值）', unit: 'mm', defaultValue: 23.46, min: 0, max: 50, step: 0.001 },
  {
    key: 'vernierDivisions',
    kind: 'select',
    label: '游标分度',
    defaultValue: '50',
    options: [
      { value: '10', label: '10 分度 (0.1 mm)' },
      { value: '20', label: '20 分度 (0.05 mm)' },
      { value: '50', label: '50 分度 (0.02 mm)' }
    ]
  },
  { key: 'targetMicrometerMm', kind: 'number', label: '测微器待测长度（真值）', unit: 'mm', defaultValue: 5.73, min: 0, max: 20, step: 0.001 }
];

const telemetryChannels = [
    { key: 'eFittedV', label: '拟合电动势 E_测', unit: 'V', color: '#38bdf8' },
    { key: 'rFittedOhm', label: '拟合内阻 r_测', unit: 'Ω', color: '#fbbf24' },
    { key: 'rgMeasuredOhm', label: '半偏法测得 R_g', unit: 'Ω', color: '#4ade80' },
    { key: 'vernierReadoutMm', label: '游标卡尺读数', unit: 'mm', color: '#a855f7' },
    { key: 'microReadoutMm', label: '螺旋测微器读数', unit: 'mm', color: '#f472b6' },
    { key: 'bulbVoltageV', label: '当前灯泡电压', unit: 'V', color: '#38bdf8' },
    { key: 'bulbCurrentA', label: '当前灯泡电流', unit: 'A', color: '#fbbf24' }
 ] as const;

export const expElectricalErrorLabPlugin = defineSimulationPlugin<ElectricalErrorParams, ElectricalErrorState>({
  // A parameter comparison is not elapsed experimental time. Recheck on every edit.
  timeSemantics: 'static-analytic',
  meta: {
    id: 'exp-electrical-error-lab',
    title: '电学核心实验真误差与精密读数台 (X02)',
    textbookRef: '人教版 必修第三册 第十一、十二章 · 非理想电表误差与读数',
    curriculumTags: ['科学探究', '科学思维', '物理观念'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  paramSchema,
  presets: electricalErrorPresets,
  engine: {
    createInitialState,
    step: stepElectricalErrorLab,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'main', label: 'MNA 误差曲线 / 刻度尺视图', defaultVisible: true }
  ],
  telemetryChannels,
  getParamFields: params => {
    const keys:Record<ElectricalErrorParams['mode'],readonly string[]>={
      'emf-inner-outer':['mode','emfWiring','emfVolts','rInternalOhm','rAmmeterOhm','rVoltmeterOhm'],
      'half-bias-rg':['mode','halfBiasSupplyV','rgTrueOhm'],
      'bulb-iv-curve':['mode','bulbWiring','emfVolts','rheostatMaxOhm','rheostatTapFrac'],
      'caliper-micrometer':['mode','vernierDivisions','targetVernierMm','targetMicrometerMm']
    };
    return keys[params.mode].map(key=>paramSchema.find(f=>f.key===key)!).map(f=>f.kind==='number'&&f.key==='emfVolts'&&params.emfVolts<=9?{...f,max:9}:f);
  },
  getTelemetryChannels: params => {
    const keys:Record<ElectricalErrorParams['mode'],readonly string[]>={
      'emf-inner-outer':['eFittedV','rFittedOhm'],
      'half-bias-rg':['rgMeasuredOhm'],
      'bulb-iv-curve':['bulbVoltageV','bulbCurrentA'],
      'caliper-micrometer':['vernierReadoutMm','microReadoutMm']
    };
    return keys[params.mode].map(key=>telemetryChannels.find(f=>f.key===key)!);
  },
  // Only independent scalar inputs are editable here; computed measurement
  // outputs remain read-only in the visual scene.
  getDirectScalarGroups: (params,viewport) => {
    // Only the compact, paused classroom voltmeter-across-source sketch has a measured
    // empty shelf here. Keep model anchor/key identities unchanged. A changed camera must
    // fit the real projected bounds again; unknown framing retains the host controls.
    // On a measured short landscape teaching surface, the native battery label
    // begins just to the right of its plates. Putting the source editor there
    // hides its value at 1024 and 1280. Keep each actual world anchor and move
    // only the chip into adjacent blank space, using the drawn circuit itself.
    const landscapeLane=(role:'source'|'upperLeft'|'upperRight')=>{
      if(!viewport||viewport.width<590||viewport.height<300||(viewport.height>520&&(viewport.width<950||viewport.height>675)))return {};
      const m=createWorldMapper(viewport),left=m.toScreen(-1.73,.81),right=m.toScreen(1.73,.81),top=m.toScreen(0,1.3).y;
      if(left.x<128||right.x>viewport.width-14||top<72||left.y<80||left.y>viewport.height-80)return {};
      const x=role==='source'?left.x-122:role==='upperLeft'?m.toScreen(-.82,1.3).x-96:m.toScreen(-.05,1.3).x+1;
      const y=role==='source'?left.y:top-43;
      return {ownerLane:{x,y,top:Math.max(5,y+18),bottom:Math.min(viewport.height-5,y+201),editorWidth:168}};
    };
    const lane=(i:0|1|2)=>{
      if(!viewport||params.mode!=='emf-inner-outer'||params.emfWiring!=='voltmeter-across-source')return {};
      const {width:w,height:h}=viewport,m=createWorldMapper(viewport);
      const right=m.toScreen(1.73,.81).x,top=m.toScreen(0,1.3).y,summary=m.toScreen(0,.14).y;
      if(w>=330&&w<=350&&h>=530&&h<=570&&top>=159&&top<=179&&summary>=239&&summary<=260)
        return {ownerLane:{x:[7,w*.36,w-123][i]!,y:25,top:48,bottom:135,editorWidth:136}};
      if(w>=360&&w<=380&&h>=215&&h<=230&&right>=237&&right<=246&&summary>=94&&summary<=100)
        return {ownerLane:{x:w-122,y:[119,152,185][i]!,top:5,bottom:82,editorWidth:114}};
      return landscapeLane((['source','upperRight','upperLeft'] as const)[i]);
    };
    if(params.mode==='emf-inner-outer')return [
      {id:'emf-source-parameters',label:'电源 E / r',keys:['emfVolts','rInternalOhm'],
        position:ELECTRICAL_DIRECT_ANCHORS.source,requiredLayer:'main',...lane(0)},
      {id:'emf-ammeter-resistance',label:'电流表 R_A',keys:['rAmmeterOhm'],
        position:ELECTRICAL_DIRECT_ANCHORS.emfAmmeter,requiredLayer:'main',...lane(1)},
      {id:'emf-voltmeter-resistance',label:'电压表 R_V',keys:['rVoltmeterOhm'],
        position:params.emfWiring==='voltmeter-across-source'
          ?ELECTRICAL_DIRECT_ANCHORS.emfVoltmeterAcrossSource
          :ELECTRICAL_DIRECT_ANCHORS.emfVoltmeterSeries,requiredLayer:'main',...lane(2)}
    ];
    if(params.mode==='half-bias-rg')return [
      {id:'half-bias-source',label:'电源 E',keys:['halfBiasSupplyV'],position:ELECTRICAL_DIRECT_ANCHORS.source,requiredLayer:'main',...landscapeLane('source')},
      {id:'half-bias-galvanometer',label:'表头 R_g',keys:['rgTrueOhm'],position:ELECTRICAL_DIRECT_ANCHORS.halfBiasGalvanometer,requiredLayer:'main',...landscapeLane('upperRight')}
    ];
    if(params.mode==='bulb-iv-curve')return [
      {id:'bulb-source',label:'电源 E',keys:['emfVolts'],position:ELECTRICAL_DIRECT_ANCHORS.source,requiredLayer:'main',...landscapeLane('source')},
      {id:'bulb-rheostat-total',label:'变阻器 R_p',keys:['rheostatMaxOhm'],
        position:params.bulbWiring==='voltage-divider'?ELECTRICAL_DIRECT_ANCHORS.bulbDividerRheostat:ELECTRICAL_DIRECT_ANCHORS.bulbSeriesRheostat,
        requiredLayer:'main'}
    ];
    return [];
  },
  defaultView: {
    scale:(params,viewport)=>electricalCameraLayout(params.mode,viewport.width).scale,
    offsetRatioX:(params,viewport)=>electricalCameraLayout(params.mode,viewport.width).offsetRatioX,
    offsetRatioY:-.035
  },
  getControlHandles: (state, params) => {
    if(params.mode==='bulb-iv-curve'){
      const f=state.bulbOperatingPoint.tap,position=rheostatSliderPosition(params.bulbWiring,f);
      return [{
        id:'bulb-rheostat-slider',
        label:'滑片 '+(100*f).toFixed(0)+'%',
        position,handleKind:'point',color:'#f59e0b',requiredLayer:'main',
        onDrag:(worldPos)=>{
          const raw=params.bulbWiring==='voltage-divider'
            ?(worldPos.y-RHEOSTAT_DIVIDER_BOTTOM)/(RHEOSTAT_DIVIDER_TOP-RHEOSTAT_DIVIDER_BOTTOM)
            :(worldPos.x-RHEOSTAT_SERIES_TRACK_LEFT)/(RHEOSTAT_SERIES_TRACK_RIGHT-RHEOSTAT_SERIES_TRACK_LEFT);
          return {rheostatTapFrac:snap(clamp(raw,0,1),.05,2)};
        }
      }];
    }
    if(params.mode!=='caliper-micrometer')return [];
    return [
      {
        id:'vernier-jaw',
        label:'L='+params.targetVernierMm.toFixed(3)+'mm',
        position:{x:caliperX(params.targetVernierMm),y:CALIPER_RULER_Y},
        handleKind:'point',color:'#a855f7',requiredLayer:'main',
        onDrag:(worldPos)=>{
          const rawMm=clamp((worldPos.x-CALIPER_ZERO_X)/CALIPER_MM_WORLD,0,50);
          return {targetVernierMm:snap(rawMm,.001,3)};
        }
      },
      {
        id:'micrometer-thimble',
        label:'L='+params.targetMicrometerMm.toFixed(3)+'mm',
        position:{x:microX(params.targetMicrometerMm),y:MICRO_RULER_Y},
        handleKind:'point',color:'#38bdf8',requiredLayer:'main',
        onDrag:(worldPos)=>{
          const rawMm=clamp((worldPos.x-MICRO_ZERO_X)/MICRO_MM_WORLD,0,20);
          return {targetMicrometerMm:snap(rawMm,.001,3)};
        }
      }
    ];
  },
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'exp-electrical-error-lab',
      title: '电学核心实验真误差仿真台',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<ElectricalErrorParams>
  },
  exportDiagramIR: electricalDiagram,
  renderCanvas: (ctx,state,params,viewport,activeLayers) => {
    if (!activeLayers.has('main')) return;
    const m=createWorldMapper(viewport),screen=m.toScreen,paper=viewport.theme==='projector',mark=classroomMarkScale(viewport.width,viewport.height);
    const textSizes=electricalCanvasTextSizes(viewport,params.mode);
    const strokeScale=Math.max(1,mark*0.85);
    const colors:Record<Role,string>=paper?{ink:'#172033',muted:'#475569',reference:'#64748b',fit:'#0369a1',measured:'#166534',selected:'#b45309'}:{ink:'#e2e8f0',muted:'#94a3b8',reference:'#94a3b8',fit:'#38bdf8',measured:'#4ade80',selected:'#fbbf24'};
    const label=(x:number,y:number,value:string,align:CanvasTextAlign='center',size=Math.round(11*mark),color=colors.ink)=>{
      const p=screen(x,y);ctx.save();ctx.fillStyle=color;ctx.font='500 '+size+'px ui-sans-serif,system-ui';ctx.textAlign=align;ctx.textBaseline='middle';
      if(params.mode==='emf-inner-outer'&&params.emfWiring==='voltmeter-across-source'&&viewport.width>=360&&viewport.width<=380&&viewport.height>=215&&viewport.height<=230){
        const gap=4,ppm=m.len(1);
        if(/^E=.+ V$/.test(value)){
          const measured=ctx.measureText(value),meterLeft=m.toX(ELECTRICAL_DIRECT_ANCHORS.emfVoltmeterAcrossSource.x)-.15*ppm;
          const leftOfSource=m.toX(ELECTRICAL_DIRECT_ANCHORS.source.x)-.08*1.7*ppm-gap;
          // The source and the parallel voltmeter are only ~40 screen pixels apart in
          // the shallow file. Put the full variable-width source value outside its plate.
          if(p.x+measured.width+gap>meterLeft&&leftOfSource-measured.width>=5){p.x=leftOfSource;ctx.textAlign='right';}
        }else if(value.startsWith('R_A=')||value.startsWith('r=')){
          const edge=m.toY(RHEOSTAT_DIVIDER_TOP)-ppm*(value.startsWith('R_A=')?.15:.08);
          p.y=Math.min(p.y,edge-gap-ctx.measureText(value).actualBoundingBoxDescent);
        }
      }
      ctx.fillText(value,p.x,p.y);ctx.restore();
    };
    const trace=(points:readonly {x:number;y:number}[],closed=false)=>{
      if(points.length<2)return;
      ctx.beginPath();points.forEach((p,i)=>{const z=screen(p.x,p.y);if(i)ctx.lineTo(z.x,z.y);else ctx.moveTo(z.x,z.y);});if(closed)ctx.closePath();ctx.stroke();
    };
    const line=(x1:number,y1:number,x2:number,y2:number)=>trace([{x:x1,y:y1},{x:x2,y:y2}]);
    function drawCircuit(p:Extract<DiagramPrimitive,{kind:'circuitElement'}>){
      const dx=p.x2-p.x1,dy=p.y2-p.y1,d=Math.hypot(dx,dy);if(d<1e-12)return;
      const ux=dx/d,uy=dy/d,cx=(p.x1+p.x2)/2,cy=(p.y1+p.y2)/2;
      const local=(x:number,y:number)=>({x:cx+ux*x-uy*y,y:cy+uy*x+ux*y});
      const path=(points:readonly [number,number][],closed=false)=>trace(points.map(([x,y])=>local(x,y)),closed);
      const r=Math.min(.15,d*.31),h=Math.min(.08,d*.17);
      path([[-d/2,0],[-r,0]]);path([[r,0],[d/2,0]]);
      if(p.element==='resistor'){
        path([[-r,-h],[r,-h],[r,h],[-r,h]],true);
      }else if(p.element==='battery'){
        const gap=Math.min(.045,r*.5);
        path([[-r,0],[-gap,0]]);path([[gap,0],[r,0]]);
        path([[-gap,-h*1.7],[-gap,h*1.7]]);path([[gap,-h*.86],[gap,h*.86]]);
      }else{
        const z=screen(cx,cy);ctx.beginPath();ctx.arc(z.x,z.y,m.len(r),0,Math.PI*2);ctx.stroke();
        if(p.element==='lamp'){
          const size=r*.66;path([[-size,-size],[size,size]]);path([[-size,size],[size,-size]]);
        }else label(cx,cy,p.element==='ammeter'?'A':'V','center',Math.max(10,Math.min(Math.round(16*mark),m.len(r))),colors.ink);
      }
    }
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    let plotInk;
    if(params.mode==='emf-inner-outer'){
      ctx.font='500 '+textSizes.regular+'px ui-sans-serif,system-ui';
      plotInk={pixelsPerWorld:m.len(1),fontPx:textSizes.regular,strokeScale,textWidth:(label:string)=>ctx.measureText(label).width,screenX:(worldX:number)=>m.toX(worldX)};
    }
    const items=electricalItems(state,params,viewport.width,plotInk);
    for(const item of items){
      const {role,primitive:p}=item;
      const color=colors[role];ctx.strokeStyle=color;ctx.fillStyle=color;
      ctx.lineWidth=(role==='fit'||role==='selected'?2:1.25)*strokeScale;
      ctx.setLineDash('dashed' in p&&p.dashed?[5,4]:[]);
      if(p.kind==='line'||p.kind==='arrow'){
        if(p.kind==='line'&&p.strokeWidth!==undefined)ctx.lineWidth=p.strokeWidth*strokeScale;
        line(p.x1,p.y1,p.x2,p.y2);
        if(p.kind==='arrow'){
          const a=screen(p.x1,p.y1),b=screen(p.x2,p.y2),angle=Math.atan2(b.y-a.y,b.x-a.x);
          const head=7*strokeScale;
          ctx.beginPath();ctx.moveTo(b.x-head*Math.cos(angle-.45),b.y-head*Math.sin(angle-.45));ctx.lineTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(angle+.45),b.y-head*Math.sin(angle+.45));ctx.stroke();
        }
      }else if(p.kind==='polyline')trace(p.points,p.closed);
      else if(p.kind==='circle'){
        const z=screen(p.cx,p.cy);ctx.beginPath();ctx.arc(z.x,z.y,Math.max(1.7,m.len(p.r)),0,Math.PI*2);if(p.fill)ctx.fill();else ctx.stroke();
      }else if(p.kind==='rect'){
        const z=screen(p.x,p.y+p.height);ctx.strokeRect(z.x,z.y,m.len(p.width),m.len(p.height));
      }else if(p.kind==='text')label(p.x,p.y,p.text,p.align==='start'?'left':p.align==='end'?'right':'center',item.textSize==='scale'?textSizes.scale:item.textSize==='detail'?textSizes.detail:textSizes.regular,color);
      else if(p.kind==='circuitElement')drawCircuit(p);
    }
    ctx.restore();
    if(ctx.canvas?.dataset)ctx.canvas.dataset.electricalErrorRendered=JSON.stringify({
      t:state.t,mode:params.mode,emfWiring:params.emfWiring,E:params.emfVolts,r:params.rInternalOhm,rA:params.rAmmeterOhm,rV:params.rVoltmeterOhm,
      emf:state.emfSummary,half:state.halfBias,halfSupply:params.halfBiasSupplyV,bulbWiring:params.bulbWiring,R:params.rheostatMaxOhm,
      bulb:state.bulbOperatingPoint,bulbCurve:state.bulbCurve,instrument:state.instrument,N:Number(params.vernierDivisions),
      targetV:params.targetVernierMm,targetM:params.targetMicrometerMm,
      caliperHandle:screen(caliperX(params.targetVernierMm),CALIPER_RULER_Y),
      microHandle:screen(microX(params.targetMicrometerMm),MICRO_RULER_Y),
      pxPerCaliperMm:m.len(CALIPER_MM_WORLD),pxPerMicroMm:m.len(MICRO_MM_WORLD)
    });
  },
  formatFormulas: (state,params) => {
    if(params.mode==='emf-inner-outer'){
      const e=state.emfSummary;
      const outer=params.emfWiring==='voltmeter-across-source';
      return [
        {id:'emf-wiring-law',label:outer?'电压表直接并电源：电压表分流':'电流表直接串电源：电流表分压',
          latex:outer?'U=E-r(I+U/R_V)':'U=E-(r+R_A)I'},
        {id:'emf-fit-E',label:'拟合纵截距',
          latex:outer?'E_{\\rm 测}=\\frac{R_V E}{R_V+r}':'E_{\\rm 测}=E',
          substitutedLatex:'E_{\\rm 测}='+e.eFittedV.toFixed(4)+'\\ \\mathrm{V}'},
        {id:'emf-fit-r',label:'拟合斜率绝对值',
          latex:outer?'r_{\\rm 测}=\\frac{rR_V}{r+R_V}':'r_{\\rm 测}=r+R_A',
          substitutedLatex:'r_{\\rm 测}='+e.rFittedOhm.toFixed(4)+'\\ \\Omega'}
      ];
    }
    if(params.mode==='bulb-iv-curve'){
      const p=state.bulbOperatingPoint,f=p.tap,divider=params.bulbWiring==='voltage-divider';
      return [
        {id:'bulb-law',label:'既有非线性灯丝模型（非实测数据）',latex:'I=0.14U(U+10^{-6})^{-0.38}'},
        {id:'bulb-kcl',label:divider?'分压节点电流守恒':'限流串联',
          latex:f===1?'U=E':divider&&f===0?'U=0':divider?'\\frac{E-U}{R_{\\text{上}}}=\\frac{U}{R_{\\text{下}}}+I':'E=U+IR_{\\text{串}}'},
        {id:'bulb-point-U',label:'当前工作点电压',latex:'U_L',substitutedLatex:'U_L='+p.voltageV.toFixed(4)+'\\ \\mathrm{V}'},
        {id:'bulb-point-I',label:'当前工作点电流',latex:'I_L',substitutedLatex:'I_L='+p.currentA.toFixed(4)+'\\ \\mathrm{A}'}
      ];
    }
    if(params.mode==='half-bias-rg'){
      const h=state.halfBias;
      return [
        {id:'half-bias-init',label:'断开 R₂，调初始电流',latex:'I_0=\\frac{E}{R_1+R_g}'},
        {id:'half-bias-exact',label:'闭合并调至半偏的严格关系',latex:'R_2=\\frac{R_1 R_g}{R_1+R_g}',substitutedLatex:'R_2='+h.rgMeasuredOhm.toFixed(3)+'\\ \\Omega'},
        {id:'half-bias-error',label:'相对低估，R₁远大于Rg才近似相等',latex:'\\delta=\\frac{R_g-R_2}{R_g}',substitutedLatex:'\\delta='+(100*h.biasRelativeErr).toFixed(3)+'\\%'}
      ];
    }
    const i=state.instrument;
    return [
      {id:'vernier-read',label:'游标卡尺：主尺 + 对齐格',latex:'L=n+\\frac{j}{N}\\ \\mathrm{mm}',substitutedLatex:'L='+i.vernierReadoutMm.toFixed(2)+'\\ \\mathrm{mm}'},
      {id:'micro-read',label:'测微器：半毫米格 + 可动尺格',latex:'L=(0.5h+0.01j)\\ \\mathrm{mm}',substitutedLatex:'L='+i.microReadoutMm.toFixed(2)+'\\ \\mathrm{mm}'},
      {id:'vernier-quantization',label:'卡尺量化差',latex:'\\delta_V=|L_V-L_{V0}|',substitutedLatex:'\\delta_V='+i.vernierQuantErrorMm.toFixed(5)+'\\ \\mathrm{mm}'},
      {id:'micro-quantization',label:'测微器量化差',latex:'\\delta_M=|L_M-L_{M0}|',substitutedLatex:'\\delta_M='+i.microQuantErrorMm.toFixed(5)+'\\ \\mathrm{mm}'}
    ];
  }
});

export default expElectricalErrorLabPlugin;
