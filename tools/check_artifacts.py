#!/usr/bin/env python3
"""Fail when a committed artifact is not what the sources build.

    python3 tools/check_artifacts.py        the same as `make check`

index.html and the workbook are generated. A file that was edited by hand, or
not rebuilt after a change, gives users numbers that nobody can trace. Both are
built in a temporary folder and compared, so the working tree stays as it is.

The page has to be equal byte for byte. For the workbook the unpacked contents
decide when the bytes differ, because another version of zlib packs the same
contents into other bytes.
"""

import os
import re
import subprocess
import sys
import tempfile

import workbook_diff

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARTIFACTS = (("index.html", "build_site.py"), ("GAIA_Assessment_Tool.xlsx", "build_workbook.py"))


def read(path):
    with open(path, "rb") as f:
        return f.read()


def first_difference(old, new):
    """The place where two texts part, with a few words around it."""
    # Every change moves a checksum of the security policy in line 5, which tells nobody anything.
    plain = [re.sub(rb"'sha256-[^']+'", b"'sha256-...'", text) for text in (old, new)]
    if plain[0] != plain[1]:
        old, new = plain
    at = next((i for i, (a, b) in enumerate(zip(old, new)) if a != b), min(len(old), len(new)))
    line = old.count(b"\n", 0, at) + 1

    def around(text):
        return repr(text[max(0, at - 30):at + 50].decode("utf-8", "replace"))
    return ["line %d is %s" % (line, around(old)), "it should be %s" % around(new)]


def check(name, builder, folder):
    """[sentence] for one artifact. Empty means that it is up to date."""
    fresh = os.path.join(folder, name)
    res = subprocess.run([sys.executable, builder, "--out", fresh], cwd=ROOT, capture_output=True, text=True)
    if res.returncode or not os.path.exists(fresh):
        return ["%s failed:" % builder] + (res.stdout + res.stderr).strip().splitlines()[-20:]
    committed = os.path.join(ROOT, name)
    if not os.path.exists(committed):
        return ["the file is missing"]
    old, new = read(committed), read(fresh)
    if old == new:
        return []
    if name.endswith(".html"):
        return first_difference(old, new)
    try:
        return workbook_diff.differences(committed, fresh)
    except Exception as err:            # not a workbook at all, or a damaged one
        return ["it cannot be read as a workbook: %s: %s" % (type(err).__name__, err)]


def main():
    stale = 0
    with tempfile.TemporaryDirectory(prefix="gaia-check-") as folder:
        for name, builder in ARTIFACTS:
            found = check(name, builder, folder)
            print("%-26s %s" % (name, "differs from a fresh build:" if found else "is up to date"))
            if found:
                stale += 1
                workbook_diff.show(found)
                if os.environ.get("GITHUB_ACTIONS"):
                    print("::error file=%s::%s is not what the sources build. Run make build and commit it." % (name, name))
    if stale:
        print("\nRun `make build` and commit the result. Both files are generated and never edited by hand.")
    return 1 if stale else 0


if __name__ == "__main__":
    raise SystemExit(main())
