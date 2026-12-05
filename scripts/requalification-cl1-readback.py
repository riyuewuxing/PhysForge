#!/usr/bin/env python3
"""Verify the unaltered CL1 audit artifacts without rerunning any build."""
from pathlib import Path
import hashlib
import json
import sys
import zipfile

def sha256(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()

def extract(archive, target, expected):
    assert sha256(archive) == expected, "dist archive SHA-256 disagreement"
    assert not target.exists(), "unexpected preexisting dist directory"
    with zipfile.ZipFile(archive) as package:
        assert package.testzip() is None, "dist archive CRC failure"
        members = package.infolist()
        for row in members:
            sub = Path(row.filename)
            assert not sub.is_absolute() and ".." not in sub.parts and not row.filename.startswith("\\")
            assert row.external_attr >> 16 & 0o170000 != 0o120000, "archive symlink rejected"
        assert "index.html" in package.namelist() and "t02-build-provenance.json" in package.namelist()
        package.extractall(target)
    print("CL1_DIST_ZIP", expected, len(members), "CRC=OK")

def verify_raw(root):
    report = json.loads((root / "report.json").read_text())
    managed = dict()
    for row in report["rows"]:
        for picture in row["images"]:
            managed[picture["file"]] = picture["sha256"]
        svg = row.get("svg")
        if svg:
            managed[svg["file"]] = svg["sha256"]
            managed[svg["previewFile"]] = svg["previewSha"]
        trace = row.get("trace")
        if trace:
            managed[trace["file"]] = trace["sha256"]
            for frame in trace["frames"]:
                managed[frame["file"]] = frame["sha256"]
        html = row.get("html")
        if html:
            managed[html["file"]] = html["sha256"]
    assert managed, "empty raw evidence"
    for name, expected in managed.items():
        assert Path(name).name == name, "expected flat audit artifact"
        assert sha256(root / name) == expected, "reference hash disagreement: " + name
    files = {p.name: sha256(p) for p in sorted(root.iterdir()) if p.is_file() and p.name != "SHA256SUMS.json"}
    (root / "SHA256SUMS.json").write_text(json.dumps(files, indent=2, sort_keys=True) + "\n")
    print("CL1_EVIDENCE_MANIFEST", len(files), sha256(root / "SHA256SUMS.json"), "verified_report_files", len(managed))

if sys.argv[1] == "extract":
    extract(Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4])
elif sys.argv[1] == "validate":
    verify_raw(Path(sys.argv[2]))
else:
    raise SystemExit("expected extract or validate")
