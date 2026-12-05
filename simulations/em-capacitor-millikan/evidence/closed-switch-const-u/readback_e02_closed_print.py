"""Verify surviving native SVG bytes and measured glyph-to-stroke clearance; no browser rerun."""
import hashlib
import json
import math
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

old_bytes, new_bytes, proof_bytes = (Path(v).read_bytes() for v in sys.argv[1:4])
proof = json.loads(proof_bytes)["webR4"]["svg"]
assert hashlib.sha256(old_bytes).hexdigest() == proof["old"]
assert hashlib.sha256(new_bytes).hexdigest() == proof["new"]
old, new = map(ET.fromstring, (old_bytes, new_bytes))
def label(svg):
    return next(n for n in svg.findall("{*}text") if n.text == "P 100.0 V")
assert dict(label(old).attrib) == proof["oldNewLabel"][0]
assert dict(label(new).attrib) == proof["oldNewLabel"][1]
for key in ("x", "text-anchor"):
    label(old).set(key, label(new).get(key))
assert ET.canonicalize(ET.tostring(old, encoding="unicode")) == ET.canonicalize(ET.tostring(new, encoding="unicode"))
dot = float(new.find("{*}circle").get("cx"))
arrows = [n for n in new.findall("{*}line") if n.get("marker-end")]
assert len(arrows) == 5 and all(n.get("x1") == n.get("x2") and float(n.get("y1")) < float(n.get("y2")) for n in arrows)
left = max((n for n in arrows if float(n.get("x1")) < dot), key=lambda n: float(n.get("x1")))
right = min((n for n in arrows if float(n.get("x1")) > dot), key=lambda n: float(n.get("x1")))
x0, y0, x1, y1 = proof["paintedBBox"]
assert float(left.get("y1")) < y0 < y1 < float(left.get("y2"))
assert float(right.get("y1")) < y0 < y1 < float(right.get("y2"))
gaps = [x0 - float(left.get("x1")) - float(left.get("stroke-width")) / 2,
        float(right.get("x1")) - x1 - float(right.get("stroke-width")) / 2]
assert min(gaps) > 3 and all(math.isclose(x, y, abs_tol=1e-9) for x, y in zip(gaps, proof["inkHalfStrokeClearance"]))
print(json.dumps({"leftRightStrokeEdgeClearanceSvgPx": gaps, "onlyLabelXAndAnchorChanged": True, "preservedDownwardArrows": len(arrows)}))
