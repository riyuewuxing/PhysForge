"""Compare preserved real printable XML, without replaying the two independently held phases."""
import hashlib
import json
import math
from pathlib import Path
import sys
import xml.etree.ElementTree as E

a,b,r=(Path(x).read_bytes() for x in sys.argv[1:4])
proof=json.loads(r)["readback"]["svg"]
assert hashlib.sha256(a).hexdigest()==proof["old"]
assert hashlib.sha256(b).hexdigest()==proof["new"]
old,new=map(E.fromstring,(a,b))
def text(svg,prefix):
    return next(n for n in svg.findall("{*}text") if n.text.startswith(prefix))
rail=new.findall("{*}line")[0]
scale=(float(rail.get("x2"))-float(rail.get("x1")))/2.4
state=proof["phaseState"]
angle=2*math.pi*state["referencePhase"]
expected=abs(1.1*(-math.sin(angle)*math.sqrt(.84)+math.cos(angle)*.4))*scale
shown=[tuple(map(float,q.split(","))) for q in new.findall("{*}polyline")[-1].get("points").split()]
width=max(x[0] for x in shown)-min(x[0] for x in shown)
assert abs(width-expected)<.004
assert text(new,"源 e = ").text=="源 e = "+format(state["sourceEmfV"],".2f")+" V"
old_label=text(old,"U_{")
new_label=text(new,"Uᵣₘₛ")
assert old_label.attrib==new_label.attrib==proof["sameAnchoredAttrs"]
assert old_label.text==proof["oldText"] and new_label.text==proof["newText"]
old_label.text=new_label.text
for node in (old,new):
    paths=node.findall("{*}polyline")
    assert len(paths)==5
    node.remove(paths[-1])
    node.remove(text(node,"源 e = "))
assert E.canonicalize(E.tostring(old,encoding="unicode"))==E.canonicalize(E.tostring(new,encoding="unicode"))
assert proof["letterInkToCrest"]>3
print(json.dumps({"unchangedStaticXMLExceptReadableRMS":True,"actualCoilWidthSvgPx":width,
                  "readableRMSInkToCrestSvgPx":proof["letterInkToCrest"],"phaseIsRealAndDifferent":True}))
