import { describe,expect,it } from 'vitest';
import { createWorldMapper } from '@physforge/sim-sdk';
import { createInitialState,stepSandbox,type SandboxParams } from './engine.js';
import { B4_ATWOOD_MASS_PAPER_INK,B4_SPRING_APPARATUS,B4_SPRING_CLASSROOM_ENVELOPE,
  b4AtwoodTypography,b4SpringNaturalCamera } from './classroomView.js';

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
