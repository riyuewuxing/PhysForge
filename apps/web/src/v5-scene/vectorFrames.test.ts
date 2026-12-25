import { expect, it } from 'vitest';
import { createVectorFrames } from './vectorFrames.js';

it('coalesces high-refresh paints without losing the pause, action or reset snapshot', () => {
  for (const hz of [60, 120, 144, 240]) {
    const frames = createVectorFrames();
    const seen: number[] = [];
    const detach = frames.subscribe(() => seen.push(frames.read()));
    for (let i = 0; i < hz; i++) frames.publish((1000 * i) / hz);
    expect(seen).toHaveLength(60);
    frames.publish(1000, true);
    frames.publish(1000, true);
    expect(seen.slice(-2)).toEqual([61, 62]);
    detach();
    frames.publish(2000);
    expect(seen).toHaveLength(62);
  }
});

it('does not replay missed frames after the tab was hidden', () => {
  const frames = createVectorFrames();
  frames.publish(0);
  frames.publish(30_000);
  frames.publish(30_001);
  expect(frames.read()).toBe(2);
});
