# W02 / O01 direct-manipulation package handoff

Branch: `cloud/v4-direct-dot-waveoptics`  
Fork point: public `cloud/v4-direct-manipulation-dot` at `2091e8d88c8a68c76d9ba878f5fbbcf5955690ba`. This point already includes the shared scalar editor and B3/W01 work; no shared files are changed here.

## Parameter audit and implementation boundary

| Model/mode | G: direct geometry | S: labelled local numeric values | D: discrete inputs | O: read-only |
|---|---|---|---|---|
| W02 double slit | Actual aperture-edge width; actual center-to-center separation segment; values are quantized to supported grid cells and a drag never crosses the overlap boundary. | Source wavelength in grid cells, wave speed, source amplitude. | Experiment mode; invalid/overlap geometry remains an explicit non-running state. | Screen displacement and finite-window ⟨u²⟩ are measured outputs; no screen peak is draggable. |
| W02 single slit | Actual top aperture edge maps to an integer opening width. | Wavelength, speed, amplitude. | Single-slit mode. | Actual screen curve remains computed from the FDTD grid. |
| W02 obstacle | Actual obstacle outer edge maps to half-width (w); blocked width is (2w+1) cells. | Wavelength, speed, amplitude. | Obstacle mode. | Shadow/profile remains output. |
| W02 refraction | Fixed slanted interface is not a free geometric input. | Wavelength, speed, amplitude and region refractive index (n). | Refraction experiment mode. | (c_2=c_0/n,lambda_2=lambda_0/n), interface-wave response and screen trace are computed. |
| O01 wedge | Point on the visible upper wedge surface controls physical α through the exact inverse of its documented 45,000× display-thickness mapping. | Wavelength and film refractive index are explicit, unit-labelled object-local values. | Wedge defect profile and reflection phase remain existing select/toggle inputs. | Fringe spacing/intensity are computed. |
| O01 Newton rings | Point at fixed physical radius 2.5 mm on the actual spherical lens surface controls (R) via (R=(r^2+h^2)/(2h)). | Wavelength and film refractive index. | Reflection phase remains an existing toggle. | Ring radii/intensity and display filtering remain outputs. |
| O01 grating / single slit | No fake metric grip: rendered aperture is explicitly “比例示意”, and its normalization expands/contracts with the input dimensions. | Wavelength, slit width, integer-step (N), and pitch only when (N>1), with explicit units. | Mode is discrete; (N) remains an integer-step control (1…12). | Missing orders, principal maxima and intensity remain outputs. Invalid (d<a) or non-integer (N) yields no valid computed grating result. |

W02 valid apertures are now accepted only when width is an integer in the declared 3–20-cell range, double-slit spacing is an integer in the 14–52-cell range, the openings are disjoint and all realized rows lie inside the active domain. Invalid requests preserve the requested values for a clear diagnostic, construct no apertures, produce no solved field or screen result, and cannot expose geometry handles. The existing overlap negative control remains unchanged. The engine does not silently round a fractional scene import into a different apparatus.

Geometric handles require the visible host layer and are available only at t=0 for W02; O01 handles also require the apparatus layer. Local scalar inputs use the shared object-local editor and disappear when their host layer is hidden. A running/advanced wave field cannot be teleported. The right inspector remains the exact-value route. On invalid W02 geometry the inspector can correct the setup; no invalid-state canvas handle is offered. O01 grating width/pitch remain local numeric inputs because the current figure is explicitly not metric scale; pressing or dragging a drawing edge would imply a physical length that the picture does not represent.

## Added package tests

- `simulations/wave-2d-ripple-fdtd/directManipulation.test.ts`: exact pointer-to-grid inverse for double/single apertures and obstacle half-width; scalar-key/layer audit; state gate; fractional grid rejection; no-solve/no-output diagnostic.
- `simulations/optics-wave-interference/directManipulation.test.ts`: exact displayed wedge angle and Newton-sag inverse; mode-dependent scalar keys; grating invalid topology/integer count; discrete controls and output separation.
- These are source assertions only; a passing package test is not an actual browser interaction receipt.

## Concrete browser acceptance oracle for the parent

On one same-source public test candidate, capture before/after screenshots and exercise actual pointer events (a separate browser touch emulation run is recommended; physical touch hardware stays `NOT_RUN`):

1. **W02 double slit:** load `fdtd-double-slit-interference`; at paused (t=0), drag the drawn center-to-center line to (d=36) cells and one actual aperture edge to (a=8) cells. Confirm the inspector reads (d=36), (a=8), `geometryValid=1`, realized aperture row counts are 8 and separation is 36, then start the actual FDTD source. Only after screen samples begin, confirm the finite-screen ⟨u²⟩ trace changes; do not assert a point-source ideal peak as the measured maximum.
2. **W02 single slit:** load `fdtd-single-slit-diffraction`; drag the opening edge to (a=10) cells. Confirm exactly 10 open wall rows, no solid barrier masks the gap, then run until true screen samples exist.
3. **W02 obstacle:** load `fdtd-obstacle-shadow-bend`; drag the outer obstacle edge to (w=8) cells. Confirm exactly 17 blocked rows (not 8 and not 16).
4. **W02 refraction:** load `fdtd-refraction-snell`; set local (n=2.00). Confirm (c_2=0.5,m/s) and λ₂=λ₀/2 from the solver's region values, with the slanted boundary fixed and no output/probe drag.
5. **W02 invalid cases:** load the existing `fdtd-overlap-invalid` preset and import a separate fractional-width request (a=4.5) cells. Both must halt with zero advanced steps, no screen mean/peak and no geometry handles; preserve the overlap preset's original diagnostic and show a distinct integer-grid diagnostic for (4.5).
6. **O01 wedge:** load `air-wedge-flat-fringes`; drag the upper-surface endpoint to α=0.020°. Confirm the panel shows exactly 0.020°, the rendered exaggerated surface follows the same mapping, and Δx is recomputed from λ/(2n tanα). Verify the zero-angle preset remains finite-contact geometry with no finite periodic-spacing claim.
7. **O01 Newton rings:** load `newtons-rings-standard`; drag the point at (r=2.5,mm) to the surface sag for (R=3.25,m). Confirm (R=3.25,m), surface sag and (r_1) match independent spherical geometry; test both legal radius extrema only if the actual gesture stays within the displayed surface.
8. **O01 grating:** load `grating-missing-order-3`; edit λ, (a), and (d) only in the object-local numeric group because the diagram is normalized/not metric. Confirm (d/a=3), missing orders 3 and 6 are outputs; then try (d<a) and confirm invalid geometry/no false missing-order readout. Set (N=1) and verify pitch is inactive and no multi-slit orders appear. Confirm `slitCountN` remains integer-step.
9. **Bidirectional/read-only checks:** after each local Apply, verify the right panel and live formulas/observables update on the same parameter; computed output labels never receive a drag handle. Hide `apparatus` / `waveField` and confirm local controls and handles disappear with their host layer. Attempt a scalar or geometric edit after advancing W02 beyond (t=0); no source/initial-state edit should apply.
10. **Offline parity:** repeat W02 and O01 local numeric/direct geometric gestures in the matching single-file HTML opened with `file://`, verify zero external network requests, and record exact product SHA256 and byte count. A source hash or static export alone does not satisfy this check.

## Worker-side validation status

No tests, build, browser or offline artifact were executed in this worker environment (read-only, no checkout). The added tests are **NOT_RUN** until the parent isolated public acceptance job runs them against an exact SHA. No model is marked passed or complete here, no evidence artifact/run ID exists yet, and no formal qualification ledger is modified.
