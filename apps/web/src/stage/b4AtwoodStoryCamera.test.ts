import { describe, expect, it } from 'vitest';
import { getPixelsPerMeter, worldToScreen, type StoryDeck, type Viewport } from '@physforge/sim-sdk';
import { fitB4AtwoodFallbackStoryCamera } from './b4AtwoodStoryCamera.js';
import { b4AtwoodCompactPresentationLayout } from '../../../../simulations/mech-free-sandbox/classroomView.js';

const model = 'builder-mechanics-lab';
const params = { scenario: 'atwood-constrained' };
const atwoodBeat: StoryDeck['beats'][number] = {
  id: 'atwood-udwadia-analytical', title: 'Atwood', caption: 'Atwood', speakerNotes: '',
  paramPatch: params, simAction: 'reset-pause'
};
const deck: StoryDeck = { id: model + ':presets', modelId: model, title: 'B4', beats: [atwoodBeat] };
const narrow: Viewport = {width:690,height:357,dpr:2,scale:.5902360944377751,offsetX:34.5,offsetY:-21.42};
const fitAt = (v: Viewport) => fitB4AtwoodFallbackStoryCamera(model, params, v, deck, true);
// Exact existing B4 Atwood natural-camera formula; used only to verify the
// story's shoulders hand back to the actual fallback, not a synthetic pose.
const natural = (width: number, height: number): Viewport => {
  const stageUnits = Math.min(width, height) * .24;
  return { width, height, dpr: 2,
    scale: Math.max(.1, Math.min(1.1, (width - (width >= 900 ? 300 : 0) - 40) / (3.6 * stageUnits),
      (height - 180) / (3.5 * stageUnits))),
    offsetX: (width - (width >= 900 ? 280 : 0)) / 2 - .45 * width, offsetY: -.06 * height };
};
const effectiveAt = (width: number, height: number) => {
  const v = natural(width, height);
  return fitAt(v)?.camera ?? v;
};

describe('B4 native narrow Atwood preset-story camera', () => {
  it('removes the live 690×404→405 cliff and preserves readable body size at the real taller 690×549 stage', () => {
    const h404 = effectiveAt(690, 404), h405 = effectiveAt(690, 405);
    const p404 = getPixelsPerMeter(h404), p405 = getPixelsPerMeter(h405);
    expect(p405 / p404).toBeCloseTo(339 / 338, 9);
    expect(Math.abs(h405.offsetX - h404.offsetX)).toBeLessThan(1);
    expect(Math.abs(h405.offsetY - h404.offsetY)).toBeLessThan(1);
    const h549 = effectiveAt(690, 549), tallPpm = getPixelsPerMeter(h549);
    expect(tallPpm).toBeGreaterThan(161);
    expect(tallPpm).toBeLessThan(163);
    expect(.44 * tallPpm).toBeGreaterThan(71);
    expect(.48 * tallPpm).toBeGreaterThan(77);
    for (let h = 331; h <= 810; h++) {
      const a = getPixelsPerMeter(effectiveAt(690,h-1)), b = getPixelsPerMeter(effectiveAt(690,h));
      expect(b / a).toBeGreaterThanOrEqual(1 - 1e-8);
      expect(b / a).toBeLessThan(1.01);
    }
  });

  it('eases both width shoulders and the short stage without creating another single-pixel drop', () => {
    for (const height of [357,405,549]) {
      for (const width of [600,601,659,660,661,742,743,889,890,891]) {
        const a=effectiveAt(width-1,height), b=effectiveAt(width,height);
        const ratio=getPixelsPerMeter(b)/getPixelsPerMeter(a);
        expect(Math.abs(ratio-1)).toBeLessThan(.015);
        expect(Math.abs(a.offsetX-b.offsetX)).toBeLessThan(2);
        expect(Math.abs(a.offsetY-b.offsetY)).toBeLessThan(2);
        const result=fitAt(natural(width,height));
        if(result){
          expect(result.contentBounds.left).toBeGreaterThanOrEqual(16-1e-6);
          expect(result.contentBounds.right).toBeLessThanOrEqual(width-16+1e-6);
          expect(result.contentBounds.top).toBeGreaterThanOrEqual(24-1e-6);
          expect(result.contentBounds.bottom).toBeLessThanOrEqual(height-16+1e-6);
        }
      }
    }
    for (const h of [260,261,329,330,331]) {
      const a=effectiveAt(690,h-1), b=effectiveAt(690,h);
      expect(Math.abs(getPixelsPerMeter(b)/getPixelsPerMeter(a)-1)).toBeLessThan(.025);
      expect(Math.abs(a.offsetY-b.offsetY)).toBeLessThan(2);
    }
  });

  it('enlarges the actual 690×357 CSS stage without conflating pixel density with zoom', () => {
    const fit = fitAt(narrow)!;
    expect(fit).not.toBeNull();
    const ppm = getPixelsPerMeter(fit.camera);
    // Original #07's right mass was 24.27 CSS px; keep the model square
    // and almost the direct fullscreen size without using its taller canvas.
    expect(ppm).toBeGreaterThan(96);
    expect(ppm).toBeLessThan(100);
    expect(.44 * ppm).toBeGreaterThan(42);
    expect(.48 * ppm).toBeGreaterThan(46);
    expect(ppm / getPixelsPerMeter(narrow)).toBeGreaterThan(1.85);
    expect(fitAt({ ...narrow,dpr:1 })!.camera).toEqual({ ...fit.camera,dpr:1 });
  });

  it('leaves the fixed pulley, both masses and their label/tooltip envelopes inside the caption-safe lane', () => {
    const circle = {x:0,y:1.4,r:.28};
    // Closest upper corner reaches the circle first. The other end of the
    // light rope moves through the opposite signed displacement.
    const high = (half: number) => circle.y - Math.sqrt(circle.r**2-(circle.r-half)**2) - half;
    const heights = [[.1,.1],[high(.22),.2-high(.22)],[.2-high(.24),high(.24)]] as const;
    for (const [width,height] of [[660,330],[690,357],[742,404],[690,405],[690,549],[690,780]] as const) {
      const {camera,contentBounds} = fitAt({ ...narrow,width,height })!;
      const map = (x: number,y: number) => worldToScreen(x,y,camera);
      const fits = (a: {x:number,y:number}, b: {x:number,y:number}) => {
        expect(a.x).toBeGreaterThanOrEqual(24-1e-6);
        expect(b.x).toBeLessThanOrEqual(width-24+1e-6);
        expect(a.y).toBeGreaterThanOrEqual(42-1e-6);
        expect(b.y).toBeLessThanOrEqual(height-24+1e-6);
      };
      fits({x:contentBounds.left,y:contentBounds.top},{x:contentBounds.right,y:contentBounds.bottom});
      fits(map(-circle.r,circle.y+circle.r),map(circle.r,circle.y-circle.r));
      for (const [leftY,rightY] of heights) {
        fits(map(-.50,leftY+.22),map(-.06,leftY-.22));
        fits(map(.04,rightY+.24),map(.52,rightY-.24));
        const l = map(-.50,leftY),r = map(.52,rightY),h = map(.28,rightY+.24+.5);
        fits({x:l.x-155,y:l.y-13},{x:l.x,y:l.y+9});
        fits({x:r.x,y:r.y-13},{x:r.x+155,y:r.y+9});
        fits({x:h.x-16,y:h.y-32},{x:h.x+92,y:h.y+16});
      }
    }
  });

  it('does not acquire other story owners, undocked formula, or existing wide stories', () => {
    const test = (
      id= model, p=params, v=narrow, d=deck, docked=true
    ) => fitB4AtwoodFallbackStoryCamera(id,p,v,d,docked);
    expect(test('another-model')).toBeNull();
    expect(test(model,{scenario:'spring-oscillator'})).toBeNull();
    expect(test(model,params,narrow,deck,false)).toBeNull();
    expect(test(model,params,narrow,{...deck,id:'an-authored-lesson'})).toBeNull();
    expect(test(model,params,narrow,{...deck,beats:[]})).toBeNull();
    expect(test(model,params,narrow,{...deck,beats:[{...atwoodBeat,camera:{view2D:{centerX:0,centerY:0,zoom:1}}}]})).toBeNull();
    for (const [width,height] of [[944,501],[944,582],[1600,900],[320,580]] as const) {
      expect(fitAt(natural(width,height))).toBeNull();
    }
    const direct=b4AtwoodCompactPresentationLayout(690,438)!;
    expect(direct.safe).toEqual({left:24,right:666,top:42,bottom:414});
    expect(direct.scale).toBeCloseTo(1.0239838206221366,9);
    expect(b4AtwoodCompactPresentationLayout(1600,900)).toBeNull();
  });
});
