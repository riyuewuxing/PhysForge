import { classroomMarkScale,createWorldMapper,defineSimulationPlugin,resolveAndDrawLabels,type DiagramPrimitive,type DiagramExportOptions,type ParamFieldSpec,type TelemetryChannelSpec,type ControlHandle,type ParamValue } from '@physforge/sim-sdk';
import { collisionRecoilPresets } from './presets.js';
import { checkInvariants,computeObservables,createInitialState,stepCollisionRecoil,type CollisionRecoilParams,type CollisionRecoilState } from './engine.js';
import { collisionDiagram,collisionForceVectors,collisionInitialView,fitCollisionViewport,collisionBoundsFit,collisionDirectControlGeometry,COLLISION_INPUT_WORLD_METERS_PER_MPS,COLLISION_RESTITUTION_RAIL_WORLD_LENGTH,type CollisionRole } from './diagram.js';
const paramSchema: readonly ParamFieldSpec<CollisionRecoilParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '物理模型',
    defaultValue: 'collision-2d-oblique',
    options: [
      { value: 'collision-2d-oblique', label: '二维非对心斜碰' },
      { value: 'collision-1d', label: '一维正碰 (e∈[0,1])' },
      { value: 'bullet-block', label: '子弹打木块' },
      { value: 'boat-recoil', label: '人船反冲（质心守恒）' }
    ]
  },
  { key: 'mass1', kind: 'number', label: '物体1 / 人质量 m₁', unit: 'kg', min: 0.2, max: 6, step: 0.2, defaultValue: 2 },
  { key: 'mass2', kind: 'number', label: '物体2 / 船质量 m₂', unit: 'kg', min: 0.5, max: 8, step: 0.5, defaultValue: 2 },
  { key: 'v10', kind: 'number', label: '初速度 / 峰值相对速度 v₁₀', unit: 'm/s', min: 0, max: 10, step: 0.5, defaultValue: 4 },
  { key: 'v20', kind: 'number', label: '2号球初速度 v₂₀', unit: 'm/s', min: -5, max: 5, step: 0.5, defaultValue: 0 },
  { key: 'restitutionE', kind: 'number', label: '恢复系数 e', unit: '', min: 0, max: 1, step: 0.05, defaultValue: 1 },
  { key: 'impactParamB', kind: 'number', label: '斜碰瞄准距 b', unit: 'm', min: -1.2, max: 1.2, step: 0.02, defaultValue: 0.36 },
  { key: 'radius1', kind: 'number', label: '1号球半径 R₁', unit: 'm', min: 0.12, max: 0.5, step: 0.02, defaultValue: 0.3 },
  { key: 'radius2', kind: 'number', label: '2号球半径 R₂', unit: 'm', min: 0.12, max: 0.5, step: 0.02, defaultValue: 0.3 },
  { key: 'dragForceF', kind: 'number', label: '木块内部阻力 f', unit: 'N', min: 0, max: 30, step: 2, defaultValue: 10 },
  { key: 'blockLength', kind: 'number', label: '木块 / 船长 L', unit: 'm', min: 1, max: 4, step: 0.2, defaultValue: 2 }
];


const px:TelemetryChannelSpec={key:'px',label:'总动量 p_x',unit:'kg·m/s',color:'#38bdf8'};
const py:TelemetryChannelSpec={key:'py',label:'总动量 p_y',unit:'kg·m/s',color:'#f472b6'};
const ek:TelemetryChannelSpec={key:'ek',label:'总动能 K',unit:'J',color:'#4ade80'};
const heat:TelemetryChannelSpec={key:'heatLostJ',label:'内能损耗 Q',unit:'J',color:'#fbbf24'};
const relPos:TelemetryChannelSpec={key:'relativePosition',label:'人相对船位置',unit:'m',color:'#38bdf8'};
const relSpeed:TelemetryChannelSpec={key:'relativeSpeed',label:'沿 x 相对速度',unit:'m/s',color:'#a78bfa'};
const cm:TelemetryChannelSpec={key:'xCm',label:'系统质心 x_cm',unit:'m',color:'#f472b6'};
const depth:TelemetryChannelSpec={key:'penetrationDist',label:'实际穿行深度',unit:'m',color:'#38bdf8'};
const vx1:TelemetryChannelSpec={key:'vx1',label:'物体1 x速度',unit:'m/s',color:'#38bdf8'};
const vx2:TelemetryChannelSpec={key:'vx2',label:'物体2 x速度',unit:'m/s',color:'#f472b6'};
const all=[px,py,ek,heat,relPos,relSpeed,cm,depth,vx1,vx2];

/** Print-only worksheet for the nine exact stock lessons. World-space bodies,
 * contact history, centers and velocity/force vectors remain unchanged.
 * Momentum is a separate free-vector construction with one common scale. */
function collisionNativeWorksheet(s:CollisionRecoilState,p:CollisionRecoilParams,opts?:DiagramExportOptions){
  const d=collisionDiagram(s,p,opts),stock=collisionRecoilPresets.find(spec=>Object.entries(spec.params).every(([key,value])=>p[key as keyof CollisionRecoilParams]===value));
  if(!stock)return {width:960,height:600,viewBox:d.bounds,title:'实际几何与动量矢量图',primitives:d.items.map(i=>i.primitive)};
  const primitives:DiagramPrimitive[]=d.items.filter(i=>i.layer!=='momentumTriangle').map(({primitive:q})=>q.kind==='text'?{...q,svgFontSize:18}:q);
  const b={...d.bounds},span=Math.max(1,b.maxX-b.minX,b.maxY-b.minY),row=span*.057,mid=(b.minX+b.maxX)/2;
  const {origin:O,joint:P,end:S}=d.momentum;
  const u={x:P.x-O.x,y:P.y-O.y},w={x:S.x-P.x,y:S.y-P.y};
  const collinear=Math.abs(u.x*w.y-u.y*w.x)<=1e-11*Math.max(1,Math.hypot(u.x,u.y)*Math.hypot(w.x,w.y));
  const text=(x:number,y:number,value:string,size=18)=>{primitives.push({kind:'text',x,y,text:value,align:'middle',svgFontSize:size});b.minX=Math.min(b.minX,x);b.maxX=Math.max(b.maxX,x);b.minY=Math.min(b.minY,y);b.maxY=Math.max(b.maxY,y);};
  const arrow=(x1:number,y1:number,x2:number,y2:number,dashed=false)=>{if(Math.hypot(x2-x1,y2-y1)>1e-11){primitives.push({kind:'arrow',x1,y1,x2,y2,dashed});b.minX=Math.min(b.minX,x1,x2);b.maxX=Math.max(b.maxX,x1,x2);b.minY=Math.min(b.minY,y1,y2);b.maxY=Math.max(b.maxY,y1,y2);return true;}return false;};
  const centroid={x:(O.x+P.x+S.x)/3,y:(O.y+P.y+S.y)/3};
  const outside=(a:{x:number;y:number},z:{x:number;y:number},label:string,side:number)=>{
    const x=(a.x+z.x)/2,y=(a.y+z.y)/2,dx=z.x-a.x,dy=z.y-a.y,n=Math.hypot(dx,dy);
    if(n<1e-11)return;
    if(collinear){text(x,y+side*.6*row,label,19);return;}
    const nx=-dy/n,ny=dx/n,sign=(x-centroid.x)*nx+(y-centroid.y)*ny>=0?1:-1;
    text(x+sign*nx*.52*row,y+sign*ny*.52*row,label,19);
  };
  const O1={...O,y:O.y-(collinear?.9*row:0)},P1={...P,y:P.y-(collinear?.9*row:0)};
  if(arrow(O1.x,O1.y,P1.x,P1.y))outside(O1,P1,'p₁',-1);
  if(arrow(P.x,P.y,S.x,S.y))outside(P,S,'p₂',1);
  // In collinear cases a dashed translated copy avoids painting the
  // resultant over the component arrows; its direction and length are exact.
  const shift=collinear?1.45*row:0;
  if(arrow(O.x,O.y+shift,S.x,S.y+shift,true)){
    if(collinear)text((O.x+S.x)/2,(O.y+S.y)/2+shift+.5*row,'p总（平移）',19);
    else outside(O,S,'p总',1);
  }else{primitives.push({kind:'circle',cx:O.x,cy:O.y+1.45*row,r:.045,fill:true});text(O.x,O.y+2*row,'p总 = 0',19);}
  const top=b.maxY,bottom=b.minY;
  text(mid,top+2.45*row,stock.name,25);
  text(mid,top+1.2*row,collinear?'动量矢量 · 共线分轨平移 · 地面系同一标尺':'动量矢量 · 地面惯性系 · 分量与合量同一标尺',20);
  const o=computeObservables(s,p),fmt=(v:number)=>Math.abs(v)<1e-10?'0':Number(v.toPrecision(5)).toString();
  text(mid,bottom-.8*row,'t='+s.t.toFixed(5)+' s   ·   m₁='+fmt(p.mass1)+' kg   ·   m₂='+fmt(p.mass2)+' kg',20);
  text(mid,bottom-1.9*row,'p₁=('+fmt(o.px1!)+', '+fmt(o.py1!)+')   ·   p₂=('+fmt(o.px2!)+', '+fmt(o.py2!)+') kg·m/s',20);
  text(mid,bottom-3*row,'p总=('+fmt(o.px!)+', '+fmt(o.py!)+') kg·m/s   ·   K='+fmt(o.ek!)+' J',20);
  text(mid,bottom-4.1*row,p.mode==='boat-recoil'?'x_cm='+fmt(o.xCm!)+' m   ·   内部驱动：机械动能不守恒':p.mode==='bullet-block'?'d='+fmt(s.penetrationDist)+' m   ·   Q=f d='+fmt(s.heatLostJ)+' J':'Q='+fmt(s.heatLostJ)+' J   ·   '+(s.impact?'Jₙ='+fmt(s.impact.impulse)+' N·s':'尚无碰撞冲量'),20);
  b.minX-=.045*span;b.maxX+=.045*span;b.minY-=.55*row;b.maxY+=.65*row;
  return {width:960,height:760,viewBox:b,title:'实际几何与动量矢量图',primitives};
}

export const mechCollisionRecoilPlugin=Object.assign(defineSimulationPlugin<CollisionRecoilParams,CollisionRecoilState>({
  meta:{id:'mech-collision-recoil',title:'碰撞、斜碰与反冲动量模型 (M09)',textbookRef:'人教版 选择性必修一 第一章',curriculumTags:['物理观念','科学思维','科学探究'],difficulty:'压轴专题',version:'2.0.0'},
  defaultView:{minScale:.00001,scale:(p,v)=>collisionInitialView(createInitialState(p),p,v).scale,offsetRatioX:(p,v)=>collisionInitialView(createInitialState(p),p,v).offsetRatioX,offsetRatioY:(p,v)=>collisionInitialView(createInitialState(p),p,v).offsetRatioY},
  paramSchema,presets:collisionRecoilPresets,engine:{createInitialState,step:stepCollisionRecoil,computeObservables,checkInvariants},
  getParamFields:p=>paramSchema.filter(f=>['mode','mass1','mass2','v10'].includes(f.key)||p.mode==='boat-recoil'&&f.key==='blockLength'||p.mode==='bullet-block'&&['dragForceF','blockLength'].includes(f.key)||p.mode==='collision-1d'&&['v20','radius1','radius2','restitutionE'].includes(f.key)||p.mode==='collision-2d-oblique'&&['impactParamB','radius1','radius2','restitutionE'].includes(f.key)).map(f=>p.mode==='collision-1d'&&f.kind==='number'&&(f.key==='radius1'||f.key==='radius2')?{...f,step:.01}:f),
  layers:[{id:'bodies',label:'真实物体与平面几何',defaultVisible:true},{id:'momentumTriangle',label:'同标尺动量矢量图',defaultVisible:true},{id:'cmLine',label:'真实质心轨迹 / 轴线',defaultVisible:true},{id:'construction',label:'速度与碰撞法向',defaultVisible:true},{id:'forces',label:'穿行阶段内力对',defaultVisible:false}],
  telemetryChannels:all,
  getTelemetryChannels:p=>p.mode==='boat-recoil'?[relPos,relSpeed,cm,px,vx1,vx2,ek]:p.mode==='bullet-block'?[depth,heat,relSpeed,px,ek,vx1,vx2]:[px,py,ek,heat,vx1,vx2,cm],
  getForceVectors:collisionForceVectors,
  referenceFrames:[{id:'cm',label:'质心平移参考系',description:'真实二维质心平移；动量矢量图仍标明地面惯性系。',getOrigin:(s,p)=>({x:(p.mass1*s.x1+p.mass2*s.x2)/(p.mass1+p.mass2),y:(p.mass1*s.y1+p.mass2*s.y2)/(p.mass1+p.mass2)}),getVelocity:(s,p)=>({x:s.pInitX/(p.mass1+p.mass2),y:s.pInitY/(p.mass1+p.mass2)})}],
  getDirectScalarGroups:(p,viewport)=>{
    if(p.mode!=='boat-recoil'||![p.mass1,p.mass2,p.v10,p.blockLength].every(Number.isFinite))return [];
    const initial=createInitialState(p);
    if(!Number.isFinite(initial.x2)||!Number.isFinite(initial.y2))return [];
    // The boat's label belongs on the hull. Dock the menu beyond the bow,
    // not on the printed mass or the centre-of-mass construction line.
    const map=viewport?createWorldMapper(viewport):undefined;
    const bow=initial.x2+p.blockLength/2;
    const position=map&&viewport&&map.ppm>0
      ? map.toX(bow)+108<viewport.width
        ? {x:bow+4/map.ppm,y:initial.y2-.12}
        : {x:initial.x2,y:initial.y2+.55+14/map.ppm}
      : {x:initial.x2,y:initial.y2-.16};
    return [{id:'m08-boat-initial',label:'人船初始条件',keys:['mass1','mass2','v10','blockLength'],
      position,requiredLayer:'bodies'}];
  },
  getControlHandles:(s,p):ControlHandle[]=>{
    if(s.t!==0)return [];
    const geometry=collisionDirectControlGeometry(s,p);
    if(!geometry)return [];
    const finite=(wp:{x:number;y:number})=>Number.isFinite(wp.x)&&Number.isFinite(wp.y);
    const snap=(value:number,min:number,max:number,step:number):number|null=>{
      const steps=(value-min)/step;
      if(!Number.isFinite(steps))return null;
      return Number(Math.max(min,Math.min(max,min+Math.round(steps)*step)).toFixed(2));
    };
    const handles:ControlHandle[]=[
      {id:'initial-v10',label:'v₁₀='+p.v10.toFixed(1)+' m/s',origin:geometry.v10Start,position:geometry.v10Tip,
        hitSegment:{from:geometry.v10Start,to:geometry.v10RangeEnd},handleKind:'vector',color:'#14b8a6',requiredLayer:'construction',showWhenIdle:false,
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!finite(wp))return {};
          const requested=(wp.x-geometry.v10Start.x)/COLLISION_INPUT_WORLD_METERS_PER_MPS;
          if(!Number.isFinite(requested))return {};
          const value=snap(requested,0,10,.5);
          return value===null?{}:{v10:value};
        }},
      {id:'restitution-e',label:'e='+p.restitutionE.toFixed(2),position:geometry.restitutionTip,
        hitSegment:{from:geometry.restitutionStart,to:geometry.restitutionEnd},handleKind:'point',color:'#14b8a6',requiredLayer:'construction',showWhenIdle:false,
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!finite(wp))return {};
          const requested=(wp.x-geometry.restitutionStart.x)/COLLISION_RESTITUTION_RAIL_WORLD_LENGTH;
          if(!Number.isFinite(requested))return {};
          const value=snap(requested,0,1,.05);
          return value===null?{}:{restitutionE:value};
        }}
    ];
    if(p.mode==='collision-2d-oblique'){
      handles.push({id:'impact-b',label:'b='+p.impactParamB.toFixed(2)+' m',position:{x:s.x1,y:s.y1},handleKind:'point',
        color:'#4ade80',requiredLayer:'bodies',
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!finite(wp))return {};
          const value=snap(wp.y,-1.2,1.2,.02);
          return value===null?{}:{impactParamB:value};
        }});
    }
    const v20Start=geometry.v20Start,v20Tip=geometry.v20Tip,v20Min=geometry.v20Min,v20Max=geometry.v20Max;
    if(p.mode==='collision-1d'&&v20Start&&v20Tip&&v20Min&&v20Max){
      handles.push({id:'initial-v20',label:'v₂₀='+p.v20.toFixed(1)+' m/s',origin:v20Start,position:v20Tip,
        hitSegment:{from:v20Min,to:v20Max},handleKind:'vector',color:'#fb7185',requiredLayer:'construction',showWhenIdle:false,
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!finite(wp))return {};
          const requested=(wp.x-v20Start.x)/COLLISION_INPUT_WORLD_METERS_PER_MPS;
          if(!Number.isFinite(requested))return {};
          const value=snap(requested,-5,5,.5);
          return value===null?{}:{v20:value};
        }});
    }
    return handles;
  },
  sceneSerializer:{exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'mech-collision-recoil',title:'碰撞与反冲',params}),importScene:dsl=>dsl.params as Partial<CollisionRecoilParams>},
  exportDiagramIR:collisionNativeWorksheet,
  formatFormulas:(s,p)=>{
    const o=computeObservables(s,p);
    const common={id:'momentum',label:'地面系总动量',latex:'\\mathbf p=\\mathbf p_1+\\mathbf p_2',substitutedLatex:'p_x='+o.px!.toFixed(3)+',\\quad p_y='+o.py!.toFixed(3)+'\\,\\mathrm{kg\\cdot m/s}'};
    if(p.mode==='boat-recoil')return [common,{id:'boat',label:'平滑相对行走 · 固定质心',latex:p.v10===0?'v_{\\max}=0,\\quad v_{\\rm rel}=0':'v_{\\rm rel}=v_{\\max}\\sin^2(\\pi t/T),\\quad T=2S/v_{\\max}',substitutedLatex:'x_{\\rm cm}='+o.xCm!.toFixed(3)+'\\,\\mathrm m,\\quad v_{\\rm rel}='+o.relativeSpeed!.toFixed(3)+'\\,\\mathrm{m/s}'},{id:'boat-energy',label:'内部驱动（机械动能不守恒）',latex:'K=\\tfrac12\\mu v_{\\rm rel}^2',substitutedLatex:'K='+o.ek!.toFixed(3)+'\\,\\mathrm J'}];
    if(p.mode==='bullet-block')return [common,{id:'penetration',label:'理想质点 · 实际内能损耗',latex:'Q=f d,\\quad K+Q=K_0',substitutedLatex:'d='+s.penetrationDist.toFixed(3)+'\\,\\mathrm m,\\quad Q='+s.heatLostJ.toFixed(3)+'\\,\\mathrm J'}];
    return [common,{id:'impulse',label:s.impact?'真实法向瞬时冲量':'接近条件与法向冲量',latex:'J_n=(1+e)\\mu(\\mathbf v_1-\\mathbf v_2)\\cdot\\hat{\\mathbf n}',...(s.impact?{substitutedLatex:'J_n='+s.impact.impulse.toFixed(3)+'\\,\\mathrm{N\\cdot s}'}:{})},
      {id:'loss',label:'动能与内能损耗',latex:'K+Q=K_0',substitutedLatex:'K='+o.ek!.toFixed(3)+',\\quad Q='+s.heatLostJ.toFixed(3)+'\\,\\mathrm J'},
      ...(s.impact&&p.mode==='collision-2d-oblique'?[{id:'dot',label:'碰后速度内积（非零速度正交条件）',latex:'\\mathbf v_1\\cdot\\mathbf v_2',substitutedLatex:o.vDotProduct!.toFixed(6)+'\\,\\mathrm{m^2/s^2}'}]:[])];
  },
  renderCanvas:(ctx,s,p,vp,layers)=>{
    const m=createWorldMapper(vp),d=collisionDiagram(s,p),paper=vp.theme==='projector',mark=classroomMarkScale(vp.width,vp.height),fontPx=Math.round(13*mark);
    const palette:Record<CollisionRole,string>=paper?{track:'#64748b',body1:'#0369a1',body2:'#be185d',block:'#92400e',boat:'#0369a1',person:'#be185d',velocity1:'#0369a1',velocity2:'#be185d',p1:'#0369a1',p2:'#be185d',total:'#166534',axis:'#475569',ink:'#0f172a',guide:'#64748b',event:'#b45309',ghost:'#94a3b8',force:'#9d174d',heat:'#b45309',cm:'#be185d',directInput:'#0f766e'}:{track:'#64748b',body1:'#38bdf8',body2:'#f472b6',block:'#d97706',boat:'#38bdf8',person:'#f472b6',velocity1:'#38bdf8',velocity2:'#f472b6',p1:'#38bdf8',p2:'#f472b6',total:'#4ade80',axis:'#cbd5e1',ink:'#e2e8f0',guide:'#94a3b8',event:'#fbbf24',ghost:'#64748b',force:'#c4b5fd',heat:'#fbbf24',cm:'#fb7185',directInput:'#2dd4bf'};
    const labels:Array<{id:string;x:number;y:number;text:string;color:string;font:string}>=[];
    for(const [i,{primitive:q,role,layer}] of d.items.entries()){
      if(layer!=='always'&&!layers.has(layer))continue;
      const color=palette[role];ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=(role==='heat'?3.3:role==='person'?2.4:1.7)*mark;
      if(q.kind==='line'||q.kind==='arrow'){
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);ctx.setLineDash(q.dashed?[5,5]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        if(q.kind==='arrow'){const ang=Math.atan2(b.y-a.y,b.x-a.x);if(Math.hypot(b.x-a.x,b.y-a.y)>2){ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-8*Math.cos(ang-.4),b.y-8*Math.sin(ang-.4));ctx.lineTo(b.x-8*Math.cos(ang+.4),b.y-8*Math.sin(ang+.4));ctx.closePath();ctx.fill();}if(q.label)labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+Math.sin(ang)*14,y:(a.y+b.y)/2-Math.cos(ang)*14,text:q.label,color,font:'bold '+fontPx+'px sans-serif'});}
      }else if(q.kind==='circle'){
        const c=m.toScreen(q.cx,q.cy),r=m.len(q.r),rr=q.fill?Math.max(role==='body1'&&p.mode==='bullet-block'?3:1,r):r;
        ctx.setLineDash(q.dashed?[5,4]:[]);
        if(q.fill&&!paper&&(role==='body1'||role==='body2')&&r>3){const grad=ctx.createRadialGradient(c.x-.3*r,c.y-.34*r,.04*r,c.x,c.y,r);grad.addColorStop(0,'#e2e8f0');grad.addColorStop(.35,color);grad.addColorStop(1,role==='body1'?'#075985':'#9d174d');ctx.fillStyle=grad;ctx.shadowBlur=10;ctx.shadowColor=color;}
        ctx.beginPath();ctx.arc(c.x,c.y,rr,0,2*Math.PI);if(q.fill)ctx.fill();else ctx.stroke();
      }else if(q.kind==='rect'){
        const a=m.toScreen(q.x,q.y+q.height),ww=m.len(q.width),hh=m.len(q.height);if(!paper){const grad=ctx.createLinearGradient(a.x,a.y,a.x,a.y+hh);grad.addColorStop(0,'#e5c090');grad.addColorStop(.32,color);grad.addColorStop(1,'#78350f');ctx.fillStyle=grad;}else ctx.fillStyle='#f5deb3';
        ctx.fillRect(a.x,a.y,ww,hh);ctx.strokeRect(a.x,a.y,ww,hh);
      }else if(q.kind==='polyline'){
        const pts=q.points.map(pt=>m.toScreen(pt.x,pt.y));ctx.beginPath();pts.forEach((a,j)=>j===0?ctx.moveTo(a.x,a.y):ctx.lineTo(a.x,a.y));if(q.closed)ctx.closePath();
        if(role==='boat'){ctx.fillStyle=paper?'#bfdbfe':'#075985';ctx.fill();}ctx.stroke();
      }else if(q.kind==='text'){const c=m.toScreen(q.x,q.y);labels.push({id:'text-'+i,x:c.x,y:c.y,text:q.text,color,font:fontPx+'px sans-serif'});}
      ctx.restore();
    }
    // Classroom-only label layout. The marker centres, scale, timing, SVG
    // and all hit coordinates stay in their original coordinate systems.
    const visible=labels.filter(l=>l.x>=0&&l.x<=vp.width&&l.y>=0&&l.y<=vp.height);
    if(p.mode==='collision-1d'||p.mode==='collision-2d-oblique'||p.mode==='boat-recoil'){
      const space=[...(vp.hostLabelObstacles??[])];
      const keepDisk=(x:number,y:number,r:number)=>{
        const c=m.toScreen(x,y),w=2*(m.len(r)+3);
        space.push({x:c.x,y:c.y,width:w,height:w});
      };
      // Protect the straight teaching tracks as well as the two bodies.
      // Only reserve local horizontal runs, never a whole diagonal bounding box.
      for(const {primitive:q,layer,role} of d.items){
        if(layer!=='always'&&!layers.has(layer))continue;
        if(q.kind!=='line'&&q.kind!=='arrow')continue;
        if(layer!=='momentumTriangle'&&role!=='track'&&role!=='guide'&&role!=='directInput')continue;
        if(q.y1!==q.y2)continue;
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);
        space.push({x:(a.x+b.x)/2,y:a.y,width:Math.abs(b.x-a.x)+4,height:3});
      }
      if(p.mode==='boat-recoil'){
        keepDisk(s.x1,.42,.075);
        for(const l of visible)if(l.text==='船 m₂'){
          l.x+=Math.min(24*mark,m.len(p.blockLength*.17));
          if(m.len(.40)<25)l.y=m.toScreen(s.x2,.13).y-16;
        }
      }else{
        keepDisk(s.x1,s.y1,p.radius1);
        keepDisk(s.x2,s.y2,p.radius2);
        const a=m.toScreen(s.x1,s.y1),b=m.toScreen(s.x2,s.y2);
        const rail=s.t===0?collisionDirectControlGeometry(s,p):undefined;
        if(rail){
          const lo=m.toScreen(rail.restitutionStart.x,rail.restitutionStart.y);
          const hi=m.toScreen(rail.restitutionEnd.x,rail.restitutionEnd.y);
          space.push({x:(lo.x+hi.x)/2,y:lo.y,width:Math.abs(hi.x-lo.x)+7,height:8});
        }
        for(const l of visible){
          if(l.text.startsWith('b=')){
            ctx.save();ctx.font=l.font;const half=ctx.measureText(l.text).width/2;ctx.restore();
            l.x=Math.max(l.x,b.x+m.len(p.radius2+.52)+half+4);
          }
          if(l.text==='m₁')l.y=Math.min(l.y,a.y-m.len(p.radius1)-16);
          if(l.text==='m₂')l.y=Math.min(l.y,b.y-m.len(p.radius2)-16);
          if(l.text==='e=0'||l.text==='e=1'){
            l.x+=(l.text==='e=0'?-1:1)*Math.max(0,20-m.len(.4));
            if(rail)l.y=Math.min(l.y,m.toScreen(rail.restitutionStart.x,rail.restitutionStart.y).y-17);
          }
        }
      }
      // Never detach a rail endpoint legend from the corresponding end.
      // Name each collinear vector on its own row even when 14 px above it
      // would sit closer to the other vector.
      if(s.t===0&&(p.mode==='collision-1d'||p.mode==='collision-2d-oblique')){
        const rail=collisionDirectControlGeometry(s,p);
        if(rail){
          const lo=m.toScreen(rail.restitutionStart.x,rail.restitutionStart.y);
          const hi=m.toScreen(rail.restitutionEnd.x,rail.restitutionEnd.y);
          const spread=Math.max(0,(42*mark-(hi.x-lo.x))*.5);
          for(const l of visible)if(l.text==='e=0'||l.text==='e=1'){
            l.x=l.text==='e=0'?lo.x-spread:hi.x+spread;
            l.y=lo.y-17*mark;
          }
        }
        if(m.ppm<52){
          for(const l of visible)if(l.text==='m₂'){
            const b=m.toScreen(s.x2,s.y2);
            l.x=b.x+(p.mode==='collision-1d'?m.len(p.radius2)+26:0);
            l.y=b.y+m.len(p.radius2)+16;
          }
        }
        for(const item of d.items){
          const q=item.primitive;
          if(item.layer!=='momentumTriangle'||q.kind!=='arrow'||(q.label!=='p₁'&&q.label!=='p总'))continue;
          const markLabel=visible.find(z=>z.text===q.label);
          if(markLabel&&Math.abs(q.y1-q.y2)<1e-10&&m.ppm<82){
            const lateral=m.toScreen(q.x1,q.y1);
            markLabel.x=lateral.x-24;markLabel.y=lateral.y+(q.label==='p总'?-2:2);
          }
        }
      }
      if(vp.width>=620&&vp.height<=265){
        // On a very shallow studio the empty side bands are more legible
        // than a crowded stack on top of the momentum and control arrows.
        for(const l of visible){
          const put=(x:number,y:number)=>{l.x=x;l.y=y;};
          if(l.text.startsWith('动量矢量'))put(113,28);
          else if(l.text.startsWith('共线矢量')||l.text.startsWith('p₁+p₂'))put(113,56);
          else if(l.text.startsWith('v₁₀ input'))put(113,vp.height-24);
          else if(l.text.startsWith('v₂₀ signed'))put(vp.width-101,vp.height-24);
          else if(/^(光滑球体|未命中|擦边|瞬时冲量|内部驱动|零步行速度)/.test(l.text))put(vp.width-113,37);
        }
      }
      // First place the short, object-specific labels before the longer legend.
      const fixed=(s:string)=>['m₁','m₂','人 m₁','船 m₂','CM','e=0','e=1'].includes(s)||s.startsWith('b=');
      const priority=(l:string)=>l==='e=0'||l==='e=1'?3:l==='p₁'||l==='p总'?2:fixed(l)?1:0;
      visible.sort((a,b)=>priority(b.text)-priority(a.text));
      resolveAndDrawLabels(ctx,visible,vp.width,vp.height,space);
    }else{
      resolveAndDrawLabels(ctx,visible,vp.width,vp.height,vp.hostLabelObstacles??[]);
    }
  }
}),{fitCollisionViewport,collisionBoundsFit});
export default mechCollisionRecoilPlugin;
