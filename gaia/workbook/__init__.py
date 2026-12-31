"""The Excel workbook, GAIA_Assessment_Tool.xlsx.

    layout.py      cells, colours, limits, print settings
    refs.py        where the tables stand, pieces of formulas
    recalc.py      works out every formula in Python
    package.py     the bytes of the file, with the computed values in it
    chain.py       the calculation of the Assessment, step by step
    lines.py       the same calculation for a sheet with one use case per row
    documents.py   the texts that come from FRAMEWORK.md and CHANGELOG.md
    the others     one module per sheet, reference.py and about.py hold several

Run `python3 build_workbook.py`, or build_workbook.py --check.
"""

import os

# openpyxl writes slightly different XML when lxml is installed. Without it the
# file is the same on every machine. This has to be said before the first import.
os.environ.setdefault("OPENPYXL_LXML", "False")

try:
    from openpyxl import Workbook
except ImportError:
    raise SystemExit("The workbook build needs the Python package 'openpyxl'. "
                     "Install it with: pip install -r requirements-dev.txt") from None

from . import refs


def sheets():
    """Every sheet as an openpyxl workbook, without computed values."""
    from . import (about, assessment, compare, enginesheet, inventory, mitigation, reference, report,
                   start, usage)
    book = Workbook()
    book.remove(book.active)
    for write in (start.write, assessment.write, inventory.write, compare.write, usage.write,
                  mitigation.write, report.write, enginesheet.write, reference.models, reference.regions,
                  reference.facilities, reference.grading, about.methodology, about.frameworks,
                  about.alignment, about.glossary, about.changelog):
        write(book)
    if tuple(book.sheetnames) != refs.ORDER:
        raise SystemExit("build_workbook.py: the sheets are out of order: %s" % ", ".join(book.sheetnames))
    book.active = 0
    return book


def build():
    """The finished file as bytes."""
    from .package import to_bytes
    return to_bytes(sheets())
