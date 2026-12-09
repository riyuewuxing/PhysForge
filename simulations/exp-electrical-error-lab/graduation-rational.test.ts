import { describe, expect, it } from 'vitest';
import { decodeInstruments } from './engine.js';

describe('X02 nearest displayed graduation on the authored decimal grid', () => {
  it.each([
    { n:'10' as const, d:10 }, { n:'20' as const, d:20 }, { n:'50' as const, d:50 }
  ])('agrees at every authored micrometre with rational nearest-half-up for $n divisions, including exact midpoints and rollovers', ({ n, d }) => {
    let wrong=0;let first:string|undefined;
    for(let um=0;um<=50_000;um++) {
      const value=um/1000, ticks=Math.floor((um*d+500)/1000), q=decodeInstruments(value,n,0);
      if(q.vernierReadoutMm!==ticks/d||q.vernierMainMm!==Math.floor(ticks/d)||q.vernierCoincidentIndex!==ticks%d||
        Math.abs(q.vernierQuantErrorMm-Math.abs(ticks/d-value))>2e-12){
        wrong++; first??=value+' mm → '+q.vernierReadoutMm+' instead of '+ticks/d;
      }
    }
    expect(wrong,first).toBe(0);
  });
  it('agrees on all 20,001 micrometer targets, including the 0.5 mm sleeve rollover', () => {
    let wrong=0;let first:string|undefined;
    for(let um=0;um<=20_000;um++){
      const ticks=Math.floor((um+5)/10),value=um/1000,q=decodeInstruments(0,'50',value);
      if(q.microReadoutMm!==ticks/100||q.microFixedHalfMmCount!==Math.floor(ticks/50)||
          q.microThimbleDiv!==ticks%50||Math.abs(q.microQuantErrorMm-Math.abs(ticks/100-value))>2e-12){
        wrong++; first??=value+' mm → '+q.microReadoutMm+' instead of '+ticks/100;
      }
    }
    expect(wrong,first).toBe(0);
  });
  it('does not pre-round non-UI values to micrometres',()=>{
    const lo=decodeInstruments(.1499,'10',.1449), hi=decodeInstruments(.1501,'10',.1451);
    expect([lo.vernierReadoutMm,hi.vernierReadoutMm,lo.microReadoutMm,hi.microReadoutMm]).toEqual([.1,.2,.14,.15]);
  });
});
