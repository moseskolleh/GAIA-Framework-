"""Start Here: what the file does, how to use it, and a check that it still works."""

from .. import tables
from . import enginesheet, refs
from .layout import NAME, VERSION_LINE, Page
from .refs import figures

WEB = "https://moseskolleh.github.io/GAIA-Framework-/"
CHECK = 6                           # the self-check line

STEPS = [
    ("Fill in one use case", refs.ASSESSMENT, "Choose the model and the kind of work, and enter how often it is used. Everything else has a default. "
     "The sheet shows energy, carbon and water with their low and high values, and the grade."),
    ("Answer the three questions", refs.ASSESSMENT, "They ask whether the use is needed, right-sized and bounded. An efficient model can still do needless work."),
    ("List all use cases", refs.INVENTORY, "One row each. A new row calculates on its own. Do not copy the sheet Assessment, because a copy does not calculate."),
    ("Decide what to change", refs.MITIGATION, "Ten measures for the use case on the Assessment, each with its effect and its evidence. Choose the ones you will take, "
     "with an owner, a target and a review date."),
    ("Write the report", refs.REPORT, "It fills itself from the sheets before it and says what is still missing."),
]
SHEETS = [
    ("To fill in", [
        (refs.ASSESSMENT, "One use case in full, with every result and its bounds"),
        (refs.INVENTORY, "All use cases, one per row, with totals"),
        (refs.COMPARE, "Up to four options side by side for the same work"),
        (refs.USAGE, "Token counts of your bills, month by month"),
        (refs.MITIGATION, "What each measure would change, and your plan"),
        (refs.REPORT, "The report for your organisation, ready to print")]),
    ("To look up", [
        (refs.ENGINE, "Every step of the calculation, with the equation in words"),
        (refs.MODELS, "Energy per 1,000 output tokens of each model, with source and tier. Room for your own"),
        (refs.REGIONS, "Carbon and water of each electricity grid. Room for your own"),
        (refs.FACILITIES, "Overhead and on-site water of data centres. Room for your own"),
        (refs.GRADING, "Task classes, band edges, guidance and the questions")]),
    ("To read", [
        (refs.METHOD, "Equations, evidence tiers, limitations and sources"),
        (refs.FRAMEWORKS, "How GAIA relates to other frameworks and standards"),
        (refs.ALIGNMENT, "Which figure supports which reporting requirement, and where it stands"),
        (refs.GLOSSARY, "Every technical term in plain words"),
        (refs.CHANGELOG, "What changed in each version")]),
]
COLOURS = [
    ("input", "Yellow", "Fill this in."),
    ("optional", "Pale yellow", "Optional. Blank means the default that stands beside the cell or in the column header."),
    ("result_text", "Green", "A result. The sheet calculates it, so the cell is locked."),
    ("note", "Grey", "An explanation or a working column."),
]
TERMS = ["token", "request", "tier", "bounds", "grade", "fit"]


def write(book):
    page = Page(book, refs.START, [27, 24, 42, 42], "about")
    page.put("A1", NAME, "title")
    page.height(1, 30)
    page.put("A2", VERSION_LINE, "sub")
    page.link("C2", "Web page: " + WEB, url=WEB)
    page.merged("A3", "D3", (
        "This file estimates the electricity, the carbon emissions and the water behind your use of AI models. Every result has a low, a "
        "central and a high value, because most providers do not publish their figures. It covers the use of a model. It leaves out training, "
        "networks and user devices. The web page gives the same results and needs no spreadsheet."), "text")
    page.height(3, 64)
    _self_check(page)
    r = _steps(page, 8)
    r = _colours(page, r + 1)
    r = _sheets(page, r + 1)
    r = _notes(page, r + 1)
    r = _terms(page, r + 1)
    page.finish(area="A1:D%d" % (r - 1), freeze="A3", tall=1)


def _section(page, r, title):
    page.merged("A%d" % r, "D%d" % r, title, "section")
    page.height(r, 20)


def _self_check(page):
    """Compares this file with the figure of the reference implementation."""
    at = enginesheet.self_check_cells()
    page.put("A5", "Does this file work?", "strong")
    page.merged("A%d" % CHECK, "D%d" % CHECK, (
        '=IF(ISNUMBER({here}),IF({agree}=1,"OK. With the defaults this sheet and the web page both give "&{h}&" Wh per request.",'
        '"Warning. With the defaults this sheet gives "&{h}&" Wh per request and the web page "&{p}&" Wh. A value in a table of this file was changed."),'
        '"Warning. The self-check gives no number. Open the file in Excel or LibreOffice, or take a new copy from the web page.")').format(
        h=figures(at["here"]), p=figures(at["page"]), **at), "status")
    page.alert("A%d:D%d" % (CHECK, CHECK), 'LEFT($A$%d,2)<>"OK"' % CHECK)
    page.height(CHECK, 32)


def _steps(page, r):
    _section(page, r, "Five steps")
    for i, (title, sheet, words) in enumerate(STEPS, 1):
        r += 1
        page.put("A%d" % r, "%d. %s" % (i, title), "label_strong")
        page.link("B%d" % r, sheet, sheet, kind="label")
        page.merged("C%d" % r, "D%d" % r, words, "label")
        page.fit(r, [(words, 84)], least=20)
    return r + 1


def _colours(page, r):
    _section(page, r, "What the colours mean")
    for kind, name, words in COLOURS:
        r += 1
        page.put("A%d" % r, name, kind)
        page.ws["A%d" % r].protection = page.ws["A1"].protection.copy(locked=True)
        page.merged("B%d" % r, "D%d" % r, words, "label")
        page.height(r, 18)
    return r + 1


def _sheets(page, r):
    _section(page, r, "The sheets of this file")
    for group, sheets in SHEETS:
        for i, (sheet, words) in enumerate(sheets):
            r += 1
            page.put("A%d" % r, group if i == 0 else None, "label_strong")
            page.link("B%d" % r, sheet, sheet, kind="label")
            page.merged("C%d" % r, "D%d" % r, words, "label")
            page.fit(r, [(words, 84)], least=18)
    return r + 1


def _notes(page, r):
    _section(page, r, "Good to know")
    for title, words in (
            ("Protection", "The sheets are protected without a password, so that no formula is overwritten by mistake. To unlock a sheet: Review, "
             "Unprotect Sheet. Filters and column widths work without that."),
            ("Your own values", "Your own models, regions and data centres go into the yellow rows below each table. Lists and calculations find them there."),
            ("Pasting", "Paste values only (Paste Special, Values). An ordinary paste also replaces the colours and the checks of the cells. Do not cut or drag "
             "cells: the formulas would follow them and read the wrong cells. Copy them, paste the values, then clear the old cells. If cells were cut and "
             "Undo is no longer possible, copy your values into a new copy of this file."),
            ("New versions", "The tables of this file are those of %s. They change with each version. Keep this file with the reports you wrote from it, and take a new copy from the web page "
             "for new work." % tables.VERSION_DATE),
            ("Privacy", "The file sends nothing anywhere. It holds no macro and no connection to other files.")):
        r += 1
        page.put("A%d" % r, title, "label_strong")
        page.merged("B%d" % r, "D%d" % r, words, "label")
        page.fit(r, [(words, 108)], least=20)
    return r + 1


def _terms(page, r):
    _section(page, r, "Six terms to know first")
    terms = tables.glossary()
    for key in TERMS:
        r += 1
        page.put("A%d" % r, terms[key]["term"], "label_strong")
        page.merged("B%d" % r, "D%d" % r, terms[key]["text"], "label")
        page.fit(r, [(terms[key]["text"], 108)], least=20)
    r += 1
    page.link("A%d" % r, "All terms stand on the sheet Glossary", refs.GLOSSARY)
    return r + 1
