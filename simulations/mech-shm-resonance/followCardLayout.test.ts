import { describe, expect, it } from 'vitest';
import { fitPendulumFollowCard } from './diagramGeometry.js';

const release=Math.PI/3, ppm=147.84, L=1.2, bobX=542.08;
const priorStudio={
  area:{left:12,right:1219,top:72}, height:672, bobX, ppm, length:L, angle:release,
  rodLabelLeft:81, handleLabelLeft:64,
  obstacles:[
    {x:1083,y:340,width:272,height:638}, // actual parameter panel
    {x:615,y:586,width:410,height:146}, // actual floating scope
  ]
};

describe('M11 normalized Bob-follow readout placement', () => {
  it('keeps the real native-size card below the lock badge and outside the whole comparator swing', () => {
    const fit=fitPendulumFollowCard(priorStudio);
    expect(fit).not.toBeNull();
    expect(fit!.left).toBe(12);
    expect(fit!.top).toBe(72);
    expect(fit!.right).toBeCloseTo(198.2784,6);
    expect(fit!.bottom).toBeCloseTo(216.01355294,6);
    expect(fit!.worldLeft).toBeCloseTo(220.97313033,6);
    expect(fit!.clearance).toBeCloseTo(20.69473033,6);
    // Every pair of permitted physical and linear angles is covered. They
    // diverge in time, so checking only initial synchrony would be inadequate.
    for(let trueStep=-10;trueStep<=10;trueStep++)for(let ghostStep=-10;ghostStep<=10;ghostStep++) {
      const th=release*trueStep/10, ph=release*ghostStep/10;
      const ghostX=bobX+L*ppm*(Math.sin(ph)-Math.sin(th));
      expect(ghostX-Math.max(4,.08*ppm)-2).toBeGreaterThan(fit!.right+2);
    }
  });
  it('does not steal a physical lane, shift the annotated world, or blindly clamp under visible chrome', () => {
    expect(fitPendulumFollowCard({...priorStudio,bobX:505})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,rodLabelLeft:300})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,obstacles:[{x:29,y:155,width:24,height:48}]})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,obstacles:[{x:205,y:155,width:14,height:48}]})).toBeNull(); // outer stroke too
  });
  it('reports no proven lane at unusable dimensions or invalid measurement inputs', () => {
    expect(fitPendulumFollowCard({...priorStudio,area:{...priorStudio.area,right:129}})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,height:208})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,angle:Math.PI})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,ppm:NaN})).toBeNull();
    expect(fitPendulumFollowCard({...priorStudio,obstacles:[{x:NaN,y:100,width:12,height:12}]})).toBeNull();
  });
});
