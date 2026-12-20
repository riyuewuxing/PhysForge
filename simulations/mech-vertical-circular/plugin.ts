import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import { verticalCircularStoryDecks } from './storyDecks.js';
import { createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, resolveLabelBoxes, type ParamFieldSpec, type Viewport, type ControlHandle, type ParamValue } from '@physforge/sim-sdk';
import { verticalDiagram,verticalForceVectors,verticalInitialView,fitVerticalViewport,verticalBoundsFit,type VerticalRole } from './diagram.js';
import { flightSegmentBox,placeFlightContext,type FlightBox } from './flightContext.js';
import { placeReleaseInset,releaseInsetGeometry } from './releaseInset.js';
import { verticalVelocityGlyph } from './velocityGlyph.js';
import { verticalCircularPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepVerticalCircular,
  type VerticalCircularParams,
  type VerticalCircularState
} from './engine.js';

// The native range must be able to represent both endpoints and every handle result.
const TRACK_RADIUS_INPUT = { min: 0.8, max: 2.5, step: 0.1 } as const;
const paramSchema: readonly ParamFieldSpec<VerticalCircularParams>[] = [
  {
    key: 'trackMode',
    kind: 'select',
    label: '轨道/约束类型',
    options: [
      { label: '外凸光滑半球面 (单边脱离)', value: 'outer-dome' },
      { label: '竖直内圆轨道 / 轻绳 (单边脱离)', value: 'inner-loop' },
      { label: '刚性轻杆 / 双轨管道 (不脱轨)', value: 'light-rod' }
    ],
    defaultValue: 'outer-dome'
  },
  { key: 'mass', kind: 'number', label: '质点质量 m', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
  { key: 'radius', kind: 'number', label: '圆弧半径 R', unit: 'm', ...TRACK_RADIUS_INPUT, defaultValue: 1.6 },
  { key: 'vLaunch', kind: 'number', label: '初始切向速率 v₀', unit: 'm/s', min: 0, max: 12, step: 0.01, defaultValue: 0.01 },
  { key: 'startAngleDeg', kind: 'number', label: '半球微扰起始角 θ₀', unit: '°', min: 0, max: 30, step: 0.5, defaultValue: 0.5 }
];


const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "critical-speed",
    "title": "内圆轨道最低点临界初速",
    "latex": "v_{0,\\rm crit}=\\sqrt{5g\\htmlClass{pf-live-var}{\\htmlData{param=radius}{R}}}",
    "bindings": [
      {
        "tokenKey": "radius",
        "paramKey": "radius",
        "label": "圆弧半径 R",
        "unit": "m",
        "min": 0.8,
        "max": 2.5,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "trackMode": [
        "inner-loop"
      ]
    }
  },
  {
    "id": "dome-initial-normal",
    "title": "外凸半球起始接触条件（所需反力非负）",
    "latex": "N_0=\\htmlClass{pf-live-var}{\\htmlData{param=mass}{m}}\\left(g\\cos \\htmlClass{pf-live-var}{\\htmlData{param=startAngleDeg}{\\theta_0}}-\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=vLaunch}{v_0}}^2}{\\htmlClass{pf-live-var}{\\htmlData{param=radius}{R}}}\\right)",
    "bindings": [
      {
        "tokenKey": "mass",
        "paramKey": "mass",
        "label": "质点质量 m",
        "unit": "kg",
        "min": 0.5,
        "max": 5,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "startAngleDeg",
        "paramKey": "startAngleDeg",
        "label": "半球微扰起始角 θ₀",
        "unit": "°",
        "min": 0,
        "max": 30,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "vLaunch",
        "paramKey": "vLaunch",
        "label": "初始切向速率 v₀",
        "unit": "m/s",
        "min": 0,
        "max": 12,
        "step": 0.01,
        "precision": 2
      },
      {
        "tokenKey": "radius",
        "paramKey": "radius",
        "label": "圆弧半径 R",
        "unit": "m",
        "min": 0.8,
        "max": 2.5,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "trackMode": [
        "outer-dome"
      ]
    }
  },
  {
    "id": "rod-radial-reaction",
    "title": "双边轻杆的径向约束力（向内为正，θ 从最高点计）",
    "latex": "F_r=\\htmlClass{pf-live-var}{\\htmlData{param=mass}{m}}\\left(\\frac{v^2}{\\htmlClass{pf-live-var}{\\htmlData{param=radius}{R}}}-g\\cos\\theta\\right)",
    "bindings": [
      {
        "tokenKey": "mass",
        "paramKey": "mass",
        "label": "质点质量 m",
        "unit": "kg",
        "min": 0.5,
        "max": 5,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "radius",
        "paramKey": "radius",
        "label": "圆弧半径 R",
        "unit": "m",
        "min": 0.8,
        "max": 2.5,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "trackMode": [
        "light-rod"
      ]
    }
  }
];
function renderVerticalCanvas(ctx:CanvasRenderingContext2D,s:VerticalCircularState,p:VerticalCircularParams,vp:Viewport,layers:ReadonlySet<string>,autoFbd=false,components=false){
    const d=verticalDiagram(s,p),m=createWorldMapper(vp),paper=vp.theme==='projector';
    const forceItems=autoFbd?verticalForceVectors(s,p):[];
    const maxForce=Math.max(1e-24,...forceItems.map(f=>Math.hypot(f.force.x,f.force.y)));
    const palette:Record<VerticalRole,string>=paper?{track:'#334155',contact:'#0369a1',free:'#92400e',velocity:'#166534',guide:'#64748b',event:'#9d174d',ball:'#be185d',gravity:'#92400e',reaction:'#075985',ink:'#0f172a'}:{track:'#cbd5e1',contact:'#38bdf8',free:'#fbbf24',velocity:'#4ade80',guide:'#94a3b8',event:'#fbbf24',ball:'#f472b6',gravity:'#fbbf24',reaction:'#38bdf8',ink:'#e2e8f0'};
    const mark=Math.max(1,Math.min(3,vp.width/1280,vp.height/720)),fontPx=Math.round(15*mark);
    const labels:Array<{id:string;x:number;y:number;text:string;color:string;font:string;height:number}>=[];
    const physicalObstacles:FlightBox[]=[...(vp.hostLabelObstacles??[])];
    // Only visible short sections of physical strokes reserve label space.
    // Segment boxes avoid treating an entire diagonal as a solid rectangle.
    const reserve=(a:{x:number;y:number},b:{x:number;y:number},pad:number)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/14));
      for(let i=0;i<n;i++){
        const q={x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n};
        const r={x:a.x+(b.x-a.x)*(i+1)/n,y:a.y+(b.y-a.y)*(i+1)/n};
        const box=flightSegmentBox(q,r,pad);
        if(box.x+box.width/2>=0&&box.x-box.width/2<=vp.width&&box.y+box.height/2>=0&&box.y-box.height/2<=vp.height)physicalObstacles.push(box);
      }
    };
    for(const [i,{primitive:q,role,layer}] of d.items.entries()){
      if(layer!=='always'&&!layers.has(layer)&&!(layer==='forces'&&autoFbd))continue;
      const color=palette[role];ctx.save();ctx.fillStyle=color;ctx.strokeStyle=color;
      ctx.lineWidth=(role==='track'?3.5:role==='contact'||role==='free'?2.5:1.9)*mark;
      if(q.kind==='line'||q.kind==='arrow'){
        let a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);
        const velocity=q.kind==='arrow'&&role==='velocity'?verticalVelocityGlyph(a,b,Math.max(5*mark,m.len(.047*Math.max(.4,p.radius))),mark):null;
        if(q.kind==='arrow'&&role==='velocity'&&!velocity){ctx.restore();continue;}
        if(velocity){a=velocity.start;b=velocity.end;}
        const force=autoFbd&&layer==='forces'&&q.kind==='arrow'?forceItems.find(f=>f.label===q.label):undefined;
        if(force){
          // Both force toggles share this single physical arrow. Display scale
          // is common to all force vectors and deliberately independent of v.
          const k=Math.min(78*mark,Math.max(28*mark,.55*m.len(p.radius)))/maxForce;
          b={x:a.x+k*force.force.x,y:a.y-k*force.force.y};
          if(components&&Math.abs(b.x-a.x)>8&&Math.abs(b.y-a.y)>8){
            ctx.save();ctx.strokeStyle=palette.guide;ctx.lineWidth=mark;ctx.setLineDash([4,4]);ctx.beginPath();
            ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,a.y);ctx.lineTo(b.x,b.y);ctx.moveTo(a.x,a.y);ctx.lineTo(a.x,b.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();
            reserve(a,{x:b.x,y:a.y},3*mark);reserve({x:b.x,y:a.y},b,3*mark);
            reserve(a,{x:a.x,y:b.y},3*mark);reserve({x:a.x,y:b.y},b,3*mark);
          }
        }
        const dash=velocity?.directionOnly?[5*mark,3*mark]:q.dashed?[5,5]:[];
        // A small contrast keyline distinguishes a tangent velocity from
        // the coincident track/trail, without changing its direction/scale.
        if(velocity){
          ctx.save();ctx.strokeStyle=paper?'#ffffff':'#101827';ctx.lineWidth=5*mark;
          ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.restore();
          ctx.lineWidth=2.5*mark;
        }
        ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        reserve(a,b,(q.kind==='arrow'?5:3)*mark);
        if(q.kind==='arrow'){
          const ang=Math.atan2(b.y-a.y,b.x-a.x),length=Math.hypot(b.x-a.x,b.y-a.y);
          const tip=Math.min(10*mark,.45*length);
          if(length>2){ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(ang-.4),b.y-tip*Math.sin(ang-.4));ctx.lineTo(b.x-tip*Math.cos(ang+.4),b.y-tip*Math.sin(ang+.4));ctx.closePath();ctx.fill();}
          if(q.label){const mag=force?(force.label==='Fᵣ'?s.normalForceN:Math.hypot(force.force.x,force.force.y)):0;const label=force?`${q.label} = ${Math.abs(mag)>=.01?mag.toFixed(2):mag.toExponential(2)} N`:velocity?.label??q.label;
            labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+Math.sin(ang)*20*mark,y:(a.y+b.y)/2-Math.cos(ang)*20*mark,text:label,color,font:`bold ${fontPx}px sans-serif`,height:fontPx+9*mark});}
        }
      }else if(q.kind==='arc'||q.kind==='circle'){
        const c=m.toScreen(q.cx,q.cy),r=m.len(q.r);
        ctx.setLineDash(q.dashed?[5,5]:[]);
        const start=q.kind==='arc'?-q.startAngle:0,end=q.kind==='arc'?-q.endAngle:2*Math.PI;
        // A point mass has no physical radius; this is a legible display mark.
        const drawR=q.kind==='circle'&&q.fill?Math.max((role==='ball'?5:3)*mark,r):r;
        ctx.beginPath();ctx.arc(c.x,c.y,drawR,start,end,q.kind==='arc');
        // The outer convex dome is a solid support, not an inner track or
        // a second trajectory. Fill only the interior of its existing arc;
        // the physical contact radius and all subsequent strokes stay exact.
        if(q.kind==='arc'&&role==='track'&&p.trackMode==='outer-dome'&&drawR>0){
          const surface=ctx.createLinearGradient(c.x,c.y-drawR,c.x,c.y);
          surface.addColorStop(0,paper?'#d9e4ec':'#35485b');
          surface.addColorStop(1,paper?'#f2f5f8':'#18222e');
          ctx.fillStyle=surface;ctx.fill();ctx.fillStyle=color;
        }
        if(q.kind==='circle'&&q.fill){
          physicalObstacles.push({...c,width:2*drawR+6*mark,height:2*drawR+6*mark});
          if(role==='ball'&&!paper){ctx.shadowBlur=11;ctx.shadowColor=color;}ctx.fill();
        }else{
          ctx.stroke();
          const segments=Math.max(8,Math.ceil(Math.abs(end-start)*r/18));
          // Bounds and collision checks concern only the visible curve, not
          // its empty interior. Limit the work on an extreme manual zoom.
          const n=Math.min(256,segments);
          for(let j=0;j<n;j++){
            const a=start+(end-start)*j/n,b=start+(end-start)*(j+1)/n;
            const x={x:c.x+r*Math.cos(a),y:c.y+r*Math.sin(a)},y={x:c.x+r*Math.cos(b),y:c.y+r*Math.sin(b)};
            const box=flightSegmentBox(x,y,3*mark);
            if(box.x+box.width/2>=0&&box.x-box.width/2<=vp.width&&box.y+box.height/2>=0&&box.y-box.height/2<=vp.height)physicalObstacles.push(box);
          }
        }
      }else if(q.kind==='trajectory'){
        ctx.setLineDash(q.dashed?[7,5]:[]);ctx.beginPath();q.points.forEach((pt,j)=>{const c=m.toScreen(pt.x,pt.y);if(j===0)ctx.moveTo(c.x,c.y);else ctx.lineTo(c.x,c.y);});ctx.stroke();
      }else if(q.kind==='text'){
        const c=m.toScreen(q.x,q.y);labels.push({id:'text-'+i,x:c.x,y:c.y,text:q.text,color,font:`${fontPx}px sans-serif`,height:fontPx+9*mark});
      }
      ctx.restore();
    }
    const visibleLabels=labels.filter(l=>l.x>=0&&l.x<=vp.width&&l.y>=0&&l.y<=vp.height);
    resolveAndDrawLabels(ctx,visibleLabels,vp.width,vp.height,physicalObstacles);
    // Keep the optional local-view hint out of physical strokes and ordinary labels.
    if(s.derailed&&s.release){
      const ball=m.toScreen(s.x,s.y),release=m.toScreen(s.release.x,s.release.y);
      const outside=release.x<0||release.x>vp.width||release.y<0||release.y>vp.height;
      const zoom=layers.has('track')&&(outside||m.len(p.radius)<55);
      if(zoom||(outside&&ball.x>=0&&ball.x<=vp.width&&ball.y>=0&&ball.y<=vp.height)){
        ctx.save();
        const obstacles:FlightBox[]=[...physicalObstacles,...resolveLabelBoxes(visibleLabels,(text,font)=>{
          ctx.font=font??'600 13px system-ui, sans-serif';return ctx.measureText(text).width;
        },vp.width,vp.height,physicalObstacles).map(q=>({...q,width:q.width+8,height:q.height+8}))];
        for(const {primitive:q,layer} of d.items){
          if(layer!=='always'&&!layers.has(layer)&&!(layer==='forces'&&autoFbd))continue;
          if(q.kind==='line'||q.kind==='arrow'){
            obstacles.push(flightSegmentBox(m.toScreen(q.x1,q.y1),m.toScreen(q.x2,q.y2),q.kind==='arrow'?12:5));
          }else if(q.kind==='trajectory'){
            for(let i=1;i<q.points.length;i++){
              const a=q.points[i-1]!,b=q.points[i]!;
              obstacles.push(flightSegmentBox(m.toScreen(a.x,a.y),m.toScreen(b.x,b.y),5));
            }
          }else if(q.kind==='circle'||q.kind==='arc'){
            const c=m.toScreen(q.cx,q.cy),r=Math.max(3,m.len(q.r))+6;
            obstacles.push({...c,width:2*r,height:2*r});
          }
        }
        const inset=zoom?placeReleaseInset(vp,{width:194,height:144},obstacles):null;
        if(inset){
          const {x,y,width:w,height:h}=inset;
          ctx.beginPath();ctx.roundRect(x-w/2,y-h/2,w,h,7);
          ctx.fillStyle=paper?'#f1f5f9':'#172233';ctx.fill();
          ctx.lineWidth=1;ctx.strokeStyle=paper?'#94a3b8':'#475569';ctx.stroke();
          ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=palette.ink;
          ctx.font='600 14px sans-serif';ctx.fillText('脱轨点局部放大',x,y-53);
          ctx.font='12px sans-serif';ctx.fillText('仅示事件邻域 · 非主图比例',x,y+52);
          const {track,tangent}=releaseInsetGeometry(s.release,p.trackMode==='outer-dome');
          const cy=y-1,r=46;
          ctx.strokeStyle=palette.track;ctx.lineWidth=3;ctx.beginPath();
          track.forEach((point,i)=>{const u=x+r*point.x,v=cy+r*point.y;if(i===0)ctx.moveTo(u,v);else ctx.lineTo(u,v);});ctx.stroke();
          if(tangent&&layers.has('construction')){
            const ex=x+tangent.x*31,ey=cy+tangent.y*31,a=Math.atan2(tangent.y,tangent.x);
            ctx.strokeStyle=palette.velocity;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,cy);ctx.lineTo(ex,ey);
            for(const delta of [-.48,.48]){ctx.moveTo(ex,ey);ctx.lineTo(ex-8*Math.cos(a+delta),ey-8*Math.sin(a+delta));}
            ctx.stroke();
          }
          ctx.strokeStyle=palette.event;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,cy,5,0,2*Math.PI);ctx.stroke();
        }
        const text='局部视野：脱轨点在画面外';
        ctx.font='600 13px sans-serif';
        const box=!inset&&outside?placeFlightContext(ball,Math.ceil(ctx.measureText(text).width)+16,24,vp,obstacles):null;
        if(box){
          ctx.beginPath();ctx.roundRect(box.x-box.width/2,box.y-box.height/2,box.width,box.height,5);
          ctx.fillStyle=paper?'#f1f5f9':'#172233';ctx.fill();
          ctx.strokeStyle=paper?'#94a3b8':'#475569';ctx.lineWidth=1;ctx.stroke();
          ctx.fillStyle=palette.ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,box.x,box.y);
        }
        ctx.restore();
      }
    }
  }

export const mechVerticalCircularPlugin = Object.assign(defineSimulationPlugin<
  VerticalCircularParams,
  VerticalCircularState
>({
  meta: {
    id: 'mech-vertical-circular',
    title: '竖直面圆周运动与单边脱轨模态切换 (M06)',
    textbookRef: '人教版 必修第二册 第六章 第4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  defaultView: {minScale:.001,scale:(p,v)=>verticalInitialView(createInitialState(p),p,v).scale,offsetRatioX:(p,v)=>verticalInitialView(createInitialState(p),p,v).offsetRatioX,offsetRatioY:(p,v)=>verticalInitialView(createInitialState(p),p,v).offsetRatioY},
  getParamFields:p=>paramSchema.filter(f=>f.key!=='startAngleDeg'||p.trackMode==='outer-dome')
    .map(f=>f.key==='vLaunch'&&p.trackMode==='inner-loop'&&p.radius>0&&
      Math.abs(p.vLaunch**2/(CLASSROOM_GRAVITY*p.radius)-5)<1e-12
      ?{...f,label:'初始速率 v₀=√(5gR)'}:f),
  paramSchema,
  presets: verticalCircularPresets,
  engine: {
    createInitialState,
    step: stepVerticalCircular,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'track', label: '圆弧轨道与轻杆轮廓', defaultVisible: true },
    { id: 'trajectory', label: '真实圆弧与脱轨抛体虚线', defaultVisible: true },
    { id:'construction',label:'角度、半径与速度',defaultVisible:true },
    { id:'forces',label:'实际受力矢量（等比例）',defaultVisible:false }
  ],
  telemetryChannels: [
    { key: 'normalForceN', label: '约束法向反力 FN', unit: 'N', color: '#38bdf8' },
    { key: 'speed', label: '瞬时速率 v', unit: 'm/s', color: '#fbbf24' },
    { key: 'energy', label: '系统机械能 E', unit: 'J', color: '#4ade80' },
    {key:'kineticEnergy',label:'动能 Eₖ',unit:'J',color:'#38bdf8'},
    {key:'potentialEnergy',label:'有向重力势能 Eₚ',unit:'J',color:'#f472b6'}
  ],
  getDirectScalarGroups:p=>{
    if(p.trackMode!=='inner-loop'||p.startAngleDeg!==0||!Number.isFinite(p.radius)||p.radius<=0||!Number.isFinite(p.vLaunch))return [];
    const normalizedEnergy=p.vLaunch*p.vLaunch/(CLASSROOM_GRAVITY*p.radius);
    // Only the two authored classroom contact limits; mass changes reaction,
    // not the starting velocity or the active contact branch.
    const authoredInbound=p.radius===1.4&&p.vLaunch===6.8;
    if(!authoredInbound&&Math.abs(normalizedEnergy-5)>1e-8&&Math.abs(normalizedEnergy-2)>1e-8)return [];
    return [{id:'m06-contact-mass',label:'轨道质点质量',keys:['mass'],
      position:{x:.32*p.radius,y:-.78*p.radius},requiredLayer:'track'}];
  },
  getControlHandles: (s, params):ControlHandle[] => {
    if(s.t>0)return [];
    const center={x:0,y:0};
    const valid=(wp:{x:number;y:number})=>Number.isFinite(wp.x)&&Number.isFinite(wp.y);
    const snap=(v:number,min:number,max:number,step:number)=>Number(Math.max(min,Math.min(max,min+Math.round((v-min)/step)*step)).toFixed(1));
    const handles:ControlHandle[]=[{
      id:'radius-handle',label:`R=${params.radius.toFixed(1)}m`,
      origin:center,position:{x:params.radius,y:0},hitSegment:{from:center,to:{x:params.radius,y:0}},handleKind:'radius',color:'#38bdf8',requiredLayer:'track',
      onDrag:(wp):Record<string,ParamValue>=>{
        if(!valid(wp))return {};
        const requested=Math.hypot(wp.x,wp.y);
        return Number.isFinite(requested)?{radius:snap(requested,TRACK_RADIUS_INPUT.min,TRACK_RADIUS_INPUT.max,TRACK_RADIUS_INPUT.step)}:{};
      }
    }];
    if(params.trackMode==='outer-dome'){
      handles.push({
        id:'start-angle',label:`θ₀=${params.startAngleDeg.toFixed(1)}°`,
        origin:center,position:{x:s.x,y:s.y},hitSegment:{from:center,to:{x:s.x,y:s.y}},handleKind:'angle',color:'#fbbf24',
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!valid(wp))return {};
          const radiusFromCenter=Math.hypot(wp.x,wp.y);
          if(!(Number.isFinite(radiusFromCenter)&&radiusFromCenter>1e-9))return {};
          const degrees=Math.atan2(wp.x,wp.y)*180/Math.PI;
          if(!Number.isFinite(degrees))return {};
          const requested=Math.max(0,Math.min(30,Math.round(degrees*2)/2));
          return {startAngleDeg:requested};
        }
      });
    }
    return handles;
  },
  getForceVectors:verticalForceVectors,
  referenceFrames: [
    {
      id: 'circular-ball',
      label: '质点平移参考系',
      description:'仅平移坐标原点，不将加速随动系视为惯性系。',
      getOrigin: (s) => ({ x: s.x, y: s.y }),
      getVelocity: (s) => ({ x: s.vx, y: s.vy })
    }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'mech-vertical-circular',
      title: '竖直面圆周脱轨',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<VerticalCircularParams>
  },
  exportDiagramIR:(s,p,opts)=>{
    const d=verticalDiagram(s,p,opts);
    return {width:900,height:560,viewBox:d.bounds,title:'竖直圆周 · 真实接触与脱轨',primitives:d.items.map(i=>i.primitive)};
  },
  formatFormulas: (state, params) => [{
    id: 'radial-reaction-state', label: state.derailed ? '脱轨后自由抛体（不模拟再接触）' : params.trackMode==='light-rod'?'轻杆有向径向力（向内为正）':'实际单边约束力与速率',
    latex: state.derailed ? '\\mathbf a=\\mathbf g' : params.trackMode === 'outer-dome'
      ? 'N=m(g\\cos\\theta-v^2/R)' : params.trackMode==='light-rod'?'F_r=m(v^2/R-g\\cos\\theta)':'N=m(v^2/R-g\\cos\\theta)',
    substitutedLatex: `\\begin{aligned}v&=${Math.hypot(state.vx, state.vy).toFixed(3)}\\text{ m/s}\\\\${params.trackMode === 'light-rod' ? 'F_r' : 'N'}&=${(state.derailed ? 0 : state.normalForceN).toFixed(3)}\\text{ N}\\end{aligned}`
  }],
  renderCanvas:(ctx,s,p,vp,layers)=>renderVerticalCanvas(ctx,s,p,vp,layers)
}), { storyDecks: verticalCircularStoryDecks, liveFormulas,fitVerticalViewport,verticalBoundsFit,renderVerticalCanvas });

export default mechVerticalCircularPlugin;
