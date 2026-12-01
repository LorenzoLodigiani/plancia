<!-- npx tsx bench/report-questions.ts on the runs of 2026-12-01 (Sonnet 5.5 and Opus 5.5, Claude Code 2.1.332) -->
# Questions: 84, fewer where a layout does not hold the fact (messy: no phase of a task, no date of an open decision)

One run per question, layout and model. Right = the answer after "ANSWER:" equals the expected one (case, punctuation and order of lists do not count). The interval is the 95% Wilson interval over the questions.

| Model | Layout | lookup | filter | vague | history | trap | All | 95% interval | Read (mean) | Turns (mean) | Used plancia | Cost |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| sonnet | flat | 22/22 | 23/23 | 24/24 | 8/8 | 7/7 | **84/84 (100%)** | 96-100% | 2.0k | 3.2 | – | $3.48 |
| sonnet | levelled | 22/22 | 23/23 | 24/24 | 8/8 | 7/7 | **84/84 (100%)** | 96-100% | 1.3k | 2.7 | – | $3.04 |
| sonnet | plancia | 22/22 | 23/23 | 24/24 | 8/8 | 7/7 | **84/84 (100%)** | 96-100% | 1.3k | 3.0 | 78/84 | $3.39 |
| opus | levelled | 22/22 | 23/23 | 24/24 | 8/8 | 7/7 | **84/84 (100%)** | 96-100% | 0.9k | 3.5 | – | $6.30 |
| opus | plancia | 22/22 | 23/23 | 24/24 | 8/8 | 7/7 | **84/84 (100%)** | 96-100% | 0.9k | 3.8 | 78/84 | $6.57 |
| sonnet | messy | 20/20 | 19/19 | 24/24 | 7/7 | 7/7 | **77/77 (100%)** | 95-100% | 10.0k | 5.2 | – | $7.66 |

"Read" = text returned by tools per question, about 4 characters per token.
