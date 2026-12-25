import { describe, expect, it } from 'vitest';
import { buoyancyArchimedesEngine, type BuoyancyParams } from './engine.js';
import { getBuoyancyWorldGeometry, TANK_BOTTOM_WORLD_Y } from './geometry.js';
import { juniorBuoyancyPlugin } from './plugin.js';

describe('junior-buoyancy-archimedes engine (J03)', () => {
  const water100: BuoyancyParams = {
    mode: 'measured',
    liquidDensityKgM3: 1000,
    objectDensityKgM3: 2500,
    objectVolumeCm3: 100,
    submergedFraction: 1,
    depthM: 0.18,
  };

  function sumForceVectorsY(s: ReturnType<typeof buoyancyArchimedesEngine.createInitialState>, p: BuoyancyParams): number {
    return (juniorBuoyancyPlugin.getForceVectors?.(s, p) ?? []).reduce((acc, v) => acc + v.force.y, 0);
  }

  it('gives exactly 0.98 N buoyancy for 100 cm^3 water displacement at g=9.8 m/s^2', () => {
    const s = buoyancyArchimedesEngine.createInitialState(water100);
    expect(s.buoyancyN).toBeCloseTo(0.98, 10);
    expect(s.displacedVolumeCm3).toBeCloseTo(100, 10);
    expect(s.weightN).toBeCloseTo(2.45, 10);
    expect(s.scaleReadingN).toBeCloseTo(1.47, 10);
    expect(s.isRopeSlack).toBe(false);
    expect(s.netForceN).toBeCloseTo(0, 12);
    expect(sumForceVectorsY(s, water100)).toBeCloseTo(s.netForceN, 12);
  });

  it('keeps buoyancy constant as submerged depth increases in uniform liquid', () => {
    const shallow = buoyancyArchimedesEngine.createInitialState({ ...water100, depthM: 0.1 });
    const deep = buoyancyArchimedesEngine.createInitialState({ ...water100, depthM: 0.5 });
    expect(shallow.buoyancyN).toBeCloseTo(0.98, 10);
    expect(deep.buoyancyN).toBeCloseTo(shallow.buoyancyN, 12);
    expect(deep.depthM).toBeGreaterThan(shallow.depthM);
  });

  it('R3-01: light object in measured mode goes slack (no phantom downward force) and floats to equilibrium', () => {
    const light: BuoyancyParams = {
      mode: 'measured',
      liquidDensityKgM3: 1000,
      objectDensityKgM3: 200,
      objectVolumeCm3: 100,
      submergedFraction: 1,
      depthM: 0.18,
    };
    const s0 = buoyancyArchimedesEngine.createInitialState(light);
    expect(s0.buoyancyN).toBeCloseTo(0.98, 10);
    expect(s0.weightN).toBeCloseTo(0.196, 10);
    expect(s0.scaleReadingN).toBe(0);
    expect(s0.isRopeSlack).toBe(true);
    expect(s0.netForceN).toBeCloseTo(0.784, 10);
    expect(sumForceVectorsY(s0, light)).toBeCloseTo(0.784, 10);
    expect(buoyancyArchimedesEngine.checkInvariants!(s0, s0, light).every((r) => r.passed)).toBe(true);

    // Step 3 s (720 x 1/240): block has floated rapidly from y=-0.18 m toward the surface (underdamped bobbing)
    let s = s0;
    for (let i = 0; i < 720; i++) {
      s = buoyancyArchimedesEngine.step(s, light, 1 / 240).nextState;
    }
    expect(s.isRopeSlack).toBe(true);
    expect(s.scaleReadingN).toBe(0);
    expect(s.y).toBeGreaterThan(-0.05);
    expect(s.submergedFraction).toBeLessThan(0.8);
    expect(sumForceVectorsY(s, light)).toBeCloseTo(s.netForceN, 9);
    expect(buoyancyArchimedesEngine.checkInvariants!(s, s0, light).every((r) => r.passed)).toBe(true);

    // Continue to 20 s (total 4800 steps): damped oscillation settles to 20% submerged equilibrium with F浮 = G = 0.196 N
    for (let i = 0; i < 4080; i++) {
      s = buoyancyArchimedesEngine.step(s, light, 1 / 240).nextState;
    }
    expect(s.submergedFraction).toBeCloseTo(0.2, 2);
    expect(s.buoyancyN).toBeCloseTo(s.weightN, 2);
    expect(s.y).toBeGreaterThan(0);
    expect(sumForceVectorsY(s, light)).toBeCloseTo(s.netForceN, 9);
    expect(buoyancyArchimedesEngine.checkInvariants!(s, s0, light).every((r) => r.passed)).toBe(true);
  });

  it('R3-01: handles partial immersion across the taut-to-slack threshold and rope re-tensioning', () => {
    const base: BuoyancyParams = {
      mode: 'measured',
      liquidDensityKgM3: 1000,
      objectDensityKgM3: 600,
      objectVolumeCm3: 100,
      submergedFraction: 0.4,
      depthM: 0.18,
    };
    const taut = buoyancyArchimedesEngine.createInitialState(base);
    expect(taut.isRopeSlack).toBe(false);
    expect(taut.scaleReadingN).toBeCloseTo(0.196, 10);
    expect(taut.netForceN).toBeCloseTo(0, 12);
    expect(sumForceVectorsY(taut, base)).toBeCloseTo(0, 12);

    const critParams = { ...base, submergedFraction: 0.6 };
    const crit = buoyancyArchimedesEngine.createInitialState(critParams);
    expect(crit.scaleReadingN).toBeCloseTo(0, 10);
    expect(crit.netForceN).toBeCloseTo(0, 10);

    const slackParams = { ...base, submergedFraction: 0.8 };
    const slack = buoyancyArchimedesEngine.createInitialState(slackParams);
    expect(slack.isRopeSlack).toBe(true);
    expect(slack.scaleReadingN).toBe(0);
    expect(slack.netForceN).toBeCloseTo(0.196, 10);
    expect(sumForceVectorsY(slack, slackParams)).toBeCloseTo(0.196, 10);

    // Float up then increase density to 2500 kg/m^3 -> must fall back and re-tension at ropeHangY
    let s = slack;
    for (let i = 0; i < 480; i++) s = buoyancyArchimedesEngine.step(s, slackParams, 1 / 240).nextState;
    const heavyParams: BuoyancyParams = { ...slackParams, objectDensityKgM3: 2500 };
    let sawRetaut = false;
    for (let i = 0; i < 480; i++) {
      const res = buoyancyArchimedesEngine.step(s, heavyParams, 1 / 240);
      s = res.nextState;
      if (res.events.some((e) => e.id.startsWith('buoyancy-rope-taut-'))) sawRetaut = true;
    }
    expect(sawRetaut).toBe(true);
    expect(s.isRopeSlack).toBe(false);
    expect(s.scaleReadingN).toBeCloseTo(s.weightN - s.buoyancyN, 10);
    expect(s.netForceN).toBeCloseTo(0, 10);
  });

  it('R3-02: geometry shares one uniform scale across 50/100/1000 cm^3, full immersion, and bottom rest', () => {
    const largeFull: BuoyancyParams = {
      mode: 'measured',
      liquidDensityKgM3: 1000,
      objectDensityKgM3: 4000,
      objectVolumeCm3: 1000,
      submergedFraction: 1,
      depthM: 0.18,
    };
    const sLarge = buoyancyArchimedesEngine.createInitialState(largeFull);
    const gLarge = getBuoyancyWorldGeometry(sLarge.y, 1000);
    expect(gLarge.blockSideM).toBeCloseTo(0.1, 10);
    // Physical top is -0.18 + 0.05 = -0.13 m -> strictly below water surface
    expect(gLarge.blockTopWorldY).toBeLessThan(gLarge.surfY);
    expect(gLarge.submergedPixelFractionWorld).toBeCloseTo(sLarge.submergedFraction, 12);

    // Partial immersion consistency across volumes 50, 100, 1000 cm^3
    for (const vol of [50, 100, 1000]) {
      for (const frac of [0, 0.25, 0.5, 0.85, 1]) {
        const p: BuoyancyParams = { ...largeFull, objectDensityKgM3: 2500, objectVolumeCm3: vol, submergedFraction: frac };
        const st = buoyancyArchimedesEngine.createInitialState(p);
        const geo = getBuoyancyWorldGeometry(st.y, vol);
        expect(geo.submergedPixelFractionWorld).toBeCloseTo(st.submergedFraction, 10);
      }
    }

    // Large block resting freely at bottom must touch tank bottom exactly
    const largeFree: BuoyancyParams = { ...largeFull, mode: 'free' };
    let sf = buoyancyArchimedesEngine.createInitialState(largeFree);
    for (let i = 0; i < 720; i++) sf = buoyancyArchimedesEngine.step(sf, largeFree, 1 / 240).nextState;
    expect(sf.atBottom).toBe(true);
    const gBot = getBuoyancyWorldGeometry(sf.y, 1000);
    expect(gBot.blockBottomWorldY).toBeCloseTo(TANK_BOTTOM_WORLD_Y, 10);
  });

  it('settles a floating block to submerged fraction rho_obj / rho_liq with F_b = G', () => {
    const wood: BuoyancyParams = {
      mode: 'free',
      liquidDensityKgM3: 1000,
      objectDensityKgM3: 600,
      objectVolumeCm3: 500,
      submergedFraction: 0.5,
      depthM: 0.1,
    };
    let s = buoyancyArchimedesEngine.createInitialState(wood);
    for (let i = 0; i < 600; i++) {
      s = buoyancyArchimedesEngine.step(s, wood, 1 / 120).nextState;
    }
    expect(s.submergedFraction).toBeCloseTo(0.6, 3);
    expect(s.buoyancyN).toBeCloseTo(s.weightN, 3);
  });

  it('handles zero liquid density, zero immersion, neutral suspension, and dt=0 cleanly', () => {
    const zeroLiq = buoyancyArchimedesEngine.createInitialState({ ...water100, liquidDensityKgM3: 0 });
    expect(zeroLiq.buoyancyN).toBe(0);
    expect(zeroLiq.scaleReadingN).toBeCloseTo(zeroLiq.weightN, 10);
    const out = buoyancyArchimedesEngine.createInitialState({ ...water100, submergedFraction: 0 });
    expect(out.buoyancyN).toBe(0);
    const neutral: BuoyancyParams = { ...water100, mode: 'free', objectDensityKgM3: 1000 };
    const sn = buoyancyArchimedesEngine.createInitialState(neutral);
    expect(sn.regime).toBe(0);
    const dt0 = buoyancyArchimedesEngine.step(zeroLiq, water100, 0).nextState;
    expect(Number.isFinite(dt0.buoyancyN)).toBe(true);
  });

  it('balances bottom contact with normalForceN=1.47N, netForceN=0 and hides scale reading in free mode', () => {
    const freeSink: BuoyancyParams = {
      mode: 'free',
      liquidDensityKgM3: 1000,
      objectDensityKgM3: 2500,
      objectVolumeCm3: 100,
      submergedFraction: 1,
      depthM: 0.18,
    };
    let s = buoyancyArchimedesEngine.createInitialState(freeSink);
    let sawBottomEvent = false;
    let movingDragChecked = false;
    for (let i = 0; i < 720; i++) {
      const res = buoyancyArchimedesEngine.step(s, freeSink, 1 / 240);
      s = res.nextState;
      if (!s.atBottom && s.vy < -0.05 && !movingDragChecked) {
        expect(s.dragForceN).toBeGreaterThan(0);
        expect(s.netForceN).toBeCloseTo(s.buoyancyN - s.weightN + s.dragForceN, 12);
        expect(sumForceVectorsY(s, freeSink)).toBeCloseTo(s.netForceN, 12);
        movingDragChecked = true;
      }
      if (res.events.some((e) => e.id.startsWith('buoyancy-bottom-'))) {
        sawBottomEvent = true;
      }
    }
    expect(movingDragChecked).toBe(true);
    expect(sawBottomEvent).toBe(true);
    expect(s.atBottom).toBe(true);
    expect(s.vy).toBe(0);
    expect(s.y).toBeCloseTo(-0.6 + Math.cbrt(1e-4) * 0.5, 12);
    expect(s.weightN).toBeCloseTo(2.45, 10);
    expect(s.buoyancyN).toBeCloseTo(0.98, 10);
    expect(s.normalForceN).toBeCloseTo(1.47, 10);
    expect(s.dragForceN).toBe(0);
    expect(s.netForceN).toBeCloseTo(0, 12);
    expect(s.isScaleAttached).toBe(false);
    expect(s.scaleReadingN).toBe(0);
    expect(sumForceVectorsY(s, freeSink)).toBeCloseTo(0, 12);

    const obs = buoyancyArchimedesEngine.computeObservables(s, freeSink);
    expect('scaleReadingN' in obs).toBe(false);
    expect(obs.normalForceN).toBeCloseTo(1.47, 10);
    expect(obs.netForceN).toBeCloseTo(0, 12);
    expect(buoyancyArchimedesEngine.checkInvariants!(s, s, freeSink).every((r) => r.passed)).toBe(true);

    // Lift-off when liquid density rises above object density (3000 > 2500 kg/m^3)
    const denseLiq: BuoyancyParams = { ...freeSink, liquidDensityKgM3: 3000 };
    const lifted = buoyancyArchimedesEngine.step(s, denseLiq, 1 / 60).nextState;
    expect(lifted.normalForceN).toBe(0);
    expect(lifted.vy).toBeGreaterThan(0);
    expect(lifted.y).toBeGreaterThan(s.y);
  });

  it('rejects fabricated netForceN in checkInvariants', () => {
    const light: BuoyancyParams = { ...water100, objectDensityKgM3: 200 };
    const s0 = buoyancyArchimedesEngine.createInitialState(light);
    const tampered = { ...s0, netForceN: 0 };
    const inv = buoyancyArchimedesEngine.checkInvariants!(tampered, tampered, light);
    expect(inv.find((r) => r.name.includes('实际受力矢量之和'))?.passed).toBe(false);
  });
});
