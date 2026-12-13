"""Exactly two call sites. Run only in a qualified isolated checkout; change in memory first."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
before='import { DirectScalarControls, positionDirectScalarControls, type DirectScalarSurface }'
after='import { beginDirectCaptionPass, DirectScalarControls, positionDirectScalarControls, type DirectScalarSurface }'
changes={}
for filename,start,end in [
    ('apps/web/src/components/SimulationStage.tsx','      if (contactSharedLabels) {','      if (inductionFallbackLabels && inductionDrivenIdeal) {'),
    ('apps/singlefile-exporter/src/SingleFileApp.tsx','      if(orbitCompareSlice){','      // The explicitly opted-in standalone slices use the same physical handles')]:
    path=root/filename
    source=path.read_text()
    assert source.count(before)==1 and after not in source
    assert source.count(start)==1 and source.count(end)==1 and source.index(start)<source.index(end)
    opening='      const finishCaptionPass = beginDirectCaptionPass(ctx, directScalarRoot.current, directScalarSurface.current);\n      try {\n'
    closing='      } finally { finishCaptionPass?.(); }\n'
    changes[path]=source.replace(before,after).replace(start,opening+start).replace(end,closing+end)
for path,body in changes.items():path.write_text(body)
