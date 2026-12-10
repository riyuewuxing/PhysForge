"""Read already captured, checksum-bound browser PNGs; never run a model."""
import collections
import hashlib
import io
import json
import os
from pathlib import Path
import textwrap
from PIL import Image, ImageDraw, ImageFont

ROOT = Path("evidence-input")
OUT = Path("artifacts/p03-closure-contact")
OUT.mkdir(parents=True, exist_ok=True)
APPROVED = {
    "broad": ("8cd70e1d4efbdf82c617c7db8171bbf5104166e1", 1060, 48536180464),
    "delta": ("ead903d66afa0b943949b015ad1926ae67e99ed8", 328, 48537591035),
}
sha = lambda b: hashlib.sha256(b).hexdigest()
latest = {}
ingest = []
duplicates = 0
for role, (product, expected, run) in APPROVED.items():
    count = 0
    for report in sorted((ROOT / role).rglob("report.json")):
        payload = report.read_bytes()
        doc = json.loads(payload)
        assert doc["product"] == product and doc["status"] == "PASS_SCREEN"
        assert not doc["errors"] and doc["entry"].startswith("/PhysForge/assets/")
        seen = set()
        for row in doc["rows"]:
            assert not row["errors"] and not row["external"] and not row["issues"]
            for state in row["states"]:
                assert not state["issues"] and state["geometry"]["formulaErrors"] == 0
                screenshot = state["screenshot"]
                p = report.parent / screenshot["file"]
                b = p.read_bytes()
                assert sha(b) == screenshot["sha256"]
                key = (row["model"], row["preset"], row["width"], row["height"], row["theme"], state["mode"])
                assert key not in seen; seen.add(key)
                assert role == "delta" or key not in latest
                duplicates += int(key in latest)
                latest[key] = {
                    "scope": role, "product": product, "run_id": run,
                    "artifact_directory": report.parent.parent.name,
                    "original": p.relative_to(ROOT / role).as_posix(), "sha256": screenshot["sha256"],
                    "bytes": len(b),
                }
                count += 1
        ingest.append(dict(scope=role, product=product, run_id=run, rows=len(seen),
                           report=report.relative_to(ROOT / role).as_posix(), sha256=sha(payload)))
    assert count == expected, (role, count, expected)

# Preserve reference/current original resolutions above; contacts are only a
# navigation/readability convenience, never the authoritative PNGs.
rows = sorted(latest.items())
assert len(rows) == 1224, (len(rows), duplicates)
manifest = []
font = ImageFont.load_default(size=13)
head = ImageFont.load_default(size=16)
for page, offset in enumerate(range(0, len(rows), 8), start=1):
    entries = rows[offset:offset+8]
    sheet = Image.new("RGB", (1248, 1500), (18, 23, 32))
    draw = ImageDraw.Draw(sheet)
    draw.text((15, 10), f"PhysForge V4 | native visual contact {page} | originals and source labels in catalog.json", font=head, fill=(235, 245, 255))
    for j,(key, row) in enumerate(entries):
        model,preset,width,height,theme,mode=key
        ox = 13 + (j % 2)*621
        oy = 54 + (j//2)*360
        draw.text((ox,oy-18), f"{width}x{height} {theme}/{mode} {row['product'][:8]}",font=font,fill=(138,201,250))
        b = (ROOT / row["scope"] / row["original"]).read_bytes()
        assert sha(b) == row["sha256"]
        with Image.open(io.BytesIO(b)) as source:
            assert source.size == (width, height) and source.format == "PNG"
            img = source.convert("RGB")
            img.thumbnail((602, 306), Image.Resampling.LANCZOS)
        sheet.paste(img,(ox+(602-img.width)//2,oy))
        for k, text in enumerate(textwrap.wrap(model + " :: " + preset, 72)[:2]):
            draw.text((ox,oy+309+16*k),text,font=font,fill=(235,244,252))
        manifest.append(dict(model=model,preset=preset,width=width,height=height,theme=theme,mode=mode,
                             sheet=f"sheet-{page:03d}.jpg",position=j+1,**row))
    sheet.save(OUT / f"sheet-{page:03d}.jpg", "JPEG", quality=89, optimize=True)
summary=dict(status="EXACT_KNOWN_SCOPE_CONTACTS", unique=len(rows), superseded=duplicates, current=328,
             physicalDevice=False, automatedVisualClaim=False, sourceReports=ingest,
             sheets=len(list(OUT.glob("sheet-*.jpg"))),images=manifest)
(OUT / "catalog.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2)+"\n")
(OUT / "README.md").write_text(
    "# PhysForge V4 native review contacts\n\n"
    "Each label preserves source, resolution, role and original screenshot; catalog.json contains original SHA and run. "
    "Eight images per contact, not a substitute for pixel detail, device test, full physics proof or gold approval. "
    "Changed model proofs supersede only identical inventory/viewport/theme/surface cells; untouched originals are not re-dated.\n"
)
print(json.dumps({k:summary[k] for k in ["status","unique","superseded","current","sheets"]}))
