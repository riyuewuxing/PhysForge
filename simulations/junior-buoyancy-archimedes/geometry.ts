/**
 * Single source of truth for junior-buoyancy-archimedes (J03) world geometry.
 * Ensures tank depth, water surface, block center, block size, control handles,
 * and diagram IR all share one identical uniform physical-to-world scale.
 */

export const TANK_DEPTH_M = 0.6;
export const TOP_LIMIT_Y_M = 0.45;
export const WORLD_PER_PHYS_M = 2.4;
export const SURF_WORLD_Y = 0.3;
export const TANK_HALF_W_WORLD = 0.95;
export const TANK_TOP_WORLD_Y = 0.56;
export const TANK_BOTTOM_WORLD_Y = SURF_WORLD_Y - TANK_DEPTH_M * WORLD_PER_PHYS_M;
export const SCALE_ANCHOR_WORLD_Y = 1.38;
export const SCALE_BODY_BOTTOM_WORLD_Y = 0.98;

export function physYToWorldY(physY: number): number {
  return SURF_WORLD_Y + physY * WORLD_PER_PHYS_M;
}

export function worldYToPhysY(worldY: number): number {
  return (worldY - SURF_WORLD_Y) / WORLD_PER_PHYS_M;
}

export function cubeSideM(objectVolumeCm3: number): number {
  const safeVolCm3 = Math.max(10, Number.isFinite(objectVolumeCm3) ? objectVolumeCm3 : 100);
  return Math.cbrt(safeVolCm3 * 1e-6);
}

export interface BuoyancyWorldGeometry {
  readonly tankLeftX: number;
  readonly tankRightX: number;
  readonly tankTopY: number;
  readonly tankBottomY: number;
  readonly surfY: number;
  readonly blockSideM: number;
  readonly blockSideWorld: number;
  readonly blockHalfWorld: number;
  readonly blockCenterWorldY: number;
  readonly blockTopWorldY: number;
  readonly blockBottomWorldY: number;
  readonly scaleAnchorY: number;
  readonly scaleBodyBottomY: number;
  readonly submergedPixelFractionWorld: number;
}

export function getBuoyancyWorldGeometry(physY: number, objectVolumeCm3: number): BuoyancyWorldGeometry {
  const blockSideM = cubeSideM(objectVolumeCm3);
  const blockSideWorld = blockSideM * WORLD_PER_PHYS_M;
  const blockHalfWorld = blockSideWorld * 0.5;
  const blockCenterWorldY = physYToWorldY(physY);
  const blockTopWorldY = blockCenterWorldY + blockHalfWorld;
  const blockBottomWorldY = blockCenterWorldY - blockHalfWorld;
  const submergedHeightWorld = Math.max(0, Math.min(blockTopWorldY, SURF_WORLD_Y) - blockBottomWorldY);
  const submergedPixelFractionWorld = blockSideWorld > 0 ? Math.min(1, submergedHeightWorld / blockSideWorld) : 0;

  return {
    tankLeftX: -TANK_HALF_W_WORLD,
    tankRightX: TANK_HALF_W_WORLD,
    tankTopY: TANK_TOP_WORLD_Y,
    tankBottomY: TANK_BOTTOM_WORLD_Y,
    surfY: SURF_WORLD_Y,
    blockSideM,
    blockSideWorld,
    blockHalfWorld,
    blockCenterWorldY,
    blockTopWorldY,
    blockBottomWorldY,
    scaleAnchorY: SCALE_ANCHOR_WORLD_Y,
    scaleBodyBottomY: SCALE_BODY_BOTTOM_WORLD_Y,
    submergedPixelFractionWorld,
  };
}
