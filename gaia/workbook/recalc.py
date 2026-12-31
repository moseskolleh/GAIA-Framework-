"""Work out every formula of the workbook in Python.

The build stores the results next to the formulas, so a preview, a script or a
viewer that does not calculate shows numbers. The tests use the same class to
change inputs and read the results.

The `formulas` package does the arithmetic. Its own ExcelModel needs about five
milliseconds per cell, too slow for thousands of cells and many test cases. Here
every formula is reduced to its pattern: the references become placeholders, a
pattern is compiled once, and rows that share it share the compiled code. The
calls of a compiled formula are then made one after the other, without the
scheduler that the package would start for each cell.
tests/test_workbook.py compares the results with ExcelModel and LibreOffice.
"""

import datetime
import decimal
import re

from openpyxl.utils import column_index_from_string, get_column_letter

try:
    import formulas
    import numpy as np
    import schedula
    from formulas.functions import wrap_ufunc
    from formulas.functions.operators import OPERATORS
    from formulas.tokens.operand import Error, XlError
except ImportError:
    raise SystemExit(
        "The workbook build needs the Python package 'formulas' to store the "
        "computed values. Install it with: pip install -r requirements-dev.txt") from None

EMPTY = schedula.EMPTY
ERROR = Error.errors

# A quoted text, the place of a cell, a function name or a reference with an
# optional sheet. Texts and function names are skipped, so "A1" inside a text and
# LOG10( stay what they are.
TOKEN = re.compile(
    r'"(?:[^"]|"")*"'
    r"|(?P<place>ROW|COLUMN)\((?:(?:'(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_]*)!)?(?P<of>\$?[A-Z]{1,3}\$?[0-9]+|#REF!)?\)"
    r"|[A-Za-z_][A-Za-z0-9_.]*\("
    r"|(?:(?P<sheet>'(?:[^']|'')+'|[A-Za-z_][A-Za-z0-9_]*)!)?"
    r"(?P<first>\$?[A-Z]{1,3}\$?[0-9]+)(?::(?P<last>\$?[A-Z]{1,3}\$?[0-9]+))?(?![A-Za-z0-9_(])")
EPOCH = datetime.date(1899, 12, 30)


class CellError(str):
    """An error value such as #N/A. No formula of the workbook may give one."""


def corner(text):
    m = re.fullmatch(r"\$?([A-Z]+)\$?([0-9]+)", text)
    return int(m.group(2)), column_index_from_string(m.group(1))


def serial(value):
    """A date as the number a spreadsheet stores for it."""
    if isinstance(value, datetime.datetime):
        value = value.date()
    return (value - EPOCH).days if isinstance(value, datetime.date) else value


def index(block, row, column=None):
    """INDEX as spreadsheets define it for a cell that is blank.

    The version in the package turns a blank cell into 0 when it is handed plain
    arrays, so INDEX(...)="" would be FALSE here and TRUE in Excel."""
    number = [None if x is None else np.asarray(x, object).ravel()[0] for x in (row, column)]
    for x in number:
        if isinstance(x, XlError):
            return np.array([[x]], object)
    out = np.empty((1, 1), object)
    try:
        r, c = int(number[0]), 1 if number[1] is None else int(number[1])
        out[0, 0] = block[r - 1, c - 1] if r > 0 and c > 0 else ERROR["#VALUE!"]
    except (IndexError, TypeError, ValueError):
        out[0, 0] = ERROR["#REF!"]
    return out


def rounded(way):
    """ROUND and ROUNDDOWN as spreadsheets do them, on 15 significant figures.

    0.1035 is stored a little below that number. The package rounds what is
    stored and gives 0.103 for three places, Excel and LibreOffice give 0.104."""
    def one(number, places):
        with decimal.localcontext(prec=400):
            step = decimal.Decimal(1).scaleb(-int(places))
            return decimal.Decimal("%.15g" % float(number)).quantize(step, way)
    return one


def fixed(number, places=2):
    """FIXED: the rounded number as text with thousands separators."""
    out = rounded(decimal.ROUND_HALF_UP)(number, places)
    return "{:,.{}f}".format(abs(out) if out == 0 else out, max(0, int(places)))


def words(value):
    """A value joined to a text with &: 15 significant figures, no trace of 0.1 + 0.2."""
    if value is EMPTY:
        return ""
    if isinstance(value, bool):
        return str(value).upper()
    if isinstance(value, (int, float)):
        short = "%.15g" % value
        return format(decimal.Decimal(short), "f") if "e-0" in short else short.upper()
    return str(value)


def number_of(function):
    return lambda *args: float(function(*args))


# What the package does not do as spreadsheets do it.
OWN = {
    "INDEX": index,
    "FIXED": wrap_ufunc(fixed, input_parser=lambda *a: [0.0 if x is EMPTY else float(x) for x in a], args_parser=lambda *a: a),
    "ROUND": wrap_ufunc(number_of(rounded(decimal.ROUND_HALF_UP))),
    "ROUNDDOWN": wrap_ufunc(number_of(rounded(decimal.ROUND_DOWN))),
    # Every run of spaces becomes one, not only those at the ends.
    "TRIM": wrap_ufunc(lambda x: re.sub(" +", " ", words(x)).strip(" "), input_parser=lambda *a: a, args_parser=lambda *a: a),
}
JOIN = wrap_ufunc(lambda x, y: words(x) + words(y), input_parser=lambda *a: a, args_parser=lambda *a: a)


def plain(value):
    """A result of the `formulas` package as a plain Python value."""
    if isinstance(value, np.ndarray):
        value = value.ravel()[0]
    if isinstance(value, XlError):
        return CellError(str(value))
    if value is EMPTY or value is None:
        return 0                        # what a formula shows for a blank cell
    if isinstance(value, np.generic):
        value = value.item()
    if isinstance(value, float) and value != value:
        return CellError("#NUM!")
    return value


def direct(function):
    """A compiled formula as a plain function: its calls in the order they need."""
    known = {name: d["value"] for name, d in function.dsp.default_values.items()}
    names, last = list(function.inputs), function.outputs[0]
    ready, waiting, calls = set(known) | set(names), list(function.dsp.function_nodes.values()), []
    while waiting:
        now = [n for n in waiting if ready.issuperset(n["inputs"])]
        if not now:
            raise ValueError("a formula cannot be put in order: %s" % function.name)
        calls += [(n["function"], n["inputs"], n["outputs"][0]) for n in now]
        ready.update(n["outputs"][0] for n in now)
        waiting = [n for n in waiting if n not in now]

    def call(*args):
        values = dict(known)
        values.update(zip(names, args))
        for run, inputs, out in calls:
            values[out] = run(*[values[i] for i in inputs])
        return values[last]
    return call


class Recalc:
    """The cells of a workbook, ready to be worked out again and again."""

    def __init__(self, workbook):
        self.constants, self.formulas = {}, {}
        self.sheets = [ws.title for ws in workbook.worksheets]
        for ws in workbook.worksheets:
            for row in ws.iter_rows():
                for cell in row:
                    if cell.value is None:
                        continue
                    key = (ws.title, cell.row, cell.column)
                    if cell.data_type == "f":
                        self.formulas[key] = cell.value
                    else:
                        self.constants[key] = CellError(cell.value) if cell.data_type == "e" else serial(cell.value)
        self.parser = formulas.Parser()
        self.compiled = {}              # pattern -> (function, order of its inputs)
        self.parsed = {}                # cell -> (function, references)
        self.memo = {}                  # (function, names of its arguments) -> result
        self.blocks = {}                # content of a range -> its name

    # ------------------------------------------------------------ formulas
    def parse(self, key):
        if key not in self.parsed:
            sheet, refs = key[0], []

            def placeholder(m):
                if m.group("place"):
                    # ROW and COLUMN ask where a cell stands, not what it holds.
                    if m.group("of") == "#REF!":
                        return "#REF!"
                    at = corner(m.group("of")) if m.group("of") else key[1:]
                    refs.append((None, at[0 if m.group("place") == "ROW" else 1]))
                    return "_R%d" % (len(refs) - 1)
                if not m.group("first"):
                    return m.group(0)
                name = m.group("sheet")
                name = sheet if name is None else name.strip("'").replace("''", "'")
                a = corner(m.group("first"))
                b = corner(m.group("last")) if m.group("last") else a
                ref = (name,) + a + b
                if name not in self.sheets:
                    raise ValueError("%s!%s%d points to a sheet that does not exist: %s"
                                     % (sheet, get_column_letter(key[2]), key[1], self.formulas[key]))
                if ref not in refs:
                    refs.append(ref)
                return "_R%d" % refs.index(ref)

            pattern = TOKEN.sub(placeholder, self.formulas[key])
            if pattern not in self.compiled:
                library = formulas.get_functions()
                theirs, join = {name: library[name] for name in OWN}, OPERATORS["&"]
                library.update(OWN)
                OPERATORS["&"] = JOIN
                try:
                    function = self.parser.ast(pattern)[1].compile()
                finally:
                    library.update(theirs)
                    OPERATORS["&"] = join
                self.compiled[pattern] = (direct(function), [int(n[2:]) for n in function.inputs])
            function, order = self.compiled[pattern]
            self.parsed[key] = (function, [refs[i] for i in order])
        return self.parsed[key]

    # ------------------------------------------------------------- results
    def run(self, changes=None):
        """The workbook after `changes`, a dictionary {(sheet, "C7"): value}.

        None empties a cell. Nothing is worked out until it is asked for."""
        return Result(self, changes or {})


class Result:
    def __init__(self, model, changes):
        self.model = model
        self.constants, self.formulas = model.constants, model.formulas
        self.touched = set()
        if changes:
            self.constants, self.formulas = dict(model.constants), dict(model.formulas)
            for (sheet, ref), value in changes.items():
                key = (sheet,) + corner(ref)
                self.formulas.pop(key, None)
                self.constants.pop(key, None)
                if value is not None:
                    self.constants[key] = serial(value)
                self.touched.add(key)
        self.done = {}
        self.arrays = {}

    def __getitem__(self, address):
        """The value of one cell: result["Assessment", "D40"]. None when blank."""
        sheet, ref = address
        return self.value((sheet,) + corner(ref))

    def value(self, key):
        if key in self.done:
            return self.done[key]
        if key not in self.formulas:
            return self.constants.get(key)
        self.done[key] = CellError("#REF!")     # a circular reference reads this
        function, refs = self.model.parse(key)
        names, args = [], []
        for ref in refs:
            name, arg = self.argument(ref)
            names.append(name)
            args.append(arg)
        memo = id(function), tuple(names)
        if memo not in self.model.memo:
            self.model.memo[memo] = plain(function(*args))
        out = self.done[key] = self.model.memo[memo]
        return out

    def content(self, key):
        """What a formula reads in a cell: blank and error values as its functions know them."""
        value = self.value(key)
        return EMPTY if value is None else ERROR[value] if isinstance(value, CellError) else value

    def argument(self, ref):
        """(a hashable name of the content, the array)."""
        if ref[0] is None:                      # the number of a row or a column
            return ("int", ref[1]), np.array([[ref[1]]], object)
        sheet, r1, c1, r2, c2 = ref
        if r1 == r2 and c1 == c2:
            value = self.content((sheet, r1, c1))
            cell = np.empty((1, 1), object)
            cell[0, 0] = value
            return ("empty" if value is EMPTY else (type(value).__name__, value)), cell
        if ref in self.arrays:
            return self.arrays[ref]
        block = np.empty((r2 - r1 + 1, c2 - c1 + 1), object)
        fixed, cells = True, []
        for r in range(r1, r2 + 1):
            for c in range(c1, c2 + 1):
                key = (sheet, r, c)
                value = block[r - r1, c - c1] = self.content(key)
                cells.append(None if value is EMPTY else (type(value).__name__, value))
                fixed = fixed and key not in self.formulas and key not in self.touched
        # Only a block nobody can have changed may be recognised by its address.
        # Every other one is known by its shape and all it holds.
        name = ref if fixed else self.model.blocks.setdefault((r2 - r1, tuple(cells)), ("block", len(self.model.blocks)))
        self.arrays[ref] = (name, block)
        return self.arrays[ref]

    def everything(self):
        """{(sheet, row, column): value} for every formula cell."""
        return {key: self.value(key) for key in self.formulas}
