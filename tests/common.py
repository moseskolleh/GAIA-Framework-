"""Shared plumbing for the test files: checks, tolerances, the Node bridge."""

import contextlib
import csv
import io
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

DATA = os.path.join(ROOT, "data")
VECTORS = os.path.join(HERE, "vectors", "engine-v2.json")
WORKBOOK = os.path.join(ROOT, "GAIA_Assessment_Tool.xlsx")
PAGE = os.path.join(ROOT, "index.html")


NAN, INF = float("nan"), float("inf")

# What no engine may answer: (field of a use case, values without a meaning).
IMPOSSIBLE = (
    ("tokens_in", (-1, NAN, INF, -INF, None)), ("tokens_out", (-5, NAN, INF, -INF, None)),
    ("requests", (-10, NAN, INF, -INF, None)), ("cache", (-0.1, 1.5, NAN, INF)),
    ("adder", (-0.25, NAN, INF)), ("market_ci", (-50, NAN, INF)),
)
# (functional unit, the amounts that are given, the one that spoils it).
IMPOSSIBLE_UNITS = (
    ("million_output_tokens", {}, "tokens_out"), ("million_output_tokens", {"tokens_out": 0}, "tokens_out"),
    ("million_output_tokens", {"tokens_out": -1}, "tokens_out"),
    ("user_month", {"requests": 10}, "users"), ("user_month", {"requests": 10, "users": 0}, "users"),
    ("user_month", {"requests": 10, "users": NAN}, "users"), ("user_month", {"users": 5}, "requests"),
    ("outcome", {}, "requests_per_outcome"), ("outcome", {"requests_per_outcome": 0}, "requests_per_outcome"),
    ("outcome", {"requests_per_outcome": INF}, "requests_per_outcome"),
    ("per_kilometre", {"tokens_out": 1, "requests": 1, "users": 1}, "per_kilometre"),
)


class Checks:
    """Counts checks and keeps every failure, so one run reports all of them."""

    def __init__(self):
        self.count = 0
        self.failures = []

    def __call__(self, name, ok, detail=""):
        self.count += 1
        if not ok:
            self.failures.append(name + (": " + detail if detail else ""))

    def close(self, name, want, got, tol):
        self(name, close(want, got, tol), "expected %r, got %r" % (want, got))

    def raises(self, name, errors, call, *args, **kwargs):
        """`call` has to raise one of `errors`. An answer is the failure."""
        try:
            got = call(*args, **kwargs)
        except errors:
            self(name, True)
        except Exception as other:
            self(name, False, "raised %s: %s" % (type(other).__name__, other))
        else:
            self(name, False, "it was accepted and gave %.160r" % (got,))

    def at_least(self, number):
        """A loop that stopped running would otherwise pass by checking nothing."""
        done = self.count
        self("at least %d checks are made" % number, done >= number, "only %d were" % done)

    def report(self, title):
        print("%s: %d checks, %d failures" % (title, self.count, len(self.failures)))
        for f in self.failures[:60]:
            print("  FAIL " + f)
        if len(self.failures) > 60:
            print("  ... and %d more" % (len(self.failures) - 60))
        return 1 if self.failures else 0


def close(a, b, tol):
    """Equal within a relative tolerance.

    There is no absolute allowance worth the name. With one, a result of a
    millionth of a kilogram would pass against zero, and a lookup that returns
    nothing would go unnoticed."""
    if a is None or b is None:
        return a is b
    if isinstance(a, str) or isinstance(b, str):
        return a == b
    if not (math.isfinite(a) and math.isfinite(b)):
        return False
    return abs(a - b) <= tol * max(1e-12, abs(a), abs(b))


def node(constants, calls):
    """Run a list of engine calls in web/js/engine.js and return the results.

    JSON has no NaN and no Infinity. {"number": "NaN"} in a call stands for one."""
    res = subprocess.run(["node", os.path.join(HERE, "run_engine.js")],
                         input=json.dumps({"constants": constants, "calls": calls}),
                         capture_output=True, text=True, timeout=120)
    if res.returncode != 0:
        raise SystemExit("node failed:\n" + res.stderr[:4000])
    return json.loads(res.stdout)


def csv_rows(name, folder=DATA):
    """The rows of data/<name>.csv as plain text.

    Read without gaia/tables.py on purpose: a test that used the loader of the
    builders could not see a mistake in it."""
    with open(os.path.join(folder, name + ".csv"), newline="", encoding="utf-8-sig") as f:
        return [r for r in csv.DictReader(f) if any((v or "").strip() for v in r.values())]


def read_text(*path):
    with open(os.path.join(ROOT, *path), encoding="utf-8") as f:
        return f.read()


def run(command, cwd=ROOT, timeout=300):
    """(exit code, everything it printed) of a command."""
    res = subprocess.run(command, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    return res.returncode, (res.stdout + res.stderr).strip()


def not_ours(folder, names):
    """The names that do not belong to the project: caches, installed packages,
    hidden folders, and a virtual environment by whatever name."""
    return {n for n in names if n in ("node_modules", "__pycache__", "test-results")
            or n.startswith(".") and n != ".github" and os.path.isdir(os.path.join(folder, n))
            or os.path.exists(os.path.join(folder, n, "pyvenv.cfg"))}


def walk(top=ROOT):
    """os.walk through the folders of the project, always in the same order."""
    for folder, folders, files in os.walk(top):
        folders[:] = sorted(set(folders) - not_ours(folder, folders))
        yield folder, folders, sorted(files)


@contextlib.contextmanager
def project_copy():
    """A copy of the repository without its artifacts, gone again afterwards.

    Tests that break a table or a source work here, never in the repository."""
    built = {"legacy", os.path.basename(PAGE), os.path.basename(WORKBOOK)}
    leave = lambda at, names: not_ours(at, names) | (built if at == ROOT else set())
    with tempfile.TemporaryDirectory(prefix="gaia-test-") as folder:
        shutil.copytree(ROOT, folder, ignore=leave, dirs_exist_ok=True)
        yield folder


# ---------------------------------------- breaking a copy of the tables in data/
class Copy:
    """data/ in a folder of its own, with gaia/tables.py looking at it."""

    def __init__(self, folder):
        from gaia import tables
        self.folder = folder
        shutil.copytree(DATA, folder, dirs_exist_ok=True)
        tables.DATA = folder

    def path(self, table):
        return os.path.join(self.folder, table + ".csv")

    def restore(self, table):
        shutil.copy(os.path.join(DATA, table + ".csv"), self.path(table))

    def edit(self, table, change):
        edit_file(self.path(table), change)


def edit_file(path, change):
    """Apply change(head, rows) to a CSV file. Both are lists of plain cells."""
    with open(path, newline="", encoding="utf-8-sig") as f:
        head, *rows = csv.reader(f)
    before = repr((head, rows))
    rows = change(head, rows) or rows
    if repr((head, rows)) == before:
        raise AssertionError("the case changes nothing in %s" % path)
    with open(path, "w", newline="", encoding="utf-8") as f:
        csv.writer(f, lineterminator="\n").writerows([head] + rows)


def find(rows, key):
    """The row whose first or second cell is `key`: a name, or an id."""
    hits = [r for r in rows if key in r[:2]]
    if len(hits) != 1:
        raise AssertionError("%d rows for %r" % (len(hits), key))
    return hits[0]


def cells(key, **new):
    def change(head, rows):
        row = find(rows, key)
        for column, value in new.items():
            row[head.index(column)] = value
    return change


def drop(key):
    return lambda head, rows: [r for r in rows if r is not find(rows, key)]


def again(key):
    return lambda head, rows: rows + [list(find(rows, key))]


def verdict():
    """[message] that the builders print about the copy as it stands. Empty when they are content.

    Both builders start with validate.load. Whatever it lets through, apart from
    its own way to stop, would be a traceback for the person at the keyboard."""
    from gaia import validate
    try:
        with contextlib.redirect_stderr(io.StringIO()):
            validate.load("test")
    except SystemExit as stop:
        head, *found = str(stop).split("\n  - ")
        return found or [head]
    except Exception as err:
        return ["TRACEBACK %s: %s" % (type(err).__name__, err)]
    return []


def named(found, *words):
    """One of the messages holds all of the words, and none of them is a traceback."""
    return any(all(w in m for w in words) for m in found) and not any("TRACEBACK" in m for m in found)
