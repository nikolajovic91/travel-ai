# How our travel assistant works

*For a non-technical reader, such as a travel agency owner. Numbers are from our measurements on 22 December 2026.*

**What you get.** Your customers and staff can ask travel questions in plain language and get an answer in seconds. For example: "Will it rain in Lisbon this weekend?", "Three nights in Vienna at 100€ a night, what will it cost?", or "Rome or Paris in May: which is warmer and cheaper?" Today your team answers these by hand.

**How it answers.**
1. It reads the question and works out what it needs: a city, dates, prices.
2. If something is missing, it asks instead of guessing.
3. It gets the facts. The weather comes from a public weather service, and totals come from a calculator that adds up the prices.
4. It writes a short answer based only on those facts.

**What it does not do.** It does not know hotel or flight prices; it only adds up the prices you give it. It does not book anything. It only answers travel questions: it will suggest what to eat in Rome, but not how to cook a hamburger.

**Cost and speed.** With the cloud model, a question costs about a tenth of a cent, roughly $1 per 1,000 questions, and the answer arrives in 2–4 seconds. We can also run it on your own computer. Then no customer data leaves your company and there is no cost per question, but answers take 9–25 seconds.

**How we know it works.** We keep a list of test questions with the expected answer and run each one several times after every change. In our latest test of 30 questions, the cloud model answered all 30 correctly. The local model sometimes asked for details it had already been given (5 of 30), and that is what we fix next.
