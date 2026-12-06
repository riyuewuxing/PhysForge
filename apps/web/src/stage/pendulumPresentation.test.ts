import { describe, expect, it } from 'vitest';
import { pendulumCardWorld, pendulumTeachingBounds } from '../../../../simulations/mech-shm-resonance/diagramGeometry.js';
import { fitPendulumPresentation } from './pendulumPresentation.js';
import { getPixelsPerMeter } from './ViewportController.js';

describe('M11 classroom camera',()=>{
  it('reserves the actual side card and driven rod sweep',()=>{
    for(const length of [.4,1,3]){
      const bounds=pendulumTeachingBounds(length,'forced-resonance');
      const card=pendulumCardWorld(length);
      expect(bounds.minX).toBeLessThan(card.x);
      expect(bounds.minY).toBeLessThan(card.y-card.height);
      expect(bounds.maxY).toBeGreaterThan(length);
      expect(bounds.maxX).toBeGreaterThan(length);
    }
  });
  it('magnifies small-angle comparison inside a measured 1080p overlay-free lane',()=>{
    const view={width:1920,height:1080,dpr:1,scale:1,offsetX:0,offsetY:0};
    const safe={left:24,right:1430,top:112,bottom:960};
    const fit=fitPendulumPresentation(view,1,'pendulum-compare',safe)!;
    expect(fit.contentBounds.left).toBeGreaterThanOrEqual(safe.left-1e-6);
    expect(fit.contentBounds.right).toBeLessThanOrEqual(safe.right+1e-6);
    expect(fit.contentBounds.bottom).toBeLessThanOrEqual(safe.bottom+1e-6);
    expect(getPixelsPerMeter(fit.camera)).toBeGreaterThan(1.45*getPixelsPerMeter(view));
    expect(fitPendulumPresentation(view,1,'pendulum-compare',{...safe,right:275})).toBeNull();
  });
});
