"""MIT. Project only the requested R29 payload from a freshly verified full archive.
No network, decompressed scratch tree, shell execution, pre-existing target or
historical Actions artifact required. Python 3.11+ with its standard lzma module.
"""
import argparse
import json
import shutil
import time
from pathlib import Path
from verify import entries, inspect, name_ok, regular, require, sha

LOCK = Path(__file__).with_name("TARGET_R29.json")
NOTICES = {"LICENSE", "THIRD_PARTY_NOTICES.md", "LC-RLC.md"}
SITES = {"root": "root-dist/", "pages": "pages/PhysForge/"}


def projection(source, output, *, course=None, site=None, listing=False):
    """Check every file, collect only sizes and digests, then stream the selection."""
    started = time.monotonic()
    lock = json.loads(LOCK.read_bytes())
    require(regular(source), "provide the exact inner R29 tar.xz, not a folder")
    require(sum((course is not None, site is not None, listing)) == 1, "one mode")
    require((output is None) == listing, "supply a new output folder except with --list")
    if output is not None:
        require(output.parent.is_dir() and not output.exists() and not output.is_symlink(),
                "choose a new output folder under an existing directory")
    if site is not None:
        require(site in (*SITES, "qa"), "unknown site")
    selected = {}
    lessons = {}

    def destination(name):
        if name in NOTICES:
            return name
        if course is not None and name == "native/" + course + ".html":
            return name.rsplit("/", 1)[1]
        for label, prefix in SITES.items():
            if site == label and name.startswith(prefix):
                return name
            if site == "qa":
                if name.startswith(prefix):
                    return f"products/{label}-dist/" + name[len(prefix):]
                if name in (f"proof/{label}.json", f"proof/{label}.SHA256SUMS"):
                    return "products/" + name[6:]
        return None

    def members():
        for name, data in entries(source, lock):
            if name == "INDEX.json":
                lessons.update((x["file"][:-5], x["profile"])
                               for x in json.loads(data)["native"])
            path = destination(name)
            if path:
                require(name_ok(path), "projection path")
                selected[name] = (path, len(data), sha(data))
            yield name, data

    verified = inspect(members(), lock)
    require(len(lessons) == 225 and NOTICES <= selected.keys(), "incomplete contract")
    if listing:
        return {"product": lock["product"], "profiles": lessons}
    if course is not None:
        require(course in lessons and len(selected) == len(NOTICES) + 1, "unlisted course")
    targets = {path.casefold() for path, _, _ in selected.values()}
    require(len(targets) == len(selected), "ambiguous output")
    size = sum(n for _, n, _ in selected.values())
    require(shutil.disk_usage(output.parent).free >= size + 64 * 1024 * 1024, "space")
    output.mkdir(mode=0o700, exist_ok=False)
    seen = set()
    for key, data in entries(source, lock):
        if key not in selected:
            continue
        path, n, digest = selected[key]
        require(len(data) == n and sha(data) == digest, "source changed")
        file = output / path
        file.parent.mkdir(parents=True, exist_ok=True)
        with file.open("xb") as target:
            target.write(data)
        require(regular(file) and sha(file.read_bytes()) == digest, "readback mismatch")
        seen.add(key)
    require(seen == selected.keys(), "incomplete output")
    return {"product": verified["product"], "checked": verified["members"],
            "selected": len(seen), "bytes": size, "course": course, "site": site,
            "profile": lessons.get(course), "seconds": round(time.monotonic() - started, 3),
            "use": "only after success; independent classroom candidate, no release"}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("archive", type=Path)
    cli.add_argument("new_directory", nargs="?", type=Path)
    mode = cli.add_mutually_exclusive_group(required=True)
    mode.add_argument("--list", action="store_true")
    mode.add_argument("--course", help="exact model/preset from --list")
    mode.add_argument("--site", choices=["root", "pages", "qa"])
    opts = cli.parse_args()
    print(json.dumps(projection(opts.archive, opts.new_directory, course=opts.course,
                                site=opts.site, listing=opts.list), ensure_ascii=False))
