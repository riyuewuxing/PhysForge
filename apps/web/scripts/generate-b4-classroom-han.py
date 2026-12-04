"""Generate PhysForge's web-only B4 classroom Han subset, without network access.

Inputs: Noto CJK Sans2.004 at the exact source commit recorded below,
        Sans/OTC/NotoSansCJK-Regular.ttc and the upstream root LICENSE.
Tools:  python3 -m pip install fonttools==4.61.1 Brotli==1.2.0
Use:    python3 apps/web/scripts/generate-b4-classroom-han.py SOURCE.ttc LICENSE [--check]

The output covers only the authored B4 titles and operator path (preset picker,
core presentation controls and legacy preset captions) plus the Canvas engine
status. Arbitrary text and standalone HTML are out of scope. Neither dependency
installation nor generation is part of the app build.
"""
import argparse
import hashlib
import html
import io
import json
import re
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
SOURCES = {
    "app": "apps/web/src/App.tsx",
    "model": "simulations/mech-free-sandbox/plugin.ts",
    "panel": "apps/web/src/components/RightControlPanel.tsx",
    "story": "apps/web/src/presentation/StoryStageHud.tsx",
    "store": "apps/web/src/store/useClassroomStore.ts",
}
PRESET_IDS = (
    "elastic-equal-mass", "inelastic-collision", "incline-slide-impact",
    "newtons-cradle-chain", "atwood-udwadia-analytical", "ideal-spring-oscillator",
)
MAX_WOFF2_BYTES = 64_000
PUNCTUATION = frozenset(map(ord, "（）：、。，"))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_line(source, anchors):
    hits = [line for line in source.splitlines() if all(key in line for key in anchors)]
    require(len(hits) == 1, f"Expected one authored source line for {anchors!r}; review font scope")
    return hits[0]


def testid_section(source, testid, finish):
    token = f'data-testid="{testid}"'
    require(source.count(token) == 1, f"Review the B4 font target: {testid}")
    start = source.index(token)
    end = source.find(finish, start)
    require(end >= start, f"Review the B4 font target end: {testid}")
    return source[start:end + len(finish)]


def checked_sites(sites):
    """The transcribed literals must appear at their actual rendered source sites."""
    labels = []
    for block, pairs in sites:
        for mark, label in pairs:
            require(mark in block, f"Review the authored B4 visible-copy site: {label}")
            labels.append(label)
    return labels


def points(text):
    # Only selected Han and fullwidth punctuation; leave Latin, math, ellipsis,
    # and the middle dot to their established fallback fonts.
    return {ord(c) for c in text if 0x3400 <= ord(c) <= 0x9FFF or
            0xF900 <= ord(c) <= 0xFAFF or ord(c) in PUNCTUATION}


def cjk_literals(text):
    return [literal for literal in re.findall(r"'([^']*)'", text) if points(literal)]


def classroom_inventory(sources):
    app, model, panel, story, store = [sources[k] for k in ("app", "model", "panel", "story", "store")]
    metadata = re.search(r"^  meta:\s*\{(.*?)^  \},", model, flags=re.M | re.S)
    require(metadata and "id: 'builder-mechanics-lab'" in metadata[1], "B4 metadata missing")
    title = re.search(r"^\s+title:\s*'([^']+)'", metadata[1], flags=re.M)
    require(title and points(title[1]), "B4 metadata title missing")
    overrides = app.split("const WORKBENCH_TITLES", 1)[1].split("const OPTICS_TITLES", 1)[0]
    require("'builder-mechanics-lab'" not in overrides, "Review B4 app title override")
    source_line(app, ("WORKBENCH_TITLES[plugin.meta.id]", "storyDeck?.title", "plugin.meta.title"))
    require("title: plugin.meta.title" in store and "caption: preset.name" in store,
            "Review B4 legacy preset story labels")
    specs = re.search(r"^  presets:\s*\[(.*?)^  \],", model, flags=re.M | re.S)
    require(bool(specs), "B4 preset declaration missing")
    names = dict(re.findall(r"\bid:\s*'([^']+)',\s*name:\s*'([^']+)'", specs[1]))
    require(tuple(names) == PRESET_IDS, "Review the exact B4 preset list before growing coverage")

    subtitle = source_line(app, ("text-xs tracking-wide", "'分镜讲课模式'", "'全屏课堂演说模式'"))
    status = source_line(model, ("引擎状态：", "'Udwadia-Kalaba 轻绳约束'", "'首次接触滑轮"))
    transport = testid_section(app, "topbar-transport", "</select>")
    full = testid_section(app, "fullscreen-controls", "</section>")
    workbench = checked_sites([
        (testid_section(app, "btn-fullscreen-speech", "</button>"), [(">全屏演说</span>", "全屏演说")]),
        (testid_section(app, "btn-tools-menu", "</button>"), [(">工具</span>", "工具")]),
        (testid_section(app, "btn-tools-parameter-panel", "</button>"),
         [("'收起参数栏'", "收起参数栏"), ("'展开参数栏'", "展开参数栏")]),
        (transport, [('>前移</button>', "前移"), ('>重置</button>', "重置")]),
    ])
    picker = checked_sites([
        (testid_section(panel, "right-control-panel", "</select>"),
         [('>实验参数</span>', "实验参数"), ('>预设</label>', "预设"), ('>自定义参数</option>', "自定义参数")]),
    ])
    controls = checked_sites([
        (testid_section(full, "btn-stage-fbd", "</button>"), [('>受力</button>', "受力")]),
        (testid_section(full, "btn-toggle-story", "</button>"), [("'自由演说'", "自由演说"), ("'分镜讲课'", "分镜讲课")]),
        (testid_section(full, "btn-stage-blackout", "</button>"), [('>黑屏</button>', "黑屏")]),
        (testid_section(full, "btn-presenter", "</button>"), [('>副屏</button>', "副屏")]),
        (testid_section(full, "btn-exit-fullscreen-speech", "</button>"), [('>退出全屏</button>', "退出全屏")]),
        (testid_section(story, "story-blackout", "</button>"), [('>解除黑屏（B / .）</button>', "解除黑屏（B / .）")]),
    ])
    return {
        "authoredTitle": [title[1]],
        "fullscreenSubtitle": cjk_literals(subtitle),
        "presetPicker": picker,
        "presetOptionAndStoryCaption": list(names.values()),
        "workbenchOperatorControls": workbench,
        "fullscreenOperatorControls": controls,
        "canvasStatus": ["引擎状态：", *cjk_literals(status)],
    }, names


def build(original, license_bytes, sources):
    require(sha(original) == ORIGINAL_SHA, "Wrong upstream regular TTC bytes")
    require(sha(license_bytes) == LICENSE_SHA, "Wrong pinned upstream root LICENSE bytes")
    require({"fonttools": fontTools.__version__, "brotli": brotli.__version__} == TOOLS,
            f"Use exact tool versions: {TOOLS}")
    inventory, preset_names = classroom_inventory(sources)
    covered = {k: sorted(set().union(*(points(t) for t in texts))) for k, texts in inventory.items()}
    glyphs = sorted(set().union(*covered.values()))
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
    require(blob.startswith(b"wOF2") and 4096 < len(blob) <= MAX_WOFF2_BYTES,
            "Expected one compact, separately emitted Vite web font asset")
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

/* B4 operator copy only. The global stack, formulas and other model UI stay unchanged. */
[data-model-id="builder-mechanics-lab"] :is(
  [data-testid="fullscreen-title"] > div,
  [data-testid="topbar"] > div:first-child > div:first-child,
  [data-testid="right-control-panel"] > div:first-child > span:first-child,
  [data-testid="right-control-panel"] label[for="preset-select"],
  [data-testid="preset-select"],
  [data-testid="preset-select"] > option,
  [data-testid="btn-fullscreen-speech"] > span,
  [data-testid="btn-tools-menu"] > span,
  [data-testid="tools-menu"] [data-testid="btn-tools-parameter-panel"],
  [data-testid="topbar-transport"] > :is([data-testid="btn-step"], [data-testid="btn-reset"]),
  [data-testid="fullscreen-controls"] > :is(
    [data-testid="btn-stage-fbd"], [data-testid="btn-toggle-story"], [data-testid="btn-stage-blackout"],
    [data-testid="btn-presenter"], [data-testid="btn-exit-fullscreen-speech"]
  ),
  [data-testid="story-caption"],
  [data-testid="story-blackout"] > button
) {{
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
Simplified Chinese glyphs are retained only for the authored B4 classroom titles, preset picker and captions, selected controls, and engine status.</p>
<p>{html.escape(copyright_notice)}</p>
<p>The subset font remains under the upstream SIL Open Font License 1.1.</p>
<p>Source: <code>notofonts/noto-cjk@{UPSTREAM}/{ORIGINAL_PATH}</code>.</p>
<pre>{html.escape(license_bytes.decode("utf-8"))}</pre>
</main>
</html>
""".encode()
    manifest = {
        "scope": "Web/PWA only: authored B4 titles, preset picker and legacy preset captions, selected operator controls, and Canvas engine status",
        "uncovered": [
            "Other models; standalone file://; native browser titles/tooltips and OS-specific menus",
            "Full parameter/formula/readout text, scope/chart captions and other Canvas/board labels",
            "Catalog/help/export/annotation panels, presenter window, and user-authored lesson or preset text",
            "Other story status/progress copy, beyond built-in B4 title and preset captions",
        ],
        "family": FAMILY,
        "postscript": POSTSCRIPT,
        "upstream": {
            "repository": "notofonts/noto-cjk", "commit": UPSTREAM, "path": ORIGINAL_PATH,
            "faceNumber": ORIGINAL_FACE, "sha256": ORIGINAL_SHA,
            "licensePath": "LICENSE", "licenseSha256": LICENSE_SHA, "copyright": copyright_notice,
        },
        "tools": TOOLS,
        "sourcePaths": SOURCES,
        "authoredInventory": inventory,
        "authoredPresetNamesById": preset_names,
        "coverage": {**{k: [f"U+{n:04X}" for n in cp] for k, cp in covered.items()}, "union": len(glyphs)},
        "woff2MaxBytes": MAX_WOFF2_BYTES,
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
    sources = {key: (root / rel).read_text(encoding="utf-8") for key, rel in SOURCES.items()}
    out = build(args.ttc.read_bytes(), args.license.read_bytes(), sources)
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
