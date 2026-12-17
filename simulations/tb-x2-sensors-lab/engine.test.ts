import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { sensorsLabEngine, type SensorsLabParams } from './engine.js';
import { sensorsLabPlugin } from './plugin.js';

function makeParams(patch: Partial<SensorsLabParams>): SensorsLabParams {
  return resolvePluginParams(sensorsLabPlugin.paramSchema, patch) as SensorsLabParams;
}

describe('tb-x2-sensors-lab physics engine', () => {
  it('turns streetlamp ON in darkness and OFF in bright light for photoresistor mode', () => {
    const night = sensorsLabEngine.createInitialState(
      makeParams({ mode: 'photoresistor', stimulus: 10, supplyV: 6, refKOhm: 8, thresholdV: 3.0 })
    );
    const day = sensorsLabEngine.createInitialState(
      makeParams({ mode: 'photoresistor', stimulus: 80, supplyV: 6, refKOhm: 8, thresholdV: 3.0 })
    );
    expect(night.sensorKOhm).toBeGreaterThan(day.sensorKOhm * 3);
    expect(night.actuatorOn).toBe(1);
    expect(day.actuatorOn).toBe(0);
  });

  it('triggers fire alarm at high temperature for NTC thermistor mode', () => {
    const cool = sensorsLabEngine.createInitialState(
      makeParams({ mode: 'thermistor', stimulus: 20, supplyV: 6, refKOhm: 4, thresholdV: 3.5 })
    );
    const hot = sensorsLabEngine.createInitialState(
      makeParams({ mode: 'thermistor', stimulus: 80, supplyV: 6, refKOhm: 4, thresholdV: 3.5 })
    );
    expect(hot.sensorKOhm).toBeLessThan(cool.sensorKOhm);
    expect(cool.actuatorOn).toBe(0);
    expect(hot.actuatorOn).toBe(1);
  });

  it('produces linear Hall voltage proportional to magnetic field B', () => {
    const s1 = sensorsLabEngine.createInitialState(makeParams({ mode: 'hall', stimulus: 25, supplyV: 6 }));
    const s2 = sensorsLabEngine.createInitialState(makeParams({ mode: 'hall', stimulus: 75, supplyV: 6 }));
    expect(s2.hallVoltageMv).toBeCloseTo(s1.hallVoltageMv * 3, 6);
    expect(s2.outputVoltageV).toBeCloseTo(s1.outputVoltageV * 3, 6);
  });

  it('passes voltage conservation and threshold logic invariants across all modes', () => {
    for (const mode of ['photoresistor', 'thermistor', 'hall'] as const) {
      const p = makeParams({ mode, stimulus: 50, supplyV: 6, refKOhm: 6, thresholdV: 3.0, autoCycle: true });
      const s = sensorsLabEngine.step(sensorsLabEngine.createInitialState(p), p, 1.2).nextState;
      expect(sensorsLabEngine.checkInvariants!(s, s, p).every((i) => i.passed)).toBe(true);
    }
  });
});
