# GAIA Framework — Decision Record

The first part audits every GAIA 1.0 component for the 2.0 rebuild: **KEPT**, **REBUILT**, or **REMOVED**, with the rationale. The decisions of 2.2 to 2.5 follow. An entry that turned out to be wrong is marked with the correction and its version.

---

## Kept

| Component | Why it stays |
|---|---|
| **The name and mission** | "Make AI's environmental cost visible at the moment of decision" is the founding idea and it is sound. GAIA now also names the method: **G**round → **A**ssess → **I**nterpret → **A**ct. |
| **Energy + Carbon + Water as the metric triple** | Validated by the literature: every serious study (Google's disclosure, Mistral's LCA, Jegham et al., Li et al.) treats these three as the core inference footprint. |
| **PUE / WUE / grid-intensity concepts** | Real, standard quantities. v1 had the right ingredients — they are now used in the correct equations with sourced defaults and vintages. |
| **A letter-grade output** | Grades communicate. Kept as A–E, but redefined (see Rebuilt). |
| **Mitigation-strategies module** | Right idea. Each lever states its effect and the kind of evidence behind it. Corrected in 2.3: the text used to say that every effect is a measured number. Three are measured, three modelled, one is the figure of a manufacturer, one has no figure, and two save nothing and improve the evidence (FRAMEWORK.md §6). |
| **Excel-first accessibility** | Core product decision, per the founder: there must always be a downloadable Excel version anyone can try. Now guaranteed by generating the workbook from code (`build_workbook.py`), so the spreadsheet can never drift from the methodology. |
| **Single-file web app, no dependencies** | Good engineering call in v1. The page is rebuilt for 2.0 but keeps the zero-dependency architecture — and from 2.2 it is *generated* from `web/` plus the data tables, so the single file survives without the hand-syncing that made it drift. |

## Rebuilt

| v1 component | v1 problem | v2 replacement |
|---|---|---|
| **Environmental Score** `= Energy/10 + Water×50 + Carbon×2` | Dimensionally incoherent (adds Wh + L + g with invented weights); scale-dependent (score grows with usage volume, so any large deployment "fails"); double-counts (carbon and water are *derived from* energy, then added to it) | No composite score exists in v2. Energy intensity per request is graded (A–E) within task classes on fixed logarithmic bands; only the limits of A and B in the Standard class rest on published figures (FRAMEWORK.md §5.2); carbon and water are reported as intensities with uncertainty bounds (FRAMEWORK.md §5.2) |
| **Benefit Score** `= Efficiency×0.4 + Quality×0.3 + Strategic×0.3` on self-rated 1–10 inputs | False precision on subjective inputs; the weights have no basis; invites gaming | Fit-for-purpose check (§5.3): three auditable yes/no questions (necessity, right-sizing, token discipline) → frugality flag F0/F1/F2+, or "Not assessed" since 2.3, following AFNOR SPEC 2314. Reported *beside* the grade, never blended into one number |
| **Decision Matrix (A+…F with "Prohibited")** | Thresholds arbitrary; graded absolute monthly totals, so grade = f(company size); "Prohibited" is a governance decision masquerading as arithmetic | Grade × flag guidance table (§5.4). Intensity, not totals, is graded. Mandatory-review thresholds are left to organizational policy, explicitly |
| **Per-model energy/water/carbon columns** | Water and carbon are properties of the *region and facility*, not the model. Storing them per model bakes in hidden assumptions, which was v1's central methodological error. Numbers had no source, vintage, or uncertainty | Model database stores **energy only** (Wh per 1k output tokens), each row with source, vintage, data-quality tier (T1–T4) and low/high bounds. Carbon and water are computed from separate, sourced regional/facility tables (§4.3–4.4) |
| **Single point estimates everywhere** | The best-measured quantities in this field carry ×1.5–×3 uncertainty; hiding that is pseudo-science | Every result reports low/central/high, and the data tier sets the minimum width of the bounds (§4.5) |
| **Mitigation percentages ("40–60% reduction")** | Unsourced; some invented | Lever catalogue that states for each effect whether it is measured, modelled or not quantified, with its source (§6) |
| **Environmental equivalents (LED hours, km driven)** | Kept in spirit — good for communication — but v1's conversion factors were uncited | Equivalents remain in the tool with sourced conversion factors and are labeled as communication aids, not results |
| **README claims ("reduce footprint 30–60%")** | Marketing numbers with no source | README states what the framework does and cites what the levers achieve |

## Removed

| Item | Reason |
|---|---|
| `SKILL.md` | Excel-to-webapp conversion instructions for an AI assistant — internal tooling notes, not framework content |
| `extract_excel_data.py` + `workbook-data.json` pipeline | Inverted architecture: the Excel was hand-edited truth extracted into the app. v2 inverts it — data tables (CSV) are the truth; the workbook is **generated** by `build_workbook.py` |
| `PULL_AND_TEST.md`, `MERGE_TO_MAIN.md`, `PULL_REQUEST.md`, `EXCEL_TO_APP_CHEATSHEET.md`, `COMPLETE_WORKFLOW.md`, `VERIFICATION_REPORT.md`, `INDEX.md`, `CLEAR_CACHE.html`, `test-assets-loading.html`, `test-calculation.html` | Session/process artifacts from earlier development, not framework deliverables. Preserved in git history |
| `USER_GUIDE.md`, `DEPLOYMENT.md` | v1-UI walkthrough and Pages setup notes; superseded by the new README and the workbook's Start Here sheet |
| `gaia-workbook-viewer.html` | v1 spreadsheet viewer built on the abolished extract pipeline |
| `assets/` (`ai-models-database.csv`, `workbook-data.json`, `README.md`) and `List of models.csv` | v1 model data without sources, uncertainty, or vintage; superseded by `data/models.csv` (every row sourced and tiered) |
| `GAIA_Complete_Tool.xlsx` (v1 workbook) | Superseded by generated `GAIA_Assessment_Tool.xlsx`; v1 file moved to `legacy/GAIA_Complete_Tool_v1.xlsx` for reference |
| `UI elements/` (v1 design mockups) | Moved to `legacy/ui-elements-v1/` — historical record of the v1 interface |
| Weekly Monitor sheet (fabricated demo data) | A monitoring log with invented numbers teaches users to trust invented numbers. v2 ships a clean usage-log template instead |
| "Support" contacts (`gaia-support@gov.example`, `learn.gov/gaia`) | Placeholder fiction |

---

## 2.2 decisions (September 2026)

Additions and reversals since the 2.0 rebuild, in the same ledger form.

| Decision | Rationale |
|---|---|
| **The web page becomes a build artifact** | In 2.0 the page carried a hand-maintained copy of the data tables. That is a drift waiting to happen, and it contradicted the reason the workbook is generated. `build_site.py` now emits `index.html` from `web/` plus `data/*.csv`. The page is still one self-contained file with no external requests — that property was worth keeping, the hand-copied data was not. |
| **Model energy is modelled on active, not total, parameters, and the derivation is in the row** | Sparse mixture-of-experts serving is now the norm at the frontier, and the gap between total and active parameters reaches 45× in the table (Intern-S1-Pro, 1,000B and 22B; corrected in 2.3, the text used to say 30×). A per-row `T4-physics(A=…)` marker lets the test suite re-derive every modelled value from the framework constants, so the derived rows (81 in version 2.3) stay auditable instead of asserted. |
| **Openness recorded as a measurability flag, not a preference** | An open-weight deployment can be metered to T1; a closed API row is capped at T2 and only the provider can lift it there. A third-party benchmark can lift it to T3. Recording that asymmetry is a statement about evidence, and it is deliberately *not* a licence or quality judgement. Licence terms are a separate column and vary widely. |
| **Class anchors documented rather than quietly reused** | Closed models with no parameter disclosure share a fixed anchor per capability class. 2.0 did this implicitly. Stating the anchors in the specification makes the limitation legible: two rows sharing an anchor means nothing published distinguishes them, not that the models are equally efficient. |
| **Cached input tokens enter the equation** | Prompt caching was lever 5 with no quantified effect. Since a cache hit genuinely skips prefill, discounting cached input tokens is more correct than crediting a flat percentage — and it makes the lever computable instead of rhetorical. Output tokens are never cached; that boundary is what stops the term becoming a fudge factor. |
| **Two levers that reduce uncertainty, not consumption, are labelled as such** | Metering an open-weight deployment and preferring disclosing providers save no energy. They belong in the catalogue because provider opacity is the dominant uncertainty in any GAIA assessment, but presenting them beside energy-saving levers without the distinction would be the kind of category error the framework exists to avoid. |
| **Superseded models kept as `status = legacy` rather than deleted** | All eight rows with a benchmark (T3) belong to models that are now superseded. Deleting them would remove the only benchmarked values in the table and make year-on-year comparison impossible. Corrected in 2.3: the text used to say that the grade bands rest on these rows (see FRAMEWORK.md §5.2). They are retained and labelled. The page hides them until you ask for them, and the workbook lists them after the current ones. |
| **Rows that could not be re-verified say so in their own `basis`** | Two providers' lineups could not be confirmed in the September 2026 research pass. The choice was to drop them or to carry them forward with the limitation written into the row. Dropping them would hide a gap; carrying them forward silently would misrepresent currency. Writing it into the row is the only option consistent with P1. |
| **The Tier-4 hardware constant was NOT updated** | Serving fleets have moved toward newer accelerators and FP8/FP4 precision, which would justify a higher FLOPs/J figure. No sourced replacement constant could be obtained in this pass, so the H100-class anchor stands and the limitation is documented: modelled rows of dense models probably sit above the truth. Corrected in 2.3: the text used to say this of all modelled rows. The one benchmarked sparse model contradicts it (see the entry on sparse models below). Replacing a documented conservatism with an undocumented guess would violate P1. |
| **Grid and facility factors were NOT refreshed** | A refresh was attempted and could not be sourced within this pass. The `vintage` column of the grid table continues to say 2024. Corrected in 2.3: the facility table has no such column, although the text used to say so. A stale number that says it is stale is honest; a fresh-looking number without a source is not. |

## 2.3 decisions (December 2026)

Each entry gives the decision, the reason, and how it stands against the principles P1 to P7 of FRAMEWORK.md §1. A principle that is not named is not affected.

### An open question is "Not assessed", never a pass

**Decision.** The fit-for-purpose flag has a fourth value beside F0, F1 and F2+. It applies while a question is open and fewer than two have failed. Two failures settle the flag whatever the third answer is. A user of a model in the smallest class passes the right-sizing question, because the table holds no smaller class.

**Reason.** The page of 2.2 opened with three ticked boxes and showed F0 before anybody had checked anything. A default that says "passed" reports a result that nobody produced.

**Principles.** P5 asks for an explicit check, and a preset answer is not one. P2 asks to say what is not known, and this value does. The flag for three given answers is the same as before.

### One table for every constant

**Decision.** k, S, the hardware constants, the tier factors, the embodied share, the class anchors and the 90% deviate stand in `data/constants.csv` with value, bounds, unit, source and vintage. The Python engine, the page and the workbook read them from there.

**Reason.** The same constants used to be typed into each of the three engines. A change in one would not have reached the others, and a reader could not see where a value came from.

**Principles.** P1: each constant has a source cell. Where that cell can only name this framework, it is a method choice and not a finding. The note beside k says so, because no measurement is cited for it. P7: a reader can replace a constant and repeat the calculation. The values are those of 2.2.

### Published bounds stay, a preview shows the rest

**Decision.** The published bounds still cover the energy figure of the model only. Beside them both tools show a preview of the 3.0 method, which adds the spread of k, PUE, WUE, grid intensity, EWIF and the embodied share. When the region is not known, the published bounds are not widened. The tools show the result for the cleanest and the dirtiest grid of the table (30 to 708 g CO2e/kWh), and the preview uses that range.

**Reason.** FRAMEWORK.md contradicted itself. One line asked for wider bounds when the region is unknown, another said that factor uncertainty is not compounded. The preview settles this without a change of published results. k belongs in it because it matters for long inputs: with 20,000 input and 500 output tokens, its range moves the energy by +80% or −40%.

**Principles.** P2 speaks for the complete interval, and it is now visible. P1 speaks against making it the rule today: no measurement is cited for the range of k, and the reading of the bounds as 90% intervals is a convention. P3 holds, because each factor keeps its own spread. P4 holds, because the preview is stated per request. To make it the rule is a change of method and needs a major version (ROADMAP.md step 3.1).

### Exact bounds for T4 rows

**Decision.** The bounds of a T4 row are a third of the central value rounded down and three times the central value rounded up, both to two significant figures. The build checks this.

**Reason.** Without a written rule, 51 rows had one bound that was a rounding step too wide, and a reader could not derive it. Rounding outwards keeps every row at least as wide as its tier asks.

**Principles.** P2 asks that the width follow from the tier. P1 asks that a number can be traced. No central value changed.

### The class placeholder is the one exception to P1

**Decision.** P1 now names the exception that has existed since 2.0: a closed model without any published figure carries the anchor of its class. It is labelled as a placeholder wherever it appears. The tools print that no figure has been published and no longer show the document of the provider beside the number.

**Reason.** 40 of the 118 current rows are placeholders. P1 said that a value without a source is not published, so the rule and the table contradicted each other. Three ways were open. Removing the rows would leave most users of closed models without any estimate and would hide the lack of disclosure. Keeping the old wording would be untrue. Naming the exception and marking each case is the third way, and it was chosen.

**Principles.** P1 is weakened by one stated exception and is true again. P2: each placeholder carries the full T4 band. P7: two placeholders of one class are not a comparison of two models, and the tools say so. How the five anchors were derived is not recorded. That question is on the list "Evidence that needs a person" in ROADMAP.md.

### What T2 requires

**Decision.** T2 needs a figure that the provider itself published for its service. When the provider did not state the boundary, the row says so and takes wider bounds than the T2 minimum. A value that is calculated from the parameter count is T4, whatever document the row cites. Mistral Large 2 therefore moved from T2 to T4.

**Reason.** One line of FRAMEWORK.md demanded a stated boundary, another allowed disclosures without one. The row for the average ChatGPT query is such a disclosure and has bounds of ×/÷ 2 instead of ×/÷ 1.5. The value of Mistral Large 2 is the physics formula for 123 billion parameters.

**Principles.** P1: the tier says where the number comes from. P2: a missing boundary shows in the width. The central values are unchanged.

### A comparison shows a size only when both figures rest on the same kind of evidence

**Decision.** There are four kinds: a placeholder, a value derived from the active parameters, a published figure, and your own figure. When the two sides differ in kind, the tools show the direction and no percentage. The same holds for carbon and water when one of two regions is not known. Two placeholders may be compared by size, with a note that the gap is one between classes and not between models.

**Reason.** The page of 2.2 showed a percentage for every pair of models, for example −93% from a Frontier placeholder (1.20) to DeepSeek-V3.2 (0.083). The Frontier anchor is 14 times the median of the derived open Frontier rows, so most of such a figure can come from the two methods.

**Principles.** P2: a percentage without the doubt behind it claims more than is known. P7 asks for comparable quantities, and these are not. P5 still holds, because the direction and the right-sizing question remain visible.

### Sparse models: the conflict is stated, the values stay

**Decision.** FRAMEWORK.md §4.5 and §10 now state that DeepSeek-R1 (benchmark, 3.0) and DeepSeek-V3.2 (derived, 0.083) differ by 36 times with the same number of active parameters. The derived values and their band are unchanged. The sentence that derived values are conservative now covers dense models only.

**Reason.** The two dense models with a benchmark agree with the formula, the one sparse model does not. Whether the benchmark describes the same boundary can only be settled by reading its source or by metering a sparse model.

**Principles.** P1 rules out a new band without evidence for its width. P2 rules out silence about the conflict.

### Embodied carbon and the grid: an open question

**Decision.** Embodied carbon stays a share of location-based carbon, 25% by default. The tools say beside the figure that it shrinks on a clean grid although the hardware is the same.

**Reason.** The rule makes the embodied carbon of one server 23.6 times larger in India than in Sweden. The hardware equation of FRAMEWORK.md §4.6 would remove that effect. It needs sourced figures for manufacturing, service life and throughput of the serving fleet, and none are recorded. A fixed reference grid would remove it too, but the choice of the reference would set the level.

**Principles.** P3 speaks against the present rule, because the hardware supply chain should not depend on the grid. P1 speaks against replacing it now, because the numbers for the replacement have no source here. Either replacement changes results and belongs in a major version. Until then the figure is reported apart from operational carbon and is not graded.

### 2.3 is a minor version

**Decision.** This release is 2.3.0 and not 3.0.0.

**Reason.** FRAMEWORK.md §9 reserves the major version for a change of method: another result for the same input and the same data. For the same valid inputs, the central energy, carbon and water results of every model row are those of 2.2. No equation, constant, class anchor or grade limit changed. The bounds of 52 rows and the tier of one changed in the data. New are functions beside the result (preview, functional units, reports) and the refusal of invalid inputs, for which 2.2 had returned a number. "Not assessed" applies to a state that 2.2 could not express.

**Principles.** P7: an assessment made with 2.2 can still be compared with one made now. The changes that would break this comparison are left for 3.0: the complete interval as the published one, new hardware constants, and another rule for embodied carbon.

## 2.4 decisions (January 2027)

### 46 values from official pages stand in the table before a person has confirmed them

**Decision.** 37 context windows, 8 parameter counts and one architecture in `data/models.csv` now follow the official pages of the makers, although only software has read them there. Each one has a quote and an address in `evidence/model-cards-2026-12-30.csv` and the state `applied`. The state becomes `confirmed` when a person has read the value at the address. This is an exception for these values. The rule of CONTRIBUTING.md, that a person reads a number in its source and types it, stays as it is. New is a rule for the context window. The column holds the longest length that the provider states, also when the user has to switch on an extension for it. Where the provider states none, or where the setting of the published model is newer, it holds that setting.

**Reason.** Version 2.3.0 knew of these differences and showed the old values. Granite 4.2 30B stood with 9 billion active parameters although IBM calls it dense, so the tools showed less than a third of its energy. Two ways were open. Waiting for a reader would have kept values in the table that the makers contradict. Entering the new ones needs a mark, so that nobody takes them for confirmed. The mark is the state `applied` in `evidence/`, a note in the `basis` of the two rows whose energy figure rests on such a count, and a sentence among the limitations in both tools. The last of three automated readings was made without knowing the values, and it found 45 of the 46. For Command A+ it gave the 128K of the card, which is older than the setting of the model.

Some cards give a native length and a longer one. Version 2.3.0 held the native length for 14 models and the longer one for others, such as Qwen3 32B and SmolLM3-3B, and no document said which of them counts. The notice on the context window is there to find a monthly total that was entered as one request, so it should not appear for a length that the model can reach. The price is that nothing warns a user whose own server runs with the shorter setting.

**Principles.** P1 asks that a number can be traced, and each of these leads to a quote from an official page. A trace does not replace a reader. FRAMEWORK.md §10 and question 18 of ROADMAP.md count the numbers that still wait for one. P2: both energy figures that moved keep the band of T4, because they are still derived from the number of active parameters.

## 2.5 decisions (January 2027)

### The row of Mistral Medium 3.5 is corrected before a person has confirmed it

**Decision.** The openness, the licence, the architecture, the parameter count and the context window of Mistral Medium 3.5 follow the official pages of Mistral AI, although only software has read them there. The exception that version 2.4 made for 46 values holds for these five as well. They carry the same marks: the state `applied` in `evidence/` for all five, a note in the `basis` of the row for the parameter count, and the sentence among the limitations in both tools for the parameter count and the context window.

**Reason.** The table called the model closed, so the tools said that only the provider can meter it. Mistral AI published the weights in April 2026. The readings for version 2.3.0 covered only the models that the table called open and therefore missed this row. Two readings that did not know the values found all five.

The correction has a side effect. For Mistral Large 3 both tools now name Mistral Medium 3.5 as the model one class smaller and say that it saves nothing. They take the newest model of the same maker and do not look for one that uses less energy. This rule stays as it is, because another one would change the advice for other models as well. That is a decision of its own.

**Principles.** P1: each value leads to a quote from an official page, and no person has read it there yet. P2: the energy figure keeps the band of T4. It is derived from the active parameters now and was a placeholder before.

## The one-sentence summary

**v1 had the right question and the right ingredients, but connected them with invented arithmetic; v2 connects the same question to the same ingredients through published measurements, standard formulas (SCI, ISO 14040/44, GHG Protocol), stated uncertainty, and a named source or a named assumption for every number.**
