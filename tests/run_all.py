#!/usr/bin/env python3
"""Run every test file in a process of its own, with one line for each.

    python3 tests/run_all.py                all of them, the same as `make test`
    python3 tests/run_all.py docs page      only the files with one of these words

A failed file is followed by everything it printed. The browser suite in
tests/browser needs a browser and runs on its own: `make browser`.
"""

import concurrent.futures
import os
import re
import subprocess
import sys
import time

from common import HERE, ROOT

# Named here as well, so that a deleted or renamed file is a failure.
EXPECTED = ("test_docs.py", "test_engine.py", "test_page_data.py", "test_page_headings.js",
            "test_page_import.js", "test_page_logic.js", "test_page_tables.js", "test_properties.py",
            "test_validate.py", "test_workbook.py")
TIMEOUT = 300       # seconds. The slowest file should need about 60


def command(name):
    if name.endswith(".js"):
        return ["node", os.path.join(HERE, name)]
    # With --excel this one runs test_workbook.py as well, so that has no line.
    return [sys.executable, os.path.join(HERE, name)] + (["--excel"] if name == "test_engine.py" else [])


def run(name):
    """(name, exit code, seconds, output) of one file."""
    start = time.monotonic()
    try:
        res = subprocess.run(command(name), cwd=ROOT, text=True, timeout=TIMEOUT,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        code, said = res.returncode, res.stdout
    except FileNotFoundError as err:
        code, said = 1, "%s is not installed" % err.filename
    except subprocess.TimeoutExpired as err:
        so_far = err.stdout or ""           # bytes on some systems, whatever text= says
        code, said = 1, "stopped after %d seconds\n%s" % (
            TIMEOUT, so_far.decode("utf-8", "replace") if isinstance(so_far, bytes) else so_far)
    return name, code, time.monotonic() - start, said.strip()


def main():
    words = sys.argv[1:]
    there = {f for f in os.listdir(HERE) if f.startswith("test_") and f.endswith((".py", ".js"))}
    missing = sorted(set(EXPECTED) - there)
    names = sorted(f for f in there if f != "test_workbook.py" and (not words or any(w in f for w in words)))
    if not names:
        print("no test file matches " + " ".join(words))
        return 1

    start, failed = time.monotonic(), []
    with concurrent.futures.ThreadPoolExecutor(os.cpu_count()) as pool:
        for job in concurrent.futures.as_completed([pool.submit(run, name) for name in names]):
            name, code, seconds, said = job.result()
            lines = said.splitlines() or ["it printed nothing"]
            summary = next((x for x in lines if re.search(r"\d checks", x)), lines[-1])
            print("%-4s %5.1f s  %-20s %s" % ("ok" if code == 0 else "FAIL", seconds, name, summary), flush=True)
            if code:
                failed.append((name, lines))
    for name in missing:
        print("FAIL          %-20s the file is missing" % name)
    for name, lines in failed:
        print("\n---- %s\n%s" % (name, "\n".join(lines)))
    print("\n%d files in %.0f s, %d failed" % (len(names), time.monotonic() - start, len(failed) + len(missing)))
    return 1 if failed or missing else 0


if __name__ == "__main__":
    raise SystemExit(main())
