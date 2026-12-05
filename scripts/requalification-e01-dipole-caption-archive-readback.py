#!/usr/bin/env python3
"""Read the exact E01 browser artifacts, without rerunning a product case."""

import argparse
import collections
import hashlib
import json
import re
import struct
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path


def digest(data):
    return hashlib.sha256(data).hexdigest()


def blob_sha(data):
    header = b"blob " + str(len(data)).encode() + bytes([0])
    return hashlib.sha1(header + data).hexdigest()


def tag(element):
    return element.tag.split("}")[-1]


def vector_ink(svg):
    root = ET.fromstring(svg)
    assert tag(root) == "svg" and root.attrib["viewBox"] == "0 0 720 440"
    marks = [n for n in root if tag(n) == "text"]
    assert len(marks) == 2, "only the stock source caption lines are allowed to differ"
    assert [n.text for n in marks] == ["+3 μC", "-3 μC"]
    geometry = []
    for n in root:
        kind = tag(n)
        if kind == "polyline":
            y = min(float(point.split(",")[1]) for point in n.attrib["points"].split())
        elif kind == "line":
            y = min(float(n.attrib["y1"]), float(n.attrib["y2"]))
        elif kind == "circle":
            y = float(n.attrib["cy"]) - float(n.attrib["r"])
        else:
            continue  # never measure unused content inside <defs>
        geometry.append((kind, y - float(n.attrib.get("stroke-width", "0")) / 2))
    assert len(geometry) == 1347
    # Each text primitive is a full line. Remove the permitted text lines and
    # their indentation/LF, not a single byte of another element or path.
    normalized, removed = re.subn(rb"(?m)^[ \t]*<text\b[^>]*>[^<]*</text>\r?\n", b"", svg)
    assert removed == 2, "expected exactly the authorized pair of text lines"
    return root, marks, normalized, geometry


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("r3_svg", type=Path, help="R3 downloaded SVG retained byte for byte in Git")
    args.add_argument("r4_zip", type=Path, help="exact native browser artifact 15904296038")
    args.add_argument("--extract", type=Path)
    cli = args.parse_args()
    raw = cli.r4_zip.read_bytes()
    assert digest(raw) == "6d73954fc9102b2c607e69b88959210c039d8c13525e00db2e0fd17c66d88a0e"
    old = cli.r3_svg.read_bytes()
    assert digest(old) == "7e78fa5639d0d0aabb18de6cbd1e18879acbfd6421da77b2ec61e45a849f8059"
    with zipfile.ZipFile(cli.r4_zip) as z:
        assert z.testzip() is None
        assert len(z.namelist()) == 12
        cap = json.loads(z.read("report.json"))
        assert cap["status"] == "RED_PRESERVE"
        assert not cap["errors"] and not cap["externalRequests"]
        assert [(x["k"], x["error"].splitlines()[0]) for x in cap["red"]] == [
            ("actual-signed-worksheet-caption-clearance",
             "AssertionError [ERR_ASSERTION]: entire R3 non-text actual SVG markup is exact")
        ]
        actual_views = {}
        for w, h, font_min in ((1280, 720, 12), (3840, 2160, 20)):
            for route in ("workbench", "fullscreen"):
                key = f"actual-{w}-stock-{route}-captions"
                q = cap[key]
                png = z.read(q["photo"])
                assert cap["phase"][key] == "SCOPED_ASSERTED_AWAITING_ORIGINAL_REVIEW"
                assert list(struct.unpack(">II", png[16:24])) == [w, h]
                assert digest(png) == cap["raw"][q["photo"]]["sha256"]
                assert q["counts"] == [18, 18, 9, 1, 18]
                assert [x["t"] for x in q["marks"]] == ["q₁=+3 μC", "q₂=-3 μC"]
                assert all(int(re.search(r"(\d+)px", x["font"])[1]) >= font_min for x in q["marks"])
                assert all(min(x["clearance"].values()) >= 1.5 for x in q["marks"])
                assert all(x["nearSource"][0] + 10 < x["nearSource"][1] for x in q["marks"])
                assert all(x["profileContact"] == 0 and all(v == 0 for _, v in x["chrome"]) for x in q["marks"])
                assert all(p["blue"] == 0 and p["gold"] == 0 and p["pale"] > 24 for p in q["pixels"])
                actual_views[key] = q

        print_data = cap["worksheet"]
        new = z.read(print_data["name"])
        src, a, old_core, old_geom = vector_ink(old)
        dst, b, new_core, new_geom = vector_ink(new)
        assert old_core == new_core and old_geom == new_geom
        assert len(new_core) == 166889
        assert digest(new_core) == "8627d52887f53b8746736c488626f8d3de58456ba64d5f59b019206f4dd09315"
        assert digest(new) == print_data["sha256"]
        assert [n.attrib["font-size"] for n in a] == ["12", "12"]
        assert [n.attrib["font-size"] for n in b] == ["14", "14"]
        assert [n.attrib["x"] for n in b] == [n.attrib["cx"] for n in dst if tag(n) == "circle"][:2]
        geom_top = min(y for _, y in new_geom)
        assert geom_top == 30.989
        assert print_data["minGeometryY"] < 0, "preserve original unused nested hatch measurement"
        native_print_ink = print_data["txt"]
        bottom = max(x["box"][3] for x in native_print_ink)
        assert min(x["box"][1] for x in native_print_ink) > 3 and geom_top - bottom >= 3
        manifest = {}
        for n in z.namelist():
            data = z.read(n)
            if cli.extract:
                assert Path(n).name == n
                cli.extract.mkdir(parents=True, exist_ok=True)
                (cli.extract / n).write_bytes(data)
            manifest[n] = {"bytes":len(data), "sha256":digest(data), "gitBlobSha1":blob_sha(data)}

    result = {
        "scope":"classroom em-electrostatic-field / dipole-opposite-charges model-local only",
        "run":47453798230, "job":145462019957, "conclusion":"failure (original harness; preserved)",
        "artifact":15904296038, "zipSha256":digest(raw), "archiveBytes":len(raw), "crcEntries":len(manifest),
        "product":cap["product"], "head":cap["source"], "build":cap["build"],
        "actualViews":actual_views, "files":manifest,
        "worksheet": {
            "originalNativeReportRed":cap["red"][0],
            "why":"empty lines moved when stripping only tags, and nested unused hatch line was not a displayed field primitive",
            "nonTextByteEquality":True, "nonTextBytes":len(new_core), "nonTextSha256":digest(new_core),
            "vectorSourceComparisons":collections.Counter(k for k, _ in new_geom),
            "actualTopIncludingStroke":geom_top, "nativeTextBoxes":native_print_ink,
            "clearVerticalUserUnits":geom_top-bottom,
            "candidateSvgSha256":digest(new), "baselineSvgSha256":digest(old),
        },
        "notRun":"new file caption image, additional sizes/themes, generated Story, optional trial native movie",
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
