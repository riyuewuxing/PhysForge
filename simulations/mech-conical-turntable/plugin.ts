import { CLASSROOM_GRAVITY as g } from '@physforge/physics-core';
import {
  classroomMarkScale,
  createWorldMapper,
  defineSimulationPlugin,
  drawGlowVectorArrow,
  resolveAndDrawLabels,
  resolveLabelBoxes,
  type CanvasLabel,
  type DiagramPrimitive,
  type LabelObstacle,
  type ParamFieldSpec,
  type TelemetryChannelSpec,
  type Viewport
} from '@physforge/sim-sdk';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  diskRadius,
  staticFeasibility,
  stepConicalTurntable,
  type ConicalTurntableParams,
  type ConicalTurntableState
} from './engine.js';
import {
  fitTurntableViewport,
  staticForceSweep,
  turntableBoundsFit,
  turntableDiagram,
  turntableForceVectors,
  turntableInitialView,
  turntablePortraitLayout,
  type TurntableRole
} from './diagram.js';
import { conicalTurntablePresets } from './presets.js';

const paramSchema: readonly ParamFieldSpec<ConicalTurntableParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '圆周动力学模型',
    options: [
      { label: '水平圆盘双物块轻绳临界', value: 'turntable-dual' },
      { label: '圆锥摆空间稳定转动', value: 'conical-pendulum' }
    ],
    defaultValue: 'turntable-dual'
  },
  { key: 'omega', kind: 'number', label: '转动角速度 ω', unit: 'rad/s', min: 0, max: 6, step: 0.02, defaultValue: 1.7 },
  { key: 'massA', kind: 'number', label: '物块 A / 摆球 mA', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
  { key: 'massB', kind: 'number', label: '物块 B mB', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 2 },
  { key: 'radiusA', kind: 'number', label: 'A 半径 rA', unit: 'm', min: 0.2, max: 1.2, step: 0.1, defaultValue: 0.6 },
  { key: 'radiusB', kind: 'number', label: 'B 半径 rB', unit: 'm', min: 0.8, max: 2.4, step: 0.1, defaultValue: 1.5 },
  { key: 'mu', kind: 'number', label: '摩擦因数 μ（动静暂同）', unit: '', min: 0, max: 0.8, step: 0.05, defaultValue: 0.3 },
  { key: 'pendulumLength', kind: 'number', label: '圆锥摆长 L', unit: 'm', min: 0.6, max: 2.5, step: 0.1, defaultValue: 1.5 }
];


const diskChannels:readonly TelemetryChannelSpec[]=[
  {key:'tensionN',label:'绳张力 T',unit:'N',color:'#38bdf8'},
  {key:'frictionAN',label:'A 向内摩擦分量 fA',unit:'N',color:'#4ade80'},
  {key:'frictionBN',label:'B 向内摩擦分量 fB',unit:'N',color:'#f472b6'},
  {key:'kineticEnergy',label:'地面系总动能',unit:'J',color:'#38bdf8'},
  {key:'heat',label:'摩擦热 Q',unit:'J',color:'#fbbf24'},
  {key:'diskWork',label:'盘面做功 W',unit:'J',color:'#a78bfa'}
];
const coneChannels:readonly TelemetryChannelSpec[]=[
  {key:'tensionN',label:'真实绳张力 T',unit:'N',color:'#38bdf8'},
  {key:'coneAngleDeg',label:'真实圆锥半顶角 θ',unit:'°',color:'#fbbf24'}
];
const format=(x:number|null)=>x===null?'\\text{不存在}':x.toFixed(3);
const staticADominantDisk=(p:ConicalTurntableParams,s:ConicalTurntableState)=>
  p.mode==='turntable-dual'&&!s.slippingOut&&p.massA*p.radiusA>p.massB*p.radiusB;

const translateTurntablePrimitive=(q:DiagramPrimitive,dx:number,dy:number):DiagramPrimitive=>{
  switch(q.kind){
    case 'line':case 'arrow':return {...q,x1:q.x1+dx,y1:q.y1+dy,x2:q.x2+dx,y2:q.y2+dy};
    case 'circle':case 'arc':case 'block':return {...q,cx:q.cx+dx,cy:q.cy+dy};
    case 'polyline':case 'trajectory':return {...q,points:q.points.map(pt=>({x:pt.x+dx,y:pt.y+dy}))};
    case 'text':return {...q,x:q.x+dx,y:q.y+dy};
    default:return q;
  }
};

// A below-threshold shaft remains to scale (not painted). Expose direction
// through text only, using the same zero tolerance as force-vector creation.
export function dominantAWeakBForceCue(p:ConicalTurntableParams,s:ConicalTurntableState,shaftPx:number):string|null{
  if(!staticADominantDisk(p,s)||!(shaftPx>0&&shaftPx<=4)||Math.abs(s.frictionBN)<=1e-10)return null;
  return s.frictionBN<0?'f_B 向外':'f_B 向内';
}
function renderTurntableCanvas(ctx:CanvasRenderingContext2D,s:ConicalTurntableState,p:ConicalTurntableParams,vp:Viewport,layers:ReadonlySet<string>,autoFbd=false,components=false){
    const m=createWorldMapper(vp),raw=turntableDiagram(s,p),portrait=turntablePortraitLayout(p,vp),paper=vp.theme==='projector';
    const d=portrait?{...raw,items:raw.items.map(item=>{
      const offset=item.layer==='sweep'?{x:portrait.plotOffsetX,y:portrait.plotOffsetY}:{x:0,y:portrait.bodyOffsetY};
      let primitive=translateTurntablePrimitive(item.primitive,offset.x,offset.y);
      if(primitive.kind==='text'&&item.layer==='sweep'&&primitive.text==='初始半径下静态可行域 · f,T–ω²')primitive={...primitive,text:'静态可行域'};
      return {...item,primitive};
    })}:raw;
    const mark=classroomMarkScale(vp.width,vp.height);
    const fontPx=Math.round(13*mark),boldPx=Math.round(13.5*mark);
    const pillBg=paper?'rgba(248,250,252,0.88)':'rgba(15,23,42,0.84)';
    const colors:Record<TurntableRole,string>=paper
      ?{disk:'#e2e8f0',rim:'#334155',guide:'#64748b',rope:'#334155','block-a':'#0369a1','block-b':'#be185d','friction-a':'#166534','friction-b':'#be185d',tension:'#075985',velocity:'#7c3aed',ink:'#0f172a',event:'#b45309','plot-axis':'#475569','plot-limit':'#64748b',gravity:'#92400e',net:'#166534',bob:'#b45309',orbit:'#475569','top-bob':'#b45309',pivot:'#0f172a'}
      :{disk:'#25354a',rim:'#bac7d3',guide:'#64748b',rope:'#d6e5ef','block-a':'#38bdf8','block-b':'#f472b6','friction-a':'#4ade80','friction-b':'#f472b6',tension:'#38bdf8',velocity:'#c4b5fd',ink:'#e2e8f0',event:'#fbbf24','plot-axis':'#94a3b8','plot-limit':'#64748b',gravity:'#fbbf24',net:'#4ade80',bob:'#fbbf24',orbit:'#94a3b8','top-bob':'#fbbf24',pivot:'#cbd5e1'};
    const labels:CanvasLabel[]=[],blockLabels:CanvasLabel[]=[];
    const labelAnchors=new Map<string,{x:number;y:number}>();
    const obstacles:LabelObstacle[]=[...(vp.hostLabelObstacles??[])];
    const forceVectors=autoFbd?turntableForceVectors(s,p):[];
    const maxForce=Math.max(1e-24,...forceVectors.map(f=>Math.hypot(f.force.x,f.force.y)));
    const forceScale=Math.min(78*mark,Math.max(32*mark,.48*m.len(p.mode==='turntable-dual'?diskRadius(p):p.pendulumLength)))/maxForce;
    const reserve=(a:{x:number;y:number},b:{x:number;y:number})=>{const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/8));for(let j=0;j<=n;j++){const t=j/n;obstacles.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,width:10*mark,height:10*mark});}};

    // Subtle physical backdrops & 3D cone / plot helpers
    if(p.mode==='turntable-dual'){
      const R=diskRadius(p);
      const plotX=portrait?.plotOffsetX??0,plotY=portrait?.plotOffsetY??0;
      if(layers.has('sweep')){
        const tl=m.toScreen(1.16*R+plotX,1.02*R+plotY),br=m.toScreen(3.86*R+plotX,-.96*R+plotY);
        ctx.save();
        ctx.fillStyle=paper?'rgba(241,245,249,0.72)':'rgba(15,23,42,0.52)';
        ctx.strokeStyle=paper?'rgba(100,116,139,0.28)':'rgba(148,163,184,0.22)';
        ctx.lineWidth=1.2*mark;
        ctx.beginPath();ctx.roundRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y,12*mark);ctx.fill();ctx.stroke();
        // Legend swatches next to T, fA, fB
        const q=staticForceSweep(p),x0=1.46*R,x1=3.68*R,y0=-.72*R,y1=.72*R,yr=Math.max(1,q.yMax-q.yMin),bottom=q.yMin-.10*yr,top=q.yMax+.10*yr;
        const at=(x:number,y:number)=>({x:x0+(x1-x0)*x/q.xMax+plotX,y:y0+(y1-y0)*(y-bottom)/(top-bottom)+plotY});
        for(const [idx,[role,dashed]] of ([['tension',false],['friction-a',true],['friction-b',false]] as const).entries()){
          const lx=m.toScreen(x0+.26*R+idx*.67*R+plotX,.89*R+plotY);
          ctx.strokeStyle=colors[role];ctx.lineWidth=2.2*mark;ctx.setLineDash(dashed?[4*mark,3*mark]:[]);
          ctx.beginPath();ctx.moveTo(lx.x-10*mark,lx.y);ctx.lineTo(lx.x+6*mark,lx.y);ctx.stroke();ctx.setLineDash([]);
        }
        // Highlight current operating point on static sweep curves
        if(!s.slippingOut&&p.omega**2<=q.xMax){
          const sf=staticFeasibility(p);
          if(sf.feasible){
            for(const [val,role] of [[sf.tensionN!, 'tension'],[sf.frictionAN!, 'friction-a'],[sf.frictionBN!, 'friction-b']] as const){
              const pt=at(p.omega**2,val),sc=m.toScreen(pt.x,pt.y);
              ctx.fillStyle=colors[role];ctx.beginPath();ctx.arc(sc.x,sc.y,4.2*mark,0,Math.PI*2);ctx.fill();
              ctx.strokeStyle=paper?'#fff':'#0f172a';ctx.lineWidth=1.4*mark;ctx.stroke();
            }
          }
        }
        ctx.restore();
      }
    }else{
      const L=p.pendulumLength,pivot={x:0,y:1.1};
      if(layers.has('turntable')){
        const pL=m.toScreen(-.28*L,1.1),pR=m.toScreen(.28*L,1.1);
        ctx.save();ctx.strokeStyle=colors.rim;ctx.lineWidth=3*mark;ctx.beginPath();ctx.moveTo(pL.x,pL.y);ctx.lineTo(pR.x,pR.y);ctx.stroke();
        ctx.strokeStyle=paper?'rgba(71,85,105,0.35)':'rgba(148,163,184,0.30)';ctx.lineWidth=1.2*mark;
        for(let k=0;k<=6;k++){const x=pL.x+(pR.x-pL.x)*k/6;ctx.beginPath();ctx.moveTo(x,pL.y);ctx.lineTo(x+5*mark,pL.y-6*mark);ctx.stroke();}
        ctx.restore();
      }
      if(s.rotatingCone&&layers.has('construction')&&s.rA>1e-3){
        const pv=m.toScreen(pivot.x,pivot.y),lEdge=m.toScreen(-s.rA,s.a.y),rEdge=m.toScreen(s.rA,s.a.y),ec=m.toScreen(0,s.a.y);
        ctx.save();
        ctx.strokeStyle=paper?'rgba(100,116,139,0.34)':'rgba(148,163,184,0.28)';
        ctx.lineWidth=1.3*mark;ctx.setLineDash([4*mark,4*mark]);
        ctx.beginPath();ctx.moveTo(pv.x,pv.y);ctx.lineTo(lEdge.x,lEdge.y);ctx.moveTo(pv.x,pv.y);ctx.lineTo(rEdge.x,rEdge.y);ctx.stroke();
        const rx=Math.max(1,m.len(s.rA)),ry=Math.max(2,rx*.18);
        ctx.beginPath();ctx.ellipse(ec.x,ec.y,rx,ry,0,0,Math.PI*2);ctx.stroke();
        ctx.setLineDash([]);ctx.restore();
      }
    }

    // Detect collinear friction & tension on the same block so both arrows remain readable
    const collinearFlip=new Set<number>();
    if(p.mode==='turntable-dual'&&(layers.has('forces')||autoFbd)){
      const forceItems=d.items.map((it,idx)=>({it,idx})).filter(x=>x.it.layer==='forces'&&x.it.primitive.kind==='arrow');
      for(let i=0;i<forceItems.length;i++){
        for(let j=i+1;j<forceItems.length;j++){
          const a=forceItems[i]!.it.primitive,b=forceItems[j]!.it.primitive;
          if(a.kind==='arrow'&&b.kind==='arrow'&&Math.hypot(a.x1-b.x1,a.y1-b.y1)<1e-6){
            const la=Math.hypot(a.x2-a.x1,a.y2-a.y1),lb=Math.hypot(b.x2-b.x1,b.y2-b.y1);
            if(la>1e-6&&lb>1e-6&&((a.x2-a.x1)*(b.x2-b.x1)+(a.y2-a.y1)*(b.y2-b.y1))/(la*lb)>0.92){
              collinearFlip.add(forceItems[i]!.idx);
            }
          }
        }
      }
    }

    for(const [i,{primitive:q,role,layer}] of d.items.entries()){
      if(layer!=='always'&&!layers.has(layer)&&!(layer==='forces'&&autoFbd))continue;
      const color=colors[role];ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;
      ctx.lineWidth=(role==='rim'?3:role==='rope'?2.6:role==='guide'?1.6:1.9)*mark;
      if(q.kind==='line'){
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);
        ctx.setLineDash(q.dashed?[5*mark,5*mark]:[]);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
      }else if(q.kind==='arrow'){
        let a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);
        const force=autoFbd&&layer==='forces'?forceVectors.find(f=>f.label===q.label):undefined;
        if(force)b={x:a.x+forceScale*force.force.x,y:a.y-forceScale*force.force.y};
        const dx=b.x-a.x,dy=b.y-a.y,lenPx=Math.hypot(dx,dy);
        if(lenPx>(autoFbd&&force?1:4)){
          const ux=dx/lenPx,uy=dy/lenPx;
          if(collinearFlip.has(i)){
            const shift=5*mark;
            a={x:a.x-uy*shift,y:a.y+ux*shift};
            b={x:b.x-uy*shift,y:b.y+ux*shift};
          }
          if(autoFbd&&force){
            reserve(a,b);
            if(components&&Math.abs(dx)>8&&Math.abs(dy)>8){ctx.save();ctx.strokeStyle=colors.guide;ctx.lineWidth=mark;ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(a.x,a.y);ctx.lineTo(a.x,b.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();}
          }
          if(paper){
            ctx.lineWidth=2.6*mark;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
            const ang=Math.atan2(b.y-a.y,b.x-a.x),tip=Math.min(10.5*mark,lenPx*.46);
            ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(ang-.42),b.y-tip*Math.sin(ang-.42));ctx.lineTo(b.x-tip*Math.cos(ang+.42),b.y-tip*Math.sin(ang+.42));ctx.closePath();ctx.fill();
          }else{
            drawGlowVectorArrow(ctx,a.x,a.y,b.x,b.y,color,2.8*mark,10.5*mark);
          }
          if(q.label){
            const ang=Math.atan2(b.y-a.y,b.x-a.x);
            const side=collinearFlip.has(i)?-1:1;
            const offset=15*mark;
            if(p.mode==='turntable-dual')labelAnchors.set('arrow-'+i,{x:(a.x+b.x)/2,y:(a.y+b.y)/2});
            labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+side*Math.sin(ang)*offset,y:(a.y+b.y)/2-side*Math.cos(ang)*offset,text:force?`${p.mode==='conical-pendulum'&&s.rotatingCone&&q.label==='T'?'T (投影)':q.label} = ${Math.hypot(force.force.x,force.force.y).toFixed(2)} N`:(p.mode==='conical-pendulum'&&s.rotatingCone&&q.label==='T'?'T (投影)':q.label),color,font:`bold ${boldPx}px system-ui, "Noto Sans CJK SC", sans-serif`,bgColor:pillBg});
          }
        }else if(role==='friction-b'){
          const cue=dominantAWeakBForceCue(p,s,lenPx);
          if(cue){
            const ux=dx/lenPx,uy=dy/lenPx,side=collinearFlip.has(i)?-1:1,offset=17*mark;
            labelAnchors.set('arrow-'+i,a);
            labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+side*uy*offset,y:(a.y+b.y)/2-side*ux*offset,
              text:cue,color,font:`bold ${boldPx}px system-ui, "Noto Sans CJK SC", sans-serif`,bgColor:pillBg});
          }
        }
      }else if(q.kind==='circle'||q.kind==='arc'){
        const c=m.toScreen(q.cx,q.cy),r=m.len(q.r);ctx.setLineDash(q.dashed?[5*mark,5*mark]:[]);
        if(q.kind==='circle'&&q.fill&&(role==='bob'||role==='top-bob'||role==='pivot')){
          const radius=Math.max(3*mark,r)+5*mark;obstacles.push({x:c.x,y:c.y,width:2*radius,height:2*radius});
        }
        if(q.kind==='circle'&&q.fill&&role==='disk'){
          if(!paper){const grad=ctx.createRadialGradient(c.x-.24*r,c.y-.32*r,.04*r,c.x,c.y,r);grad.addColorStop(0,'#394d63');grad.addColorStop(.76,'#233346');grad.addColorStop(1,'#152235');ctx.fillStyle=grad;}
          ctx.beginPath();ctx.arc(c.x,c.y,Math.max(2,r),0,Math.PI*2);ctx.fill();
          // Concentric reference rings + CCW rotation arrow
          ctx.strokeStyle=paper?'rgba(100,116,139,0.22)':'rgba(148,163,184,0.16)';ctx.lineWidth=1.1*mark;ctx.setLineDash([4*mark,4*mark]);
          for(const rr of [p.radiusA,p.radiusB]){const pr=m.len(rr);if(pr>8){ctx.beginPath();ctx.arc(c.x,c.y,pr,0,Math.PI*2);ctx.stroke();}}
          ctx.setLineDash([]);
          const arcR=r*.86,arcEnd=-Math.PI*.12;
          ctx.strokeStyle=paper?'rgba(3,105,161,0.50)':'rgba(56,189,248,0.52)';ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=1.6*mark;
          ctx.beginPath();ctx.arc(c.x,c.y,arcR,-Math.PI*.36,arcEnd,false);ctx.stroke();
          const ax=c.x+arcR*Math.cos(arcEnd),ay=c.y+arcR*Math.sin(arcEnd),tang=arcEnd+Math.PI/2,ah=6*mark;
          ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax-ah*Math.cos(tang-.45),ay-ah*Math.sin(tang-.45));ctx.lineTo(ax-ah*Math.cos(tang+.45),ay-ah*Math.sin(tang+.45));ctx.closePath();ctx.fill();
          ctx.restore();continue;
        }
        if(q.kind==='circle'&&q.fill&&(role==='bob'||role==='top-bob')&&!paper){ctx.shadowBlur=12;ctx.shadowColor=color;}
        ctx.beginPath();ctx.arc(c.x,c.y,q.kind==='circle'&&q.fill?Math.max(3*mark,r):r,q.kind==='arc'?-q.startAngle:0,q.kind==='arc'?-q.endAngle:2*Math.PI,q.kind==='arc');
        if(q.kind==='circle'&&q.fill)ctx.fill();else ctx.stroke();
      }else if(q.kind==='block'){
        const c=m.toScreen(q.cx,q.cy),w=Math.max(14*mark,m.len(q.width)),h=Math.max(14*mark,m.len(q.height));
        obstacles.push({x:c.x,y:c.y,width:w+8*mark,height:h+8*mark});
        if(!paper){const grad=ctx.createLinearGradient(c.x-w/2,c.y-h/2,c.x+w/2,c.y+h/2);grad.addColorStop(0,'#e2e8f0');grad.addColorStop(.35,color);grad.addColorStop(1,role==='block-a'?'#075985':'#9d174d');ctx.fillStyle=grad;ctx.shadowBlur=8;ctx.shadowColor=color;}
        ctx.fillRect(c.x-w/2,c.y-h/2,w,h);ctx.shadowBlur=0;ctx.strokeRect(c.x-w/2,c.y-h/2,w,h);
      }else if(q.kind==='polyline'||q.kind==='trajectory'){
        ctx.lineWidth=2.4*mark;ctx.setLineDash(q.dashed?[6*mark,4*mark]:[]);ctx.beginPath();q.points.forEach((pt,j)=>{const c=m.toScreen(pt.x,pt.y);if(j===0)ctx.moveTo(c.x,c.y);else ctx.lineTo(c.x,c.y);});ctx.stroke();
      }else if(q.kind==='text'){
        const c=m.toScreen(q.x,q.y);
        const isBlockLabel=q.text==='A'||q.text==='B';
        const coneSemanticGuide=!paper&&p.mode==='conical-pendulum'&&role==='guide'&&
          (q.text==='θ 真倾角'||q.text==='r=L sinθ');
        const labelInk=coneSemanticGuide?'#cbd5e1':color;
        if(isBlockLabel&&p.mode==='turntable-dual')labelAnchors.set('text-'+i,m.toScreen(q.text==='A'?s.a.x:s.b.x,q.text==='A'?s.a.y:s.b.y));
        (isBlockLabel&&p.mode==='turntable-dual'?blockLabels:labels).push({id:'text-'+i,x:c.x,y:c.y,text:q.text,color:labelInk,font:`${isBlockLabel?'bold ':''}${fontPx}px system-ui, "Noto Sans CJK SC", sans-serif`,bgColor:pillBg});
      }
      ctx.restore();
    }
    const visible=(l:CanvasLabel)=>l.x>=0&&l.x<=vp.width&&l.y>=0&&l.y<=vp.height;
    if(p.mode!=='turntable-dual'){
      resolveAndDrawLabels(ctx,labels.filter(visible),vp.width,vp.height,obstacles);
    }else{
      // Preserve the identity of the two physical bodies before placing
      // force captions. A relocated caption is connected to its actual
      // object/arrow, never left as an ambiguous floating label.
      ctx.save();
      const boxes=resolveLabelBoxes([...blockLabels,...labels].filter(visible).map(l=>({...l,height:Math.ceil(22*mark)})),(text,font)=>{
        ctx.font=font??'600 13px system-ui, sans-serif';return ctx.measureText(text).width;
      },vp.width,vp.height,obstacles);
      for(const box of boxes){
        const anchor=labelAnchors.get(box.id);if(!anchor)continue;
        const dx=box.x-anchor.x,dy=box.y-anchor.y,distance=Math.hypot(dx,dy);
        if(distance<=38*mark)continue;
        // Terminate the thin leader at the nearest label-box boundary;
        // no arrowhead and no physical scale, unlike a force/velocity.
        const t=Math.min(1,(box.width/2)/Math.max(1e-12,Math.abs(dx)),(box.height/2)/Math.max(1e-12,Math.abs(dy)));
        const end={x:box.x-dx*t,y:box.y-dy*t};
        ctx.strokeStyle=paper?'rgba(100,116,139,0.64)':'rgba(148,163,184,0.64)';
        ctx.lineWidth=1*mark;ctx.setLineDash([2*mark,3*mark]);
        ctx.beginPath();ctx.moveTo(anchor.x,anchor.y);ctx.lineTo(end.x,end.y);ctx.stroke();
      }
      ctx.setLineDash([]);ctx.textAlign='center';ctx.textBaseline='middle';
      for(const box of boxes){
        ctx.font=box.font??'600 13px system-ui, sans-serif';
        if(box.bgColor){ctx.fillStyle=box.bgColor;ctx.beginPath();ctx.roundRect(box.x-box.width/2,box.y-box.height/2,box.width,box.height,6);ctx.fill();}
        ctx.fillStyle=box.color;ctx.fillText(box.text,box.x,box.y);
      }
      ctx.restore();
    }
  }

// Fit only verified classroom surfaces. Natural fields remain scrollable on a short shelf;
// the actual pivot/camera guard makes unrelated zoom/pan views use the native fallback.
function conicalConditionsShelf(v:Viewport){
  const {width:w,height:h}=v,y=createWorldMapper(v).toY(1.1);
  if(w>=380&&w<=410&&h>=605&&y>=235)return {x:8,y:125,top:143,bottom:211,editorWidth:190};
  if(w>=358&&w<=382&&h>=323&&h<=345&&Math.abs(y-h*.33)<12)
    return {x:6,y:134,top:30,bottom:98,editorWidth:190};
  if(w>=650&&w<=710&&h>=380&&h<=418&&Math.abs(y-h*.33)<14)
    return {x:6,y:72,top:90,bottom:166,editorWidth:195};
  if(w>=970&&w<=1080&&h>=720&&h<=800&&Math.abs(y-h*.40)<25)
    return {x:6,y:202,top:66,bottom:184,editorWidth:218};
  return undefined;
}
export const mechConicalTurntablePlugin=Object.assign(defineSimulationPlugin<ConicalTurntableParams,ConicalTurntableState>({
  meta:{id:'mech-conical-turntable',title:'圆盘与摆',textbookRef:'人教版 必修第二册 第六章 第2–3节',curriculumTags:['物理观念','科学思维'],difficulty:'压轴专题',version:'2.0.0'},
  defaultView:{minScale:.001,scale:(p,v)=>turntableInitialView(createInitialState(p),p,v).scale,offsetRatioX:(p,v)=>turntableInitialView(createInitialState(p),p,v).offsetRatioX,offsetRatioY:(p,v)=>turntableInitialView(createInitialState(p),p,v).offsetRatioY},
  paramSchema,presets:conicalTurntablePresets,
  getParamFields:p=>paramSchema.filter(f=>p.mode==='turntable-dual'?f.key!=='pendulumLength':!['massB','radiusA','radiusB','mu'].includes(f.key)),
  engine:{createInitialState,step:stepConicalTurntable,computeObservables,checkInvariants},
  layers:[{id:'turntable',label:'实际圆盘 / 摆线与俯视',defaultVisible:true},{id:'forces',label:'实际受力矢量（同力标尺）',defaultVisible:true},{id:'construction',label:'几何与相对速度构造',defaultVisible:true},{id:'sweep',label:'静态可行域 f,T–ω² 图',defaultVisible:true}],
  telemetryChannels:[...diskChannels,...coneChannels.filter(c=>c.key!=='tensionN')],
  getTelemetryChannels:p=>p.mode==='turntable-dual'?diskChannels:coneChannels,
  // Scalar groups expose only independent operating conditions. Radii/length remain
  // object-local geometric handles so the host does not show duplicate controls.
  getDirectScalarGroups:(p,vp)=>p.mode==='turntable-dual'?[{
    id:'turntable-operating-conditions',label:'圆盘初始条件',keys:['omega','massA','massB','mu'],
    position:{x:0,y:-.78*diskRadius(p)},requiredLayer:'turntable'
  }]:[{
    id:'conical-pendulum-operating-conditions',label:'摆的初始条件',keys:['omega','massA'],
    position:{x:0,y:1.1},requiredLayer:'turntable',
    // On a tall portrait presentation keep the two native conditions in a
    // scrollable field-height shelf between title and actual pendulum pivot.
    ...(vp?{ownerLane:conicalConditionsShelf(vp)}:{})
  }],
  getControlHandles:(s,p)=>{
    if(!Number.isFinite(s.t)||s.t!==0)return [];
    const finitePoint=(q:{x:number;y:number})=>Number.isFinite(q.x)&&Number.isFinite(q.y);
    const snapRadius=(r:number,min:number,max:number)=>Number((Math.round(Math.max(min,Math.min(max,r))*10)/10).toFixed(1));
    if(p.mode==='conical-pendulum'){
      const origin={x:0,y:1.1};
      if(!finitePoint(s.a)||!Number.isFinite(p.pendulumLength))return [];
      return [{
        id:'length',label:'L='+p.pendulumLength.toFixed(1)+'m',position:s.a,origin,
        hitSegment:{from:origin,to:s.a},requiredLayer:'turntable',
        handleKind:'radius',color:'#fbbf24',
        onDrag:(wp):Record<string,number>=>{
          if(!finitePoint(wp))return {};
          const raw=Math.hypot(wp.x-origin.x,wp.y-origin.y);
          return Number.isFinite(raw)?{pendulumLength:snapRadius(raw,.6,2.5)}:{};
        }
      }];
    }
    const origin={x:0,y:0};
    if(!finitePoint(s.a)||!finitePoint(s.b)||!Number.isFinite(p.radiusA)||!Number.isFinite(p.radiusB))return [];
    return [{
      id:'radius-a',label:'rA='+p.radiusA.toFixed(1)+'m',position:s.a,origin,
      hitSegment:{from:origin,to:s.a},requiredLayer:'construction',
      handleKind:'radius',color:'#38bdf8',
      onDrag:(wp):Record<string,number>=>{
        if(!finitePoint(wp))return {};
        const raw=Math.hypot(wp.x,wp.y);
        return Number.isFinite(raw)?{radiusA:snapRadius(raw,.2,1.2)}:{};
      }
    },{
      id:'radius-b',label:'rB='+p.radiusB.toFixed(1)+'m',position:s.b,origin,
      hitSegment:{from:origin,to:s.b},requiredLayer:'construction',
      handleKind:'radius',color:'#f472b6',
      onDrag:(wp):Record<string,number>=>{
        if(!finitePoint(wp))return {};
        const raw=Math.hypot(wp.x,wp.y);
        return Number.isFinite(raw)?{radiusB:snapRadius(raw,.8,2.4)}:{};
      }
    }];
  },
  getForceVectors:turntableForceVectors,
  referenceFrames:[{id:'turntable',label:'A / 摆球平移参考系',description:'只作坐标平移，不宣称惯性系。',getOrigin:s=>s.a,getVelocity:s=>s.va}],
  sceneSerializer:{exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'mech-conical-turntable',title:'圆盘临界与圆锥摆',params}),importScene:dsl=>dsl.params as Partial<ConicalTurntableParams>},
  exportDiagramIR:(s,p,opts)=>{
    const d=turntableDiagram(s,p,opts);
    const R=diskRadius(p);
    const crowdedTick=d.items.find(i=>i.layer==='sweep'&&i.primitive.kind==='text'&&i.primitive.text==='ω2²')?.primitive;
    const primitives=d.items.filter(i=>i.role!=='disk').flatMap(({primitive:q,role,layer}):DiagramPrimitive[]=>{
      if(p.mode!=='turntable-dual')return [q];
      // Sliding disks already have an external name for each mass. At release
      // both force shafts pass through the block centres, so do not print a
      // second copy of A/B underneath the vector ink.
      // Both static A-dominant and balanced lessons project true force shafts
      // through these centres. Keep the inner labels when forces are hidden.
      const balancedStatic=!s.slippingOut&&s.omega3===null;
      const staticShafts=(staticADominantDisk(p,s)||balancedStatic)&&s.tensionN>1e-12&&opts?.showForceLabels!==false;
      if((s.slippingOut||staticShafts)&&q.kind==='block'&&(role==='block-a'||role==='block-b')){
        const {label,...shape}=q;
        return [shape];
      }
      if(layer==='sweep'&&role==='event'&&q.kind==='text'&&q.text==='无静态解'){
        // The unavailable interval shares its left boundary with the printed curve labels.
        return [{...q,y:.30*R}];
      }
      if(layer==='sweep'&&q===crowdedTick&&q.kind==='text'&&d.items.some(i=>
        i.layer==='sweep'&&i.primitive.kind==='text'&&
        (i.primitive.text==='ω1²'||i.primitive.text==='ω3²')&&Math.abs(i.primitive.x-q.x)<.14*R
      )){
        // Stagger a crowded printed tick; dashed boundary x positions do not move.
        return [{...q,y:q.y-.12*R}];
      }
      if(layer==='forces'&&q.kind==='arrow'&&q.label&&(role==='friction-a'||role==='friction-b')){
        // An export-only caption lane leaves the vector shaft and head untouched.
        const {label,...arrow}=q;
        return [arrow,{kind:'text',x:(q.x1+q.x2)/2,y:(q.y1+q.y2)/2+.30*R,text:label,align:'middle'}];
      }
      return [q];
    });
    return {width:960,height:560,viewBox:d.bounds,title:p.mode==='turntable-dual'?'双物块圆盘 · 真实位置与静态可行域':'圆锥摆 · 截面正投影与同相位俯视',primitives};
  },
  formatFormulas:(s,p)=>p.mode==='conical-pendulum'?[{id:'cone-condition',label:s.rotatingCone?'非零半径圆锥摆':'竖直静止支（无实际周期）',latex:s.rotatingCone?'\\begin{gathered}T\\cos\\theta=mg\\\\r=L\\sin\\theta\\\\T\\sin\\theta=m\\omega^2r\\end{gathered}':'\\begin{gathered}\\omega\\le\\sqrt{g/L}\\\\\\theta=0\\\\T=mg\\end{gathered}',substitutedLatex:'\\begin{gathered}\\theta='+s.coneAngleDeg.toFixed(3)+'^\\circ\\\\T='+s.tensionN.toFixed(3)+'\\,\\mathrm{N}\\end{gathered}'}]:[
    {id:'static-feasibility',label:'张力下界 / 上界（N）',latex:'\\begin{gathered}\\scriptstyle T_{\\min}\\!=\\!\\max(0,Q_A\\!-\\!F_A,Q_B\\!-\\!F_B)\\\\\\scriptstyle T_{\\max}\\!=\\!\\min(Q_A\\!+\\!F_A,Q_B\\!+\\!F_B)\\end{gathered}',substitutedLatex:s.staticTMin.toFixed(3)+'\\;'+s.staticTMax.toFixed(3)},
    {id:'critical-omegas',label:'ω₁ / ω₂ / ω₃（rad/s）',latex:s.omega3===null?'\\begin{gathered}m_Br_B=m_Ar_A\\\\[-2pt]\\text{无有限失稳阈值}\\end{gathered}':'\\begin{gathered}\\scriptstyle D=m_Br_B-m_Ar_A\\\\[-2pt]\\scriptstyle r_D=\\frac{|D|}{m_A+m_B}\\\\[-2pt]\\omega_3=\\sqrt{\\mu g/r_D}\\end{gathered}',substitutedLatex:format(s.omega1)+'\\;'+format(s.omega2)+'\\;'+format(s.omega3)},
    ...(s.slippingOut?[{id:'kinetic-ledger',label:'ΔK / (W_d−Q)（J）',latex:'K-K_0=W_d-Q',substitutedLatex:(s.kineticEnergy-s.initialEnergy).toFixed(3)+'\\;'+(s.diskWork-s.heat).toFixed(3)}]:[])
  ],
  renderCanvas:(ctx,s,p,vp,layers)=>renderTurntableCanvas(ctx,s,p,vp,layers)
}),{fitTurntableViewport,turntableBoundsFit,renderTurntableCanvas});
export default mechConicalTurntablePlugin;
