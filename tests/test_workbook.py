#!/usr/bin/env python3
"""Check GAIA_Assessment_Tool.xlsx: its results, its limits and how it is made.

    python3 tests/test_workbook.py              the committed file
    python3 tests/test_workbook.py PATH         another file
    python3 tests/test_workbook.py --office     also LibreOffice and the whole ExcelModel

The formulas are read from the file and worked out again for several hundred
sets of inputs. The expected answers come from gaia/engine.py, from the CSV files
and, for the levers, from the modules of the web page. The labels of the cells are
written out here, so a result in the wrong row is found as well.

The parts run at the same time in processes of their own. --office takes some
minutes more and needs the program soffice.
"""

import argparse
import concurrent.futures
import multiprocessing
import os
import traceback

from common import Checks, WORKBOOK

from gaia.workbook.recalc import Recalc
import gaia.workbook                                # noqa: F401  sets up openpyxl
from openpyxl import load_workbook

from book.base import FILE, LEAST
from book.cases import assessments, check_labels, find_breakdown, invalid, inventories
from book.plans import levers, scenarios, usages
from book.entries import mistakes, references, reminders
from book.broken import broken_inputs, broken_measures, broken_model, broken_options, broken_rows
from book.cut import PROGRAMS, cut_choices, cut_inputs, cut_rows, edges
from book.file import arithmetic, formulas_and_values, history, limits_of_cells, office, rebuild, structure
from book.room import room

# ------------------------------------------------------------------- the run
PARTS = [(rebuild,), (levers,), (assessments, 0, 3), (assessments, 1, 3), (assessments, 2, 3), (invalid,), (inventories, 0), (inventories, 1), (inventories, 2),
         (scenarios, 0), (scenarios, 1), (usages, 0), (usages, 1), (formulas_and_values,), (limits_of_cells,), (structure,), (history,),
         (references,), (mistakes,), (reminders,), (broken_rows,), (broken_model,), (broken_inputs, 0), (broken_inputs, 1), (broken_measures,), (broken_options,), (arithmetic,), (check_labels,),
         (edges,), (room,)] + [(x, program) for x in (cut_rows, cut_inputs, cut_choices) for program in PROGRAMS]


def part(call):
    """(name, number of checks, failures) of one part."""
    checks = Checks()
    try:
        call[0](checks, *call[1:])
    except Exception as err:
        checks("%s runs to its end" % call[0].__name__, False, "%s\n%s" % (err, traceback.format_exc(limit=-3)))
    return checks.count, checks.failures


def run(checks, path=None, more=()):
    """Every check on the workbook at `path`, in processes that share the loaded file."""
    path = os.path.abspath(path or WORKBOOK)
    try:
        FILE.update(path=path, book=load_workbook(path), stored=load_workbook(path, data_only=True))
        FILE["model"] = Recalc(FILE["book"])
        find_breakdown()
        FILE["model"].run().everything()            # compiles every formula before the processes start
    except Exception as err:
        checks("the workbook can be read and calculated", False, "%s: %s" % (type(err).__name__, err))
        return
    calls = PARTS + list(more)
    if "fork" in multiprocessing.get_all_start_methods():
        with concurrent.futures.ProcessPoolExecutor(min(6, (os.cpu_count() or 2) + 1), multiprocessing.get_context("fork")) as pool:
            done = list(pool.map(part, calls))
    else:                                           # Windows: the loaded file cannot be shared
        done = [part(call) for call in calls]
    for count, failures in done:
        checks.count += count
        checks.failures += failures


def main():
    args = argparse.ArgumentParser(description="Check the workbook.")
    args.add_argument("path", nargs="?", help="the file to check, instead of the committed one")
    args.add_argument("--office", action="store_true", help="also compare with LibreOffice and the whole ExcelModel")
    args = args.parse_args()
    checks = Checks()
    run(checks, args.path, [(office,)] if args.office else ())
    checks.at_least(LEAST)
    return checks.report("workbook")


if __name__ == "__main__":
    raise SystemExit(main())
