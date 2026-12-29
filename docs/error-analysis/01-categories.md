# Error analysis 01: categories (2026-12-29)

**Setup:** 34 new questions (not copies of eval cases), one run each, Ollama gemma4, through the same path as the app (weather-now workflow first, then the single agent). The answers and a note per answer are in [01-answers.md](01-answers.md). Notes 1–15 by me, 16–34 by Claude marked "(C)", doubtful ones checked together.

**Prediction:** 6 of 34 with an error, budget the worst group.
**Result:** 7 of 34 with an error. The worst group is combined questions (2 of 3), not budget.

## Categories

Each answer counts once, under its first failure.

| Category | Count | Answers | Fix belongs in |
|---|---|---|---|
| Asks the user instead of acting on what it already has | 3 | 14, 17, 18 | prompt or tool, then an eval |
| The answer's time frame does not match the question (wrong tool, or wrong day names) | 2 | 2, 7 | eval first; day names could come from the tool |
| Does not answer what was asked (rain asked, temperature given) | 1 | 1 | the weather-now workflow template |
| Hidden assumption in a calculation | 1 | 16 | prompt: say the assumption |

**Seen across answers but not counted as a first failure:** a food or culture tip nobody asked for in about 5 answers, once with a made-up name (14).

**Not an error:** 9 (past weather) is a missing feature: no tool covers it, and the agent said so instead of guessing. 11 (Atlantis) correctly says it does not know the place.

## What to do with each category

1. **Asks instead of acting** is the most common, and it is the same pattern seen since M1 (gemma4 asks too much). Next step: two eval cases that are not copies of these questions: a two-city comparison with prices given, and "is X euros enough for a week in Y". The check is that the agent calls the tools and does not ask a question back.
2. **Time frame**: an eval case "tomorrow in X" that fails when only `get_weather` is called. Day names (answer 7: Saturday and Sunday called Friday and Saturday) could be written by the tool next to each date, so the model copies them instead of working them out.
3. **Rain question**: `get_weather` returns temperature and wind only. Either add precipitation to the tool, or let the router send rain questions to the agent.
4. **Hidden assumption**: one prompt line ("if you assume something, say it"); low priority, one case.

The unrequested tips come from the prompt's culture rule; worth one look, no eval yet.

## Baseline evals for category 1 (2026-12-29, gemma4, 5 runs each)

- "budget for a week, Lisbon": **5/5** (no prediction). The question gives the hotel price, unlike answer 14; either answer 14 was a one-off (one run) or the price helps. One failed run in error analysis is a lead, not proof.
- "compare two cities, Malaga or Valencia": **1/5** (predicted 2/5). 3 runs call no tool and ask for people and nights ("I cannot compare … without knowing the number of people and nights"); 1 run calls both climates and returns only `<|tool_response>`. The category is confirmed; the fix comes later.

## Judge calibration (2026-12-29, gemma4 judge)

24 answers (8 cases with a judge criterion × 3 runs), rated YES/NO by us, then compared with the judge: **23/24 agree (96%)**, predicted 21/24. False pass 0, false fail 1 (#12: the judge's own reason says Malaga is warmer and Valencia cheaper, then it answers NO). Only 3 of 24 answers were bad, so "0 false pass" rests on 3 examples; next time include more failing answers. No criterion change needed. Answers and verdicts: [judge-calibration.md](judge-calibration.md).
