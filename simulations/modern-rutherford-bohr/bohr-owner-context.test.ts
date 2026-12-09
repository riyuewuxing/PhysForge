import { describe, expect, it } from 'vitest';
import { modernRutherfordBohrPlugin } from './plugin.js';
import { resolvePluginParams, resolveInitialCameraTransform, type DirectScalarLayoutContext, type Viewport } from '@physforge/sim-sdk';

type OwnerGroup = {
  id: string;
  label: string;
  keys: readonly string[];
  position: { x: number; y: number };
  requiredLayer: string;
  ownerLane?: { x: number; y: number; top: number; bottom: number; editorWidth?: number };
};

const bohrStock = modernRutherfordBohrPlugin.presets.find(p => p.id === 'bohr-balmer-ensemble-vs-single')!;
const bohrParams = resolvePluginParams(modernRutherfordBohrPlugin.paramSchema, bohrStock.params);
const anchors = [
  { id: 'n02-bohr-emission', x: -2.35, y: 2.62 },
  { id: 'n02-bohr-probe-kind', x: 2.25, y: -3.55 }
] as const;

function groupsAt(width: number, height: number, layoutContext?: DirectScalarLayoutContext): readonly OwnerGroup[] {
  const camera = resolveInitialCameraTransform(modernRutherfordBohrPlugin, bohrParams, width, height);
  const viewport: Viewport = { width, height, dpr: 1, ...camera };
  return (modernRutherfordBohrPlugin.getDirectScalarGroups?.(bohrParams, viewport, layoutContext) ?? []) as readonly OwnerGroup[];
}

function expectCanonicalAnchors(groups: readonly OwnerGroup[]) {
  expect(groups.map(({ id, position, requiredLayer }) => ({ id, ...position, requiredLayer }))).toEqual(
    anchors.map(({ id, x, y }) => ({ id, x, y, requiredLayer: 'main' }))
  );
}

describe('N02 Bohr owner host context', () => {
  it('keeps the pre-existing world anchors on every regular-Web viewport, including both short sizes', () => {
    for (const [width, height] of [[390, 640], [390, 720], [1280, 720], [3840, 2160]] as const) {
      const groups = groupsAt(width, height);
      expectCanonicalAnchors(groups);
      expect(groups.every(group => group.ownerLane === undefined)).toBe(true);
    }
  });

  it('retains the compact lane only for explicit file origin inside the existing measured envelope', () => {
    const fileGroups = groupsAt(370, 599, { host: 'file-origin' });
    expectCanonicalAnchors(fileGroups);
    expect(fileGroups.every(group => group.ownerLane !== undefined)).toBe(true);

    const outsideEnvelope = groupsAt(370, 700, { host: 'file-origin' });
    expectCanonicalAnchors(outsideEnvelope);
    expect(outsideEnvelope.every(group => group.ownerLane === undefined)).toBe(true);
  });
});
