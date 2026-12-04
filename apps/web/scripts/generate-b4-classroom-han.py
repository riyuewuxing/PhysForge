"""Generate PhysForge's web-only B4 classroom Han subset, without network access.

Inputs: Noto CJK Sans2.004 at the exact source commit recorded below,
        Sans/OTC/NotoSansCJK-Regular.ttc and the upstream root LICENSE.
Tools:  python3 -m pip install fonttools==4.61.1 Brotli==1.2.0
Use:    python3 apps/web/scripts/generate-b4-classroom-han.py SOURCE.ttc LICENSE [--check]

The output covers the B4 fullscreen subtitle and B4 Canvas engine status only.
It intentionally does not promise CJK support for arbitrary text or standalone
HTML. Neither dependency installation nor generation is part of the app build.
"""
import argparse
import hashlib
import html
import io
import json
from pathlib import Path

import brotli
import fontTools
from fontTools import subset
from fontTools.ttLib import TTFont


UPSTREAM = "523d033d6cb47f4a80c58a35753646f5c3608a78"
ORIGINAL_PATH = "Sans/OTC/NotoSansCJK-Regular.ttc"
ORIGINAL_SHA = "b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a"
LICENSE_SHA = "6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2"
ORIGINAL_FACE = 2
TOOLS = {"fonttools": "4.61.1", "brotli": "1.2.0"}
FAMILY = "PhysForge B4 Classroom Han"
POSTSCRIPT = "PhysForgeB4ClassroomHan-Regular"
FONT_PATH = "src/fonts/physforge-b4-classroom-han.woff2"
CSS_PATH = "src/fonts/b4-classroom-han.css"
NOTICE_PATH = "public/licenses/physforge-b4-classroom-han.html"
MANIFEST_PATH = "typography/b4-classroom-han.json"
APP_SOURCE = "apps/web/src/App.tsx"
B4_SOURCE = "simulations/mech-free-sandbox/plugin.ts"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_line(source, anchors):
    hits = [line for line in source.splitlines() if all(key in line for key in anchors)]
    require(len(hits) == 1, f"Expected one authored source line for {anchors!r}; review font scope")
    return hits[0]


def scoped_points(app, model):
    dom = source_line(app, ("text-xs tracking-wide", "'分镜讲课模式'", "'全屏课堂演说模式'"))
    status = source_line(model, ("引擎状态：", "'Udwadia-Kalaba 轻绳约束'", "'首次接触滑轮"))
    # U+FF1A is the fullwidth colon in the real Canvas status. Leave ASCII,
    # math, ellipsis, and the middle dot to their established font stacks.
    def points(text):
        return sorted({ord(c) for c in text if 0x3400 <= ord(c) <= 0x9FFF or
                       0xF900 <= ord(c) <= 0xFAFF or ord(c) == 0xFF1A})
    return points(dom), points(status)


def build(original, license_bytes, app, model):
    require(sha(original) == ORIGINAL_SHA, "Wrong upstream regular TTC bytes")
    require(sha(license_bytes) == LICENSE_SHA, "Wrong pinned upstream root LICENSE bytes")
    require({"fonttools": fontTools.__version__, "brotli": brotli.__version__} == TOOLS,
            f"Use exact tool versions: {TOOLS}")
    dom, status = scoped_points(app, model)
    glyphs = sorted(set(dom) | set(status))
    require(set(map(ord, "全屏课堂演说模式引擎状态：轻绳约束")) <= set(glyphs), "Core proof witnesses lost")

    font = TTFont(io.BytesIO(original), fontNumber=ORIGINAL_FACE, recalcTimestamp=False)
    source_names = font["name"]
    require(source_names.getDebugName(6) == "NotoSansCJKsc-Regular", "TTC face is not SC Regular")
    copyright_notice = source_names.getDebugName(0)
    require(bool(copyright_notice), "Source font has no copyright notice")
    cmap = font.getBestCmap()
    missing = [f"U+{n:04X}" for n in glyphs if n not in cmap or font.getGlyphID(cmap[n]) == 0]
    require(not missing, f"Upstream face lacks required authored glyphs: {missing}")

    opts = subset.Options()
    opts.name_IDs = ["*"]
    opts.name_languages = ["*"]
    opts.name_legacy = True
    cutter = subset.Subsetter(options=opts)
    cutter.populate(unicodes=glyphs)
    cutter.subset(font)
    names = font["name"]
    new_names = {
        1: FAMILY, 2: "Regular", 3: f"{POSTSCRIPT}; B4 subset of {UPSTREAM[:10]}",
        4: FAMILY + " Regular", 6: POSTSCRIPT, 16: FAMILY, 17: "Regular",
        18: FAMILY + " Regular", 20: POSTSCRIPT, 21: FAMILY, 22: "Regular",
    }
    for entry in names.names:
        if entry.nameID in new_names:
            entry.string = new_names[entry.nameID]
    for name_id in (1, 2, 3, 4, 6, 16, 17):
        names.setName(new_names[name_id], name_id, 3, 1, 0x0409)

    cff = font["CFF "].cff
    cff.fontNames[0] = POSTSCRIPT
    top = cff.topDictIndex[0]
    top.FullName = FAMILY + " Regular"
    top.FamilyName = FAMILY
    # The TTC shares a CID CFF program across language faces. Keep its outlines
    # and original attribution but give the retained subfonts distinct names.
    for index, fd in enumerate(top.FDArray):
        fd.FontName = f"{POSTSCRIPT}-CID-{index}"

    font.flavor = "woff2"
    out = io.BytesIO()
    font.save(out, reorderTables=True)
    blob = out.getvalue()
    require(blob.startswith(b"wOF2") and len(blob) > 4096,
            "Expected a separate Vite web font asset, not default data-URL inlining")
    built = TTFont(io.BytesIO(blob), recalcTimestamp=False)
    final_cmap = built.getBestCmap()
    require(sorted(final_cmap) == glyphs and all(built.getGlyphID(g) > 0 for g in final_cmap.values()),
            "Generated cmap differs from the scoped, non-.notdef codepoint manifest")
    require(built["name"].getDebugName(6) == POSTSCRIPT and
            built["name"].getDebugName(0) == copyright_notice and
            built["CFF "].cff.fontNames == [POSTSCRIPT], "Generated names or copyright missing")

    ranges = ", ".join(f"U+{n:04X}" for n in glyphs)
    css = f"""/* Generated by apps/web/scripts/generate-b4-classroom-han.py. */
@font-face {{
  font-family: "{FAMILY}";
  src: url("./{Path(FONT_PATH).name}") format("woff2");
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  unicode-range: {ranges};
}}

/* B4 fullscreen subtitle only; the model title, KaTeX and other text keep their stacks. */
[data-model-id="builder-mechanics-lab"] [data-testid="fullscreen-title"] > div:nth-child(2) {{
  font-family: "{FAMILY}", system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
}}
""".encode()
    notice = f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{FAMILY} font notice</title>
<main>
<h1>{FAMILY}</h1>
<p>Modified web subset, derived from Noto Sans CJK SC Regular, version 2.004, face 2.
Simplified Chinese glyphs are retained only for the B4 classroom subtitle and engine status.</p>
<p>{html.escape(copyright_notice)}</p>
<p>The subset font remains under the upstream SIL Open Font License 1.1.</p>
<p>Source: <code>notofonts/noto-cjk@{UPSTREAM}/{ORIGINAL_PATH}</code>.</p>
<pre>{html.escape(license_bytes.decode("utf-8"))}</pre>
</main>
</html>
""".encode()
    manifest = {
        "scope": "Web/PWA B4 fullscreen subtitle and Canvas engine status; no standalone font",
        "family": FAMILY,
        "postscript": POSTSCRIPT,
        "upstream": {
            "repository": "notofonts/noto-cjk", "commit": UPSTREAM, "path": ORIGINAL_PATH,
            "faceNumber": ORIGINAL_FACE, "sha256": ORIGINAL_SHA,
            "licensePath": "LICENSE", "licenseSha256": LICENSE_SHA, "copyright": copyright_notice,
        },
        "tools": TOOLS,
        "coverage": {"fullscreenSubtitle": [f"U+{n:04X}" for n in dom],
                     "canvasStatus": [f"U+{n:04X}" for n in status], "union": len(glyphs)},
        "assets": {
            k: {"bytes": len(data), "sha256": sha(data)}
            for k, data in ((FONT_PATH, blob), (CSS_PATH, css), (NOTICE_PATH, notice))
        },
    }
    return {FONT_PATH: blob, CSS_PATH: css, NOTICE_PATH: notice,
            MANIFEST_PATH: (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ttc", type=Path)
    parser.add_argument("license", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    web = Path(__file__).resolve().parents[1]
    root = web.parents[1]
    out = build(args.ttc.read_bytes(), args.license.read_bytes(),
                (root / APP_SOURCE).read_text(encoding="utf-8"),
                (root / B4_SOURCE).read_text(encoding="utf-8"))
    for rel, data in out.items():
        dest = web / rel
        if args.check:
            require(dest.is_file() and dest.read_bytes() == data, f"Generated bytes differ: {rel}")
        else:
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        print(f"{sha(data)}  {len(data):>6}  {rel}")


if __name__ == "__main__":
    main()
