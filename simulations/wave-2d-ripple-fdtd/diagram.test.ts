import {describe,it,expect} from 'vitest';
import {createWorldMapper,resolveLabelBoxes,resolvePluginParams,type Viewport} from '@physforge/sim-sdk';
import {wave2dRippleFdtdPlugin} from './plugin.js';
import {createInitialState,stepWaveFdtd,DX,SPONGE_CELLS,WALL_I} from './engine.js';
import {gridX,gridY,screenProfilePoints,rippleScene,fitRippleViewport,rippleBoundsFit,rippleDiagramBounds,fitSingleSlitLegend,rippleColor,renderRipple} from './diagram.js';
const p=(mode:string)=>resolvePluginParams(wave2dRippleFdtdPlugin.paramSchema,wave2dRippleFdtdPlugin.presets.find(x=>x.id===mode)!.params);
describe('W02 physical screen and mask mapping',()=>{
  it('draws an invalid overlap request against the physical wall coordinates without opening or solving it',()=>{
    const q=p('fdtd-overlap-invalid'),initial=createInitialState(q),g=initial.geometry;
    expect(g.valid).toBe(false);
    expect(g.requestedWidth).toBe(20);
    expect(g.requestedSeparation).toBe(14);
    expect(g.apertures).toEqual([]);
    expect(g.blockedRuns).toEqual([]);

    const halted=stepWaveFdtd(initial,q,.25);
    expect(halted.halt).toBe(true);
    expect(halted.advancedTime).toBe(0);
    expect(halted.nextState).toBe(initial);
    expect(halted.nextState.stepsRun).toBe(0);
    expect(halted.nextState.t).toBe(0);

    const marks=rippleScene(initial,q),wallX=gridX(WALL_I),halfSeparation=g.requestedSeparation*DX/2,halfWidth=g.requestedWidth*DX/2;
    const invalidMarks=marks.filter(({primitive})=>primitive.kind==='text');
    const invalidTexts=marks.flatMap(({primitive})=>primitive.kind==='text'?[primitive]:[]);
    const tankTop=gridY(0)+DX/2;
    expect(invalidTexts.map(({text})=>text)).toEqual([
      '二维波动池 · 无效双缝请求',
      '缝宽 20 格 > 中心距 14 格 · 未启动求解'
    ]);
    expect(invalidTexts.every(({y})=>y>tankTop)).toBe(true);
    const mobile:Viewport={width:342,height:756,dpr:1,scale:1,offsetX:0,offsetY:0};
    const mobileSafe={left:30,right:316,top:28,bottom:519},mobileView=fitRippleViewport(mobile,mobileSafe)!;
    const mobileMapper=createWorldMapper(mobileView);
    const labelBoxes=invalidMarks.map(({primitive,tone},index)=>{
      if(primitive.kind!=='text')throw new Error('invalid overlap status must remain text');
      const point=mobileMapper.toScreen(primitive.x,primitive.y),font=tone==='ink'?'bold 13px system-ui':'11px system-ui';
      return {id:'invalid-'+index,x:point.x,y:point.y,text:primitive.text,color:'#fff',font,height:16};
    });
    const resolved=resolveLabelBoxes(labelBoxes,(text,font)=>[...text].length*Number.parseFloat(font!.match(/([0-9.]+)px/)![1]!)*.9,342,756);
    const status=resolved.find(({text})=>text.includes('未启动求解'))!;
    const mobileTankTop=mobileMapper.toScreen(0,tankTop).y;
    expect(status.y+status.height/2).toBeLessThan(mobileTankTop);
    expect(resolved[0]!.y+resolved[0]!.height/2).toBeLessThan(status.y-status.height/2);
    const wall=marks.filter(({tone,primitive})=>tone==='wall'&&primitive.kind==='line');
    expect(wall).toHaveLength(1);
    expect(wall[0]!.primitive).toMatchObject({kind:'line',x1:wallX,x2:wallX,dashed:true});
    const outlines=marks.filter(({tone,primitive})=>tone==='source'&&primitive.kind==='line'
      &&primitive.dashed&&primitive.x1===wallX-.18&&primitive.x2===wallX+.18);
    expect(outlines).toHaveLength(4);
    const requestedCenters=[-halfSeparation,halfSeparation];
    const expectedBounds=requestedCenters.flatMap(center=>[center-halfWidth,center+halfWidth]).sort((a,b)=>a-b);
    expect(outlines.map(({primitive})=>primitive.kind==='line'?primitive.y1:NaN).sort((a,b)=>a-b)
      .map(y=>Number(y.toFixed(12)))).toEqual(expectedBounds.map(y=>Number(y.toFixed(12))));
    const overlapLow=Math.max(-halfSeparation-halfWidth,halfSeparation-halfWidth);
    const overlapHigh=Math.min(-halfSeparation+halfWidth,halfSeparation+halfWidth);
    expect(overlapHigh-overlapLow).toBeCloseTo(.3,12);

    const viewport:Viewport={width:1440,height:900,dpr:1,scale:1,offsetX:0,offsetY:0};
    const safe={left:30,right:1090,top:30,bottom:700};
    const fitted=fitRippleViewport(viewport,safe)!;
    expect(rippleBoundsFit(fitted,safe)).toBe(true);
    const mapper=createWorldMapper(fitted),wallPixel=mapper.toScreen(wallX,0);
    expect(wallPixel.x).toBeCloseTo(mapper.toX(gridX(WALL_I)),12);
    const expectedEdgePixels=requestedCenters.flatMap(center=>[center-halfWidth,center+halfWidth])
      .map(y=>mapper.toScreen(wallX,y).y).sort((a,b)=>a-b);
    const actualEdgePixels=outlines.map(({primitive})=>primitive.kind==='line'?mapper.toScreen(primitive.x1,primitive.y1).y:NaN)
      .sort((a,b)=>a-b);
    expect(actualEdgePixels).toEqual(expectedEdgePixels);
    expect(marks.some(({tone})=>tone==='screen')).toBe(false);
    expect(marks.some(({tone})=>tone==='profile')).toBe(false);
    expect(marks.some(({primitive})=>primitive.kind==='rect'&&primitive.hatch)).toBe(false);
  });

  it('uses actual aperture runs, physical screen and equal y coordinates for all measured rows',()=>{
    const q=p('fdtd-double-slit-fast'),i=createInitialState(q);
    expect(screenProfilePoints(i)).toEqual([]);
    const s=stepWaveFdtd(i,q,i.averageStartTime+.1).nextState,points=screenProfilePoints(s);
    expect(points.length).toBe(s.ny-2*SPONGE_CELLS);
    for(const [k,pt] of points.entries())expect(pt.y).toBe(gridY(k+SPONGE_CELLS));
    const marks=rippleScene(s,q),walls=marks.filter(m=>m.primitive.kind==='rect'&&m.primitive.hatch);
    expect(walls.length).toBe(3);
    for(const a of s.geometry.apertures)for(let j=a.firstJ;j<=a.lastJ;j++){
      expect(s.speedSnapshot[j*s.nx+s.wallI]).toBeGreaterThan(0);
      expect(walls.some(m=>m.primitive.kind==='rect'&&gridY(j)>=m.primitive.y&&gridY(j)<=m.primitive.y+m.primitive.height)).toBe(false);
    }
    const screen=marks.find(m=>m.tone==='screen'&&m.primitive.kind==='line')!.primitive;
    if(screen.kind==='line'){expect(screen.x1).toBe(gridX(s.screenI));expect(screen.x2).toBe(gridX(s.screenI));}
    expect((s.screenI-s.wallI)*DX).toBeCloseTo(5.5,12);
  },30000);
  it('uses only actual medium boundary in refraction and fits common physical geometry',()=>{
    const q=p('fdtd-refraction-snell'),s=createInitialState(q),marks=rippleScene(s,q);
    expect(marks.some(m=>m.primitive.kind==='rect'&&m.primitive.hatch)).toBe(false);
    const b=marks.find(m=>m.tone==='medium'&&m.primitive.kind==='polyline')!.primitive;
    if(b.kind==='polyline')for(let j=0;j<s.ny;j++){expect(b.points[2*j]!.x).toBe(gridX(s.geometry.boundaryI[j]!)-DX/2);expect(b.points[2*j]!.y).toBeCloseTo(gridY(j)+DX/2,12);}
    const v:Viewport={width:1440,height:900,dpr:1,scale:1,offsetX:0,offsetY:0},safe={left:30,right:1090,top:30,bottom:700};
    expect(rippleBoundsFit(fitRippleViewport(v,safe)!,safe)).toBe(true);
  });
});

describe('W02 single-slit signed legend paint only',()=>{
  const metrics=(text:string,font:string)=>{
    const px=Number.parseFloat(font.match(/([0-9]+)px/)![1]!),w=text.length*px*.6;
    // Deliberately asymmetric ink plus normal antialias guard in the production planner.
    return {width:w,actualBoundingBoxLeft:w/2-.5,actualBoundingBoxRight:w/2+1.5,
      actualBoundingBoxAscent:px*.48,actualBoundingBoxDescent:px*.18};
  };
  type Rect={left:number;right:number;top:number;bottom:number};
  const pixelIntersection=(a:Rect,b:Rect)=>{
    // Pixel-center geometry fixture, not a synthetic browser screenshot.
    const occupied=(lo:number,hi:number)=>Math.max(0,Math.ceil(hi-.5)-Math.ceil(lo-.5));
    return occupied(Math.max(a.left,b.left),Math.min(a.right,b.right))
      *occupied(Math.max(a.top,b.top),Math.min(a.bottom,b.bottom));
  };

  it('rejects the archived ramp/ink geometry and keeps both full measured signs outside the unchanged band',()=>{
    // From the actual 1440×900 PNG run 47044327988 / artifact 15689869466 (44 periods):
    // 749118a5fc427cc18f72bb53e0ef0a597b9142f803747bbf5e39ae28f45dad2e.
    const band={left:700,right:841,top:691,bottom:702};
    const oldInk=[{left:676,right:708,top:691,bottom:699},{left:837,right:870,top:691,bottom:699}];
    expect(oldInk.every(b=>pixelIntersection(b,band)>0)).toBe(true);
    const peers=[{left:580,right:639,top:684,bottom:710},{left:945,right:1030,top:684,bottom:710}];
    const planned=fitSingleSlitLegend(band,{width:1440,height:900},peers,2,metrics)!;
    expect(planned.lane).toBe('inline');
    expect(planned.font).toContain('14px');
    const [minus,plus]=planned.endpoints;
    expect([minus.text,plus.text]).toEqual(['−2.00','+2.00']);
    expect(minus.ink.right).toBeLessThanOrEqual(band.left-8);
    expect(plus.ink.left).toBeGreaterThanOrEqual(band.right+8);
    expect(planned.endpoints.map(({ink})=>pixelIntersection(ink,band))).toEqual([0,0]);
    expect(planned.endpoints.every(({ink})=>peers.every(peer=>pixelIntersection(ink,peer)===0))).toBe(true);
  });

  it('uses an adjacent bounded row without squeezing or dropping magnitudes when the side is occupied',()=>{
    const band={left:84,right:250,top:104,bottom:114};
    const peers=[{left:0,right:80,top:91,bottom:120}];
    for(const measure of [metrics,(text:string,font:string)=>({width:metrics(text,font).width})]){
      const planned=fitSingleSlitLegend(band,{width:268,height:178},peers,.75,measure)!;
      expect(planned.lane).toBe('below');
      expect(planned.font).toContain('14px');
      expect(planned.endpoints.map(p=>p.text)).toEqual(['−0.75','+0.75']);
      for(const {ink} of planned.endpoints){
        expect(ink.left).toBeGreaterThanOrEqual(8);
        expect(ink.right).toBeLessThanOrEqual(260);
        expect(ink.top).toBeGreaterThanOrEqual(band.bottom+8);
        expect(ink.bottom).toBeLessThanOrEqual(170);
        expect(pixelIntersection(ink,band)).toBe(0);
      }
      expect(planned.endpoints[0].ink.right+8).toBeLessThanOrEqual(planned.endpoints[1].ink.left);
    }
    expect(fitSingleSlitLegend({left:-150,right:-1,top:15,bottom:25},{width:268,height:178},[],2,metrics)).toBeNull();
  });

  function recordingCanvas(){
    const bars:Array<{x:number;y:number;width:number;height:number;color:string}>=[];
    const texts:Array<{text:string;ink:Rect;font:string}>=[];
    const paint={font:'10px system-ui',lineWidth:1,globalAlpha:1,fillStyle:'',strokeStyle:'',
      textAlign:'start',textBaseline:'alphabetic',save(){},restore(){},setLineDash(){},
      strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},
      measureText(text:string){return metrics(text,this.font);},
      fillRect(x:number,y:number,width:number,height:number){bars.push({x,y,width,height,color:this.fillStyle});},
      fillText(text:string,x:number,y:number,maxWidth?:number){
        expect(maxWidth).toBeUndefined();
        const b=this.measureText(text);
        texts.push({text,font:this.font,ink:{left:x-b.actualBoundingBoxLeft,right:x+b.actualBoundingBoxRight,
          top:y-b.actualBoundingBoxAscent,bottom:y+b.actualBoundingBoxDescent}});
      }};
    return{ctx:paint as unknown as CanvasRenderingContext2D,bars,texts};
  }

  it('keeps all 48 ramp samples, the physical mapping and original peer captions in compact and large mock paints',()=>{
    const q=p('fdtd-single-slit-diffraction'),s=createInitialState(q);
    for(const [width,height,dpr,theme] of [[1024,576,2,'chalkboard'],[1280,720,1,'chalkboard'],[1440,900,1,'chalkboard'],[3840,2160,2,'projector']] as const){
      const m=recordingCanvas();
      const v:Viewport={width,height,dpr,theme,scale:1,offsetX:0,offsetY:0};
      const fitted=fitRippleViewport(v,{left:38,right:width-58,top:70,bottom:height-110})!;
      const active=new Set(['waveField','screenProfile']);
      renderRipple(m.ctx,s,q,fitted,active);
      const ramp=m.bars.slice(-48),start=ramp[0]!,end=ramp.at(-1)!;
      expect(ramp.map(r=>r.color)).toEqual(Array.from({length:48},(_,i)=>
        'rgb('+rippleColor((i/47*2-1)*2,2,theme==='projector').join(',')+')'));
      const ppm=Math.min(width,height)*.24*fitted.scale;
      expect(start.width).toBeCloseTo(.043*ppm,10);
      expect(end.x+end.width-start.x).toBeCloseTo((47*.042+.043)*ppm,10);
      expect(start.height).toBeCloseTo(.16*ppm,10);
      expect(end.y).toBe(start.y);
      const band={left:start.x,right:end.x+end.width,top:start.y,bottom:start.y+start.height};
      const endpoints=m.texts.filter(t=>['−2.00','+2.00'].includes(t.text));
      expect(endpoints.map(t=>t.text)).toEqual(['−2.00','+2.00']);
      for(const t of endpoints){
        expect(Number.parseFloat(t.font.match(/([0-9]+)px/)![1]!)).toBeGreaterThanOrEqual(14);
        expect(pixelIntersection(t.ink,band)).toBe(0);
      }
      for(const text of ['接收屏','屏幕均方位移 ⟨u²⟩','尚未开始平均','L=5.50 m']){
        expect(m.texts.some(t=>t.text===text)).toBe(true);
      }
      const hidden=recordingCanvas();
      renderRipple(hidden.ctx,s,q,fitted,new Set(['screenProfile']));
      expect(hidden.bars.filter(b=>b.color.startsWith('rgb('))).toHaveLength(0);
      expect(hidden.texts.some(t=>['−2.00','+2.00'].includes(t.text))).toBe(false);
    }
    const exact=p('fdtd-double-slit-interference'),stock=recordingCanvas();
    const nearV:Viewport={width:1440,height:900,dpr:1,scale:1,offsetX:0,offsetY:0};
    const nearFit=fitRippleViewport(nearV,{left:38,right:1382,top:70,bottom:790})!;
    renderRipple(stock.ctx,createInitialState(exact),exact,nearFit,new Set(['waveField','screenProfile']));
    const bars=stock.bars.slice(-48),f=bars[0]!,l=bars.at(-1)!;
    const band={left:f.x,right:l.x+l.width,top:f.y,bottom:f.y+f.height};
    const endpoint=stock.texts.filter(t=>['−2.00','+2.00'].includes(t.text));
    expect(endpoint.map(x=>x.text)).toEqual(['−2.00','+2.00']);
    expect(endpoint.every(x=>pixelIntersection(x.ink,band)===0&&Number.parseFloat(x.font)>=14)).toBe(true);
    const legacy={...p('fdtd-double-slit-fast'),amplitude:.9},old=recordingCanvas();
    const v:Viewport={width:1440,height:900,dpr:1,scale:1,offsetX:0,offsetY:0};
    const fitted=fitRippleViewport(v,{left:38,right:1382,top:70,bottom:790})!;
    renderRipple(old.ctx,createInitialState(legacy),legacy,fitted,new Set(['waveField','screenProfile']));
    const outsideStockEndpoints=old.texts.filter(t=>['−1.80','+1.80'].includes(t.text));
    expect(outsideStockEndpoints.map(t=>t.font)).toEqual(['11px system-ui','11px system-ui']);
  });
});
