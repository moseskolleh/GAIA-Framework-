# Changelog

All notable changes to the GAIA Framework. Versioning is semantic: factor-table
refreshes bump the minor version; methodology changes bump the major version and
require a documented rationale against principles P1–P7 (FRAMEWORK.md §9).

Errors in published numbers are corrected in the data table with an entry here,
never silently.

---

## Unreleased

- **An outdated sentence is gone from the row of Mistral Large 3.** Its `basis` in `models.csv`
  said: "Mistral's frontier model is open-weight and Apache-2.0, so a self-hosted deployment can
  be metered to T1." Since October 2026 Mistral AI has published Mistral Large 4 and the preview
  of Mistral 5, and neither is under Apache-2.0. The row still says that you can meter your own
  deployment of Mistral Large 3. No number changed.

---

## 2.5.0 — 2027-01-01

The row of Mistral Medium 3.5 now follows the official pages. The table had called the model
closed, but Mistral AI has published its weights. No other row, no equation, no constant and
no grade band changed.

### What a user notices

- **Mistral Medium 3.5 has open weights.** You can run it on your own hardware and meter it
  there. The tools had said that only the provider can meter it. Its licence, a Modified MIT
  License, excludes companies with a monthly revenue above 20 million US dollars.
- **Its energy figure is about 3% lower.** It comes from the 128 billion parameters of the
  model and no longer from the placeholder of its class. With the default token counts the
  model keeps grade A in all four task classes.
- **Mistral Large 3 loses its smaller model.** Both tools suggest the newest model of the same
  maker that is one class smaller and has the same kind of weights. That was Mistral Small 4,
  which needs 86% less energy. Now it is Mistral Medium 3.5, which needs about 3.2 times the
  energy of Mistral Large 3, so the tools say that it saves nothing. You can still choose
  Mistral Small 4 on the Compare page.
- **Mistral Medium 3.5 gets another smaller model**, Devstral Small 2 instead of Claude Haiku
  4.5. The change to a sparse model shows a percentage now, because both figures come from the
  same formula.
- **Sixteen other open Frontier models get another smaller model.** Their makers have none that
  fits, so both tools suggest the middle one of the open Mid class, and Mistral Medium 3.5 is
  new in that class. For DeepSeek-V4-Pro, DeepSeek-V3.2, Kimi K2.6, GLM-5.2 and MiMo-V2.5-Pro
  it is Qwen3.6-27B instead of Qwen3.8-27B, and the saving stays the same. For
  DeepSeek-V3.2-Speciale, DeepSeek-R1, Kimi K3 and Kimi K2.7-Code it is Qwen3.8-27B instead of
  GLM-5.3-Flash, and the saving is smaller. For the other seven the suggested model saved
  nothing before and saves nothing now.
- **The notice "larger than the context window" appears later for Mistral Medium 3.5**, above
  256K tokens instead of 128K.
- **Saved use cases and files of older versions open with the new values.** The page does not
  say that a result has changed. Only a link made with 2.3.0 or 2.4.0 says that the result can
  differ.
- **An import finds the model by its size as well**, as in the name "mistral-medium-3.5:128b".

### Data corrections

**Mistral Medium 3.5 in `models.csv`.** The tier stays T4.

| Column | 2.4.0 | 2.5.0 |
|---|---:|---:|
| Weights | closed | open |
| Licence | proprietary | Modified MIT |
| Architecture | undisclosed | dense |
| Total and active parameters | not published | 128 billion |
| Context window | 128K | 256K |
| Wh per 1,000 output tokens, with the bounds | 0.3 (0.1 to 0.9) | 0.29 (0.096 to 0.87) |

**Where the values come from.** `evidence/model-cards-2026-12-30.csv` has five new lines, each
with a quote and an address. The energy figure and its bounds follow from the parameters
(FRAMEWORK.md §4.5). Software read the pages of Mistral AI on 1 January 2027. Two of these
readings did not know the values, and both found all five. No person has confirmed them, so the
lines have the state `applied`. DECISIONS.md says why they are in the table, and question 18 of
ROADMAP.md counts the numbers that still wait.

**The other models that the table calls closed.** Software searched the pages of their makers on
Hugging Face on the same day and found no published weights under their names. Meta has published
Muse Spark Open, a version of its own with additional safety training, and it stands in no row.
The context windows of the closed models are still not compared with the rule of FRAMEWORK.md
§4.5.

**The row stays `current`**, although Mistral AI has deprecated the model in its API since 31
October 2026. No written rule says when a row becomes legacy (ROADMAP.md, question 11).

---

## 2.4.0 — 2027-01-01

37 context windows, 8 parameter counts and the architecture of Granite 4.2 30B now have
the values of the official pages. Version 2.3.0 had listed these differences as open. No
equation, constant or grade band changed. The central energy figure changed in 2 of the
134 model rows.

### What a user notices

- **Granite 4.2 30B needs 3.35 times the energy that 2.3.0 showed.** IBM calls the model
  dense, so all of its 30 billion parameters are active. The table had counted 9. With the
  default token counts the model keeps grade A in all four task classes.
- **Qwen3 32B needs about 3% more energy.** It has 32.8 billion parameters and not 32.
- **Saved use cases and files of older versions open with the new values.** The page works out
  the list in your browser and every loaded file again, and it does not say that a result has
  changed. Only a link made with 2.3.0 says that the result can differ. A report that you
  exported keeps its figures and names its version.
- **Both tools say how many of these numbers no person has confirmed.** The sentence stands
  among the limitations. A row whose energy figure rests on such a number has a note as well.
- **The notice "larger than the context window" follows the new lengths.** It appears later
  for 33 models and earlier for four: Command A+, MiniMax-M2.7, Phi-4-reasoning-vision-15B
  and Qwen3-Omni-30B-A3B.
- **The model suggested as "one class smaller" changes for 13 open Frontier models.** Where a
  maker has no smaller model that fits, both tools suggest the middle one of the open Mid
  class. Granite 4.2 30B has moved up in that class, so the middle is another model.
  DeepSeek-V4-Pro, DeepSeek-V3.2, Kimi K2.6, GLM-5.2 and MiMo-V2.5-Pro now get Qwen3.8-27B
  instead of Llama 4 Scout. DeepSeek-V3.2-Speciale, DeepSeek-R1, Kimi K3 and Kimi K2.7-Code get
  GLM-5.3-Flash. For MiniMax-M3, Hunyuan Hy3, Intern-S1-Pro and Command A+ the tools now say
  that the middle model saves nothing. For DeepSeek-V4-Flash, MiMo-V2.5 and Arcee Trinity
  Large it saved nothing before and saves nothing now. Only its name is another one.
- **An import finds DeepSeek-V3.2 by its official size**, as in the name "deepseek-v3.2:671b",
  and no longer by 685b.

### Data corrections

**Energy figures in `models.csv`** (Wh per 1,000 output tokens, with the bounds)

| Model | 2.3.0 | 2.4.0 | What changed |
|---|---:|---:|---|
| Granite 4.2 30B | 0.02 (0.0066 to 0.06) | 0.067 (0.022 to 0.21) | Architecture MoE to dense, active parameters 9 to 30 billion |
| Qwen3 32B | 0.072 (0.024 to 0.22) | 0.074 (0.024 to 0.23) | Total and active parameters 32 to 32.8 billion |

**Context windows in `models.csv`.** The column has a written rule now. It holds the longest
length that the provider states, also when the user has to switch on an extension for it, such
as YaRN. Where the provider states none, or where the setting of the published model is newer,
it holds that setting. Command A+ is such a case. Its card gives 128K for the input and 64K for
the output, and two days later Cohere corrected the setting to 200,000 tokens.

For 14 of the 37 models the old value was the native length, which stands on the same card:
the ten Qwen models with 1M, the three Granite models and Ring-2.6-1T. These 14, the three
Nemotron 3 models and Arcee Trinity Large are published with a shorter setting than the table
now has. A server that runs one of them as published takes only the shorter length, and the
tools do not say so.

| 2.3.0 | 2.4.0 | Models |
|---:|---:|---|
| 8K | 16K | Comma v0.1-2T 7B |
| 32K | 128K | LFM2.5-2.6B |
| 128K | 256K | Gemma 4 31B, Gemma 4 26B-A4B, Gemma 4 12B, Ring-2.6-1T, Ling-3.0-flash, Step-3.7-Flash |
| 128K | 512K | Granite 4.2 30B, Granite 4.2 8B, Granite 4.2 3B, Arcee Trinity Large |
| 128K | 1M | DeepSeek-V4-Pro, DeepSeek-V4-Flash, Nemotron 3 Ultra, Nemotron 3 Super, Nemotron 3 Nano |
| 200K | 1M | GLM-5.3, GLM-5.3-Flash, GLM-5.2 |
| 256K | 1M | Qwen3.8-2.4T-A95B, Qwen3.8-27B, Qwen3.6-27B, Qwen3.6-35B-A3B, Qwen3.5-397B-A17B, Qwen3.5-122B-A10B, Qwen3.5-35B-A3B, Qwen3.5-27B, Qwen3.5-9B, Qwen3.5-4B, Kimi K3, MiMo-V2.5-Pro, MiMo-V2.5 |
| 64K | 16K | Phi-4-reasoning-vision-15B |
| 128K | 64K | Qwen3-Omni-30B-A3B |
| 256K | 200K | Command A+ |
| 1M | 200K | MiniMax-M2.7 |

**Total parameters in `models.csv`**, in billions. No result uses them.

| Model | 2.3.0 | 2.4.0 | Why |
|---|---:|---:|---|
| Gemma 4 E4B | 4.5 | 8 | The total with the embeddings. The active count stays 4.5 |
| Gemma 4 E2B | 2.3 | 5.1 | The total with the embeddings. The active count stays 2.3 |
| DeepSeek-V3.2, DeepSeek-V3.2-Speciale | 685 | 671 | 685 also counted a module for multi-token prediction that the published files hold |
| Qwen3-Omni-30B-A3B | 30 | 35.3 | All parts of the published model. 30 is the part that writes the text |
| Arcee Trinity Large | 420 | 398 | The count on the model card |

**Where the values come from.** `evidence/model-cards-2026-12-30.csv` holds the quote and the
address of each. The last of three automated readings, on 31 December 2026, was made without
knowing the values, and it found 45 of the 46. For Command A+ it gave the 128K of the card.
CONTRIBUTING.md asks that a person reads a number in its source (P1), and these were entered
before anybody had done so. DECISIONS.md says why, and question 18 of ROADMAP.md counts those
that still wait. A line of the evidence file gets the new state `confirmed` when a person has
read the value at its address.

**Still open** are six architectures, five release dates and two parameter counts (ROADMAP.md,
questions 18 and 19). Three of these lines are new. NVIDIA states 3.5 billion active parameters
for Nemotron 3 Nano on the model card and 3.2 billion in its report, and the table has 3. With
3.5 its energy figure would rise from 0.0067 to 0.0079. Mistral AI states 6.5 billion for
Mistral Small 4 on the model card and 6 billion in the announcement, and the table has 6. With
6.5 its energy figure would rise from 0.013 to 0.015. Liquid AI calls LFM2.5-2.6B hybrid on the
model card, and the table calls it dense.

**Not compared with the new rule** are the context windows of the models that the table calls
closed. At least one breaks it. Mistral Medium 3.5 stands with 128K and closed weights, and
Mistral AI names 256K on its model card and has published the weights.

### Web page

- A use case of the portfolio that was open in a tab during an update is called unsaved only
  when you have changed it. The page had compared the version number as well.
- The same holds after a reload for a row of version 2.2 with the model "Custom / my own model".
  The last digit of its lower bound had changed when the page read it again.

### Workbook

- The sheet Changelog also lists the changes that have no version yet. Until now it left out
  everything above the first version number.

---

## 2.3.0 — 2026-12-30

For the same valid inputs, the central energy, carbon and water results of every
model row equal those of 2.2.0. No equation, constant or grade band changed. The low
or high bound changed in 52 rows, and one row moved from T2 to T4. The release makes a
result easier to use and to check.

### What a user notices

- **An open question is no longer a pass.** The fit-for-purpose check says "Not
  assessed" until every question has an answer or two have failed. The page of 2.2.0
  opened with all three boxes ticked and showed F0 before anybody had checked anything.
- **An unknown region is shown as unknown.** With the row "Global average", both tools
  show beside the carbon result what the same use would emit on the cleanest and on
  the dirtiest grid of the table: 30 g CO2e/kWh (Sweden, Norway) and 708 (India). The
  published bounds are not widened. They cover the energy figure of the model only.
- **The source beside an energy figure is the source of that figure.** For a class
  placeholder it says that no figure has been published. For a derived value it names
  the GAIA formula. Version 2.2.0 printed the document behind the model facts there,
  which credited providers with energy figures they never published.
- **Models that always reason open in the Reasoning/agentic class.** 26 current models
  always reason. Choosing one moves the task class and the example token counts, says
  so, and offers undo. Counts that a person typed stay as they are.
- **Wrong inputs give a message and no grade.** Version 2.2.0 turned an empty or
  negative number into zero, limited the cached share to 0 to 100% without a word, and
  went on. On the page a wrong number of requests takes away only the totals, because the
  grade does not need it.
- **A file with your usage can be loaded, and a report comes out** (see Web page and
  Workbook below).
- **Links and saved portfolios of 2.2.0 still open.** In that version the three
  fit-for-purpose questions were ticked from the start. A tick in an old link is therefore
  not taken as an answer, and the page says so. Names longer than 120 characters are cut
  there, with a message.

### Logic

- **Preview of the 3.0 uncertainty method** (ROADMAP.md steps 3.1 to 3.4). The preview
  adds the spread of k, PUE, WUE, grid intensity, EWIF and the embodied share to the
  spread of the energy figure. It gives a 90% interval, the share of each factor in the
  uncertainty, the probability of each grade, and the probability that one option emits
  less than another. For an unknown region it uses the range across the region table. It
  changes no result and is labelled as a preview.
- **Results per functional unit** (FRAMEWORK.md §2.2): per request, per million output
  tokens, per user and month, and per finished outcome. On-site and off-site water are
  reported apart.
- **Savings are computed from the user's own inputs**, one measure at a time and as a
  joint plan, because effects do not add up. The tools call a lever of FRAMEWORK.md §6 a
  measure. When two figures rest on different kinds of
  evidence, or the region is not known, the tools give the direction and no percentage.
- **A request exactly on a grade limit gets the better grade**, as FRAMEWORK.md §5.2 says.
  A rounding error of the computer could push it over: 2.2.0 graded 0.2 Wh × 1.5 as more
  than 0.3 Wh.
- **Four notices** can stand beside a result and never change it: a model that always
  reasons in another class, an output length that is not typical of the class, a request
  larger than the context window, and a class placeholder.
- **One table for the constants.** Every method constant stands in `data/constants.csv`
  with value, bounds, unit, source and vintage, and no tool types one any more. The
  values are those of 2.2.0. New is z = 1.645, which only the preview uses.

### Data corrections

No central value changed. The list leaves out changes of spelling and punctuation.

**Bounds in `models.csv`.** The bounds of a T4 row are the central value divided by 3,
rounded down, and multiplied by 3, rounded up, both to two significant figures. In 51
rows one bound was a rounding step too wide. None was too narrow.

| Central (Wh per 1,000 output tokens) | Bound | 2.2.0 | 2.3.0 | Rows |
|---:|---|---:|---:|---|
| 1.2 | low | 0.39 | 0.40 | GPT-6 Astra, GPT-5.6 Sol, GPT-5.5, GPT-5.5 Pro, GPT-5.4, GPT-5.3-Codex, GPT-5.2, o3-deep-research, Claude Fable 5.1, Claude Mythos 5.1, Claude Opus 5, Claude Fable 5, Claude Opus 4.8, Claude Opus 4.6, Claude Opus 4.5, Gemini 3 Deep Think, Muse Spark 1.3, Muse Spark 1.2, Grok 4 |
| 0.8 | high | 2.5 | 2.4 | Gemini 3.1 Pro, Gemini 3 Pro, Gemini 2.5 Pro |
| 0.3 | low | 0.09 | 0.10 | GPT-5.6 Terra, GPT-5.4 mini, Claude Sonnet 5, Claude Sonnet 4.6, Claude Sonnet 4.5, Gemini 3.8 Flash, Gemini 3.7 Flash, Gemini 3.5 Flash, Gemini 3 Flash, Gemini 2.5 Flash, Mistral Medium 3.5, Grok 4 Fast, Amazon Nova Pro |
| 0.21 | low | 0.069 | 0.070 | Qwen3.8-2.4T-A95B |
| 0.072 | low | 0.023 | 0.024 | CWM (Code World Model) 32B, Qwen3 32B, Kimi K2.6, Kimi K2.7-Code, Olmo 3 32B |
| 0.05 | high | 0.16 | 0.15 | Amazon Nova Micro |
| 0.027 | low | 0.0089 | 0.0090 | Gemma 4 12B, Nemotron 3 Super, Jamba2 Mini |
| 0.025 | high | 0.076 | 0.075 | Step-3.7-Flash |
| 0.018 | low | 0.0059 | 0.0060 | Ministral 3 8B, Granite 4.2 8B, Apertus-8B |
| 0.009 | low | 0.0029 | 0.0030 | Qwen3.5-4B |
| 0.0081 | low | 0.0026 | 0.0027 | gpt-oss-20b |

**Other corrections in `models.csv`**

- **Mistral Large 2**: tier T2 to T4, bounds 0.14 to 0.56 become 0.093 to 0.84, central
  value 0.28 unchanged. The value is derived from 123 billion active parameters.
  Versions 2.0 to 2.2 labelled it T2 by mistake. The life-cycle assessment that the row
  cites covers training as well, so it gives no figure for inference energy per token.
- **Gemini 3 Pro**: architecture "undisclosed" to "MoE", as the text of the row already
  said.
- **ChatGPT (fleet average)**: the text now says why its bounds are wider than tier T2
  requires. OpenAI did not state the boundary of its figure.
- **GPT-4.1 nano**: "more than 70x below o3" is energy per prompt in the benchmark. The
  text now adds that the rates per token stored here differ by about 60 times.
- **o3**: the text no longer says that the row anchors grade E. The long prompt of 33 Wh
  is grade D in the Reasoning/agentic class.
- **Llama 3.1 8B, Llama 3.1 405B, Mistral Large 3, DeepSeek-V4-Pro**: superlatives and one
  quality comparison removed. The table contradicts "narrowest band in the database",
  "unique among frontier-class rows" and "the sparsest frontier row", and no source was
  recorded for the claim that sparse successors match Llama 3.1 405B.

**Model cards read again.** An automated assistant read the official pages of all 84
models with open weights twice. `evidence/model-cards-2026-12-30.csv` holds every
difference with the quote and its address. Corrected are words and one date:

- **Licence of 17 rows.** The five Gemma 4 models, Hunyuan Hy3 and Comma v0.1-2T are under
  Apache-2.0, MiMo-V2.5-Pro and MiMo-V2.5 under MIT, and Arcee Trinity Large under
  OpenMDW-1.1. Nemotron 3 Super and Nano have the NVIDIA Nemotron Open Model Licence.
  Qwen3.8-2.4T-A95B, Kimi K3, GLM-5.3, MiniMax-M3 and MiniMax-M2.7 have licences of their
  makers with conditions for commercial use. The table called these five Apache-2.0, MIT or
  Modified MIT.
- **Reasoning mode of 25 rows.** Nine models always reason: gpt-oss-120b, gpt-oss-20b, Muse
  Glimmer 30B, GLM-5.3, GLM-5.3-Flash, MiniMax-M2.7, Step-3.7-Flash, Olmo 3 32B and
  LFM2.5-2.6B. In five, reasoning can be switched off: Qwen3.8-27B, Kimi K2.6, Hunyuan Hy3,
  MiMo-V2.5-Pro and Intern-S1-Pro. Mistral Large 3, Jamba2 Mini and Jamba2 3B do not reason.
  Eight rows are mixed: Ministral 3 14B, 8B and 3B, Qwen3-Omni-30B-A3B,
  Phi-4-reasoning-vision-15B, Olmo 3 7B, Olmo Hybrid 7B and Arcee Trinity Large.
- **Architecture** of Granite 4.2 8B and 3B: hybrid to dense.
- **Release date** of Llama 3.2 3B and 1B: 2024-10-24 to 2024-09-25. The old date is that of
  the quantised versions.

No number was taken over, because a person has to read the source first. 37 context
windows, 8 parameter counts, 6 architectures and 5 release dates are open (ROADMAP.md,
questions 18 and 19). Two of them would change a result. IBM calls Granite 4.2 30B dense,
and the table counts 9 of its 30 billion parameters as active. The row now says that its
energy figure is probably about three times too low. Qwen3 32B has 32.8 instead of 32
billion parameters, which would raise its figure from 0.072 to 0.074.

**`regions.csv`**: no number changed. The new column `ewif_source` names the source of the
off-site water factor. It is filled for Global average and United States and blank for the
other 18 regions, because none is recorded. Both tools say so beside the figure. The notes
of Poland and India now claim the highest intensity within this table only, because the
table does not hold every grid.

**`mitigation.csv`**

- Lever 3: the span of grid intensity is about 24 times, from 30 (Sweden, Norway) to 708
  (India). The old text said about 20 times and "30-40 vs 600-750".
- Lever 6: the current open-weight Frontier models activate 13 to 104 billion of 218
  billion to 2.8 trillion parameters. The old text said 0.3 to 2.8 trillion.
- Lever 7 (batching): "single-digit to low-double-digit % energy" is withdrawn, because no
  source was recorded for it. The lever now gives a direction only.
- Lever 8 (own meter): "roughly a fourfold narrowing, achievable in an afternoon" is
  withdrawn. The two factors, ×/÷ 3 and ×/÷ 1.15, stay.
- Lever 9 (disclosure): "halves the interval" is replaced by the two factors, ×/÷ 3 and
  ×/÷ 1.5.
- New columns `id`, `short`, `acts_on` and `evidence_type`. The last one says for each
  lever whether its effect is measured (1, 2, 3), modelled (4, 5, 6), given by the
  manufacturer (10), not quantified (7), or no saving at all but better evidence (8, 9).

**Other tables**

- `equivalents.csv`: the sources of two factors now say that they are rounded down, 80
  phone charges per kWh from 83 and 15 showers per 1,000 L from 15.6. The factors are
  unchanged. A new column `id` names each row.
- `grading.csv`: new columns with the typical output length of each class, taken from
  FRAMEWORK.md §5.1. The bands are unchanged.
- `frameworks.csv` and `standards.csv`: GAIA is "designed to support" ISO/IEC TR 20226 and
  ITU-T L.1801. The old texts said that it implements or executes them, and no
  clause-by-clause crosswalk exists. GAIA follows SCI for AI for inference. No tool
  computes training. The article of the EU AI Act is now Art. 53(1)(a).
- `alignment.csv`: 18 of 25 rows now name what the tools produce. The levers behind
  SDG target 9.4 are 1, 2 and 10. The old row said 8, the number that newer accelerators
  had until 2.1.0. The EU AI Act row names Art. 53(1)(a) instead of Art. 40/51, and GRI
  305-3 names category 1 instead of 1 and 11.
- New tables: `constants.csv`, `guidance.csv`, `notices.csv`, `frugality.csv` and
  `glossary.csv`.

### Workbook

- 17 sheets instead of 14. New are **Inventory**, **Report** and **Glossary**.
- **Every formula cell carries its computed value.** The 207 formula cells of 2.2.0 had
  none, so previews and phones showed empty cells.
- **The Usage Log works.** In 2.2.0 its lookup read the capability class instead of the
  energy figure, so every filled row ended in an error. It also applied the region and
  facility chosen today to every past month. Each row now has its own region, facility,
  cached tokens and market-based factor.
- **Inventory**: one use case per row for up to 40 use cases, each with its own model,
  region and facility, and totals with low, central and high.
- **Mitigation**: each measure with a setting of your own, the joint effect of the measures
  you choose, and an owner, a target and a review date for each.
- **Report**: the seven parts of FRAMEWORK.md §8, filled from the Inventory and the plan,
  ready to print, with a list of what is still missing.
- The Assessment takes your own measured or disclosed values, shows results per
  functional unit and the preview, and names the first invalid input. While an input is
  invalid it shows no grade.
- **Damaged rows are named and stay out of the totals.** One kind holds an error value such as
  #N/A, also in a model row of your own. In the other kind, cells were cut or dragged. The
  formulas of a spreadsheet follow such cells and would then read the wrong ones.
- Lists refuse unknown entries. Sheets are protected without a password, so that a
  formula cannot be overwritten by accident.
- Texts and numbers have room. Rows are high enough for the longest message and for a name of
  two lines, and large numbers do not turn into ####.

### Web page

- Eight views: Estimate, Compare, Portfolio, Act, Report, Models, Method and Data.
- **Import of usage data**: the usage exports of the OpenAI and Anthropic APIs,
  OpenTelemetry GenAI traces, and any table once its columns are named.
  - A unit can stand in the heading, as in "Requests (thousands)", in a title such as "Usage
    in thousands of tokens", in the line below the headings, or in a cell such as "1.2M".
  - Tokens written to a prompt cache count as input, and the thinking tokens that Google
    lists beside the answer count as output.
  - Rows that add up others are found by their label or by their numbers, also when a table
    has a sum for each team and one for all of them.
  - Dates are days, weeks such as 2026-W45, months or times. Rows that begin at midnight in
    another time zone are days too, also where the clocks change. A count per day is added up
    only when the rows are days.
  - The page names what it leaves out: sums, examples, a second table in the same file, cells
    that are no number, and columns with counts that it does not use. It says when there is no
    column for input tokens.
  - It also names a heading with a word that it does not know, and a cell such as 1.250 when
    the file does not settle whether that is 1,250 or 1.25.
  - It ends with the sums that it read, so that you can compare them with your file.

  The file is read in the browser and is not sent anywhere.
- **Compare**: the current estimate against up to four alternatives.
- **Portfolio**: totals with bounds, a list of what to do first, import and export as CSV
  and JSON, and undo. A list of use cases from a spreadsheet can be loaded too. The page
  names what it does not recognise in it. A portfolio holds up to 2,000 use cases.
- **Act**: the ten measures applied to the use case, their joint effect, an owner, a review
  date, and a message that asks the provider for a measured figure.
- **Report**: the seven parts of FRAMEWORK.md §8 on the page, as Markdown, as JSON, as CSV,
  and as PDF through the print dialog. It lists what is missing.
- **Own figures** from a meter reading, a published value or the number of active
  parameters. The JSON file keeps the meter reading behind the figure. Somebody who does
  not know the model can start from its class.
- Every number behind a result is listed with its bounds, its kind of evidence and its
  source. The glossary explains the technical terms.
- **Links**: every view and every estimate has an address. A link that a message changed or
  cut off still opens as far as it can be read, and the page says so. A number at the cut
  is left out, because 25 can be the start of 250,000.
- When the browser cannot store the portfolio, the page says so and asks you to export it.
  What a second tab stores in the meantime stays in the list of both tabs.
- A page opened as a file on the computer keeps a second copy of the portfolio in its tab.
  Chromium browsers sometimes show such a page an empty store after a reload.
- A Content-Security-Policy forbids the page to load anything from the network and to
  send requests in the background. The page weighs about 337 KB (2.2.0: 263 KB) and has a
  budget of 350 KB.

### Tests and build

- `VERSION` holds the number and date of the release for both tools.
- The package `gaia/` holds one loader for all tables, the Python reference engine, the
  validation rules and the sheets of the workbook. The page is built from the modules in
  `web/js/` and `web/css/` in the order of `web/modules.json`. They replace one script of
  1,753 lines and one stylesheet of 706. The page stores a value that stands in several rows
  of a table only once, and its functions have short names there.
- **Published test vectors.** `tests/vectors/engine-v2.json` holds 230 cases with plain
  inputs, results and a tolerance. A tool that reproduces them implements the method.
- The three engines are compared on these cases and on every row of the tables, Python and
  JavaScript also on 10,000 random use cases. Principles P2, P3, P4 and P6 are tested as
  properties of these use cases.
- 1,500 random usage tables and 1,500 random lists of use cases go through the import, with
  headings, dates, units and number formats of different programs and languages. What went in
  has to come out. The length of a period is checked for days, weeks and months in ten time
  zones.
- The closed form of the preview is compared with 100,000 random draws per case. The
  allowed difference for a bound is 10%, 20% when the region is not known, and 25% when an
  entered embodied share lies far above its usual range.
- New tests cover the validation rules, the data inside the page, the documents, the page
  logic, the workbook, and the published page in a browser. The browser tests also check
  the use by keyboard, accessibility with axe-core, and the layout from phone to desktop,
  in the standard font of the system and in a wide one.
- `python3 tests/stated.py` writes the numbers of today's tables into the sentences of the
  documents that state them. A test fails while one of them is out of date.
- **Stricter validation.** The build now refuses a bound that is too narrow on one side and
  a T4 bound that does not follow from its central value. It also refuses an empty source in
  every table of factors, duplicate rows in every table, a PUE below 1.0 at its low bound,
  grid factors older than 36 months, and a legacy model as the one that both tools open with.
- `make build`, `make check`, `make test` and `make browser` run what CI runs. CI uses
  Python 3.11 and 3.13 and fails when the page or the workbook is not what the sources
  build. For the workbook, 2.2.0 only printed a warning.
- The same sources give the same workbook, byte for byte. `tools/workbook_diff.py` lists
  the cells in which two versions differ. `tools/data_changes.py` lists every changed cell
  of `data/`, and CI adds this list to a pull request.
- CONTRIBUTING.md, three issue forms and a pull request template describe how a sourced
  number gets into the tables.

### Changes in 2.2.0 that its entry did not list

The 2.2.0 entry did not name these changes to rows that 2.1.0 already had. Values are Wh
per 1,000 output tokens.

| Row | 2.1.0 | 2.2.0 |
|---|---:|---:|
| Claude Sonnet 4.5 (class Frontier to Mid) | 0.60 | 0.30 |
| Claude Haiku 4.5 | 0.15 | 0.12 |
| Gemini 2.5 Flash | 0.20 | 0.30 |
| Llama 4 Maverick | 0.05 | 0.038 |
| Mistral Small 3 | 0.055 | 0.054 |
| DeepSeek-V3.2 | 0.30 | 0.083 |
| Qwen3 235B-A22B | 0.06 | 0.049 |
| Qwen3 32B | 0.075 | 0.072 |

- Removed rows: GPT-5 mini (0.25) and o4-mini (1.20).
- Bounds only: the low bound of Claude Opus 4.5 went from 0.40 to 0.39. For Gemini 2.5 Pro
  the low bound went from 0.27 to 0.26 and the high bound from 2.40 to 2.5.
- "Gemini (app median)" became "Gemini (Apps median prompt)", value unchanged. Mistral
  Large 2 moved from class Frontier to Mid. Gemini 2.5 Pro changed from optional to always
  in the reasoning column.
- The vintage of nine rows, which said when the estimate was made, was replaced by the
  release date of the model: GPT-5, Claude Sonnet 4.5, Claude Haiku 4.5, Claude Opus 4.5,
  Gemini 2.5 Pro, Gemini 2.5 Flash, DeepSeek-V3.2, Qwen3 32B and Qwen3 235B-A22B.
- The row DeepSeek-V3.2 lost a note that a measurement of DeepSeek-V3 (9.1 Wh per long
  query, Jegham et al.) suggests production serving well above the physics value.
- Levers were renumbered: batching from 6 to 7, provider disclosure from 7 to 9, newer
  accelerators from 8 to 10.

**Statements in earlier entries that need a correction**

- 2.2.0, "the model database triples in size": 26 to 135 rows is 5.2 times.
- 2.2.0, "85 open-weight rows, up from 9" and "33 providers": both counts included the row
  for a user's own figure. Without it there are 84 open-weight rows, up from 10, and 32
  providers.
- 2.2.0, "the only two full-stack disclosures in the field": Google published one. The
  figure for the average ChatGPT query has no stated boundary.
- 2.2.0, "bands narrower than their tier permits [and] an empty source (P1) ... all fail the
  build": a band was refused only when both sides were too narrow, and only two of the
  tables were checked for a source.
- 2.2.0, "the published page carries exactly the CSV data": the test compared the model
  names, their central values and the number of regions.
- 2.2.0, "the `vintage` columns say so": `facilities.csv` has no such column.
- 2.1.0 is dated 2026-07-06. Its commit is of 2026-07-12. The commits of 2.0.0 are of
  2026-07-06.
- 2.1.0, "every framework in the field": COMPARISON.md compares nine instruments.

### Known limits

- **The grid factors are still those of 2024.** The build now prints a note when a factor
  is older than 18 months and stops when one is older than 36. All 20 regions get the note.
  `facilities.csv` has no dates.
- **No new measurement.** Of the 118 current models, 116 rest on T4 estimates and 2 on a
  figure of the provider. The 8 rows with a benchmark are superseded models.
- **Sources are missing** for the off-site water factor of 18 regions, for the on-site
  water factor of two facility profiles, for the effect of lever 7 and for the central
  value of k. ROADMAP.md lists them under "Evidence that needs a person".
- **The import of usage data was tested with constructed files.** They follow the documented
  formats. No export of a real account was tried.
- **Sparse models are the weakest estimate.** DeepSeek-R1 is stored at 3.0 from a benchmark,
  DeepSeek-V3.2 at 0.083 from the formula. Both activate 37 billion parameters, and the
  values are 36 times apart.
- On the token profiles of the four classes every current model grades A or B. The position
  inside a band says more than the letter.

---

## 2.2.0 — 2026-09-16

The models-and-interface release. The model database triples in size and gains an
openness axis; the web estimator becomes a generated artifact of the same data
tables that produce the workbook; and the three implementations of the §4
equations are now cross-checked by a test rather than by hope.

### Model database — 26 → 135 rows

- **Frontier models refreshed to September 2026** across OpenAI, Anthropic,
  Google and Meta, from provider model cards and release notes. Superseded rows
  are retained with `status = legacy` so year-on-year comparison stays possible;
  they are hidden from default views.
- **85 open-weight rows**, up from 9 — the DeepSeek, Qwen, Kimi, GLM, MiniMax,
  Hunyuan, MiMo, InternLM, Ling/Ring, Step and ERNIE families alongside gpt-oss,
  Gemma, Llama, Mistral, Nemotron, Phi, Olmo, Falcon, Granite, Command, SmolLM,
  Jamba, LFM, Apertus, EuroLLM and Comma. 33 providers in total.
- **New columns:** `openness`, `license`, `architecture`, `params_total_b`,
  `params_active_b`, `context_window`, `released`, `status`.
- **Tier-4 rows are now derived, not typed.** Every physics-estimated row records
  its derivation inline as `T4-physics(A=<active params>)`, and
  `tests/test_engine.py` re-derives it from the framework constants and fails if
  the stored value has drifted. Energy scales with *active* parameters, which for
  a sparse model can be a twentieth of the total.
- **Class anchors documented** (FRAMEWORK.md §4.5) for closed models with no
  parameter disclosure, calibrated against the only two full-stack disclosures in
  the field. Two rows sharing an anchor are a statement about missing disclosure,
  not a finding that the models are equally efficient.
- **Bounds now round outward.** Two-significant-figure rounding could previously
  narrow an interval below what its tier permits; low bounds round down and high
  bounds round up, and the build refuses to publish a row that breaks the rule.

### Methodology

- **Cached input tokens** enter the energy equation:
  `E_IT = e_out × (T_out + T_in × (1 − c) / 10) / 1000`. A prompt-cache hit skips
  prefill, so those input tokens carry no energy. Output tokens are never cached.
  Implemented identically in the spreadsheet, the web estimator and the reference.
- **§4.8 Open weights and the path to T1** — openness is recorded as a
  *measurability* flag: an open-weight deployment can be metered to T1, a closed
  API row cannot rise above T2 without the provider's cooperation.
- **Mitigation catalogue: 8 → 10 levers**, adding sparse-architecture serving and
  metering an open-weight deployment. The two levers that reduce *uncertainty*
  rather than consumption are labelled as such.
- **Limitations expanded**: the Tier-4 hardware anchor is documented as
  conservative and dated (H100-class BF16 at u = 0.3, while fleets move to FP8/FP4
  on newer silicon), class anchors are documented as non-discriminating, and
  per-provider coverage currency is documented as varying.

### Tools

- **`index.html` is now a build artifact.** `build_site.py` generates it from
  `web/template.html`, `web/gaia.css`, `web/gaia.js` and `data/*.csv`. The page
  and the workbook can no longer drift apart, and the data blob is no longer
  hand-synchronised. The page remains a single self-contained file with no
  external requests — no fonts, no CDN, no analytics.
- **The web estimator becomes an application**: model explorer with filters,
  search, sorting and a log-scale energy chart with uncertainty whiskers;
  scenario comparison; a portfolio inventory with grade distribution and
  contribution ranking; per-lever savings computed against your configuration;
  CSV/JSON export; shareable permalinks that restore every input; a print
  stylesheet; a theme toggle; and keyboard-navigable tabs.
- **New workbook sheet, "Scenario Compare"** — four deployment options side by
  side on one workload, with its own formula chain and a difference-against-
  baseline row.
- **`tests/test_engine.py`** evaluates the Python reference, the JavaScript
  engine and the workbook's own Excel formulas on the same cases and fails if any
  disagree. It also validates every data row against the framework's rules and
  checks that the published page carries exactly the CSV data.
- **`build_site.py` validates before it publishes**: bounds that do not bracket a
  central value, bands narrower than their tier permits, a PUE below 1.0, an
  empty source (P1) or non-increasing grade bands all fail the build.
- **CI** (`.github/workflows/build.yml`) rebuilds both artifacts, fails if the
  committed `index.html` is stale, and runs the cross-engine test.
- **`data/frameworks.csv` and `data/standards.csv`** replace the hard-coded
  comparison tables; the workbook sheet and the web page now render the same rows.

### Known gaps in this release

- Grid carbon intensity and facility factors are unchanged (Ember 2024 data,
  Uptime Institute 2025). A refresh was attempted and could not be sourced within
  this pass; the `vintage` columns say so.
- xAI and Amazon rows are carried forward from the 2025 database without
  re-verification, and say so in their `basis` field. Their current lineups could
  not be confirmed in this pass.
- No new independent per-inference benchmark data was incorporated; the T2/T3
  anchors remain the 2025 disclosures and measurements.

---

## 2.1.0 — 2026-07-06

- Added the **SDG & Reporting Map**: GAIA outputs mapped onto UN SDG targets, GRI
  302/303/305, ESRS E1/E3, IFRS S2, CDP, SBTi and UN Global Compact principles,
  shipping as a workbook sheet generated from `data/alignment.csv`.
- Added **COMPARISON.md**: the full capability matrix against every framework in
  the field, plus the gap-analysis roadmap.
- Extended the framework crosswalk with ISO/IEC TR 20226:2025 and ITU-T L.1801.

## 2.0.0 — 2026

Complete rebuild on published science. The founding idea of GAIA 1.0 — that AI's
environmental cost should be visible at the moment of decision — was kept;
everything between the idea and the answer was replaced.

- **Separated what varies independently (P3).** Model determines energy per
  token; facility determines overhead and on-site water; grid determines carbon
  and off-site water. GAIA 1.0 baked a region's carbon into each model's row.
- **Removed the composite score.** The v1 "benefit score"
  (`Efficiency×0.4 + Quality×0.3 + Strategic×0.3` on self-assessed 1–10 inputs)
  was false precision on subjective data. The pair (grade, frugality flag) is the
  result, and no dimensionless composite exists anywhere in GAIA 2.0.
- **Added data-quality tiers and uncertainty bounds.** Every energy figure is
  T1/T2/T3/T4 with a band of ×1.15 / ×1.5 / ×2 / ×3, and every result is reported
  low / central / high.
- **Added dual carbon reporting** (location- and market-based, never blended) and
  the two-path water model (on-site cooling plus off-site generation).
- **Made the workbook a build artifact** generated by `build_workbook.py` from
  `data/*.csv`.

See DECISIONS.md for what was kept, rebuilt, or removed from v1, and why.
