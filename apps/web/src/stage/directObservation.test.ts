import { describe, expect, it } from 'vitest';
import { isDirectObservationPatch } from './directObservation.js';

describe('direct readback-only edits',()=>{
 const model='em-capacitor-millikan',old={probeFracP:.25,groundMode:'bottom',distanceMm:15,sourceVoltageU0:120};
 it('preserves evolving E02 state only for the independent observation keys',()=>{
  expect(isDirectObservationPatch(model,old,{...old,probeFracP:.75})).toBe(true);
  expect(isDirectObservationPatch(model,old,{...old,groundMode:'top',probeFracP:.5})).toBe(true);
  expect(isDirectObservationPatch(model,old,old)).toBe(false);
 });
 it('does not silently preserve state for an actual physical or other-model change',()=>{
  expect(isDirectObservationPatch(model,old,{...old,probeFracP:.75,distanceMm:18})).toBe(false);
  expect(isDirectObservationPatch(model,old,{...old,sourceVoltageU0:150})).toBe(false);
  expect(isDirectObservationPatch('wave-vibration-coupling',old,{...old,probeFracP:.75})).toBe(false);
 });
});
