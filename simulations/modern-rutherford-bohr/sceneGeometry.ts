import type {DiagramIR,DiagramPrimitive} from '@physforge/sim-sdk';
import {bohrEnergyEv,NUCLEAR_SCALE,PHOTON_INPUT_TOLERANCE_EV,RUTHERFORD_DEMO_DURATION_S,type RutherfordBohrParams,type RutherfordBohrState,type RutherfordTrajectoryResult} from './engine.js';
type Tone='ink'|'grid'|'path'|'sample'|'nucleus'|'force'|'velocity'|'energy'|'uv'|'ir'|'visible'|'alert';
export interface AtomicMark{primitive:DiagramPrimitive;tone:Tone;hex?:string}
export const ATOMIC_BOUNDS={minX:-2.58,minY:-4.55,maxX:2.42,maxY:3.5};
// Separate scattering bounds leave space for the legend above the reference
// circle and tick labels on the opposite side of the interactive rail.
export const RUTHERFORD_BOUNDS={minX:-2.80,minY:-1.60,maxX:2.55,maxY:1.95};
/** Portrait scatter stage: a dedicated physical drawing lane and a
 * fixed, ordered two-column data ledger. The engine and world marks are unchanged. */
export function rutherfordPortrait(width:number,height:number){return width<=500&&height>=300&&height>=width*.85;}
export const RUTHERFORD_PORTRAIT_BODY={minX:-2.65,minY:-1.40,maxX:1.05,maxY:1.40};
export function rutherfordPortraitLayout(width:number,height:number,obstacles:readonly {x:number;y:number;width:number;height:number}[]=[]){
  const bottom=obstacles.reduce((v,o)=>o.width>=width*.5&&o.y-o.height/2>=height*.48?Math.min(v,o.y-o.height/2-8):v,height-8);
  const headingY=bottom-132,captionY=headingY-22;
  return {headingY,captionY,bottom,rowY:(i:number)=>headingY+20+i*16,
    safe:{left:36,right:width-22,top:44,bottom:captionY-19}};
}
export const IMPACT_RAIL_X=-160/65;
export const PROBE_RAIL={x:.43,y:-3.55,w:1.72,min:5,max:15};
export const atomicPoint=(r:RutherfordTrajectoryResult,p:{x:number;y:number})=>({x:-.64+1.37*p.x/r.viewRadiusFm,y:1.37*p.y/r.viewRadiusFm});
export function atomicCanvasText(text:string,viewportWidth:number):string{
  if(viewportWidth>=1200)return text;
  const level=/^n=(\d+)\s+-?\d+\.\d{3}$/.exec(text);
  if(level)return 'n='+level[1];
  if(text.startsWith('实际选中谱线 '))return text.replace('实际选中谱线 ','选中 ');
  if(text.startsWith('群体上限 '))return text.replace('群体上限 ','群体 ').replace('；单原子最多 ',' / 单原子 ');
  if(text.startsWith('群体：全部允许的 n 对'))return '群体：允许 n 对（非强度）';
  if(text==='单原子：一种逐级级联示例')return '单原子：逐级级联示例';
  if(text==='波长 λ / nm（对数轴）')return 'λ / nm（对数）';
  if(text==='可见光谱线（线性 nm 轴）')return '可见 λ / nm（线性）';
  if(text==='UV / IR 用示意颜色，不代表可见色')return 'UV/IR 颜色仅示意';
  if(text.startsWith('独立基态探针：'))return text.replace('独立基态探针：','探针：');
  if(text.startsWith('激发至 n='))return text.replace('激发至 ','激发 ');
  if(text.startsWith('吸收能级差 '))return text.replace('吸收能级差 ','吸收 ΔE ');
  if(text.startsWith('输入共振容差 '))return text.replace('输入共振容差 ','容差 ');
  if(text==='探针与左侧发光初始 n 独立')return '探针与发光初态独立';
  return text;
}
const fmt=(v:number,d=3)=>v.toFixed(d);
export function atomicGeometry(s:RutherfordBohrState,p:RutherfordBohrParams){
  const marks:AtomicMark[]=[];
  const push=(primitive:DiagramPrimitive,tone:Tone='ink',hex?:string)=>marks.push({primitive,tone,...(hex?{hex}:{})});
  const text=(x:number,y:number,text:string,tone:Tone='ink',align:'start'|'middle'|'end'='middle',hex?:string)=>push({kind:'text',x,y,text,align},tone,hex);
  const line=(x1:number,y1:number,x2:number,y2:number,tone:Tone='ink',dashed=false,hex?:string)=>push({kind:'line',x1,y1,x2,y2,dashed},tone,hex);
  const arrow=(x1:number,y1:number,x2:number,y2:number,tone:Tone='ink',hex?:string)=>push({kind:'arrow',x1,y1,x2,y2},tone,hex);
  const circle=(cx:number,cy:number,r:number,tone:Tone,fill=false)=>push({kind:'circle',cx,cy,r,fill},tone);
  if(s.mode==='rutherford'){
    const r=s.rutherford,O=atomicPoint(r,{x:0,y:0}),P=(q:{x:number;y:number})=>atomicPoint(r,q);
    text(-.64,1.80,'固定重靶核 · 库仑排斥散射');
    text(-.64,1.55,'实线：RK45 轨迹；虚线：解析渐近线');
    circle(O.x,O.y,1.37,'grid');
    const b=p.impactParamFm,theta=(b<0?-1:1)*r.analyticalAngleDeg*Math.PI/180,ux=Math.cos(theta),uy=b===0?0:Math.sin(theta),R=r.viewRadiusFm;
    const drawAsymptote=(a:{x:number;y:number},c:{x:number;y:number})=>{const v=P(a),w=P(c);line(v.x,v.y,w.x,w.y,'grid',true);};
    const d=Math.sqrt(Math.max(0,R*R-b*b));
    drawAsymptote({x:-d,y:b},{x:0,y:b});
    drawAsymptote({x:-b*uy,y:b*ux},{x:d*ux-b*uy,y:d*uy+b*ux});
    push({kind:'trajectory',points:r.trajectoryFm.map(P),strokeWidth:2.5},'path');
    const near=r.trajectoryFm.reduce((best,q)=>Math.hypot(q.x,q.y)<Math.hypot(best.x,best.y)?q:best),N=P(near);
    line(O.x,O.y,N.x,N.y,'force',true);circle(N.x,N.y,.027,'force');
    circle(O.x,O.y,.04,'nucleus',true);
    line(O.x-.07,O.y,O.x+.07,O.y,'nucleus');line(O.x,O.y-.07,O.x,O.y+.07,'nucleus');
    text(O.x+.11,O.y-.13,'+Ze（点核符号）','nucleus','start');
    const C=P(s.sample);circle(C.x,C.y,.036,'sample',true);
    const vmax=Math.hypot(r.trajectoryFm[0]!.vx,r.trajectoryFm[0]!.vy);
    if(vmax>0)arrow(C.x,C.y,C.x+.39*s.sample.vx/vmax,C.y+.39*s.sample.vy/vmax,'velocity');
    text(-.64,-1.45,'绘图标尺：圆半径 '+R.toFixed(1)+' fm；点核符号不按半径绘制');
    // Independent parameter rail keeps the historic impact handle contract.
    line(IMPACT_RAIL_X,-80/65,IMPACT_RAIL_X,80/65,'grid');
    for(const v of [-80,-40,0,40,80]){line(IMPACT_RAIL_X-.035,v/65,IMPACT_RAIL_X+.035,v/65);text(IMPACT_RAIL_X-.09,v/65,String(v),'ink','end');}
    text(IMPACT_RAIL_X+.07,-1.40,'b 调节轨','ink','start');
    const dist=Math.hypot(s.sample.x,s.sample.y),force=NUCLEAR_SCALE.forceUnit*r.kappaDimless/(dist*dist);
    text(1.60,1.43,'独立数值与解析核验');
    text(1.60,1.20,'K = '+fmt(p.alphaEnergyMev,2)+' MeV · Z = '+p.targetZ);
    text(1.60,.98,'b = '+fmt(b,1)+' fm');
    text(1.60,.75,'解析 θ = '+fmt(r.analyticalAngleDeg)+'°','energy');
    text(1.60,.54,'远区数值 θ = '+fmt(r.simulatedAngleDeg)+'°','path');
    text(1.60,.31,'解析 rₘᵢₙ = '+fmt(r.minDistanceFm,4)+' fm');
    text(1.60,.10,'数值最近点 = '+fmt(r.numericalClosestFm,4)+' fm');
    text(1.60,-.13,'核尺度经过 '+fmt(s.sample.time22,3)+' ×10⁻²² s');
    text(1.60,-.34,'当前 r = '+fmt(dist,3)+' fm');
    text(1.60,-.56,'库仑力 '+force.toExponential(3)+' N','force');
    text(1.60,-.79,'相对能量漂移 '+r.energyDriftRel.toExponential(2));
    text(1.60,-1.02,'演示 '+fmt(s.t,2)+' / '+RUTHERFORD_DEMO_DURATION_S+' s');
    text(1.60,-1.28,'不含核反冲、核力或量子效应');
    return {marks};
  }
  const b=s.bohr,n=Math.max(2,Math.min(8,Math.round(p.excitedLevelN)));
  const lx=-2.22,rx=-.51,y0=-1.0,y1=2.2,Y=(e:number)=>y0+(e+13.6)/13.6*(y1-y0);
  // The heading spans the two plots. Keep the top-left blank for the
  // native “发光原子” control, including narrow landscape file canvases.
  text(.28,3.34,'氢原子能级 · Eₙ = −13.6/n² eV');
  // The whole portrait axis margin can be narrower than “continuum”.
  // Explain the physical boundary in the heading. Only zero and its unit
  // belong on the exact level axis; do not move the high-n spacing.
  text(1.29,2.86,'线性能标 · 连续态 E≥0');
  line(lx-.13,y0,lx-.13,y1);text(lx-.24,y1,'0 eV','ink','end');
  for(const e of [-13.6,-10,-5,0]){line(lx-.17,Y(e),lx-.13,Y(e));if(e!==0)text(lx-.19,Y(e),String(e),'ink','end');}
  line(lx,y1,rx,y1,'grid',true);
  for(let level=1;level<=n;level++){
    const e=bohrEnergyEv(level),y=Y(e);
    line(lx,y,rx,y,'energy');
    // Leader lines preserve exact levels while labels use an explicit
    // non-overlapping column instead of distorting high-n energy spacing.
    const labelY=level===1?y0:-.45+(level-2)*.52;
    line(rx,y,rx+.12,labelY,'grid');
    text(rx+.14,labelY,'n='+level+'  '+fmt(e,3),'ink','start');
  }
  const visible=(q:{wavelengthNm:number})=>q.wavelengthNm>=380&&q.wavelengthNm<=780;
  const toneFor=(q:{wavelengthNm:number}):Tone=>visible(q)?'visible':q.wavelengthNm<380?'uv':'ir';
  const count=b.spectralLines.length;
  b.spectralLines.forEach((q,i)=>{
    const x=lx+.08+(rx-lx-.16)*(i+.5)/Math.max(1,count),tone=toneFor(q);
    arrow(x,Y(bohrEnergyEv(q.upperN)),x,Y(bohrEnergyEv(q.lowerN)),tone,q.hex);
  });
  text(-1.30,-1.45,p.populationMode==='ensemble'?'群体：全部允许的 n 对（不表示强度）':'单原子：一种逐级级联示例');
  const sx=.43,sw=1.72,sy=.75,sh=.20;
  text(1.29,1.86,'实际选中谱线 '+count+' 条');
  text(1.29,1.44,'群体上限 '+b.totalCombinationLines+'；单原子最多 '+b.maxSingleAtomLines);
  const minW=80,maxW=Math.max(20000,...b.spectralLines.map(l=>l.wavelengthNm))*1.01;
  const X=(w:number)=>sx+sw*Math.log(w/minW)/Math.log(maxW/minW);
  line(sx,sy,sx+sw,sy);
  text(1.29,1.06,'波长 λ / nm（对数轴）');
  for(const [w,label] of [[1000,'1k'],[10000,'10k']] as const)if(w<=maxW){line(X(w),sy,X(w),sy-.035);text(X(w),sy-.22,label);}
  for(const q of b.spectralLines)line(X(q.wavelengthNm),sy,X(q.wavelengthNm),sy+sh,toneFor(q),false,q.hex);
  text(1.29,.20,'可见光谱线（线性 nm 轴）');
  const vy=-.12,vh=.18,V=(w:number)=>sx+sw*(w-380)/400;
  line(sx,vy,sx+sw,vy);
  for(const w of [380,780]){line(V(w),vy,V(w),vy-.03);text(V(w),vy-.22,String(w));}
  for(const q of b.spectralLines.filter(visible))line(V(q.wavelengthNm),vy,V(q.wavelengthNm),vy+vh,'visible',false,q.hex);
  text(1.29,-1.30,'UV / IR 用示意颜色，不代表可见色');
  text(1.29,-1.75,'独立基态探针：'+(p.probeKind==='photon'?'光子':'电子')+' '+fmt(p.probeEnergyEv,2)+' eV');
  text(1.29,-2.20,b.ionized?'电离 · 无离散终态':b.excitationAccepted?'激发至 n='+b.reachedLevel:'未激发，仍为基态',b.excitationAccepted?'path':'alert');
  const ledger=b.ionized?(p.probeKind==='photon'?'光电子动能 '+fmt(b.residualElectronEv??0,3)+' eV':'两电子总余能 '+fmt(b.ionizationExcessEv??0,3)+' eV（分配未定）'):
    b.residualElectronEv!==undefined?'入射电子剩余动能 '+fmt(b.residualElectronEv,3)+' eV':b.transmittedPhotonEv!==undefined?'光子未吸收 '+fmt(b.transmittedPhotonEv,3)+' eV':'吸收能级差 '+fmt(b.absorbedEnergyEv??0,4)+' eV';
  text(1.29,-2.65,ledger);
  text(1.29,-3.10,p.probeKind==='photon'?'输入共振容差 ±'+PHOTON_INPUT_TOLERANCE_EV.toFixed(3)+' eV（非线宽）':'允许的最高已建模能级，仅示例');
  line(PROBE_RAIL.x,PROBE_RAIL.y,PROBE_RAIL.x+PROBE_RAIL.w,PROBE_RAIL.y,'grid');
  text(PROBE_RAIL.x,PROBE_RAIL.y-.16,'5');text(PROBE_RAIL.x+PROBE_RAIL.w,PROBE_RAIL.y-.16,'15 eV');
  text(1.29,-4.20,'探针与左侧发光初始 n 独立');
  return {marks};
}

/** Print layout retains both physical scales: the energy axis remains
 * linear and each spectrum retains its original wavelength mapping. A
 * rigid horizontal translation separates the independent right panel. */
export function atomicNativeDiagram(s:RutherfordBohrState,p:RutherfordBohrParams):DiagramIR{
 const bohr=s.mode==='bohr',dx=bohr?.75:0;
 const width=1280,height=bohr?1440:860;
 const viewBox=bohr?{minX:-3.15,maxX:4.20,minY:-4.55,maxY:3.60}:{minX:-3.30,maxX:3.20,minY:-1.84,maxY:2.02};
 const primitives:DiagramPrimitive[]=[];
 for(const m of atomicGeometry(s,p).marks){
   const q=m.primitive;
   if(q.kind==='text'){
     let value=q.text,y=q.y;
     if(value.startsWith('绘图标尺：'))y=-1.68;
     if(value.startsWith('UV / IR'))value='黑白谱图仅标波长，不表示颜色或强度';
     const tick=/^(?:-?\d+(?:\.\d+)?(?: eV)?|\d+k|n=\d+\s|E\/eV)/.test(value);
     const heading=/^(固定重靶核|独立数值与解析核验|氢原子能级|实际选中谱线)/.test(value);
     primitives.push({...q,text:value,y,x:q.x+(bohr&&q.x>=.4?dx:0),svgFontSize:tick?17:heading?23:20});
   }else if((q.kind==='line'||q.kind==='arrow')&&bohr&&q.x1>=.4&&q.x2>=.4){
     primitives.push({...q,x1:q.x1+dx,x2:q.x2+dx});
   }else primitives.push(q);
 }
 // Unlike the interactive rail, a printed rail needs an explicit marker
 // at the actually selected value; the numeric ledger is unchanged.
 if(bohr){
   const x=PROBE_RAIL.x+dx+(p.probeEnergyEv-PROBE_RAIL.min)/(PROBE_RAIL.max-PROBE_RAIL.min)*PROBE_RAIL.w;
   primitives.push({kind:'circle',cx:x,cy:PROBE_RAIL.y,r:.036,fill:true});
 }else{
   primitives.push({kind:'circle',cx:IMPACT_RAIL_X,cy:p.impactParamFm/65,r:.032,fill:true});
 }
 return {width,height,viewBox,title:bohr?'氢原子能级与实际选中谱线':'真实核尺度散射轨迹与数值账本',primitives};
}
