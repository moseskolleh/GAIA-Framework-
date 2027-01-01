# GAIA Framework

**Green AI Assessment: a framework for measuring, judging, and reducing the environmental footprint of AI use.**

Version 2.3.0 · December 2026

GAIA is a decision-oriented assessment framework for organizations that *use* AI systems through APIs, hosted deployments or self-hosted models. It answers three questions: (1) how large is the footprint of our AI use in energy, carbon and water, with bounds and sources; (2) is it reasonable for the task, compared with fixed bands per task class; and (3) what should we change, and what evidence supports each measure. GAIA does not replace measurement standards. It builds on SCI (ISO/IEC 21031:2024), ISO 14040/44, ITU-T L.1410 and the GHG Protocol, and adds the steps an organization needs to decide and to report.

It is written for sustainability and ESG teams, engineering and platform leads, and procurement: for anyone who has to decide whether, where and how to deploy AI, and to report on it afterwards.

- **Specification:** [FRAMEWORK.md](FRAMEWORK.md) (authoritative)
- **Rebuild rationale:** [DECISIONS.md](DECISIONS.md) with what was kept, rebuilt or removed from v1, and why
- **Comparison & alignment:** [COMPARISON.md](COMPARISON.md) with a capability matrix against nine technical instruments, a mapping to the UN SDGs / GRI / ESRS / IFRS S2 / CDP / SBTi, and a gap analysis
- **Build plan:** [ROADMAP.md](ROADMAP.md) with the status of every step up to 4.0, and the [questions that need a person](ROADMAP.md#evidence-that-needs-a-person)
- **Version history:** [CHANGELOG.md](CHANGELOG.md) · **How to contribute:** [CONTRIBUTING.md](CONTRIBUTING.md)

---

## Get the tool

| | |
|---|---|
| **Excel workbook** | [Download GAIA_Assessment_Tool.xlsx](https://github.com/moseskolleh/GAIA-Framework-/raw/main/GAIA_Assessment_Tool.xlsx) |
| **Web page** | [moseskolleh.github.io/GAIA-Framework-](https://moseskolleh.github.io/GAIA-Framework-/) |

Both tools are generated from the tables in `data/`. The tests run the Python reference, the JavaScript engine and the workbook's own Excel formulas on the same cases and fail when one of them disagrees.

The web page has eight views:

| View | What it does |
|---|---|
| **Estimate** | Energy, carbon and water of one use case with bounds, its grade and the fit-for-purpose check |
| **Compare** | Your estimate beside up to four alternatives |
| **Portfolio** | All use cases with totals. Imports usage exports of OpenAI and Anthropic and OpenTelemetry spans |
| **Act** | Ten measures applied to your use case, with an owner and a review date |
| **Report** | The report of FRAMEWORK.md §8 for print, or as Markdown, JSON or CSV |
| **Models**, **Method**, **Data** | The model database, the equations and limits, and the other factors with their sources |

It is one self-contained file that makes no external requests: no fonts, no CDN, no analytics. Your entries stay in your browser.

The workbook covers the same steps: one use case in full, an inventory, four options side by side, a usage log, a reduction plan and a report. It has no macros, and every formula can be read.

---

## The four modules

The framework's name is its method: **G**round → **A**ssess → **I**nterpret → **A**ct.

1. **Ground** — inventory your AI use cases: model, deployment path, hosting region, monthly request volume, token profile. Choose functional units and declare the system boundary.
2. **Assess** — compute energy, carbon (location- and market-based), and water per functional unit and in total, with low/central/high bounds, using the equations of FRAMEWORK.md §4 and the best available data tier for each quantity.
3. **Interpret** — assign each use case an efficiency grade (A–E) conditioned on its task class; run the fit-for-purpose check (frugality flag F0/F1/F2+); place totals in context with sourced equivalents.
4. **Act** — select mitigation measures from the evidence-ranked catalogue, set reduction targets on *intensity*, and report using the SCI-compatible disclosure template.

---

## The model database

134 models from 32 providers, 84 of them open-weight. 118 are current. Each row has its energy
per 1,000 output tokens with bounds, a data-quality tier, a vintage and a source.
Only energy is stored per model: carbon and water belong to the grid and
the facility (P3). Little of it is measured: 116 of the 118 current models are
modelled (T4), and 2 rest on a figure of their provider.

- **Energy is modelled on *active* parameters, not total.** A sparse
  mixture-of-experts model activating 49B of 1.6T serves at roughly the per-token
  energy of a 49B dense model. Counting all 1.6T would give a value 33 times higher.
- **Openness is recorded as a *measurability* flag.** An open-weight deployment
  can be metered and moved from T4 (modelled, ×/÷ 3) to T1 (measured, ×/÷ 1.15).
  A closed API model cannot be metered by its user. An independent benchmark can
  bring it to T3, and only its provider can bring it to T2.

81 values are derived from active parameters and record this as
`T4-physics(A=<active params>)`. The build derives them again and stops when a stored
value differs. The other 43 T4 values are placeholders, set by capability class, for
closed models that publish no parameters. Two rows sharing one means that nothing
published distinguishes them, not that the models are equally efficient.

## Rules for the numbers

- **Sources (P1).** Models, regions and constants have a source and a vintage. Facility profiles, measures and equivalents have a source but no date. For 18 of the 20 regions the off-site water factor has no recorded source, and the tools say so. 37 context windows and 8 parameter counts were read by software only, and no person has confirmed them yet (ROADMAP.md, question 18).
- **Data-quality tiers with uncertainty bands.** Every energy estimate is labelled T1 (measured) / T2 (provider-disclosed) / T3 (benchmarked) / T4 (modelled), with bounds of at least ×/÷ 1.15 / 1.5 / 2 / 3.
- **Low/central/high reporting.** Every result has bounds. They come from the energy figure of the model. The other factors add uncertainty, which both tools show as a preview.
- **Separation of what varies independently (P3).** The model determines energy per token; the facility determines overhead (PUE) and on-site water (WUE); the regional grid determines carbon (CI) and off-site water (EWIF); the hardware supply chain determines embodied emissions. No region's carbon is ever baked into a model's row — that was the central methodological error of GAIA 1.0.
- **Dual carbon reporting.** Location-based and market-based carbon answer different questions and are reported side by side, never blended — per GHG Protocol Scope 2 guidance.
- **Task-conditioned grading.** Energy per request is graded A–E within its task class (Light / Standard / Heavy / Reasoning) on fixed bands. Bands A and B of the Standard class rest on two published figures; the other bands are a design choice.
- **Frugality flag, not a composite score.** Three yes/no questions (necessity, right-sizing, token discipline) yield F0/F1/F2+, or "Not assessed" while one is open, reported *beside* the grade.

---

## Where GAIA sits among existing instruments

Condensed from [FRAMEWORK.md §7](FRAMEWORK.md#7-comparability-where-gaia-sits-among-frameworks). The capability matrix and the mapping to reporting frameworks are in [COMPARISON.md](COMPARISON.md).

| Framework | Type | Relation to GAIA |
|---|---|---|
| **SCI (ISO/IEC 21031:2024)** | Standard (rate) | GAIA computes exactly E, I, M, R; any GAIA result restates as an SCI score |
| **SCI for AI** (GSF, 2025) | Standard extension | GAIA's Assess module follows it for inference; GAIA adds water, grading, frugality, and the decision layer |
| **AI Energy Score** (2025–) | Benchmark + rating | GAIA consumes it as T3 data; GAIA grades *your deployment*, not the bare model |
| **EcoLogits** (GenAI Impact) | Software library | Peer methodology for GAIA's T4 estimates; GAIA is spreadsheet-first and adds the organizational workflow |
| **AFNOR SPEC 2314: Frugal AI** (2024) | Reference framework | GAIA's fit-for-purpose check descends from it; GAIA adds quantitative grading and uncertainty tiers |
| **GHG Protocol** (Scope 2 guidance) | Accounting standard | GAIA totals feed Scope 2/3 line items; dual reporting is inherited from it |

None of the nine instruments in the matrix combines uncertainty tiers that work without provider cooperation, water beside carbon, grades per task class, a frugality check and a tool that needs no code.

---

## Repository structure

```
FRAMEWORK.md                  Authoritative specification
DECISIONS.md                  Rebuild ledger: kept / rebuilt / removed, with rationale
COMPARISON.md                 Capability matrix, SDG/GRI/ESRS/IFRS mapping, gap analysis
ROADMAP.md                    Plan up to 4.0 with the status of every step
CHANGELOG.md                  Version history; corrections are recorded, never silent
CONTRIBUTING.md               How to change a number, and the checks
VERSION                       Number and date of this release
data/                         Sourced factor tables — the single source of truth
  models.csv                  Per-model energy intensity, bounds, tier, openness, params, vintage
  regions.csv                 Grid carbon intensity and EWIF by region
  facilities.csv              PUE / WUE facility profiles
  constants.csv               Constants of the method: k, S, tier bands, class placeholders
  grading.csv                 Task classes, default token profiles, grade bands
  frugality.csv, guidance.csv, notices.csv
                              The three questions, the advice per grade, the warnings
  mitigation.csv              Mitigation measures with their effects and evidence
  equivalents.csv             Sourced conversion factors for communication equivalents
  frameworks.csv, standards.csv, alignment.csv
                              Relation to frameworks, standards and reporting requirements
  glossary.csv                Technical terms in plain words
evidence/                     Quotes and addresses behind facts in data/, and open differences
gaia/                         Python engine, table loader, data checks, workbook sheets
web/                          Page template, js/ and css/ modules
build_site.py                 Generates index.html from web/ + the CSV tables
build_workbook.py             Generates the Excel tool from gaia/ + the CSV tables
index.html                    Generated web page (build artifact — never hand-edited)
GAIA_Assessment_Tool.xlsx     Generated workbook (build artifact — never hand-edited)
tests/                        Tests of engines, data, page, workbook and documents
tools/                        Artifact check, lists of changed cells, commit hook
schemas/                      JSON Schema of the report
.github/                      CI workflow, issue forms, pull request template
legacy/                       GAIA 1.0 artifacts retained for reference
LICENSE                       MIT
```

---

## Build and test

```bash
pip install -r requirements-dev.txt    # two packages for the workbook, one for the tests
make build                             # data/ + web/ + gaia/ -> index.html and the workbook
make check                             # fails when a committed artifact is out of date
make test                              # Python and Node tests. `make browser` tests the page
```

**Data update workflow:** edit the relevant table in `data/*.csv` (with source and
vintage), rebuild both artifacts, run the tests, and bump the minor version.
Neither the spreadsheet nor the web page is ever edited by hand.

Both builders stop when the data breaks a rule in `gaia/validate.py`: bounds that do not
bracket a central value, a band narrower than its tier permits, a PUE below 1.0, an empty
source, a grid factor older than 36 months, or grade bands that do not increase.

**Test vectors:** `tests/vectors/engine-v2.json` holds 230 cases with plain inputs, expected
results and a tolerance, so that another tool can check itself against GAIA's equations.

---

## Governance and versioning

- **Semantic versioning.** Factor-table refreshes (grid CI vintages, new models) bump the minor version; methodology changes bump the major version and require a documented rationale against principles P1–P7.
- **Reproducibility.** The Excel tool is generated from `build_workbook.py` and the CSV tables; anyone can audit the formulas in the script or in the sheet.
- **Update cadence.** Model database and grid factors are reviewed at least twice yearly. The grid factors are still of 2024.
- **Corrections.** An error in any published number is fixed in the data table with a changelog entry, never silently.

**Roadmap:** release 2.4.0 is planned to bring newer grid factors, more regions and the first
benchmarks for current models. The full, ordered plan is in [ROADMAP.md](ROADMAP.md).

---

## Key sources

- Elsworth et al. (Google), *Measuring the environmental impact of delivering AI at Google*, arXiv:2508.15734 (2025)
- Mistral AI × ADEME/Carbone 4, *Life-cycle assessment of Mistral Large 2* (2025)
- Jegham et al., *How Hungry is AI?*, arXiv:2505.09598 (2025)
- Luccioni et al., *AI Energy Score* v1–v2 (2025)
- Li, Yang, Islam & Ren, *Making AI Less "Thirsty"*, arXiv:2304.03271 (2023; CACM 2025)
- ISO/IEC 21031:2024 (Software Carbon Intensity) and GSF *SCI for AI* (2025)
- AFNOR SPEC 2314, *Frugal AI* (2024)
- Ember, *Global Electricity Review* (2025, 2024 data)

The full source list, with vintages, is in [FRAMEWORK.md §11](FRAMEWORK.md#11-foundational-sources) and in the `source` columns of `data/`.

---

## License

MIT — see [LICENSE](LICENSE).
