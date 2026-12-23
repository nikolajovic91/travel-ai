# Usage by question type: claude-haiku-5-5, 2026-12-22

`AGENT_PROVIDER=claude npm run measure` (server/agent/measure-usage.ts), 5 runs per question, 2 questions per type, one warm-up run not counted. Same questions as the [gemma4 run](2026-12-22-ollama-gemma4.md).

| type | model calls | tool calls | input tokens | output tokens | seconds | cost | runs |
|---|---|---|---|---|---|---|---|
| weather | 2.0 | 1.0 | 7505 | 300 | 2.3 | $0.00090 | 10 |
| budget | 2.0 | 1.0 | 7577 | 338 | 2.4 | $0.00093 | 10 |
| combined | 2.0 | 4.0 | 8211 | 815 | 4.4 | $0.00123 | 10 |

Whole run (30 runs and the warm-up): about $0.03.

## What the answers showed

- 30 of 30 runs called the right tools and answered directly. No unneeded questions, unlike gemma4 (5 of 30 asked for details it already had).
- Every run made exactly 2 model calls: one asking for tools (all four at once for the combined questions), one writing the answer.
- Budget totals are right in every run (Vienna 300 €, Prague 660 €, Rome 660 € vs Paris 820 €).
- Input tokens are about 3,700 per model call, almost all of it the fixed part (system prompt and tool definitions), sent again on the second call.

## Compared with gemma4 (same questions)

| type | seconds gemma4 → Haiku | output tokens gemma4 → Haiku |
|---|---|---|
| weather | 9.0 → 2.3 | 109 → 300 |
| budget | 9.3 → 2.4 | 109 → 338 |
| combined | 25.6 → 4.4 | 238 → 815 |

Output tokens use different tokenizers, so they compare only roughly; Haiku still writes clearly longer answers.

## Full output

```
warm-up (not counted): 2.8 s
weather q1 1/5: 2 model calls, tools [get_trip_weather], 7461 in, 253 out, 2.3 s, $0.00087
    "On Saturday, December 26, 2026, Paris will be mild, with temperatures from 6.8°C…"
weather q1 2/5: 2 model calls, tools [get_trip_weather], 7469 in, 256 out, 2.2 s, $0.00087
    "On Saturday, December 26, 2026, Paris should be 6.8°C to 10.6°C, with a 38% chan…"
weather q1 3/5: 2 model calls, tools [get_trip_weather], 7470 in, 257 out, 2.1 s, $0.00088
    "Paris on Saturday, December 26, 2026: expect 6.8°C to 10.6°C, with a 38% chance …"
weather q1 4/5: 2 model calls, tools [get_trip_weather], 7472 in, 256 out, 2.1 s, $0.00088
    "Saturday, December 26, in Paris: expect 6.8°C to 10.6°C, with a 38% chance of ra…"
weather q1 5/5: 2 model calls, tools [get_trip_weather], 7470 in, 253 out, 2.2 s, $0.00087
    "Saturday, December 26 in Paris: expect 6.8°C to 10.6°C with a 38% chance of rain…"
weather q2 1/5: 2 model calls, tools [get_trip_weather], 7575 in, 379 out, 2.7 s, $0.00095
    "No, rain is unlikely in Lisbon this weekend. - **Saturday, Dec 26:** 7.1°C to 16…"
weather q2 2/5: 2 model calls, tools [get_trip_weather], 7537 in, 343 out, 2.5 s, $0.00093
    "Probably not. Lisbon's forecast for this weekend is dry: - **Saturday, Dec 26:**…"
weather q2 3/5: 2 model calls, tools [get_trip_weather], 7532 in, 327 out, 2.6 s, $0.00092
    "Probably not. Lisbon's forecast for this weekend is mostly dry: - **Saturday, De…"
weather q2 4/5: 2 model calls, tools [get_trip_weather], 7534 in, 343 out, 2.4 s, $0.00092
    "No, rain is very unlikely in Lisbon this weekend. - **Saturday, Dec 26:** 7.1°C …"
weather q2 5/5: 2 model calls, tools [get_trip_weather], 7525 in, 329 out, 2.3 s, $0.00092
    "Probably not. This weekend in Lisbon looks dry: - **Saturday, Dec 26:** 7.1°C to…"
budget q1 1/5: 2 model calls, tools [estimate_budget], 7495 in, 263 out, 2.4 s, $0.00088
    "Your 3 nights in Vienna come to **€300** for accommodation (€100 × 3 nights). Th…"
budget q1 2/5: 2 model calls, tools [estimate_budget], 7519 in, 273 out, 2.1 s, $0.00089
    "Your accommodation for 3 nights in Vienna comes to **300 €** (100 € per night). …"
budget q1 3/5: 2 model calls, tools [estimate_budget], 7521 in, 289 out, 2.1 s, $0.00090
    "Your accommodation for 3 nights in Vienna comes to **300 €** (3 × 100 €). This d…"
budget q1 4/5: 2 model calls, tools [estimate_budget], 7504 in, 273 out, 2.1 s, $0.00089
    "Accommodation for 3 nights in Vienna comes to **300 €** (100 € × 3 nights). This…"
budget q1 5/5: 2 model calls, tools [estimate_budget], 7502 in, 264 out, 2.0 s, $0.00088
    "For 3 nights in Vienna, traveling alone, the accommodation comes to **300 €** (3…"
budget q2 1/5: 2 model calls, tools [estimate_budget], 7605 in, 363 out, 2.5 s, $0.00094
    "The trip to Prague for two people over 4 nights comes to **660 €** in total: - F…"
budget q2 2/5: 2 model calls, tools [estimate_budget], 7636 in, 389 out, 2.9 s, $0.00096
    "For two people, 4 nights in Prague: - Flights (150 € × 2): 300 € - Accommodation…"
budget q2 3/5: 2 model calls, tools [estimate_budget], 7619 in, 367 out, 2.5 s, $0.00095
    "The trip for two people over 4 nights comes to **660 €** in total: - Flights (2 …"
budget q2 4/5: 2 model calls, tools [estimate_budget], 7660 in, 409 out, 2.7 s, $0.00097
    "The trip for two people over 4 nights comes to **660 €** in total: - Flights (2 …"
budget q2 5/5: 2 model calls, tools [estimate_budget], 7709 in, 491 out, 3.0 s, $0.00102
    "The trip will cost **660 €** for the two of you: - Flights (150 € each, 2 travel…"
combined q1 1/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 8296 in, 875 out, 5.0 s, $0.00127
    "**Rome is cheaper**, at about **660 €** for two people over 4 nights, versus abo…"
combined q1 2/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 8219 in, 764 out, 4.6 s, $0.00120
    "**Rome is cheaper.** For 2 people and 4 nights (flights and hotel only, food and…"
combined q1 3/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 8252 in, 772 out, 4.0 s, $0.00121
    "**Cost (2 people, 4 nights):** - **Rome:** 660 € total (flights 300 € + hotel 36…"
combined q1 4/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 8226 in, 854 out, 4.4 s, $0.00125
    "**Rome is cheaper.** For two people, 4 nights: - **Rome:** 660 € total (300 € fl…"
combined q1 5/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 8222 in, 765 out, 4.5 s, $0.00120
    "**Rome is cheaper.** For 2 people and 4 nights (flights plus hotel, excluding fo…"
combined q2 1/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 8169 in, 778 out, 4.1 s, $0.00121
    "**Budapest is slightly warmer in March.** Typical March highs are 13.4°C in Buda…"
combined q2 2/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 8190 in, 839 out, 4.7 s, $0.00124
    "**Budapest is slightly warmer in March.** Both cities have the same average low …"
combined q2 3/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 8102 in, 724 out, 3.7 s, $0.00117
    "**Budapest is slightly warmer in March.** Typical March averages are: - **Vienna…"
combined q2 4/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 8210 in, 863 out, 4.6 s, $0.00125
    "**Budapest is slightly warmer in March**, with highs of about 13.4°C versus 12.7…"
combined q2 5/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 8227 in, 916 out, 4.9 s, $0.00128
    "**Warmer in March:** Budapest, slightly. Both have similar lows (about 2.9°C), b…"
```

