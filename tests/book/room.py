"""No text is cut and no number shows as ####. Texts and numbers are measured with the
real widths of the letters of Calibri, and compared with the rows and the columns."""

import datetime
import random
import re

from openpyxl.utils import get_column_letter, range_boundaries

from gaia import tables
from gaia.workbook import chain, compare, inventory, mitigation, refs, usage

from book.base import FACILITIES, FILE, GLOBAL, MODELS, REGIONS, SCOPES, TASKS, on_rows
from book.cases import on_assessment

# In thousandths of the size. A bold letter is a fiftieth wider on average.
CALIBRI = {letter: width for width, letters in {
    221: "'", 226: " ", 230: "il", 239: "j", 250: ",’", 252: "I.·", 268: ":;", 291: "`", 303: "()", 305: "f", 306: "-", 307: "[]", 314: "{}",
    319: "J", 326: "!", 335: "t", 336: "²₂", 349: "r", 386: "/\\", 391: "s", 395: "z", 401: '"', 418: "“”", 420: "L", 423: "c", 433: "x",
    453: "vy", 455: "k", 459: "FS", 460: "|", 463: "?", 468: "Z", 471: "g", 479: "a", 487: "TY", 488: "E", 498: "e#*+<=>^_~–≥≤×§",
    507: "0123456789$€", 517: "P", 520: "XK", 525: "bdhnpqu", 527: "o", 533: "C", 543: "RB", 567: "V", 579: "A", 615: "D", 623: "H",
    631: "G", 642: "U", 646: "N", 662: "O", 673: "Q", 682: "&", 715: "w%", 799: "m", 855: "M", 890: "W", 905: "@→"}.items() for letter in letters}
LINE = {9: 12, 10: 12.75, 11: 15, 12: 15.75, 13: 17.25, 26: 33.75}           # points that one line takes
LONG = "Customer support assistant for the German and Austrian market"
PLACE, OURS = "Germany, Frankfurt campus with its own solar contract", "Llama 4 Maverick on our own servers"


def width(text, size, bold=False):
    """In pixels, of which 96 make an inch."""
    return sum(CALIBRI.get(x, 600) for x in text) * size * 96 / 72000 * (1.02 if bold else 1)


def lines(text, room, size, bold):
    count = 0
    for part in text.split("\n"):
        count, used = count + 1, 0
        for word in part.split(" "):
            need = width(word, size, bold)
            if used and used + width(" ", size) + need > room:
                count, used = count + 1, 0
            used += need + (width(" ", size) if used else 0)
            while used > room:
                count, used = count + 1, used - room
    return count


def cells_of(ws):
    """{cell: (its room in pixels, its height in points, letter size, bold, whether it wraps)}"""
    wide = lambda c: ws.column_dimensions[get_column_letter(c)].width * 7
    high = lambda r: ws.row_dimensions[r].height or 15
    joined = {(a.min_row, a.min_col): a for a in ws.merged_cells.ranges}
    # A warning turns its cell bold, so the text gets wider.
    strong = [range_boundaries(part) for area in ws.conditional_formatting if any(rule.dxf and rule.dxf.font and rule.dxf.font.b for rule in area.rules)
              for part in str(area.sqref).split()]
    out = {}
    for row in ws.iter_rows():
        for cell in row:
            a = joined.get((cell.row, cell.column))
            columns, rows = (range(a.min_col, a.max_col + 1), range(a.min_row, a.max_row + 1)) if a else ((cell.column,), (cell.row,))
            look = cell.alignment
            # A cell keeps 5 pixels free, and 9 for each step it is indented.
            out[cell.coordinate] = (sum(map(wide, columns)) - 5 - 9 * int(look.indent or 0), sum(map(high, rows)),
                                    cell.font.sz, bool(cell.font.b) or any(a <= cell.column <= c and b <= cell.row <= d for a, b, c, d in strong), bool(look.wrap_text))
    return out


def states():
    """(sheets, changes) made to give the longest texts."""
    r, d, names = random.Random(41), tables.DEFAULTS, list(MODELS)
    pick, always = r.choice, [m for m in MODELS if MODELS[m]["reasoning"] == "always"]
    old = [m for m in MODELS if MODELS[m]["status"] == "legacy" and MODELS[m]["anchored"]]
    free = [m for m in MODELS if MODELS[m]["openness"] == "open"]
    use = lambda **more: dict({"name": LONG, "model": d["model"], "task": "Standard", "requests": 10000, "deployment": SCOPES[0],
                               "region": GLOBAL, "facility": d["facility"]}, **more)
    for n in range(6):
        one = on_assessment(use(model=pick((old, always, free)[n % 3]), region=(GLOBAL, "Germany")[n % 2], tokens_out=pick((None, 3000))))
        for lever in tables.mitigation():
            for key, words in (("chosen", ("Yes", "maybe")[n // 3]), ("owner", "Head of platform engineering"), ("target", "Half the tokens per answer by June 2027")):
                one["Mitigation", mitigation.cell(lever["id"], key).replace("$", "")] = words
        yield ("Assessment", "Mitigation", "Report"), one
    for n in range(4):
        one = on_assessment(use(tokens_out=(None, 1, 90000, None)[n], model=d["model"] if n < 3 else "A model that nobody has ever heard of"))
        for o in compare.OPTIONS:
            entry = {"title": LONG, "model": pick((free, always, free + old)[n % 3]), "region": pick((GLOBAL, "Norway")), "o_task": pick((None, "Light")),
                     "o_tokens_in": pick((None, 900000)), "o_tokens_out": pick((None, 90000)), "o_requests": pick((None, 5))}
            one.update({("Scenario Compare", compare.COLUMNS[o][0] + str(compare.OWN[k])): v for k, v in entry.items()})
        yield ("Assessment", "Scenario Compare"), one
    rows = [use(model=pick(names + always * 3), task=pick(("Light", "Standard", "Reasoning/agentic")), tokens_in=pick((None, 2000000)), tokens_out=pick((None, 1, 90000)),
                deployment=pick(SCOPES + [None]), region=pick(list(REGIONS)), facility=pick(list(FACILITIES)), market_ci=pick((None, 100)))
            for _ in range(inventory.FIRST, inventory.LAST + 1)]
    yield ("Inventory", "Report"), on_rows("Inventory", inventory.COLUMN, inventory.FIRST, rows)
    log = [{"month": datetime.datetime(2026, 1 + n % 12, 1), "name": LONG, "model": pick(names) if n % 4 else "Not in the table", "tokens_in": 1000, "tokens_out": 1000}
           for n in range(60)]
    lost = on_rows("Usage Log", usage.COLUMN, usage.FIRST + 1, log)
    lost["Usage Log", "%s%d" % (usage.COLUMN["status"], usage.FIRST + 9)] = None
    yield ("Usage Log",), lost
    # Everything that the total line of the Inventory can have to say: rows with a mistake, one without formulas, two examples.
    rows = [use(name=name, model=model) for name in (LONG, "Example: a second one") for model in (d["model"], "Not in the table")] * 3
    lost = on_rows("Inventory", inventory.COLUMN, inventory.FIRST + 1, rows)
    lost["Inventory", "%s%d" % (inventory.COLUMN["status"], inventory.FIRST + 5)] = None
    yield ("Inventory", "Report"), lost
    # Rows of the user with long names, and one whose bounds are not right yet.
    own = {(refs.MODEL.sheet, "%s%d" % (refs.MODEL.letter(k), refs.MODEL.own + 1)): v for k, v in dict(model=OURS, lo=0.0001, e_out=0.3, hi=0.9, tier="T1").items()}
    own.update({(refs.REGION.sheet, "%s%d" % (refs.REGION.letter(k), refs.REGION.own)): v
                for k, v in dict(region=PLACE, ci_lo=320, ci=340, ci_hi=360, ewif_lo=1.2, ewif=1.8, ewif_hi=2.4).items()})
    # The third state gives option 2 all the notes that it can have.
    other = {"title": LONG, "model": pick([m for m in free if m in always] or free), "region": PLACE, "o_task": "Light", "o_tokens_in": 1e9, "o_tokens_out": 1e9, "o_requests": 5000}
    for model, requests, region in ((OURS, 10000, PLACE), (pick(always), None, PLACE), (d["model"], 0, GLOBAL)):
        one = {**own, **on_assessment(use(model=model, requests=requests, region=region))}
        for o, more in zip(compare.OPTIONS, (0, {}, {"region": GLOBAL}, {"model": OURS})):
            if o > 1:
                one.update({("Scenario Compare", compare.COLUMNS[o][0] + str(compare.OWN[k])): v for k, v in dict(other, **more).items()})
        yield ("Assessment", "Scenario Compare", "Report", refs.MODEL.sheet, refs.REGION.sheet), one


def choices():
    """(sheet, cell, text): every name that a person can choose, and a long name of a use case."""
    names = {"name": [LONG], "title": [LONG], "model": MODELS, "region": REGIONS, "facility": FACILITIES, "task": TASKS, "o_task": TASKS, "deployment": SCOPES}
    places = [("Assessment", {k: "B%d" % r for k, r in chain.INPUT_ROWS.items()}),
              ("Inventory", {k: "%s%d" % (c, inventory.FIRST + 1) for k, c in inventory.COLUMN.items()}),
              ("Usage Log", {k: "%s%d" % (c, usage.FIRST + 1) for k, c in usage.COLUMN.items()}),
              ("Scenario Compare", {k: "E%d" % r for k, r in compare.OWN.items()})]
    return [(sheet, cells[k], words) for sheet, cells in places for k in names if k in cells for words in names[k]]


def room(checks):
    book = FILE["book"]
    sizes = {ws.title: cells_of(ws) for ws in book}
    seen = set()

    def fits(sheet, cell, words, where):
        space, height, size, bold, wraps = sizes[sheet][cell]
        if wraps and (sheet, cell, words) not in seen:
            seen.add((sheet, cell, words))
            need = lines(words, space, size, bold)
            checks("%s %s has room for its text" % (sheet, cell), need * LINE.get(size, size * 1.36) <= height + 1,
                   "%s: %d lines in %g points: %s" % (where, need, height, words))

    texts = {}
    for ws in book:
        for row in ws.iter_rows():
            for cell in row:
                if isinstance(cell.value, str) and cell.value.startswith("="):
                    texts.setdefault(ws.title, []).append(cell.coordinate)
                elif isinstance(cell.value, str):
                    fits(ws.title, cell.coordinate, cell.value, "as delivered")
    for sheet, cell, words in choices():
        fits(sheet, cell, words, "chosen or typed")
    # A message stands in its formula as a whole. So each one is tried, also those that no state below brings up. A text
    # behind MATCH( or = or <> is looked for and not shown. The check of a row that nobody can change always says OK.
    locked = {t.sheet: range(t.first, t.own) for t in (refs.MODEL, refs.REGION, refs.FACILITY)}
    for sheet, cells in texts.items():
        for cell in cells:
            for sign, words in re.findall(r'(MATCH\(|[=>])?"((?:[^"]|"")*)"', book[sheet][cell].value[1:]):
                if words and not sign and book[sheet][cell].row not in locked.get(sheet, ()):
                    fits(sheet, cell, words.replace('""', '"'), "a text of its formula")
    for n, (sheets, changes) in enumerate(states(), 1):
        run = FILE["model"].run(changes)
        for sheet in sheets:
            for cell in texts[sheet]:
                words = run[sheet, cell]
                if isinstance(words, str) and words:
                    fits(sheet, cell, words, "state %d" % n)
    numbers(checks, sizes)


def numbers(checks, sizes):
    """The highest number a cell takes has room, and so has the highest result that is not written as a power of ten."""
    tried = 0
    for ws in FILE["book"]:
        for rule in ws.data_validations.dataValidation:
            if rule.type not in ("decimal", "whole") or not re.fullmatch(r"[\d.]+", rule.formula2 or ""):
                continue
            for area in str(rule.sqref).split():
                cell = area.split(":")[0]
                if ws[cell].number_format == "#,##0":
                    tried += 1
                    most = "{:,}".format(min(10 ** 12, int(float(rule.formula2))))          # a trillion is enough
                    checks("%s %s has room for %s" % (ws.title, cell, most), width(most, 11) <= sizes[ws.title][cell][0], "it has %d pixels" % sizes[ws.title][cell][0])
        for area in ws.conditional_formatting:
            for rule in area.rules:
                limit = re.search(r"ABS\([A-Z]+\d+\)>=(10{4,})\b", rule.formula[0])
                if limit:
                    tried += 1
                    most = "{:,}".format(int(limit.group(1)) - 1)
                    for part in str(area.sqref).split():
                        a, top, b, _ = range_boundaries(part)
                        for c in range(a, b + 1):
                            space = ws.column_dimensions[get_column_letter(c)].width * 7 - 14
                            checks("%s, column %s from row %d has room for %s" % (ws.title, get_column_letter(c), top, most), width(most, 11) <= space, "it has %d pixels" % space)
    checks("inputs and results with large numbers were found", tried > 20, str(tried))
