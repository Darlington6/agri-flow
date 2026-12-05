"""Prints the API's production packages, pinned, from apps/api/uv.lock:
what `uv export --frozen --no-dev` gives CI, for machines without uv.
Dev tools (pytest, ruff) are left out, as in CI's audit."""

import sys
import tomllib
from pathlib import Path

lock = tomllib.loads((Path(__file__).parent.parent / "apps/api/uv.lock").read_text())
packages = {p["name"]: p for p in lock["package"]}
root = next(p for p in lock["package"] if "virtual" in p.get("source", {}) or "editable" in p.get("source", {}))

needed: dict[str, str] = {}
todo = [d["name"] for d in root.get("dependencies", [])]
while todo:
    name = todo.pop()
    if name in needed:
        continue
    package = packages[name]
    needed[name] = package["version"]
    todo += [d["name"] for d in package.get("dependencies", [])]
    for extra in (d.get("extra", []) for d in root.get("dependencies", []) if d["name"] == name):
        for e in extra:
            todo += [d["name"] for d in package.get("optional-dependencies", {}).get(e, [])]

sys.stdout.write("".join(f"{n}=={v}\n" for n, v in sorted(needed.items())))
