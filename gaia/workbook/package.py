"""From the sheets in memory to the bytes of the file.

The file holds the computed value of every formula, and the same input gives the
same bytes: fixed dates, fixed order, no trace of the machine that built it.
"""

import datetime
import io
import re
import zipfile
from xml.sax.saxutils import escape

from openpyxl.utils import get_column_letter
from openpyxl.writer.excel import ExcelWriter

from .. import tables
from .recalc import CellError, Recalc

FORMULA = re.compile(r'<c r="([A-Z]+[0-9]+)"([^>]*)><f>(.*?)</f><v ?(?:/>|></v>)</c>', re.S)
MOMENT = (1980, 1, 1, 0, 0, 0)          # the earliest date a zip file can hold


def stored(value):
    """(type attribute, text) of a computed value, as the file format wants it."""
    if isinstance(value, CellError):
        return ' t="e"', str(value)
    if isinstance(value, bool):
        return ' t="b"', "1" if value else "0"
    if isinstance(value, (int, float)):
        # 12 figures: enough for every reader, the same on every machine.
        return "", "%.12g" % value
    return ' t="str"', escape(str(value))


def with_values(xml, values, sheet):
    """The XML of a sheet with a value behind every formula."""
    def one(m):
        kind, text = stored(values[m.group(1)])
        rest = re.sub(r' t="[a-z]+"', "", m.group(2))
        return '<c r="%s"%s%s><f>%s</f><v>%s</v></c>' % (m.group(1), rest, kind, m.group(3), text)

    out, count = FORMULA.subn(one, xml)
    if count != len(values) or count != out.count("<f>"):
        raise SystemExit("build_workbook.py: %d of %d formulas on sheet %s got a value" % (count, len(values), sheet))
    return out


def to_bytes(book, values=None):
    """The finished .xlsx file. `values` are worked out here when not given."""
    if values is None:
        values = Recalc(book).run().everything()
    by_sheet = {ws.title: {} for ws in book.worksheets}
    for (sheet, r, c), value in values.items():
        by_sheet[sheet]["%s%d" % (get_column_letter(c), r)] = value

    day = datetime.datetime.strptime(tables.VERSION_DATE, "%Y-%m-%d")
    book.properties.creator = "GAIA Framework"
    book.properties.title = "GAIA Framework: assessment tool, version %s" % tables.VERSION
    book.properties.created = book.properties.modified = day
    book.calculation.fullCalcOnLoad = True
    raw = io.BytesIO()
    # Not book.save(): that would write the present time into the file.
    ExcelWriter(book, zipfile.ZipFile(raw, "w", zipfile.ZIP_DEFLATED)).save()

    names = {"xl/worksheets/sheet%d.xml" % i: ws.title for i, ws in enumerate(book.worksheets, 1)}
    out = io.BytesIO()
    with zipfile.ZipFile(raw) as src, zipfile.ZipFile(out, "w") as dst:
        for info in src.infolist():
            data = src.read(info)
            if info.filename in names:
                sheet = names[info.filename]
                data = with_values(data.decode("utf-8"), by_sheet[sheet], sheet).encode("utf-8")
            member = zipfile.ZipInfo(info.filename, MOMENT)
            member.compress_type = zipfile.ZIP_DEFLATED
            member.external_attr = 0o600 << 16
            member.create_system = 3
            dst.writestr(member, data, compresslevel=9)
    return out.getvalue()
