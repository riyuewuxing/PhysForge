/** Narrow Atwood studio overlay lanes; CSS pixels, not world/camera coordinates. */
export function isB4AtwoodNarrowStudio(model: string, scenario: unknown, presentation: boolean, pageWidth: number): boolean {
  // Match the B4-only dock media queries in index.css.
  return model === 'builder-mechanics-lab' && scenario === 'atwood-constrained' &&
    !presentation && pageWidth >= 900 && pageWidth <= 1199;
}

/** Engine label stays in its own first row. Reserve an actual 26px force
 * badge plus clear space, and a 22px reference chip plus clear space. */
export function b4AtwoodStudioHudLanes(engineBaseline: number, hasReference: boolean, hasForceBadge: boolean) {
  const forceTop = engineBaseline + 12;
  const referenceTop = forceTop + (hasForceBadge ? 34 : 0);
  return {
    forceTop,
    referenceBaseline: referenceTop + 14,
    replay: { x: 18, y: referenceTop + (hasReference ? 30 : 0) + 14 }
  };
}
