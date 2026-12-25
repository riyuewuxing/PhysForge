import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type DirectScalarLayoutContext, type LabelObstacle, type ParamFieldSpec, type Viewport } from '@physforge/sim-sdk';
import { rutherfordBohrPresets } from './presets.js';
import {atomicCanvasText,atomicGeometry,atomicNativeDiagram,ATOMIC_BOUNDS,RUTHERFORD_BOUNDS,IMPACT_RAIL_X,PROBE_RAIL,atomicPoint,rutherfordPortrait,rutherfordPortraitLayout,RUTHERFORD_PORTRAIT_BODY} from './sceneGeometry.js';
import {
  NUCLEAR_SCALE,
  solveBohrTransitions,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepRutherfordBohr,
  type RutherfordBohrParams,
  type RutherfordBohrState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<RutherfordBohrParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '实验模块',
    defaultValue: 'rutherford',
    options: [
      { label: '卢瑟福 α 散射（库仑核尺度 ODE）', value: 'rutherford' },
      { label: '玻尔氢原子能级与真彩光谱', value: 'bohr' }
    ]
  },
  { key: 'alphaEnergyMev', kind: 'number', label: 'α 粒子初动能 K_α', unit: 'MeV', defaultValue: 5.0, min: 1.0, max: 12.0, step: 0.5 },
  { key: 'targetZ', kind: 'number', label: '靶核质子数 Z₂（Au=79）', defaultValue: 79, min: 13, max: 92, step: 1 },
  { key: 'impactParamFm', kind: 'number', label: '瞄准距离 b', unit: 'fm', defaultValue: 25, min: -80, max: 80, step: 5 },
  { key: 'excitedLevelN', kind: 'number', label: '最高激发态主量子数 n', defaultValue: 6, min: 2, max: 8, step: 1 },
  {
    key: 'populationMode',
    kind: 'select',
    label: '发光初态群体（独立于探针）',
    defaultValue: 'ensemble',
    options: [
      { label: '一群氢原子 (C_n^2 条)', value: 'ensemble' },
      { label: '单个氢原子 (最多 n-1 条)', value: 'single-atom' }
    ]
  },
  {
    key: 'probeKind',
    kind: 'select',
    label: '基态激发探针类型',
    defaultValue: 'photon',
    options: [
      { label: '单色光子（输入容差 ±0.005 eV）', value: 'photon' },
      { label: '入射电子 (E ≥ ΔE 即可激发)', value: 'electron' }
    ]
  },
  { key: 'probeEnergyEv', kind: 'number', label: '探针入射能量 E_probe', unit: 'eV', defaultValue: 12.09, min: 5.0, max: 15.0, step: 0.01 }
];

// The canonical anchors remain on the actual objects. The compact shelf is
// opt-in only for the disconnected single-file host; an omitted context (the
// regular Web host) always retains the exact prior world-anchor layout.
function bohrOwnerGroups(viewport?:Viewport,layoutContext?:DirectScalarLayoutContext) {
  const groups=[
    {id:'n02-bohr-emission',label:'发光原子',keys:['excitedLevelN','populationMode'],
      position:{x:-2.35,y:2.62},requiredLayer:'main'},
    {id:'n02-bohr-probe-kind',label:'基态探针类型',keys:['probeKind'],
      position:{x:2.25,y:-3.55},requiredLayer:'main'}
  ];
  if(layoutContext?.host!=='file-origin'||!viewport||viewport.width<320||viewport.width>500||
    viewport.height<420||viewport.height>650||viewport.height<1.24*viewport.width)return groups;
  const edge=createWorldMapper(viewport).toY(ATOMIC_BOUNDS.maxY);
  const top=3,bottom=Math.min(110,edge-12);
  if(!Number.isFinite(bottom)||bottom-top<75)return groups;
  const editorWidth=Math.min(170,Math.floor(viewport.width/2)-20);
  return groups.map((group,i)=>({...group,ownerLane:{
    x:i===0?8:Math.floor(viewport.width/2)+8, y:top+18,top,bottom,editorWidth
  }}));
}
function computeN02DefaultView(params: RutherfordBohrParams, viewport: { width: number; height: number }) {
  const w = Math.max(1, viewport.width);
  const h = Math.max(1, viewport.height);
  const base = Math.max(1, 0.24 * Math.min(w, h));
  if(params.mode==='rutherford'&&rutherfordPortrait(w,h)){
    const {safe}=rutherfordPortraitLayout(w,h),b=RUTHERFORD_PORTRAIT_BODY;
    const ppm=Math.min((safe.right-safe.left)/(b.maxX-b.minX),(safe.bottom-safe.top)/(b.maxY-b.minY));
    if(ppm>0)return {scale:ppm/base,offsetRatioX:((safe.left+safe.right)/2-.45*w-(b.minX+b.maxX)/2*ppm)/w,
      offsetRatioY:((safe.top+safe.bottom)/2-.5*h+(b.minY+b.maxY)/2*ppm)/h};
  }
  const b = params.mode === 'rutherford' ? RUTHERFORD_BOUNDS : ATOMIC_BOUNDS;
  const ppm = Math.max(
    0.55 * base,
    Math.min(1.45 * base, Math.min((0.64 * w) / (b.maxX - b.minX), (0.62 * h) / (b.maxY - b.minY)))
  );
  const scale = ppm / base;
  const cxScreen = 0.43 * w;
  const cyScreen = 0.48 * h;
  const cxWorld = 0.5 * (b.minX + b.maxX);
  const cyWorld = 0.5 * (b.minY + b.maxY);
  return {
    scale,
    offsetRatioX: (cxScreen - 0.45 * w - cxWorld * ppm) / w,
    offsetRatioY: (cyScreen - 0.5 * h + cyWorld * ppm) / h
  };
}

export const modernRutherfordBohrPlugin = defineSimulationPlugin<RutherfordBohrParams, RutherfordBohrState>({
  meta: {
    id: 'modern-rutherford-bohr',
    title: '卢瑟福散射与玻尔氢原子能级 (N02)',
    textbookRef: '人教版 选择性必修三 第四章第 3–4 节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  defaultView: {
    scale: (p, v) => computeN02DefaultView(p, v).scale,
    offsetRatioX: (p, v) => computeN02DefaultView(p, v).offsetRatioX,
    offsetRatioY: (p, v) => computeN02DefaultView(p, v).offsetRatioY
  },
  paramSchema,
  presets:rutherfordBohrPresets,
  getParamFields:p=>paramSchema.filter(f=>(p.mode==='rutherford'?['mode','alphaEnergyMev','targetZ','impactParamFm']:['mode','excitedLevelN','populationMode','probeKind','probeEnergyEv']).includes(f.key)),
  getDirectScalarGroups:(p,viewport,layoutContext)=>p.mode==='rutherford'
    ?[
      {id:'n02-rutherford-alpha',label:'α 粒子初动能',keys:['alphaEnergyMev'],
        position:{x:-2.74,y:2.38},requiredLayer:'main'},
      {id:'n02-rutherford-target',label:'靶核电荷',keys:['targetZ'],
        position:{x:-0.64,y:-0.72},requiredLayer:'main'}
    ]:bohrOwnerGroups(viewport,layoutContext),
  timeSemantics:p=>p.mode==='bohr'?'static-analytic':'evolving',
  engine:{createInitialState,step:stepRutherfordBohr,computeObservables,checkInvariants},
  layers:[{id:'main',label:'真实轨迹 / 能级与光谱',defaultVisible:true}],
  telemetryChannels:[{key:'currentDistanceFm',label:'当前核距 r',unit:'fm',color:'#38bdf8'},{key:'speedMillionMps',label:'α 粒子速率',unit:'10⁶ m/s',color:'#fbbf24'},{key:'forceN',label:'库仑力大小',unit:'N',color:'#fb7185'}],
  getTelemetryChannels:p=>{
    const channel=(key:string,label:string,unit:string,color='#38bdf8')=>({key,label,unit,color});
    if(p.mode==='rutherford')return [channel('currentDistanceFm','当前核距 r','fm'),channel('speedMillionMps','α 粒子速率','10⁶ m/s','#fbbf24'),channel('forceN','库仑力大小','N','#fb7185'),channel('sampleTime22','实际经过核尺度时间','10⁻²² s'),channel('analyticalAngleDeg','解析散射角','°'),channel('rutherfordAngleDeg','远区数值散射角','°'),channel('minDistanceFm','解析最近距离','fm'),channel('numericalClosestFm','数值最近距离','fm')];
    const b=solveBohrTransitions(p);
    return [channel('bohrLinesCount','实际选中谱线','条'),channel('totalCombinationLines','群体上限','条'),channel('maxSingleAtomLines','单原子上限','条'),
      ...(b.reachedLevel!==undefined?[channel('reachedLevel','探针终态 n','')]:[]),
      ...(b.residualElectronEv!==undefined?[channel('residualElectronEv','电子剩余动能','eV')]:[]),
      ...(b.ionizationExcessEv!==undefined?[channel('ionizationExcessEv','电离总余能','eV')]:[]),
      ...(b.transmittedPhotonEv!==undefined?[channel('transmittedPhotonEv','未吸收光子能量','eV')]:[]),
      ...(b.absorbedEnergyEv!==undefined?[channel('absorbedEnergyEv','吸收能级差','eV')]:[]),
      ...(b.resonanceMismatchEv!==undefined?[channel('resonanceMismatchEv','输入舍入差','eV')]:[])];
  },
  sceneSerializer:{
    exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'modern-rutherford-bohr',title:'卢瑟福散射与氢原子能级',params}),
    importScene:dsl=>dsl.params as Partial<RutherfordBohrParams>
  },
  exportDiagramIR:atomicNativeDiagram,
  renderCanvas:(ctx,s,p,viewport,layers)=>{
    if(!layers.has('main'))return;
    const m=createWorldMapper(viewport),paper=viewport.theme==='projector';
    const mark=classroomMarkScale(viewport.width,viewport.height);
    const strokeScale=Math.max(1,mark*0.85);
    const textScale=Math.max(mark,Math.min(viewport.width/1024,viewport.height/571));
    const labelPx=Math.round(12*textScale);
    const labelFont=`${labelPx}px sans-serif`;
    const palette=paper?{ink:'#0f172a',grid:'#94a3b8',path:'#0369a1',sample:'#be123c',nucleus:'#92400e',force:'#be123c',velocity:'#166534',energy:'#075985',uv:'#7e22ce',ir:'#9a3412',visible:'#0369a1',alert:'#be123c'}:
      {ink:'#e2e8f0',grid:'#64748b',path:'#38bdf8',sample:'#fb7185',nucleus:'#fbbf24',force:'#fb7185',velocity:'#4ade80',energy:'#67e8f9',uv:'#c084fc',ir:'#fb923c',visible:'#38bdf8',alert:'#fb7185'};
    const labels:CanvasLabel[]=[];ctx.save();
    const portrait=s.mode==='rutherford'&&rutherfordPortrait(viewport.width,viewport.height);
    const layout=portrait?rutherfordPortraitLayout(viewport.width,viewport.height,viewport.hostLabelObstacles):null;
    const ledger:{text:string;color:string}[]=[];
    const fixed:{text:string;color:string;x:number;y:number;align?:'left'|'center'|'right'}[]=[];
    const drawLine=(x1:number,y1:number,x2:number,y2:number,w:number)=>{
      ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(m.toX(x1),m.toY(y1));ctx.lineTo(m.toX(x2),m.toY(y2));ctx.stroke();
    };
    atomicGeometry(s,p).marks.forEach(({primitive:v,tone,hex},i)=>{
      const color=hex&&tone==='visible'?hex:palette[tone];ctx.strokeStyle=color;ctx.fillStyle=color;
      if(v.kind==='text'){
        const text=atomicCanvasText(v.text,viewport.width);
        if(layout){
          if(v.x===1.60){ledger.push({text,color});return;}
          if(v.text.startsWith('固定重靶核')){fixed.push({text,color,x:viewport.width/2,y:13});return;}
          if(v.text.startsWith('实线：')){fixed.push({text,color,x:viewport.width/2,y:31});return;}
          if(v.text.startsWith('绘图标尺：')){fixed.push({text,color,x:viewport.width/2,y:layout.captionY});return;}
          if(v.text==='b 调节轨'){fixed.push({text,color,x:m.toX(IMPACT_RAIL_X),y:layout.captionY-17});return;}
          if(v.x===IMPACT_RAIL_X-.09){fixed.push({text,color,x:m.toX(IMPACT_RAIL_X)-12,y:m.toY(v.y),align:'right'});return;}
        }
        const q=m.toScreen(v.x,v.y);ctx.font=labelFont;ctx.textBaseline='middle';const ink=ctx.measureText(text),w=ink.width;
        const labelHeight=textScale>1?Math.max(labelPx+6,2*Math.max(ink.actualBoundingBoxAscent,ink.actualBoundingBoxDescent)+6*textScale):labelPx+6;
        // Landscape: the emission control keeps a fixed CSS footprint even
        // when the level scale contracts. Retain a 12 px gutter to its right
        // (12 px offset and 64 px control), without moving the energy scale or native export.
        const centerX=s.mode==='bohr'&&v.text.startsWith('氢原子能级')&&viewport.width>=viewport.height
          ?Math.max(q.x,Math.min(viewport.width-4-w/2,m.toX(-2.35)+88+w/2)):q.x;
        labels.push({id:'atomic-'+i,x:centerX+(v.align==='start'?w/2:v.align==='end'?-w/2:0),y:q.y,text,color,font:labelFont,height:labelHeight});
      }else if(v.kind==='line'){
        ctx.setLineDash(v.dashed?[4*strokeScale,4*strokeScale]:[]);drawLine(v.x1,v.y1,v.x2,v.y2,(tone==='grid'?1:1.7)*strokeScale);ctx.setLineDash([]);
      }else if(v.kind==='arrow'){
        const a=m.toScreen(v.x1,v.y1),b=m.toScreen(v.x2,v.y2),l=Math.hypot(b.x-a.x,b.y-a.y),theta=Math.atan2(b.y-a.y,b.x-a.x);
        if(l>0){drawLine(v.x1,v.y1,v.x2,v.y2,1.8*strokeScale);const tip=Math.min(7*strokeScale,l*.34);ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(theta-.5),b.y-tip*Math.sin(theta-.5));ctx.lineTo(b.x-tip*Math.cos(theta+.5),b.y-tip*Math.sin(theta+.5));ctx.closePath();ctx.fill();}
      }else if(v.kind==='circle'){
        const q=m.toScreen(v.cx,v.cy);ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2*mark,m.len(v.r)),0,Math.PI*2);ctx.lineWidth=1.3*strokeScale;if(v.fill)ctx.fill();else ctx.stroke();
      }else if(v.kind==='trajectory'||v.kind==='polyline'){
        ctx.beginPath();ctx.lineWidth=2.8*strokeScale;v.points.forEach((q,j)=>{const a=m.toScreen(q.x,q.y);if(j===0)ctx.moveTo(a.x,a.y);else ctx.lineTo(a.x,a.y);});ctx.stroke();
      }
    });
    const handleObstacles:LabelObstacle[]=[];
    if(p.mode==='bohr'){
      const handleX=PROBE_RAIL.x+(p.probeEnergyEv-PROBE_RAIL.min)/(PROBE_RAIL.max-PROBE_RAIL.min)*PROBE_RAIL.w;
      const handleLabel='E='+p.probeEnergyEv.toFixed(2)+' eV',point=m.toScreen(handleX,PROBE_RAIL.y);
      ctx.font='bold 11px sans-serif';
      const width=ctx.measureText(handleLabel).width;
      handleObstacles.push({x:point.x+10+width/2,y:point.y+2,width:width+24,height:30});
    }else{
      // The impact rail is interactive as well. Reserve the real handle
      // label so its nearby signed tick remains independently readable.
      const point=m.toScreen(IMPACT_RAIL_X,p.impactParamFm/65),label='b='+p.impactParamFm.toFixed(0)+' fm';
      ctx.font='bold 11px sans-serif';
      const width=ctx.measureText(label).width;
      handleObstacles.push({x:point.x+10+width/2,y:point.y+2,width:width+24,height:30});
    }
    if(layout){
      // Native ledger order is preserved: analytic/numerical comparisons on
      // the left, instantaneous dynamics on the right, scope note beneath.
      ledger.forEach((v,i)=>{
        const x=i===0||i===12?viewport.width/2:i<=6?viewport.width*.25:viewport.width*.75;
        const y=i===0?layout.headingY:i===12?layout.bottom-4:layout.rowY(i<=6?i-1:i-7);
        fixed.push({...v,x,y});
      });
      ctx.font=labelFont;ctx.textBaseline='middle';
      // In a short portrait canvas the rail's lowest signed tick can reach
      // the caption row. Move only the caption's ink, never the rail/ticks.
      const railCaption=fixed.find(v=>v.text==='b 调节轨');
      if(railCaption){
        ctx.textAlign='center';
        const c=ctx.measureText(railCaption.text);
        let captionLeft=railCaption.x-c.actualBoundingBoxLeft;
        for(const tick of fixed.filter(v=>v.align==='right'&&/^-?\d+$/.test(v.text))){
          ctx.textAlign='right';const t=ctx.measureText(tick.text);
          const verticalOverlap=railCaption.y-c.actualBoundingBoxAscent<tick.y+t.actualBoundingBoxDescent+2&&railCaption.y+c.actualBoundingBoxDescent>tick.y-t.actualBoundingBoxAscent-2;
          const tickRight=tick.x+t.actualBoundingBoxRight;
          if(verticalOverlap&&captionLeft<tickRight+4&&railCaption.x+c.actualBoundingBoxRight>tick.x-t.actualBoundingBoxLeft-4){
            railCaption.x+=tickRight+4-captionLeft;captionLeft=tickRight+4;
          }
        }
      }
      for(const v of fixed){ctx.textAlign=v.align??'center';ctx.fillStyle=v.color;ctx.fillText(v.text,v.x,v.y);}
    }
    resolveAndDrawLabels(ctx,labels,viewport.width,viewport.height,[...(viewport.hostLabelObstacles??[]),...handleObstacles,...fixed.map(v=>({x:v.x,y:v.y,width:ctx.measureText(v.text).width,height:labelPx+4}))]);ctx.restore();
  },
  getControlHandles:(s,p)=>{
    // Rutherford inputs are initial conditions. Editing b after elapsed trajectory
    // time would trigger the engine's input-key reset and visually teleport the α.
    if(p.mode==='rutherford'){
      if(s.mode!=='rutherford'||s.t!==0)return [];
      const bY=p.impactParamFm/65;
      return [{id:'impact-param-b',label:'b='+p.impactParamFm.toFixed(0)+' fm',position:{x:IMPACT_RAIL_X,y:bY},origin:{x:IMPACT_RAIL_X,y:0},
        hitSegment:{from:{x:IMPACT_RAIL_X,y:0},to:{x:IMPACT_RAIL_X,y:bY}},handleKind:'point',color:'#38bdf8',
        onDrag:world=>({impactParamFm:Math.max(-80,Math.min(80,Math.round(world.y*65/5)*5))})}];
    }
    if(s.mode!=='bohr'||!Number.isFinite(p.probeEnergyEv))return [];
    return [{id:'probe-energy',label:'E='+p.probeEnergyEv.toFixed(2)+' eV',position:{x:PROBE_RAIL.x+(p.probeEnergyEv-PROBE_RAIL.min)/(PROBE_RAIL.max-PROBE_RAIL.min)*PROBE_RAIL.w,y:PROBE_RAIL.y},
      hitSegment:{from:{x:PROBE_RAIL.x,y:PROBE_RAIL.y},to:{x:PROBE_RAIL.x+PROBE_RAIL.w,y:PROBE_RAIL.y}},handleKind:'point',color:'#fbbf24',requiredLayer:'main',
      onDrag:(world):Record<string,number>=>Number.isFinite(world.x)?({probeEnergyEv:Math.max(PROBE_RAIL.min,Math.min(PROBE_RAIL.max,Math.round((PROBE_RAIL.min+(world.x-PROBE_RAIL.x)/PROBE_RAIL.w*(PROBE_RAIL.max-PROBE_RAIL.min))*100)/100))}):{}}];
  },
  getForceVectors:s=>{
    if(s.mode!=='rutherford')return [];
    const p=s.sample,r=Math.hypot(p.x,p.y),mag=NUCLEAR_SCALE.forceUnit*s.rutherford.kappaDimless/(r*r);
    return [{id:'coulomb-repulsion',label:'F库仑',origin:atomicPoint(s.rutherford,p),force:{x:mag*p.x/r,y:mag*p.y/r},color:'#fb7185',category:'electric',unit:'N'}];
  },
  referenceFrames:[{id:'alpha-particle',label:'α 粒子随动参考系',getOrigin:s=>s.mode==='rutherford'?atomicPoint(s.rutherford,s.sample):{x:0,y:0}}],
  formatFormulas:(s,p)=>{
    if(s.mode==='rutherford'){
      const r=s.rutherford;
      return [{id:'rutherford-bohr',label:'固定重靶核、经典点库仑近似',latex:'\\begin{gathered}a=\\frac{k_e Z_1Z_2e^2}{2K_\\alpha}\\\\\\theta=2\\operatorname{atan2}(a,|b|)\\end{gathered}',substitutedLatex:'\\theta='+r.analyticalAngleDeg.toFixed(4)+'^\\circ'},
      {id:'rutherford-distance',label:'最近距离与真实数值轨迹',latex:'\\begin{gathered}r_{\\min}=a+\\sqrt{a^2+b^2}\\\\E=K+U\\end{gathered}',substitutedLatex:'r_{\\min}='+r.minDistanceFm.toFixed(4)+'\\,\\mathrm{fm}'}];
    }
    const b=s.bohr;
    return [{id:'rutherford-bohr',label:'氢原子 n-only 能级（模型，不是电子路径）',latex:'\\begin{gathered}E_n=-13.6/n^2\\,\\mathrm{eV}\\\\\\lambda=hc/\\Delta E\\end{gathered}',substitutedLatex:'n='+p.excitedLevelN+',\\quad N_{\\rm shown}='+b.spectralLines.length},
      {id:'bohr-population',label:p.populationMode==='ensemble'?'多原子全部可选 n 对':'一个原子的最大条数级联示例',latex:p.populationMode==='ensemble'?'N_{\\rm max}=n(n-1)/2':'N_{\\rm max}=n-1',substitutedLatex:'N_{\\rm max}='+ (p.populationMode==='ensemble'?b.totalCombinationLines:b.maxSingleAtomLines)}];
  }
});
export default modernRutherfordBohrPlugin;
