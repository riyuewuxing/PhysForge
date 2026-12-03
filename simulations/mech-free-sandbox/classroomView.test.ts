import { describe,expect,it } from 'vitest';
import { createWorldMapper, screenToWorld } from '@physforge/sim-sdk';
import { fitPresentationDiagram, presentationDiagramBounds, workbenchDiagramBounds } from '../../apps/web/src/stage/presentationCamera.js';
import { createInitialState,stepSandbox,type SandboxParams } from './engine.js';
import { B4_ATWOOD_APPARATUS,B4_ATWOOD_MASS_PAPER_INK,B4_SPRING_APPARATUS,B4_SPRING_CLASSROOM_ENVELOPE,
  b4AtwoodCompactPresentationLayout,b4AtwoodTypography,b4SpringNaturalCamera } from './classroomView.js';

const sizes=[[320,240],[944,582],[1232,672],[1462,913],[1955,1249],[2979,1937]] as const;
const projectorContrast=(hex:string)=>{
  const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return 1.05/(.05+.2126*c[0]!+.7152*c[1]!+.0722*c[2]!);
};

describe('B4 fixed spring classroom envelope',()=>{
  it('centers the real subject at every viewport without counting the support rail',()=>{
    const b=B4_SPRING_APPARATUS,n=B4_SPRING_CLASSROOM_ENVELOPE;
    expect(b.minX).toBeCloseTo(-3.35,12);
    expect(b.maxX).toBeCloseTo(1.08,12);
    expect((b.maxX-b.minX)/(n.maxX-n.minX)).toBeCloseTo(.72,12);
    expect((b.maxY-b.minY)/(n.maxY-n.minY)).toBeCloseTo(.70,12);
    for(const [width,height] of sizes){
      const camera=b4SpringNaturalCamera(width,height);
      const mapper=createWorldMapper({width,height,dpr:1,...camera});
      const [lo,hi]=[mapper.toScreen(n.minX,n.maxY),mapper.toScreen(n.maxX,n.minY)];
      expect(lo.x).toBeGreaterThanOrEqual(24-1e-8);
      expect(lo.y).toBeGreaterThanOrEqual(24-1e-8);
      expect(hi.x).toBeLessThanOrEqual(width-24+1e-8);
      expect(hi.y).toBeLessThanOrEqual(height-24+1e-8);
      expect(mapper.toX((b.minX+b.maxX)/2)).toBeCloseTo(width/2,9);
      expect(mapper.toY((b.minY+b.maxY)/2)).toBeCloseTo(height/2,9);
    }
    const [width,height]=[944,582];
    const map=createWorldMapper({width,height,dpr:1,...b4SpringNaturalCamera(width,height)});
    expect(map.len(.56)).toBeGreaterThan(80);
    expect(map.len(b.maxX-b.minX)).toBeCloseTo(.72*(width-48),8);
    expect(map.toX(-5)).toBeLessThan(0); // Ideal support continues past the viewport.
  });

  it('retains the fixed post, actual attachments and every oscillator pose over a full period',()=>{
    const b=B4_SPRING_APPARATUS, params:SandboxParams={scenario:'spring-oscillator',gravity:9.8,
      restitution:0,friction:0,massRatio:1,inclineDeg:30,springK:20};
    const {scale,offsetX,offsetY}=b4SpringNaturalCamera(944,582);
    const map=createWorldMapper({width:944,height:582,dpr:1,scale,offsetX,offsetY});
    for(const springK of [5,20,50]){
      const p={...params,springK};
      let state=createInitialState(p);
      const fixed=state.bodies.find(v=>v.id==='anchor')!,floor=state.bodies.find(v=>v.id==='floor')!;
      expect(fixed.x-fixed.halfW).toBeCloseTo(b.minX,12);
      expect(fixed.y-fixed.halfH).toBeCloseTo(b.minY,12);
      expect(fixed.y+fixed.halfH).toBeCloseTo(b.maxY,12);
      let shortest=Infinity,longest=0;
      const dt=2*Math.PI/Math.sqrt(springK)/256;
      for(let i=0;i<=256;i++){
        const mass=state.bodies.find(v=>v.id==='mass-block')!;
        const length=mass.x-mass.halfW-(fixed.x+fixed.halfW);
        shortest=Math.min(shortest,length);longest=Math.max(longest,length);
        expect(mass.y-mass.halfH).toBeCloseTo(floor.y+floor.halfH,12);
        expect(mass.y).toBeCloseTo(fixed.y,12);
        expect(map.toX(mass.x+mass.halfW)).toBeLessThanOrEqual(map.toX(b.maxX)+1e-8);
        expect(map.toX(mass.x-mass.halfW)).toBeGreaterThan(map.toX(fixed.x+fixed.halfW));
        if(i<256)state=stepSandbox(state,p,dt).nextState;
      }
      expect(shortest).toBeCloseTo(1.07,9);
      expect(longest).toBeCloseTo(3.57,9);
      expect(state.bodies.find(v=>v.id==='mass-block')!.x).toBeCloseTo(.8,9);
    }
  });
});

describe('B4 Atwood screen typography',()=>{
  it('keeps compact pixels, scales at 4K, and fits the resized hover bubble',()=>{
    const a=b4AtwoodTypography(944,582),b=b4AtwoodTypography(1462,913),c=b4AtwoodTypography(2979,1937);
    expect([a.velocityPx,a.massIdlePx,a.massHoverPx,a.statusPx,a.speedGap]).toEqual([13,11,12,13,9]);
    expect([b.velocityPx,b.massIdlePx,b.statusPx]).toEqual([15,12,14]);
    expect([c.velocityPx,c.massIdlePx,c.massHoverPx,c.statusPx,c.speedGap]).toEqual([22,18,19,20,15]);
    expect(c.massHoverHeight).toBeGreaterThan(c.massHoverPx);
    expect(c.statusBaseline).toBeGreaterThan(c.statusPx);
    expect(b4AtwoodTypography(900,2979)).toEqual(b4AtwoodTypography(2979,900));
  });

  it('uses strong projector contrast for the numeric mass label',()=>{
    expect(projectorContrast(B4_ATWOOD_MASS_PAPER_INK)).toBeGreaterThan(7);
    expect(projectorContrast(B4_ATWOOD_MASS_PAPER_INK)).toBeGreaterThan(projectorContrast('#f472b6'));
  });
});


describe('B4 compact fullscreen Atwood camera', () => {
  const model = 'builder-mechanics-lab';
  const params: SandboxParams = { scenario: 'atwood-constrained', gravity: 9.8, restitution: 1,
    friction: 0, massRatio: 2, inclineDeg: 30, springK: 20 };
  const baseViewport = { width: 944, height: 582, dpr: 1, scale: .822287677957781, offsetX: -92.8, offsetY: -34.92 };
  const within = (bounds: {left:number;right:number;top:number;bottom:number},
    safe: {left:number;right:number;top:number;bottom:number}) => {
    expect(bounds.left).toBeGreaterThanOrEqual(safe.left - 1e-8);
    expect(bounds.right).toBeLessThanOrEqual(safe.right + 1e-8);
    expect(bounds.top).toBeGreaterThanOrEqual(safe.top - 1e-8);
    expect(bounds.bottom).toBeLessThanOrEqual(safe.bottom + 1e-8);
  };

  it('changes only the compact presentation fit, retaining studio, wide, spring and unrelated paths', () => {
    expect(workbenchDiagramBounds(model, params)).toBeNull();
    expect(presentationDiagramBounds(model, params)).toBeNull(); // Generic fit metadata is unchanged.
    for (const [width, height] of [[320,240], [679,582], [944,429], [944,661], [1041,630],
      [1232,672], [1462,913], [1955,1249], [2979,1937]] as const) {
      expect(fitPresentationDiagram(model, params, {...baseViewport, width, height})).toBeNull();
    }
    expect(fitPresentationDiagram(model, params, {...baseViewport, width: Number.NaN})).toBeNull();
    expect(fitPresentationDiagram(model, {...params, scenario:'elastic-collision'}, baseViewport)).toBeNull();
    expect(fitPresentationDiagram(model, {...params, scenario:'incline-slide'}, baseViewport)).toBeNull();
    expect(fitPresentationDiagram(model, {...params, scenario:'newtons-cradle'}, baseViewport)).toBeNull();
    const spring = {...params, scenario:'spring-oscillator'};
    expect(presentationDiagramBounds(model, spring)).toBe(B4_SPRING_CLASSROOM_ENVELOPE);
    expect(workbenchDiagramBounds(model, spring)).toBe(B4_SPRING_CLASSROOM_ENVELOPE);
    const springBase = {...baseViewport, ...b4SpringNaturalCamera(944,582)};
    expect(fitPresentationDiagram(model, spring, springBase)?.camera.scale).toBeCloseTo(springBase.scale, 10);
  });

  it('fits the measured docked camera, retaining scale across DPR and measuring the true vertical subject', () => {
    for (const [width,height] of [[680,430], [691,438], [944,582], [1030,630], [1040,660]] as const) {
      const spec = b4AtwoodCompactPresentationLayout(width,height)!;
      const viewport = {...baseViewport, width, height};
      const fit = fitPresentationDiagram(model, params, viewport)!;
      const dpiFit = fitPresentationDiagram(model, params, {...viewport, dpr: 2})!;
      expect(fit.camera.scale).toBeCloseTo(dpiFit.camera.scale, 12);
      expect(fit.camera.offsetX).toBeCloseTo(dpiFit.camera.offsetX, 12);
      expect(fit.camera.offsetY).toBeCloseTo(dpiFit.camera.offsetY, 12);
      within(fit.contentBounds, spec.safe);
      const m = createWorldMapper(fit.camera);
      expect(m.len(spec.apparatus.maxY - spec.apparatus.minY) / (spec.safe.bottom - spec.safe.top)).toBeCloseTo(.76, 9);
      expect(m.toY(spec.apparatus.maxY)).toBeGreaterThan(42);
      expect(m.toY(spec.apparatus.minY)).toBeLessThan(height - 24);
    }
    const measured = fitPresentationDiagram(model, params, baseViewport)!;
    const m = createWorldMapper(measured.camera);
    // Translated using the archived 1280×720 B4 stage origin (1,77);
    // the title ends at y=68, formula starts at x=952, controls at y=662.
    expect(measured.contentBounds.top + 77).toBeGreaterThan(68 + 10);
    expect(measured.contentBounds.right + 1).toBeLessThan(952 - 10);
    expect(measured.contentBounds.bottom + 77).toBeLessThan(662 - 10);
    expect(m.ppm).toBeCloseTo(149.308, 2);
    expect(m.len(.44)).toBeGreaterThan(65);
    expect(m.len(.48)).toBeGreaterThan(71);
    // The preceding 944×582 browser actual camera was 114.857 CSS px/m.
    expect(m.ppm / createWorldMapper(baseViewport).ppm).toBeGreaterThan(1.29);
  });

  it('retains both actual analytic first contacts, balanced/zero gravity, and each visible label or tooltip', () => {
    const apparatus = B4_ATWOOD_APPARATUS;
    expect(apparatus.minX).toBeCloseTo(-.5, 12);
    expect(apparatus.maxX).toBeCloseTo(.52, 12);
    expect(apparatus.minY).toBeCloseTo(-.946504113, 9);
    expect(apparatus.maxY).toBeCloseTo(1.68, 12);
    const type = b4AtwoodTypography(944,582);
    const fit = fitPresentationDiagram(model, params, baseViewport)!;
    const minFit = fitPresentationDiagram(model, params, {...baseViewport, width:680, height:430})!;
    const maxFit = fitPresentationDiagram(model, params, {...baseViewport, width:1040, height:660})!;
    const cameras = [fit, minFit, maxFit].map(({camera})=>({
      camera, map:createWorldMapper(camera), safe:b4AtwoodCompactPresentationLayout(camera.width,camera.height)!.safe
    }));
    for (const [massRatio, gravity] of [[.5,9.8],[.5,15],[1,9.8],[2,9.8],[5,15],[5,0]] as const) {
      const p={...params, massRatio, gravity};
      expect(fitPresentationDiagram(model, p, baseViewport)).toEqual(fit);
      let state = createInitialState(p);
      const isMoving = massRatio !== 1 && gravity > 0;
      for (let i = 0; i < (isMoving ? 320 : 17); i++) {
        const l = state.bodies.find(b=>b.id==='atwood-left')!, r = state.bodies.find(b=>b.id==='atwood-right')!;
        const pulley = state.bodies.find(b=>b.id==='pulley')!;
        for (const b of [pulley,l,r]) {
          expect(b.x - b.halfW).toBeGreaterThanOrEqual(apparatus.minX - 1e-10);
          expect(b.x + b.halfW).toBeLessThanOrEqual(apparatus.maxX + 1e-10);
          expect(b.y - b.halfH).toBeGreaterThanOrEqual(apparatus.minY - 1e-10);
          expect(b.y + b.halfH).toBeLessThanOrEqual(apparatus.maxY + 1e-10);
        }
        if (i % 8 === 0 || state.terminal) {
          for (const {camera,map,safe} of cameras) {
            const xl=map.toX(l.x-l.halfW)-type.speedGap, xr=map.toX(r.x+r.halfW)+type.speedGap;
            const yl=map.toY(l.y), yr=map.toY(r.y);
            within({left:xl-146,right:xl,top:yl-13,bottom:yl+9},safe);
            within({left:xr,right:xr+146,top:yr-13,bottom:yr+9},safe);
            const handle=map.toScreen(r.x,r.y+r.halfH+.5);
            within({left:handle.x+10,right:handle.x+74,top:handle.y-11,bottom:handle.y+8},safe);
            const hoverTop=handle.y-18-type.massHoverHeight/2;
            const hoverBottom=handle.y-18+type.massHoverHeight/2;
            within({left:handle.x+14,right:handle.x+92,top:hoverTop,bottom:hoverBottom},safe);
            expect(handle.x+10).toBeGreaterThan(map.toX(pulley.x+pulley.halfW)+6);
            expect(handle.y+8).toBeLessThan(map.toY(r.y+r.halfH)-6);
            expect(hoverBottom).toBeLessThan(yr-13-6);
            const back=screenToWorld(handle.x,handle.y,camera);
            expect(back.x).toBeCloseTo(r.x,11);
            expect(back.y).toBeCloseTo(r.y+r.halfH+.5,11);
          }
        }
        if (state.terminal) break;
        state=stepSandbox(state,p,1/240).nextState;
      }
      if (isMoving) {
        expect(state.terminal).toBe('pulley-contact');
        const high = state.bodies.find(b=>b.id===(massRatio>1?'atwood-left':'atwood-right'))!;
        expect(high.y).toBeCloseTo(massRatio>1 ? .906504113 : .882871871,7);
      } else {
        expect(state.terminal).toBeUndefined();
        for (const b of state.bodies.filter(b=>b.dynamic)) expect(b.y).toBeCloseTo(.1,11);
      }
    }
  });
});
