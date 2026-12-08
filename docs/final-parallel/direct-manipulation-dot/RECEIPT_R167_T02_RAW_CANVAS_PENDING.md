# R167 T02 measured raw canvas vs composited controls

R157's two remaining held image pairs differed by 19 RGB pixels surrounding the exact checkbox cursor point in the compositor screenshot. Physical state, hidden/show checkbox flags and equal camera geometry were all retained. We do not erase the screenshot evidence or conclude raw diagram equality from it.

Audit candidate `f63f79c6c0917a3c0f61395ddf1141256c70319c` decodes the actual trusted-browser canvas RGBA backing and keeps the actual UI screenshot separately; compares byte-identical restored diagram with the unchanged same viewport, pointer and state gate; requires a real diagram pixel change while the layer is hidden. This scope only runs `rect-pv-thermo-cycle` and `md-fast-sample`; does not replay other Web or offline successes. No public product/physics/UI or acceptance changes yet.
