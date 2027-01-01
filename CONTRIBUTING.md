# Contributing to GAIA

Corrections, new models and measurements are welcome. If you do not want to work
with the files yourself, open an [issue](https://github.com/moseskolleh/GAIA-Framework-/issues/new/choose).
The forms ask for what a maintainer needs.

## What is source and what is built

| Edit these | What they hold |
|---|---|
| `data/*.csv` | every number that the tools use, one table per file |
| `web/` | the page: template, styles and scripts |
| `gaia/` | the reference engine, the checks on the data, the sheets of the workbook |
| `FRAMEWORK.md` | the specification. It wins when anything disagrees with it |

`index.html` and `GAIA_Assessment_Tool.xlsx` are built from these. Never edit them
by hand: the next build overwrites the change, and the checks reject it.

## Set up

You need Python 3.11 or newer and Node 22 or newer.

```sh
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
make hook
```

| Command | What it does |
|---|---|
| `make build` | writes the page and the workbook |
| `make check` | builds both again and fails when a committed file is out of date |
| `make test` | runs all Python and Node tests |
| `make browser` | tests the page in a browser. Run `npm ci` in `tests/browser` first |
| `make hook` | rebuilds both files by itself whenever you commit a change of their sources |

Without `make`, run the commands that stand in the `Makefile`.

## The rule for every number (P1)

A number without a source is not published. Go through this list for each number
before it enters `data/`:

- [ ] I opened the source myself and read the number there.
- [ ] The source is primary: the paper, the model card, the agency or the provider.
      A news article or another database that repeats the number is not enough.
- [ ] The row names the source so that a stranger finds it: author or publisher,
      title or arXiv number, and the table or page.
- [ ] The vintage is the date that the number describes, not the day I looked it up.
- [ ] The unit and the boundary fit the column, or `basis` says how I converted them.
- [ ] The bounds are those of the source, and at least as wide as the tier asks for.
- [ ] The licence of the source allows GAIA to repeat the number.

**No estimated number enters `data/`.** That includes every number that a language
model proposes. Software may help you find a source. A person reads it and types the
value. When a source does not give a value, leave the cell empty. An empty cell is
honest, a guess is not. Where the build needs a value, the sections below say what to
write.

## Add a model

1. Find the model card or the documentation of the provider, and any published
   energy figure.
2. Look up what the evidence allows:

   | What is published | Tier | Value and bounds | `basis` starts with |
   |---|---|---|---|
   | A figure by the provider for the whole service | T2 | the figure, at least ×/÷ 1.5 | what was measured, and the boundary |
   | A figure by an independent benchmark | T3 | the figure, at least ×/÷ 2 | the benchmark. A figure for the GPU alone is multiplied by 1.7 (FRAMEWORK.md §4.1) |
   | No figure, but the number of active parameters | T4 | the formula below, ×/÷ 3 | `T4-physics(A=49)` with the active parameters in billions |
   | Nothing | T4 | the anchor of the class (FRAMEWORK.md §4.5), ×/÷ 3 | `Class anchor` |

   The formula for 49 billion active parameters:

   ```sh
   python3 -c "from gaia import tables, validate as v; print(v.figures(v.physics_rate(49, tables.constants())))"
   ```

   It prints 0.11. The bounds of a T4 row are a third and three times the value at two
   figures, rounded outwards: 0.036 and 0.33.
3. Add a line to `data/models.csv`, next to the other models of the provider:

   | Column | What to write |
   |---|---|
   | `model`, `provider` | the names that the provider uses |
   | `capability_class` | Frontier, Mid, Small or Tiny |
   | `reasoning_mode` | always, optional, mixed or no |
   | `openness`, `license` | open when the weights can be downloaded, otherwise closed |
   | `architecture` | dense, MoE, hybrid or undisclosed |
   | `params_total_b`, `params_active_b` | billions of parameters, empty when not published |
   | `context_window` | the longest that the provider states, also when the user has to switch on an extension for it, such as YaRN. Where the provider states none, or where the setting of the published model is newer, that setting. As in 128K or 1.05M, or — when neither is published |
   | `released` | the date as 2026-11-03 or 2026-11, or — when not published |
   | `status` | current. A model that this one replaces becomes legacy. If both tools open with that model, write the new name into `DEFAULTS` in `gaia/tables.py` |
   | `wh_per_1k_output_tokens_it`, `wh_low`, `wh_high` | Wh per 1,000 output tokens of the whole server, without cooling |
   | `tier`, `vintage`, `basis`, `source` | the evidence from step 2, with the vintage written like `released`. Put a text that contains a comma in double quotes |

4. Add a line about it to `CHANGELOG.md`, as described under Versions.
5. Run `python3 tests/stated.py`. It writes the new counts of models into the documents.
   When it says that a sentence is no longer true, word that sentence anew, and then change
   the sentence or its claim in `tests/stated.py` as well.
   Then run `make build` and `make test`. A message names the file, the row and the rule.
   Do not loosen a test to get past it.
6. Commit the table, the documents and both rebuilt files, and open a pull request.

## Add or change a region

1. Find the yearly average of the grid in g CO2e per kWh. It is the location-based factor
   and not the one of an electricity contract.
2. Change the line in `data/regions.csv` or add one:

   | Column | What to write |
   |---|---|
   | `region` | the name as it should stand in the lists |
   | `ci_location_gco2_kwh` | the yearly average |
   | `ci_low`, `ci_high` | the bounds. Both are needed. No rule for them is written down yet (ROADMAP.md, "Evidence that needs a person", question 20), so say in `notes` how you chose them |
   | `ewif_l_kwh`, `ewif_low`, `ewif_high` | the water that the power plants use, in litres per kWh. All three are needed |
   | `vintage`, `source` | the year that the factor describes, and where you read it |
   | `ewif_source` | the source of the water factor |

   When no source gives a water factor for the region, write the three values of the row
   Global average, leave `ewif_source` empty, and say in `notes` that these are the global
   values. Both tools then say that the factor has no recorded source.
3. Go on with steps 4 to 6 of "Add a model".

## Confirm a value that is waiting

`evidence/model-cards-2026-12-30.csv` lists the values in which `models.csv` differed from
the official model cards, each with a quote and an address. Two kinds of lines wait for a
person. A line marked `open` needs a decision. A number marked `applied` stands in the table,
but only software has read it at the address. `evidence/README.md` has the steps for both.
One line takes a few minutes.

## Correct a number

Change the cell, and its vintage and source when those changed too. Write the old and
the new value into `CHANGELOG.md`, for example "France: 40 → 38 g CO2e/kWh (source)".
An error in a published number is never corrected in silence (FRAMEWORK.md §9). Some
documents repeat numbers of the tables or results of them. `python3 tests/stated.py`
corrects the sentences that it knows. Search the documents for the old value as well,
because it does not know all of them. Every pull request gets a list of the changed cells,
so that the reviewer can hold the source next to it.

## Change an equation

The equations exist three times: in `gaia/engine.py`, in `web/js/engine.js` and as
formulas in `gaia/workbook/`. The test vectors show the effect of a change. They keep the
inputs of the day on which they were written, and this script writes them anew with the
tables of today:

```sh
python3 tests/make_vectors.py
```

Run it once before you change anything, and commit the result if it differs. Then change
all three places in one pull request and run it again. The diff now shows your equation
alone. Add an entry to `DECISIONS.md` that argues the change against P1 to P7.

## Versions

- New or refreshed data and new features raise the second number, as in 2.3.0 to 2.4.0.
- A change of a method, or anything else that gives another result for the same input
  and the same data, raises the first number and needs an entry in `DECISIONS.md`.

Put your line under a heading `## Unreleased`, above the newest version in `CHANGELOG.md`.
A maintainer turns that heading into a version. When a number in `data/` has changed, this
happens before the merge, because a merge publishes the page at once, and links and reports
name their data by the version. The number and the date then change in `VERSION`,
`README.md`, `FRAMEWORK.md`, `COMPARISON.md`, `ROADMAP.md`, `CHANGELOG.md` and `sitemap.xml`
together, and `make test` fails until they agree. `README.md` and `ROADMAP.md` also give
numbers to the planned releases. When a version takes one of these numbers, the planned
releases move up. The paragraph below the version line of `FRAMEWORK.md` compares the results
with those of earlier versions, so it needs new words as well. At the end search the
documents for the old number, and for the old numbers of the planned releases when they have
moved. Search for the short form too, such as 2.5 for 2.5.0. The tests do not read every
sentence that names a version.

## Things to keep

- The page is one file. It loads nothing from the network, sends nothing, and stays
  below 350 KB.
- No source file is longer than 600 lines.
- There is no combined score, and carbon and water get no grade (DECISIONS.md).
