import type { ParamRecord, Viewport } from '@physforge/sim-sdk';
import { fitAtomicCamera, type AtomicCameraWorldBounds } from './atomicCamera.js';
import { QUANTUM_BOUNDS } from '../../../../simulations/modern-photoelectric-compton/sceneBounds.js';
import { THERMAL_BOUNDS } from '../../../../simulations/thermo-cycles-kinetic-md/sceneBounds.js';

/** Bounds of the teaching diagram, not a restriction on a teacher's manual view.
 * E01's field curves can continue outside the diagram; reserve the entire potential inset
 * and the central charge/plate construction, rather than clipping the inset itself.
 */
export function presentationDiagramBounds(id: string, p: ParamRecord): AtomicCameraWorldBounds | null {
  switch (id) {
    case 'modern-photoelectric-compton': return QUANTUM_BOUNDS;
    case 'thermo-cycles-kinetic-md': return THERMAL_BOUNDS;
    case 'em-electrostatic-field':
      return p.mode === 'dipole-point-charges'
        ? { minX: -3.1, maxX: 3.1, minY: -2.15, maxY: 2.15 }
        : { minX: -2.8, maxX: 2.8, minY: -1.65, maxY: 1.65 };
    case 'stse-em-launch-regen-brake':
      return p.mode === 'regen-brake'
        ? { minX: -2.35, maxX: 2.35, minY: -1.4, maxY: 1.65 }
        : { minX: -2.25, maxX: p.driveMode === 'constant-current' ? 3.25 : 2.25, minY: -0.9, maxY: 1.1 };
    default: return null;
  }
}

/** The shell reserves the title, formula and controls outside these canvases.
 * Fit the diagram in the actual stage, using the same transform for handles and physics.
 * A fixed pixel margin also protects strokes and the ordinary label hit targets.
 */
export function fitPresentationDiagram(id: string, p: ParamRecord, viewport: Viewport) {
  const bounds = presentationDiagramBounds(id, p);
  if (!bounds) return null;
  const margin = 24;
  return fitAtomicCamera(viewport, bounds, [], {
    left: margin, right: viewport.width - margin,
    top: margin, bottom: viewport.height - margin
  });
}
