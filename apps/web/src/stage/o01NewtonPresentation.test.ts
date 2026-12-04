import { describe, expect, it } from 'vitest';
import { getPixelsPerMeter, type Viewport } from '@physforge/sim-sdk';
import { fitNewtonPresentation, newtonPresentationChrome } from './o01NewtonPresentation.js';

const rect = (left:number, top:number, right:number, bottom:number) => ({
  left,top,right,bottom,width:right-left,height:bottom-top
});
const natural = (width:number, height:number, dpr:number):Viewport=>({width,height,dpr,scale:.85,offsetX:0,offsetY:0});

describe('O01 Newton direct fullscreen learner lane', () => {
  it('honors the actual compact title without shrinking or moving the optical bench sideways', () => {
    const v=natural(690,514,2);
    // Native run 47260603045, compact original actual browser rectangles.
    const lane=newtonPresentationChrome(v,1024,576,rect(1,1,691,515),rect(68,24,593.09375,76),
      rect(698.5625,8,1016,182.625),rect(330.96875,518,693.03125,572));
    expect(lane).not.toBeNull();
    expect(lane!.safe).toEqual({left:14,right:676,top:84,bottom:500});
    expect(lane!.style.fontPx).toBe(12);
    expect(lane!.style.obstacles).toHaveLength(1); // the formula and controls already dock outside
    const f=fitNewtonPresentation(v,lane!)!;
    expect(f).not.toBeNull();
    expect(f.camera.scale).toBeCloseTo(v.scale,8);
    expect(f.camera.offsetX).toBeCloseTo(0,8);
    expect(f.camera.offsetY).toBeCloseTo(48.27496,4);
    expect(f.contentBounds.top).toBeCloseTo(lane!.safe.top,8);
    expect(f.contentBounds.bottom).toBeLessThan(lane!.safe.bottom);
    expect(1.62*getPixelsPerMeter(f.camera)).toBeCloseTo(169.86672,5);
  });
  it('retains the measured roomy UHD world camera and scales all annotation lanes in classroom CSS', () => {
    const v=natural(2979,2059,1);
    const lane=newtonPresentationChrome(v,3840,2160,rect(1,1,2980,2060),rect(68,24,1101.09375,121.65625),
      rect(2987.203125,8,3832,370.328125),rect(1580.9375,2063.125,2259.0625,2156))!;
    expect(lane.style.fontPx).toBe(18.72);
    const f=fitNewtonPresentation(v,lane)!;
    expect(f.camera.scale).toBeCloseTo(v.scale,8);
    expect(f.camera.offsetX).toBeCloseTo(0,8);
    expect(f.camera.offsetY).toBeCloseTo(0,8);
    expect(1.62*getPixelsPerMeter(f.camera)).toBeCloseTo(680.45832,5);
  });
  it('uses actual obscuring in-stage chrome and refuses a lane with no useful area', () => {
    const v=natural(690,514,2);
    const g=newtonPresentationChrome(v,1024,576,rect(1,1,691,515),rect(68,24,594,76),
      rect(550,8,688,210),rect(311,481,688,513))!;
    expect(g.safe.right).toBe(537);
    expect(g.safe.bottom).toBe(470);
    expect(g.style.obstacles).toHaveLength(3);
    const f=fitNewtonPresentation(v,g)!;
    expect(f.contentBounds.right).toBeLessThanOrEqual(g.safe.right+1e-6);
    expect(f.contentBounds.bottom).toBeLessThanOrEqual(g.safe.bottom+1e-6);
    expect(fitNewtonPresentation(v,{...g,safe:{...g.safe,right:110}})).toBeNull();
  });
});
