# Evidence

Quotes from official sources, with their addresses, for facts in `data/`. The tools
do not read this folder.

## model-cards-2026-12-30.csv

On 25 and 30 December 2026 an automated assistant read the official pages of all 84 models
that `data/models.csv` called open then: model cards, licence files,
configuration files, technical reports and announcements. A second, separate reading
checked every difference to the table, and every quote was looked up again on its
page. The file has one line for each difference that was left after that.

A third reading followed on 31 December 2026, before the numbers entered the table. It
covered the 37 context windows, the 8 parameter counts and the architecture of Granite
4.2 30B. The readers got the names of the 42 models and not the values. They found 45 of
the 46 values. For Command A+ all three readings gave the 128K of the card. A check on
1 January 2027 showed that Cohere had corrected the setting of the model to 200,000 tokens
two days after the card, so the table holds 200K. For four more context windows the first
reading had another answer: the native 128K for the three Granite 4.2 models, and 196K from
a guide for MiniMax-M2.7.

The third reading also found two more differences, in the active parameters of Nemotron 3
Nano and in the architecture of LFM2.5-2.6B. The second reading had judged the table to be
right there. A check on the same day added the active parameters of Mistral Small 4. All
three lines came in as `open`. Software made all of these readings.

| Column | What it holds |
|---|---|
| `model`, `field` | the row and the column in `data/models.csv` |
| `before` | the value in version 2.2.0, or nothing where the cell was empty |
| `official` | what the official page says, in the terms of the table |
| `state` | `applied`: the table has the official value. `confirmed`: the same, and a person has read it at the address. `open`: a person has to decide. `kept`: a person has read the page, and the table keeps its value |
| `quote`, `address` | the words on the official page, and where they stand. A vertical bar stands between parts that are apart on the page, such as two cells of a table |
| `remark` | what helps to judge the line |

A row that is not listed showed no difference, or its parameter count is rounded or taken
from the name of the model (question 19 of
[ROADMAP.md](../ROADMAP.md#evidence-that-needs-a-person)). That is not a proof, because some
pages could not be opened. A cell has at most one line in this folder. The line of a newer
reading replaces the older one.

**The readings left out the models that the table called closed.** One of these rows was wrong,
because Mistral AI has published the weights of Mistral Medium 3.5. Software read the pages of
this model on 1 January 2027. Two of these readings did not know the values, and both found all
five. The lines came in as `applied`.

On the same day software searched the pages of the other makers on Hugging Face: OpenAI,
Anthropic, Google, Meta, xAI and Amazon. It found no published weights under the names of the
models that the table calls closed. Meta has published
[Muse Spark Open](https://huggingface.co/meta-models/Muse-Spark-Open-816B-A42B), a version of
its own with additional safety training, so the rows of Muse Spark stay closed. The context
windows of the closed models are still not compared with the rule of FRAMEWORK.md §4.5.

**Numbers marked `applied` still need a person.** So do the architecture of Granite 4.2 30B and
the openness, the licence and the architecture of Mistral Medium 3.5, as long as their lines
say `applied`. [CONTRIBUTING.md](../CONTRIBUTING.md) asks that a person reads a number in its
source (P1). These rest on the automated readings alone (question 18).

**Why some lines are open.** The table has no written rule for the release date and the
architecture (question 19). For the active parameters of Nemotron 3 Nano and of Mistral
Small 4 the makers state several counts (question 18).

Edit the files of this folder and of `data/` as text, because a spreadsheet program can
change dates and separators. Put a text that holds a comma or a double quote in double
quotes, and write each double quote inside it twice.

## Confirm a number that is in the table

1. Open the address and find the quote. Where it has a vertical bar, look for the words on
   one side of it.
2. If the official value stands there, set `state` to `confirmed`. A shorter native length
   beside it does not matter. If another value stands there, go to "Change a value".
3. With the parameter count of Granite 4.2 30B, Qwen3 32B or Mistral Medium 3.5, also take the
   last sentence out of the `basis` of the row in `data/models.csv`, from `Not confirmed yet`
   to `question 18).` It speaks of the count alone, so it stays when you confirm another line
   of the same model.
4. Go on with "After the edit".

**How to compare.** A configuration file calls the context window `max_position_embeddings`
and counts single tokens. 16384 is 16K, 65536 is 64K, 131072 is 128K, 200000 and 204800 are
200K, 262144 is 256K and 1048576 is 1M. A card that says 1,010,000 tokens also stands as 1M.
Parameters are rounded, so 35259818545 is 35.3 billion. In a dense model all parameters are
active, so the 30B on the card of Granite 4.2 30B and the 128B on the card of Mistral Medium
3.5 are their active counts as well. Gemma 4 E4B and E2B are the exceptions. Their active
count is the one that the card calls effective, without the embeddings.

## Close an open line

1. Open the address and find the quote. The remark names other values of the maker where
   the readings found some.
2. If the table is to stay as it is, set `state` to `kept`. If not, go to "Change a value".
3. Go on with "After the edit". ROADMAP.md speaks of Nemotron 3 Nano, Mistral Small 4 and
   LFM2.5-2.6B, so a sentence there can need new words when one of these lines is closed.

## Change a value

1. Write the value into `data/models.csv` and into `official`, put the words that say it and
   their page into `quote` and `address`, correct the `remark`, and set `state` to
   `confirmed`. If the page shows the value in `before`, put that one back into the table and
   take the line out instead.
2. Look at the cells that depend on it:
   - For a parameter count, these are the other count and the `basis`. A new number of active
     parameters also changes the energy figure and its bounds (CONTRIBUTING.md, "Add a
     model"). Take out "Not confirmed yet" as in step 3 above.
   - A release date also stands in `vintage`.
3. Search the documents and this file for the name of the model, and correct what is no
   longer true. A context window against the rule of FRAMEWORK.md §4.5, such as a native
   length or the 128K on the card of Command A+, needs another rule there, in
   CONTRIBUTING.md ("Add a model") and in `DECISIONS.md`.
4. Add a line to `CHANGELOG.md`, or correct the section of a version that is not merged yet.
   A changed table needs a version number that no merge has published (CONTRIBUTING.md,
   "Versions").
5. Go on with "After the edit".

## After the edit

1. Until the newest version is merged, read its section of `CHANGELOG.md` and its entry in
   `DECISIONS.md`, and correct what is no longer true. They say which values still wait, and no
   test compares them with this file. The sections of versions that are merged stay as they are.
2. Run `python3 tests/stated.py`, `make build` and `make test`, and commit every file that
   changed. The first command writes the new counts into the documents and the page.
   CONTRIBUTING.md, "Set up", says what to install.
3. When a message says that a sentence is no longer true, word it anew, and then change the
   sentence or its claim in `tests/stated.py` as well.
4. A count that reaches zero goes out of its sentence, in the documents and at the top of
   `tests/stated.py`. Then run the commands again.
   - The context windows and the parameter counts stand in `README.md`, `FRAMEWORK.md` §10,
     question 18 of `ROADMAP.md` and `web/template.html`. When both are zero, take these four
     sentences out.
   - The open release dates and the Qwen models stand in question 19 of `ROADMAP.md`.
