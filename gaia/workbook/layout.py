"""Cells, colours, limits and print settings: how every sheet is written.

One Page object per sheet. The sheet modules say what a cell holds and what kind
of cell it is, and never touch a font, a border or a print setting themselves.
"""

import math
import re
from copy import copy

from openpyxl.formatting.rule import Rule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Protection, Side
from openpyxl.styles.differential import DifferentialStyle
from openpyxl.styles.numbers import NumberFormat
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.hyperlink import Hyperlink
from openpyxl.worksheet.pagebreak import Break

from .. import tables

INK, SOFT, GREEN, LINE, FIELD = "141B17", "48544D", "0E6B48", "D2D4CA", "858C83"
INPUT, OPTIONAL, RESULT, NOTE, HEAD, PAPER = "FFF6D6", "FFFCF0", "E9F2EC", "F4F4EF", "D7E8DF", "FFFFFF"
BAD, BAD_FILL, WARN, WARN_FILL = "A51F1A", "F9E8E6", "7D5F10", "F8F0D8"
# White letters on these reach a contrast of 4.5:1 or more. Same as the web page.
GRADE_FILL = {"A": "0D6B3E", "B": "437F20", "C": "8A6608", "D": "A84F0D", "E": "A51F1A"}
TAB = {"work": GREEN, "reference": "3F7FC9", "about": "858C83"}

MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December")
NAME = "GAIA Framework"
VERSION_LINE = "Version %s · %s %s" % (tables.VERSION, MONTHS[int(tables.VERSION_DATE[5:7]) - 1], tables.VERSION_DATE[:4])

# A value that cannot be worked out. The same sign as on the web page.
DASH = "–"

# Below 1 the general format shows as many digits as needed, never 0.000. The
# rules in Page.digits refine it to three figures where they are supported.
NUMBER = "[>=100]#,##0;[>=1]#,##0.00;0.000######"
WHOLE = "#,##0"
CHANGE = "+0.0%;-0.0%;0.0%"
CHANCE = '[>0.995]"over 99%";[<0.005]"under 1%";0%'
MONTH = "mmm yyyy"
DATE = "yyyy-mm-dd"


def _font(**more):
    return Font(**{"name": "Calibri", "size": 11, "color": INK, **more})


def _fill(color):
    return PatternFill("solid", start_color=color, end_color=color)


# Three significant figures at any size, as in web/js/format.js: the format for
# every size that NUMBER does not already show that way. Each needs its own id.
SIZES = (("ABS({0})>=1000000000", "0.00E+00"), ("{0}=0", "0"), ("ABS({0})<0.0001", "0.00E+00"),
         ("ABS({0})<0.001", "0.000000"), ("ABS({0})<0.01", "0.00000"), ("ABS({0})<0.1", "0.0000"),
         ("ABS({0})<1", "0.000"), ("AND(ABS({0})>=10,ABS({0})<100)", "0.0"))
CODES = {code: i for i, code in enumerate(sorted({c for _, c in SIZES}), 300)}

_thin = Side(style="thin", color=LINE)
_field = Side(style="thin", color=FIELD)
BOX = Border(left=_thin, right=_thin, top=_thin, bottom=_thin)
FIELD_BOX = Border(left=_field, right=_field, top=_field, bottom=_field)


def _align(h=None, v="center", wrap=True, indent=0):
    return Alignment(horizontal=h, vertical=v, wrap_text=wrap, indent=indent)


# Boxed cells keep a little distance from their border, so a number never touches
# the unit beside it.
_left, _right, _top, _top_right = (_align("left", indent=1), _align("right", indent=1),
                                   _align("left", "top", indent=1), _align("right", "top", indent=1))

# kind: (font, fill, border, alignment, unlocked)
KINDS = {
    "title": (_font(size=18, bold=True, color=GREEN), None, None, _align(wrap=False), False),
    "sub": (_font(size=10, color=SOFT), None, None, _align(wrap=False), False),
    "text": (_font(), None, None, _align("left", "top"), False),
    "strong": (_font(bold=True), None, None, _align("left"), False),
    "section": (_font(size=12, bold=True, color="FFFFFF"), _fill(GREEN), None, _align("left", wrap=False, indent=1), False),
    "head": (_font(bold=True), _fill(HEAD), BOX, _left, False),
    "head_num": (_font(bold=True), _fill(HEAD), BOX, _right, False),
    "head_mid": (_font(bold=True), _fill(HEAD), BOX, _align("center"), False),
    "label": (_font(), None, BOX, _left, False),
    "label_strong": (_font(bold=True), None, BOX, _left, False),
    "label_in": (_font(), None, BOX, _align("left", indent=3), False),
    "note": (_font(size=10, color=SOFT), _fill(NOTE), BOX, _left, False),
    "plain_note": (_font(size=10, color=SOFT), None, None, _align("left", "top"), False),
    "data": (_font(size=10), None, BOX, _top, False),
    "data_name": (_font(size=10, bold=True), None, BOX, _top, False),
    "data_num": (_font(size=10), None, BOX, _top_right, False),
    "input": (_font(), _fill(INPUT), FIELD_BOX, _left, True),
    "input_num": (_font(), _fill(INPUT), FIELD_BOX, _right, True),
    "optional": (_font(), _fill(OPTIONAL), FIELD_BOX, _left, True),
    "optional_num": (_font(), _fill(OPTIONAL), FIELD_BOX, _right, True),
    "result": (_font(), _fill(RESULT), BOX, _right, False),
    "result_strong": (_font(bold=True), _fill(RESULT), BOX, _right, False),
    "result_text": (_font(), _fill(RESULT), BOX, _left, False),
    "headline": (_font(size=13, bold=True), _fill(RESULT), BOX, _left, False),
    "grade": (_font(size=12, bold=True), _fill(RESULT), BOX, _align("center"), False),
    "grade_big": (_font(size=26, bold=True), _fill(RESULT), BOX, _align("center"), False),
    "status": (_font(bold=True, color=GREEN), _fill(RESULT), BOX, _left, False),
    "working": (_font(size=9, color=SOFT), _fill(NOTE), BOX, _align("right", wrap=False), False),
    "example": (_font(size=10, italic=True, color=SOFT), _fill(NOTE), BOX, _left, False),
    "example_num": (_font(size=10, italic=True, color=SOFT), _fill(NOTE), BOX, _right, False),
    "link": (_font(color=GREEN, underline="single"), None, None, _align("left", wrap=False), False),
}


def quoted(sheet):
    return sheet if re.fullmatch(r"[A-Za-z_]+", sheet) else "'%s'" % sheet


def lines_needed(text, width, size=11):
    """How many lines a text takes in a column of `width` characters."""
    per_line = max(4.0, (width - 1.5) * 1.08 * 11 / size - 1)
    return sum(max(1, math.ceil(len(part) / per_line)) for part in str(text).split("\n"))


class Page:
    """One sheet while it is being written."""

    def __init__(self, book, name, widths, group):
        self.ws = book.create_sheet(name)
        self.name = name
        self.ws.sheet_properties.tabColor = TAB[group]
        self.ws.sheet_view.showGridLines = False
        for i, width in enumerate(widths, 1):
            self.ws.column_dimensions[get_column_letter(i)].width = width
        self.widths = widths
        self.styles = {}
        self.lists = {}
        self.limits = {}

    # ----------------------------------------------------------- content
    def put(self, ref, value, kind="text", fmt=None):
        cell = self.ws[ref]
        self.style(cell, kind, fmt)
        if value is not None:
            cell.value = value
            if isinstance(value, str) and value.startswith("=") is False:
                cell.data_type = "s"
        return cell

    def style(self, cell, kind, fmt=None):
        if (kind, fmt) not in self.styles:
            font, fill, border, alignment, unlocked = KINDS[kind]
            cell.font, cell.alignment = font, alignment
            if fill:
                cell.fill = fill
            if border:
                cell.border = border
            cell.protection = Protection(locked=not unlocked)
            if fmt:
                cell.number_format = fmt
            self.styles[kind, fmt] = copy(cell._style)
        else:
            cell._style = copy(self.styles[kind, fmt])

    def row(self, r, values, kinds, start=1, fmts=None):
        """A row of cells. `kinds` is one kind or a list with one per cell."""
        for i, value in enumerate(values):
            kind = kinds if isinstance(kinds, str) else kinds[i]
            self.put("%s%d" % (get_column_letter(start + i), r), value, kind, fmts[i] if fmts else None)

    def merged(self, first, last, value, kind="text", fmt=None):
        """One value across several cells. Every cell gets the style, so the
        border is closed and an unlocked block is unlocked as a whole."""
        for line in self.ws["%s:%s" % (first, last)]:
            for cell in line:
                self.style(cell, kind, fmt)
        if first != last:           # Excel does not know a merged area of one cell
            self.ws.merge_cells("%s:%s" % (first, last))
        if value is not None:
            self.ws[first].value = value

    def link(self, ref, text, sheet=None, cell="A1", url=None, kind="link"):
        c = self.put(ref, text, kind)
        if url:
            c.hyperlink = url
        else:
            c.hyperlink = Hyperlink(ref=ref, location="%s!%s" % (quoted(sheet), cell), display=text)
        if kind != "link":
            c.font = _font(size=c.font.size, color=GREEN, underline="single")
        return c

    def height(self, r, points):
        self.ws.row_dimensions[r].height = points

    def fit(self, r, texts, least=15, most=409, size=11):
        """The height a row needs for its texts: [(text, width of its cell)]."""
        need = max([lines_needed(t, w, size) for t, w in texts if t] or [1])
        self.height(r, min(most, max(least, need * (size * 1.36) + 3)))

    def heading(self, text, note="", last="F", back=True, height=30):
        """Title in row 1, version and links in row 2, one note in row 3."""
        self.put("A1", text, "title")
        self.height(1, 28)
        self.put("A2", VERSION_LINE, "sub")
        if back:
            self.link("B2", "Back to Start Here", "Start Here")
        if note:
            self.merged("A3", last + "3", note, "plain_note")
            self.height(3, height)

    # -------------------------------------------------- limits and lists
    def choose(self, ref, source, problem, title="Choose from the list", prompt=None):
        """A list that refuses anything else. `source` is a range or a tuple."""
        formula = '"%s"' % ",".join(source) if isinstance(source, tuple) else source
        key = (formula, problem, title, prompt)
        if key not in self.lists:
            rule = DataValidation(type="list", formula1=formula, allow_blank=True)
            self._rule(rule, problem, title, prompt)
            self.lists[key] = rule
        self.lists[key].add(ref)

    def limit(self, ref, low, high, problem, title="Check this number", prompt=None, kind="decimal"):
        """A number between two limits. high=None leaves the top open."""
        key = (low, high, problem, title, prompt, kind)
        if key not in self.limits:
            rule = DataValidation(type=kind, allow_blank=True, formula1=literal(low),
                                  operator="between" if high is not None else "greaterThanOrEqual",
                                  formula2=None if high is None else literal(high))
            self._rule(rule, problem, title, prompt)
            self.limits[key] = rule
        self.limits[key].add(ref)

    def _rule(self, rule, problem, title, prompt):
        rule.showErrorMessage, rule.errorStyle = True, "stop"
        rule.errorTitle, rule.error = title[:32], problem
        if prompt:
            rule.showInputMessage, rule.promptTitle, rule.prompt = True, title[:32], prompt
        for text in (problem, prompt or ""):
            if len(text) > 255:
                raise ValueError("a validation message is longer than Excel allows: " + text)
        self.ws.add_data_validation(rule)

    # ------------------------------------------------- conditional looks
    def digits(self, area):
        """Three significant figures at any size."""
        first = area.split()[0].split(":")[0]
        for test, code in SIZES:
            self._when(area, "IF(ISNUMBER({0}),%s,FALSE)".format(first) % test.format(first),
                       DifferentialStyle(numFmt=NumberFormat(numFmtId=CODES[code], formatCode=code)), stop=True)

    def grades(self, area):
        """The letter carries the meaning. The colour repeats it."""
        first = area.split()[0].split(":")[0]
        for letter, color in GRADE_FILL.items():
            self._when(area, '%s="%s"' % (first, letter), DifferentialStyle(
                font=Font(color="FFFFFF", bold=True), fill=PatternFill(bgColor=color)))

    def alert(self, area, test, warn=False):
        """Red (or amber) words on a pale fill while `test` holds."""
        self._when(area, test, DifferentialStyle(
            font=Font(color=WARN if warn else BAD, bold=not warn),
            fill=PatternFill(bgColor=WARN_FILL if warn else BAD_FILL)))

    def faded(self, area, test):
        """Grey italics for an example row while `test` holds."""
        self._when(area, test, DifferentialStyle(font=Font(color=SOFT, italic=True), fill=PatternFill(bgColor=NOTE)))

    def _when(self, area, test, look, stop=False):
        self.ws.conditional_formatting.add(area, Rule(type="expression", dxf=look, formula=[test], stopIfTrue=stop))

    # ------------------------------------------------- print and protect
    def finish(self, area=None, landscape=False, titles=None, columns=None, freeze=None,
               table=None, wide=1, tall=0, breaks=(), header=None):
        """`header` is the title at the top of every printed page. A sheet that is
        two pages wide needs it, because column A repeats and would cut the title."""
        ws = self.ws
        ws.page_setup.paperSize = ws.PAPERSIZE_A4
        ws.page_setup.orientation = "landscape" if landscape else "portrait"
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = wide, tall
        ws.page_margins.left = ws.page_margins.right = 0.5
        ws.page_margins.top, ws.page_margins.bottom = 0.6, 0.7
        ws.print_options.horizontalCentered = True
        ws.oddFooter.left.text = "%s · %s" % (NAME, VERSION_LINE)
        ws.oddFooter.center.text = "&A"
        ws.oddFooter.right.text = "Page &P of &N"
        for part in (ws.oddFooter.left, ws.oddFooter.center, ws.oddFooter.right):
            part.size = 9
        if header:
            ws.oddHeader.left.text, ws.oddHeader.left.size = header, 12
            ws.page_margins.top, ws.page_margins.header = 0.8, 0.4
        if area:
            ws.print_area = area
        if titles:
            ws.print_title_rows = titles
        if columns:
            ws.print_title_cols = columns
        if freeze:
            ws.freeze_panes = freeze
        if table:
            ws.auto_filter.ref = table
        for r in breaks:
            ws.row_breaks.append(Break(id=r))
        # No password. Locked cells stay readable, columns can be made wider and
        # filters work. False means: this is allowed while the sheet is protected.
        # Sorting stays off: a program refuses to sort over locked cells anyway.
        ws.protection.sheet = True
        for name in ("autoFilter", "formatColumns", "formatRows", "selectLockedCells", "selectUnlockedCells"):
            setattr(ws.protection, name, False)


def literal(x):
    """A number inside a formula, never as 1e-06."""
    return "%d" % x if x == int(x) else ("%.15f" % x).rstrip("0")
