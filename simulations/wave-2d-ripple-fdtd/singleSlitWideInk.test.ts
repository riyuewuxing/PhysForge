import { describe, expect, it } from 'vitest';
import { singleSlitWideInkGrowth as growth } from './diagram.js';
describe('W02 single-slit native classroom ink',()=>{
  it('does not alter compact or neighbouring physical modes',()=>{
    expect(growth({width:1280,height:720},'single-slit')).toBe(0);
    expect(growth({width:3840,height:2160},'double-slit')).toBe(0);
    expect(growth({width:3840,height:2160},'refraction')).toBe(0);
    expect(growth({width:NaN,height:2160},'single-slit')).toBe(0);
  });
  it('grows smooth roles up to a bounded native 20/22 CSS px',()=>{
    expect(growth({width:1920,height:980},'single-slit')).toBe(2);
    expect(growth({width:2560,height:1290},'single-slit')).toBe(4);
    expect(growth({width:3840,height:2010},'single-slit')).toBe(9);
  });
});
