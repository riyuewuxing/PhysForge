"""Apply exact deltas on top of 27be5d8e; works with 7ed4fd2c's native family check. Zero model changes."""
from pathlib import Path
import sys
root=Path(sys.argv[1]);changes={}
def replace_one(f, old, new):
    path=root/f
    s=changes[path] if path in changes else path.read_text()
    assert s.count(old)==1 and new not in s, (f,old)
    changes[path]=s.replace(old,new)
replace_one('apps/web/src/components/DirectScalarControls.tsx',"const bw=114,bh=30,pad=24;","const bw=114,pad=24;\n    let bh=30;\n    if(taken&&!compactLane){\n      child.hidden=false;\n      bh=Math.max(bh,child.querySelector('button')?.offsetHeight??0);\n    }")
# The Web shell paints the idle handle tags after the diagram. Record them
# in the very same pass. No changes to the renderer, its order or telemetry.
web='apps/web/src/components/SimulationStage.tsx'
close='      } finally { finishCaptionPass?.(); }\n'
old='      if (inductionFallbackLabels && inductionDrivenIdeal) {'
new="      // Atwood's engine caption is already in the first left lane. In the"
s=(root/web).read_text()
assert s.count(close)==s.count(close+old)==s.count(new)==1 and s.index(old)<s.index(new)
changes[root/web]=s.replace(close+old,old).replace(new,close+new)
for p,s in changes.items():p.write_text(s)
