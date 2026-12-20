import {
  createWorldMapper,
  defineSimulationPlugin,
  resolveAndDrawLabels,
  drawAnchoredDiagramText,
  type CanvasLabel,
  type DiagramPrimitive,
  type ParamFieldSpec,
  type Viewport,
  type TelemetryChannelSpec
} from '@physforge/sim-sdk';
import { transformerGridPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepTransformerGrid,
  trendSymbol,
  type TransformerGridParams,
  type TransformerGridState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<TransformerGridParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '系统架构',
    defaultValue: 'multi-tap-transformer',
    options: [
      { value: 'multi-tap-transformer', label: '含原边电阻多副线圈变压器' },
      { value: 'long-distance-grid', label: '发电机→升压→线损→降压输电网' }
    ]
  },
  { key: 'sourceU0', kind: 'number', label: '电源/发电机电压 U₀', unit: 'V', min: 100, max: 500, step: 10, defaultValue: 220 },
  { key: 'primaryR0', kind: 'number', label: '原线圈串联电阻 R₀', unit: 'Ω', min: 0, max: 30, step: 2, defaultValue: 10 },
  { key: 'n1Ratio', kind: 'number', label: '原线圈匝比 n₁', unit: '', min: 1, max: 10, step: 1, defaultValue: 2 },
  { key: 'n2Ratio', kind: 'number', label: '副线圈1匝比 n₂', unit: '', min: 1, max: 10, step: 1, defaultValue: 1 },
  { key: 'n3Ratio', kind: 'number', label: '副线圈2匝比 n₃', unit: '', min: 1, max: 10, step: 1, defaultValue: 1 },
  { key: 'loadR2', kind: 'number', label: '单用户电阻 R₂', unit: 'Ω', min: 10, max: 100, step: 5, defaultValue: 50 },
  // Include the authored 27.5 Ω stock without native range coercion to 30 Ω.
  { key: 'loadR3', kind: 'number', label: '第2副路电阻 R₃', unit: 'Ω', min: 10, max: 100, step: 2.5, defaultValue: 40 },
  { key: 'branch3Closed', kind: 'boolean', label: '闭合第 2 副路开关', defaultValue: true },
  { key: 'baselineParallelUsers', kind: 'number', label: '基准并联用户数', unit: '户', min: 1, max: 5, step: 1, defaultValue: 1 },
  { key: 'parallelUsersCount', kind: 'number', label: '当前并联用户数', unit: '户', min: 0, max: 6, step: 1, defaultValue: 2 },
  { key: 'genPowerKw', kind: 'number', label: '发电机总功率 P发', unit: 'kW', min: 0, max: 200, step: 5, defaultValue: 100 },
  { key: 'stepUpRatioK1', kind: 'number', label: '升压变升压比 k₁', unit: '', min: 5, max: 40, step: 5, defaultValue: 20 },
  { key: 'lineResistanceR', kind: 'number', label: '输电线总电阻 R线', unit: 'Ω', min: 0, max: 50, step: 2, defaultValue: 20 }
];


type Point={x:number;y:number};
type Tone='ink'|'muted'|'source'|'load'|'heat'|'gold'|'core';
type Mark={primitive:DiagramPrimitive;tone:Tone;solid?:boolean};
type SafeRect={left:number;right:number;top:number;bottom:number};
const bounds={minX:-3.15,maxX:3.15,minY:-2.45,maxY:1.72};
const portraitBounds={minX:-6.0,maxX:6.0,minY:-2.7,maxY:11.2};
const power=(w:number,grid:boolean)=>grid?(w/1000).toFixed(2)+' kW':w.toFixed(1)+' W';
const isPortrait=(v:Viewport)=>v.width<900&&(v.height>v.width*1.15||(v.width<=500&&v.height>=.8*v.width));
const activeBounds=(v:Viewport,p?:TransformerGridParams)=>isPortrait(v)&&p?portraitBounds:bounds;
export function transformerDiagramBounds(v?:Viewport,p?:TransformerGridParams){return v?activeBounds(v,p):bounds;}
export function fitTransformerViewport(v:Viewport,safe:SafeRect,p?:TransformerGridParams):Viewport|null{
  const w=safe.right-safe.left,h=safe.bottom-safe.top;
  if(w<160||h<140)return null;
  const b=activeBounds(v,p),portrait=b!==bounds;
  const ppm=Math.min((w-(portrait?36:70))/(b.maxX-b.minX),(h-(portrait?36:54))/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),offsetX:(safe.left+safe.right)/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2-.5*v.height+(b.minY+b.maxY)*ppm/2};
}
export function transformerBoundsFit(v:Viewport,safe:SafeRect,p?:TransformerGridParams){
  const b=activeBounds(v,p);
  const m=createWorldMapper(v);
  return m.toX(b.minX)>=safe.left+18&&m.toX(b.maxX)<=safe.right-18&&m.toY(b.maxY)>=safe.top+12&&m.toY(b.minY)<=safe.bottom-12;
}
function initialView(v:{width:number;height:number},p:TransformerGridParams){
  const full={...v,dpr:1,scale:1,offsetX:0,offsetY:0},q=fitTransformerViewport(full,{left:30,right:v.width-30,top:24,bottom:v.height-24},p)??full;
  return {scale:q.scale,offsetRatioX:q.offsetX/v.width,offsetRatioY:q.offsetY/v.height};
}
function transformerPortraitScene(s:TransformerGridState,p:TransformerGridParams,layers:ReadonlySet<string>):Mark[]{
  const c=s.current,grid=p.mode==='long-distance-grid',marks:Mark[]=[];
  const add=(primitive:DiagramPrimitive,tone:Tone='ink',solid=false)=>marks.push({primitive,tone,solid});
  const line=(x1:number,y1:number,x2:number,y2:number,tone:Tone='ink',dashed=false)=>add({kind:'line',x1,y1,x2,y2,dashed},tone);
  const poly=(points:Point[],tone:Tone='ink')=>add({kind:'polyline',points},tone);
  const label=(x:number,y:number,text:string,tone:Tone='ink')=>add({kind:'text',x,y,text,align:'middle'},tone);
  const rect=(x:number,y:number,width:number,height:number,tone:Tone,solid=false)=>add({kind:'rect',x,y,width,height,hatch:tone==='heat'},tone,solid);
  const dot=(x:number,y:number,tone:Tone,r=.035)=>add({kind:'circle',cx:x,cy:y,r,fill:true},tone);
  const arrow=(x1:number,y1:number,x2:number,y2:number,tone:Tone='source',dashed=false)=>add({kind:'arrow',x1,y1,x2,y2,dashed},tone);
  const coil=(x:number,top:number,bottom:number,n:number,sign:number,tone:Tone)=>{
    const turns=Math.max(1,Math.round(n)),points:Point[]=[];
    for(let j=0;j<=turns*16;j++)points.push({x:x+sign*.12*Math.abs(Math.sin(Math.PI*j/16)),y:top-(top-bottom)*j/(turns*16)});
    poly(points,tone);
  };
  const sine=(x:number,y:number,r:number,tone:Tone)=>{
    add({kind:'circle',cx:x,cy:y,r},tone);
    poly(Array.from({length:35},(_,i)=>({x:x-r*.7+r*1.4*i/34,y:y+r*.28*Math.sin(2*Math.PI*i/34)})),tone);
  };
  const value=(v:number,u:string,d=1)=>v.toFixed(d)+' '+u;
  const trend=(now:number,ref:number)=>' '+(s.baseline.operatingPointValid===1?trendSymbol(now,ref):'基准无解');
  if(layers.has('topology')){
    if(!grid){
      // Two spatial lanes: the coupled circuit at left, and its three
      // ordered measurement groups at right. The ledger is a distinct row
      // stack below the apparatus; no generic label relocation is permitted.
      label(0,10.78,'理想多副线圈 · 有效值稳态','ink');
      label(2.0,9.65,'原边 · n₁='+p.n1Ratio+' · R₀='+p.primaryR0+' Ω','source');
      const left=-5.3,pri=-3.16,sx=-2.45,right=-1.18;
      const pt=9.10,pb=7.65;
      // Shared magnetic core, not an electrical connection.
      rect(-3.00,2.13,.13,7.08,'core',true);rect(-2.74,2.13,.13,7.08,'core',true);
      sine(left,8.36,.39,'source');
      line(left,8.75,left,pt,'source');line(left,pt,-4.80,pt,'source');
      rect(-4.80,pt-.14,.65,.28,'heat');line(-4.15,pt,pri,pt,'source');
      coil(pri,pt,pb,p.n1Ratio,-1,'source');line(pri,pb,left,pb,'source');line(left,pb,left,7.97,'source');
      label(-.25,8.85,'U₀='+value(c.uSourceV,'V'),'source');
      label(3.85,8.85,'U₁='+value(c.u1,'V')+trend(c.u1,s.baseline.u1),'source');
      label(-.25,8.05,'I₁='+value(c.i1,'A',2)+trend(c.i1,s.baseline.i1),'source');
      label(3.85,8.05,'P₁='+power(c.pTransformerInW,false),'source');

      const t2=6.40,b2=4.82;
      label(2.0,7.00,'副边 2 · '+(p.parallelUsersCount>0?p.parallelUsersCount+' 户并联':'0 户 · 开路'),'load');
      coil(sx,t2,b2,p.n2Ratio,1,'load');
      if(p.parallelUsersCount>0)line(sx,t2,right,t2,'load');
      else{
        const a=sx+.37,b=sx+.84;
        line(sx,t2,a,t2,'load');dot(a,t2,'load');dot(b,t2,'load');line(a,t2,b,t2+.23,'gold');line(b,t2,right,t2,'load');
      }
      line(right,t2,right,5.84,'load');rect(right-.15,5.36,.30,.48,'load');line(right,5.36,right,b2,'load');line(right,b2,sx,b2,'load');
      label(2.0,6.20,'U₂='+value(c.u2,'V')+trend(c.u2,s.baseline.u2)+' · n₂='+p.n2Ratio,'load');
      label(2.0,5.45,'I₂='+value(c.i2,'A',2)+trend(c.i2,s.baseline.i2),'load');
      label(2.0,4.70,p.parallelUsersCount>0?'N='+p.parallelUsersCount+' · R₂/N='+(p.loadR2/p.parallelUsersCount).toFixed(1)+' Ω':'N=0 · R₂ 开路','load');

      const t3=3.25,b3=2.14;
      label(1.93,3.85,'副边 3 · S '+(p.branch3Closed?'闭合':'断开')+' · R₃='+p.loadR3+' Ω','load');
      coil(sx,t3,b3,p.n3Ratio,1,'load');
      const a=sx+.37,b=sx+.84;
      line(sx,t3,a,t3,'load');dot(a,t3,'load');dot(b,t3,'load');
      line(a,t3,b,t3+(p.branch3Closed?0:.22),p.branch3Closed?'load':'gold');
      line(b,t3,right,t3,'load');line(right,t3,right,2.99,'load');rect(right-.15,2.52,.30,.47,'load');line(right,2.52,right,b3,'load');line(right,b3,sx,b3,'load');
      label(2.0,3.10,'U₃='+value(c.u3,'V')+trend(c.u3,s.baseline.u3)+' · n₃='+p.n3Ratio,'load');
      label(2.0,2.35,'I₃='+value(c.i3,'A',2)+trend(c.i3,s.baseline.i3),'load');

      if(layers.has('powerWaterfall')){
        label(-3.72,1.50,'功率账本','ink');
        const barLeft=-1.80,barWidth=7.15,barY=1.38,barH=.24;
        if(c.pInW>0){const userW=barWidth*c.pUserW/c.pInW,lossW=barWidth*c.pLineLossW/c.pInW;
          if(userW>0)rect(barLeft,barY,userW,barH,'load',true);
          if(lossW>0)rect(barLeft+userW,barY,lossW,barH,'heat',true);
        }
        rect(barLeft,barY,barWidth,barH,'muted');
        label(0,.72,'P₀='+power(c.pInW,false)+' · P₁='+power(c.pTransformerInW,false),'ink');
        label(0,-.03,'P₂='+power(c.p2W,false)+' · P₃='+power(c.p3W,false),'load');
        label(0,-.78,'I₁²R₀='+power(c.pLineLossW,false)+' · η='+(c.efficiencyDefined===1?(c.efficiency*100).toFixed(2)+'%':'未定义'),'gold');
      }
      label(-3.1,-1.53,'基准：'+p.baselineParallelUsers+' 户 · S 断开','muted');
    }else{
      const valid=c.operatingPointValid===1,sendV=c.uSourceV*p.stepUpRatioK1;
      const iconX=-3.72,textX=1.78;
      const transformerIcon=(y:number,up:boolean)=>{
        rect(iconX-.17,y-.55,.12,1.10,'core',true);rect(iconX+.05,y-.55,.12,1.10,'core',true);
        coil(iconX-.34,y+.52,y-.52,up?2:5,-1,'source');
        coil(iconX+.34,y+.52,y-.52,up?5:2,1,'load');
      };
      label(0,10.78,'恒送端功率 · 高压输电链','ink');
      label(textX,9.65,'发电机','source');sine(iconX,9.05,.55,'source');
      label(textX,8.85,'U₀='+value(c.uSourceV,'V')+' · '+(valid?'P发=':'P请求=')+power(valid?c.pInW:c.requestedPowerW,true),'source');
      arrow(iconX,8.33,iconX,7.91,'source',!valid);

      label(textX,7.65,'升压变压器 · k₁='+p.stepUpRatioK1,'source');
      transformerIcon(7.15,true);
      label(textX,6.85,'U送='+value(sendV,'V',0)+(valid?' · I线='+value(c.lineCurrentA,'A',2):''),'source');
      arrow(iconX,6.45,iconX,5.95,valid?'source':'muted',!valid);

      label(textX,5.75,'输电线 · R线='+p.lineResistanceR+' Ω','heat');
      rect(iconX-.62,5.15,.95,.30,'heat');line(iconX-.62,5.30,iconX-.96,5.30,'source');line(iconX+.33,5.30,iconX+.76,5.30,'load');
      if(valid){
        label(textX,4.95,'压降='+value(c.voltageDropV,'V',0)+' · 线损='+power(c.pLineLossW,true),'heat');
      }else{
        label(textX,4.95,'无无源受端工作点','heat');
        label(textX,4.17,'请求 '+power(c.requestedPowerW,true)+' · 上限 '+power(c.maxPowerW,true),'gold');
      }
      arrow(iconX,4.85,iconX,3.95,valid?'load':'muted',!valid);

      label(textX,valid?3.55:3.32,valid?'受端降压变压器':'受端 · 未建立工作点',valid?'load':'muted');
      transformerIcon(2.87,false);
      if(valid){
        label(textX,2.75,'U受='+value(c.u2,'V',0)+' · U用户='+(c.u3>0?value(c.u3,'V',0):'无母线'),'load');
        label(textX,2.00,'P用户='+power(c.pUserW,true),'load');
      }

      if(layers.has('powerWaterfall')&&valid){
        const barLeft=-1.80,barWidth=7.15,barY=1.08,barH=.24;
        label(-3.72,1.20,'功率分配','ink');
        if(c.pInW>0){
          const userW=barWidth*c.pUserW/c.pInW,lossW=barWidth*c.pLineLossW/c.pInW;
          if(userW>0)rect(barLeft,barY,userW,barH,'load',true);if(lossW>0)rect(barLeft+userW,barY,lossW,barH,'heat',true);
          label(0,.45,'P发='+power(c.pInW,true)+' · P用户='+power(c.pUserW,true),'ink');
          label(0,-.30,'线损='+power(c.pLineLossW,true)+' · η='+(c.efficiency*100).toFixed(2)+'%','gold');
          if(c.powerLimitDefined===1&&s.baseline.operatingPointValid===1)label(0,-1.05,'k=10 基准线损 '+power(s.baseline.pLineLossW,true),'muted');
        }else{
          label(0,.45,'零输入功率 · 效率未定义','muted');
          label(0,-.30,'P发=0.00 kW · P用户=0.00 kW','muted');
        }
        rect(barLeft,barY,barWidth,barH,'muted');
      }
    }
  }
  return marks;
}
export function transformerScene(s:TransformerGridState,p:TransformerGridParams,layers:ReadonlySet<string>,portrait=false):Mark[]{
  if(portrait)return transformerPortraitScene(s,p,layers);
  const c=s.current,b=s.baseline,grid=p.mode==='long-distance-grid',marks:Mark[]=[];
  const add=(primitive:DiagramPrimitive,tone:Tone='ink',solid=false)=>marks.push({primitive,tone,solid});
  const line=(x1:number,y1:number,x2:number,y2:number,tone:Tone='ink',dashed=false)=>add({kind:'line',x1,y1,x2,y2,dashed},tone);
  const poly=(points:Point[],tone:Tone='ink')=>add({kind:'polyline',points},tone);
  const label=(x:number,y:number,text:string,tone:Tone='ink')=>add({kind:'text',x,y,text,align:'middle'},tone);
  const rect=(x:number,y:number,width:number,height:number,tone:Tone,solid=false)=>add({kind:'rect',x,y,width,height,hatch:tone==='heat'},tone,solid);
  const dot=(x:number,y:number,tone:Tone)=>add({kind:'circle',cx:x,cy:y,r:.035,fill:true},tone);
  const arrow=(x1:number,y1:number,x2:number,y2:number,tone:Tone='source',dashed=false)=>add({kind:'arrow',x1,y1,x2,y2,dashed},tone);
  const coil=(x:number,top:number,bottom:number,n:number,sign:number,tone:Tone)=>{
    const turns=Math.max(1,Math.round(n)),points:Point[]=[];
    for(let j=0;j<=turns*16;j++)points.push({x:x+sign*.14*Math.abs(Math.sin(Math.PI*j/16)),y:top-(top-bottom)*j/(turns*16)});
    poly(points,tone);
  };
  const sine=(x:number,y:number,r:number,tone:Tone)=>{add({kind:'circle',cx:x,cy:y,r},tone);poly(Array.from({length:35},(_,i)=>({x:x-r*.7+r*1.4*i/34,y:y+r*.28*Math.sin(2*Math.PI*i/34)})),tone);};
  const trend=(now:number,ref:number)=>' '+(b.operatingPointValid===1?trendSymbol(now,ref):'基准无解');
  const value=(v:number,u:string,d=1)=>v.toFixed(d)+' '+u;
  if(layers.has('topology')){
    if(!grid){
      label(0,1.57,'理想多副线圈 · 有效值稳态','ink');
      // Three electrically isolated circuits; the core is not an electrical conductor between them.
      const top=1.10,bot=-1.06,left=-2.8,pri=-.66;
      sine(left,.15,.24,'source');
      line(left,.39,left,top,'source');line(left,top,-2.25,top,'source');
      rect(-2.25,top-.10,.58,.20,'heat');
      line(-1.67,top,pri,top,'source');coil(pri,top,bot,p.n1Ratio,-1,'source');
      line(pri,bot,left,bot,'source');line(left,bot,left,-.09,'source');
      rect(-.43,bot-.05,.10,top-bot+.10,'core',true);rect(-.25,bot-.05,.10,top-bot+.10,'core',true);
      label(-.28,1.32,'铁芯','muted');
      label(-1.96,1.34,'R₀='+p.primaryR0+' Ω','heat');
      label(-1.72,.55,'U₀='+value(c.uSourceV,'V'),'source');
      label(-1.72,.28,'U₁='+value(c.u1,'V')+trend(c.u1,b.u1),'source');
      label(-1.72,.02,'I₁='+value(c.i1,'A',2)+trend(c.i1,b.i1),'source');
      label(-1.72,-.25,'n₁='+p.n1Ratio+' · P₁='+power(c.pTransformerInW,false),'muted');
      const right=2.75,sx=.10,t2=1.10,b2=.05,t3=-.22,b3=-1.12;
      coil(sx,t2,b2,p.n2Ratio,1,'load');if(p.parallelUsersCount>0)line(sx,t2,right,t2,'load');else{line(sx,t2,1.16,t2,'load');dot(1.16,t2,'load');dot(1.66,t2,'load');line(1.16,t2,1.66,t2+.14,'gold');line(1.66,t2,right,t2,'load');}
      line(right,t2,right,.72,'load');rect(right-.09,.43,.18,.29,'load');line(right,.43,right,b2,'load');line(right,b2,sx,b2,'load');
      if(p.parallelUsersCount===0){ // represent the open load on the upper rail, not a short.
        label(1.50,.88,'副路2 · 无接入用户','muted');
      }else label(1.50,.88,'副路2 · '+p.parallelUsersCount+' 户并联','load');
      label(1.5,.58,'U₂='+value(c.u2,'V')+trend(c.u2,b.u2),'load');
      label(1.5,.28,'I₂='+value(c.i2,'A',2)+trend(c.i2,b.i2)+' · n₂='+p.n2Ratio,'load');
      label(1.45,1.34,'等效 R₂/N · '+(p.parallelUsersCount>0?(p.loadR2/p.parallelUsersCount).toFixed(1)+' Ω':'开路'),'muted');
      coil(sx,t3,b3,p.n3Ratio,1,'load');line(sx,t3,1.16,t3,'load');dot(1.16,t3,'load');dot(1.66,t3,'load');
      line(1.16,t3,1.66,t3+(p.branch3Closed?0:.20),p.branch3Closed?'load':'gold');
      line(1.66,t3,right,t3,'load');line(right,t3,right,-.48,'load');rect(right-.09,-.78,.18,.30,'load');line(right,-.78,right,b3,'load');line(right,b3,sx,b3,'load');
      label(1.41,-.40,p.branch3Closed?'S 闭合':'S 断开','gold');
      label(1.52,-.64,'U₃='+value(c.u3,'V')+' · n₃='+p.n3Ratio,'load');
      label(1.52,-.88,'I₃='+value(c.i3,'A',2)+' · R₃='+p.loadR3+' Ω','load');
      label(-1.72,-.70,'基准：'+p.baselineParallelUsers+' 户，S 断开','muted');
    }else{
      const valid=c.operatingPointValid===1;
      label(0,1.52,'恒送端功率 · 理想升压 / 可调受端变压器','ink');
      const xs=[-2.58,-1.04,.66,2.52],y=.66;
      // Flow diagram, not a single wire crossing isolated transformer windings.
      sine(xs[0]!,y,.30,'source');
      for(const x of [xs[1]!,xs[3]!]){
        rect(x-.22,y-.28,.44,.56,'core',true);
        coil(x-.39,y+.28,y-.28,x<0?2:5,-1,'source');
        coil(x+.39,y+.28,y-.28,x<0?5:2,1,'load');
      }
      rect(xs[2]!-.27,y-.13,.54,.26,'heat');
      const tone:Tone=valid?'source':'muted';
      arrow(xs[0]!+.36,y,xs[1]!-.58,y,tone,!valid);
      arrow(xs[1]!+.58,y,xs[2]!-.36,y,tone,!valid);
      arrow(xs[2]!+.36,y,xs[3]!-.58,y,tone,!valid);
      label(xs[0]!,1.13,'发电机','source');label(xs[1]!,1.13,'升压 k='+p.stepUpRatioK1,'source');
      label(xs[2]!,1.13,'线路 '+p.lineResistanceR+' Ω','heat');label(xs[3]!,1.13,'受端可调变压器','load');
      label(xs[0]!,.17,'U₀='+value(c.uSourceV,'V'),'source');
      if(valid){
        label(xs[0]!,-.10,'P发='+power(c.pInW,true),'source');
        label(xs[1]!,.17,'U送='+value(c.lineVoltageV,'V',0),'source');
        label(xs[1]!,-.10,'I线='+value(c.lineCurrentA,'A',2),'source');
        label(xs[2]!,.17,'压降='+value(c.voltageDropV,'V',0),'heat');
        label(xs[2]!,-.10,'线损='+power(c.pLineLossW,true),'heat');
        label(xs[3]!,.17,'U受='+value(c.u2,'V',0),'load');
        label(xs[3]!,-.10,c.u3>0?'用户 '+value(c.u3,'V',0):'短路极限 · 无母线','load');
      }else{
        label(0,.06,'无无源受端工作点 · 请求功率超过可行域','heat');
        label(0,-.22,'请求 '+power(c.requestedPowerW,true)+'；上限 '+power(c.maxPowerW,true),'gold');
      }
    }
  }
  if(layers.has('powerWaterfall')){
    const y=grid?-.76:-1.76,barLeft=-2.8,barWidth=5.6,barH=.16;
    if(c.operatingPointValid!==1){
      label(0,y,'未建立工作点，不显示伪造的功率分配','heat');
    }else if(c.pInW>0){
      const lossW=barWidth*c.pLineLossW/c.pInW,userW=barWidth*c.pUserW/c.pInW;
      if(userW>0)rect(barLeft,y,userW,barH,'load',true);
      if(lossW>0)rect(barLeft+userW,y,lossW,barH,'heat',true);
      rect(barLeft,y,barWidth,barH,'muted');
      label(0,y+.31,'电源 '+power(c.pInW,grid)+' = 用户 '+power(c.pUserW,grid)+' + 损耗 '+power(c.pLineLossW,grid),'ink');
      label(0,y-.19,'效率 '+(c.efficiency*100).toFixed(2)+'%'+(grid&&b.operatingPointValid===1?' · k=10 基准线损 '+power(b.pLineLossW,true):''),'gold');
    }else{
      rect(barLeft,y,barWidth,barH,'muted');label(0,y+.27,'零输入功率 · 效率未定义','muted');
    }
  }
  return marks;
}

const channels:readonly TelemetryChannelSpec[]=[
  {key:'u1',label:'原边有效电压',unit:'V',color:'#38bdf8'},
  {key:'u2',label:'副边2 / 受端有效电压',unit:'V',color:'#4ade80'},
  {key:'u3',label:'副边3 / 用户电压',unit:'V',color:'#a78bfa'},
  {key:'pInW',label:'电源总功率',unit:'W',color:'#38bdf8'},
  {key:'pUserW',label:'用户功率',unit:'W',color:'#4ade80'},
  {key:'pLineLossW',label:'串联电阻损耗',unit:'W',color:'#f43f5e'}
];
type TransformerDirectScalarGroup = {
  readonly id: string;
  readonly label: string;
  readonly keys: readonly string[];
  readonly position: { readonly x: number; readonly y: number };
  readonly requiredLayer: 'topology';
  readonly ownerLane?: { readonly x: number; readonly y: number; readonly top: number; readonly bottom: number };
};

/** Exact authored apparatus anchors for the V3 host's optional direct scalar chips.
 * The viewport is optional so offline contract discovery defaults to landscape.
 * Scalar editing changes explicit parameters only; it never infers winding turns from drawn coil geometry. */
export function transformerDirectScalarGroups(
  p: TransformerGridParams,
  viewport?: { readonly width: number; readonly height: number; readonly scale?: number;
    readonly offsetX?: number; readonly offsetY?: number }
): readonly TransformerDirectScalarGroup[] {
  const portrait = viewport !== undefined &&
    viewport.width < 900 &&
    (viewport.height > viewport.width * 1.15 ||
      (viewport.width <= 500 && viewport.height >= 0.8 * viewport.width));
  const group = (id: string, label: string, keys: readonly string[], position: { x: number; y: number }): TransformerDirectScalarGroup => ({
    id, label, keys, position, requiredLayer: 'topology'
  });
  if (p.mode === 'long-distance-grid') {
    const generator = portrait ? { x: -3.72, y: 9.05 } : { x: -2.58, y: 0.66 };
    const lineResistor = portrait ? { x: -3.865, y: 5.30 } : { x: 0.66, y: 0.66 };
    return [
      group('e08-grid-generator', '发电机输入', ['sourceU0', 'genPowerKw'], generator),
      group('e08-grid-line-resistor', '输电线电阻', ['lineResistanceR'], lineResistor)
    ];
  }

  const source = portrait ? { x: -5.3, y: 8.36 } : { x: -2.8, y: 0.15 };
  const primaryResistor = portrait ? { x: -4.475, y: 9.10 } : { x: -1.96, y: 1.10 };
  const primaryCoil = portrait
    ? transformerCoilMidpoint(-3.16, 9.10, 7.65, p.n1Ratio, -1, 0.12)
    : transformerCoilMidpoint(-0.66, 1.10, -1.06, p.n1Ratio, -1, 0.14);
  const secondary2Coil = portrait
    ? transformerCoilMidpoint(-2.45, 6.40, 4.82, p.n2Ratio, 1, 0.12)
    : transformerCoilMidpoint(0.10, 1.10, 0.05, p.n2Ratio, 1, 0.14);
  const secondary2Load = portrait ? { x: -1.18, y: 5.60 } : { x: 2.75, y: 0.575 };
  const secondary3Coil = portrait
    ? transformerCoilMidpoint(-2.45, 3.25, 2.14, p.n3Ratio, 1, 0.12)
    : transformerCoilMidpoint(0.10, -0.22, -1.12, p.n3Ratio, 1, 0.14);
  const switchB = portrait ? -1.61 : 1.66;
  const switchTop = portrait ? 3.25 : -0.22;
  const switchGap = portrait ? 0.20 : 0.20;
  const secondary3SwitchTip = { x: switchB, y: switchTop + (p.branch3Closed ? 0 : switchGap) };
  const secondary3Load = portrait ? { x: -1.18, y: 2.755 } : { x: 2.75, y: -0.63 };
  const authored = [
    group('e08-primary-source', '交流电源', ['sourceU0'], source),
    group('e08-primary-resistor', '原边串联电阻', ['primaryR0'], primaryResistor),
    group('e08-primary-coil', '原线圈匝比', ['n1Ratio'], primaryCoil),
    group('e08-secondary2-coil', '副线圈 2 匝比', ['n2Ratio'], secondary2Coil),
    group('e08-secondary2-load', '副路 2 负载', ['parallelUsersCount', 'loadR2'], secondary2Load),
    group('e08-secondary3-coil', '副线圈 3 匝比', ['n3Ratio'], secondary3Coil),
    group('e08-secondary3-switch', '副路 3 开关', ['branch3Closed'], secondary3SwitchTip),
    group('e08-secondary3-load', '副路 3 负载', ['loadR3'], secondary3Load)
  ];
  // Keep each source anchor on its painted circuit primitive. In compact views
  // only the chip/editor placement moves into free space outside the diagram.
  if(!portrait||!viewport||viewport.width>500||viewport.height<270||
    !Number.isFinite(viewport.scale)||!Number.isFinite(viewport.offsetX)||!Number.isFinite(viewport.offsetY)||
    !(viewport.scale!>0))return authored;
  const {width,height}=viewport,ppm=.24*Math.min(width,height)*viewport.scale!,
    y0=.50*height+viewport.offsetY!;
  const diagramTop=y0-portraitBounds.maxY*ppm,diagramBottom=y0-portraitBounds.minY*ppm;
  const upper=Math.min(height-8,diagramTop-10),lower=Math.max(32,diagramBottom+10);
  const lane=upper-32>=146?{top:upper-146,bottom:upper}:
    height-82-lower>=146?{top:lower,bottom:lower+146}:null;
  if(!lane)return authored.map(g=>({...g,ownerLane:{x:-1,y:-1,top:0,bottom:0}}));
  const columns=[12,Math.max(141,Math.round(width*.48)-12)];
  return authored.map((g,i)=>({...g,ownerLane:{...lane,x:columns[i%2]!,y:lane.top+16+36*Math.floor(i/2)}}));
}

function transformerCoilMidpoint(
  x: number,
  top: number,
  bottom: number,
  turns: number,
  sign: number,
  amplitude: number
): { x: number; y: number } {
  const n = Math.max(1, Math.round(turns));
  const sample = n * 8;
  return {
    x: x + sign * amplitude * Math.abs(Math.sin(Math.PI * sample / 16)),
    y: top - (top - bottom) * sample / (n * 16)
  };
}

export const emTransformerGridPlugin=Object.assign(defineSimulationPlugin<TransformerGridParams,TransformerGridState>({
  meta:{id:'em-transformer-grid',title:'理想变压器动态分析与高压输电网 (E08)',textbookRef:'人教版 选择性必修二 第三章 第3–4节',
    curriculumTags:['物理观念','科学思维','科学探究'],difficulty:'高三一轮',version:'2.0.0'},
  defaultView:{minScale:.0001,scale:(p,v)=>initialView(v,p).scale,offsetRatioX:(p,v)=>initialView(v,p).offsetRatioX,offsetRatioY:(p,v)=>initialView(v,p).offsetRatioY},
  paramSchema,presets:transformerGridPresets,
  getParamFields:p=>(p.mode==='long-distance-grid'?['mode','stepUpRatioK1','genPowerKw','sourceU0','lineResistanceR']:
    ['mode','branch3Closed','primaryR0','parallelUsersCount','sourceU0','n1Ratio','n2Ratio','n3Ratio','loadR2','loadR3','baselineParallelUsers']).flatMap(k=>paramSchema.filter(f=>f.key===k)),
  engine:{createInitialState,step:stepTransformerGrid,computeObservables,checkInvariants},
  layers:[{id:'topology',label:'实际场景拓扑',defaultVisible:true},{id:'powerWaterfall',label:'电源功率分配',defaultVisible:true}],
  telemetryChannels:channels,
  getControlHandles:(_state,params)=>{
    if(params.mode==='long-distance-grid'){
      const x=0.39+(Math.max(0,Math.min(50,params.lineResistanceR))/50)*0.54;
      return [{
        id:'line-r',
        label:`R线=${params.lineResistanceR} Ω`,
        position:{x,y:0.66},
        hitSegment:{from:{x:0.39,y:0.66},to:{x:0.93,y:0.66}},
        handleKind:'point',
        requiredLayer:'topology',
        showWhenIdle:false,
        color:'#fb7185',
        onDrag:(wp:{x:number;y:number})=>{
          if(!Number.isFinite(wp.x))return {lineResistanceR:params.lineResistanceR};
          const raw=((wp.x-0.39)/0.54)*50;
          return {lineResistanceR:Math.max(0,Math.min(50,Math.round(raw/2)*2))};
        }
      }];
    }
    const r0x=-2.25+(Math.max(0,Math.min(30,params.primaryR0))/30)*0.58;
    const r2y=0.43+((Math.max(10,Math.min(100,params.loadR2))-10)/90)*0.29;
    return [
      {
        id:'primary-r0',
        label:`R₀=${params.primaryR0} Ω`,
        position:{x:r0x,y:1.10},
        hitSegment:{from:{x:-2.25,y:1.10},to:{x:-1.67,y:1.10}},
        handleKind:'point',
        requiredLayer:'topology',
        showWhenIdle:false,
        color:'#fb7185',
        onDrag:(wp:{x:number;y:number})=>{
          if(!Number.isFinite(wp.x))return {primaryR0:params.primaryR0};
          const raw=((wp.x+2.25)/0.58)*30;
          return {primaryR0:Math.max(0,Math.min(30,Math.round(raw/2)*2))};
        }
      },
      {
        id:'load-r2',
        label:`R₂=${params.loadR2} Ω`,
        position:{x:2.75,y:r2y},
        hitSegment:{from:{x:2.75,y:0.43},to:{x:2.75,y:0.72}},
        handleKind:'point',
        requiredLayer:'topology',
        showWhenIdle:false,
        color:'#4ade80',
        onDrag:(wp:{x:number;y:number})=>{
          if(!Number.isFinite(wp.y))return {loadR2:params.loadR2};
          const raw=10+((wp.y-0.43)/0.29)*90;
          return {loadR2:Math.max(10,Math.min(100,Math.round(raw/5)*5))};
        }
      }
    ];
  },
  sceneSerializer:{exportScene:(_s,p)=>({schemaVersion:'2.0',modelId:'em-transformer-grid',title:'理想变压器与高压输电',params:p}),importScene:dsl=>dsl.params as Partial<TransformerGridParams>},
  exportDiagramIR:(s,p)=>({width:940,height:510,viewBox:bounds,title:p.mode==='long-distance-grid'?'高压输电稳态功率流':'一原双副线圈稳态电路',
    primitives:transformerScene(s,p,new Set(['topology','powerWaterfall'])).map(m=>m.primitive)}),
  renderCanvas:(ctx,s,p,v,layers)=>{
    const portrait=isPortrait(v),m=createWorldMapper(v),paper=v.theme==='projector',
      colors:Record<Tone,string>=paper?{ink:'#0f172a',muted:'#475569',source:'#0369a1',load:'#166534',heat:'#be123c',gold:'#92400e',core:'#64748b'}:
        {ink:'#e2e8f0',muted:'#94a3b8',source:'#38bdf8',load:'#4ade80',heat:'#fb7185',gold:'#fbbf24',core:'#64748b'};
    // Stable CSS-pixel type: the diagram grows with the classroom viewport,
    // but labels stay legible independently of optical zoom and backing DPR.
    const large=v.width>=1600&&v.height>=900;
    const secondaryPx=large?Math.min(23,Math.max(12,Math.round(v.height/85))):12;
    const headlinePx=large?Math.min(33,Math.max(13,Math.round(v.height/62))):13;
    const strokeScale=large?Math.min(1.65,Math.max(1,v.height/1050)):1;
    const labels:CanvasLabel[]=[];
    const path=(points:readonly Point[])=>{if(!points.length)return;const q=m.toScreen(points[0]!.x,points[0]!.y);ctx.beginPath();ctx.moveTo(q.x,q.y);for(const point of points.slice(1)){const a=m.toScreen(point.x,point.y);ctx.lineTo(a.x,a.y);}};
    ctx.save();
    transformerScene(s,p,layers,portrait).forEach(({primitive:q,tone,solid},index)=>{
      const color=colors[tone];ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=(tone==='core'?3:2)*strokeScale;
      if(q.kind==='text'){
        if(portrait){
          const heading=q.y>10.5||q.text.startsWith('副边')||q.text.startsWith('发电机')||q.text.startsWith('升压变压器')||q.text.startsWith('输电线')||q.text.startsWith('受端')||q.text.startsWith('功率账本')||q.text.startsWith('功率分配')||q.text.startsWith('无无源受端');
          const a=m.toScreen(q.x,q.y);
          {
            // Authored world anchors are separated into circuit, readout and
            // ledger lanes. Paint at the requested CSS type size without
            // shrinking or moving a value to an unrelated circuit.
            ctx.font=(heading?'600 15px':'13px')+' sans-serif';
            ctx.textAlign='center';ctx.textBaseline='alphabetic';
            const glyph=ctx.measureText(q.text);
            ctx.fillText(q.text,a.x,a.y+(glyph.actualBoundingBoxAscent-glyph.actualBoundingBoxDescent)/2);
          }
          return;
        }
        const heading=q.y>=1.50||q.text.startsWith('无无源受端')||q.text.startsWith('电源 ');
        const px=heading?headlinePx:secondaryPx;
        if(p.mode==='multi-tap-transformer'){
          // Circuit labels and the ledger have authored, non-interchangeable slots.
          // Do not let the generic collision solver move a current value onto a wire or bar.
          const widthWorld=q.x<-1?1.82:q.x>.9?2.22:q.x<-.1?.50:5.6;
          drawAnchoredDiagramText(ctx,m,q,{widthWorld,fontPx:!large&&m.ppm<80?10:large?px:tone==='ink'?13:12},color);
        }else{
          const a=m.toScreen(q.x,q.y);labels.push({id:'e08-'+index,x:a.x,y:a.y,text:q.text,color,font:(heading||!large&&tone==='ink'?'bold ':'')+(large?px:tone==='ink'?13:12)+'px sans-serif'});
        }
        return;
      }
      if(q.kind==='line'||q.kind==='arrow'){
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);ctx.setLineDash(q.dashed?[5,4]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        if(q.kind==='arrow'){const dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy);if(n>1){const u=dx/n,w=dy/n;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-8*u+4*w,b.y-8*w-4*u);ctx.lineTo(b.x-8*u-4*w,b.y-8*w+4*u);ctx.closePath();ctx.fill();}}
      }else if(q.kind==='polyline'){path(q.points);ctx.stroke();}
      else if(q.kind==='circle'){const a=m.toScreen(q.cx,q.cy);ctx.beginPath();ctx.arc(a.x,a.y,m.len(q.r),0,2*Math.PI);if(q.fill)ctx.fill();else ctx.stroke();}
      else if(q.kind==='rect'){
        const a=m.toScreen(q.x,q.y+q.height),b=m.toScreen(q.x+q.width,q.y);
        if(solid){const g=ctx.createLinearGradient(a.x,a.y,a.x,b.y);g.addColorStop(0,color);g.addColorStop(1,paper?'#e2e8f0':tone==='core'?'#1e293b':color);ctx.fillStyle=g;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);}
        ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
      }
    });
    resolveAndDrawLabels(ctx,labels,v.width,v.height);ctx.restore();
  },
  formatFormulas:(s,p)=>{
    const c=s.current,grid=p.mode==='long-distance-grid';
    if(c.operatingPointValid!==1)return [{id:'grid-domain',label:'请求不满足无源受端条件 · 无工作点',
      latex:'P_{\\rm req}\\leq U_{\\rm send}^2/R',
      substitutedLatex:(c.requestedPowerW/1000).toFixed(2)+'>'+ (c.maxPowerW/1000).toFixed(2)+'\\;\\mathrm{kW}'}];
    return grid?[
      {id:'grid-line',label:'恒功率送端与线损',
       latex:'\\begin{gathered}U_s=kU_0\\\\I=P/U_s\\\\\\Delta P=I^2R\\end{gathered}',
       substitutedLatex:'\\begin{gathered}I='+c.lineCurrentA.toFixed(2)+'\\,\\mathrm A\\\\\\Delta P='+c.pLineLossW.toFixed(1)+'\\,\\mathrm W\\end{gathered}'},
      {id:'grid-recv',label:'无源受端 · 理想可调变压器',
       latex:'\\begin{gathered}U_r=U_s-IR\\\\P_r=U_r I\\end{gathered}',
       substitutedLatex:'\\begin{gathered}U_r='+c.u2.toFixed(1)+'\\,\\mathrm V\\\\P_r='+c.pUserW.toFixed(1)+'\\,\\mathrm W\\end{gathered}'},
      {id:'grid-power',label:'电源功率账本',latex:'P=P_r+\\Delta P',
       substitutedLatex:'\\begin{gathered}P='+c.pInW.toFixed(1)+'\\,\\mathrm W\\\\P_r+\\Delta P='+c.pUserW.toFixed(1)+'+'+c.pLineLossW.toFixed(1)+'\\,\\mathrm W\\end{gathered}'}
    ]:[
      {id:'grid-ratio',label:'理想多副线圈 · 有效值',
       latex:'\\begin{gathered}\\frac{U_1}{n_1}=\\frac{U_2}{n_2}\\\\\\frac{U_2}{n_2}=\\frac{U_3}{n_3}\\end{gathered}',
       substitutedLatex:'\\begin{gathered}U_1='+c.u1.toFixed(1)+'\\,\\mathrm V\\\\U_2='+c.u2.toFixed(1)+'\\,\\mathrm V\\\\U_3='+c.u3.toFixed(1)+'\\,\\mathrm V\\end{gathered}'},
      {id:'grid-kvl',label:'原边串联电阻',latex:'U_0=U_1+I_1R_0',
       substitutedLatex:c.uSourceV.toFixed(1)+'='+c.u1.toFixed(1)+'+'+c.voltageDropV.toFixed(1)+'\\;\\mathrm V'},
      {id:'grid-power',label:'电源功率与理想变压器功率分开',
       latex:'\\begin{gathered}P_0=I_1^2R_0+P_1\\\\P_1=P_2+P_3\\end{gathered}',
       substitutedLatex:'\\begin{gathered}P_0='+c.pInW.toFixed(1)+'\\,\\mathrm W\\\\P_1='+c.pTransformerInW.toFixed(1)+'\\,\\mathrm W\\end{gathered}'}
    ];
  }
}),{transformerDiagramBounds,fitTransformerViewport,transformerBoundsFit,getDirectScalarGroups:transformerDirectScalarGroups});
export default emTransformerGridPlugin;
