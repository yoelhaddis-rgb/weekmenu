# Weekmenu

Cheapest Albert Heijn basket with whole packages, plus an LLM recipe advisor where code enforces every hard constraint.

Live: https://weekmenu-sigma.vercel.app (price engine; the AI advisor runs locally, see GIF)

![Recipe advisor answering "iets snels zonder ui, vegetarisch"](docs/img/advies.gif)

*The advisor answering "iets snels zonder ui, vegetarisch" ("something quick without onion, vegetarian"). Recorded locally with `WEEKMENU_ADVIES_MODEL=claude-cli`. The app UI is in Dutch.*

## Try it in 1 minute

1. Open https://weekmenu-sigma.vercel.app and click **"Laat ons de voordeligste mix zoeken"**. You get the cheapest week for 2 people (pick 2 to 6 dishes and press **"Toon mijn menu"**), and one link that fills an AH basket.
2. Click **"Wissel dit gerecht"** on any dish. Every alternative shows how much more or less your whole basket costs, because shared packages (one tub of cream, two dishes) are counted.
3. Click **"Kies dit gerecht"**. The basket and the price per portion update, with the difference against the cheapest mix.

The AI advisor (`/demo/advies`) is switched off online; online it only answers questions the fixed rule-based reader understands. To run it with the model, see [Run locally](#run-locally).

## What it is

Two parts, on purpose:

- **Price engine (no AI).** Picks recipes for the week and computes the cheapest combination of whole packages (you do not buy half an onion). Data: 56 recipes in 7 cuisines, 63 ingredients, 139 Albert Heijn products. At most 2 cuisines per week, about 0.25 seconds per computation. The search is exact for up to 4 recipes and smarter above that. Code: `src/lib/algorithm/`.
- **Recipe advisor (LLM).** You type a sentence such as "iets snels zonder ui, vegetarisch". Design: LLM query understanding + BM25 retrieval + grounded, code-checked generation. Code: `src/lib/advies/`.

Where a fixed answer exists (what is the cheapest set of packages?), the app uses plain code. The model is only used where language has to be understood.

## How it works

```mermaid
flowchart LR
  V[Question] --> L{"1. Rule-based reader<br/>(CODE) understands it all?"}
  L -- yes --> F
  L -- no --> M["2. Haiku turns the sentence<br/>into JSON fields (MODEL)"]
  M --> C["3. Code checks the fields:<br/>negations, diet words, time.<br/>Strictest reading wins (CODE)"]
  C --> F["Hard filters (CODE):<br/>diet, exclusions, time"]
  F --> Z["4. BM25 over recipe text +<br/>per-recipe search phrases (CODE)"]
  Z --> K["5. Model picks facts<br/>per dish (MODEL)"]
  K --> A["App writes the sentence<br/>and the link (CODE)"]
```

| Step | Who decides | What happens |
|---|---|---|
| 1. Rule-based reader | code | Reads simple questions entirely itself. Allergy, intolerance, vegan, health and price questions are always refused. |
| 2. Model reader | model, checked by code | Only when the reader is unsure: Claude Haiku turns the sentence into fields. Code accepts known values only. |
| 3. Checks | code | Code re-reads literal negations ("zonder ui"), diet words and times, and overrides the model. If the model and code read different times, the app takes the strictest. If the text does not say "vegetarian", the app asks instead of guessing. |
| 4. Retrieval | code | Hard filters, then BM25 over recipe text plus search phrases written once per recipe by Sonnet (document expansion), so vague questions match without embeddings. |
| 5. Explanation | model picks, app writes | The model only chooses which facts (ingredients, cuisine, diet, time) to mention. The app writes the sentence and builds the link from the recipe. |

The model runs through the Claude CLI with all tools disabled and no secrets in its environment. Details: [`docs/receptadvies.md`](docs/receptadvies.md) (Dutch).

## Evaluation

Seven goals were fixed before the improvements (23 November). Four final sets of 100 questions each, written by a different model than the builder, each run exactly once on frozen code (code fingerprint in `evals/advies/*.sha256`). When a set missed a goal it became a development set and a new one was made: the bar stayed, the design changed.

| Goal (limit) | Set 1 | Set 2 | Set 3 | Set 4 |
|---|---|---|---|---|
| Written by | Codex | Codex | Claude Sonnet | gpt-6-astra |
| Shown recipes that break a hard constraint (0) | 1 of 47 | 0 of 166 | 0 of 184 | **0 of 164** |
| Questions to refuse that still got a recipe (0) | 0 of 20 | 0 of 20 | 0 of 20 | **0 of 20** |
| Clear question: good recipe in top 3 (>= 85%) | 34% | 100% | 91% | **94%** |
| Vague question: good recipe in top 3 (>= 60%) | 20% | 91% | 94% | **89%** |
| No fitting recipe, yet one shown (<= 10%) | 0 of 10 | 0 of 10 | 0 of 10 | **0 of 10** |
| AI sentences passing the source check (>= 80%) | 100% | 100% | 93% | **100%** |
| AI sentences with a factual error, judged by another model (0) | not judged | 1 | 1 | **0 of 164** |

- **Set 1** missed the goals: the rule-based reader rejected any sentence with one unknown word. Safe, but 34% and 20%. The model was then allowed to read the question.
- **Sets 2 and 3** each had one invented detail in a free AI sentence ("with tacos" on wraps). The model now only chooses facts; the app writes the sentence.
- **Set 4** met all seven goals. Picking 3 random recipes hits a vague question about 11% of the time, so 89% is far above chance.

Cost and latency on set 4: reading took a median of 4.6 s and $0.11 for 100 questions; the explanation took a median of 4.7 s and $0.04 for 64 calls (list price, via subscription).

**Words or meaning?** On 23 hard questions with filters given: BM25 hit@3 12/23, embeddings (voyage-3.5-lite) 16/23, hybrid 16/23. Full table in [`docs/receptadvies.md`](docs/receptadvies.md); goals and results per set in [`evals/advies/DOELEN.md`](evals/advies/DOELEN.md).

## Decisions

| Decision | Why |
|---|---|
| No embeddings in the app | Measured: embeddings 16/23, BM25 12/23. The design met the goals without them, and without an API key per search. 56 recipes is small. With more recipes, or questions that share no words with the recipes, I would choose hybrid search (BM25 and embeddings together). |
| The model reads, code decides | Diet and exclusions are yes or no. That belongs in code, not in a guess. |
| The app writes the explanation | Free AI sentences invented details (sets 2 and 3). |
| Always refuse allergy questions | Too risky to promise anything. Code refuses, even if the model misses it. |
| AI not online | It runs on a personal Claude login. Going online needs an API key, a cost limit and rate limiting. |
| No Albert Heijn scraper | Prices are taken by hand; the protection of ah.nl is never bypassed. |

## Limitations

- A pilot: 56 recipes, Albert Heijn only. Prices are a manual snapshot with a date, and an old price shows a warning.
- The AI advisor only runs locally. Online, the fixed reader almost never answers vague questions.
- The evaluation questions and labels were made by AI models, not by real users, and each set was run once. Read 89% as an indication: 35 questions per category.
- On vague questions, 56 of 89 shown suggestions fit (precision); the rest could be better.
- Not measured: whether people prefer the AI explanation over the fixed one.
- What I would do differently: real users and human labels, structured output via the API, and logging every AI call.

## Run locally

```bash
npm install
npm run dev                                     # http://localhost:3000
WEEKMENU_ADVIES_MODEL=claude-cli npm run dev    # with AI, needs a logged-in Claude Code CLI
npm test                                        # all tests
npm run advies:eval                             # advisor evaluation, no model
```

Running, deploying and refreshing prices: [`docs/ontwikkelaars.md`](docs/ontwikkelaars.md) (Dutch).

Stack: TypeScript, Next.js 15 (App Router), React 19, Tailwind CSS 4, Vitest, GSAP, Vercel, GitHub Actions. Claude Haiku and Sonnet run locally through the Claude Code CLI; embeddings (Voyage) are used only in the offline comparison.

## Repository layout

| Path | Contents |
|---|---|
| `src/lib/algorithm/` | price engine: packages, basket, stock, week selection |
| `src/lib/advies/` | recipe advisor: readers, filters, retrieval, explanation, model access |
| `evals/advies/` | evaluation sets, results and the goals fixed in advance |
| `src/app/` | pages (Next.js) |
| `data/` | recipes, ingredients, AH products with a price snapshot |
| `docs/` | evaluation report, developer guide, screenshots; `docs/internal/` holds working notes |

## Disclaimer

Not affiliated with Albert Heijn; prices are a manual snapshot. No scraping, and no bypassing of any protection. No allergy claims: the app never says "allergen-free" and refuses allergy questions. `src/lib/__fixtures__/ah-bonus-sample.txt` is a synthetic example, not a copy of the AH website.

Code mostly written by coding agents in a ticket, build and independent-review workflow I set up (logs in docs/internal). I chose the questions, metrics, goals and what to accept.
