import type { DiagramIR, DiagramPrimitive } from '@physforge/sim-sdk';
import type { ElectricalErrorParams, ElectricalErrorState } from './engine.js';

export type Role='ink'|'muted'|'reference'|'fit'|'measured'|'selected';
type TextSize='regular'|'scale'|'detail';
type Item={role:Role; primitive:DiagramPrimitive; textSize?:TextSize};
type Point={x:number;y:number};
const pt=(x:number,y:number):Point=>({x,y});
export const CALIPER_ZERO_X=-1.85, CALIPER_MM_WORLD=.034, CALIPER_RULER_Y=.76;
export const MICRO_ZERO_X=-1.85, MICRO_MM_WORLD=.082, MICRO_RULER_Y=-1.04;
export const caliperX=(mm:number)=>CALIPER_ZERO_X+mm*CALIPER_MM_WORLD;
export const microX=(mm:number)=>MICRO_ZERO_X+mm*MICRO_MM_WORLD;
export const RHEOSTAT_DIVIDER_X=-.25;
export const RHEOSTAT_DIVIDER_TOP=1.30;
export const RHEOSTAT_DIVIDER_BOTTOM=.32;
// The series-mode resistor element spans the existing top circuit run from L to R.
// Its active wiper-to-right-terminal segment therefore uses that same full world span.
export const RHEOSTAT_SERIES_TRACK_LEFT=-1.73;
export const RHEOSTAT_SERIES_TRACK_RIGHT=1.73;
export const EMF_AMMETER_FROM_X=-.53;
export const EMF_AMMETER_TO_X=.43;
export const EMF_VOLTMETER_ACROSS_SOURCE_X=-.82;
export const EMF_VOLTMETER_SERIES_X=.82;
const EMF_VOLTMETER_CENTER_Y=(RHEOSTAT_DIVIDER_TOP+RHEOSTAT_DIVIDER_BOTTOM)/2;
export const ELECTRICAL_DIRECT_ANCHORS={
  source:pt(-1.73,.81),
  halfBiasGalvanometer:pt(-.48,.81),
  emfAmmeter:pt((EMF_AMMETER_FROM_X+EMF_AMMETER_TO_X)/2,RHEOSTAT_DIVIDER_TOP),
  emfVoltmeterAcrossSource:pt(EMF_VOLTMETER_ACROSS_SOURCE_X,EMF_VOLTMETER_CENTER_Y),
  emfVoltmeterSeries:pt(EMF_VOLTMETER_SERIES_X,EMF_VOLTMETER_CENTER_Y),
  bulbDividerRheostat:pt(RHEOSTAT_DIVIDER_X,RHEOSTAT_DIVIDER_TOP+.32),
  bulbSeriesRheostat:pt(0,RHEOSTAT_DIVIDER_TOP+.32)
} as const;
export function rheostatSliderPosition(wiring:'voltage-divider'|'current-limit',fraction:number):Point{
  const f=Math.max(0,Math.min(1,Number.isFinite(fraction)?fraction:0));
  return wiring==='voltage-divider'
    ? pt(RHEOSTAT_DIVIDER_X,RHEOSTAT_DIVIDER_BOTTOM+f*(RHEOSTAT_DIVIDER_TOP-RHEOSTAT_DIVIDER_BOTTOM))
    : pt(RHEOSTAT_SERIES_TRACK_LEFT+f*(RHEOSTAT_SERIES_TRACK_RIGHT-RHEOSTAT_SERIES_TRACK_LEFT),RHEOSTAT_DIVIDER_TOP);
}
const fmt=(n:number,d=3)=>Number(n.toFixed(d)).toString();
const nice=(max:number)=>{const raw=Math.max(1e-9,max/5),p=10**Math.floor(Math.log10(raw)),v=raw/p;return (v<=1?1:v<=2?2:v<=5?5:10)*p;};
type Element=Extract<DiagramPrimitive,{kind:'circuitElement'}>['element'];

/** CSS-pixel dimensions of the actual Canvas print, never a change of physical coordinates. */
export interface ElectricalPlotInk {
  pixelsPerWorld:number;
  fontPx:number;
  strokeScale:number;
  textWidth:(label:string)=>number;
  screenX?:(worldX:number)=>number;
}
export function electricalItems(s:ElectricalErrorState,q:ElectricalErrorParams,viewportWidth?:number,plotInk?:ElectricalPlotInk):Item[]{
  const items:Item[]=[];
  const compact=viewportWidth!==undefined&&viewportWidth<=600;
  const add=(primitive:DiagramPrimitive,role:Role='ink')=>items.push({role,primitive});
  const line=(x1:number,y1:number,x2:number,y2:number,role:Role='ink',dashed=false,strokeWidth?:number)=>{if(Math.hypot(x2-x1,y2-y1)>1e-12)add({kind:'line',x1,y1,x2,y2,dashed,...(strokeWidth===undefined?{}:{strokeWidth})},role);};
  const text=(x:number,y:number,value:string,role:Role='ink',align:'start'|'middle'|'end'='middle',textSize:TextSize='regular')=>items.push({role,primitive:{kind:'text',x,y,text:value,align},textSize});
  const dot=(x:number,y:number,role:Role='selected',r=.022)=>add({kind:'circle',cx:x,cy:y,r,fill:true},role);
  const element=(e:Element,a:Point,b:Point)=>add({kind:'circuitElement',element:e,x1:a.x,y1:a.y,x2:b.x,y2:b.y});
  const rect=(x:number,y:number,width:number,height:number,role:Role='muted')=>add({kind:'rect',x,y,width,height},role);
  const T=RHEOSTAT_DIVIDER_TOP,B=RHEOSTAT_DIVIDER_BOTTOM,L=-1.73,R=1.73;
  function supply(E:number){
    // The first terminal of the shared SVG battery primitive is its long (+) plate.
    element('battery',pt(L,T),pt(L,B));text(L+.27,.83,'E='+fmt(E,2)+' V','ink','start');
    line(L,B,R,B);
  }
  const ink=q.mode==='emf-inner-outer'&&plotInk&&Number.isFinite(plotInk.pixelsPerWorld)&&plotInk.pixelsPerWorld>0&&Number.isFinite(plotInk.fontPx)&&plotInk.fontPx>0?plotInk:undefined;
  function axes(xMax:number,yMax:number,xLabel:string,yLabel:string){
    const l=-1.72,r=1.62,b=-1.40,t=-.20;
    const dx=nice(xMax),dy=nice(yMax),xm=Math.ceil(xMax/dx)*dx,ym=Math.ceil(yMax/dy)*dy;
    const map=(x:number,y:number)=>pt(l+x/xm*(r-l),b+y/ym*(t-b));
    add({kind:'arrow',x1:l,y1:b,x2:r+.11,y2:b});
    add({kind:'arrow',x1:l,y1:b,x2:l,y2:t+.10});
    const nx=Math.round(xm/dx),ny=Math.round(ym/dy);
    let tickY=b-.085,xTitleY=b-.17,legendY=-1.75,xStride=1,yStride=1;
    if(ink){
      const {pixelsPerWorld:ppm,fontPx:f,strokeScale:stroke,textWidth:w}=ink;
      const longest=(n:number,step:number)=>Math.max(...Array.from({length:n+1},(_,i)=>w(fmt(i*step))));
      // The arrow tip is fixed in CSS pixels, not a constant fraction of the world axis.
      const down=Math.max(.02*ppm,7*stroke*Math.sin(.45))+.625*stroke;
      tickY=b-(down+5+.60*f)/ppm;
      xTitleY=tickY-(f+5)/ppm;
      legendY=xTitleY-(f+8)/ppm;
      xStride=Math.max(1,Math.ceil((longest(nx,dx)+5)/((r-l)*ppm/nx)));
      yStride=Math.max(1,Math.ceil((f+3)/((t-b)*ppm/ny)));
      // The ordinate's unit lives to the left of its longest tick, not in the E/r readout band.
      text(r+.11,xTitleY,xLabel,'ink','end');
      const outsideX=l-(longest(ny,dy)+14)/ppm;
      if(ink.screenX&&ink.screenX(outsideX)-w(yLabel)<5){
        // The portrait Web canvas begins after the rail. Keep a complete ordinate
        // unit in the blank band between the actual plot and its numerical summary.
        text(l+11/ppm,t+.95*f/ppm,yLabel,'ink','start');
      }else text(outsideX,t-.45*f/ppm,yLabel,'ink','end');
    }else{
      // Only a short live bulb chart: move the unit to the right of
      // the last numeral; keep the trial dots, ticks and export IR fixed.
      const tight=viewportWidth!==undefined&&q.mode==='bulb-iv-curve'&&viewportWidth>=610&&viewportWidth<1150;
      text(r+.08,xTitleY,xLabel,'ink',tight?'start':'end');text(l,t+(compact?.08:.16),yLabel,'ink','start');
    }
    for(let i=0;i<=nx;i++){
      const p=map(i*dx,0);line(p.x,b-.02,p.x,b+.02);
      if(i===nx||i%xStride===0)text(p.x,tickY,fmt(i*dx),'muted');
    }
    for(let i=0;i<=ny;i++){
      const p=map(0,i*dy);line(l-.02,p.y,l+.02,p.y);
      if(i===ny||i%yStride===0)text(ink?l-6/ink.pixelsPerWorld:l-.06,p.y,fmt(i*dy),'muted','end');
    }
    return {map,xm,ym,legendY};
  }
  if(q.mode==='emf-inner-outer'){
    supply(q.emfVolts);
    const nT=EMF_VOLTMETER_ACROSS_SOURCE_X,a0=EMF_AMMETER_FROM_X,nL=EMF_AMMETER_TO_X;
    element('resistor',pt(L,T),pt(nT,T));text((L+nT)/2,T+.16,'r='+fmt(q.rInternalOhm)+' Ω');
    line(nT,T,a0,T);element('ammeter',pt(a0,T),pt(nL,T));text((a0+nL)/2,T+.16,'R_A='+fmt(q.rAmmeterOhm)+' Ω');
    line(nL,T,R,T);element('resistor',pt(R,T),pt(R,B));text(R-.15,.83,'R_L','ink','end');
    const vx=q.emfWiring==='voltmeter-across-source'?EMF_VOLTMETER_ACROSS_SOURCE_X:EMF_VOLTMETER_SERIES_X;
    element('voltmeter',pt(vx,T),pt(vx,B));text(vx+.15,.58,'R_V='+fmt(q.rVoltmeterOhm)+' Ω','ink','start');
    dot(vx,T,'ink');dot(vx,B,'ink');
    const e=s.emfSummary;
    text(0,compact?.14:.04,'真值 E='+fmt(q.emfVolts)+' V  r='+fmt(q.rInternalOhm)+' Ω    拟合 E='+fmt(e.eFittedV,4)+' V  r='+fmt(e.rFittedOhm,4)+' Ω','selected');
    const xmax=Math.max(.1,...e.uiCurve.map(p=>p.currentA))*1.1;
    const a=axes(xmax,Math.max(q.emfVolts,e.eFittedV),'I / A','U / V');
    const end=Math.min(a.xm,e.eFittedV/e.rFittedOhm);
    const refEnd=Math.min(a.xm,q.emfVolts/q.rInternalOhm);
    add({kind:'polyline',points:[a.map(0,q.emfVolts),a.map(refEnd,Math.max(0,q.emfVolts-q.rInternalOhm*refEnd))],dashed:true},'reference');
    add({kind:'polyline',points:[a.map(0,e.eFittedV),a.map(end,Math.max(0,e.eFittedV-e.rFittedOhm*end))]},'fit');
    for(const p of e.uiCurve){const d=a.map(p.currentA,p.voltageV);dot(d.x,d.y,'measured',.027);}
    if(ink){
      // Group each symbol with its own measured label; the ideal and fitted laws may be visually almost coincident.
      const legends=[['reference','理想参照'],['fit','模拟拟合'],['measured','MNA 测点']] as const;
      const ppm=ink.pixelsPerWorld,sample=Math.max(12,ink.fontPx),pad=4,gap=9;
      const entries=legends.map(([role,label])=>({role,label,width:sample+pad+ink.textWidth(label)}));
      let x=-(entries.reduce((s,e)=>s+e.width,0)+gap*(entries.length-1))/2;
      for(const {role,label,width} of entries){
        if(role==='measured')dot((x+sample/2)/ppm,a.legendY,role);
        else line(x/ppm,a.legendY,(x+sample)/ppm,a.legendY,role,role==='reference');
        text((x+sample+pad)/ppm,a.legendY,label,role,'start');
        x+=width+gap;
      }
    }else{
      line(-1.65,-1.75,-1.42,-1.75,'reference',true);text(-1.35,-1.75,'理想参照','reference','start');
      line(-.48,-1.75,-.25,-1.75,'fit');text(-.18,-1.75,'模拟拟合','fit','start');
      dot(.83,-1.75,'measured');text(.9,-1.75,'MNA 测点','measured','start');
    }
  }else if(q.mode==='bulb-iv-curve'){
    const f=s.bulbOperatingPoint.tap;
    supply(q.emfVolts);
    if(q.bulbWiring==='voltage-divider'){
      const slider=rheostatSliderPosition(q.bulbWiring,f);
      const x=RHEOSTAT_DIVIDER_X,y=slider.y,rt=(1-f)*q.rheostatMaxOhm,rb=f*q.rheostatMaxOhm;
      line(L,T,x,T);
      if(rt>0)element('resistor',pt(x,T),pt(x,y));else line(x,T,x,y);
      if(rb>0)element('resistor',pt(x,y),pt(x,B));else line(x,y,x,B);
      text(x-.13,1.10,'R上='+fmt(rt)+' Ω','ink','end');text(x-.13,.52,'R下='+fmt(rb)+' Ω','ink','end');
      // Keep the lamp symbol a fixed, nonzero size at the f=0 short-circuit
      // endpoint; route the slider lead above the symbol instead of through it.
      const lampTop=.20,lampBottom=-.04,leadX=R-.36;
      line(x,y,leadX,y);line(leadX,y,leadX,lampTop);line(leadX,lampTop,R,lampTop);
      element('lamp',pt(R,lampTop),pt(R,lampBottom));line(R,lampBottom,R,B);
      dot(x,y,'selected');dot(x,B,'ink');
      text(R-.15,.08,'L','ink','end');
    }else{
      const rs=(1-f)*q.rheostatMaxOhm,slider=rheostatSliderPosition(q.bulbWiring,f);
      // The full muted track is the physical body; only the segment from the
      // wiper to the fixed terminal at R is in series with the lamp.
      line(L,T,R,T,'muted',false,.014);
      line(L,T,slider.x,T);
      if(rs>0)element('resistor',pt(slider.x,T),pt(R,T));else line(slider.x,T,R,T);
      line(slider.x,T-.15,slider.x,T-.02,'selected');
      dot(slider.x,T,'selected',.03);
      text(0,T+.16,'R串='+fmt(rs)+' Ω');
      const lampTop=.20,lampBottom=-.04;
      line(R,T,R,lampTop);element('lamp',pt(R,lampTop),pt(R,lampBottom));line(R,lampBottom,R,B);
      text(R-.15,.08,'L','ink','end');
    }
    const o=s.bulbOperatingPoint,pts=s.bulbCurve;
    text(0,compact?.14:.04,'滑片 '+fmt(100*f,1)+'%   U='+fmt(o.voltageV,4)+' V   I='+fmt(o.currentA,4)+' A   P='+fmt(o.voltageV*o.currentA,4)+' W','selected');
    const a=axes(Math.max(q.emfVolts,...pts.map(p=>p.voltageV)),Math.max(.01,...pts.map(p=>p.currentA)),'U / V','I / A');
    // The current sweep is a control-accessible locus, not a fabricated interpolation measurement.
    add({kind:'polyline',points:pts.map(p=>a.map(p.voltageV,p.currentA))},'fit');
    for(const p of pts){const v=a.map(p.voltageV,p.currentA);dot(v.x,v.y,'measured',.020);}
    const v=a.map(o.voltageV,o.currentA);add({kind:'circle',cx:v.x,cy:v.y,r:.055},'selected');
    dot(v.x,v.y,'selected',.029);
    line(-1.58,-1.75,-1.33,-1.75,'fit');text(-1.25,-1.75,'可调范围','fit','start');
    dot(-.1,-1.75,'measured');text(-.03,-1.75,'扫测点','measured','start');
    add({kind:'circle',cx:.88,cy:-1.75,r:.05},'selected');text(.98,-1.75,'当前工作点','selected','start');
  }else if(q.mode==='half-bias-rg'){
    const h=s.halfBias;
    supply(q.halfBiasSupplyV);
    element('resistor',pt(L,T),pt(-.48,T));text(-1.1,T+.16,'R₁='+fmt(h.rSeriesR1Ohm,1)+' Ω');
    line(-.48,T,R,T);element('ammeter',pt(-.48,T),pt(-.48,B));
    text(-.32,.82,'G · Rg='+fmt(h.rgTrueOhm)+' Ω','ink','start');
    element('resistor',pt(R,T),pt(R,B));text(R-.15,.64,'R₂='+fmt(h.rgMeasuredOhm)+' Ω','ink','end');
    dot(-.48,T,'ink');dot(-.48,B,'ink');
    const i0=q.halfBiasSupplyV/(h.rSeriesR1Ohm+h.rgTrueOhm);
    text(0,.08,'先断开 R₂：I₀='+fmt(i0*1000,4)+' mA；闭合后调至 I_G=I₀/2='+fmt(i0*500,4)+' mA');
    const bottom=-1.25,top=-.26,ratio=h.rgMeasuredOhm/h.rgTrueOhm;
    line(-1.68,bottom,1.68,bottom);rect(-1.15,bottom,.64,top-bottom,'reference');rect(.48,bottom,.64,(top-bottom)*ratio,'measured');
    text(-.83,top+.10,fmt(h.rgTrueOhm)+' Ω','reference');text(.8,bottom+(top-bottom)*ratio+.10,fmt(h.rgMeasuredOhm,3)+' Ω','measured');
    text(-.83,bottom-.17,'表头真值');text(.8,bottom-.17,'电阻箱读数');
    text(0,-1.68,'相对低估 '+fmt(h.biasRelativeErr*100,3)+'%','selected');
  }else{
    const v=s.instrument,N=Number(q.vernierDivisions),j=v.vernierCoincidentIndex;
    const mainY=1.13,vernierY=.69,origin=caliperX(q.targetVernierMm),coinc=caliperX(v.vernierMainMm+j);
    // Include the entire possible shifted vernier (50 + 49 mm), not only the jaw range.
    rect(CALIPER_ZERO_X-.055,mainY-.18,100*CALIPER_MM_WORLD+.11,.25);
    rect(origin-.045,vernierY-.10,(N-1)*CALIPER_MM_WORLD+.09,.24);
    for(let i=0;i<=100;i++){
      const x=caliperX(i);
      line(x,mainY,x,mainY-(i%10===0?.13:i%5===0?.10:.06),i===v.vernierMainMm+j?'selected':'ink',false,i===v.vernierMainMm+j?2:1);
      if(i%10===0)text(x,mainY+.14,String(i),'muted','middle','scale');
    }
    for(let i=0;i<=N;i++){
      const x=origin+i*(N-1)/N*CALIPER_MM_WORLD;
      line(x,vernierY,x,vernierY+(i%5===0?.12:.065),i===j?'selected':'ink',false,i===j?2:1);
      if(i%(N===50?10:N===20?5:2)===0)text(x,vernierY-(compact?.17:.15),String(i),'muted','middle','scale');
    }
    dot(coinc,.90,'selected',.014);
    text(0,1.46,'游标 '+N+' 分度 · 主尺/mm · 最小分度 '+fmt(1/N)+' mm');
    text(0,compact?.35:.41,'主尺 '+v.vernierMainMm+' mm + 第 '+j+' 格 × '+fmt(1/N)+' = '+v.vernierReadoutMm.toFixed(2)+' mm','selected');
    text(0,compact?.18:.25,'待测 '+fmt(q.targetVernierMm)+' mm；量化差 '+fmt(v.vernierQuantErrorMm,5)+' mm','muted');
    // True-proportion local magnification of the corresponding three graduations.
    const k=v.vernierMainMm+j,zoom=.38,zc=-.5,zoomShift=compact?-.12:viewportWidth!==undefined&&viewportWidth<1000?-.04:0,lowerZoomShift=compact?-.06:0;
    for(let i=Math.max(0,k-2);i<=Math.min(100,k+2);i++){
      const x=zc+(i-k)*zoom;line(x,.08+zoomShift,x,-.07+zoomShift,i===k?'selected':'ink');
      text(x,.14+zoomShift,String(i),'muted','middle','detail');
    }
    for(let i=Math.max(0,j-2);i<=Math.min(N,j+2);i++){
      const x=zc+(q.targetVernierMm+i*(N-1)/N-k)*zoom;
      line(x,-.32+lowerZoomShift,x,-.16+lowerZoomShift,i===j?'selected':'ink');text(x,-.40+lowerZoomShift,String(i),'muted','middle','detail');
    }
    line(zc,-.08+zoomShift,zc,-.15+zoomShift,'selected',true);
    // The 684 px true-file stage lies between the narrow layout and the desktop.
    // Preserve the local magnification's vertical budget and the thimble frame.
    const middle=viewportWidth!==undefined&&viewportWidth>600&&viewportWidth<1000;
    text(.65,-.09+zoomShift,'局部放大','muted','start','detail');text(.65,compact?-.40:middle?-.32:-.26,'第 '+j+' 格对齐','selected','start','detail');
    // Sleeve: only exposed half-mm graduations are visible, with alternating sides.
    const xEnd=microX(q.targetMicrometerMm),y=MICRO_RULER_Y,half=v.microFixedHalfMmCount,div=v.microThimbleDiv;
    rect(MICRO_ZERO_X-.06,y-.19,Math.max(.06,xEnd-MICRO_ZERO_X+.06),.38);
    line(MICRO_ZERO_X,y,xEnd,y);
    for(let i=0;i<=half;i++){
      const x=microX(i*.5),up=i%2===0;
      line(x,y,x,y+(up?.15:-.13),i===half?'selected':'ink');
      if(up&&i%10===0)text(x,y+.23,fmt(i*.5),'muted','middle','scale');
    }
    rect(xEnd,y-.29,.53,.58);
    line(xEnd,y-.29,xEnd,y+.29,'selected');
    // The wrapped scale is shown as an explicitly local unrolled window, not a false linear sleeve.
    const tx=1.04;
    rect(tx-.11,y-.35,.52,.70);
    for(let i=-5;i<=5;i++){
      const n=(div+i+50)%50,yy=y+i*.064;
      line(tx-.10,yy,tx+(i===0?.20:.10),yy,i===0?'selected':'ink',false,i===0?2:1);
      if(i===0||n%5===0)text(tx+.26,yy,String(n),i===0?'selected':'muted','start','scale');
    }
    line(xEnd,y,tx-.12,y,'selected',true);
    text(0,middle?-.594:-.65,compact?'测微器 · 固定尺0.5 mm · 可动尺50格（局部展开）':'螺旋测微器 · 固定尺 0.5 mm · 可动尺50格（局部展开）');
    text(0,-1.43,fmt(half*.5,2)+' mm + '+div+' × 0.01 mm = '+v.microReadoutMm.toFixed(2)+' mm','selected');
    text(0,-1.62,'待测 '+fmt(q.targetMicrometerMm)+' mm；量化差 '+fmt(v.microQuantErrorMm,5)+' mm','muted');
    text(0,-1.80,'示数按最小分度量化；未模拟估读、零误差或机械间隙','muted','middle','detail');
  }
  return items;
}
export function electricalDiagram(s:ElectricalErrorState,q:ElectricalErrorParams):DiagramIR {
  const title=({ 'emf-inner-outer':'测电源电动势和内阻','bulb-iv-curve':'小灯泡伏安特性','half-bias-rg':'半偏法测表头内阻','caliper-micrometer':'游标卡尺与螺旋测微器'} as const)[q.mode];
  const subtitle=({'emf-inner-outer':'有限内阻 · MNA 计算测点与拟合','bulb-iv-curve':'非线性灯丝模型 · 扫描与当前工作点','half-bias-rg':'有限 R₁ · 闭合支路后调至半偏','caliper-micrometer':'理想量化读数 · 局部刻度按比例放大'} as const)[q.mode];
  // Print-only hierarchy. Keep every circuit endpoint, graph point and
  // instrument graduation at the same world coordinate as the source model.
  const primitives:DiagramPrimitive[]=electricalItems(s,q).map(({primitive:p,role,textSize})=>p.kind==='text'?{...p,
    svgFontSize:textSize==='scale'||textSize==='detail'?14:role==='selected'?18:15}:p);
  primitives.push({kind:'text',x:0,y:1.99,text:title,align:'middle',svgFontSize:25},
    {kind:'text',x:0,y:1.76,text:subtitle,align:'middle',svgFontSize:17});
  return {width:960,height:920,viewBox:{minX:-2.25,minY:-2.05,maxX:2.25,maxY:2.17},title,primitives};
}
