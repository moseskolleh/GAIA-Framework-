# GAIA Roadmap

## From estimator to instrument: the implementation plan for 2.3 → 4.0

**Companion to FRAMEWORK.md, DECISIONS.md and COMPARISON.md §4 · Drafted September 2026 against v2.2.0 · Updated January 2027 for v2.5.0**

This is the build plan. COMPARISON.md §4 lists the gaps; this document turns
them, and some ambitions of its own, into ordered steps. Each step says why it
exists, what to build and which files it touches, and the test that proves it
is finished. The steps are sized so that each one can ship on its own.
Nothing here changes the principles. P1–P7 in FRAMEWORK.md §1 bind every step,
and a step that cannot meet them does not ship.

[Section 3](#3-the-phases-at-a-glance) lists which steps have shipped. Under
each step of Phases 0 to 3, the line **Status** says what exists and what is
missing.

---

## 0. Where GAIA stands (v2.5.0, measured on this repository)

| Measure | Today |
|---|---|
| Current model rows that are **modelled (T4)** | **116 of 118 (98%)**. Two are T2 and none is T3 or T1. Every T3 row is a superseded model. |
| Current rows that are **class-anchor placeholders** | 39. These are closed models that nothing published distinguishes. |
| Current **open-weight rows** that could be metered | 77. None has been metered. |
| **Median uncertainty interval** of current rows (high ÷ low) | **×9.1**, meaning about ÷3 to ×3 around the central value |
| **Grid-factor vintage** | 2024 data for all 20 regions. There are **no African regions** and one Latin American one. The source of the off-site water factor is recorded for 2 of the 20. |
| **Constants written as literals** | None in the calculations. The 15 constants stand in `data/constants.csv`. A test searches the code for typed copies of the four whose value cannot mean anything else. |
| **What the tool sees** | Workloads the user types in, and usage exports loaded in the browser. The import has been tested with constructed files, not with a real export. |
| **Engine agreement** | The Python reference, the JavaScript engine and the Excel formulas agree. Each run compares them on 230 published vectors and every row of the tables, and Python with JavaScript on 10,000 random use cases. |
| **Web page** | About 338 KB, one file, no external requests |

**How to read this.** The engineering is ahead of the evidence. The method
enforces its own rules: the build refuses bad data and three engines
check each other. But almost every number the method consumes is modelled, and
2.3.0, 2.4.0 and 2.5.0 did not change that. The plan therefore
spends its effort on three things, in this order:

1. **Get real evidence in:** measurements, provider disclosures, and your
   actual usage.
2. **Tell the truth about what is still uncertain.** That means stating it as a
   probability and showing which factors the uncertainty comes from.
3. **Make every output verifiable** by someone who does not trust us.

---

## 1. Five bets

These go beyond the rows of the COMPARISON.md matrix. Together
they turn GAIA from a calculator into a measuring instrument: a tool that states
its own error, says how to reduce it, and gets more accurate as it is used.

1. **Probabilistic grades and an uncertainty budget (Phase 3).** Today GAIA
   says "grade B". It should say "grade B: 62% B, 22% A, 16% C or worse". It
   should also show which inputs the uncertainty comes from ("model energy 93%,
   PUE 5%, k 1%, grid 1%") and what obtaining a better number would buy ("a
   provider disclosure would shrink this interval from ×/÷3.1 to ×/÷1.6"). The
   two levers in the catalogue that reduce uncertainty rather than consumption
   then get an effect size for the first time. The maths is closed-form, so it
   still runs in a spreadsheet. Version 2.3.0 shows this as a preview that
   changes no result.
2. **Your real usage, without it leaving your browser (Phase 2).** Drop in a
   provider usage export or OpenTelemetry spans. GAIA then assesses the tokens
   you actually used, including measured cache hits and reasoning tokens, and
   writes a conforming §8 report. The page makes no network requests, so the
   usage data stays on the user's machine. The first part shipped in 2.3.0.
3. **A metering commons that turns modelled rows into measured ones
   (Phase 5).** A small harness lets anyone who serves an open-weight model
   produce a measurement receipt. A physics check rejects impossible receipts,
   repeat measurements earn a "replicated" badge, and accepted receipts enter
   the database as T3. The 77 current open-weight rows can then move from ×/÷3
   to ×/÷2 for everybody. For the person who metered the deployment the figure
   is T1, ×/÷1.15.
4. **Workloads as they actually run (Phase 4).** Agents re-send a growing
   context on every step, so their input grows quadratically with the number of
   steps. RAG, routers and guardrails are chains of calls, not one call.
   Failed agent runs are pure waste. GAIA should model all of this with closed
   forms a spreadsheet can hold.
5. **Verifiable by construction (Phase 6), plus an open disclosure format
   providers can adopt (Phase 5).** Every report carries a hash of its inputs,
   data version and method version, and anyone can re-run it and get the same
   numbers. Alongside that, a small `ai-footprint.json` schema gives providers
   one place to publish boundary-declared figures that GAIA ingests as T2
   without anyone copying numbers by hand.

---

## 2. Rules for every step (definition of done)

- **P1–P7 hold.** A step that would need an unsourced number, a composite
  score, or carbon baked into a model row does not ship.
- **All three engines change together.** Any change to the equations lands in
  the Python reference, the JavaScript engine and the workbook formulas in the
  same pull request, and the golden vectors (step 0.4) are regenerated.
  If a feature cannot be expressed in plain spreadsheet formulas, it stays
  outside the core engine. It can live in the web app or the CLI as a clearly
  labelled extra.
- **Version rules as in FRAMEWORK.md §9.** Data and additive features bump the
  minor version. A change of the method bumps the major version and needs a
  DECISIONS.md entry that argues the change against P1–P7.
- **The page stays one file with zero external requests,** and no user data
  goes to any server GAIA runs. Step 0.7 turns this into a test.
- **Every data table carries a licence check.** A dataset whose licence does
  not allow redistribution is not shipped, however useful it would be.
- **Each step ends with a CHANGELOG entry.**

**Effort key** (one developer who knows the repo): **S** ≤ 2 days ·
**M** ≤ 2 weeks · **L** ≤ 6 weeks.

---

## 3. The phases at a glance

| Phase | Theme | Ships as | Kind | Status |
|---|---|---|---|---|
| **0** | Foundations: one source for every number | 2.3.0 | Engineering only, no central result changes | Shipped |
| **1** | Fresh and wider evidence | 2.6.0 | Data (minor) | Open, except the age check of 1.1 |
| **2** | Real usage in, conforming reports out | 2.3.0 (first part) · 2.7.0 (rest) | Additive features (minor) | Partly shipped |
| **3** | Honest numbers: probabilistic GAIA and physics model v2 | **3.0.0** | **Methodology (major)** | Preview of 3.1 to 3.4 in 2.3.0 |
| **4** | Workloads as they really run | 3.1 (additive) · **4.0** (methodology) | Mixed | Open |
| **5** | The metering commons | continuous track, from 2.6 | Data and tooling | Open |
| **6** | Trust: verifiable, conformant, citable | continuous track, from 2.7 | Governance and tooling | Open |
| **7** | Reach: everywhere decisions are made | continuous track, from 2.7 | Product | Open |

Version 2.3.0 took the number that was planned for Phase 1. It shipped the
foundations, the first part of Phase 2 and the preview of Phase 3. Versions 2.4.0
and 2.5.0 took the next two. They hold values from the official pages of the makers,
and new data raises the second number. The next releases have therefore moved up by
three.

**Suggested calendar.** Shipped: 2.3.0 to 2.5.0. Q1 2027: Phase 1 as 2.6.0, and
step 5.1 starts early because Phase 3 calibration needs its data. Q2 2027: the
rest of Phase 2 as 2.7.0. H2 2027: Phase 3 (release 3.0), then Phase 4. Tracks
5–7 run alongside throughout.

```
0 Foundations ──► 1 Evidence ──► 2 Usage & reports ──► 3 Probabilistic (3.0) ──► 4 Workloads (3.1/4.0)
      │                │                                   ▲
      │                └──► 5 Metering commons ────────────┘  (calibration data for 3.5)
      └──► 6 Trust ──────────► 7 Reach
```

**Status of every step after 2.5.0**

| Status | Steps |
|---|---|
| **Shipped** | 0.1 to 0.9, 3.8 |
| **Partly shipped** | 1.1 (the age check only), 2.1, 2.2, 2.4, 2.6, 2.8 |
| **Preview**, changes no result | 3.1, 3.2, 3.3, 3.4 |
| **Open** | 1.2 to 1.8, 2.3, 2.5, 2.7, 3.5 to 3.7, 4.1 to 4.6, 5.1 to 5.6, 6.1 to 6.5, 7.1 to 7.7 |

---

## Phase 0: Foundations (2.3.0)

*Goal: make every later step cheap and safe. No published central value changes.*

#### 0.1 One source for every constant · M
**Status.** Shipped in 2.3.0 with 15 constants. A change of k and of the
embodied share in the file reached all three engines, and they still agreed.
The PUE of the unknown facility and the global grid factor stay in
`facilities.csv` and `regions.csv`, with their bounds.

**Why.** In 2.2, changing `k`, `S`, the tier bands, the embodied default or the
Tier-4 hardware constants meant a search across JavaScript, workbook formulas
and tests. `k = 10` alone was written out in eight places.

**Build.** Add `data/constants.csv` with columns `id, value, low, high, unit,
source, vintage, note`. It covers k, S (1.4–2.0), η_hw, u (0.1–0.5), the four
tier bands, the embodied adder (0.10–0.50), the unknown-facility PUE and the
global CI fallback. `build_site.py` injects it as `GAIA_DATA.constants`.
`build_workbook.py` writes a named Constants block on the Engine sheet, and
every formula refers to it. The tests read the CSV.

**Done when.** A search for the literals finds them only in `constants.csv`.
Editing k in the CSV changes all three engines and the cross-check still
passes. Constants now fall under P1 like every other number, each with a
source and a vintage.

#### 0.2 One source for the version · S
**Status.** Shipped in 2.3.0. A release also edits the version lines of
FRAMEWORK.md, COMPARISON.md, README.md and this file, and the date in
`sitemap.xml`. A test fails when one of them does not match.

**Why.** In 2.2, `VERSION` was set separately in `build_site.py`, in
`build_workbook.py` and in the FRAMEWORK.md header.

**Build.** Add a `VERSION` file that both builds read. A test asserts that the
FRAMEWORK.md header and the top CHANGELOG entry match it.

**Done when.** A release is a one-line edit plus a CHANGELOG entry.

#### 0.3 The engine as a module · M
**Status.** Shipped in 2.3.0 as `web/js/engine.js` and `gaia/engine.py`.

**Why.** In 2.2, `tests/test_engine.py` pulled the engine out of `gaia.js` with
`@engine` markers and a regex. That worked, but it was fragile, and the Python
reference existed only inside the test file.

**Build.** Move the engine into `web/engine.js`: pure functions with no DOM
access. The build concatenates it into the page, and Node tests `require` it
directly. Promote the Python reference to `gaia/engine.py`. The tests, the CLI
(step 2.3) and the calibration tools (step 3.5) all import that one file.

**Done when.** No test uses regex extraction, and the reference engine lives in
one importable Python module.

#### 0.4 Golden test vectors · S
**Status.** Shipped in 2.3.0 with 230 cases.

**Build.** Generate `tests/vectors/engine-v2.json` from the reference: a few
hundred input cases with expected outputs, covering edge cases (zero tokens,
full cache, every region, facility and tier). Commit it. All three engines are
checked against the file, and the file is published so that other tools, such
as EcoLogits, can test themselves against GAIA's equations. Keep one vector
file per method major version.

**Done when.** `engine-v2.json` is in the repo, documented in README, and any
engine can be tested against it without GAIA's code.

#### 0.5 Properties as tests · S
**Status.** Shipped in 2.3.0 in `tests/test_properties.py`, for the Python and
the JavaScript engine.

**Why.** The principles should be executable. P3 in particular can be tested.

**Build.** Seeded randomised tests using stdlib `random`, so no new dependency:
- More output tokens never means less energy.
- A higher cache share never means more energy.
- Low ≤ central ≤ high everywhere.
- The grade is monotone in energy.
- **Changing the region never changes energy (P3).**
- Changing the model never changes CI or EWIF.

**Done when.** 10,000 random configurations pass on every CI run.

#### 0.6 Fail on workbook content drift · S
**Status.** Shipped in 2.3.0. The builder writes the same bytes from the same
sources, and CI fails when the committed file differs. `tools/workbook_diff.py`
lists the cells in which two versions differ.

**Why.** In 2.2, CI only *warned* when the rebuilt `.xlsx` differed, because
byte comparison was noisy. That let a real data drift through.

**Build.** Dump every cell's value and formula with openpyxl into normalised
text, compare the dumps, and fail on any difference.

**Done when.** A hand-edited workbook, or a stale one, fails CI.

#### 0.7 Browser test of the published page · M
**Status.** Shipped in 2.3.0 in `tests/browser/`.

**Build.** A Playwright test, run in CI, that checks the following:
- Every tab renders.
- A permalink restores every input exactly.
- The console shows no errors.
- **The page makes zero network requests** beyond loading its own file. This
  turns a README promise into an assertion.
- axe-core finds no serious accessibility violations. axe is a CI-only
  dependency and is not shipped in the page.
- The page is under a weight budget of 350 KB (263 KB in 2.2.0, about
  337 KB in 2.3.0).

**Done when.** Breaking any one of those fails the build.

#### 0.8 Split `gaia.js` into modules · M
**Status.** Shipped in 2.3.0 as the modules in `web/js`, and a test keeps every
source file below 600 lines. The page was redesigned in the same release, so it was not compared with
the old page as this step foresaw. Links and portfolios of 2.2.0 still open.

**Why.** In 2.2, `gaia.js` was one 80 KB file holding eight sub-applications.

**Build.** Move the code into `web/js/{util,engine,estimate,models,charts,compare,portfolio,act,ui}.js`,
concatenated in a fixed order by `build_site.py`. No bundler and no new
dependencies. The output stays one file.

**Done when.** The generated `index.html` is functionally identical (step 0.7
passes) and no source file exceeds about 600 lines.

#### 0.9 Contributor rails · S
**Status.** Shipped in 2.3.0. The form for a measurement receipt is there. How a
receipt enters the table is open (step 5.2).

**Build.**
- A `Makefile` with `make build`, `make test` and `make check`.
- A pre-commit hook that rebuilds the artifacts.
- `CONTRIBUTING.md` covering the data workflow, the P1 checklist and the
  version rules.
- GitHub issue forms for *new model row*, *factor correction* and
  *measurement receipt* (step 5.2). Source and vintage are required fields.
- A PR template with a P1–P7 checklist.

**Done when.** An outside contributor can add a sourced model row without
asking anyone how.

---

## Phase 1: Fresh and wider evidence (2.6.0)

*Goal: close gaps 3, 9 and 10 from COMPARISON.md, and cover the regions where
AI is actually hosted.*

#### 1.1 Grid refresh and a staleness gate · M
**Status.** Partly shipped in 2.3.0: the gate for grid factors. The build
prints a note when a factor is older than 18 months, counted from the end of
its year, and stops when it is older than 36. All 20 regions get the note.
Missing are the refresh, which 2.3.0 did not attempt, the `stale_reason`
exception and a date for the facility profiles. Both tools show the year of a
grid factor, not its age.

**Build.** Refresh `regions.csv` to 2025 data from Ember's Global Electricity
Review 2026 release. Add a **staleness gate** to the build:
- It warns when any factor's vintage is more than 18 months old at release.
- It fails at 36 months unless the row carries a written `stale_reason`.
- The page and the workbook show the age of each factor next to it.

**Done when.** The refresh is shipped, or the failed attempt is recorded in
the CHANGELOG, as the rule in COMPARISON.md gap 10 requires. After that, stale
data can no longer ship silently.

#### 1.2 Regions where AI is actually hosted · M
**Status.** Open. For 18 of the 20 present regions the source of the off-site
water factor is missing as well.

**Why.** The 20 regions include no African country and only one Latin
American one, yet Kenya's roughly 90%-renewable grid and South Africa's
coal-heavy one both host cloud capacity. US grids differ several-fold from one
sub-grid to another.

**Build.** Extend `regions.csv` to at least 60 countries and zones, each with
its own source and vintage:
- **Africa:** South Africa, Kenya, Nigeria, Egypt, Morocco, Ghana
- **Latin America:** Mexico, Chile, Colombia, Argentina
- **South-East Asia:** Indonesia, Malaysia, Thailand, Vietnam
- **Gulf:** Saudi Arabia, Qatar, Israel
- **Oceania:** New Zealand
- **The rest of the EU**
- **Major US balancing areas**

EWIF gets the same treatment where it can be sourced. Where it cannot, the row
carries the global EWIF with widened bounds, and its `basis` says so.

**Done when.** Every country that hosts a hyperscale cloud region has a row.

#### 1.3 Cloud region codes → grid zones · M
**Status.** Open.

**Why.** Users know `aws:eu-west-3` or `gcp:europe-west1`. They do not know
their grid zone.

**Build.** Add `data/cloud_regions.csv` with columns `provider, region_code,
city, country, grid_zone, provider_cfe_pct, source`. It covers AWS, Azure, GCP
and OCI, and major API providers' disclosed serving locations where published.
Google's published per-region carbon-free-energy percentage fills
`provider_cfe_pct`, which is market-side context shown beside, never instead
of, location-based CI (P6). The estimator gets a "cloud region" picker that
sets the region.

**Done when.** Every public region code of the four clouds resolves to a
sourced grid row.

#### 1.4 Water stress (AWARE) · M · closes gap 3
**Status.** Open.

**Build.** Add an `aware_cf` column and its source (WULCA AWARE, Boulay et al.
2018) to `regions.csv`. Report **stress-weighted water (m³ world-eq)** beside
raw litres. Flag hosting where AWARE is above 10 in the result and in the
portfolio. The limitation is written into §10: country-level factors are
coarse, and basin-level factors are better.

**Done when.** Water appears as volume and as stress-weighted volume, with the
flag, in all three engines.

#### 1.5 Benchmark importers: the first current T3 rows · L · closes gap 9 (first pass)
**Status.** Open.

**Build.** Two scripts:
- `tools/import_mlenergy.py`, for the ML.ENERGY leaderboard
- `tools/import_aienergyscore.py`, for AI Energy Score

Each maps benchmark entries to model rows and applies the serving-stack
correction S at import (both benchmarks are GPU-only). It writes the values as
T3 with the benchmark release, hardware and configuration in `basis` and
`source`. The importers are deterministic and their output is reviewed like
any other data PR.

**Done when.** Every current open-weight row that either benchmark covers is
T3 instead of T4. The CHANGELOG reports the new tier mix.

#### 1.6 Hardware table (data only) · S
**Status.** Open.

**Build.** Add `data/hardware.csv` with columns `accelerator, precision,
peak_flops, tdp_w, flops_per_joule, source, vintage`. It covers H100 BF16 and
FP8, H200, B200 FP8 and FP4, MI300X, L40S, the TPU generations with public
specifications, and a consumer GPU and Apple silicon for local serving. In 2.6
it is reference data only. Step 3.5 uses it to re-anchor the physics model,
and step 5.2 uses it for the physics gate.

#### 1.7 Model aliases · S
**Status.** Open. The import of step 2.1 compares cleaned model names and asks
the user when none matches exactly.

**Build.** Add `data/model_aliases.csv` mapping API model identifiers, dated
snapshots and marketplace names (Bedrock, Vertex, Azure, OpenRouter) to
database rows. Patterns are anchored regular expressions, and a test ensures
that no identifier maps to two rows.

**Done when.** Phase 2 importers can resolve real usage exports without asking
the user to match models by hand.

#### 1.8 Source watcher: robots propose, humans source · M · closes gap 10
**Status.** Open.

**Build.** A scheduled GitHub Action runs monthly. It checks the upstream
sources for new releases: Ember, Uptime, ML.ENERGY, AI Energy Score, and
Hugging Face model cards from tracked organisations. It then opens one issue
listing what is due for refresh. **It never writes a number.** P1 requires a
person to read the source.

**Done when.** The twice-yearly review in FRAMEWORK.md §9 starts from an
automatically generated worklist.

---

## Phase 2: Real usage in, conforming reports out (2.3.0 and 2.7.0)

*Goal: go from "estimate a hypothetical workload" to "assess what we actually
used, and produce the report", in under 15 minutes.*

#### 2.1 Usage import in the browser · L
**Status.** Partly shipped in 2.3.0: OpenAI and Anthropic usage exports,
OpenTelemetry GenAI spans, and the column mapper. Cached input tokens are used
where the file reports them. Each format is tested with a constructed file.
Missing are a test with a real export, the presets for Bedrock, Azure, Vertex
and Gemini, OpenRouter, LiteLLM, Langfuse and Helicone, the alias table (1.7),
and rows by month: the import scales the period of the file to an average
month.

**Build.** Drag-and-drop CSV and JSON import with versioned presets for these
formats:
- the OpenAI and Anthropic usage exports
- AWS Bedrock token metrics
- Azure OpenAI
- Google Vertex and Gemini
- OpenRouter activity
- LiteLLM spend logs
- Langfuse and Helicone exports
- **OpenTelemetry GenAI semantic-convention spans**
  (`gen_ai.request.model`, `gen_ai.usage.input_tokens`,
  `gen_ai.usage.output_tokens`)

A generic column mapper handles anything else. Where an export reports
**cached input tokens** or **reasoning tokens**, they are used directly. That
makes `c` the *measured* hit rate §4.1 asks for, and it addresses the
"reasoning tokens partly visible" limitation in §10. The output is portfolio
rows grouped by month, model and use case, with models resolved through
step 1.7.

Each preset is tested against a synthetic fixture built from the provider's
documented schema, and each is re-checked at implementation time because these
schemas change. **Files are parsed in the page and never uploaded.**

**Done when.** A real export from each of the first three presets (OpenAI,
Anthropic, OTel) becomes a portfolio in one drop.

#### 2.2 A workbook that takes real usage · M
**Status.** Partly shipped in 2.3.0: each row of the Usage Log has its own
month, region, facility, market factor and cached tokens, and a sheet Inventory
holds up to 40 use cases. Missing is the Import sheet with the alias table.

**Build.** Change the Usage Log to carry region, facility and cache share
**per row**. In 2.2 it used the single region and facility of the Assessment
sheet. Add an Import sheet where a pasted export is mapped through the alias
table with plain lookups, so no Power Query is needed.

**Done when.** A multi-region, multi-month inventory runs entirely in the
spreadsheet, and the cross-check covers the new formulas.

#### 2.3 Python package and command-line tool · M
**Status.** Open. `gaia/engine.py` can be imported from a copy of the
repository. There is no package to install and no command.

**Build.** A pip-installable `gaia` package built on the step 0.3 reference
engine. Commands:
- `gaia assess usage.csv --cloud-region aws:eu-west-1 --out report.json`
- `gaia report report.json --format html|md|json`
- `gaia vectors --check`

It is tested against the golden vectors, so a team can run GAIA monthly in its
own pipeline.

**Done when.** `pip install` followed by one command produces the same numbers
as the page and the workbook.

#### 2.4 A generator for the conforming §8 report · L
**Status.** Partly shipped in 2.3.0: the page writes the seven parts as a page,
PDF, Markdown, CSV and JSON (`schemas/gaia-report.schema.json`), and the
workbook has a sheet Report. The report names what is missing. The SCI score
and the scope of each deployment are in it. Missing are the command line and
the checklist of step 6.2.

**Build.** A report generator shared by the web page and the CLI. It fills all
seven §8 sections from the portfolio:
- the inventory and its boundary
- intensities, with dual carbon and tier labels
- totals
- grade and frugality flag
- a data-quality statement: the share of results in each tier and a
  generated plan for moving rows up a tier
- mitigation commitments
- factor vintages

It also adds the SCI restatement and the GHG Protocol scope mapping. Output
formats are print-ready HTML (the browser prints it to PDF), Markdown, and JSON
validated by a published schema (`schemas/gaia-report.schema.json`).

**Done when.** A report produced from a usage export passes the step 6.2
self-declared checklist with no hand edits.

#### 2.5 Exports for reporting frameworks · M
**Status.** Open. The report of step 2.4 has the SCI score and the scope of
each deployment path. The tables per framework do not exist.

**Build.** Machine-readable tables that follow the COMPARISON.md §3 mapping:
- ESRS E1 and E3 datapoints, keyed to EFRAG's datapoint list. The ESRS are
  being simplified, so the exports track the set that is in force.
- GRI 302, 303 and 305 content-index rows
- the quantitative fields of CDP's climate and water questionnaires
- GHG Protocol Scope 2 and Scope 3 Category 1 line items
- an SCI score

Every export repeats the §2.1 note that the boundary is truncated.

**Done when.** Each export traces cell by cell to a GAIA output. That is P1,
and it is also the "no goal-washing" rule in COMPARISON.md §2.

#### 2.6 Frugality with evidence, and a right-sizing kit · M
**Status.** Partly shipped in 2.3.0: an open question gives "Not assessed"
instead of a pass, each question has a field for evidence, and the report
counts the use cases that pass the right-sizing question without a note.
Missing are a date for each answer, the right-sizing record, the kit, and the
label "F0 (unevidenced)".

**Why.** In 2.2, F0 was three unchecked yes/no answers.

**Build.** Each of the three §5.3 questions gets an evidence field (text or a
link) and a date. The right-sizing question requires a **right-sizing
record** with these fields:
- the candidate smaller model
- the task sample and its size
- the quality metric and the acceptance threshold
- the result and the date

A flag without evidence shows as "F0 (unevidenced)". The kit consists of a
workbook sheet and `docs/right-sizing.md`, which describe how to run the
comparison. GAIA does not judge quality. It requires the evaluation to be
written down, which is what AFNOR SPEC 2314 asks for.

**Done when.** Every F0 in a generated report can be traced to a dated
evaluation.

#### 2.7 Change analysis: rebound becomes measurable · M · closes gap 8
**Status.** Open.

**Build.** Decompose the change in energy and carbon between two periods into
four effects, using additive LMDI-I (Ang 2004, 2005):
- **activity:** volume
- **mix:** the model and task structure
- **intensity:** energy per request
- **grid:** CI

LMDI leaves no residual term and needs only logarithms, so it fits in a
spreadsheet. The Change Analysis output reads like this: *"Carbon rose 21%.
Volume grew by 80% and added 65 points, energy per request fell by 30% and took
off 39, the grid improved by 4% and took off 5."* That is the rebound effect,
stated as a number instead of an annotation.

**Done when.** The Usage Log produces the decomposition, and the effects add up
exactly to the total change. That identity is a test.

#### 2.8 Explain every number · M
**Status.** Partly shipped in 2.3.0: the estimator lists every factor behind a
result with its value, bounds, evidence and source, and the Engine sheet shows
each step with its equation. Missing are the trace returned by the engine and a
way to open it from any number.

**Build.** The engine returns a **trace**: each step of the derivation with its
equation reference (§4.x), input values, bounds, tier, source and vintage.
Every result on the page opens its trace, and the workbook's Engine sheet gets
a matching "why" column.

**Done when.** Any number on screen can be followed back to a row in `data/`
in two clicks.

---

## Phase 3: Honest numbers, probabilistic GAIA and physics model v2 (3.0.0, methodology)

*Goal: replace "the band is energy-dominated and factor uncertainty is
disclosed but not compounded" (§4.5) with an uncertainty model that is
complete, still works in a spreadsheet, and tells the user what to do next.
Every step in this phase needs a DECISIONS.md entry.*

#### 3.1 A closed-form lognormal uncertainty model · L
**Status.** Preview in 2.3.0, in all three engines. It moves each factor alone
to its low and its high value and adds the log-ratios in quadrature, below and
above the central value apart. That covers k, the sum of the two water paths
and an unknown region, without Fenton–Wilkinson. Open for 3.0 are the choice
between the two methods, the decision entry, and the new text of §4.5 and §10.

**Build.** Treat every factor as lognormal: model energy, PUE, CI, WUE, EWIF
and the embodied adder. Each factor's median is its central value, and its σ
comes from its stored bounds.
- **Reading of the bands.** A tier band is read as a 90% interval, which is
  "very likely" in the IPCC calibrated vocabulary: σ = ln(band) / 1.645.
  Record that choice in DECISIONS.md.
- **Products.** Carbon is a product of factors (E × PUE × CI × Q), so the log
  variances add exactly: σ² = Σσᵢ².
- **Water.** Water is a sum of two lognormal paths. It is combined by
  Fenton–Wilkinson moment matching (Fenton 1960), which takes about six
  spreadsheet cells.
- **Excel functions.** Only `EXP`, `LN`, `SQRT` and `NORM.S.DIST` are used.

The interval becomes complete rather than energy-only, and §4.5 and §10 are
rewritten to match.

**Done when.** All three engines produce identical σ values, and the step 3.8
Monte Carlo check confirms them.

#### 3.2 Probabilistic grades · M
**Status.** Preview in 2.3.0 in the estimator and on the Assessment sheet. The
test checks that the probabilities add up to 1. Missing are portfolio, report
and the row for a grade that is not resolved.

**Build.** P(grade) = Φ((ln b_upper − ln E)/σ) − Φ((ln b_lower − ln E)/σ), for
each A–E band. The letter is still the grade of the central value, so there is
no discontinuity with 2.x. It is now shown with its confidence.

**Worked example.** GPT-5.6 Sol (frontier class anchor) on the Standard
profile, with the facility unknown, has a central value of 0.50 Wh, which is a
B. In the preview its 90% interval is 0.17–1.57 Wh, and the grade reads
**B: 62% B, 22% A, 16% C or worse**.

The §5.4 guidance gains a row: when no grade reaches 50%, the grade is **not
resolved**, and the first action is levers 8 and 9 (get better data), not
re-architecture.

**Done when.** Grade probabilities appear in the estimator, portfolio, report
and workbook, and they sum to 1 (a test).

#### 3.3 Uncertainty budget and value of information · M
**Status.** Preview in 2.3.0: the estimator shows the budget of the carbon
result, and the Act page and the Mitigation sheet say how far levers 8 and 9
would narrow the energy interval. Missing are the budget of the other results
and the ranking.

**Build.** Each factor's share of the log-variance, in the style of a GUM
uncertainty budget (JCGM 100:2008), plus a "what would narrow this" line.

**Worked example (same case, carbon, hosted in the United States).**
- The budget is **model energy 93%, PUE 5%, k 1%, grid CI 1%**.
- A provider disclosure (T4 → T2) would shrink the interval from **×/÷3.1 to
  ×/÷1.6**, and the budget becomes model 65%, PUE 25%, k 7%, CI 3%.
- For an open-weight deployment, metering (T4 → T1) gives **×/÷1.3**, and
  **PUE becomes the dominant uncertainty at 58%**.
- With the region unknown, the grid carries 86% of the uncertainty and the model
  14%. The first number to obtain is then the region.

So the budget also names the next number to obtain. After metering it is the
host's measured PUE.
Levers 8 and 9 now carry an effect size in the same currency as every other
lever.

**Done when.** Each result shows its budget, and the Act tab ranks
"improve data" actions by how much they narrow the interval.

#### 3.4 Comparisons that account for shared error · M
**Status.** Preview in 2.3.0 on the page: Compare gives the chance that an
option emits less carbon. What both options share, such as the same model,
region or facility, cancels out. Two different model rows count as independent
until step 3.5 supplies the split, and two rows on the same anchor give 50%.
Pairs whose figures rest on different evidence show "not comparable" instead of
a chance. The workbook shows only whether the ranges of energy per request
overlap.

**Why.** Most of a T4 row's ×/÷3 comes from the hardware constant and the
utilisation assumption, and every physics-derived row shares those. So the
*ratio* between two physics rows is known much better than either value.
Two rows that share a class anchor are identical by construction.

**Build.** Split σ_T4 into a **shared** part (η_hw, u) and a **row-specific**
part, with the split taken from step 3.5. The Compare tab then states
P(option B uses less than option A) using that correlation structure.
- **Example.** Gemma 4 12B against Gemma 4 31B is about **84%** if the two
  rows are treated as independent. It is **above 99%** once their shared
  hardware error is recognised. That figure assumes an illustrative
  row-specific spread of ×/÷1.5, which step 3.5 will calibrate.
- **Pairs sharing an anchor** read **"indistinguishable: nothing published
  separates these"**, which is exactly the §10 limitation, now visible at the
  moment of choice.

**Done when.** Every pairwise comparison shows the probability, and two rows
sharing an anchor always show 50% with the explanation.

#### 3.5 Calibrate the physics model against measurements; re-anchor the hardware · L · closes gap 11
**Status.** Open.

**Build.** Write `tools/calibrate.py`, which does the following:
- It regresses every measured value (the T2 and T3 rows, the step 1.5 imports
  and the step 5.2 receipts) against the T4 prediction for the same model.
- It reports the bias (the geometric mean of measured ÷ predicted) and the
  spread (the geometric standard deviation).
- It splits the spread into shared and row-specific parts, which step 3.4
  needs.

The ×3 band then rests on evidence rather than assumption. It is kept if the
evidence supports it and changed only through a DECISIONS.md entry. At the same
time, re-anchor η_hw and u against `hardware.csv` and published serving
utilisation, as **versioned constants**. The calibration report is regenerated
in CI, and a fitted band that drifts beyond a threshold opens a methodology
review.

**Done when.** `docs/calibration.md` shows the residual plot and statistics,
and the T4 constants cite it.

#### 3.6 Long-context attention and an evidence-based k · M
**Status.** Open. `data/constants.csv` records k = 10 with bounds of 5 and 20
and says that no measurement is cited for the central value.

**Why.** The physics model counts 2N FLOPs per token. At long contexts, which
are now normal for agents and RAG, attention adds 2·n_layer·n_ctx·d_attn per
token (Kaplan et al. 2020). For models with sliding-window, grouped-query
(GQA) or latent (MLA) attention the extra cost is smaller, but it is not zero.

**Build.** Record `n_layers`, `d_model` and `attention_type` in `models.csv`
for open-weight rows, read from their published configurations. Apply the
term for contexts above a documented threshold. Re-estimate the prefill ratio
k (fixed at 10 today, with a range of 5–20 that has no citation) from the measured
prefill/decode splits in the step 1.5 and step 5.1 data.

**Done when.** Long-context T4 estimates include attention, and k carries a
source.

#### 3.7 Method versioning · M
**Status.** Open. A report records the version and date of GAIA. No engine can
run an older method yet.

**Build.** Every assessment records a `method_version` and a `data_version`.
The engines can run the 2.x method on request (`--method 2`, or a hidden
workbook switch). The 2.x golden vectors keep passing, so an assessment from
2026 still reproduces exactly in 2028.

**Done when.** `engine-v2.json` and `engine-v3.json` both pass on the 3.0
code.

#### 3.8 A Monte Carlo cross-check (tests only) · S
**Status.** Shipped in 2.3.0 in `tests/test_properties.py`, for the method of
the preview. The allowed distance to the sampled percentiles is 10% for a
bound, 20% when the region is not known, and 25% when an entered embodied
share lies far above its usual range.

**Build.** Draw 100,000 samples per case (seeded, stdlib) and compare the
percentiles with the closed-form results of step 3.1, especially the
Fenton–Wilkinson water sum. The tolerance is recorded in the test.

**Done when.** The closed-form approximations are demonstrated in the test
suite, not just assumed.

**Release gate for 3.0.**
- One DECISIONS.md entry per methodology change.
- Both vector sets pass.
- The Monte Carlo check passes.
- CHANGELOG shows side by side how the grades of the worked examples moved.
- A "what changed for my assessment" note is published for existing users.

---

## Phase 4: Workloads as they really run (3.1 additive, 4.0 methodology)

**Status.** Every step of this phase is open.

#### 4.1 Workload graph: pipelines of stages · L · 3.1
**Build.** A use case becomes a list of **stages**. Each stage has a model,
calls per task, a token profile and a cache share, and the stages are summed.
This is the existing §4 equation applied to several calls, so no new physics
is involved. It covers:
- **RAG:** embed the query, re-rank, generate
- **Routers:** a classifier, then the large model on a fraction p of requests
  and the small model on 1 − p
- **Guardrails:** a moderation call per request
- **Cascades**

The per-task-outcome unit R4 becomes computable. The workbook gets a Pipeline
sheet with up to N stage rows per use case.

**Done when.** A router pipeline and a RAG pipeline reproduce their hand
calculations in all three engines.

#### 4.2 Agent loops · M · 3.1
**Build.** An agent runs n steps over a base context c₀. Each step adds Δ
tokens of tool output and model output. Total input is therefore
**n·c₀ + Δ·n(n−1)/2**, which grows quadratically with the number of steps.
Inputs: steps, c₀, Δ, output per step, cache share, retry rate, parallel
sub-agents, and success rate p. The output is energy **per successful task**:
E ÷ p for independent retries. Failed runs count, because reliability is an
environmental lever. This makes three things quantifiable:
- context compaction (resetting the context every m steps)
- prompt caching, which becomes the largest single lever for agents
- the point at which input processing overtakes generation

**Done when.** The estimator has an "Agent" mode, and the lever catalogue gains
"compact agent context", with a computed effect and a cited basis.

#### 4.3 Modalities · L · 4.0
**Build.** New functional units and task classes, each with bands anchored to
published measurements (AI Energy Score tasks; Luccioni, Jernite & Strubell
2024):
- **image generation:** per image
- **speech recognition:** per audio minute
- **speech synthesis:** per character or per minute
- **embeddings:** per 1M tokens
- **video generation:** per second

The rows go in a new `models_media.csv`. **No modality ships without sourced
bands (P1).**

**Done when.** At least image generation, speech recognition and embeddings are
graded, and each band cites its anchor.

#### 4.4 Carbon-aware timing: hourly profiles, and marginal where sourced · L · 4.0 · closes gap 2
**Build.** Add `data/ci_profiles/<zone>.csv`: typical-day profiles of 24 hours
× 12 months from openly licensed hourly data. The optional hourly mode
quantifies lever 7 in the user's own numbers ("moving this batch job to
02:00–06:00 cuts its carbon by X%"). Marginal intensity is used only where a
redistributable, sourced dataset exists, and the difference between average and
marginal intensity is explained. The annual average stays the default
reporting basis, in line with GHG Protocol location-based accounting.

**Done when.** Lever 7 shows a computed effect for any zone that has a
profile.

#### 4.5 Materials (ADPe) as a fourth metric · M · 4.0 · closes gap 4
**Build.** Abiotic depletion (kg Sb-eq) from Boavizta and EcoLogits factors,
tier-labelled, **reported, not graded**. It is grouped with carbon and water
under P3.

**Done when.** The estimator, the report and the workbook show ADPe with
bounds.

#### 4.6 Fine-tuning and training estimator · L · 4.0 · closes gap 7
**Build.** Upgrade §4.7 to an estimator parameterised on LLMCarbon's approach,
for organizations that fine-tune, covering full fine-tuning against LoRA and
amortisation over tokens served. Training stays **off by default**, and the
GHG Protocol double-counting warning stays.

**Done when.** A fine-tuned open-weight deployment can be assessed from end to
end, with training shown as a separate, optional line.

---

## Phase 5: The metering commons (continuous, from 2.6)

*Goal: turn the 77 current open-weight rows from modelled to measured, and put
market pressure on the closed rows.*

**Status.** Every step of this phase is open. The issue form for a measurement
receipt exists (step 0.9).

#### 5.1 `gaia-meter`, a measurement harness · L
**Build.** `meter/` is a small Python tool with these properties:
- **Workload.** It runs a fixed prompt set, matched to the `grading.csv` token
  profiles, against any OpenAI-compatible local endpoint: vLLM, SGLang, TGI,
  llama.cpp or Ollama.
- **Energy readings.** It reads GPU energy from the NVML total-energy counter
  rather than sampled power, CPU and DRAM energy from RAPL where available,
  and optionally a PDU or wall meter.
- **Concurrency.** It measures at several concurrency levels.
- **Output.** It reports Wh per 1k output tokens at the IT boundary,
  including the idle share.
- **Receipt.** It writes a receipt JSON recording hardware, driver, serving
  engine and version, precision and quantisation, concurrency, and a hash of
  the prompt set.

For the person running it, the result is **T1 for their own deployment**. The
tool wraps ML.ENERGY and Zeus concepts rather than competing with them.

**Done when.** A user with one GPU and a vLLM server gets a receipt in under an
hour.

#### 5.2 From receipts to the database, with a physics gate · M
**Build.** Receipts are submitted by PR into `data/measurements/`. CI does
three things:
- It validates the schema.
- It applies a **physics gate**: the implied FLOPs per joule, 2·N_active·tokens
  ÷ energy, may not exceed the hardware's peak from `hardware.csv`. An
  impossible measurement is rejected automatically.
- It aggregates the receipts into `models.csv` as **T3** for everyone else. A
  community measurement is an independent benchmark for others, not a
  measurement of their own deployment.

Two independent receipts that agree within ×1.3 earn a **replicated** badge.

**Done when.** 10 receipts have been merged and at least 3 replicated.

#### 5.3 Bring your own logs · S
**Build.** Import an existing CodeCarbon `emissions.csv`, Zeus or DCGM log
together with a token count, and get your own T1 figure without running the
harness.

#### 5.4 Utilisation curves and a new lever · M
**Build.** Publish energy per token against concurrency for each measured
model and hardware pair. Users then pick their operating point instead of
assuming u = 0.3. This adds the lever **"raise serving utilisation /
right-size replicas"**, with a measured effect. Idle capacity is waste the
self-hoster controls.

#### 5.5 Provider Disclosure Index · M
**Build.** A per-provider table computed only from public facts already in the
database:
- parameter disclosure
- a full-stack per-request figure with a stated boundary
- water, region and PUE disclosure
- market-based CI
- third-party assurance
- machine-readable publication (step 5.6)

The criteria are published, a right-of-reply process exists, and the wording
contains no adjectives. It is recomputed each release and tracked over time.
This is lever 9 made visible, and the market pressure the framework says is
the only route to closed-row improvement.

**Done when.** The index appears on the page and in the workbook, with its
methodology in `docs/disclosure-index.md`.

#### 5.6 `ai-footprint.json`, an open disclosure format · M
**Build.** A small JSON Schema that a provider can publish at
`/.well-known/ai-footprint.json` or in a model card. It carries per-model
energy per 1k output tokens (central, low, high) with a declared boundary,
plus measurement period, hardware, method, serving regions, PUE, WUE,
market-based CI and assurance. GAIA ingests any valid file as T2 with no hand
copying. A crosswalk maps each field to the EU AI Act Annex XI documentation
items and the GPAI Code of Practice model-documentation form, so that one
publication serves several audiences. It is offered to the Green Software
Foundation's SCI for AI work as a contribution, not kept as a GAIA-owned
standard.

A **procurement kit** comes with it: RFP clauses and a supplier questionnaire
that ask for exactly these fields.

**Done when.** The schema, the validator, the crosswalk and the kit are
published, and one real file (even a self-published example) is ingested
from end to end.

---

## Phase 6: Trust, meaning verifiable, conformant and citable (continuous, from 2.7)

**Status.** Every step of this phase is open. The JSON report of 2.3.0 carries
no hash.

#### 6.1 A reproducibility hash and a Verify tab · S
**Build.** Every report carries a SHA-256 over its canonicalised inputs, data
version and method version. A **Verify** tab takes a report JSON, recomputes
it offline (using SubtleCrypto, with no network), and answers either
"identical" or "these numbers differ".

**Done when.** Anyone can check a published GAIA report without trusting its
author. That is assurance-lite at zero cost.

#### 6.2 Conformance levels and a report label · M · closes gap 5
**Build.** Three levels:
- **Self-declared:** a checklist evaluated automatically from the report. It
  checks that all seven §8 sections are present, the boundary is stated,
  vintages are listed and frugality evidence exists.
- **Peer-reviewed.**
- **Assured:** a third party verifies the tier labels, the boundary and the
  evidence.

The report gets a label in the style of an energy label, as an SVG. It shows
grade and confidence, frugality flag, tier mix, method version and the hash.

**Done when.** The checklist ships as a workbook sheet and a JSON rule set,
and the label renders from any report.

#### 6.3 Standards crosswalks · M · closes gap 1
**Build.** Clause-by-clause conformance tables against ISO/IEC TR 20226:2025
and ITU-T L.1801, and an SCI for AI score export in the Green Software
Foundation format. Each crosswalk records the revision it was checked
against, and the source watcher (step 1.8) tracks new revisions.

#### 6.4 Target pathways · S · closes gap 6
**Build.** A guidance note, plus Usage Log tracking, that links Module A′
intensity targets to absolute SBTi-style trajectories, while keeping clear
that grades are not targets.

#### 6.5 Citable and externally reviewed · M
**Build.**
- A `CITATION.cff` file and a Zenodo DOI for every release.
- A JOSS paper for the software.
- A methods paper on the probabilistic grading and the calibrated physics
  model.
- An external methodology review panel of two to three named reviewers,
  whose reviews are published in `reviews/`.
- An errata page generated from the CHANGELOG corrections.

**Done when.** GAIA can be cited by version, and its method has a published
outside review.

---

## Phase 7: Reach, meaning everywhere decisions are made (continuous, from 2.7)

**Status.** Every step of this phase is open.

#### 7.1 `gaia-otel`: footprint as a production metric · L
**Build.** An OpenTelemetry span processor for Python and JavaScript. It reads
the GenAI semantic-convention attributes on each LLM span and adds
`gaia.energy_wh` (low, central, high), `gaia.carbon_g`, `gaia.water_ml` and
`gaia.tier`. Exports go to the user's own backend: Grafana, Datadog, Honeycomb
or anything that speaks OTel. A Grafana dashboard JSON is included. The
footprint then sits next to latency and cost, and is measured continuously
rather than once a year.

**Done when.** One line of setup in a Python app adds footprint attributes to
every LLM span, and the numbers match the golden vectors.

#### 7.2 A guided first assessment · M
**Build.** A five-screen walk through Ground, Assess, Interpret and Act for
first-time users. It ends in the §8 report. The expert interface stays as it
is.

**Done when.** A new user, observed in testing, goes from opening the page to
holding a report in under 15 minutes.

#### 7.3 Offline-first installable app · S
**Build.** A web manifest and a service worker, so the page installs and works
with no connectivity, which matters for field use. The page still makes zero
external requests.

#### 7.4 Languages · M
**Build.** A string catalogue for the page and the workbook. French comes
first, because of AFNOR, the EU and francophone Africa, followed by Spanish,
Portuguese and German. Numbers and units are formatted for the locale.

#### 7.5 Embeds and badges · S
**Build.** An embeddable `<gaia-estimate>` element and an SVG badge for model
cards and READMEs, for example *"GAIA B (62%) · T3 · Standard workload"*.
Each badge links to the reproducible permalink.

#### 7.6 Case studies and a notebook · M
**Build.** Three worked archetypes, each with a full report: a customer-support
assistant, a coding agent and a document-processing pipeline. Also a
15-minute tutorial and a Jupyter notebook that uses the Python package.

#### 7.7 Practise what we preach · S
**Build.** The page reports its own footprint: its transfer size, and an
estimate from a sourced web-energy model. The step 0.7 weight budget enforces
it.

---

## The first ten moves (start here)

These are ordered so that each move makes the next one cheaper, and so that
something visible ships every few weeks. After 2.5.0 the next ones are 5, 6 and
7. Together they are release 2.6.0.

1. **0.1** Put the constants in `data/constants.csv`. *Done.*
2. **0.2 and 0.3** Add the `VERSION` file, make the engine a module, and
   promote the Python reference. *Done.*
3. **0.4 and 0.5** Add the golden vectors, and the properties as tests
   (P3 becomes executable). *Done.*
4. **0.7** Add the browser test, including the zero-network assertion. *Done.*
5. **1.1** Refresh the grid to 2025 data and add the staleness gate. *The gate
   is done, the refresh is open.*
6. **1.2 and 1.3** Add the African, Latin American, Asian and Gulf regions,
   and the cloud-region-code map. *Open.*
7. **1.5** Import ML.ENERGY and AI Energy Score. This produces the first
   *current* T3 rows. Start 5.1 alongside it. *Open.*
8. **2.1** Import usage in the browser, starting with the OpenAI, Anthropic
   and OTel presets. *Done for these three, without a test on a real export.*
9. **2.4** Build the generator for the conforming §8 report. *Done in the page
   and the workbook. The command line is open.*
10. **3.1–3.3 as a labelled preview.** Show probabilistic grades and the
    uncertainty budget as a preview, so users can react before
    3.0 fixes the method. *Done, with 3.4.*

---

## Evidence that needs a person

No script can settle these questions. Each needs somebody who reads the source,
or who decides a rule and records it in DECISIONS.md. Until then the tables keep
their present values. An answer can be sent as an issue or a pull request, with
the source. The refresh of the grid factors (step 1.1) needs a reader as well.

| | Question | Where it matters | What would settle it |
|---|---|---|---|
| 1 | Which rule puts a model in Frontier, Mid, Small or Tiny? | The class alone sets 37 of the 39 current placeholders. GPT-5.6 Terra is Mid and gives 0.126 Wh and grade A on the default request; as Frontier it would give 0.504 Wh and grade B. Open models of 2.7 to 3 billion parameters stand in Small (SmolLM3-3B, Jamba2 3B, LFM2.5-2.6B) and in Tiny (Llama 3.2 3B, Ministral 3 3B, Granite 4.2 3B). Llama 4 Maverick with 400 billion is Mid, Command A+ with 218 billion is Frontier. | A written rule that anybody can check, applied to all rows |
| 2 | How were the class anchors derived? | 1.20, 0.80, 0.30, 0.12 and 0.05 Wh per 1,000 output tokens set 41 of the 42 placeholders; GPT-5 has 1.0. FRAMEWORK.md §4.5 names two published figures per prompt, 0.24 and 0.34 Wh, and no calculation from them. | The calculation with its token counts, or new anchors with a source |
| 3 | Does the physics formula hold for sparse models? | DeepSeek-R1 is stored at 3.0 from a benchmark, DeepSeek-V3.2 at 0.083 from the formula. Both activate 37 billion parameters. The values are 36 times apart and the bounds do not overlap. Of the 77 current derived rows, 39 are sparse. The two dense rows with a benchmark agree with the formula. | Reading the serving setup and boundary in arXiv:2505.09598, or metering a sparse model |
| 4 | What do the two T2 rows stand for? | OpenAI did not state the boundary of its 0.34 Wh. Both rows describe a mix of models and stand in the class Frontier. The Gemini row quotes 0.03 g CO2e for 0.24 Wh, which is 125 g/kWh, and does not say whether that is location-based. | A statement by the provider, and a decision on a class for fleet averages |
| 5 | How many tokens stand behind the benchmark rows? | No T3 row records them. The quoted energy divided by the stored rate gives 4,667 output tokens for GPT-4o mini, 4,280 for o3 and 2,000 for Claude 3.7 Sonnet. GPT-4o mini is stored below GPT-4o although its quoted figure is higher, and 1.4 Wh per medium query fits its band only above about 1,560 output tokens. | The token counts of the prompts in arXiv:2505.09598 |
| 6 | Should o3-deep-research inherit the figure of o3? | It is a placeholder at 1.2, while o3 has a benchmark at 5.0. On the Reasoning profile that is 6.05 against 25.2 Wh. | A rule for variants of a model with a benchmark |
| 7 | What is the source of the off-site water factor? | It is recorded for Global average and United States and missing for the other 18 regions. On the default request this factor sets 71% of the water. | The table in Macknick et al. (2012) and the generation mix of each region, or another source per region |
| 8 | Which reports and years stand behind the facility profiles? | No profile has a date. The cited text gives a WUE of about 0.20 where the table has 0.25, and names no water figure for the two profiles at 1.80. The default profile has a PUE of 1.20, called a weighted assumption, and the weights are not given. | The reports with year and page, and the weights |
| 9 | Is the serving-stack factor S 1.7 or 1.6? | (58 + 25 + 10) ÷ 58 is 1.60. 1 ÷ 0.58 is 1.72 and contains the facility overhead that PUE adds again. S enters all 82 derived rows and two benchmark rows. The difference is about 6%. | Reading the breakdown in arXiv:2508.15734 |
| 10 | What date does the column `vintage` give? | In 123 of 134 rows it repeats the release date of the model, so it does not date the figure. | The date of the source for each row |
| 11 | When does a row become legacy? | Llama 3.2 1B and 3B (September 2024) are current, and Llama 3.3 70B (December 2024) is legacy. All 8 rows with a benchmark are legacy. Mistral AI has retired Devstral 2 and Devstral Small 2 in its API and has deprecated Mistral Large 3 and Mistral Medium 3.5 there since 31 October 2026 ([its list](https://docs.mistral.ai/models), read on 1 January 2027). All four are current. | A written rule, applied to all rows |
| 12 | Where exactly is the source of a row? | 55 different entries cover 134 rows, and none is a URL. GPT-5 and Llama 3.1 405B cite FRAMEWORK.md. | A URL and the date of reading for each row |
| 13 | How much do levers 2 and 7 save? | Lever 2 says that a reasoning budget recovers most of a gap of about 30 times and gives no figure for it. Lever 7 (batching) has no effect size at all. | A measurement with and without the budget, and one at several batch sizes |
| 14 | What supports k = 10? | Neither the central value nor the range of 5 to 20 has a citation. For 20,000 input and 500 output tokens, k = 5 gives 80% more energy and k = 20 gives 40% less. | A measured split between input and output (step 3.6) |
| 15 | Should embodied carbon depend on the grid? | It is a share of location-based carbon. The same hardware therefore gets 23.6 times more embodied carbon in India than in Sweden. | A method that starts from the hardware, and a decision, because it changes results |
| 16 | Why do two rows have bounds wider than their tier? | Gemini (Apps median prompt) and GPT-4.1 nano do not say why. ChatGPT (fleet average), GPT-4o and GPT-4o mini, which are wider as well, do. | The reason in the row, or the bounds of the tier |
| 17 | Which article of the EU AI Act asks for energy documentation? | The tables name Art. 53(1)(a) with Annex XI. Until 2.2 they also named Art. 40, 51 and 95. The text of the Regulation was not read for this release. | Reading the Regulation in the Official Journal |
| 18 | Do the numbers from the official pages hold? | 38 context windows and 9 parameter counts in `models.csv` come from automated readings of the official pages, and no person has confirmed them. Of the counts that these readings changed, three set an energy figure: Granite 4.2 30B at 0.067, Qwen3 32B at 0.074 and Mistral Medium 3.5 at 0.29 Wh per 1,000 output tokens. Two more counts are open. NVIDIA states 3.5 billion active parameters for Nemotron 3 Nano on the model card and 3.2 billion, or 3.6 with the embeddings, in its report, and the table has 3. Mistral AI states 6.5 billion for Mistral Small 4 on the model card and 6 billion in the announcement, and the table has 6. The readings left out the models that the table calls closed. Mistral Medium 3.5 was one of them, although its weights are published. For the others software found no published weights under their names, and their context windows are still not compared with the rule of FRAMEWORK.md §4.5. | A person who opens the addresses in `evidence/model-cards-2026-12-30.csv` and finds the same values there, a choice between the counts of NVIDIA and between those of Mistral AI, and a reading of the closed rows |
| 19 | What exactly do `released`, `architecture` and the parameter counts record? | Some rows have the day of the announcement, others the day on which the weights came out. Five release dates in `evidence/` are open for this reason. Five Qwen models stand as dense, although three of four layers are linear attention. Olmo Hybrid 7B is built the same way and stands as hybrid. LFM2.5-2.6B stands as dense, and its maker calls it hybrid. Some parameter counts are the number in the name of the model, others the count on its card. EuroLLM-22B stands with 22 billion, and its card says 22.6. Llama 3.2 1B stands with 1, and its card says 1.23, which would raise its energy figure from 0.0022 to 0.0028 Wh per 1,000 output tokens. | A written rule, applied to all rows |
| 20 | Which rule sets the bounds of a grid factor? | `regions.csv` holds a low and a high value for each grid, and no document says how they were found. The preview of the interval uses them. | A written rule, for example the lowest and the highest value of the last years in the same source, applied to all rows |

---

## What GAIA will not do

These are deliberate, and each one has a reason.

- **No composite score, ever.** DECISIONS.md explains why the v1 scores were
  removed. Probabilistic grades are still grades, and the (grade, flag) pair is
  still the result.
- **No LLM-estimated numbers in `data/`.** Automation may *propose* sources to
  check (step 1.8). A person reads the source and writes the value. P1 has no
  exception for convenience. The numbers of question 18 above were entered
  before a person had read them. DECISIONS.md says why and how they are marked
  until somebody confirms them.
- **No backend that holds user data.** The page makes zero requests, the CLI
  runs locally, and the SDK exports only to the user's own telemetry.
- **No offsetting claims.** Market-based CI is shown beside location-based,
  never instead of it (P6). GAIA will never print "carbon-neutral AI".
- **No "AI for good" benefit scoring.** It is out of scope, for the same reason
  ISO/IEC TR 20226 leaves it out. The frugality flag is where cost meets
  purpose.
- **No grades on carbon or water.** They are properties of the region and the
  facility (P3). Grading them would grade the wrong decision.
- **No unlicensed data.** A dataset GAIA cannot redistribute is a dataset GAIA
  does not ship.

---

## Success measures

| Measure | 2.2.0 | 2.5.0 (today) | Target at 3.0 | Target end of 2027 |
|---|---|---|---|---|
| Current rows that are **not** T4 | 2 of 118 (2%) | 2 of 118 (2%) | ≥ 30% | ≥ 50% |
| Current open-weight rows with a benchmark or accepted receipts (T3) | 0 of 76 | 0 of 77 | ≥ 50% | ≥ 80% |
| Median high ÷ low interval, current rows | ×9.2 | ×9.1 | ≤ ×6, **reached through evidence, not by narrowing assumptions** | ≤ ×4 |
| Age of the oldest grid factor at release | 2024 data | 2024 data | ≤ 18 months | ≤ 18 months |
| Countries and zones, plus cloud-region codes resolved | 20 (none in Africa) / 0 | 20 (none in Africa) / 0 | ≥ 60 / all four major clouds | ≥ 80 / + API providers |
| Constant literals outside `constants.csv` | many (k alone: 8) | none in the calculations | 0 | 0 |
| Engines tested against the published vectors | no vectors | 3 internal | 3 internal + CLI | + ≥ 1 external tool |
| Time from a usage export to a conforming §8 report | not possible in-tool | possible in the browser, not timed | < 15 min | < 10 min |
| Community measurement receipts (replicated) | 0 | 0 | ≥ 25 (≥ 5) | ≥ 100 (≥ 25) |
| Providers publishing machine-readable footprint data | 0 | 0 | the format is published | ≥ 1 |

The counts leave out the row for a user's own figure.

---

## Risks and how the plan handles them

| Risk | Mitigation |
|---|---|
| **The plan is large for one maintainer** | Every step ships on its own; the first ten moves deliver visible value early; Phase 0 contributor rails and step 1.8 automation cut the per-release cost |
| **Spreadsheet function support** (`NORM.S.DIST` in LibreOffice, Google Sheets, and the `formulas` evaluator used in CI) | The preview of 2.3.0 uses the older name `NORMSDIST`. LibreOffice and the `formulas` evaluator calculate it. A run in Excel and Google Sheets is open. If it fails, fall back to a polynomial approximation of Φ in plain arithmetic (Abramowitz & Stegun 26.2.17), which is portable and deterministic |
| **Usage export schemas change** | Presets are versioned fixtures; the generic column mapper is always available; a failing preset degrades to manual mapping, never to a silent wrong number |
| **Bad or gamed community measurements** | The physics gate against hardware peak, replication badges, human review, and receipts that record the full configuration |
| **Reputational or legal pushback on the Disclosure Index** | Public facts only, published criteria, right of reply, no adjectives, and a history kept per release |
| **Engines drift as the method grows** | Golden vectors per method version, the Monte Carlo cross-check, and the rule that anything not spreadsheet-tractable stays out of the core |
| **Licensing of new datasets** (hourly CI, AWARE, benchmarks) | A licence column in every new table; the build refuses data without one |
| **3.0 changes grades users have already reported** | Method versioning (step 3.7) keeps old assessments reproducible; the release ships a "what changed for my assessment" note |

---

## Traceability: every known gap maps to a step

| Source | Gap or limitation | Closed by |
|---|---|---|
| COMPARISON §4 #1 | Formal standardisation | 6.3 |
| COMPARISON §4 #2 · FRAMEWORK §10 | Hourly or marginal grid carbon | 4.4 |
| COMPARISON §4 #3 · FRAMEWORK §10 | Water-stress context | 1.4 |
| COMPARISON §4 #4 | Multi-criteria (materials) | 4.5 |
| COMPARISON §4 #5 | Assurance pathway | 6.1, 6.2 |
| COMPARISON §4 #6 | Target-setting pathways | 6.4 |
| COMPARISON §4 #7 | Training-phase depth | 4.6 |
| COMPARISON §4 #8 · FRAMEWORK §10 | Rebound effects | 2.7 |
| COMPARISON §4 #9 | Independent per-inference measurement | 1.5, 5.1–5.4 |
| COMPARISON §4 #10 · FRAMEWORK §10 | Factor and coverage currency | 1.1, 1.8 |
| COMPARISON §4 #11 · FRAMEWORK §10 | Hardware drift in the T4 anchor | 1.6, 3.5 |
| FRAMEWORK §4.5 | Factor uncertainty disclosed, not compounded | 3.1, 3.8 |
| FRAMEWORK §10 | Class anchors do not distinguish models | 3.4, 5.5, 5.6 |
| FRAMEWORK §10 | Reasoning tokens only partly visible | 2.1 (metered reasoning tokens) |
| FRAMEWORK §5.3 | Frugality answers are unevidenced | 2.6 |
| Not yet recorded | Agent and long-context workloads | 3.6, 4.1, 4.2 |
| Not yet recorded | Non-text modalities | 4.3 |
| [Evidence that needs a person](#evidence-that-needs-a-person) | Values and rules without a recorded source | each row of that table; 1.1, 1.2, 1.5, 3.5 and 3.6 help |

---

## References for the methods this plan introduces

- Ang, B. W. (2004). Decomposition analysis for policymaking in energy: which is
  the preferred method? *Energy Policy* 32(9). And Ang (2005), The LMDI approach
  to decomposition analysis: a practical guide, *Energy Policy* 33(7). Used in
  step 2.7.
- Boulay, A.-M. et al. (2018). The WULCA consensus characterization model for
  water scarcity footprints (AWARE). *Int. J. Life Cycle Assessment* 23. Used
  in step 1.4.
- Fenton, L. (1960). The sum of log-normal probability distributions in
  scatter transmission systems. *IRE Trans. Communications Systems*. Used in
  step 3.1.
- JCGM 100:2008 (GUM), *Evaluation of measurement data: guide to the
  expression of uncertainty in measurement*, and JCGM 101:2008 (its Monte Carlo
  supplement). Used in steps 3.3 and 3.8.
- Kaplan, J. et al. (2020). Scaling laws for neural language models.
  arXiv:2001.08361, for per-token forward FLOPs including the attention term.
  Used in step 3.6.
- Mastrandrea, M. D. et al. (2010). IPCC guidance note on consistent treatment
  of uncertainties, for the calibrated likelihood language. Used in step 3.1.
- OpenTelemetry semantic conventions for generative AI (`gen_ai.*`
  attributes). Used in steps 2.1 and 7.1.
- ML.ENERGY Leaderboard and the Zeus library; AI Energy Score. Used in
  steps 1.5 and 5.1.
- Luccioni, Jernite & Strubell (2024). Power hungry processing. *FAccT*. Used
  in step 4.3.

Sources already cited in FRAMEWORK.md §11 are not repeated here.
