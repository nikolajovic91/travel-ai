# Usage by question type: Ollama gemma4, 22. 12. 2026

`npm run measure` (server/agent/measure-usage.ts), 5 runs per question, 2 questions per type, one warm-up run not counted.

| type | model calls | tool calls | input tokens | output tokens | seconds | cost | runs |
|---|---|---|---|---|---|---|---|
| weather | 1.9 | 0.9 | 73 | 109 | 9.0 | $0.00000 | 10 |
| budget | 2.0 | 1.0 | 59 | 109 | 9.3 | $0.00000 | 10 |
| combined | 2.1 | 3.8 | 299 | 238 | 25.6 | $0.00000 | 10 |

Input tokens on Ollama count only new tokens (KV cache), so they can't be compared with Claude. Output tokens use gemma4's tokenizer, so they compare with Claude only roughly.

## What the answers showed

- Combined questions: the model asks for all four tools (climate and budget for both cities) in one response, so 3.8 tool calls need only 2.1 model calls.
- gemma4 asks for details it already has:
  - "What's the weather in Paris on Saturday?": in 2 of 5 runs it called `get_trip_weather` and still asked how many days.
  - "Will it rain in Lisbon this weekend?": 2 of 5 asked for dates, once without calling a tool.
  - "Vienna or Budapest…": 1 of 5 called the climate tool for both cities, then said it could not tell which is warmer, and skipped the budget.
- Budget questions with prices: 10 of 10 called `estimate_budget` once and gave the right total.

## Full output

```
warm-up (not counted): 16.6 s
weather q1 1/5: 2 model calls, tools [get_trip_weather], 55 in, 61 out, 5.1 s, $0.00000
    "I need to know for how long you'll be in Paris to give you the weather for Satur…"
weather q1 2/5: 2 model calls, tools [get_trip_weather], 56 in, 102 out, 8.4 s, $0.00000
    "I can help with travel planning! The weather forecast for Paris on Saturday, Dec…"
weather q1 3/5: 2 model calls, tools [get_trip_weather], 56 in, 79 out, 6.7 s, $0.00000
    "The weather in Paris on Saturday, December 26th, 2026, is forecast to be between…"
weather q1 4/5: 2 model calls, tools [get_trip_weather], 56 in, 104 out, 8.6 s, $0.00000
    "The weather forecast for Paris on Saturday, December 26, 2026, is expected to be…"
weather q1 5/5: 2 model calls, tools [get_trip_weather], 55 in, 103 out, 8.3 s, $0.00000
    "I need to know how many days you are interested in for Paris. For example, are y…"
weather q2 1/5: 2 model calls, tools [get_trip_weather], 133 in, 202 out, 16.4 s, $0.00000
    "The forecast for Lisbon this weekend shows: * **Saturday, 2026-12-26:** 7.1°C to…"
weather q2 2/5: 2 model calls, tools [get_trip_weather], 137 in, 208 out, 16.8 s, $0.00000
    "The forecast for Lisbon this weekend (Saturday to Monday) shows a very low chanc…"
weather q2 3/5: 2 model calls, tools [get_trip_weather], 55 in, 77 out, 6.4 s, $0.00000
    "I need to know the specific dates or how many days of the weekend you are referr…"
weather q2 4/5: 1 model calls, tools [none], 1 in, 35 out, 2.7 s, $0.00000
    "I need to know the specific dates for "this weekend" to check the forecast for L…"
weather q2 5/5: 2 model calls, tools [get_trip_weather], 121 in, 123 out, 10.3 s, $0.00000
    "It looks like the chance of rain in Lisbon this weekend (Saturday to Monday) is …"
budget q1 1/5: 2 model calls, tools [estimate_budget], 79 in, 113 out, 10.0 s, $0.00000
    "The estimated cost for 3 nights in Vienna for one person, with the hotel at 100€…"
budget q1 2/5: 2 model calls, tools [estimate_budget], 49 in, 92 out, 7.6 s, $0.00000
    "The estimated cost for accommodation for 3 nights in Vienna for one person, with…"
budget q1 3/5: 2 model calls, tools [estimate_budget], 49 in, 110 out, 8.9 s, $0.00000
    "This estimate is for the accommodation only. The total cost for 3 nights in Vien…"
budget q1 4/5: 2 model calls, tools [estimate_budget], 49 in, 101 out, 8.4 s, $0.00000
    "The estimated cost for 3 nights in a hotel in Vienna for one person is **300 €**…"
budget q1 5/5: 2 model calls, tools [estimate_budget], 49 in, 103 out, 8.4 s, $0.00000
    "This estimate only covers your accommodation, which will cost an estimated **300…"
budget q2 1/5: 2 model calls, tools [estimate_budget], 99 in, 160 out, 13.5 s, $0.00000
    "The estimated cost for two people for 4 nights in Prague, including flights and …"
budget q2 2/5: 2 model calls, tools [estimate_budget], 55 in, 85 out, 7.3 s, $0.00000
    "The estimated cost for the flights and accommodation for two people for 4 nights…"
budget q2 3/5: 2 model calls, tools [estimate_budget], 55 in, 118 out, 9.7 s, $0.00000
    "The estimated cost for two people for 4 nights in Prague is **660€**, which incl…"
budget q2 4/5: 2 model calls, tools [estimate_budget], 55 in, 93 out, 7.9 s, $0.00000
    "The estimated cost for two people for 4 nights in Prague, including the hotel an…"
budget q2 5/5: 2 model calls, tools [estimate_budget], 55 in, 114 out, 10.9 s, $0.00000
    "This will cost an estimated **660 €** for two people for 4 nights, covering the …"
combined q1 1/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 295 in, 234 out, 20.9 s, $0.00000
    "The estimated accommodation cost is cheaper in **Rome** (€360 vs €520). Regardin…"
combined q1 2/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 247 in, 200 out, 17.8 s, $0.00000
    "The trip estimate is cheaper in **Rome** (€660 vs €820), not including food and …"
combined q1 3/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 340 in, 204 out, 20.0 s, $0.00000
    "Based on my estimates, **Rome** will be cheaper for the accommodation and flight…"
combined q1 4/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 247 in, 203 out, 19.4 s, $0.00000
    "For cost, **Rome** is cheaper based on your estimates, coming to a total of 660€…"
combined q1 5/5: 2 model calls, tools [estimate_budget, estimate_budget, get_climate, get_climate], 339 in, 279 out, 27.8 s, $0.00000
    "Based on these estimates, **Rome** is cheaper for your 4-night trip ($\text{Rome…"
combined q2 1/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 283 in, 234 out, 29.1 s, $0.00000
    "Vienna and Budapest have very similar weather in March; both have an average hig…"
combined q2 2/5: 3 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 530 in, 380 out, 46.2 s, $0.00000
    "I can help you with travel planning for Vienna or Budapest! For the weather comp…"
combined q2 3/5: 2 model calls, tools [get_climate, get_climate], 250 in, 114 out, 14.0 s, $0.00000
    "I can help you with trip planning, but I cannot tell you which city will be warm…"
combined q2 4/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 231 in, 237 out, 27.3 s, $0.00000
    "Both cities have similar average temperatures in March, with a low around 2.9°C …"
combined q2 5/5: 2 model calls, tools [get_climate, get_climate, estimate_budget, estimate_budget], 231 in, 294 out, 33.3 s, $0.00000
    "Here is the comparison: **Weather in March (Climate):** * **Vienna:** Average lo…"
```
