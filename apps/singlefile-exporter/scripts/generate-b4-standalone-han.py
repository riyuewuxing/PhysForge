#!/usr/bin/env python3
"""Reproduce only the licensed B4 file:// classroom and visible operational Han subset.

Use the pinned TTC and OFL file offline. The generated face is independent of
the web/PWA font. --check verifies the committed bytes without rewriting them.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
from pathlib import Path

import brotli
import fontTools
from fontTools import subset
from fontTools.ttLib import TTFont

APP = Path(__file__).resolve().parents[1]
REPO = APP.parents[1]
UPSTREAM = "523d033d6cb47f4a80c58a35753646f5c3608a78"
TTC_PATH = "Sans/OTC/NotoSansCJK-Regular.ttc"
TTC_SHA256 = "b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a"
OFL_SHA256 = "6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2"
FONT_FACE_NUMBER = 2
FAMILY = "PhysForge B4 Standalone Han"
POSTSCRIPT = "PhysForgeB4StandaloneHan-Regular"
MODEL_ID = "builder-mechanics-lab"
TOOLS = {"fonttools": "4.61.1", "brotli": "1.2.0"}
LIMIT = 55_360
TIER = "core-and-visible-operation"
CORE_GLYPHS = 158
VISIBLE_OPERATION_DELTA = frozenset(map(ord, "后场恢或显景曲木样沙真示积箱系维设采靶预"))
VISIBLE_OPERATION_PRIOR = {
    "product": "1ac363f67553660b1d00c11501efa8c9c31504e8",
    "run": 47264498210,
    "artifact": 15808635282,
    "archiveSha256": "e49913ea37246c95510afb393e12d668a49a002a9ee323653336a2030f6abf46",
    "viewport": [1280, 720], "deviceScaleFactor": 1,
    "state": "paused t=0 with inspector open and not scrolled",
    "previousCoreWoff2Sha256": "024eb7bcd76defd729b702e69e1bc0d390404272a9f8fb40193803f44853f98c",
}
STEM = "typography/b4-standalone-han"
SOURCES = {
    "shell": "apps/singlefile-exporter/src/SingleFileApp.tsx",
    "model": "simulations/mech-free-sandbox/plugin.ts",
}
PRESET_IDS = (
    "elastic-equal-mass", "inelastic-collision", "incline-slide-impact",
    "newtons-cradle-chain", "atwood-udwadia-analytical", "ideal-spring-oscillator",
)
PARAM_KEYS = ("scenario", "restitution", "massRatio", "gravity", "friction", "inclineDeg", "springK")
SCENARIOS = (
    "elastic-collision", "incline-slide", "spring-oscillator", "newtons-cradle", "atwood-constrained",
)
PUNCT = frozenset(map(ord, "（）：、。，"))


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def require(condition, message: str) -> None:
    if not condition:
        raise ValueError(message)


def between(text: str, left: str, right: str) -> str:
    require(text.count(left) == 1, f"Recheck standalone source marker {left}")
    part = text.split(left, 1)[1]
    require(right in part, f"Recheck end marker {right}")
    return part.split(right, 1)[0]


def points(strings) -> set[int]:
    return {ord(c) for s in strings for c in s
            if 0x3400 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFAFF or ord(c) in PUNCT}


def inventory(shell: str, model: str) -> tuple[dict, dict]:
    header = between(shell, "      <header\n", "      </header>")
    controls = {
        "offlineStrap": ("离线课堂单文件切片", "离线课堂单文件切片 · {targetPlugin.meta.textbookRef}"),
        "parametersClose": ("收起参数", "'收起参数'"),
        "parametersOpen": ("展开参数", "'展开参数'"),
        "pause": ("暂停", "isPlaying ? '暂停'"),
        "run": ("运行", ": '运行'"),
        "step": ("单步", "<span>单步</span>"),
        "reset": ("复位", "<span>复位</span>"),
        "speedName": ("播放倍速", 'aria-label="播放倍速"'),
        "strobe": ("频闪", "<span>频闪</span>"),
        "mask": ("POE 遮罩", "<span>POE 遮罩</span>"),
        "chalkboard": ("黑板深蓝", "'黑板深蓝'"),
        "projector": ("投影白底", "'投影白底'"),
        "largeDisplay": ("大屏模式", "<span>大屏模式</span>"),
    }
    for key, (_value, anchor) in controls.items():
        require(anchor in header, f"Review standalone header control {key}")
    require("{targetPlugin.meta.title}" in header, "B4 headline wiring changed")
    panel = between(shell, 'id="sf-parameter-panel" data-testid="sf-parameter-panel"', "        </aside>")
    require('aria-label="离线实验参数及公式"' in panel and ">参数调节</div>" in panel,
            "Review standalone parameter panel captions")
    require('data-testid="sf-preset-list"' in panel and "data-preset-id={preset.id}" in panel and
            "{equilibriumSlice?preset.name.split(" in panel and ":preset.name}" in panel,
            "Review standalone B4 preset visible-button copy")
    require("MECHANICS_FIELDS[String(params.scenario)]" in panel, "B4 scoped parameter visibility changed")
    require("b4StatusFontFamily:" in shell and FAMILY in shell, "Standalone B4 status role/family changed")

    meta = between(model, "  meta: {\n", "\n  },")
    require(f"id: '{MODEL_ID}'" in meta, "Input is not the B4 classroom model")
    fields = dict(re.findall(r"^\s*(title|textbookRef):\s*'([^']+)'", meta, flags=re.M))
    require(set(fields) == {"title", "textbookRef"}, "Review B4 title or textbook reference")
    spec = between(model, "  presets: [\n", "\n  ],")
    presets = dict(re.findall(r"\bid:\s*'([^']+)',\s*name:\s*'([^']+)'", spec))
    require(tuple(presets) == PRESET_IDS, "Review B4 preset list before changing font coverage")
    schema = between(model, "const paramSchema: readonly ParamFieldSpec<SandboxParams>[] = [\n", "\n];")
    observed_keys = tuple(re.findall(r"\bkey: '([^']+)'", schema))
    require(observed_keys == PARAM_KEYS, "Review B4 parameter schema")
    names = tuple(re.findall(r"\blabel: '([^']+)'", schema))
    require(len(names) == 12, "Expected seven field and five scenario labels")
    require(tuple(re.findall(r"\bvalue: '([^']+)'", schema)) == SCENARIOS, "Review B4 scenario choices")
    visible = between(shell, "const MECHANICS_FIELDS:Record<string,string[]>={\n", "\n};")
    keys = set(re.findall(r"'([A-Za-z][A-Za-z0-9]*)'", visible))
    require(keys == set(PARAM_KEYS), "Review fields rendered across B4 scenarios")

    prefix = chr(96) + "引擎状态："
    matching = [line for line in model.splitlines() if prefix in line]
    require(len(matching) == 1, "Review native B4 Canvas status copy path")
    status_values = [s for s in re.findall(r"'([^']*)'", matching[0]) if points([s])]
    require(tuple(status_values) == (
        "理想简谐运动解析流", "首次接触滑轮 · 碰撞前一瞬", "Udwadia-Kalaba 轻绳约束",
        "刚体引擎加载失败 · 请复位重试", "Rapier2D WASM 刚体内核运行中", "等待 Rapier2D WASM · 物理时间暂停",
    ), "Review B4 Canvas states before changing covered text")
    dom = {k: value for k, (value, _anchor) in controls.items()}
    dom.update(fields)
    dom["parameterTitle"] = "参数调节"
    dom["parameterAccessibleName"] = "离线实验参数及公式"
    groups = {
        "inlineShell": dom,
        "presetButtons": presets,
        "canvasEngineStatus": ["引擎状态：", *status_values],
    }
    return groups, visible_operation_inventory(shell, panel, schema)


def visible_operation_inventory(shell: str, panel: str, schema: str) -> dict:
    # This is the top-of-panel inventory from the pinned six actual page
    # originals, not every field that can be reached by scrolling or in other modes.
    preset_caption = "课堂预设速切"
    paused_caption = "运行或单步后显示真实采样曲线"
    require(f">{preset_caption}</div>" in panel, "Review visible B4 preset heading after source changes")
    require(re.search(r'data-testid="sf-scope-empty"[^<>]+>'+paused_caption+r'</div>', shell),
            "Review visible B4 paused scope copy after source changes")
    fields = {
        key: text for key, text in re.findall(
            r"\bkey: '([^']+)',\s*kind: '(?:select|number)',\s*label: '([^']+)'", schema)
    }
    require(tuple(fields) == PARAM_KEYS, "Review authored B4 field captions")
    selected_fields = {key: fields[key] for key in ("scenario", "restitution", "massRatio", "gravity")}
    require(selected_fields == {
        "scenario": "沙箱力学积木场景",
        "restitution": "恢复系数 e",
        "massRatio": "靶球/靶块质量 m₂",
        "gravity": "重力加速度 g",
    }, "Review the three visually observed B4 slider names and scenario title")
    scenarios = {
        value: label for label, value in re.findall(r"\{ label: '([^']+)', value: '([^']+)' \}", schema)
    }
    require(tuple(scenarios) == SCENARIOS, "Review the closed native B4 choices actually seen in the six views")
    fields_view = panel.split("{(targetPlugin.getParamFields?.(params)", 1)
    require(len(fields_view) == 2 and "{field.label}" in fields_view[1] and "{o.label}" in fields_view[1] and
            ">参数调节</div>" in panel, "Review actual B4 inspector rendering")
    return {
        "visibleOperationalLabels": {
            "presetHeading": preset_caption,
            "pausedScopeEmpty": paused_caption,
            **selected_fields,
        },
        "visibleSelectedScenarioLabels": scenarios,
    }


def glyphs_for(groups: dict) -> set[int]:
    return set().union(*(points(v.values() if isinstance(v, dict) else v) for v in groups.values()))


def font_bytes(ttc: bytes, glyphs: set[int]) -> tuple[bytes, str]:
    actual_tools = {"fonttools": fontTools.__version__, "brotli": brotli.__version__}
    require(actual_tools == TOOLS, f"Use the pinned generator toolchain {TOOLS}; observed {actual_tools}")
    require(sha(ttc) == TTC_SHA256, "Wrong pinned upstream TTC bytes")
    face = TTFont(io.BytesIO(ttc), fontNumber=FONT_FACE_NUMBER, recalcTimestamp=False)
    require(face["name"].getDebugName(6) == "NotoSansCJKsc-Regular", "Wrong Simplified Chinese upstream face")
    copyright_notice = face["name"].getDebugName(0)
    require(bool(copyright_notice), "Missing upstream copyright")
    original_cmap = face.getBestCmap()
    missing = [f"U+{n:04X}" for n in sorted(glyphs) if n not in original_cmap or face.getGlyphID(original_cmap[n]) == 0]
    require(not missing, f"Upstream font lacks expected standalone glyphs: {missing}")
    original_advances = {n: face["hmtx"][original_cmap[n]][0] for n in glyphs}

    opts = subset.Options()
    # Keep attribution/license/version plus standard, localized renamed IDs.
    # Do not take unrelated display strings/languages from the full TTC.
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 14, 16, 17, 18, 20, 21, 22]
    opts.name_languages = [0x0409]
    opts.name_legacy = False
    opts.desubroutinize = True
    opts.hinting = True
    opts.harfbuzz_repacker = False
    reducer = subset.Subsetter(options=opts)
    reducer.populate(unicodes=glyphs)
    reducer.subset(face)

    names = face["name"]
    rename = {
        1: FAMILY, 2: "Regular", 3: f"{POSTSCRIPT}; standalone SC subset {UPSTREAM[:10]}",
        4: FAMILY + " Regular", 6: POSTSCRIPT, 16: FAMILY, 17: "Regular",
        18: FAMILY + " Regular", 20: POSTSCRIPT, 21: FAMILY, 22: "Regular",
    }
    for record in names.names:
        if record.nameID in rename:
            record.string = rename[record.nameID]
    for nid in (1, 2, 3, 4, 6, 16, 17):
        names.setName(rename[nid], nid, 3, 1, 0x0409)
    names.setName(copyright_notice, 0, 3, 1, 0x0409)
    cff = face["CFF "].cff
    cff.fontNames[0] = POSTSCRIPT
    top = cff.topDictIndex[0]
    top.FullName = FAMILY + " Regular"
    top.FamilyName = FAMILY
    for i, fd in enumerate(top.FDArray):
        fd.FontName = f"{POSTSCRIPT}-CID-{i}"

    face.flavor = "woff2"
    out = io.BytesIO()
    face.save(out, reorderTables=True)
    blob = out.getvalue()
    resolved = TTFont(io.BytesIO(blob))
    observed = resolved.getBestCmap()
    require(blob.startswith(b"wOF2") and set(observed) == glyphs, "Unexpected WOFF2 cmap")
    require(resolved["name"].getDebugName(6) == POSTSCRIPT, "Standalone PostScript rename missing")
    require(resolved["name"].getDebugName(0) == copyright_notice, "Upstream attribution missing")
    require(all(resolved.getGlyphID(observed[n]) > 0 and resolved["hmtx"][observed[n]][0] == original_advances[n]
                for n in glyphs), "A retained glyph/advance was changed")
    return blob, copyright_notice


def build(ttc: bytes, license_text: bytes, raw_shell: bytes, raw_model: bytes) -> dict[str, bytes]:
    require(sha(license_text) == OFL_SHA256, "Wrong pinned upstream OFL file")
    shell = raw_shell.decode("utf-8")
    model = raw_model.decode("utf-8")
    groups, visible_operation = inventory(shell, model)
    core = glyphs_for(groups)
    require(len(core) == CORE_GLYPHS, "Review previously approved core")
    groups.update(visible_operation)
    glyphs = glyphs_for(groups)
    require(glyphs - core == VISIBLE_OPERATION_DELTA, "Visible-operation tier must add exactly the reviewed 20 glyphs")
    font, credit = font_bytes(ttc, glyphs)
    require(4096 < len(font) <= LIMIT, f"Standalone B4 WOFF2 exceeds {LIMIT} bytes: {len(font)}")

    manifest = {
        "schemaVersion": 1, "model": MODEL_ID, "scope": "B4 standalone authored classroom core and sampled paused workbench operation only",
        "tier": TIER, "family": FAMILY, "postScriptName": POSTSCRIPT, "rawMaxBytes": LIMIT,
        "upstream": {
            "repository": "notofonts/noto-cjk", "commit": UPSTREAM, "path": TTC_PATH,
            "faceNumber": FONT_FACE_NUMBER, "sha256": TTC_SHA256, "copyright": credit,
            "license": "SIL Open Font License 1.1", "licensePath": "LICENSE", "licenseSha256": OFL_SHA256,
        },
        "tools": TOOLS,
        "fontTransform": {"cffDesubroutinized": True, "keptHinting": True, "harfBuzzRepacker": False},
        "sourceFiles": {k: {"path": SOURCES[k], "sha256": sha(v)}
                        for k, v in {"shell": raw_shell, "model": raw_model}.items()},
        "authoredInventory": groups,
        "visibleOperationInventoryBasis": VISIBLE_OPERATION_PRIOR,
        "visibleOperationDelta": [f"U+{cp:04X}" for cp in sorted(VISIBLE_OPERATION_DELTA)],
        "glyphs": [f"U+{cp:04X}" for cp in sorted(glyphs)], "cmapGlyphCount": len(glyphs),
        "uncovered": [
            "Other models, web workbench/PWA, arbitrary/custom copy, and native OS tooltip chrome.",
            "Formula headings, other plot labels and channel choices are not a target of this tier.",
            "Other slider fields (friction, incline angle and spring stiffness) were below the observed panel cutoff.",
            "This subset inventory is not a native dropdown popup, dynamic frame, theme, device or broad CJK acceptance.",
            "KaTeX math and Latin stay on their existing font paths.",
        ],
        "woff2": {"bytes": len(font), "sha256": sha(font)},
        "licenseAsset": {"bytes": len(license_text), "sha256": sha(license_text)},
    }
    return {
        STEM + ".woff2": font,
        STEM + ".OFL.txt": license_text,
        STEM + ".json": (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode(),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ttc", type=Path)
    parser.add_argument("license", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    outputs = build(args.ttc.read_bytes(), args.license.read_bytes(),
                    (REPO / SOURCES["shell"]).read_bytes(), (REPO / SOURCES["model"]).read_bytes())
    for filename, data in outputs.items():
        out = APP / filename
        if args.check:
            require(out.is_file() and out.read_bytes() == data, f"Regenerate {out}")
        else:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(data)
    print(json.dumps({n: {"bytes": len(x), "sha256": sha(x)} for n, x in outputs.items()}))


if __name__ == "__main__":
    main()
