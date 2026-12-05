"""Independent R4 existing Browser ZIP/pixel readback. Requires Pillow.
Call: python3 readback-e09-detuned-formula-proof.py native-web.zip native-file.zip
The original CI report status is not changed and no browser is launched.
"""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

from PIL import Image

DIGESTS = {
 "web": "de85107edd5bfec56899fdde1002494951f73879c4ac41c141c58e795f5a4b90",
 "file": "8e0cc3f8579b0404bf95ed8f94ea086b74b72a5a67dbf79502eb3e4cf48a9736",
}

def points(im, box):
    return [(x,y) for x in range(int(box["left"]),int(box["right"]))
            for y in range(int(box["top"]),int(box["bottom"])+1)
            if (pixel := im.getpixel((x,y)))[1] >= 63 and pixel[1]-pixel[0] >= 19]

def audit(mode, filename):
    data=Path(filename).read_bytes()
    assert hashlib.sha256(data).hexdigest()==DIGESTS[mode]
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        assert archive.testzip() is None
        report=json.loads(archive.read("report.json"))
        assert report["mode"]==mode and not report["network"] and not report["errors"]
        assert [e["width"] for e in report["examples"]]==([1024,1280] if mode=="web" else [1280])
        for e in report["examples"]:
            png=archive.read(e["frame"])
            assert hashlib.sha256(png).hexdigest()==report["photos"][e["frame"]]["sha256"]
            im=Image.open(io.BytesIO(png)).convert("RGB")
            assert im.size==(e["width"],e["height"])
            assert e["actual"].startswith("i=0.000") and "q=0.000" in e["actual"]
            rows=e["tex"].split(r"\\")
            assert len(rows)==3 and "X_L-X_C=-1.500" in rows[0]
            assert rows[1]==r"\varphi=-1.081\,\mathrm{rad}"
            assert "|Z|=1.700" in rows[2] and "I_m=5.882" in rows[2]
            assert e["client"]==e["scroll"]
            left,right=e["limit"]["left"],e["limit"]["right"]
            assert all(left<=g["left"]<g["right"]<=right for g in e["glyphs"])
            rad=e["rad"]; ink=points(im,rad)
            assert rad["s"]=="rad" and right-rad["right"]>=3
            assert len(ink)>=30 and len({x for x,_ in ink})>=15 and all(left<x<right for x,_ in ink)
            for glyph in e["red"]:
                # A range beginning at the boundary does not imply clipped ink.
                # This narrow exception must be verified in the actual PNG.
                assert mode=="file" and glyph["s"]=="∣" and glyph["left"]==left
                stem=points(im,glyph)
                assert len(stem)>=12 and len({x for x,_ in stem})==1
                assert all(left<x<right for x,_ in stem)
            print(mode,e["frame"],"actual phase right gutter",round(right-rad["right"],3),"px")
        return report["status"]

if __name__=="__main__":
    print("Original workflow verdicts are preserved:",
          audit("web",sys.argv[1]),audit("file",sys.argv[2]))
