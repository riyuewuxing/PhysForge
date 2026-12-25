import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import { createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type DiagramPrimitive, type LabelObstacle, type ParamFieldSpec, type Viewport } from '@physforge/sim-sdk';
import { waveOpticsPresets } from './presets.js';
import { GRATING_APERTURE_HEADING, GRATING_SCREEN_HEADING, gratingApertureHeadingY, gratingAxisTitleY,
  gratingPatternHeadingY, gratingTeachingLabelFont, usesClassroomGratingLabels } from './gratingClassroomLayout.js';
import { drawFlatContactCaptions, drawFlatContactStoryRail, flatContactCaptionIds, type FlatContactChrome } from './flatContactCaptions.js';
import { makeOpticsProfile, opticsReadout, makePattern, makeOpticsApparatus, isFlatWedgeContact, flatContactTitle, binOpticsProfile, filterNewtonDisplayMean, newtonDisplayNeedsFilter } from './sceneGeometry.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepWaveOptics,
  type WaveOpticsParams,
  type WaveOpticsState
} from './engine.js';

const WAVELENGTH_STEP_NM = 1;

const paramSchema: readonly ParamFieldSpec<WaveOpticsParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '波动光学实验',
    defaultValue: 'thin-film-wedge',
    options: [
      { value: 'thin-film-wedge', label: '薄膜 / 空气劈尖等厚干涉' },
      { value: 'newtons-rings', label: '牛顿环同心等厚条纹' },
      { value: 'single-slit-grating', label: '夫琅禾费单缝/光栅衍射与缺级' }
    ]
  },
  { key: 'wavelengthNm', kind: 'number', label: '入射单色光波长 λ', unit: 'nm', min: 400, max: 700, step: WAVELENGTH_STEP_NM, defaultValue: 589 },
  { key: 'refractiveIndexN2', kind: 'number', label: '薄膜折射率 n₂', unit: '', min: 1.0, max: 1.8, step: 0.05, defaultValue: 1.0 },
  { key: 'wedgeAngleDeg', kind: 'number', label: '劈尖夹角 α', unit: '°', min: 0, max: 0.03, step: 0.002, defaultValue: 0.012 },
  {
    key: 'defectMode',
    kind: 'select',
    label: '待测面微形貌缺陷',
    defaultValue: 'flat',
    options: [
      { value: 'flat', label: '理想光学平面' },
      { value: 'bump', label: '下表面微凸起（等厚点向厚端移动）' },
      { value: 'pit', label: '下表面微凹陷（等厚点向薄端移动）' }
    ]
  },
  { key: 'lensRadiusR', kind: 'number', label: '牛顿环透镜曲率半径 R', unit: 'm', min: 0.5, max: 5, step: 0.25, defaultValue: 2.0 },
  { key: 'slitWidthMicron', kind: 'number', label: '单缝宽度 a', unit: 'μm', min: 1, max: 50, step: 0.5, defaultValue: 4 },
  { key: 'gratingPitchMicron', kind: 'number', label: '光栅常数 d', unit: 'μm', min: 4, max: 200, step: 1, defaultValue: 12 },
  { key: 'slitCountN', kind: 'number', label: '相干狭缝数 N', unit: '条', min: 1, max: 12, step: 1, defaultValue: 6 },
  { key: 'halfWaveLoss', kind: 'boolean', label: '两反射束相对相移 π', defaultValue: true }
];


const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "wedge-fringe",
    "title": "劈尖等厚干涉（近法线，α>0）",
    "latex": "\\Delta x=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=wavelengthNm}{\\lambda}}}{2\\htmlClass{pf-live-var}{\\htmlData{param=refractiveIndexN2}{n}}\\tan \\htmlClass{pf-live-var}{\\htmlData{param=wedgeAngleDeg}{\\alpha}}}",
    "bindings": [
      {
        "tokenKey": "wavelengthNm",
        "paramKey": "wavelengthNm",
        "label": "入射单色光波长 λ",
        "unit": "nm",
        "min": 400,
        "max": 700,
        "step": WAVELENGTH_STEP_NM,
        "precision": 1
      },
      {
        "tokenKey": "refractiveIndexN2",
        "paramKey": "refractiveIndexN2",
        "label": "薄膜折射率 n₂",
        "unit": "",
        "min": 1,
        "max": 1.8,
        "step": 0.05,
        "precision": 3
      },
      {
        "tokenKey": "wedgeAngleDeg",
        "paramKey": "wedgeAngleDeg",
        "label": "劈尖夹角 α",
        "unit": "°",
        "min": 0,
        "max": 0.03,
        "step": 0.002,
        "precision": 4
      }
    ],
    "when": {
      "mode": [
        "thin-film-wedge"
      ]
    },
    whenNumberGreaterThan: { wedgeAngleDeg: 0 }
  },
  {
    "id": "newton-ring-spacing",
    "title": "牛顿环相邻同类条纹半径平方差（薄膜近似）",
    "latex": "r_{j+1}^2-r_j^2\\simeq\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=wavelengthNm}{\\lambda}}\\htmlClass{pf-live-var}{\\htmlData{param=lensRadiusR}{R}}}{\\htmlClass{pf-live-var}{\\htmlData{param=refractiveIndexN2}{n}}}",
    "bindings": [
      {
        "tokenKey": "wavelengthNm",
        "paramKey": "wavelengthNm",
        "label": "入射单色光波长 λ",
        "unit": "nm",
        "min": 400,
        "max": 700,
        "step": WAVELENGTH_STEP_NM,
        "precision": 0
      },
      {
        "tokenKey": "lensRadiusR",
        "paramKey": "lensRadiusR",
        "label": "牛顿环透镜曲率半径 R",
        "unit": "m",
        "min": 0.5,
        "max": 5,
        "step": 0.25,
        "precision": 2
      },
      {
        "tokenKey": "refractiveIndexN2",
        "paramKey": "refractiveIndexN2",
        "label": "薄膜折射率 n₂",
        "unit": "",
        "min": 1,
        "max": 1.8,
        "step": 0.05,
        "precision": 2
      }
    ],
    "when": {
      "mode": [
        "newtons-rings"
      ]
    }
  },
  {
    "id": "single-slit-minimum",
    "title": "单缝远场衍射暗纹条件（m 为非零整数）",
    "latex": "\\htmlClass{pf-live-var}{\\htmlData{param=slitWidthMicron}{a}}\\sin\\theta=m\\htmlClass{pf-live-var}{\\htmlData{param=wavelengthNm}{\\lambda}}",
    "bindings": [
      {
        "tokenKey": "slitWidthMicron",
        "paramKey": "slitWidthMicron",
        "label": "单缝宽度 a",
        "unit": "μm",
        "min": 1,
        "max": 50,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "wavelengthNm",
        "paramKey": "wavelengthNm",
        "label": "入射单色光波长 λ",
        "unit": "nm",
        "min": 400,
        "max": 700,
        "step": WAVELENGTH_STEP_NM,
        "precision": 0
      }
    ],
    "when": {
      "mode": [
        "single-slit-grating"
      ]
    }
  },
  {
    "id": "grating-principal-maximum",
    "title": "多缝相位同向条件（仅 d≥a）",
    "latex": "\\htmlClass{pf-live-var}{\\htmlData{param=gratingPitchMicron}{d}}\\sin\\theta=k\\htmlClass{pf-live-var}{\\htmlData{param=wavelengthNm}{\\lambda}}",
    "bindings": [
      {
        "tokenKey": "gratingPitchMicron",
        "paramKey": "gratingPitchMicron",
        "label": "光栅常数 d",
        "unit": "μm",
        "min": 4,
        "max": 200,
        "step": 1,
        "precision": 0
      },
      {
        "tokenKey": "wavelengthNm",
        "paramKey": "wavelengthNm",
        "label": "入射单色光波长 λ",
        "unit": "nm",
        "min": 400,
        "max": 700,
        "step": WAVELENGTH_STEP_NM,
        "precision": 0
      }
    ],
    "when": {
      "mode": [
        "single-slit-grating"
      ],
      "slitCountN": [
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        11,
        12
      ]
    }
  }
];
export const opticsWaveInterferencePlugin = Object.assign(defineSimulationPlugin<WaveOpticsParams, WaveOpticsState>({
  meta: {
    id: 'optics-wave-interference',
    title: '光的波动性进阶：劈尖、牛顿环与光栅缺级 (O01)',
    textbookRef: '人教版 选择性必修一 第四章 第4–6节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  paramSchema,
  presets: waveOpticsPresets,
  defaultView:{scale:0.85},
  // Exact 532/589/633 nm stocks remain reachable through the same 1 nm grid in all modes.
  getParamFields:(p)=>paramSchema
    .filter(f=>['mode','wavelengthNm',...(p.mode==='thin-film-wedge'?['refractiveIndexN2','wedgeAngleDeg','defectMode','halfWaveLoss']:p.mode==='newtons-rings'?['refractiveIndexN2','lensRadiusR','halfWaveLoss']:['slitWidthMicron','slitCountN',...(p.slitCountN>1?['gratingPitchMicron']:[])])].includes(f.key))
    .map(f=>f.kind==='number'&&f.key==='slitWidthMicron'&&p.slitWidthMicron<=12?{...f,max:12}:
      f.kind==='number'&&f.key==='gratingPitchMicron'&&p.gratingPitchMicron<=30?{...f,max:30}:f),
  engine: {
    createInitialState,
    step: stepWaveOptics,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'apparatus', label: '装置剖面 / 开口几何（薄膜厚度夸大）', defaultVisible: true },
    { id: 'fringes', label: '波长示意色 · 归一化干涉/衍射图样', defaultVisible: true },
    { id: 'intensityCurve', label: '中心截面归一化光强 I/I₀', defaultVisible: true }
  ],
  telemetryChannels: [
    { key: 'wedgeFringeSpacingMm', label: '劈尖条纹间距 Δx', unit: 'mm', color: '#38bdf8' },
    { key: 'newtonFirstDarkMm', label: '牛顿环第1暗环 r₁', unit: 'mm', color: '#fbbf24' },
    { key: 'missingOrderRatio', label: '节距宽度比 d/a', unit: '', color: '#f472b6' }
  ],
  getDirectScalarGroups: params => {
    const position={x:-2.05,y:2.18};
    if(params.mode==='thin-film-wedge')return [{
      id:'o01-wedge-inputs',label:'入射 / 薄膜参数',keys:['wavelengthNm','refractiveIndexN2'],
      position,requiredLayer:'apparatus'
    }];
    if(params.mode==='newtons-rings')return [{
      id:'o01-newton-inputs',label:'入射 / 膜层参数',keys:['wavelengthNm','refractiveIndexN2'],
      position,requiredLayer:'apparatus'
    }];
    return [{
      id:'o01-grating-inputs',label:'入射 / 光栅参数',
      keys:['wavelengthNm','slitWidthMicron','slitCountN',...(params.slitCountN>1?['gratingPitchMicron']:[])],
      position,requiredLayer:'apparatus'
    }];
  },
  getControlHandles: (state, params) => {
    if(state.t!==0||state.mode!==params.mode)return [];
    if(params.mode==='thin-film-wedge'){
      const apparatus=makeOpticsApparatus(params),end=apparatus.gapSamples?.at(-1);
      if(!apparatus.valid||!end)return [];
      return [{
        id:'wedge-angle',label:`α=${params.wedgeAngleDeg.toFixed(3)}°`,
        position:{x:-.12,y:end.upperY},handleKind:'point' as const,color:'#fbbf24',
        requiredLayer:'apparatus',showLabelWhenIdle:false,
        onDrag:(wp:{x:number;y:number})=>{
          const y=Number.isFinite(wp.y)?wp.y:end.upperY;
          const degrees=Math.atan((y-.78)/900)*180/Math.PI;
          const bounded=Math.max(0,Math.min(.03,degrees));
          return {wedgeAngleDeg:Math.round(bounded/.002)*.002};
        }
      }];
    }
    if(params.mode==='newtons-rings'){
      const apparatus=makeOpticsApparatus(params),profile=makeOpticsProfile(params),rMm=2.5;
      const sample=apparatus.gapSamples?.find(q=>Math.abs(q.xMm-rMm)<1e-9);
      if(!apparatus.valid||!sample||profile.max<rMm)return [];
      return [{
        id:'newton-curvature',label:`R=${params.lensRadiusR.toFixed(2)} m`,
        position:{x:-1.15+2.06*rMm/(2*profile.max),y:sample.upperY},handleKind:'point' as const,color:'#fbbf24',
        requiredLayer:'apparatus',showLabelWhenIdle:false,
        onDrag:(wp:{x:number;y:number})=>{
          const sag=(wp.y-.78)/22000;
          if(!Number.isFinite(sag)||sag<=0)return {lensRadiusR:params.lensRadiusR};
          const radiusM=.0025,candidate=(radiusM*radiusM+sag*sag)/(2*sag);
          const bounded=Math.max(.5,Math.min(5,candidate));
          return {lensRadiusR:Math.round(bounded/.25)*.25};
        }
      }];
    }
    // A single-slit/grating picture is explicitly proportional, not metric;
    // its physical aperture width and pitch remain labelled scalar inputs.
    return [];
  },
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'optics-wave-interference',
      title: '波动光学干涉与衍射',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<WaveOpticsParams>
  },
  exportDiagramIR: (state, params) => {
    const profile=makeOpticsProfile(params);
    const primitives:DiagramPrimitive[]=[
      {kind:'line',x1:-2,y1:0,x2:2,y2:0},
      {kind:'line',x1:-2,y1:0,x2:-2,y2:1},
      {kind:'text',x:-2,y:1.15,text:'I/I₀',align:'start'},
      {kind:'text',x:0,y:-.29,text:profile.axis,align:'middle'},
      {kind:'text',x:0,y:1.32,text:opticsReadout(state,params),align:'middle'}
    ];
    if(profile.points.length)primitives.push({kind:'polyline',points:profile.points.map(v=>({x:-2+4*v.u,y:v.intensity}))});
    for(const tick of profile.ticks)primitives.push({kind:'text',x:-2+4*tick.u,y:-.13,text:tick.label,align:'middle'});
    for(const mark of profile.marks)primitives.push({kind:'line',x1:-2+4*mark.u,y1:0,x2:-2+4*mark.u,y2:1,dashed:true});
    const apparatus=makeOpticsApparatus(params);
    // Translate the shared schematic into the upper print panel; retain
    // the exact physical graph as the first polyline in the export.
    for(const v of apparatus.primitives){
      if(v.kind==='line')primitives.push({...v,y1:v.y1+1.5,y2:v.y2+1.5});
      else if(v.kind==='polyline')primitives.push({...v,points:v.points.map(q=>({...q,y:q.y+1.5}))});
      else if(v.kind==='text')primitives.push({...v,y:v.y+1.5});
      else if(v.kind==='rect')primitives.push({...v,y:v.y+1.5});
    }
    const stockNewtonPrint=params.mode==='newtons-rings'&&params.wavelengthNm===589&&
      params.lensRadiusR===2&&params.refractiveIndexN2===1;
    // Both teaching phase presets share one readable 960px worksheet. Keep
    // every original text anchor, physical vertex and tick reference.
    const denseNewtonPrint=params.mode==='newtons-rings'&&params.lensRadiusR===.5&&params.refractiveIndexN2===1.8&&
      params.wavelengthNm>=400&&params.wavelengthNm<=450;
    if(denseNewtonPrint)primitives.push({kind:'text',x:0,y:1.55,
      text:'外侧条纹密集 · 纸面可能无法分辨',align:'middle'});
    const printed:DiagramPrimitive[]=(stockNewtonPrint||denseNewtonPrint) ? primitives.map(item=>item.kind==='text'?
      {...item,kind:'mathLabel',fontSize:item.text.startsWith('第一正暗环')?28:24}:item):primitives;
    return {width:960,height:780,viewBox:{minX:-2.45,minY:-.48,maxX:2.45,maxY:3.6},title:'波动光学 · 装置与中心截面光强',primitives:printed};
  },
  renderCanvas: (ctx,state,p,viewport,layers)=>{
    const m=createWorldMapper(viewport),profile=makeOpticsProfile(p),labels:CanvasLabel[]=[];
    const projector=viewport.theme==='projector',ink=projector?'#1e293b':'#cbd5e1',accent=projector?'#075985':'#67e8f9';
    const line=(x1:number,y1:number,x2:number,y2:number,color:string,width=1)=>{
      const a=m.toScreen(x1,y1),b=m.toScreen(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    };
    // Opt in only from the real Newton fullscreen shell. Other optics,
    // Story, studio and standalone canvases still use the original labels.
    const newton=p.mode==='newtons-rings'
      ? (viewport as Viewport & { o01NewtonClassroom?: { fontPx: number; obstacles: readonly LabelObstacle[]; tightStoryRail?: boolean; stockStoryAxes?: boolean } }).o01NewtonClassroom
      : undefined;
    const flatContactPresentation=isFlatWedgeContact(p)
      ? viewport as Viewport & { o01FlatContactChrome?: FlatContactChrome; o01FlatContactWideFont?:number; o01FlatContactStoryRail?:boolean }
      : undefined;
    const flatContactChrome=flatContactPresentation?.o01FlatContactChrome;
    const flatContactWideFont=flatContactPresentation?.o01FlatContactWideFont;
    const positiveWedgeTeaching=p.mode==='thin-film-wedge'&&p.wedgeAngleDeg===.012&&p.refractiveIndexN2===1&&
      p.wavelengthNm>=500&&p.wavelengthNm<=650;
    const compactPositiveWedge=positiveWedgeTeaching&&viewport.width<=850;
    let flatApparatusTop=Infinity,flatPatternTop=Infinity,positiveWedgeTop=Infinity;
    const compactStoryInk:{x:number;y:number;text:string}[]=[];
    const pinCompact=(x:number,y:number,text:string)=>{
      ctx.save();ctx.font=labelFont+'px sans-serif';const width=ctx.measureText(text).width;ctx.restore();
      obstacles.push({x,y,width:width+6,height:labelH+2});
      compactStoryInk.push({x,y,text});
    };
    const gratingLesson=usesClassroomGratingLabels(p);
    const labelFont=newton?.fontPx??flatContactWideFont??
      (gratingLesson?gratingTeachingLabelFont(viewport.width,viewport.height):12);
    const labelH=Math.ceil(labelFont)+3;
    const obstacles: LabelObstacle[]=newton?[...newton.obstacles]:[];
    const labelPixel=(id:string,x:number,y:number,text:string,color=ink,explicitHeight=false)=>{
      labels.push({id,x,y,text,color,font:labelFont+'px sans-serif',...(explicitHeight||newton||flatContactWideFont||gratingLesson||positiveWedgeTeaching?{height:labelH}:{})});
    };
    const label=(id:string,x:number,y:number,text:string,color=ink)=>{const q=m.toScreen(x,y);labelPixel(id,q.x,q.y,text,color);};
    const exclude=(x0:number,y0:number,x1:number,y1:number,padX=2,padY=2,force=false)=>{
      if(!newton&&!force)return;
      const a=m.toScreen(x0,y0),b=m.toScreen(x1,y1);
      obstacles.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(b.x-a.x)+2*padX,height:Math.abs(b.y-a.y)+2*padY});
    };
    ctx.save();
    if(layers.has('apparatus')){
      const apparatus=makeOpticsApparatus(p);
      if(p.mode==='newtons-rings')exclude(-2.18,.66,-.12,1.45,2,2,true);
      // Use the actual shared apparatus geometry, not the host title's x/y.
      const gratingDimensions=gratingLesson?apparatus.primitives.find(v=>v.kind==='text'&&v.text.startsWith('N = ')):undefined;
      const gratingBarTop=gratingLesson?apparatus.primitives.reduce((top,v)=>v.kind==='rect'?Math.min(top,m.toY(v.y+v.height)):top,Infinity):Infinity;
      for(let i=0;i<apparatus.primitives.length;i++){
        const v=apparatus.primitives[i]!;
        if(v.kind==='line'){
          ctx.setLineDash(v.dashed?[3,3]:[]);line(v.x1,v.y1,v.x2,v.y2,ink,1.4);ctx.setLineDash([]);
        }else if(v.kind==='polyline'){
          const outlineWidth=1.7;
          ctx.beginPath();v.points.forEach((q,j)=>{
            const a=m.toScreen(q.x,q.y);
            if(j===0)ctx.moveTo(a.x,a.y);else ctx.lineTo(a.x,a.y);
            if(flatContactChrome)flatApparatusTop=Math.min(flatApparatusTop,a.y-outlineWidth/2);
            if(compactPositiveWedge)positiveWedgeTop=Math.min(positiveWedgeTop,a.y-outlineWidth/2);
          });
          ctx.strokeStyle=accent;ctx.lineWidth=outlineWidth;ctx.stroke();
        }else if(v.kind==='text'){
          const id=flatContactChrome&&v.text===flatContactTitle ? flatContactCaptionIds.contact :
            flatContactChrome&&v.text.startsWith('α=') ? flatContactCaptionIds.angle : 'apparatus-'+i;
          if(gratingLesson&&v.text===GRATING_APERTURE_HEADING&&gratingDimensions?.kind==='text'&&Number.isFinite(gratingBarTop))
            labelPixel(id,m.toX(v.x),gratingApertureHeadingY(m.toY(v.y),m.toY(gratingDimensions.y),gratingBarTop,labelH),v.text);
          else if(compactPositiveWedge&&v.text==='劈尖剖面 · 厚度夸大'&&Number.isFinite(positiveWedgeTop))
            labelPixel(id,m.toX(v.x),gratingApertureHeadingY(m.toY(v.y),m.toY(1.52),positiveWedgeTop,labelH),v.text);
          else label(id,v.x,v.y,v.text);
        }else if(v.kind==='rect'){
          const a=m.toScreen(v.x,v.y+v.height),b=m.toScreen(v.x+v.width,v.y);
          ctx.fillStyle=projector?'#64748b':'#94a3b8';ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
        }
      }
    }
    const isRing=p.mode==='newtons-rings',withApparatus=layers.has('apparatus'),center=withApparatus?1.13:0;
    const x0=isRing?center-.81:withApparatus?.14:-2,x1=isRing?center+.81:2.17,y0=isRing?.29:.42,y1=isRing?1.91:1.50;
    const a=m.toScreen(x0,y1),b=m.toScreen(x1,y0);
    const pattern=layers.has('fringes')?makePattern(p,state.rgbHex,(b.x-a.x)*viewport.dpr,(b.y-a.y)*viewport.dpr):undefined;
    if(pattern){
      ctx.drawImage(pattern,a.x,a.y,b.x-a.x,b.y-a.y);
      ctx.strokeStyle=projector?'#64748b':'#475569';ctx.lineWidth=1;ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
      if(flatContactChrome)flatPatternTop=a.y-.5;
      if(isRing){
        const span=profile.max-profile.min,filtered=newtonDisplayNeedsFilter(p,profile.max,span/pattern.width,span/pattern.height);
        const caption=(filtered?'r≤':'视场半径 ')+profile.max.toFixed(1)+' mm · '+(p.halfWaveLoss?'中心暗':'中心亮')+(filtered?' · 显示滤波':'');
        if(newton){
          exclude(x0,y0,x1,y1);
          labelPixel('ring-ruler',m.toX(center),a.y-labelH/2-4,caption);
        }else label('ring-ruler',center,2.04,caption);
      }
      else if(p.mode==='thin-film-wedge'){label('thin-end',x0+.14,1.64,'x=0');label('thick-end',x1-.15,1.64,'20 mm');
        if(compactPositiveWedge)labelPixel('wedge-pattern',m.toX(center),gratingPatternHeadingY(a.y,labelH),'等厚干涉俯视图');
        else label('wedge-pattern',center,1.83,'等厚干涉俯视图');}
      else if(gratingLesson)labelPixel('angle-domain',m.toX(center),gratingPatternHeadingY(a.y,labelH),GRATING_SCREEN_HEADING);
      else {label('angle-domain',center,1.83,'远场图样 · sin θ');label('angle-note',center,1.65,'非屏上距离');}
    }
    if(!profile.points.length)label('invalid',center,.84,'无有效几何 · 不生成光强',projector?'#991b1b':'#fca5a5');
    if(layers.has('intensityCurve')&&profile.points.length){
      const baseline=-.77,height=.76;
      line(-2,baseline,2,baseline,ink);line(-2,baseline,-2,baseline+height,ink);
      line(-2,baseline+height,2,baseline+height,projector?'#cbd5e1':'#334155');
      const denseProfileAxis=isRing&&p.lensRadiusR===.5&&p.refractiveIndexN2===1.8&&p.wavelengthNm>=400&&p.wavelengthNm<=450;
      const useFittedScaleColumn=newton||isRing||denseProfileAxis||positiveWedgeTeaching||isFlatWedgeContact(p)||gratingLesson||p.mode==='thin-film-wedge'||p.mode==='single-slit-grating';
      if(useFittedScaleColumn){
        // The independent 0/1 intensity column can collide with the first
        // horizontal tick. Move only that column left; keep both axes' anchors.
        ctx.save();ctx.font=labelFont+'px sans-serif';
        const scaleWidth=Math.max(ctx.measureText('0').width,ctx.measureText('1').width);
        const leftTickWidth=ctx.measureText(profile.ticks[0]?.label??'').width;
        ctx.restore();
        // The resolver adds 12 CSS px to each measured label's total width.
        const separation=(scaleWidth+leftTickWidth)/2+12+3;
        const legacyScaleX=m.toX(-2.13);
        const fittedScaleX=Math.min(legacyScaleX,m.toX(-2)-separation);
        const firstTickY=m.toY(baseline-.11);
        const contactColumnNeedsShift=isFlatWedgeContact(p)&&Math.abs(firstTickY-m.toY(baseline))<22;
        const nonContactGutter=!isFlatWedgeContact(p);
        // With an extreme manual pan there may be no room for a left gutter.
        // Don't relocate the zero-contact column into the edge clamp there.
        const scaleX=newton || isRing || denseProfileAxis || gratingLesson || nonContactGutter || contactColumnNeedsShift
          ? fittedScaleX-(scaleWidth+12)/2>=8 ? fittedScaleX : legacyScaleX
          : legacyScaleX;
        labelPixel('i1',scaleX,m.toY(baseline+height),'1',ink,!isFlatWedgeContact(p));
        labelPixel('i0',scaleX,m.toY(baseline),'0',ink,!isFlatWedgeContact(p));
      }else{
        label('i1',-2.13,baseline+height,'1');label('i0',-2.13,baseline,'0');
      }
      const columns=Math.max(40,Math.min(4096,Math.floor(m.len(4)))),bins=binOpticsProfile(profile.points,columns);
      const span=profile.max-profile.min,dx=span/columns;
      const ringFiltered=isRing&&newtonDisplayNeedsFilter(p,profile.max,dx,0);
      const averaged=ringFiltered||(profile.points.length>columns*4&&bins.some(v=>v.max-v.min>.75));
      if(averaged){
        ctx.globalAlpha=.24;
        for(const v of bins)line(-2+4*v.u,baseline+height*v.min,-2+4*v.u,baseline+height*v.max,accent,1);
        ctx.globalAlpha=1;
      }
      ctx.beginPath();
      const display=averaged?bins.map(v=>({u:v.u,intensity:ringFiltered?filterNewtonDisplayMean(p,v.mean,profile.min+span*v.u,0,dx,0):v.mean})):profile.points;
      for(let i=0;i<display.length;i++){const v=display[i]!;const q=m.toScreen(-2+4*v.u,baseline+height*v.intensity);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);}
      ctx.strokeStyle=accent;ctx.lineWidth=1.6;ctx.stroke();
      const meaning=ringFiltered?'I/I₀ · 显示滤波 / 浅色物理极值':averaged?'I/I₀ · 像素均值 / 浅色极值':'I/I₀ · 中心截面';
      if(newton||isRing||gratingLesson){
        if(newton||isRing)exclude(-2,baseline,2,baseline+height,2,2,true);
        if(newton?.tightStoryRail&&(ringFiltered||averaged)){
          const x=Math.max(57,Math.min(66,m.toX(-2)-42)),y=m.toY(baseline-.11)+20;
          pinCompact(x,y,ringFiltered?'I/I₀ · 显示滤波':'I/I₀ · 像素均值');
          pinCompact(x,y+16,'浅色为物理极值');
        }else labelPixel('profile-meaning',m.toX(-1.22),m.toY(baseline+height)-labelH/2-4,meaning,ink,true);
      }else label('profile-meaning',-1.22,.22,meaning);
      ctx.setLineDash([3,3]);for(const mark of profile.marks)line(-2+4*mark.u,baseline,-2+4*mark.u,baseline+height,projector?'#b45309':'#fbbf24');ctx.setLineDash([]);
      for(let i=0;i<profile.ticks.length;i++){
        const tick=profile.ticks[i]!;const x=-2+4*tick.u;line(x,baseline,x,baseline-.035,ink);
        if(newton?.stockStoryAxes)pinCompact(m.toX(x),m.toY(baseline-.11),tick.label);
        else labelPixel('tick-'+i,m.toX(x),m.toY(baseline-.11),tick.label,ink,!isFlatWedgeContact(p));
      }
      if(newton){
        const tickY=m.toY(baseline-.11),railY=m.toY(-1.28);
        if(newton.tightStoryRail&&railY-tickY>=34){
          // Place the unit caption in the measured lane between normalized
          // ticks and the rail; the larger drag-hit obstacle is not visible ink.
          const y=tickY+(railY-tickY)*.57,x=Math.max(m.toX(1.6)+95,viewport.width-61);
          pinCompact(x<=viewport.width-49?x:m.toX(0),y,profile.axis);
        }else labelPixel('axis',m.toX(0),Math.min(m.toY(-1.06),railY-15-labelH/2-3),profile.axis,ink,true);
        if(pattern)labelPixel('readout',m.toX(.85),b.y+labelH/2+4,opticsReadout(state,p),accent,true);
        else label('readout',.85,.22,opticsReadout(state,p),accent);
      }else{
        const tickY=m.toY(baseline-.11),railY=m.toY(-1.28);
        const safeAxisY=gratingAxisTitleY(m.toY(-1.06),tickY,railY,labelH);
        const fallbackMidY=(tickY+labelH*0.5+railY-1)/2;
        const axisY=safeAxisY+labelH*0.5>railY-3&&tickY+labelH*0.5<railY-3?fallbackMidY:safeAxisY;
        if(compactPositiveWedge){
          pinCompact(m.toX(0),tickY+(railY-tickY)*.48,profile.axis);
        }else labelPixel('axis',m.toX(0),axisY,profile.axis,ink,true);
        label('readout',.85,.22,opticsReadout(state,p),accent);
      }
    }
    line(-1.6,-1.28,1.6,-1.28,projector?'#92400e':'#fbbf24',2);
    const wavelength='波长 λ='+p.wavelengthNm+' nm',waveInk=projector?'#92400e':'#fbbf24';
    // Keep the profile axis and rail caption away from the wavelength handle's hover lane.
    exclude(-1.6,-1.28,1.6,-1.28,15,newton?15:6,true);
    labelPixel('wavelength-control-rail',m.toX(0),Math.max(m.toY(-1.47),m.toY(-1.28)+(newton?15:6)+labelH/2+4),wavelength,waveInk,true);
    const fitted=flatContactChrome&&drawFlatContactCaptions(ctx,labels,viewport,flatContactChrome,
      flatApparatusTop,flatPatternTop,obstacles,m.toY(-1.28));
    const storyRail=flatContactPresentation?.o01FlatContactStoryRail&&
      drawFlatContactStoryRail(ctx,labels,viewport,obstacles,m.toY(-1.28),m.toX(-1.6),m.toX(1.6));
    if(!fitted&&!storyRail)resolveAndDrawLabels(ctx,labels,viewport.width,viewport.height,obstacles);
    if(compactStoryInk.length){
      ctx.save();ctx.fillStyle=ink;ctx.font=labelFont+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      for(const item of compactStoryInk)ctx.fillText(item.text,item.x,item.y);ctx.restore();
    }
    ctx.restore();
  },
  formatFormulas: (state,p)=>{
    const m=state.metrics,phase=p.halfWaveLoss?'\\pi':'0';
    if(isFlatWedgeContact(p)&&state.centerIntensity!==undefined&&Number.isFinite(state.centerIntensity)){
      return [{id:'wave-optics-eq',label:'理想平行接触 · 相移决定均匀亮暗',
        latex:'h(x)\\equiv0,\\quad I/I_0=\\cos^2(\\delta/2)',
        substitutedLatex:'\\begin{gathered}\\alpha=0,\\quad\\delta='+phase+',\\quad I/I_0='+state.centerIntensity.toFixed(2)+
          '\\\\\\text{无有限条纹间距}\\end{gathered}'}];
    }
    if(p.mode==='thin-film-wedge')return [{id:'wave-optics-eq',label:'近法线、等幅双束反射 · 远离缺陷的条纹间距',latex:'I/I_0=\\cos^2(2\\pi nh/\\lambda+\\delta/2)',substitutedLatex:m.wedgeSpacingMm===undefined?'\\alpha=0,\\quad \\Delta x\\text{ undefined}':'\\Delta x='+m.wedgeSpacingMm.toFixed(4)+'\\,\\mathrm{mm},\\quad \\delta='+phase}];
    if(p.mode==='newtons-rings')return [{id:'wave-optics-eq',label:'球面精确弓高 · 近法线双束反射',latex:'\\begin{gathered}r_1=\\sqrt{2Rh_1-h_1^2}\\\\h_1=\\frac{\\lambda}{'+(p.halfWaveLoss?'2':'4')+'n}\\end{gathered}',substitutedLatex:m.newtonR1Mm===undefined?'r_1\\text{ undefined}':'r_1='+m.newtonR1Mm.toFixed(5)+'\\,\\mathrm{mm},\\quad \\delta='+phase}];
    return [{id:'wave-optics-eq',label:!m.gratingValid?'几何无效：d<a，不求光强':p.slitCountN===1?'单缝 · 无光栅级次':'夫琅禾费远场 · 缺级为两整数条件重合',latex:p.slitCountN===1?'I/I_0=(\\sin\\beta/\\beta)^2':'\\begin{aligned}I/I_0&=(\\sin\\beta/\\beta)^2\\\\&\\quad\\times(\\sin N\\gamma/(N\\sin\\gamma))^2\\end{aligned}',substitutedLatex:!m.gratingValid?'d<a':p.slitCountN===1?'N=1':('d/a='+m.missingOrder!.toFixed(3)+',\\quad k_{\\max}='+m.gratingMaxOrder)}];
  }
}), { liveFormulas });
export default opticsWaveInterferencePlugin;
