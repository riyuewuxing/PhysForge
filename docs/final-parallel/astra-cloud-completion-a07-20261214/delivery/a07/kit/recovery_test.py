"""Bounded recovery check; this consumer never produces or stores a new classroom build."""
import json, resource, sys, subprocess, tempfile
from pathlib import Path
from restore_selected import projection
from verify import sha, require

kit = Path(__file__).resolve().parent
source = Path(sys.argv[1])
lock = json.loads((kit/"TARGET_R29.json").read_text())
lesson = "thermo-cycles-kinetic-md/md-400-pollen"
pins = {"course": "1ef49bea9e4f3074684ab0cae92b2d0028fe39b63acc6fc25498418a829ef15c"}
summary = {"tests": [], "refused": [], "tool": sha((kit/"restore_selected.py").read_bytes())}


def cli(*args):
    return json.loads(subprocess.check_output(
        [sys.executable, "-B", str(kit/"restore_selected.py"), source, *args]))


def bad(case, expected, *args, **kwargs):
    try:
        projection(*args, **kwargs)
    except ValueError as exc:
        require(str(exc) == expected, "unexpected rejection")
        summary["refused"].append([case, expected])
    else:
        raise ValueError("negative control accepted")


def check_tree(folder, names, codes):
    names = names or {}
    for side, prefix in codes.items():
        root = folder/prefix
        paths = sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())
        digest = sha("".join(sha((root/p).read_bytes())+"  ./"+p+"\n" for p in paths).encode())
        require(digest == lock[side] and len(paths) == 653, "site digest")
        names[side] = digest
    return names


def measured(root, result):
    files = [p for p in root.rglob("*") if p.is_file()]
    require(result["checked"] == 1551 and len(files) == result["selected"], "count")
    require(sum(p.stat().st_size for p in files) == result["bytes"], "size")
    require(all(not p.is_symlink() for p in files), "symlink")
    result["allocated"] = sum(p.stat().st_blocks*512 for p in files)
    summary["tests"].append(result)


index = cli("--list")
require(index["product"] == lock["product"] and len(index["profiles"]) == 225, "list")
require(index["profiles"][lesson] == "FULL_ADVANCE", "profile")
controls = "choose a new output folder under an existing directory"
with tempfile.TemporaryDirectory(dir=".") as td:
    base = Path(td)
    current = base/"occupied"; current.mkdir()
    (current/"kept").write_text("unchanged")
    link = base/"symlink"; link.symlink_to(current.resolve())
    bad("occupied", controls, source, current, course=lesson)
    bad("link", controls, source, link, site="root")
    bad("unlisted", "unlisted course", source, base/"bad", course="classroom/no-such-course")
    require(not (base/"bad").exists() and (current/"kept").read_text() == "unchanged", "mutation")
    data = base/"broken.xz"; blob=bytearray(source.read_bytes()); blob[0] ^= 1
    data.write_bytes(blob); del blob
    bad("tamper", "envelope SHA-256", data, base/"broken", site="pages")
    require(not (base/"broken").exists(), "bad expansion")
with tempfile.TemporaryDirectory(dir=".") as td:
    root=Path(td)/"one"
    result=cli(root, "--course", lesson)
    digest=sha((root/"md-400-pollen.html").read_bytes())
    require(digest == pins["course"] and result["selected"] == 4, "lesson digest")
    result["sha256"]=digest
    measured(root, result)
for side, prefix in (("root", "root-dist"), ("pages", "pages/PhysForge")):
    with tempfile.TemporaryDirectory(dir=".") as td:
        root=Path(td)/side
        result=cli(root, "--site", side)
        result["sha256"]=check_tree(root, {}, {side:prefix})[side]
        measured(root, result)
bound=Path("bound")
result=cli(bound, "--site", "qa")
result["sha256"]=check_tree(bound, {}, {s:"products/"+s+"-dist" for s in ("root", "pages")})
measured(bound, result)
summary["rssMaxKiB"] = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
print("PF_SELECT", json.dumps(summary))
