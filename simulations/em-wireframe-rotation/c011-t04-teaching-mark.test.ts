import {describe,it,expect} from 'vitest';
import {wireTeachingMark} from './plugin.js';
describe('responsive classroom ink',()=>{
 it('preserves compact and narrow CSS sizing',()=>{expect(wireTeachingMark(390,844)).toBe(1);expect(wireTeachingMark(1024,571)).toBe(1);expect(wireTeachingMark(390,2160)).toBe(1);});
 it('scales independently of world geometry and caps only beyond UHD',()=>{expect(wireTeachingMark(1920,1080)).toBeCloseTo(1080/680);expect(wireTeachingMark(3840,2160)).toBeCloseTo(2160/680);expect(wireTeachingMark(7680,4320)).toBe(3.2);expect(wireTeachingMark(NaN,900)).toBe(1);});
});
