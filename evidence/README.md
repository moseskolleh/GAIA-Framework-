# Evidence

Quotes from official sources, with their addresses, for facts in `data/`. The tools
do not read this folder.

## model-cards-2026-12-30.csv

An automated assistant read the official pages of all 84 models with open weights in
`data/models.csv` on 25 and 30 December 2026: model cards, licence files,
configuration files, technical reports and announcements. A second, separate reading
checked every difference to the table, and every quote was looked up again on its
page. The file has one line per confirmed difference.

| Column | What it holds |
|---|---|
| `model`, `field` | the row and the column in `data/models.csv` |
| `before` | the value in version 2.2.0 |
| `official` | what the official page says, in the terms of the table |
| `state` | `applied`: the table has the official value. `open`: a person has to decide. `kept`: a person has read the page, and the table keeps its value |
| `quote`, `address` | the words on the official page, and where they stand |
| `remark` | what helps to judge the line |

A row that is not listed showed no difference. That is not a proof, because some pages
could not be opened. The pages of models with closed weights were not read.

**Why so many lines are open.** Words such as a licence or a reasoning mode were
corrected at once. Numbers were not. A number enters `data/` only after a person has
read it in the source ([CONTRIBUTING.md](../CONTRIBUTING.md)). The lines on the release
date and the architecture are open where the table has no written rule for them
([ROADMAP.md](../ROADMAP.md#evidence-that-needs-a-person), question 19).

## Close an open line

1. Open the address and find the quote.
2. If you agree, change the value in `data/models.csv`. A new number of active
   parameters also changes the energy figure, its bounds and the `basis`
   (CONTRIBUTING.md, "Add a model").
3. Set `state` to `applied`, or to `kept` when the table is to stay as it is.
4. Add a line to `CHANGELOG.md`. Run `python3 tests/stated.py`, `make build` and
   `make test`. The tests compare this file with the table.
