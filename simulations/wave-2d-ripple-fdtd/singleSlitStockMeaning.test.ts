import {describe,expect,it} from 'vitest';
import {DX,SCREEN_I,WALL_I,rippleGeometry} from './engine.js';
import {waveFdtdPresets} from './presets.js';

describe('W02 stock visible single slit has a two-dimensional, finite-window interpretation',()=>{
  it('preserves the stock aperture and the domain without a real ideal first minimum',()=>{
    const preset=waveFdtdPresets.find(p=>p.id==='fdtd-single-slit-diffraction');
    if(!preset)throw Error('missing stock W02 single slit');
    expect(preset.params).toMatchObject({mode:'single-slit',wavelengthCells:12,waveSpeed:1,amplitude:1,slitWidthCells:8});
    const p={mode:'single-slit' as const,wavelengthCells:12,waveSpeed:1,amplitude:1,slitSepCells:28,slitWidthCells:8,refractiveIndexN:1.6,...preset.params};
    const g=rippleGeometry(p);
    expect(g.apertures).toEqual([{firstJ:72,lastJ:79,centerJ:75.5,widthCells:8}]);
    expect((SCREEN_I-WALL_I)*DX).toBe(5.5);
    expect(p.wavelengthCells*DX/(g.widthCells*DX)).toBeCloseTo(1.5,12);
    expect(preset.description).toContain('圆弧');
    expect(preset.description).not.toMatch(/球面波|几何直线传播极限/);
  });
});
