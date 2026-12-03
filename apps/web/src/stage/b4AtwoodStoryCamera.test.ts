import { describe, expect, it } from 'vitest';
import { getPixelsPerMeter, worldToScreen, type StoryDeck, type Viewport } from '@physforge/sim-sdk';
import { fitB4AtwoodFallbackStoryCamera } from './b4AtwoodStoryCamera.js';

const model = 'builder-mechanics-lab';
const params = { scenario: 'atwood-constrained' };
const atwoodBeat: StoryDeck['beats'][number] = {
  id: 'atwood-udwadia-analytical', title: 'Atwood', caption: 'Atwood', speakerNotes: '',
  paramPatch: params, simAction: 'reset-pause'
};
const deck: StoryDeck = { id: model + ':presets', modelId: model, title: 'B4', beats: [atwoodBeat] };
const narrow: Viewport = {width:690,height:357,dpr:2,scale:.5902360944377751,offsetX:34.5,offsetY:-21.42};
const fitAt = (v: Viewport) => fitB4AtwoodFallbackStoryCamera(model, params, v, deck, true);

describe('B4 native narrow Atwood preset-story camera', () => {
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
    for (const [width,height] of [[660,330],[690,357],[742,404]] as const) {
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

  it('does not acquire a different story, authored camera, undocked formula, or existing full size', () => {
    const test = (
      id= model, p=params, v=narrow, d=deck, docked=true
    ) => fitB4AtwoodFallbackStoryCamera(id,p,v,d,docked);
    expect(test('another-model')).toBeNull();
    expect(test(model,{scenario:'spring-oscillator'})).toBeNull();
    expect(test(model,params,narrow,deck,false)).toBeNull();
    expect(test(model,params,narrow,{...deck,id:'an-authored-lesson'})).toBeNull();
    expect(test(model,params,narrow,{...deck,beats:[]})).toBeNull();
    expect(test(model,params,narrow,{...deck,beats:[{...atwoodBeat,camera:{view2D:{centerX:0,centerY:0,zoom:1}}}]})).toBeNull();
    for (const [width,height] of [[690,438],[944,501],[944,582],[1600,900],[320,580]] as const) {
      expect(fitAt({...narrow,width,height})).toBeNull();
    }
  });
});
