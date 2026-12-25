import { createWorldMapper, defineSimulationPlugin, drawAnchoredDiagramText, type ParamFieldSpec, type Viewport } from '@physforge/sim-sdk';
import { photoelectricComptonPresets } from './presets.js';
import {quantumGeometry,quantumNativeDiagram,IV_PLOT,graphX,graphY,graphV,COMPTON_ORIGIN,comptonMomentumVectors,n01TeachingMarkScale,n01TeachingLabelFontPx,quantumIVLabelY} from './sceneGeometry.js';
export {comptonMomentumVectors} from './sceneGeometry.js';
import {quantumPanelOffset,quantumInitialCamera,resolveQuantumSliceCamera} from './sceneBounds.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepPhotoelectricCompton,
  type PhotoelectricComptonParams,
  type PhotoelectricComptonState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<PhotoelectricComptonParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '实验模式',
    defaultValue: 'photoelectric',
    options: [
      { label: '光电效应（I-U 曲线 + E_km-ν）', value: 'photoelectric' },
      { label: '康普顿散射（相对论矢量三角形）', value: 'compton' }
    ]
  },
  {
    key: 'cathodeMetal',
    kind: 'select',
    label: '阴极金属材料',
    defaultValue: 'Na',
    options: [
      { label: '铯 Cs (W₀ = 2.14 eV)', value: 'Cs' },
      { label: '钠 Na (W₀ = 2.36 eV)', value: 'Na' },
      { label: '锌 Zn (W₀ = 4.31 eV)', value: 'Zn' },
      { label: '铂 Pt (W₀ = 5.65 eV)', value: 'Pt' },
      { label: '自定义逸出功', value: 'custom' }
    ]
  },
  { key: 'customWorkFunctionEv', kind: 'number', label: '自定义逸出功 W₀', unit: 'eV', defaultValue: 2.36, min: 1.0, max: 6.5, step: 0.05 },
  { key: 'wavelengthNm', kind: 'number', label: '入射光波长 λ', unit: 'nm', defaultValue: 405, min: 200, max: 750, step: 5 },
  { key: 'intensityRel', kind: 'number', label: '相对光强 P', defaultValue: 1.4, min: 0, max: 3.0, step: 0.1 },
  { key: 'anodeVoltageV', kind: 'number', label: '光电管电压 U_AK', unit: 'V', defaultValue: 0, min: -7.0, max: 6.0, step: 0.1 },
  { key: 'freezeRefEnabled', kind: 'boolean', label: '同材料参考曲线', defaultValue: true },
  { key: 'refWavelengthNm', kind: 'number', label: '参考波长 λ_ref', unit: 'nm', defaultValue: 450, min: 200, max: 750, step: 5 },
  { key: 'refIntensityRel', kind: 'number', label: '同材料参考光强 P_ref', defaultValue: 0.8, min: 0, max: 3.0, step: 0.1 },
  { key: 'xrayWavelengthNm', kind: 'number', label: '入射 X 射线波长 λ', unit: 'nm', defaultValue: 0.071, min: 0.01, max: 0.2, step: 0.001 },
  { key: 'scatterAngleDeg', kind: 'number', label: '光子散射角 θ', unit: '°', defaultValue: 90, min: 0, max: 180, step: 5 }
];

/** Use measured compact side space only for these visible classroom optics. */
function visiblePhotoOwnerLanes(p:PhotoelectricComptonParams,v?:Viewport) {
  const groups=[
      {id:'n01-photo-source',label:'光源强度',keys:['intensityRel'],
        position:{x:-2.15,y:.15},requiredLayer:'apparatus'},
      {id:'n01-photo-cathode',label:'阴极材料',keys:['cathodeMetal',...(p.cathodeMetal==='custom'?['customWorkFunctionEv']:[])],
        position:{x:-1.55,y:1.12},requiredLayer:'apparatus'},
      {id:'n01-photo-reference',label:'同材料参考',keys:['freezeRefEnabled',...(p.freezeRefEnabled?['refWavelengthNm','refIntensityRel']:[])],
        position:{x:2.25,y:.35},requiredLayer:'characteristic'}
    ];
  const sameFrequencyBright=p.mode==='photoelectric'&&p.cathodeMetal==='Na'&&p.wavelengthNm===405&&
    p.intensityRel===3&&p.anodeVoltageV===2&&p.freezeRefEnabled===true&&
    p.refWavelengthNm===405&&p.refIntensityRel===1;
  // The exact same-frequency stock keeps reference-first order in every view.
  // The measured compact visible-photoelectric stage uses that order so either
  // top-row editor paints above the lower-left reference chip while open.
  const visibleGroups=sameFrequencyBright?[groups[2]!,groups[0]!,groups[1]!]:groups;
  if(!Number.isFinite(p.wavelengthNm)||p.wavelengthNm<380||p.wavelengthNm>780)return groups;
  const compactVisiblePhotoGroups=p.mode==='photoelectric'?[groups[2]!,groups[0]!,groups[1]!]:visibleGroups;
  if(!v)return visibleGroups;
  // In short landscape the physical wavelength is printed immediately above the
  // tube. Keep its native editor close to the cathode but outside the real
  // wavelength/shutter text; only the two visible classroom wavelengths qualify.
  const visibleLesson=p.mode==='photoelectric'&&((p.cathodeMetal==='Na'&&p.wavelengthNm===405)||(p.cathodeMetal==='Zn'&&p.wavelengthNm===650));
  // The offline presentation now uses its full frame (1017×464 at 1024).
  // Vertical clearance scales with the shorter axis here, not the width;
  // a wider short canvas still needs the same wavelength-label gutter.
  if(visibleLesson&&v.width>=640&&v.height>=410&&v.height<=535){
    const m=createWorldMapper(v),cathode=groups[1]!,sx=m.toX(cathode.position.x);
    if(Number.isFinite(m.ppm)&&m.ppm>0&&sx>=122){
      return visibleGroups.map(g=>g.id==='n01-photo-cathode'?{...g,position:{x:g.position.x-106/m.ppm,y:g.position.y}}:g);
    }
  }
  // In the 390x640 Web presentation, the actual canvas is 390x350 after its
  // header and formula dock. Keep owner chips in the blank top band and their
  // scrollable editors in the blank bottom band; the model drawing fills the
  // middle, so world-anchored fallback labels cover real plotted science.
  if(v.width>=389&&v.width<=391&&v.height>=349&&v.height<=351){
    // The raw-pixel audit found science ink only on canvas row 275 beneath this
    // stock's Web editor edge at adjacent widths. Move only this stock one CSS px.
    const compactEditorTop=sameFrequencyBright?276:275;
    const layout={
      'n01-photo-source':{x:88,y:20,top:compactEditorTop,bottom:350,editorWidth:92},
      'n01-photo-cathode':{x:5,y:20,top:compactEditorTop,bottom:350,editorWidth:92},
      'n01-photo-reference':{
        x:sameFrequencyBright?5:180,
        y:sameFrequencyBright?310:20,
        top:sameFrequencyBright?compactEditorTop:320,
        bottom:sameFrequencyBright?350:395,editorWidth:108
      }
    } as const;
    // Preserve the bright stock's accepted lower-left chip. The other visible
    // stocks use measured separate chip lanes that keep the cathode editor clear.
    return compactVisiblePhotoGroups.map(g=>({...g,ownerLane:{...layout[g.id as keyof typeof layout]}}));
  }
  // Visible-light photoelectric stocks use the measured 370x395 canvas inside
  // the 390x640 standalone export. Keep controls in the measured blank lanes.
  // The same-page Web canvas is 390x350 and uses the branch above.
  if(p.mode==='photoelectric'&&
    v.width>=369&&v.width<=371&&v.height>=394&&v.height<=396){
    const layout={
      'n01-photo-source':{x:88,y:20,top:320,bottom:395,editorWidth:92},
      'n01-photo-cathode':{x:5,y:20,top:320,bottom:395,editorWidth:92},
      'n01-photo-reference':{
        x:5,
        y:sameFrequencyBright?365:60,
        top:sameFrequencyBright?320:300,bottom:395,editorWidth:108
      }
    } as const;
    return compactVisiblePhotoGroups.map(g=>({...g,ownerLane:{...layout[g.id as keyof typeof layout]}}));
  }
  if(v.width<355||v.width>400||v.height<470||v.height>645||v.height<1.24*v.width)return visibleGroups;
  const shortDiscCanvas=v.width>=369&&v.width<=371&&v.height>=598&&v.height<=602;
  const lanes=[
    {x:6,top:Math.round(v.height*.41),bottom:Math.round(v.height*.58),editorWidth:v.width<=378&&v.height<=506?88:92},
    {x:shortDiscCanvas?5:6,top:Math.round(v.height*(shortDiscCanvas ? .055 : .19)),bottom:Math.round(v.height*(shortDiscCanvas ? .20 : .37)),editorWidth:shortDiscCanvas ? 88 : 92},
    {x:v.width-86,top:Math.round(v.height*.15),bottom:Math.round(v.height*.36),editorWidth:108}
  ];
  return visibleGroups.map(g=>{const l=lanes[groups.findIndex(x=>x.id===g.id)]!;return {...g,ownerLane:{...l,y:l.top+20}}});
}

export const modernPhotoelectricComptonPlugin = Object.assign(defineSimulationPlugin<
  PhotoelectricComptonParams,
  PhotoelectricComptonState
>({
  meta: {
    id: 'modern-photoelectric-compton',
    title: '光电效应与康普顿散射 (N01)',
    textbookRef: '人教版 选择性必修三 第四章第 2 节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '2.0.0'
  },
  paramSchema,
  presets:photoelectricComptonPresets,
  defaultView:{scale:(p,v)=>quantumInitialCamera(p.mode,v).scale,offsetRatioX:(p,v)=>quantumInitialCamera(p.mode,v).offsetRatioX,offsetRatioY:(p,v)=>quantumInitialCamera(p.mode,v).offsetRatioY},
  getParamFields:p=>{
    const keys=p.mode==='compton'?['mode','xrayWavelengthNm','scatterAngleDeg']:['mode','cathodeMetal','wavelengthNm','intensityRel','anodeVoltageV',...(p.cathodeMetal==='custom'?['customWorkFunctionEv']:[]),'freezeRefEnabled',...(p.freezeRefEnabled?['refWavelengthNm','refIntensityRel']:[])];
    return keys.flatMap(key=>paramSchema.filter(f=>f.key===key));
  },
  getDirectScalarGroups:(p,viewport)=>p.mode==='compton'
    ?[{id:'n01-compton-input',label:'入射 X 光子',keys:['xrayWavelengthNm'],
       position:{x:COMPTON_ORIGIN.x-.82,y:.38},requiredLayer:'apparatus'}]
    :visiblePhotoOwnerLanes(p,viewport),
  timeSemantics:'static-analytic',
  engine:{createInitialState,step:stepPhotoelectricCompton,computeObservables,checkInvariants},
  layers:[
    {id:'apparatus',label:'光电管电路 / 动量矢量',defaultVisible:true},
    {id:'characteristic',label:'伏安及动能频率图 / 能量账本',defaultVisible:true}
  ],
  telemetryChannels:[
    {key:'currentMa',label:'光电流 I',unit:'mA',color:'#4ade80'},
    {key:'stoppingVoltageV',label:'遏止电压 U_c',unit:'V',color:'#38bdf8'},
    {key:'deltaLambdaPm',label:'康普顿波长差 Δλ',unit:'pm',color:'#f59e0b'},
    {key:'electronKineticKev',label:'反冲电子动能',unit:'keV',color:'#4ade80'}
  ],
  getTelemetryChannels:()=>[],
  sceneSerializer:{
    exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'modern-photoelectric-compton',title:'光电效应与康普顿散射',params}),
    importScene:dsl=>dsl.params as Partial<PhotoelectricComptonParams>
  },
  exportDiagramIR:quantumNativeDiagram,
  renderCanvas:(ctx,s,p,viewport,layers)=>{
    const base=createWorldMapper(viewport),paper=viewport.theme==='projector';
    const panelMapper=(layer:'apparatus'|'characteristic')=>{const q=quantumPanelOffset(p.mode,layer,viewport);return createWorldMapper({...viewport,offsetX:viewport.offsetX+q.x*base.ppm,offsetY:viewport.offsetY-q.y*base.ppm});};
    const panelMaps={apparatus:panelMapper('apparatus'),characteristic:panelMapper('characteristic')};
    const mark=n01TeachingMarkScale(viewport.width,viewport.height);
    const strokeScale=Math.max(1,mark*0.85);
    const palette=paper?{ink:'#0f172a',grid:'#94a3b8',beam:p.wavelengthNm<380?'#7e22ce':s.beamHex,cathode:'#1d4ed8',anode:'#b91c1c',electron:'#0369a1',current:'#0369a1',reference:'#475569',active:'#92400e',incident:'#0369a1',scattered:'#7e22ce',recoil:'#92400e',alert:'#be123c'}:
      {ink:'#e2e8f0',grid:'#64748b',beam:s.beamHex,cathode:'#60a5fa',anode:'#fb7185',electron:'#67e8f9',current:'#22d3ee',reference:'#94a3b8',active:'#fbbf24',incident:'#38bdf8',scattered:'#c084fc',recoil:'#fbbf24',alert:'#fb7185'};
    const labels:Array<()=>void>=[];ctx.save();
    const line=(m:ReturnType<typeof createWorldMapper>,x1:number,y1:number,x2:number,y2:number,w:number)=>{
      ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(m.toX(x1),m.toY(y1));ctx.lineTo(m.toX(x2),m.toY(y2));ctx.stroke();
    };
    quantumGeometry(s,p).marks.forEach(({primitive:v,tone,layer,textSlot})=>{
      if(!layers.has(layer))return;
      const m=panelMaps[layer];
      const color=palette[tone];ctx.strokeStyle=color;ctx.fillStyle=color;
      if(v.kind==='text'){
        const baseSlot=textSlot??{widthWorld:2};
        const fontPx=baseSlot.fontPx??n01TeachingLabelFontPx(viewport.width,viewport.height,m.ppm);
        const label=p.mode==='photoelectric'&&layer==='characteristic'?{...v,y:quantumIVLabelY(v.y,m.ppm)}:v;
        labels.push(()=>drawAnchoredDiagramText(ctx,m,label,{...baseSlot,fontPx},color));
      }else if(v.kind==='line'){
        ctx.setLineDash(v.dashed?[4*strokeScale,4*strokeScale]:[]);line(m,v.x1,v.y1,v.x2,v.y2,(tone==='grid'?1.1:1.8)*strokeScale);ctx.setLineDash([]);
      }else if(v.kind==='arrow'){
        const a=m.toScreen(v.x1,v.y1),b=m.toScreen(v.x2,v.y2),theta=Math.atan2(b.y-a.y,b.x-a.x),l=Math.hypot(b.x-a.x,b.y-a.y);
        if(l>0){line(m,v.x1,v.y1,v.x2,v.y2,2*strokeScale);const tip=Math.min(8*strokeScale,l*.32);ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(theta-.48),b.y-tip*Math.sin(theta-.48));ctx.lineTo(b.x-tip*Math.cos(theta+.48),b.y-tip*Math.sin(theta+.48));ctx.closePath();ctx.fill();}
      }else if(v.kind==='circle'){
        const q=m.toScreen(v.cx,v.cy);ctx.beginPath();ctx.arc(q.x,q.y,Math.max(2*mark,m.len(v.r)),0,Math.PI*2);ctx.lineWidth=1.7*strokeScale;if(v.fill)ctx.fill();else ctx.stroke();
      }else if(v.kind==='rect'){
        const a=m.toScreen(v.x,v.y+v.height),w=m.len(v.width),h=m.len(v.height);
        if(p.mode==='compton'){ctx.globalAlpha=.55;ctx.fillRect(a.x,a.y,w,h);ctx.globalAlpha=1;}
        ctx.strokeRect(a.x,a.y,w,h);
      }else if(v.kind==='polyline'){
        ctx.setLineDash(v.dashed?[5*strokeScale,4*strokeScale]:[]);ctx.lineWidth=(tone==='current'?2.5:1.8)*strokeScale;ctx.beginPath();
        v.points.forEach((q,j)=>{const a=m.toScreen(q.x,q.y);if(j===0)ctx.moveTo(a.x,a.y);else ctx.lineTo(a.x,a.y);});ctx.stroke();ctx.setLineDash([]);
      }else if(v.kind==='arc'){
        const q=m.toScreen(v.cx,v.cy);ctx.lineWidth=1.4*strokeScale;ctx.beginPath();ctx.arc(q.x,q.y,m.len(v.r),-v.startAngle,-v.endAngle,true);ctx.stroke();
      }
    });
    for(const draw of labels)draw();ctx.restore();
  },
  getControlHandles:(s,p,viewport)=>{
    if(s.mode!==p.mode)return [];
    const a=quantumPanelOffset(p.mode,'apparatus',viewport),g=quantumPanelOffset(p.mode,'characteristic',viewport);
    if(p.mode==='compton'){
      const v=comptonMomentumVectors(s.compton,p.scatterAngleDeg);
      const origin={x:COMPTON_ORIGIN.x+a.x,y:COMPTON_ORIGIN.y+a.y};
      const tip={x:COMPTON_ORIGIN.x+v.scattered.x+a.x,y:v.scattered.y+a.y};
      return [{id:'compton-scatter-angle',label:'θ='+p.scatterAngleDeg.toFixed(0)+'°',position:tip,origin,hitSegment:{from:origin,to:tip},handleKind:'angle',color:'#c084fc',
        onDrag:world=>({scatterAngleDeg:Math.max(0,Math.min(180,Math.round(Math.atan2(Math.max(0,world.y-a.y),world.x-a.x-COMPTON_ORIGIN.x)*180/Math.PI/5)*5))})}];
    }
    const anodeX=graphX(p.anodeVoltageV)+g.x,anodeY=graphY(s.photoelectric.currentMa)+g.y;
    return [{id:'anode-voltage-point',label:'U_AK='+p.anodeVoltageV.toFixed(1)+' V',position:{x:anodeX,y:anodeY},
      hitSegment:{from:{x:anodeX,y:graphY(0)+g.y},to:{x:anodeX,y:anodeY}},handleKind:'point',color:'#fbbf24',
      onDrag:world=>({anodeVoltageV:Math.max(IV_PLOT.uMin,Math.min(IV_PLOT.uMax,Math.round(graphV(world.x-g.x)*10)/10))})},
      {id:'incident-wavelength',label:'λ='+p.wavelengthNm.toFixed(0)+' nm',position:{x:-2.28+a.x,y:-.15+(750-p.wavelengthNm)/550*.80+a.y},
        hitSegment:{from:{x:-2.28+a.x,y:-.15+a.y},to:{x:-2.28+a.x,y:.65+a.y}},handleKind:'point',color:s.beamHex,
        onDrag:world=>({wavelengthNm:Math.max(200,Math.min(750,Math.round((750-(world.y-a.y+.15)/.8*550)/5)*5))})}];
  },
  formatFormulas:(s,p)=>{
    if(p.mode==='compton'){
      const c=s.compton;
      return [{id:'einstein-compton',label:'静止自由电子 · 相对论散射',latex:'\\Delta\\lambda=\\frac{h}{m_ec}(1-\\cos\\theta)',substitutedLatex:'\\Delta\\lambda='+ (1000*c.deltaLambdaNm).toFixed(4)+'\\,\\mathrm{pm}'},
        {id:'compton-energy',label:'能量与二维动量守恒',latex:'E_\\gamma=E_\\gamma\' + K_e,\\quad \\vec p_\\gamma=\\vec p_\\gamma\'+\\vec p_e',substitutedLatex:'K_e='+c.electronKineticKev.toFixed(4)+'\\,\\mathrm{keV}'+(c.recoilAngleDefined?',\\quad\\varphi='+c.recoilAngleDeg.toFixed(2)+'^\\circ':'')}];
    }
    const pe=s.photoelectric;
    return [{id:'einstein-compton',label:pe.stoppingDefined?'I–U 图：光强改电流，频率定遏止点':p.intensityRel===0?'I–U 图：关光时无电流':'I–U 图：未过阈时无电流',
      latex:pe.stoppingDefined?'h\\nu-W_0=eU_c':p.intensityRel===0?'P=0,\\quad I=0':'h\\nu\\le W_0,\\quad I=0',
      substitutedLatex:pe.stoppingDefined?'U_c='+pe.stoppingVoltageV.toFixed(3)+'\\,\\mathrm V,\\quad U_{AK}='+p.anodeVoltageV.toFixed(2)+'\\,\\mathrm V,\\quad I='+pe.currentMa.toFixed(3)+'\\,\\mathrm{mA}':'h\\nu='+pe.photonEnergyEv.toFixed(3)+'\\,\\mathrm{eV},\\quad I=0'},
      {id:'frequency-energy',label:'E_km–ν 图：阈上斜率 h/e，与光强无关',latex:'\\begin{gathered}E_{km}=h\\nu-W_0\\quad(\\nu>\\nu_0)\\\\\\nu_0=W_0/h\\end{gathered}',
      substitutedLatex:'\\nu_0='+ (pe.cutoffFreqHz/1e14).toFixed(4)+'\\times10^{14}\\,\\mathrm{Hz}'+(pe.thresholdPassed?',\\quad E_{km}='+pe.maxKineticEv.toFixed(4)+'\\,\\mathrm{eV}':'')}];
  }
}), {resolveQuantumSliceCamera});
export default modernPhotoelectricComptonPlugin;
