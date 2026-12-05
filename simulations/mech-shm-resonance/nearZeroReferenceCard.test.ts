import { expect, it } from 'vitest';
import { fitUnreservedNearZeroCard, PENDULUM_CARD } from './diagramGeometry.js';

const vp={width:938,height:482};
const observed={mode:'pendulum-compare',initialAngleDeg:0,scale:.51141,x:143.506,y:60.858,rigLeft:332.6879};

it('fits the card into documented free space without recentering physics',()=>{
  const zero=fitUnreservedNearZeroCard(vp,observed);
  expect(zero).not.toBeNull();
  expect(zero?.x).toBeCloseTo(82.6879,7);
  expect(zero?.y).toBe(observed.y);
  expect(zero!.x+PENDULUM_CARD.width).toBeCloseTo(observed.rigLeft-12,7);
  expect(fitUnreservedNearZeroCard(vp,{...observed,initialAngleDeg:1})).toEqual(zero);
  expect(fitUnreservedNearZeroCard(vp,{...observed,rigLeft:260})).toBeNull();
  expect(fitUnreservedNearZeroCard({...vp,height:190},observed)).toBeNull();
});
it('leaves the reserved web host, already-sized card, 2° stock and other modes intact',()=>{
  // The browser host always sends this capability, including undefined.
  const web={...vp,presentationReadoutArea:undefined};
  expect(fitUnreservedNearZeroCard(web,observed)).toBeNull();
  expect(fitUnreservedNearZeroCard({...vp,observationFrameId:'shm-bob'},observed)).toBeNull();
  expect(fitUnreservedNearZeroCard(vp,{...observed,initialAngleDeg:2})).toBeNull();
  expect(fitUnreservedNearZeroCard(vp,{...observed,initialAngleDeg:60})).toBeNull();
  expect(fitUnreservedNearZeroCard(vp,{...observed,mode:'forced-resonance'})).toBeNull();
  expect(fitUnreservedNearZeroCard(vp,{...observed,scale:1})).toBeNull();
});
