import { describe,expect,it } from 'vitest';
import { createWorldMapper,resolvePluginParams } from '@physforge/sim-sdk';
import { opticsRayStudioPlugin } from './plugin.js';
import { createInitialState,type OpticsParams } from './engine.js';
import { opticalScene } from './sceneGeometry.js';
import { heroBeamStyle,heroRayPaintGeometry,resolveOpticsSliceCamera,TIR_WINDOW,tirCriticalEquation,resolveTirInkScale } from './visualStyle.js';

describe('B3 hero presentation geometry',()=>{
  it('keeps optical ink proportional in large viewports without scaling by DPR or camera zoom',()=>{
    const base=resolveTirInkScale(976,650,754);
    expect(base).toEqual({beam:1,font:1,detail:1});
    for(const ratio of [1,2,3,4]){
      const s=resolveTirInkScale(976*ratio,650*ratio,754*ratio);
      expect(s.beam).toBeCloseTo(base.beam*ratio,10);
      expect(s.font).toBeCloseTo(base.font*ratio,10);
      expect(heroBeamStyle(1,s.beam,false)!.coreWidth).toBeCloseTo(heroBeamStyle(1,base.beam,false)!.coreWidth*ratio,10);
    }
    expect(resolveTirInkScale(390,844,390)).toEqual({beam:.76,font:.82,detail:1});
    expect(resolveTirInkScale(3840,2160,3000).beam).toBeGreaterThan(3);
    expect(resolveTirInkScale(1920,1080,650).beam).toBe(1);
    expect(resolveTirInkScale(NaN,1080)).toEqual({beam:.76,font:.82,detail:1});
  });
  it('does not reserve the inspector twice in a standalone optical slice',()=>{
    for(const [width,height] of [[1100,819],[684,640],[800,520]] as const){
      for(const angle of [0,35,41,50,85]){
        const p=resolvePluginParams<OpticsParams>(opticsRayStudioPlugin.paramSchema,{sceneMode:'tir-interface',incidentAngleDeg:angle,n1:1.5,n2:1,animateSweep:false});
        const m=createWorldMapper({width,height,dpr:1,...resolveOpticsSliceCamera(p,width,height)});
        expect(m.toX(0)).toBeCloseTo(width/2,10);
        expect(m.toX(-TIR_WINDOW.halfWidth)).toBeGreaterThan(12);
        expect(m.toX(TIR_WINDOW.halfWidth)).toBeLessThan(width-12);
        for(const ray of createInitialState(p).rays){
          for(const q of [ray.from,ray.to]){
            const s=m.toScreen(q.x,q.y);
            expect(s.x).toBeGreaterThan(12);expect(s.x).toBeLessThan(width-12);
            expect(s.y).toBeGreaterThan(12);expect(s.y).toBeLessThan(height-12);
          }
          const a=m.toScreen(ray.from.x,ray.from.y),b=m.toScreen(ray.to.x,ray.to.y);
          expect(b.x-a.x).toBeCloseTo((ray.to.x-ray.from.x)*m.ppm,10);
          expect(b.y-a.y).toBeCloseTo(-(ray.to.y-ray.from.y)*m.ppm,10);
        }
      }
    }
  });
  it('uses the measured landscape reference lane without clipping any real ray or changing angles',()=>{
    const width=972,height=509,lane=740;
    for(const n1 of [1,1.5,2.4])for(const n2 of [1,1.33,2.4])for(const angle of [0,35,41,50,85]){
      const p=resolvePluginParams<OpticsParams>(opticsRayStudioPlugin.paramSchema,{sceneMode:'tir-interface',incidentAngleDeg:angle,n1,n2,animateSweep:false});
      const m=createWorldMapper({width,height,dpr:1,...resolveOpticsSliceCamera(p,width,height,lane)});
      expect(m.toX(0)).toBeGreaterThan(lane/2+40);
      expect(m.toX(-TIR_WINDOW.halfWidth)).toBeGreaterThan(12);
      expect(m.toX(TIR_WINDOW.halfWidth)).toBeLessThan(lane-12);
      for(const ray of createInitialState(p).rays){
        const a=m.toScreen(ray.from.x,ray.from.y),b=m.toScreen(ray.to.x,ray.to.y);
        for(const q of [a,b]){expect(q.x).toBeGreaterThan(12);expect(q.x).toBeLessThan(lane-12);expect(q.y).toBeGreaterThan(12);expect(q.y).toBeLessThan(height-12);}
        expect(b.x-a.x).toBeCloseTo((ray.to.x-ray.from.x)*m.ppm,9);
        expect(b.y-a.y).toBeCloseTo(-(ray.to.y-ray.from.y)*m.ppm,9);
      }
    }
  });
  it('fits all five other optical presets using their real shared scene bounds',()=>{
    for(const preset of opticsRayStudioPlugin.presets.slice(1)){
      const p=resolvePluginParams<OpticsParams>(opticsRayStudioPlugin.paramSchema,preset.params);
      const b=opticalScene(createInitialState(p),p).bounds;
      for(const [width,height] of [[1100,819],[684,640],[800,520]] as const){
        const m=createWorldMapper({width,height,dpr:1,...resolveOpticsSliceCamera(p,width,height)});
        expect((m.toX(b.minX)+m.toX(b.maxX))/2).toBeCloseTo(width/2,9);
        expect((m.toY(b.minY)+m.toY(b.maxY))/2).toBeCloseTo(height/2,9);
        expect(m.toX(b.minX)).toBeGreaterThan(12);expect(m.toX(b.maxX)).toBeLessThan(width-12);
        expect(m.toY(b.maxY)).toBeGreaterThan(12);expect(m.toY(b.minY)).toBeLessThan(height-12);
      }
    }
  });
  it('fits all optical presets within a measured portrait inspector lane',()=>{
    for(const preset of opticsRayStudioPlugin.presets){
      const p=resolvePluginParams<OpticsParams>(opticsRayStudioPlugin.paramSchema,preset.params);
      const b=p.sceneMode==='tir-interface'?{minX:-TIR_WINDOW.halfWidth,maxX:TIR_WINDOW.halfWidth,minY:-TIR_WINDOW.halfHeight,maxY:TIR_WINDOW.halfHeight}:opticalScene(createInitialState(p),p).bounds;
      for(const [width,height,lane] of [[720,976,419],[976,528,675],[796,342,495]] as const){
        const m=createWorldMapper({width,height,dpr:1,...resolveOpticsSliceCamera(p,width,height,lane)});
        expect(m.toX(b.minX)).toBeGreaterThan(12);
        expect(m.toX(b.maxX)).toBeLessThan(lane-12);
        expect(m.toY(b.maxY)).toBeGreaterThan(12);
        expect(m.toY(b.minY)).toBeLessThan(height-12);
        expect(m.toX(1)-m.toX(0)).toBeCloseTo(m.toY(0)-m.toY(1),10);
      }
    }
  });
  it('keeps precise outgoing tips and incidence contact on the physical ray centerline',()=>{
    const from={x:320,y:220};
    for(const length of [1,50,240])for(const angle of [-Math.PI/2,-.61,0,.95,Math.PI]){
      const ux=Math.cos(angle),uy=Math.sin(angle),to={x:from.x+length*ux,y:from.y+length*uy};
      for(const incident of [false,true])for(const scale of [.76,1,1.2]){
        const g=heroRayPaintGeometry(from,to,incident,scale)!;
        const along=(p:{x:number;y:number})=>(p.x-from.x)*ux+(p.y-from.y)*uy;
        const cross=(p:{x:number;y:number})=>(p.x-from.x)*uy-(p.y-from.y)*ux;
        expect(cross(g.tip)).toBeCloseTo(0,9);expect(cross(g.shaft)).toBeCloseTo(0,9);
        expect((g.corner1.x+g.corner2.x)/2).toBeCloseTo(g.tip.x-ux*Math.min(20*scale,length*.22),9);
        expect(cross(g.corner1)).toBeCloseTo(-cross(g.corner2),9);
        if(incident){expect(g.shaft).toEqual(to);expect(along(g.tip)).toBeLessThan(length);}
        else{expect(g.tip).toEqual(to);expect(along(g.shaft)).toBeLessThan(length);}
        expect(along(g.shaft)).toBeGreaterThan(0);
      }
    }
    expect(heroRayPaintGeometry(from,from,false,1)).toBeNull();
    expect(heroRayPaintGeometry(from,{x:400,y:220},false,0)).toBeNull();
  });
  it('has no visual beam for zero/nonfinite power and preserves monotonic compressed brightness',()=>{
    expect(heroBeamStyle(0,1,false)).toBeNull();
    expect(heroBeamStyle(NaN,1,false)).toBeNull();
    expect(heroBeamStyle(1,0,false)).toBeNull();
    for(const paper of [false,true]){
      const low=heroBeamStyle(.04,1,paper)!,high=heroBeamStyle(.9,1,paper)!;
      for(const key of ['outerWidth','outerAlpha','transitionWidth','transitionAlpha','middleWidth','middleAlpha','innerWidth','innerAlpha','coreWidth','coreAlpha','highlightWidth','highlightAlpha'] as const)
        expect(high[key]).toBeGreaterThan(low[key]);
      expect(high.coreAlpha).toBeLessThanOrEqual(1);
      expect(heroBeamStyle(2,1,paper)).toEqual(heroBeamStyle(1,1,paper));
    }
  });
});

describe('H73 B3 live critical-angle formula',()=>{
  it('displays the actual critical angle without requiring expanded numeric readouts',()=>{
    for(const [n1,n2] of [[1.5,1],[1.6,1.4],[2,1],[1.5,1.5],[1,1.5]] as const){
      const p=resolvePluginParams<OpticsParams>(opticsRayStudioPlugin.paramSchema,{sceneMode:'tir-interface',incidentAngleDeg:35,n1,n2,animateSweep:false});
      const s=createInitialState(p),f=opticsRayStudioPlugin.formatFormulas?.(s,p)[0];
      // The reference formula card intentionally breaks long equalities
      // across lines. Remove only the exact alignment marker (\\{}), not
      // mathematical tokens, before checking the full original equation.
      const semanticLatex=f?.latex.replaceAll(String.raw`\\{}`,'');
      expect(semanticLatex).toContain(tirCriticalEquation(s.criticalAngleDeg));
      expect(f?.latex).toContain(String.raw`\begin{gathered}`);
      expect(f?.latex).toContain(String.raw`\end{gathered}`);
      if(n1>n2) expect(f?.substitutedLatex).toContain('C='+s.criticalAngleDeg!.toFixed(1)+String.raw`^\circ`);
      else expect(f?.substitutedLatex).not.toContain('C=');
      if(n1>n2){expect(s.criticalAngleDeg).toBeCloseTo(Math.asin(n2/n1)*180/Math.PI,10);expect(f?.latex).toContain(s.criticalAngleDeg!.toFixed(1)+'^\\circ');}
      else{expect(s.criticalAngleDeg).toBeNull();expect(f?.latex).toContain('无临界角');expect(f?.latex).not.toContain('C=0');}
    }
  });
});

describe('TIR half-space label semantics',()=>{
  it('never moves medium, angle or propagating-ray labels into the opposite half-space or inspector',()=>{
    // Deliberately independent approximate font metrics; real Chromium paint
    // measurements are additionally retained in the browser acceptance matrix.
    for(const [width,height,lane] of [[976,528,675],[720,976,419],[1392,852,1091],[684,640,684]] as const){
      for(const [n1,n2] of [[1.5,1],[1,1.5],[1.5,1.5],[2.2,1],[1,2]] as const){
        for(const angle of [0,5,15,27,35,41,42,60,85]){
          const p=resolvePluginParams<OpticsParams>(opticsRayStudioPlugin.paramSchema,{sceneMode:'tir-interface',incidentAngleDeg:angle,n1,n2,animateSweep:false});
          const state=createInitialState(p);
          const vp={width,height,dpr:1,...resolveOpticsSliceCamera(p,width,height,lane),opticalLabelRight:lane};
          const hit=createWorldMapper(vp).toScreen(0,0);
          const calls:{text:string,x:number,y:number,w:number,h:number}[]=[];
          const noop=()=>{};
          const gradient=()=>({addColorStop:noop});
          const ctx={
            font:'14px sans-serif', save:noop,restore:noop,beginPath:noop,closePath:noop,moveTo:noop,lineTo:noop,arc:noop,
            fill:noop,stroke:noop,fillRect:noop,setLineDash:noop,strokeText:noop,
            createLinearGradient:gradient,createRadialGradient:gradient,
            measureText(text:string){const px=Number(/([\d.]+)px/.exec(this.font)?.[1]??14);return {width:[...text].reduce((w,c)=>w+(c.charCodeAt(0)>255?px:px*.57),0),actualBoundingBoxAscent:px*.5,actualBoundingBoxDescent:px*.5};},
            fillText(text:string,x:number,y:number){const m=this.measureText(text);calls.push({text,x,y,w:m.width,h:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent});}
          };
          opticsRayStudioPlugin.renderCanvas!(ctx as unknown as CanvasRenderingContext2D,state,p,vp,new Set(['medium','normalLine','rays']));
          expect(calls.filter(c=>c.text.startsWith('介质 '))).toHaveLength(2);
          expect(calls).toHaveLength(3+(state.refractedAngleDeg===null?0:1)+state.rays.filter(r=>r.intensity>1e-12&&r.label).length);
          for(const c of calls){
            expect(c.x-c.w/2).toBeGreaterThanOrEqual(0);
            expect(c.x+c.w/2).toBeLessThanOrEqual(lane);
            if(/^(介质 1|θ₁|入射光|反射光|全反射光)/.test(c.text))expect(c.y+c.h/2).toBeLessThan(hit.y);
            else if(/^(介质 2|θ₂|折射光)/.test(c.text))expect(c.y-c.h/2).toBeGreaterThan(hit.y);
            else throw Error('unrecognized optical label '+c.text);
          }
        }
      }
    }
  });
});
