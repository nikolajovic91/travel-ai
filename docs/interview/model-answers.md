# Uzorni odgovori

[← Beleške za intervju](README.md)


### "How does your agent work, and how do you know it works?" (M0)
Odgovor ima dva dela: **kako radi** (tok) i **kako znaš** (merenje). Lako se preskoči prvi deo. Ne tvrdi "radi dobro" uopšteno: reci na čemu je izmereno.

> *"A user question goes to the model together with tool descriptions. The model picks a tool, my loop runs it over MCP (weather or budget), sends the result back, and repeats until the model answers. Anything deterministic, like dates or sums, is done in code, because small models get it wrong.*
>
> *I know it works from two layers of tests. Unit tests check that code, in milliseconds. Evals check the model's behavior on 12 scenarios, each run several times, with code checks and an LLM judge.*
>
> *Example: when I switched from a local model to Claude Haiku, the off-topic case went from 3/3 to 0/3, because Haiku gave a recipe. The scope rule had never been in the prompt; the small model just happened to decline. I added the rule and got 5/5 on both models."*

### "In long conversations the assistant ignores its rules and mixes up earlier answers. What's going on, and what would you do?" (M1)
Odgovor ima tri dela: **uzrok**, **šta radiš** (više mera, ne jedna) i **kako proveriš**. Lako se zaboravi treći deo i ostane se na jednoj meri.

> *"The model has no memory: every call resends the whole conversation, so the context keeps growing. Quality drops as it grows, which is context rot, and details in the middle get the least attention, which is lost in the middle. The rules sit at the very start, far from the end, and an old forecast ends up in the middle, so the model ignores the rules or mixes up the old answer.*
>
> *I'd keep the context small and relevant: summarize old turns into a short note with the key facts, trim large tool results, fetch only what's needed instead of carrying everything, and give sub-agents a clean context for their task. That also cuts cost, because every call pays for the whole history.*
>
> *To know it's fixed, I'd add an eval with a long conversation that asks about an earlier answer and checks that a rule still holds, and run it before and after."*

**Moj odgovor (21. 12. 2026):** imenovao sam context rot i lost in the middle, objasnio da se početak i kraj pamte a sredina gubi, pomenuo halucinacije i predložio belešku sa ključnim činjenicama. Prošao bi, ali se ne bi izdvojio.

Šta je bilo dobro:
- Oba pojma imenovana i objašnjena.
- Halucinacije kao posledica.
- Beleška sa ključnim činjenicama je prava tehnika (*structured note-taking*), i do nje sam došao sam.

Šta sam propustio:
1. **Mehanizam:** model nema memoriju, svaki poziv ponovo šalje celu istoriju, zato kontekst raste. Jedna rečenica koja pokazuje da razumem uzrok, ne samo simptom.
2. **Samo jedna mera.** Očekuje se 3–4: sažimanje starih poruka, skraćivanje velikih rezultata alata, dohvatanje samo relevantnog, pod-agenti sa čistim kontekstom. Moja beleška je jedna varijanta sažimanja.
3. **Kako znam da je popravljeno.** Fali drugi put zaredom (i u M0). Uvek dodaj: eval sa dugim razgovorom, pre i posle.
4. **Veza sa cenom:** manji kontekst je i jeftiniji, jer se svaki poziv plaća za celu istoriju.

### "How would you estimate the monthly cost for a client whose users write in Serbian Cyrillic?" (M1)
Isto važi i za *„Klijent kaže da je AI preskup. Kako bi to analizirao?“*

> *"I don't estimate from message length. Every model call resends the system prompt, all tool descriptions and the whole history, and an agent makes several calls per question. On our agent a ten-token question costs about 3,500 input tokens on the first call alone. So I take 50 to 100 real conversations from the client, with permission and without personal data, run them through the actual agent on the model we'd use in production, and read the cost per whole conversation from the usage data we store per call.*
>
> *Monthly cost is the average cost per conversation times expected conversations, and I also look at the expensive tail, because long conversations grow faster than linearly. Cyrillic takes about 1.6x the tokens of English for the same text, but only the message text pays that, not the fixed English prompt, which is why I measure the whole system. If it's too expensive, prompt caching on the fixed part is the first lever."*

**Moj odgovor (21. 12. 2026):** „izmerio bih na pravim porukama pa pomnožio brojem razgovora“, pa dopuna da ulazni tokeni rastu jer se šalje cela istorija. Srž dobra, rast dobar. Propušteno: fiksni deo (system prompt i alati, ~3.500 tokena po pozivu), da agent pravi više poziva i da svaki poziv ima i ulaz i izlaz, da se meri na produkcijskom modelu (drugi tokenizer), rep skupih razgovora i caching kao poluga.

### "Walk me through how your agent works and what one question costs. How would you make it cheaper?" (M1 intervju provera, 23. 12. 2026)

> *"Our agent is a travel assistant with its own loop. Each model call gets the system prompt, the conversation and the tool definitions. When the model needs data, it stops with `tool_use` and asks for a tool. Our code runs that tool and sends the result back, and the loop ends on `end_turn` or after a maximum number of steps. The model never does math: dates and budget totals are computed in code, because code is always right and the model isn't. We saw a small model call December 18th a Saturday.*
>
> *A weather question takes two model calls and costs about a tenth of a cent on Claude Haiku, about a dollar per thousand questions, in 2 to 4 seconds. About 83% of that is input, mostly the fixed prompt and tool definitions sent on every call, and because every call resends the whole conversation, cost grows roughly with the square of the steps. The first fix is prompt caching, up to about 75% cheaper since output isn't cached. I'd verify by running the same eval and measurement before and after, several times, because the model samples its output and one run can pass or fail by luck."*

**Moj odgovor (u delovima, uz hintove):**
- Tačno: `stop_reason` vodi petlju; kod računa datume i budžet jer je to „guaranteed“; 2 poziva modela za vreme; ~$1 na 1.000 pitanja; ulaz ~80%; istorija se šalje ponovo; caching; pass rate, kvalitet, latencija i cena.
- **Zamka 1: „he calls a tool“ / „they check the stop reason“.** Model ne poziva ništa, nego **traži** alat (ime i argumenti). Alat izvršava **naš kod** i on proverava `stop_reason`. Ista zabuna kao „data comes from the model“ u tekstu za vlasnika: šta radi model, a šta kod.
- **Zamka 2: „caching cuts cost by 90%“, pa „10x jeftinije“.** 10% se plaća samo za **keširani deo ulaza**. Račun na 100 centi: 83 ulaz → ~8, izlaz 17 ostaje, ukupno ~25, dakle **do ~75%**. Gornja granica, jer prvi poziv upisuje keš, keš ističe, a poruka korisnika i rezultati alata se ne kešuju.
- **Zamka 3: „we run it multiple times to check if pass rate is good“** (kružno). Razlog: model uzorkuje izlaz, pa jedno pokretanje može proći ili pasti slučajno.
- Fali bez podsećanja: šta model dobija (system prompt, razgovor, alati), `MAX_STEPS`, primer iz projekta (qwen3 i subota), kombinovano pitanje = 4 alata u 2 poziva, sporost lokalnog modela (9–25 s), „pre i posle“, reč „kvadratno“.

---

### "Tell me about the prompt and context engineering work on your agent." (M2 intervju provera, 25. 12. 2026)
Odgovor ima četiri dela: **šta sam promenio** (2 stvari), **jedno iznenađenje sa brojkom**, **trade-off**, **cena**. Brojke mogu okvirno („about 7 out of 10“).

**Šta sam propustio u prvom pokušaju:**
- nijednu brojku („ups and downs“ umesto „Paris went from 9/10 to 0/10 on the same code“);
- najjači nalaz: pravilo prebačeno iz prompta u kod (početak bez kraja i dužine = jedan dan) dalo je 10/10. Gde odlučuje kod, rezultat je stabilan;
- dve najveće stvari iz M2: structured output (itinerer: Zod šema, alat kao kalup, retry) i sažimanje istorije;
- trade-off: sažetak košta tačnost na malom modelu (7/10 prema 9/10 bez sažetka), a na Haiku ne (10/10);
- „we“ umesto „I“: intervjuer ocenjuje mene.

**Kako reći:**
> *"I moved the prompts into versioned files, so every eval run prints which prompt version it tested. Then I used evals to drive changes, one at a time. The biggest lesson was that some rules belong in code, not in the prompt. For 'weather in Paris on Saturday' the model had to obey an error message and call the tool again, and it gave 9 out of 10 one day and 0 out of 10 the next on the same code. When the tool itself decided that a start day without an end means one day, it went to 10 out of 10.*
>
> *I also added structured output: a trip plan as JSON, validated with a Zod schema that also tells the model the shape, with one retry. It was valid 24 out of 24 times, but took 45 seconds on the local model and 3 seconds on Claude Haiku.*
>
> *For long chats I summarize older messages. The trade-off: on the small model accuracy dropped from 9 to 7 out of 10 on that case, while Haiku stayed at 10 out of 10. So the cost of a technique depends on the model, and I measure it on the model that goes to production. The final Haiku eval passed 48 out of 48 and cost about four cents."*

### M3 intervju provera (27. 12. 2026)
**1. "Tell me about the tool design work on your agent. What problems did you find, how did you fix them, and how do you know?"**
*"I found two tools that overlapped: a generic forecast and a trip-weather tool that works out dates in code. Both descriptions said 'trip planning', so for 'Saturday to Tuesday' the small model picked the generic one and included Friday, a day outside the trip. I rewrote the description to say when not to use it and which tool to use instead, with examples that aren't eval phrases. Same model: 0 of 3 to 3 of 3, and the full eval showed nothing else broke. I also made tool errors useful to the model, added retries for the weather API, and ran tool calls from one response in parallel, which I measured: it saved 85 ms on a 9-second step, so about 1%."*

**2. "What happens when the weather API is down? From the HTTP call to the user."**
*"Each call has a 5-second timeout and up to three attempts with exponential backoff and jitter, but only for transient errors: network, timeout, 429, 5xx. A 400 would fail again, so it isn't retried. If all attempts fail, the tool returns an error result with is_error and a message written for the model: the data is unavailable, tell the user, don't guess. The model then tells the user it can't get the weather right now. The real risk isn't the crash, it's a plausible made-up temperature, so I have an eval that simulates the outage and checks in code that no temperature appears. It passed 6 of 6."*

**3. "Would you use MCP for a client's internal API?"**
*"Yes, if more than one app or agent will use it. I'd build an MCP server that wraps the internal API, and then their own agent, Claude Desktop or Claude Code can all use it without new integration code. Credentials stay in the server, and remotely it runs over HTTP with auth. But I wouldn't expose 200 endpoints as 200 tools: the model gets confused. I'd design a few task-level tools around what users actually do. If it's one app calling two endpoints, plain tool use is simpler."*

**Šta mi je falilo:**
- Pomešao alat i MCP („multiple MCPs like get_forecast“): imamo jedan MCP server sa 5 alata.
- Bez konkretnog problema (petak van puta) i bez brojki (0/3 → 3/3, 6/6, 171 → 87 ms).
- Pripisao popravci few-shot; ključ je bio „when NOT, use X instead“.
- „Pre“ greška nije išla korisniku nego modelu, kao sirova poruka; propustio glavni rizik: izmišljena brojka.
- Bez mehanizma retry-ja (timeout, backoff, jitter, šta se ne ponavlja).
- MCP: bez „zašto“ (standard, više klijenata), bez „kada ne“ i bez zamke 200 endpointa = 200 alata.
- „We“ umesto „I“ (treći put).
