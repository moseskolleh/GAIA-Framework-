#!/usr/bin/env python3
"""Build GAIA_Assessment_Tool.xlsx from data/, two documents and gaia/workbook/.

    python3 build_workbook.py               write the workbook
    python3 build_workbook.py --out PATH    write it somewhere else
    python3 build_workbook.py --check       compare with the committed file, write nothing

The workbook is a build artifact and is never edited by hand. The sheets live in
gaia/workbook/, the numbers in data/. The limitations, the sources and the history
come from FRAMEWORK.md and CHANGELOG.md. The same input gives the same bytes.
"""

import argparse
import io
import os
import sys

from gaia import tables, validate

OUT = os.path.join(tables.ROOT, "GAIA_Assessment_Tool.xlsx")


def build():
    validate.load("build_workbook.py")
    from gaia import workbook           # after the check: the sheets read the tables on import
    return workbook.build()


def stale(path, data):
    """What differs between the file at `path` and a fresh build, in sentences."""
    try:
        with open(path, "rb") as f:
            old = f.read()
    except FileNotFoundError:
        return ["the file is missing"]
    if old == data:
        return []
    # Another version of zlib packs the same contents into other bytes.
    sys.path.insert(0, os.path.join(tables.ROOT, "tools"))
    import workbook_diff
    try:
        return workbook_diff.differences(io.BytesIO(old), io.BytesIO(data))
    except Exception as err:            # not a workbook at all, or a damaged one
        return ["it cannot be read as a workbook: %s: %s" % (type(err).__name__, err)]


def main():
    args = argparse.ArgumentParser(description="Build GAIA_Assessment_Tool.xlsx from data/ and gaia/workbook/.")
    args.add_argument("--out", default=OUT, help="where to write the workbook")
    args.add_argument("--check", action="store_true", help="compare instead of writing")
    args = args.parse_args()
    data = build()
    name = os.path.basename(args.out)
    if args.check:
        found = stale(args.out, data)
        print("%s is %s" % (name, "OUT OF DATE: run python3 build_workbook.py" if found else "up to date"))
        for line in found[:10]:
            print("  " + line)
        if len(found) > 10:
            print("  ... and %d more differences" % (len(found) - 10))
        return 1 if found else 0
    with open(args.out, "wb") as f:
        f.write(data)
    print("Wrote %s (%.0f KB)" % (args.out, len(data) / 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
