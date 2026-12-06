import {describe,it,expect} from 'vitest';
import {eddyTeachingMark} from './plugin.js';
describe('responsive classroom ink',()=>{
 it('preserves compact and narrow CSS sizing',()=>{expect(eddyTeachingMark(390,844)).toBe(1);expect(eddyTeachingMark(1024,571)).toBe(1);expect(eddyTeachingMark(390,2160)).toBe(1);});
 it('scales independently of world geometry and caps only beyond UHD',()=>{expect(eddyTeachingMark(1920,1080)).toBeCloseTo(1080/680);expect(eddyTeachingMark(3840,2160)).toBeCloseTo(2160/680);expect(eddyTeachingMark(7680,4320)).toBe(3.2);expect(eddyTeachingMark(NaN,900)).toBe(1);});
});
