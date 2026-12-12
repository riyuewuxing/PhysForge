import { describe, expect, it } from 'vitest';
import { advancePhysicalTime, settleFrame, budgetFrame, PHYSICS_DT as h, retainSample, SINGLE_STEP_QUANTA,
  withDisplayTail, type PhysicalSample } from './physicalTimeline.js';
import type { SimulationEngine } from './index.js';

type State = { x: number; v: number };
const engine: SimulationEngine<{ a: number }, State> = {
  createInitialState: () => ({ x: 0, v: 1 }),
  step: ({ x, v }, { a }, dt) => ({ nextState: { x: x + v*dt + a*dt*dt/2, v: v + a*dt }, events: [] }),
  computeObservables: ({ x, v }) => ({ x, v })
};
function experiment() {
  const rows: PhysicalSample<State>[] = [];
  const request = { engine, params: { a: 2 }, state: { x: 0, v: 1 }, time: 0,
    quanta: SINGLE_STEP_QUANTA, lastRecorded: 0, interval: 1/60,
    emit: (s: PhysicalSample<State>) => retainSample(rows, s, 2400) };
  return { rows, request };
}

describe('accepted time belongs to the solver, never the display', () => {
  for (const hz of [20, 30, 59, 60, 90, 120, 144, 240]) {
    it('constant acceleration and work-energy, 2× at '+hz+' Hz', () => {
      const { request, rows } = experiment();
      let carry = 0, steps = 0;
      for (let i=0; i<hz; ++i) {
        const b = budgetFrame(i*1000/hz, (i+1)*1000/hz, 2, carry);
        const r = advancePhysicalTime({ ...request, quanta: b.quanta });
        steps += r.steps; carry = b.carry;
        Object.assign(request, { time: r.time, state: r.state, lastRecorded: r.lastRecorded });
      }
      expect(steps).toBe(480);
      expect(carry).toBeCloseTo(0, 9);
      expect(request.time).toBeCloseTo(2, 12);
      expect(rows).toHaveLength(120);
      for (const row of rows) {
        expect(row.state.x).toBeCloseTo(row.t+row.t**2, 11);
        expect((row.state.v**2 - 1) / 2).toBeCloseTo(2 * row.state.x, 11);
      }
    });
  }
  it('retains debt after a 250 ms stall, drains without a larger integration step', () => {
    let b = budgetFrame(0, 250, 1, 0);
    expect(b.quanta).toBe(24);
    let total = b.quanta;
    while (b.carry >= 1) { b = budgetFrame(250, 250, 1, b.carry); total += b.quanta; }
    expect(total).toBe(60);
    expect(b.carry).toBeCloseTo(0, 10);
    expect(() => budgetFrame(0, NaN, 1, 0)).toThrow();
  });
  it('does not move for a substep and exposes a single manual end even off-cadence', () => {
    const { request, rows } = experiment();
    expect(advancePhysicalTime({ ...request, quanta: 0 }).steps).toBe(0);
    expect(rows).toHaveLength(0);
    const r = advancePhysicalTime({ ...request, interval: 1/20, recordEnd: true });
    expect(rows).toHaveLength(1);
    expect(r.time).toBe(1/60);
    expect(rows[0]).toBe(r.tail);
  });
  it('stops at a sub-quantum terminal event, preserving solver chronology', () => {
    const { request, rows } = experiment();
    const elapsed = h/3;
    const r = advancePhysicalTime({ ...request, engine: { ...engine, step: (s,p) => ({
      ...engine.step(s,p,elapsed), advancedTime: elapsed, halt: true,
      events: [{ id:'hit', label:'接触', time:elapsed }]
    }) } });
    expect([r.time,r.reason,r.steps]).toEqual([elapsed,'terminal',1]);
    expect(r.events[0]?.time).toBe(r.time);
    expect(rows[0]?.t).toBe(r.time);
    expect(rows[0]?.observables.x).toBeCloseTo(elapsed + elapsed**2,14);
  });
  it('checks teaching triggers at each physical step without waiting for an archive or paint', () => {
    const { request, rows } = experiment();
    const r = advancePhysicalTime({ ...request, freeze: o => o.v! > 1 + 3*h });
    expect([r.steps,r.time,r.reason]).toEqual([2,2*h,'predicate']);
    expect(rows.at(-1)?.t).toBe(r.time);
  });
  it('handles zero-time events without duplicate timestamps or a spin loop', () => {
    const { request, rows } = experiment();
    const stop = { ...request, engine: { ...engine, step: (s:State) =>
      ({ nextState:s, events:[], advancedTime:0 }) } };
    for (let i=0; i<3; i++) expect(advancePhysicalTime(stop).steps).toBe(1);
    expect(rows).toHaveLength(1);
    for (const bad of [-h,NaN,Infinity,h*2]) expect(() => advancePhysicalTime({ ...request,
      engine: { ...engine, step: s => ({ nextState:s, events:[], advancedTime:bad }) } })).toThrow();
  });
  it('never pollutes durable FFT/export samples with render-only times', () => {
    const samples = [{t:0},{t:4*h}];
    const shown = withDisplayTail(samples, { t:5*h });
    expect(shown).toHaveLength(3);
    expect(samples).toHaveLength(2);
    expect(withDisplayTail(samples,{t:4*h})).toBe(samples);
    retainSample(samples,{ t:8*h },2);
    expect(samples).toEqual([{t:4*h},{t:8*h}]);
    expect(() => retainSample(samples,{t:1*h},2)).toThrow();
  });
});

describe('foreground debt service independent of solver time',()=>{
  for(const hz of [2,3,5,7,10,12,17,20,60,144]) it('normal work at 2×, '+hz+' Hz: all 480 solver steps and 120 samples',()=>{
    const {request,rows}=experiment();
    let carry=0,total=0;
    for(let i=0;i<hz;i++){
      const paid=settleFrame(1000*i/hz,1000*(i+1)/hz,2,carry,q=>{
        const r=advancePhysicalTime({...request,quanta:q});
        Object.assign(request,{state:r.state,time:r.time,lastRecorded:r.lastRecorded});
        return r;
      },()=>0);
      carry=paid.carry;total+=paid.steps;
    }
    expect(total).toBe(480);
    expect(carry).toBeCloseTo(0,9);
    expect(rows.length).toBe(120);
    rows.forEach((s,i)=>{expect(s.t).toBeCloseTo((i+1)/60,11);expect(s.state.x).toBeCloseTo(s.t+s.t*s.t,11);});
  });
  it('expensive engines yield, preserve all unpaid debt, and never spin forever',()=>{
    let cost=0;
    const run=(steps:number)=>({steps,reason:null});
    const a=settleFrame(0,1000,2,0,run,()=>{cost+=7;return cost;});
    expect([a.steps,a.carry,a.batches]).toEqual([24,456,1]);
    const b=settleFrame(1000,1000,2,a.carry,run,()=>0);
    expect([b.steps,b.carry,b.batches]).toEqual([288,168,12]);
    const c=settleFrame(1000,1000,2,b.carry,run,()=>0);
    expect(c.carry).toBeCloseTo(0,11);expect(a.steps+b.steps+c.steps).toBe(480);
  });
  it('a terminal substep or teacher predicate ends a later batch before any further quantum',()=>{
    for(const reason of ['terminal','predicate']){
      let calls=0;
      const r=settleFrame(0,290,2,0,steps=>++calls===3?{steps:1,reason}:{steps,reason:null},()=>0);
      expect(r.result?.reason).toBe(reason);expect(r.steps).toBe(49);expect(calls).toBe(3);expect(r.carry).toBe(0);
    }
    expect(()=>settleFrame(0,250,2,0,steps=>({steps:steps-1,reason:null}),()=>0)).toThrow();
  });
});
