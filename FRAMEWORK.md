# GAIA Framework

## Green AI Assessment — a science-based framework for measuring, judging, and reducing the environmental footprint of AI use

**Version:** 2.5.0 · **Status:** Specification · **Date:** January 2027 · **Licence:** MIT

For the same valid inputs, version 2.5 gives the same central energy, carbon and water results as 2.4 for every model except Mistral Medium 3.5. Its weights are published, so its figure now comes from its number of parameters and no longer from a placeholder. Compared with 2.2 and 2.3, two more models differ: Granite 4.2 30B and Qwen3 32B, whose parameter counts were corrected in 2.4. No equation, constant or grade band changed. [CHANGELOG.md](CHANGELOG.md) lists the values, bounds and texts that were corrected.

---

## 0. Abstract

GAIA is a decision-oriented assessment framework for organizations that **use** AI systems (via APIs, hosted deployments, or self-hosted models). It answers three questions together:

1. **How large is the environmental footprint of our AI use** — energy, carbon, and water — stated honestly, with uncertainty bounds and data provenance?
2. **Is that footprint reasonable** for the task being performed, compared against fixed bands per task class whose basis is stated (§5.2)?
3. **What should we change**, with the kind of evidence stated for each measure (§6)?

GAIA does not replace measurement standards. It builds on them. Carbon rates follow the Software Carbon Intensity specification (ISO/IEC 21031:2024) and its ratified AI extension (SCI for AI). Lifecycle boundaries follow ISO 14040/14044 and ITU-T L.1410. Water accounting follows the two-path (on-site + off-site) model of Li et al. Grading logic is task-conditioned, following the approach pioneered by the AI Energy Score. GAIA's contribution is the **organizational decision layer** that connects these into one workflow. It runs on a web page or in a spreadsheet and needs no code.

---

## 1. Principles

These principles are the constitution of the framework. Any future change must satisfy them.

**P1 — Traceable or absent.** Every number in the framework carries a source and a vintage (when it was measured), and every energy figure of a model a data-quality tier. A value that cannot be sourced is not published.

There is one documented exception: the class placeholder for closed models for which nobody has published a figure (§4.5). It is labelled as a placeholder wherever it appears. A convention or a design choice, such as the token profiles of §5.1 and most limits of §5.2, is named as one. The tables do not meet this principle in every cell yet, and §10 lists where they fall short.

**P2 — Uncertainty is part of the answer.** Point estimates without bounds are pseudo-precision. Every result is reported as *low / central / high*. The interval comes from the bounds of the model row, and the data-quality tier sets the minimum width of those bounds. The interval covers the energy figure of the model only (§4.5).

**P3 — Separate what varies independently.** The model determines *energy per token*. The facility determines *overhead* (PUE) and *on-site water* (WUE). The regional grid determines *carbon* (CI) and *off-site water* (EWIF). The hardware supply chain determines *embodied emissions*. GAIA never bakes a region's carbon into a model's row — that was the central methodological error of GAIA 1.0.

**P4 — Rates before totals.** Absolute totals scale with usage volume, so they cannot judge efficiency (a large deployment of an efficient model would look "worse" than a tiny deployment of a wasteful one). GAIA grades **intensity per functional unit** (per request, per 1M tokens, per user-month — the SCI concept of *R*), and reports totals alongside for budget and disclosure purposes.

**P5 — Fit-for-purpose beats raw efficiency.** The greenest query is the one that used the smallest adequate model — or was never sent. Following AFNOR SPEC 2314 ("frugal AI"), GAIA requires an explicit adequacy check: could a model one or two capability classes smaller do this job? This replaces GAIA 1.0's subjective "benefit score."

**P6 — Dual carbon reporting.** Location-based carbon (physical grid mix) and market-based carbon (contractual instruments) answer different questions and are both reported, never blended — consistent with GHG Protocol Scope 2 guidance.

**P7 — Comparable by construction.** GAIA's energy and carbon quantities map onto the SCI variables (§7), and the deployment path decides the GHG Protocol scope (§8). A GAIA assessment can therefore be restated as an SCI score or fed into a corporate inventory without new calculations.

---

## 2. Scope and system boundary

### 2.1 What GAIA assesses

The **use phase of AI inference**, from the perspective of an AI-consuming organization:

| In scope | Treatment |
|---|---|
| GPU/accelerator energy for inference | Core quantity (§4.1) |
| Host CPU, DRAM, storage, idle-capacity energy | Serving-stack multiplier S (§4.1) |
| Data-center overhead (cooling, power delivery) | PUE multiplier (§4.1) |
| Grid carbon emissions | Location- and market-based CI (§4.3) |
| On-site cooling water + off-site electricity-generation water | Two-path water model (§4.4) |
| Embodied emissions of serving hardware (manufacturing, amortized) | Embodied adder (§4.6) |
| Amortized training footprint | A formula for manual use (§4.7). No GAIA tool computes it |

Out of scope (documented, per ISO 14044 cut-off rules): end-user devices, network transmission, data-center construction, and end-of-life. Published LCAs that include these stages find them to be minor contributors for generative-AI serving (Mistral's audited LCA attributes ~85% of emissions and ~91% of water to training + inference alone); the omission is nonetheless a boundary truncation that understates the true total, and conforming reports must state it.

### 2.2 Functional units

Every GAIA result is expressed per functional unit *R* (SCI terminology). Standard units:

- **R1 — per request** (one prompt → one response, with declared token profile)
- **R2 — per 1M tokens generated**
- **R3 — per user-month**
- **R4 — per task outcome** (e.g., per document processed) — recommended where workflows are stable

R1 and R2 follow from the token counts. R3 also needs the number of users, and R4 the number of requests behind one finished outcome. Requests that were retried or failed belong in that number.

---

## 3. The four modules: Ground → Assess → Interpret → Act

The framework's name is its method.

### Module G — GROUND (inventory and scoping)
Enumerate AI use cases; for each: model(s) used, deployment path (provider API / rented cloud servers / own hardware), hosting region (if known), monthly request volume, and token profile (average input and output tokens per request). Take the average and not the median: energy is linear in tokens, so only the average gives the right monthly total. An output token needs more energy than an input token (§4.1). Choose functional units. Declare the system boundary and any deviations from §2.1.

### Module A — ASSESS (quantification)
Compute energy, carbon (dual), and water per functional unit and in total, with low/central/high bounds, using the equations of §4 and the best available data tier for each quantity (§4.5).

### Module I — INTERPRET (contextualization)
Assign each use case an **efficiency grade A–E** (§5) conditioned on its task class; run the **fit-for-purpose check** (§5.3); place totals in context with real-world equivalents (`data/equivalents.csv` holds the conversion factors and their sources). The share of AI in the whole footprint of the organization needs a figure from outside GAIA, and no GAIA tool computes it.

### Module A′ — ACT (mitigation and reporting)
Select mitigation levers from the catalogue (§6); set reduction targets on *intensity*, with an owner and a review date; report in the seven parts of §8, which include the SCI score. The web page and the workbook write this report.

---

## 4. Quantification methodology (Module A equations)

### 4.1 Energy per request

```
E_request = E_IT × PUE                                          [Wh]

E_IT  = IT-boundary energy for the request
        (accelerator + host CPU/DRAM + idle serving capacity)
PUE   = power usage effectiveness of the facility
```

`E_IT` is obtained by tier (§4.5). **The GAIA model database stores per-token energies already normalized to the IT boundary** — the serving-stack multiplier S (below) is applied during normalization, not by the user. When computed from tokens:

```
E_IT = (T_out × e_out) + (T_in × (1 − c) × e_in)                [Wh]
```

where `e_out` is the model's IT-boundary energy per output token, `e_in ≈ e_out / k` with k ≈ 10 (range 5–20), and `c ∈ [0,1]` is the **cached input share**.

**Input tokens (`k`).** Input is processed in parallel, so an input token needs less energy than a generated one. The value of k and its range are method choices: no measurement is cited for them yet (ROADMAP.md step 3.6). They matter for long inputs. For 20,000 input and 500 output tokens, a ratio of 5 gives 80% more energy than the default, and a ratio of 20 gives 40% less. The published bounds do not contain this spread, and the preview of §4.5 does.

**Valid input.** Token counts and requests are finite numbers of zero or more, and `c` lies between 0 and 1. Every engine refuses a negative, infinite or missing token count and gives no result for it. The forms of both tools ask for more: at least one output token, at most a billion tokens per request in each direction, and at most a trillion requests per month. An energy figure that you enter yourself has to lie between 0.000001 and 10,000 Wh per 1,000 output tokens.

**Cached input (`c`).** A prompt-cache hit reuses a previously computed key/value prefix, so those input tokens are not processed again: their prefill energy is not spent. GAIA therefore discounts cached input tokens from `E_IT` rather than crediting a flat percentage to the request. Two boundary conditions keep this honest: (i) output tokens are never cached — generation is autoregressive and must be recomputed every time, so `c` applies to `T_in` only; (ii) `c` is your *measured* cache hit rate from provider usage metrics, not a target. The residual costs of caching (KV-cache memory occupancy, storage) are inside the serving-stack multiplier, not modelled separately. Default `c = 0`, which is the conservative assumption.

**Serving-stack multiplier S (normalization step).** Google's production measurement of the full Gemini serving stack found the accelerator to be only ~58% of per-prompt energy (host 25%, idle capacity 10%, the rest facility overhead). Default S = 1.7 (range 1.4–2.0). Sources measured GPU-only (AI Energy Score) are multiplied by S when entered into the database; the provider-disclosed full-stack figure of Google is not (its facility overhead is instead backed out). One question is open: (58 + 25 + 10) ÷ 58 is 1.60, while 1 ÷ 0.58 is 1.72 and contains the facility overhead that PUE adds again. The difference is about 6%, and settling it needs a reader of the source (ROADMAP.md, section "Evidence that needs a person"). *(Source: Elsworth et al., "Measuring the environmental impact of delivering AI at Google" [arXiv:2508.15734], Aug 2025.)*

**PUE.** Profile defaults (see `data/facilities.csv`, which the tools use verbatim): hyperscale best-in-class 1.09 (range 1.06–1.15; Google fleet trailing-twelve-month ≈ 1.09–1.10), hyperscale cloud typical 1.15 (1.10–1.30), colocation/enterprise 1.54 (Uptime Institute Global Survey 2025 industry average), on-premises legacy 1.80, unknown/API default 1.20. User-overridable. The table gives no date for these profiles, and the weights behind the default of 1.20 are not recorded.

### 4.2 Total and monthly energy

```
E_month = E_request × Q_month / 1000                            [kWh]
```

### 4.3 Carbon

```
C_op(location) = E_month × CI_location / 1000                   [kg CO2e]
C_op(market)   = E_month × CI_market / 1000                     [kg CO2e]
C_total        = C_op(location) + C_embodied

(E_month in kWh; CI in g CO2e/kWh; /1000 converts g → kg)
```

`CI_location` comes from the hosting region's annual average grid intensity (Ember, data of 2024; `data/regions.csv` holds 19 regions and the global average, each with source and vintage).

**Region not known.** This is common for API use. Use the provider's reported fleet average if disclosed, else the global average (473 g CO2e/kWh, Ember 2024). The published bounds are not widened in that case: they stay those of the model row. Both tools show beside the result what the same energy would emit on the cleanest and on the dirtiest grid of the table, 30 to 708 g CO2e/kWh, and the preview of §4.5 uses that range as the spread of the grid factor.

**Market-based carbon.** `CI_market` is the factor your provider or electricity contract supplies. GAIA holds no table of such factors. Without one the tools say that market-based carbon is not provided. With one, GAIA reports it beside, never instead of, the location-based figure (P6).

### 4.4 Water (two-path model, after Li et al.)

```
W_month = (E_IT_month × WUE_site) + (E_month × EWIF_region)     [L]
```

- **Path 1 — on-site:** cooling water at the facility, proportional to IT energy. Profile defaults (per `data/facilities.csv`): hyperscale best-in-class ≈ 0.25 L/kWh, hyperscale typical ≈ 1.0, colocation/legacy ≈ 1.8. *(Sources: operator sustainability reports; Google 2024 fleet WUE ≈ 1.0 L/kWh.)*
- **Path 2 — off-site:** water consumed generating the electricity (EWIF). Defaults: ≈ 2.0 L/kWh central (range 1.0–4.0), region-specific values in `data/regions.csv`. *(Sources: Li, Yang, Islam & Ren, "Making AI Less Thirsty" [arXiv:2304.03271]; Macknick et al. 2012 operational water-consumption factors.)*

These sources are recorded for two rows of the region table, Global average and United States. For the off-site water factor of the other 18 of 20 regions no source is recorded, which falls short of P1. Both tools say so beside the factor, and the report lists it under "What is missing". Finding the sources is on the list "Evidence that needs a person" in ROADMAP.md. The tools report on-site and off-site water separately as well as their sum.

GAIA 1.0 stored a single per-model water number — this conflated the model with the facility and region and is abolished (P3).

### 4.5 Data-quality tiers (the provenance ladder)

Every `E_IT` estimate is labelled with the tier it came from. Tiering follows the hierarchy emerging in the literature (cf. the four-tier Scope-3 methodology of arXiv:2606.10660) and GHG Protocol data-quality guidance:

| Tier | Basis | Minimum uncertainty band (central ×/÷) | Example |
|---|---|---|---|
| **T1 Measured** | Direct metering of your deployment (e.g., CodeCarbon, nvidia-smi + host power) | 1.15 | Self-hosted Llama with power logging |
| **T2 Disclosed** | The provider's own published figure for its service. When its boundary is not stated, the row says so and takes wider bounds than the minimum | 1.5 | Google: 0.24 Wh for the median Gemini Apps text prompt |
| **T3 Benchmarked** | Independent benchmark (a GPU-only figure is multiplied by S) | 2 | AI Energy Score; Jegham et al. API benchmarks |
| **T4 Modelled** | No published figure. Either a value derived from the active parameters, or a class placeholder | 3 | DeepSeek-V3.2 (derived); GPT-5.6 Terra (placeholder) |

Of the 134 models in `data/models.csv`, 124 are T4, 8 are T3, 2 are T2 and none is T1. All 8 T3 rows are superseded models. Of the 118 current rows, 116 are T4.

**Bounds of a row.** The tier band is a **minimum width** on each side: Low is at most central ÷ band, High is at least central × band. A row may be wider, never narrower, and the build refuses a row that is narrower. The bounds of a T4 row follow one exact rule: a third of the central value rounded down, and three times the central value rounded up, both to two significant figures. For a T2 or T3 row the stored `wh_low` and `wh_high` are authoritative. A row whose bounds are clearly wider than its tier needs should give the reason in its `basis` field. Five rows are, and ChatGPT (fleet average), GPT-4o and GPT-4o mini give the reason. For Gemini (Apps median prompt) and GPT-4.1 nano it is not recorded (ROADMAP.md, "Evidence that needs a person").

**What the published bounds cover.** They cover the energy figure of the model and nothing else. Energy, carbon and water all scale by `wh_low/central` and `wh_high/central`. The spread of the other factors (k, PUE, WUE, CI, EWIF and the embodied share) comes on top. It is disclosed and not compounded into the published bounds.

**Preview of the 3.0 uncertainty model.** Both tools also show an interval that contains those other factors. It is labelled as a preview and changes no result, no published bound and no grade. ROADMAP.md steps 3.1 to 3.4 describe what is open before it can replace the rule above.

- Each low–high pair in the tables is read as a 90% interval of a lognormal distribution. The factors are taken as independent.
- Each factor is moved alone to its low and to its high value. The log-ratios are added in quadrature, separately below and above the central value. The factors are the model energy, k, PUE, WUE, CI, EWIF and the embodied share.
- When the region is not known, the spread of CI and EWIF is their range across the region table.
- The result is an interval and the probability of each grade. The page also shows the share of each factor in the uncertainty of the carbon result, and the probability that one option emits less than another.
- Token counts, S and the tier factors themselves are taken as given. A value that you enter for a facility or a region carries no spread.

Example: GPT-5.6 Terra with 500 input and 300 output tokens, facility and region not known. Location-based carbon is 0.060 g CO2e per request. The published bounds are 0.020 to 0.18 g, and the preview gives 0.0031 to 0.20 g. The unknown grid causes 86% of that uncertainty and the model energy 14%. For energy the two intervals are close: 0.042 to 0.38 Wh published, 0.042 to 0.39 Wh in the preview. The tests compare the closed form with 100,000 random draws per case and allow a bound to differ by 10%, by 20% when the region is not known, and by 25% when an entered embodied share lies far above its usual range.

**The two methods inside T4.** 82 of the 134 rows (77 of them current) are derived from the active parameters with the formula below. All of them are open-weight models. 42 rows (39 of them current) are closed models that carry a class placeholder. The two methods do not share a scale. The Frontier placeholder of 1.20 is 14 times the median of the 21 current open Frontier rows (0.083). A gap between a derived value and a placeholder is therefore partly a gap between methods, and both tools show only its direction.

**Derived values (open models with known active parameters):**

```
e_out ≈ (2 × N_active) / (η_hw × u × 3600) × S                  [Wh/token]
```

`N_active` = active parameters per token (MoE models use active, not total); `η_hw` = accelerator FLOPs/J at serving precision (H100-class ≈ 1.4×10¹² dense BF16 FLOPs/J); `u` = model FLOPs utilization in serving, default 0.3 (range 0.1–0.5); `S` = the serving-stack multiplier of §4.1, because the first part of the formula covers the accelerator only. With these constants a model needs 0.0022487 Wh per 1,000 output tokens for each billion active parameters. DeepSeek-V3.2 with 37 billion gives 0.0832, stored as 0.083 with the bounds 0.027 and 0.25. Values are stored at two significant figures. The constants stand in `data/constants.csv` with value, range, unit, source and vintage, and both tools read them from there. Estimating energy from the active parameters follows Epoch AI's ChatGPT analysis (2025) and the EcoLogits library.

Because the estimator takes **active** parameters, a sparse mixture-of-experts model with 30B active of 700B total is modelled at roughly the energy of a 30B dense model, not a 700B one. Total parameters govern memory footprint and therefore how many accelerators must be held resident; the formula assumes that they do not change joules per token. Taking the total instead can change a result by more than an order of magnitude: in this table the total is up to 45 times the active count (Intern-S1-Pro, 1,000B and 22B).

**Sparse models are an open conflict.** The table holds three DeepSeek models with 37 billion active parameters each. DeepSeek-R1 has a benchmark (T3) and stands at 3.0 Wh per 1,000 output tokens, with bounds 1.5 to 6.0. DeepSeek-V3.2 and DeepSeek-V3.2-Speciale are derived (T4) and stand at 0.083, with bounds 0.027 to 0.25. The values are 36 times apart and the bounds do not overlap. Nobody has yet settled whether the benchmark describes the same boundary. For the two dense models that have a benchmark, the formula agrees: Llama 3.3 70B is stored at 0.15 where the formula gives 0.157, and Llama 3.1 8B at 0.02 where it gives 0.018. Of the 77 current derived rows, 39 are mixtures of experts. For them a value far above the high bound cannot be ruled out. The question is on the list "Evidence that needs a person" in ROADMAP.md.

**Class placeholders (closed models with no parameter disclosure).** The formula needs an active-parameter count. Closed-weight providers publish none, so those rows take one fixed value per capability class, the class anchor:

| Capability class | `e_out` anchor (Wh / 1k output tokens) | Band |
|---|---|---|
| Frontier (flagship) | 1.20 | ÷3 … ×3 |
| Frontier (provider with a published fleet median) | 0.80 | ÷3 … ×3 |
| Mid | 0.30 | ÷3 … ×3 |
| Small | 0.12 | ÷3 … ×3 |
| Tiny | 0.05 | ÷3 … ×3 |

The anchors are method choices, not measurements. They were set with two published figures in view: 0.24 Wh for the median Gemini Apps text prompt, and 0.34 Wh for the average ChatGPT query. Only the first is a full-stack disclosure with a stated boundary. OpenAI did not state the boundary of the second. The frontier anchors are placed above a fleet median, because a fleet median is dominated by small models and short answers. No calculation from the two figures to the five anchors is recorded. The second Frontier anchor applies to Gemini 3.1 Pro, Gemini 3 Pro and Gemini 2.5 Pro. One superseded row, GPT-5, keeps the older anchor of 1.0.

An anchor is a placeholder for a measurement that does not exist. It is deliberately coarse, it carries the widest band in the framework, and it is the reason lever 9 (prefer providers that disclose) exists. Two rows sharing an anchor are not a claim that the two models are equally efficient. It only means that nothing published distinguishes them. Beside such a figure the tools print that no figure has been published, and not the document of the provider that describes the model. For a user who does not know the model, both tools offer the four classes with the same anchors.

The capability class decides the value of a placeholder, and no written rule yet says which model belongs in which class (ROADMAP.md, "Evidence that needs a person").

**What the model database records (`data/models.csv`).** Each row carries, besides the energy triple: the provider, the capability class, the reasoning mode, the **openness of the weights** (open / closed) and licence, the architecture (dense / MoE / hybrid / undisclosed), total and active parameters, context window, release date, the data-quality tier, the vintage, the basis, and the source. The context window is the longest that the provider states, also when the user has to switch on an extension for it, such as YaRN. Where the provider states none, or where the setting of the published model is newer, it is that setting. The reasoning mode is always, optional, no, or mixed, and mixed means that the row covers versions or modes with and without reasoning. The source names the document behind the facts about the model. A row also carries a `status` of `current` or `legacy`; legacy rows are superseded models retained so that a year-on-year comparison remains possible. The page hides them until you ask for them, and the workbook lists them after the current ones.

### 4.6 Embodied emissions

Manufacturing emissions of serving hardware, amortized over service life:

```
C_embodied = C_manuf × (t_use / t_life) × allocation_share
```

Practical default when the serving fleet is unknown (API use): **embodied adder = 25% of location-based operational carbon** (range 10–50%). Anchors: the BLOOM LCA attributed ≈ 22% of training-phase footprint to embodied hardware (Luccioni et al. 2022); Google's per-prompt disclosure and Mistral's LCA place embodied within this band for modern fleets; an H100 GPU ≈ 200 kg CO2e embodied, an 8-GPU HGX server ≈ 3–5 t CO2e over a 4–6-year life (Boavizta; NVIDIA disclosures).

Both tools use the adder, and you can change it. The hardware equation above is for manual use: no GAIA tool computes it. Because the adder is a share of location-based carbon, embodied carbon rises and falls with the grid although the hardware is the same. In this table the same server gets 23.6 times more embodied carbon in India than in Sweden. The tools say so beside the figure. A method that starts from the hardware would change results and is therefore a question for a major version (DECISIONS.md, December 2026).

### 4.7 Amortized training footprint (a formula for manual use)

No GAIA tool computes a training share, and no GAIA result contains one. Under GHG Protocol logic, training emissions belong to the model provider's inventory, and double-counting is a real risk. When an organization wants a "full-attribution" view, allocate by hand and report the figure on its own line:

```
C_training_share = C_training_total × (your_tokens / est_total_lifetime_tokens)
```

Both inputs have to come from the provider. An example of the first is Mistral's audited LCA: 20.4 kt CO2e and 281,000 m³ water for Large 2 training + 18 months of use, Jan 2025. That figure contains use as well, so it is an upper limit for the training part. An estimator is planned (ROADMAP.md step 4.6).

---

### 4.8 Open weights and the path to better evidence

Openness is recorded because it changes what evidence is *obtainable*, not because it changes the physics:

- An open-weight model can be metered. Anyone serving it can log accelerator and host power and replace the T4 value (×/÷ 3) by a T1 value (×/÷ 1.15) for the deployment that was metered.
- A closed API model cannot be metered by its user. A third-party benchmark of the API can lift its row to **T3**: five superseded rows are there (GPT-4o, GPT-4o mini, GPT-4.1 nano, o3 and Claude 3.7 Sonnet). Only the provider can lift it to **T2**, by publishing a figure for its service. The ceiling for an API row is T2.

GAIA therefore treats the openness column as a **measurability** flag. For closed rows, the step that a user can take is to ask the provider for disclosure (§6, lever 9). Openness is not a quality or licence judgement: "open weights" here means the checkpoint is downloadable and servable, which is what makes metering possible. Licence terms are recorded separately and vary widely.

---

## 5. Interpretation: grades that mean something (Module I)

### 5.1 Task classes

Requests are graded **within their task class** — comparing a reasoning-agent workload to an autocomplete query is meaningless. Classes:

| Class | Description | Typical output tokens | Default tokens (input / output) |
|---|---|---|---|
| **L — Light** | Classification, extraction, short chat, autocomplete | ≤ 100 out | 300 / 80 |
| **S — Standard** | General assistant use, summarisation, translation | 100–500 out | 500 / 300 |
| **H — Heavy** | Long-form generation, RAG over large contexts, code generation | 500–2000 out | 2000 / 1000 |
| **R — Reasoning/agentic** | Extended thinking, multi-step agents, deep research | > 2000 out (incl. hidden reasoning tokens) | 2000 / 4000 |

The output ranges and the default token counts are conventions of this method. They are not measurements and have no source. With them, one request in the Reasoning/agentic class needs 12 times the energy of one request in the Standard class on the same model, and that ratio follows from the chosen token counts alone. Enter your own counts from the usage data of the provider when you have them. Both tools show a notice when the output lies outside the typical range of the class.

26 of the 118 current models always reason, and hidden reasoning tokens use energy too. Such a model belongs in the Reasoning/agentic class, or its hidden tokens have to be counted in the output. Both tools show a notice when such a model stands in another class.

### 5.2 Efficiency grade (A–E)

Grades are assigned on **central-estimate energy per request** against fixed, logarithmic, task-conditioned bands. Fixed absolute bands (rather than percentile ranks) keep grades stable over time and auditable. Each limit is 3 to 3.3 times the one before.

**Wh per request (central estimate, full-stack):**

| Grade | L | S | H | R |
|---|---|---|---|---|
| **A** | ≤ 0.1 | ≤ 0.3 | ≤ 1.0 | ≤ 3.0 |
| **B** | ≤ 0.3 | ≤ 1.0 | ≤ 3.0 | ≤ 10 |
| **C** | ≤ 1.0 | ≤ 3.0 | ≤ 10 | ≤ 30 |
| **D** | ≤ 3.0 | ≤ 10 | ≤ 30 | ≤ 100 |
| **E** | > 3.0 | > 10 | > 30 | > 100 |

A limit belongs to the better grade. So does an energy that is above the limit by at most 10⁻¹² of it. Without this allowance, a request of 0.2 Wh × 1.5 would miss the limit of 0.3 Wh by the rounding error of the computer.

**What the limits rest on.** Two published figures lie behind the limits of A and B in the Standard class: 0.24 Wh for the median Gemini Apps text prompt falls in A, and 0.34 Wh for the average ChatGPT query falls in B. All other limits continue the spacing and are design choices. No measurement anchors grade E. The benchmark figures for o3 (Jegham et al.) show where long reasoning falls: a medium prompt of 21.4 Wh is grade C in the Reasoning/agentic class, and a long prompt of about 33 Wh is grade D there and grade E in the Heavy class.

**How to read the letter.** With the default token counts of §5.1, every one of the 118 current models gets an A or a B in every task class, with each of the five facility profiles. In the Standard class with the facility not known, 96 get an A and 22 a B. For such requests the letter separates little, and the value in Wh and its place inside the band carry the information. Grades C to E appear when a request uses many more tokens than the default. The letter belongs to the central value. For 36 of the 118 models in that Standard case, the bounds reach into another grade. Both tools therefore show the letters at the low and at the high bound too.

Carbon and water intensities are **reported, not graded**, because the region and facility dominate them (P3) and the choice of the model cannot fix that. Grading energy grades the thing the user controls.

### 5.3 Fit-for-purpose check (replaces the v1 "benefit score")

GAIA 1.0 scored "benefit" as `Efficiency×0.4 + Quality×0.3 + Strategic×0.3` on self-assessed 1–10 inputs, which is false precision on subjective data. GAIA 2.0 replaced it with three auditable yes/no questions per use case (AFNOR SPEC 2314's frugality logic). They stand in `data/frugality.csv`:

| # | Question | What counts as evidence | If the answer is no |
|---|---|---|---|
| 1 | **Necessity.** Does the task need generative AI, rather than search, a template, rules or a person? | A note of the simpler options considered and why they were rejected | Try the simplest alternative first. A request that is never sent uses no energy |
| 2 | **Right-sizing.** Has a model at least one capability class smaller been tested on this task within the last two model generations, with documented quality results? Answer yes if the model is already in the smallest class. | The smaller model, the task sample, the quality measure and threshold, the result and the date | Test the smaller model suggested under Next steps and write the result down |
| 3 | **Token discipline.** Are prompts, retrieved context and reasoning budgets bounded, with limits and caching in place? | The token limits, thinking budget and measured cache hit rate in force | Set maximum output tokens and a thinking budget, and cache repeated context |

A user of a model in the smallest class cannot test a smaller one. The right-sizing question then counts as passed, because no smaller class exists in the table.

The result is a frugality flag, reported next to the grade:

- **F0**: all three questions are answered yes.
- **F1**: one is answered no and the other two yes.
- **F2+**: two or three are answered no. Two failures settle the flag whatever the third answer is.
- **Not assessed**: a question is open and fewer than two are answered no. A check that nobody made is not a pass. Both tools start in this state.

A yes needs a note of the evidence. The tools accept a yes without one. The report then counts the use cases that pass the right-sizing question without a note.

An "A-graded" use case at F2 (an efficient model doing an unnecessary job) is worse than a "C at F0". No composite score is computed. The pair (grade, flag) *is* the result. Collapsing them into one number is exactly the arbitrariness that GAIA 2.0 set out to remove.

### 5.4 Decision guidance

| Grade | Flag | Guidance |
|---|---|---|
| A–B | F0 | Proceed; monitor quarterly |
| A–B | F1 or F2+ | Efficient but wasteful by design: fix what the fit-for-purpose check found first |
| A–B | Not assessed | Efficient per request. Answer the three fit-for-purpose questions to complete the assessment |
| C–D | F0 | Justified heavy use: apply mitigation measures and set an intensity-reduction target |
| C–D | F1 or F2+ | Priority for intervention |
| C–D | Not assessed | Heavy per request. Answer the three fit-for-purpose questions to find out whether the use is justified |
| E | any | Re-architect: reasoning budgets, model routing, or task redesign before scale-up |

The table is `data/guidance.csv`, and both tools print its sentences.

No "prohibited" verdicts: GAIA is a decision-support instrument, not a regulator. Thresholds triggering mandatory review are an organizational policy choice layered on top.

---

## 6. Mitigation catalogue (Module A′) — evidence-ranked

Each lever states its effect, the kind of evidence behind it, and the source. The tools call a lever a measure. An "up to" figure from marketing is not accepted as an effect. The table is `data/mitigation.csv`.

| # | id | Lever | Acts on | Kind of evidence | Effect | Evidence |
|---|---|---|---|---|---|---|
| 1 | `right_size` | **Right-size the model (route each task to the smallest adequate model)** | energy | measured | 10-70x energy difference between frontier-reasoning and small efficient models on identical prompts | Jegham et al. arXiv:2505.09598 (o3 vs GPT-4.1 nano >70x); AI Energy Score leaderboard spreads |
| 2 | `reasoning_budget` | **Cap reasoning/thinking budgets on bounded tasks** | energy | measured | Reasoning modes average ~30x the energy of standard generation; explicit budgets recover most of it | AI Energy Score v2 (2025); Jegham et al. arXiv:2505.09598 (o3: 21.4 Wh/medium, >33 Wh/long prompt) |
| 3 | `clean_region` | **Choose low-carbon hosting regions** | carbon | measured | Grid carbon intensity spans about 24x across the regions in data/regions.csv, from 30 g CO2e/kWh (Sweden, Norway) to 708 (India) | Ember Global Electricity Review (2024 data); data/regions.csv |
| 4 | `output_length` | **Bound output length; prompt and token discipline** | energy | modelled | Per-request energy is approximately linear in output tokens; halving median output roughly halves energy | Physics of autoregressive decoding; Luccioni et al. FAccT 2024 |
| 5 | `cache` | **Cache repeated context and responses** | energy | modelled | Removes prefill recomputation for cached input tokens; the saving equals your measured hit rate applied to the input share of the request (§4.1) | Provider prompt-caching documentation; modelled explicitly in GAIA's cached-input term |
| 6 | `sparse` | **Prefer sparse (mixture-of-experts) serving at equal capability** | energy | modelled | Per-token energy scales with ACTIVE, not total, parameters: the current frontier open-weight models in data/models.csv activate 13-104B of 218B-2.8T parameters | FRAMEWORK.md 4.5 Tier-4 model; published active-parameter counts in data/models.csv |
| 7 | `batch` | **Batch requests / schedule flexible jobs off-peak** | energy | not quantified | Raises serving utilisation, so each token takes less energy, and can move work into hours with a cleaner grid. No effect size is published here because no source has been recorded for one | Direction only: the utilisation term u of FRAMEWORK.md 4.5 |
| 8 | `meter` | **Meter an open-weight deployment (move the row from T4 to T1)** | uncertainty | no saving | Does not reduce energy: it reduces UNCERTAINTY, from a modelled ×/÷ 3 band to a measured ×/÷ 1.15 band | GAIA principles P1/P2 and 4.8; CodeCarbon / nvidia-smi plus host power |
| 9 | `disclosure` | **Prefer providers that disclose measured footprints** | uncertainty | no saving | Does not reduce energy: it turns a T4 estimate (×/÷ 3) into T2 data (×/÷ 1.5) and creates market pressure for transparency; only two providers currently publish full-stack or audited figures | Google arXiv:2508.15734; Mistral AI environmental report (2025); GAIA principle P1 |
| 10 | `accelerators` | **Adopt newer accelerator generations** | embodied | manufacturer | ~24% lower embodied carbon per FLOP (B200 vs H100) and higher FLOPs/J in serving; a disclosure ask for vendor management, not a user action | NVIDIA HGX embodied-carbon disclosures |

**Order.** The number is the place in the catalogue and not the size of a saving. Levers with a measured effect come first (1 to 3). For lever 2 the gap between the modes is measured, and no number is recorded for the part that a budget recovers. Then follow levers whose effect follows from the equations of §4 (4 to 6). Lever 7 has no effect size, because no source is recorded for one. Levers 8 and 9 save nothing and improve the evidence. Lever 10 rests on the figure of a manufacturer and is a decision of the provider.

**Effects in the tools.** The effect column describes what the source or the equations say in general. The Act page and the Mitigation sheet compute levers 1 to 6 from your own inputs, one at a time and as a joint plan. Effects do not add up: the plan is computed as a whole. When the two energy figures of a model switch rest on different kinds of evidence, or the region is not known for lever 3, the tools give the direction and no percentage.

Provider-side levers a *user* cannot pull (PUE improvement, clean-power procurement, WUE engineering) are questions to the provider and not user actions. The Act page writes a message that asks for the energy figure and its boundary, the regions, the PUE and WUE, and the market-based factor.

Two entries deserve emphasis because they are routinely confused with energy savings. **Lever 8 (meter an open-weight deployment) reduces uncertainty, not consumption.** It replaces a modelled band of ×/÷ 3 by a measured band of ×/÷ 1.15, which is a change in what you know and not in what you burn. **Lever 9 (prefer providers that disclose) likewise saves nothing directly.** Only the provider can lift a closed API row to T2 (§4.8), and this lever is a procurement action. Both belong in the catalogue because a framework whose dominant uncertainty is provider opacity must name the levers that act on the opacity itself.

One further caution applies to every model-substitution lever: an energy saving is not a quality claim. GAIA's capability classes are coarse buckets, and the right-sizing question of §5.3 exists precisely to force a documented evaluation of the smaller model on the actual task before a substitution is counted as available.

---

## 7. Comparability: where GAIA sits among frameworks

GAIA is designed to be *restatable* in the other instruments' terms — the crosswalk is the point.

| Framework | Organization | Type | What it does | Relation to GAIA |
|---|---|---|---|---|
| **SCI (ISO/IEC 21031:2024)** | Green Software Foundation / ISO | Standard (rate) | SCI = (E×I + M)/R per functional unit | GAIA computes exactly E, I, M and R; any GAIA result restates as an SCI score (energy → E, location CI → I, embodied → M, functional unit → R) |
| **SCI for AI** | Green Software Foundation | Standard extension | SCI adapted to the AI lifecycle, including the training/inference split | GAIA's Assess module follows it for inference; GAIA adds water, grading, the fit-for-purpose check and the decision layer SCI deliberately leaves out |
| **AI Energy Score** | Hugging Face, Salesforce, Cohere, Carnegie Mellon | Benchmark + rating | Standardised GPU-energy benchmark on fixed hardware, with star ratings per task | Consumed as T3 data after the serving-stack correction; GAIA grades your deployment, not the bare model |
| **ML.ENERGY Leaderboard** | University of Michigan | Benchmark | Open, reproducible per-request energy measurements for open-weight models | A second independent T3 source; especially valuable for the open-weight rows GAIA cannot otherwise measure |
| **EcoLogits** | GenAI Impact | Software library | ISO-14044-based per-request estimates for API models | Peer methodology for GAIA's T4 estimates; GAIA is spreadsheet-first and adds the organizational workflow |
| **CodeCarbon / Green Algorithms** | Open source / academic | Measurement tools | Meter or estimate compute energy and carbon during execution | GAIA's T1 data source, and the recommended path for any self-hosted or open-weight deployment |
| **AFNOR SPEC 2314: Frugal AI** | AFNOR | Reference framework | Lifecycle methodology, best practices, and the imperative to question the need | GAIA's fit-for-purpose check descends from it; GAIA adds quantitative grading and uncertainty tiers |
| **ITU-T L.1410 / ISO 14040-44** | ITU / ISO | LCA standards | Boundary and allocation rules for ICT life-cycle assessment | Govern GAIA's boundary declarations and cut-off disclosures |
| **GHG Protocol: Scope 2 guidance** | WRI / WBCSD | Accounting standard | Corporate inventories with dual location- and market-based reporting | GAIA totals feed Scope 2/3 line items; dual reporting (P6) is inherited from it |
| **LLMCarbon** | Academic (ICLR) | Predictive model | End-to-end carbon prediction across training, inference and embodied hardware | A reference for attributing training energy, which FRAMEWORK.md §4.7 describes and no GAIA tool computes yet |
| **EU AI Act: Art. 53(1)(a), Annex XI** | European Commission | Regulation | Documentation duties for providers of general-purpose AI models, including the known or estimated energy consumption of the model | The disclosure request on the Act page asks for per-request energy; a provider's answer enters the model table as T2 data |
| **ISO/IEC TR 20226:2025** | ISO/IEC JTC 1/SC 42 | Technical report | Environmental sustainability aspects and metrics of AI systems across the lifecycle | GAIA is designed to support it. It covers energy, carbon and water, not materials or waste, and no clause-by-clause crosswalk exists yet |
| **ITU-T L.1801** | ITU-T Study Group 5 | Recommendation | Guidelines for assessing the environmental impact of AI systems | L.1801 gives the guidelines; GAIA is designed to support them without code, and no clause-by-clause crosswalk exists yet |
| **Boavizta / Datavizta** | Boavizta | Open database + calculator | Manufacturing and use-phase impacts of IT hardware, including servers and accelerators | Source for GAIA's embodied-carbon anchors; GAIA amortises them into a per-request adder |

The table is `data/frameworks.csv`. COMPARISON.md compares nine instruments capability by capability and counts SCI and SCI for AI as one. None of the nine offers this combination: (a) uncertainty-tiered estimates usable *without* provider cooperation, (b) water alongside carbon, (c) task-conditioned grading of deployments, (d) an explicit frugality check, and (e) a web page and an Excel workbook that need no code.

### 7.1 Macro-framework alignment (UN SDGs and corporate reporting)

Beyond the technical instruments above, GAIA's outputs are mapped onto elements of the frameworks organizations report against: **UN SDG targets** 6.4, 7.2/7.3, 8.4, 9.4, 12.2/12.6 and 13.2/13.3 (measurement hooks only: GAIA quantifies the environmental *cost* of AI, and whether an application advances an SDG, "AI for Good", is out of scope, the same boundary ISO/IEC TR 20226 draws); **GRI** 302/303/305; **ESRS** E1/E3 under CSRD (GAIA's P6 dual Scope-2 reporting is required by ESRS natively); **IFRS S2**; **CDP**; **SBTi** baselines; and **UN Global Compact** Principles 7–9. The full mapping table, the capability matrix against nine instruments, and the gap analysis live in **COMPARISON.md**. The mapping is `data/alignment.csv` and also ships as the "SDG & Reporting Map" sheet in the Excel workbook. It names the output that supports an element of a framework. GAIA does not write the filing itself. Two rules bound every such claim: SDG/report statements must trace to an actually produced GAIA output (P1), and goal-badging without numbers is non-conforming.

---

## 8. Reporting and disclosure

A conforming GAIA report contains, per use case and in aggregate:

1. **Inventory declaration** (Module G outputs, incl. boundary deviations)
2. **Intensity results** — energy Wh/R, carbon g CO2e/R (location AND market), water mL/R — each as low/central/high with tier labels
3. **Totals** — monthly kWh, kg CO2e (dual), litres
4. **Grade + frugality flag** per use case (§5)
5. **Data-quality statement** — share of results by tier; plan to move up-tier
6. **Mitigation commitments** — chosen levers, intensity targets, review date
7. **Factor vintages** — grid CI year, PUE/WUE sources, model-database version

The web page and the workbook write these seven parts from the inventory of use cases. The page gives the report as a page, as PDF through the print dialog, and as Markdown, JSON and CSV. The workbook gives it as the sheet Report. For item 6 the workbook has a field for a target of your own, and the page reports the expected change of each chosen measure. Both begin with a list of what is missing, for example a market-based factor, an open fit-for-purpose question, or an off-site water factor without a source. A report with such gaps is not yet conforming, and the list says so instead of hiding it. The tools state intensities per request, and other functional units can be read in the estimator and on the Assessment sheet.

**SCI.** Report `(E×I + M)/R` using location-based I.

**GHG inventory.** The deployment path decides where the operational carbon `C_op` belongs:

| Deployment | Scope of the operational carbon |
|---|---|
| Provider API | Scope 3, category 1 (purchased goods and services) |
| Rented cloud servers | Scope 3, category 1, or Scope 2 where the inventory treats the rented servers as under operational control |
| Own hardware | Scope 2 (purchased electricity) |

Embodied carbon belongs in Scope 3 for every deployment path. Scope 3 category 1 for the use of an API follows the four-tier methodology of arXiv:2606.10660. The consolidation rules of the organization have the last word.

---

## 9. Governance of the framework itself

- **Versioning:** semantic. Refreshed data (grid CI vintages, new models) and new features bump the minor version. A methodology change bumps the major version and requires a documented rationale against P1–P7 in DECISIONS.md. A methodology change is anything that gives another result for the same input and the same data: an equation, a constant, a tier factor, a class anchor, a grade limit, or a rule of the fit-for-purpose flag. A text that describes the method more exactly, a check of the input, or a preview that is labelled as one is not.
- **Reproducibility:** both published tools are *generated*. `build_workbook.py` emits the Excel workbook from the data tables in `data/`, the sheets in `gaia/workbook/` and two documents (this one and CHANGELOG.md). `build_site.py` emits `index.html` from `data/` and the sources in `web/`. Neither artifact is hand-edited, and the automated checks fail when a committed file is not what its sources build. This specification is written by hand. A test compares its tables and constants with `data/`.
- **Three implementations, one set of equations.** The §4 equations exist as a Python reference (`gaia/engine.py`), as JavaScript in the web page (`web/js/engine.js`), and as Excel formulas in the workbook. `tests/test_engine.py` evaluates all three on the same cases and on every row of the tables, and fails if any of them disagrees. Python and JavaScript are also compared on 10,000 random use cases.
- **Published test vectors.** `tests/vectors/engine-v2.json` holds 230 cases with inputs, results and a tolerance. A tool that reproduces them computes what GAIA computes.
- **Data validation gates the build.** Both builders refuse to publish if any row breaks the framework's own rules (`gaia/validate.py`): bounds that do not bracket a central value, a band narrower than its tier permits on either side, T4 bounds that do not follow the rule of §4.5, a PUE below 1.0, a missing source of an energy, grid or facility factor (P1), duplicate rows, grid factors more than 36 months old, or grade bands that do not increase. Three weaknesses give a note and do not stop the build: grid factors more than 18 months old, an off-site water factor without a source, and bounds more than 10% wider than the tier needs.
- **Update cadence:** model database and grid factors reviewed at least twice yearly. The field moves fast in both directions. Google reports for the median Gemini Apps text prompt that energy fell 33 times and carbon 44 times within one year (arXiv:2508.15734). That is the provider's own claim about its own service. Reasoning modes raised the energy of a request about 30 times on average in AI Energy Score v2.
- **Corrections:** an error found in any published number is fixed in the data table with a changelog entry, never silently. Version 2.2.0 did not keep this rule. The 2.3.0 entry of CHANGELOG.md lists the changed values that its own entry left out.

## 10. Known limitations (stated, per P2)

- **Most figures are modelled.** Closed providers do not disclose per-model serving data. 124 of the 134 model rows are T4, and so are 116 of the 118 current ones, with bounds of about a third to three times the value. This is a property of the industry and not of the framework. GAIA makes the opacity itself visible, which is the point of the tier column.
- **The published bounds cover the energy figure of the model only.** The spread of k, PUE, WUE, grid intensity, EWIF and the embodied share comes on top (§4.5). The preview shows it.
- **Sparse models may be far too low.** The only sparse model with a benchmark, DeepSeek-R1, stands 36 times above the derived value of DeepSeek-V3.2 with the same number of active parameters, and the bounds of the two do not overlap (§4.5). The conflict is not resolved. 39 of the 77 current derived rows are mixtures of experts.
- **The hardware constant is dated.** The physics model is pinned to an H100-class accelerator at dense BF16 precision and a serving utilisation of 0.3. Newer accelerator generations, FP8 or FP4 precision, continuous batching and speculative decoding all raise tokens per joule. For dense models on a modern, well used fleet the derived values are therefore more likely too high than too low. This does not hold for sparse models, for the reason above. The constant is not adjusted without a sourced replacement, because guessing a better constant would trade a documented assumption for an undocumented one (P1).
- **An own server can use much more.** The derived values assume a utilisation of 0.3. At 0.1 the same formula gives three times the energy per token, and a deployment that is idle most of the time lies higher still. Meter it (§4.8).
- Benchmarks measure specific hardware/serving configurations; production fleets differ (batching, quantization, speculative decoding can shift per-token energy several-fold in either direction).
- **Class anchors do not distinguish models.** Closed rows sharing a capability class share an energy value, except that three Gemini Pro rows use the second Frontier anchor and GPT-5 keeps an older one (§4.5). That is a statement about the absence of disclosure, not a finding that the models are equally efficient. Any comparison between two closed rows of the same class is comparing two placeholders.
- **Closed and open rows cannot be compared by size.** One is a placeholder and the other a derived value (§4.5). Most of the gap can be the method.
- **The tables do not meet P1 everywhere.** The off-site water factor has no recorded source for 18 of 20 regions. The facility profiles carry no date. In 123 of the 134 model rows the vintage repeats the release date of the model, so it does not date the figure. No measurement is cited for k. No source of a model row is a URL. 38 context windows and 9 parameter counts come from automated readings of the official pages, and no person has confirmed them. ROADMAP.md, section "Evidence that needs a person", lists these and other open questions with what would settle each.
- **The grid factors are of 2024** and are annual averages, which ignore hourly variation. Hourly and marginal emissions are planned for a later major version (ROADMAP.md step 4.4). The table has no African region.
- **Water is the weakest link.** EWIF varies by basin and season, and *water stress context* (WHERE a litre is drawn) matters as much as volume. GAIA reports volume. It does not assess water stress yet (ROADMAP.md step 1.4).
- **Embodied carbon follows the grid, although the hardware does not.** It is a share of location-based carbon, so it is small on a clean grid and large on a dirty one for the same server (§4.6).
- Rebound effects (efficiency → more usage) are real and unmodelled; the frugality flag is the partial control.
- **Coverage currency varies by provider.** The database is refreshed by research passes that do not always reach every vendor. Rows carried forward without re-verification say so in their `basis`: two rows of xAI and three of Amazon. A provider whose newest model is missing is a gap in the refresh, not evidence that nothing newer exists.
- **Reasoning tokens are only partly visible.** Where a provider hides its reasoning trace, the output-token count a user can observe understates the work performed, and 26 of the current models always reason. The Reasoning/agentic task class and its token profile are the intended compensation; a metered token count from provider usage data is better.
- **The letter separates little.** With the default token counts every current model is graded A or B (§5.2). Read the value and its bounds beside the letter.

## 11. Foundational sources

Measurement & disclosure: Elsworth et al. (Google), *Measuring the environmental impact of delivering AI*, arXiv:2508.15734 (2025) · Mistral AI × ADEME/Carbone 4, *LCA of Mistral Large 2* (2025) · OpenAI (Altman), per-query energy statement (2025) · Epoch AI, *How much energy does ChatGPT use?* (2025).
Benchmarks: Jegham et al., *How Hungry is AI?*, arXiv:2505.09598 (2025) · Luccioni et al., *AI Energy Score* v1–v2 (2025) · Luccioni, Jernite & Strubell, *Power Hungry Processing*, FAccT (2024).
Water: Li, Yang, Islam & Ren, *Making AI Less "Thirsty"*, arXiv:2304.03271 (2023; CACM 2025) · Macknick et al., operational water factors (2012).
Lifecycle & embodied: Luccioni, Viguier & Ligozat, *BLOOM LCA*, arXiv:2211.02001 (2022) · Faiz et al., *LLMCarbon*, ICLR (2024) · Boavizta server-impact database · NVIDIA HGX embodied-carbon disclosures.
Standards: ISO/IEC 21031:2024 (SCI) · GSF *SCI for AI* (2025) · ISO 14040/14044 · ITU-T L.1410 · AFNOR SPEC 2314 (2024) · GHG Protocol Scope 2 Guidance · EU AI Act Art. 53(1)(a), Annex XI (the text of the Regulation was not read for versions 2.3 to 2.5, see ROADMAP.md).
Uncertainty: JCGM 100:2008, *Guide to the expression of uncertainty in measurement*.
Accounting methodology: *Accounting for AI Inference in Corporate GHG Inventories: A Four-Tier Methodology for Scope 3 Category 1 Reporting*, arXiv:2606.10660 (2026).
Context data: Ember *Global Electricity Review* (2025, 2024 data) · IEA *Electricity 2025* / *Energy & AI* (2025) · Uptime Institute *Global Data Center Survey* (2025) · operator sustainability reports (Google, Microsoft, Meta, AWS).
Model metadata: provider model cards, API documentation and release notes for every row in `data/models.csv`. The `source` column names the document. Parameter counts, architectures, licences and context windows are read from those cards; where a provider publishes none (no closed row has a parameter count), the field is left empty rather than estimated. The cards of the open models were read again in December 2026, and the card of Mistral Medium 3.5 on 1 January 2027. The differences stand in `evidence/` with quotes and addresses.

---

*GAIA 2 keeps the founding idea of GAIA 1.0, that AI's environmental cost should be visible at the moment of decision, and replaces the invented arithmetic between the idea and the answer by standard formulas, sourced factors and stated assumptions.*
