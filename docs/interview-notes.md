# Beleške za intervju

Objašnjenja iz rada na travel-ai i pitanja koja mogu da dođu na FDE intervjuu. Objašnjenje je na srpskom, a „Kako reći“ na engleskom, jer je intervju na engleskom. Svaka tema ima primer iz ovog projekta: intervjueri traže baš to.

---

## Brojke za intervju (pročitaj pre intervjua, 2 min)

Obrazac: **problem → šta sam uradio → jedna brojka.** Pamti smer i red veličine, ne tačan broj. Tačne brojke su u README tabeli Results.

1. **Datumi u kodu (M0).** Model je pogađao datume za „Saturday to Tuesday“ → računanje datuma prebačeno u alat (kod) → *"from failing every time to passing every time."*
2. **Izbor modela (M1).** Lokalni model spor, API košta → izmerio oba na istim pitanjima → *"Haiku was about four times faster, at roughly a tenth of a cent per question."*
3. **Kod umesto poruke o grešci (M2).** Model posle greške pita umesto da pozove alat ponovo → slučaj rešen u kodu → *"from about 7 in 10 to 10 in 10, and stable."*
4. **Sažetak dugog razgovora (M2).** Mali model ne veruje sažetku → menjao formulaciju, merio na dva modela → *"on the small model it cost some accuracy, about 7 in 10 versus 9; on Haiku nothing was lost."*
5. **Validan JSON (M2).** Itinerer mora da bude čitljiv za kod → tool use kao kalup, Zod validacija, jedan retry → *"every response valid; the retry was needed in about one in ten on Haiku."*
6. **Alati koji se preklapaju (M3).** Model bira pogrešan alat i ubaci dan van puta → opis kaže kada NE i šta umesto toga → *"from always wrong to always right on the same model."*
7. **API ne radi (M3).** Rizik je izmišljena temperatura → retry sa backoffom, poruka „don't guess“, eval sa simuliranim padom → *"it never made up a number."*
8. **Paralelni alati (M3).** Alati jedan za drugim → `Promise.all`, pa izmerio → *"it halved the tool time, but that was about one percent of the total. Measure before optimizing."*
9. **Koordinator broji pogrešno (M4).** Tim gubi jednu osobu → ispis međukoraka pokazao da greši koordinator; on sad prepisuje reči korisnika → *"from 7 in 10 to 10 in 10."*
10. **Jedan agent ili tim (M4).** Multi-agent zvuči naprednije → isti eval na oba → *"the team was worse, almost twice as slow and used more than twice the tokens, so I kept the single agent."*

11. **Potvrda pre akcije (M4).** Agent ne sme sam da rezerviše → petlja staje, korisnik potvrdi, baza garantuje jedno izvršenje; alat prima „saturday“ umesto tačnog datuma → *"the model asked for a date in half the runs; after moving the date to code it booked correctly every time."*

12. **Workflow umesto agenta (M4).** „Vreme sada“ uvek ima iste korake → router, alat i šablon u kodu umesto agenta → *"right 40 of 40 times instead of 36, in 2 seconds instead of 5."*

**Cena celog projekta do sad:** *"about ten cents on the Claude API; everything else ran on a local model."*

---

## Pravila napamet

### Model ili kod: ko šta radi
> **Model samo odlučuje i piše. Sve ostalo radi kod: poziva alate, računa i proverava `stop_reason`. Podaci dolaze spolja.**

Proveri svaku rečenicu koja počinje sa „the model…“: da li to stvarno radi model? Ova zabuna se 23. 12. 2026. javila tri puta: „data comes from the model“, „the model does the calculations“ i „the model calls the tool“.

| Ko | Šta radi u travel-ai |
|---|---|
| **Model** | odluči koji alat mu treba i sa kojim argumentima (`tool_use`), pa napiše odgovor iz rezultata |
| **Naš kod** | petlja u `agent.ts`: proverava `stop_reason`, izvršava alat preko MCP-a, vraća rezultat modelu, staje na `MAX_STEPS`; alati računaju datume i budžet |
| **Spolja** | vreme iz servisa za prognozu (Open-Meteo), cene od korisnika |

**Kako reći:** *"The model only decides and writes. It asks for a tool, and our code runs it, does the math and checks the stop reason. The data comes from outside: weather from a weather service, prices from the user."*

---

## Uzorni odgovori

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

## Šta me ističe na intervjuu (opšti obrazac)

Ovo važi za skoro svako tehničko pitanje, ne samo za kontekst. Dobar odgovor ima ovaj redosled:

1. **Mehanizam, pa simptom.** Prvo zašto se dešava (jedna rečenica), tek onda kako se zove. Imenovanje pojma bez uzroka zvuči kao naučeno napamet.
2. **Više mera, poređanih.** Ne jedno rešenje, nego 3–4, i koje bih prvo probao i zašto (najjeftinije i najjednostavnije prvo).
3. **Kako proveravam.** Eval ili metrika, pre i posle. To je rečenica koja razlikuje FDE-a od nekoga ko samo nabraja tehnike. **Ovo mi stalno fali.**
4. **Trade-off ili cena.** Šta gubim (sažimanje gubi detalje, pod-agent ne vidi ceo razgovor) i koliko košta. Pokazuje da mislim kao neko ko isporučuje klijentu.
5. **Primer iz mog projekta.** Jedan konkretan slučaj sa brojkom („Haiku 0/3 pa 5/5“, „Ollama 1.661 pa 35 tokena“, „A u Rimu?“ kod tima). Primer se pamti duže od definicije.

Provera pre nego što završim odgovor: *da li sam rekao zašto, šta bih uradio, kako bih znao da radi i šta to košta?*

---

## Evals

### Eval-driven development
Izmeri, promeni **jednu** stvar, izmeri ponovo. Bez merenja ne znaš da li si nešto popravio ili samo promenio.

**Iz projekta:** „Saturday to Tuesday" je padao 0/3. Prebacili smo računanje datuma u kod, pa je bilo 3/3.

**Kako reći:** *"I treat agent bugs like regressions: first a failing eval case, then one change, then re-run. Otherwise you can't tell a fix from noise."*

### Zašto se isto pitanje pokreće više puta
**Mehanizam:** model **uzorkuje** izlaz (vidi „Sampling i temperatura“). Za svaki sledeći token izvlači jedan iz liste verovatnoća, pa isto pitanje jednom dobije dobar odgovor, a drugi put nepotrebno pitanje ili pogrešan alat.

**Posledica za test:** jedno pokretanje je kao jedno bacanje novčića. Ako prođe, ne znaš da li je to pravilo ili sreća; ako padne, isto. Tek više pokretanja pokazuje **koliko često** prolazi. 3/3, 2/5 i 0/3 su različite priče.

**Primer iz projekta:** „What's the weather in Paris on Saturday?“ na gemma4 (merenje 22. 12. 2026) prošlo je **3 od 5** puta, a u ostala 2 model je pitao koliko dana ostaješ iako je imao podatke. Jedno pokretanje bi reklo „radi“ ili „ne radi“, i oba zaključka bi bila pogrešna. Tačno je „radi u 60% slučajeva“.

**Razlika od unit testa:** `estimate_budget` za iste cene uvek vrati isti zbir, pa je jedno pokretanje dovoljno.

**Zamka (23. 12. 2026):** „we run it multiple times to check if the pass rate is good“ je kružno: ponavlja pitanje umesto da kaže mehanizam. Odgovor mora da sadrži *because the model samples its output*.

**Kako reći:** *"Because the model samples its output, the same input can give a different answer. One run could pass or fail by luck, so we run each case several times and look at the pass rate. On our app, 'weather in Paris on Saturday' passed 3 of 5 runs on the local model. One run would have told us either 'works' or 'broken', and both would be wrong."*

### Nov baseline posle velike promene
Posle prelaska aplikacije na engleski, sarma je sam od sebe prešao sa 2/5 na 3/3, a subota–utorak je pao sa 3/5 na 0/3. Bez novog merenja bismo „popravljali" nešto što više nije pokvareno.

**Pitanje:** *"You changed the system prompt. What do you do before anything else?"* Ponovo izmeriš sve, ne samo slučaj koji si ciljao.

### Error analysis: čitaj razloge, ne samo brojeve
Kad slučaj padne, pročitaj **zašto**: šta je model poslao i šta je odgovorio. Isti rezultat 2/3 može da znači da je izmena napravila novu grešku, ili da se javlja stara retka greška. Razvrstaj padove po tipu, pa popravljaj najčešći.

**Iz projekta:** posle uvođenja `days`/`nights`, "Saturday to Tuesday" je bio 2/3. Razlog pada: model nije pozvao alat i pitao je "What year?". Isti tip pada postojao je i pre izmene, pa to nije regresija.

**Kako reći:** *"A pass rate tells you that something is wrong; reading the failures tells you what. I group failures by type before I change anything."*

### Pad u evalu nije uvek greška modela
Kad eval padne, prvo proveri **čiji** je pad. Model može da pošalje savršene argumente, a da alat ne uspe jer spoljni API ne odgovori. Tada popravka nije u promptu, nego u alatu (retry, timeout) ili u evalu (da prijavi grešku alata posebno).

**Iz projekta:** "Saturday for 5 days" 9/10. Model je poslao tačno `days: 5, startDay: "saturday"`, ali alat nije vratio datume, verovatno zato što Open-Meteo nije odgovorio. Zato eval sada ispisuje i šta je alat vratio.

**Kako reći:** *"Before touching the prompt, I check whose failure it is: the model's, the tool's, or an external API's. They need different fixes."*

### Rezultat evala važi za model na kom je izmeren
Prompt nigde nije rekao šta je van teme. Mali lokalni model (gemma4) je sam odbijao recept za sarmu (3/3), a Claude Haiku 5.5 je dao recept sva tri puta (0/3). "Pametniji" model nije bolji na svakom slučaju: bio je korisniji, a pravilo nije postojalo. Mali model je slučajno pokrivao rupu u promptu.

**Kako reći:** *"When we switched models, one case went from 3/3 to 0/3. The rule was never in the prompt; the old model just happened to behave. Every model change means re-running the whole eval suite."*

### Eval proverava ishod, ne implementaciju
Eval je proveravao argumente `startDate`/`endDate`. Kad je model počeo da šalje `startDay: "saturday"`, eval bi pao iako je sve tačno. Sada proverava koje je datume prognoza stvarno pokrila.

**Kako reći:** *"Assert on outcomes, not on the exact tool call. Otherwise every valid refactor breaks the eval."*

Isto važi i kad model sam bira alat. Opisi `get_forecast` i `get_trip_weather` su slični, pa model ima bliske verovatnoće za oba (npr. 0,55 prema 0,45), a sampling jednom izvuče jedan, drugi put drugi. Oba mogu dati tačnu prognozu, pa eval ne sme da traži baš jedan. A kad pogrešan izbor pokvari odgovor (qwen3 je preko `get_forecast` 18. decembar nazvao subotom), provera ishoda to uhvati jer proverava datume. Lek za samo kolebanje je jasniji opis alata (M3), da se verovatnoće razdvoje.

**Pitanje:** *"Why does your agent sometimes call a different tool for the same question?"*

**Kako reći:** *"Tool choice is sampled like any other token, so overlapping tool descriptions make the model flip between tools. Several tool paths can lead to a correct answer, so the eval checks the outcome; a wrong path still fails because it produces a wrong outcome. To stop the flipping, I make the descriptions say clearly when to use each tool."*

### Unit test vs eval
Kod koji računa (datumi, budžet) je deterministički: unit test, milisekunde, bez LLM-a. Eval proverava ponašanje modela: sporo, više pokretanja, ponekad sudija. Za testiranje funkcija „danas" se prosleđuje kao parametar, da test ne zavisi od dana kad se pokreće.

**Kako biram (napamet):** jedno pitanje odlučuje: *da li isti ulaz uvek daje isti izlaz?* Funkcija za dane puta, ista dva datuma, 100 poziva: 1 rezultat. Agent, isto pitanje o Parizu, 100 poziva: različiti odgovori, jer model bira tokene po verovatnoći (sampling). Ni temperatura 0 ne garantuje isti odgovor.

**Kako reći:**
> *The question: does the same input always give the same output?*
> *Yes → unit test: run it once and compare to one exact expected value.*
> *No → eval: run it many times and measure a pass rate, because the model samples its output.*

**Moja zamka:** opisujem šta svaki radi („unit test proverava kod, eval model“) umesto da kažem po čemu biram. Prvo pitanje, pa tek onda opis.

**Pitanje:** *"How do you test an agent?"* U slojevima: unit testovi za alate, evals za ponašanje agenta, pa ručna provera u aplikaciji.

---

## Dizajn alata

### Računanje ide u kod, ne u model
Mali modeli ne umeju pouzdano da računaju (datumi, sabiranje). Model treba da radi ono što radi dobro: da prepiše reči iz pitanja („saturday", „5"). Alat izračuna. Isto važi za `estimate_budget`: model daje cene, kod sabira.

**Kako reći:** *"Let the model extract, let the code compute. Anything deterministic goes into the tool."*

### Opisi alata i poruke o greškama pišu se za model
Opis kaže kada se alat koristi i šta ne može. Poruka o grešci kaže modelu šta da uradi umesto toga. Primer: „The trip length is unknown. Ask the user how many days…". Alat ne može da pita korisnika, ali ovako kaže modelu da pita.

### "Your agent calls the wrong tool. How do you debug and fix it?" (M3, 27. 12. 2026)
**Key facts:**
- Dva alata su se preklapala: `get_forecast` (grad i broj dana od danas) i `get_trip_weather` (dani i datumi se računaju u kodu). Oba opisa su govorila o „planiranju puta“.
- qwen3 je za „Saturday to Tuesday“ birao `get_forecast` sa 5 dana od danas, pa je u odgovor ušao i petak (11,6°C), van puta.
- Popravka: opis `get_forecast` sad kaže kada NE (korisnik navodi dane, datume ili dužinu puta) i šta umesto toga (`get_trip_weather`). Primeri u opisu namerno nisu fraze iz evala, da ne bude overfitting.
- Brojke: qwen3 **0/3 → 3/3**; gemma4 ceo eval 44/48, a padovi su samo u slučajevima koji su i ranije skakali.

**Kako reći:** *"I first reproduce it with an eval case and read which tool was called and with what arguments. In our case two tools overlapped: a generic forecast and a trip-weather tool that works out the dates in code. Both descriptions said 'trip planning', so the small model picked the generic one and included a day outside the trip. I rewrote the description to say when NOT to use it and which tool to use instead, with examples that aren't the eval phrases. Same model, 0 of 3 to 3 of 3, and the full eval showed nothing else broke. If descriptions alone don't fix it, the next step is fewer tools per agent, or merging the overlapping ones."*

### "An external API your agent depends on is slow or down. What happens?" (M3, 27. 12. 2026)
**Definicije u jednoj rečenici:**
- **Timeout:** gornja granica koliko čekamo jedan poziv, pa ga prekidamo.
- **Retry sa exponential backoff:** ponovni pokušaj posle pauze koja raste (0,5 s, 1 s, 2 s…), da ne zatrpamo servis koji se muči.
- **Jitter:** nasumičan dodatak pauzi, da hiljadu klijenata koji su pali u istom trenutku ne pokušaju ponovo u istom trenutku (*thundering herd*).
- **Šta se ponavlja:** samo prolazne greške (mreža, timeout, 429, 5xx). 400 ili 404 bi pao isto i drugi put.

**Key facts:**
- U `fetchJson` (`server/mcp/shared/open-meteo.ts`): 5 s po pokušaju, 3 pokušaja, najgori slučaj oko 17 s.
- Kad sve propadne, poruka je pisana za model: „data is unavailable, tell the user, do not guess numbers“. Sirova „aborted due to timeout“ modelu ne kaže šta da radi.
- Testovi bez mreže i čekanja: `fetch` i `sleep` se ubacuju kao parametar (isti princip kao „today“).
- Eval: `OPEN_METEO_DOWN=1` simulira pad; proverava da agent pozove alat, ne navede temperaturu (regex, kod) i kaže da nema podataka (sudija). gemma4 **6/6** (predviđao sam 4/6).

**Kako reći:** *"Every call to the weather API has a timeout and up to three attempts with exponential backoff and jitter, and only transient errors are retried: network errors, timeouts, 429 and 5xx. If it still fails, the tool returns an error written for the model: the data is unavailable, tell the user, don't guess. The real risk isn't the crash, it's the model filling the gap with a plausible made-up number. So I added an eval that simulates the outage and checks in code that no temperature appears in the answer. On the local model it passed 6 of 6."*

**Trade-off:** retry produžava čekanje korisnika (do ~17 s). Za chat bi u produkciji kraći ukupni rok ili *circuit breaker* (posle niza padova se ne zove servis neko vreme) bili bolji. To je za M7.

### "Did you optimize latency in the agent? How?" (M3, 27. 12. 2026)
**Definicija:** paralelni tool pozivi znače da se alati koje model traži u **istom odgovoru** izvrše istovremeno (`Promise.all`), a ne jedan za drugim.

**Key facts:**
- Smeju paralelno jer ne zavise jedan od drugog: model je tražio sve pre nego što je video ijedan rezultat.
- `Promise.all` čuva redosled, pa svaki `tool_result` ostaje uz svoj `tool_use_id`. Alat koji pukne vraća grešku kao rezultat, pa ne ruši ostale.
- Izmereno: dva `get_climate` poziva 171 ms → 87 ms. Ali jedan korak modela na gemma4 traje ~9 s, pa je ušteda ispod 1%.
- Pre toga proveriti da li model uopšte traži više alata odjednom (gemma4 traži).

**Kako reći:** *"I ran tool calls from the same model response in parallel, which is safe because the model asked for all of them before seeing any result. It halved the tool time, 171 to 87 milliseconds, but I measured that the model step is about 9 seconds, so for users it was around one percent. The lesson: measure where the time goes before optimizing. Here the real lever is the model: fewer steps, a faster model, or streaming so the user sees text sooner."*

### "Why does the tool return an error with is_error instead of throwing?" (M3, 27. 12. 2026)
**Definicija:** `is_error: true` u `tool_result` bloku govori modelu da alat nije uspeo i da je tekst poruka o grešci, a ne podatak.

**Key facts:**
- Model može da se oporavi: pozove alat ponovo sa drugim argumentima (M2: „call again with days: 1“; „Could not find city“ → drugo ime) ili kaže korisniku da podataka nema.
- Izuzetak bi srušio ceo zahtev: korisnik dobija 500, model ne zna šta se desilo.
- Kod nas: `toolError` u `server/mcp/shared/tool-result.ts`; `runTools` prosleđuje `is_error`.
- Moja zamka: rekao sam samo „model lepo javi grešku“, a propustio da model može da **popravi poziv**.

**Kako reći:** *"The tool returns the error as a result with is_error, so the model knows it's an error, not data. Then it can recover: call the tool again with different arguments, or tell the user the data is unavailable instead of guessing. If the tool threw an exception, the whole request would fail and the model would never get the chance. That's why error messages are written for the model: what went wrong and what to send instead."*

### MCP: pojmovi i "Why MCP instead of a direct integration?" (M3, 27. 12. 2026)
**Definicije u jednoj rečenici:**
- **MCP (Model Context Protocol):** otvoren standard kako AI aplikacija otkriva i poziva spoljne alate i podatke.
- **Host:** aplikacija u kojoj žive model i razgovor (naš Express server, Claude Desktop, Claude Code).
- **Client:** deo hosta koji drži jednu vezu sa jednim serverom (`connectTravelTools` u `server/agent/mcp-tools.ts`).
- **Server:** proces koji nudi alate, „wrapper“ oko nekog sistema (`server/mcp/travel-server.ts`, 5 alata oko Open-Meteo).
- **Transport:** kako poruke putuju. **stdio:** host pokrene server kao podproces, lokalno, bez mreže (mi). **Streamable HTTP:** udaljen server preko mreže, uz autentikaciju.
- **Tools / resources / prompts:** akcije koje model poziva / podaci za čitanje / gotovi šabloni. Mi koristimo samo tools.

**Zašto MCP:** standard umesto N × M integracija (svaka aplikacija sa svakim sistemom) dobijaš N + M: jedan server po sistemu, svaki host ga koristi bez novog koda. Ključeve drži server, ne model.

**Pitanje:** „Šta menjaš u alatima da bi radili u Claude Desktopu?“ **Ništa**: dodaš komandu koja pokreće server u Desktop konfiguraciju. Samo udaljen server traži HTTP transport i auth, a to je sloj transporta, ne alati.

**Moje zamke:** rekao sam da je razlog za MCP autentikacija (nije, nego standard) i da bi alate trebalo „prilagoditi i exportovati“ za Desktop (ne treba ništa).

**Kako reći:** *"MCP is an open standard for how an AI app discovers and calls tools. The host runs the model, a client inside it holds a connection to each server, and the server wraps a system, like our weather API. Without it, every app writes its own integration for every system; with it, one server works with any client. Our agent and Claude Desktop could use the same travel server without changing a line of tool code. Locally it runs over stdio; remotely you'd use the HTTP transport with auth."*

### Kad se dva ulaza sukobe
`endDay` pobeđuje `nights`, a `nights` pobeđuje `days`. Odluči ko pobeđuje, zapiši to u kodu i u testu, i odluči da li sukob treba prijaviti ili se tiho rešava.

---

## Arhitektura

### ADR (Architecture Decision Record)
Jedna stranica o jednoj odluci: **Context** (situacija, ograničenja), **Decision**, **Consequences** (šta dobijamo **i šta gubimo**), često još **Status** i **Alternatives considered**.

- Commit kaže **šta** se promenilo, ADR kaže **zašto**, šta je još razmatrano i koja je cena.
- Stari ADR se ne menja. Piše se novi koji ga zamenjuje („Superseded by ADR-0005"), pa se vidi kako se razmišljanje menjalo.
- FDE kontekst: klijent posle 6 meseci pita „zašto ste ovo uradili ovako?". ADR je odgovor.

**Iz projekta:** [ADR-0001](decisions/0001-own-agent-loop.md), sopstvena agent petlja umesto frameworka.

### Sopstvena petlja ili framework
Petlja je oko 80 linija: pozovi model, izvrši alate, vrati rezultate, ponovi. Dobijamo kontrolu i vidljivost. Gubimo ono što framework daje besplatno: retry, tracing, log cene, promenu providera.

**Pitanje:** *"Why didn't you use LangChain?"*
**Kako reći:** *"The loop is about 80 lines, and I wanted every step visible and testable, including a fake model for tests. The trade-off is that retries, tracing and cost logging are on me. In a client's codebase that already uses LangChain, I'd work within it."*

### Izbor modela iza jedne funkcije (provider)
Agent petlja poziva `callModel()` i ne zna koji model radi. Izbor je u jednom fajlu ([provider.ts](../server/agent/provider.ts)), preko `AGENT_PROVIDER`. Tako se isti evali vrte na Ollami, Claude-u ili lažnom modelu, bez ijedne izmene u agentu.

**Skupe stvari se uključuju eksplicitno.** Ključ samo *omogućava* Claude; `AGENT_PROVIDER=claude` se daje uz komandu, ne stoji u `.env`. Inače jednom ostavljen ključ tiho troši novac na svaki razgovor.

**Kako reći:** *"Model choice is one switch at the edge, not scattered through the code. And anything that costs money is opt-in per run, never a default."*

### Tokeni sa lokalnog modela nisu cena na API-ju
Ollama za isti prompt prijavljuje manje ulaznih tokena nego Claude, a u drugom pozivu agenta skoro ništa. U testu (M1) prvi poziv je imao 1.661 ulaznih tokena, a drugi samo 35; Claude je za isto prijavio 3.515, pa 3.755. Razlog: model ostaje učitan, a Ollama čuva već obrađen početak prompta (KV cache). Drugi poziv počinje istim tekstom kao prvi, pa ona obradi i prijavi samo nove tokene na kraju (rezultat alata). Claude bez prompt cachinga obrađuje i naplaćuje ceo prompt svaki put. Sa prompt cachingom (M7) keširani deo se vraća posebno (`cache_read_input_tokens`) i plaća se oko 10% cene. Takođe, svaki model ima svoj tokenizer, pa se ni broj tokena za isti tekst ne poklapa. Za procenu cene meri na modelu koji ćeš plaćati.

**Kako reći:** *"I estimate cost from the provider's own usage numbers on real traffic, not from token counts of a different model."*

### Kako se računa cena poziva
Odgovor vraća `usage.input_tokens` i `usage.output_tokens`; cena po milionu tokena je poznata unapred. Cena = `ulaz / 1e6 × ulazna cena + izlaz / 1e6 × izlazna cena`. Agent pravi više poziva po pitanju (model → alat → model), pa se sabira po pozivu. Izlazni tokeni su obično 5× skuplji od ulaznih.

**Pitanje:** *"How would you estimate what this costs in production?"* Izmeri tokene po razgovoru na evalima, pomnoži cenom, pa očekivanim brojem razgovora dnevno.

### Koliko košta jedno pitanje: izmereno (M1, 22. 12. 2026)
`npm run measure`, ista pitanja na gemma4 i Haiku 5.5, 10 pokretanja po tipu (izveštaji u `docs/measurements/`).

| | gemma4 lokalno | Haiku 5.5 |
|---|---|---|
| vreme: vreme / budžet / kombinovano | 9 / 9 / 26 s | 2,3 / 2,4 / 4,4 s |
| nepotrebna pitanja | 5 od 30 | 0 od 30 |
| cena po pitanju | $0 po tokenu | ~$0.001 (~$1 na 1.000 pitanja) |

- **Poziv modela ≠ poziv alata.** Model u jednom odgovoru traži više alata odjednom: kombinovano pitanje = 4 alata, ali samo 2 poziva modela. Broj alata ≈ (koliko stvari pitanje traži) × (koliko gradova).
- **Ulaz je ~83% cene**, iako je izlaz 5× skuplji po tokenu: weather na Haiku 7.505 ulaz ($0.00075) prema 300 izlaz ($0.00015). Skoro ceo ulaz je stalni deo (system prompt i alati, ~3.700 tokena), poslat dvaput po pitanju. Prva ušteda: **prompt caching** (ponovljeni početak ~10% cene), pa kraći prompt i opisi alata. (M7)
- **Merenje troška otkrilo je problem kvaliteta:** gemma4 pita za detalje koje već ima. Brojke se tumače tek posle čitanja odgovora.
- Koji je model bolji zavisi od zadatka i od toga **kada** je mereno: na evalu od 17. 12. gemma4 97% prema Haiku 92%, ali Haiku je tada pao na sarmi jer pravilo „samo putovanja“ još nije bilo u promptu (posle izmene oba prolaze). U merenju od 22. 12. Haiku je bolji.

**Kako reći (*"The client says AI is too expensive."*):** *"First I measure instead of guessing: on our app, one question costs about a tenth of a cent on Claude Haiku, about a dollar per thousand questions. Then I look at where the cost is: about 83% is input, mostly the system prompt and tool definitions sent again on every model call. So the first fix is prompt caching on that fixed part, then a shorter prompt and fewer tools per call, and I check with the eval that quality didn't drop."*

### Brojke za klijenta: jedna tvrdnja, jedna brojka (M1, 23. 12. 2026)
U tekstu za vlasnika agencije (`docs/how-our-agent-works.md`) nisu stavljeni 97% i 92% iz evala pored „30 od 30“ i „5 od 30“ iz merenja. U prvom paru pobeđuje lokalni model, u drugom cloud, pa bi klijent zaključio da je **ceo sistem** nepredvidiv. Uz to su 97/92 zastareli i mere nešto drugo (tačnost odgovora, a ne nepotrebna pitanja).

**Pravilo:** jedna tvrdnja, jedna brojka, najnovija, i znam tačno šta meri. Klijentu brojke u njegovim jedinicama: „oko 1 dolar na 1.000 pitanja“, „2–4 sekunde“, a ne tokeni.

**Zamka (moj prvi nacrt):** „data comes from gemma4 and Haiku“. Pogrešno: podaci dolaze **spolja** (vreme iz servisa za prognozu, cene od korisnika), **računa naš kod** (`estimate_budget`), a model samo odlučuje koji alat da pozove i piše odgovor iz rezultata.

**Kako reći:** *"The data comes from outside the model: weather from a weather service, prices from the user. Our code does the math. The model decides which tool to call and writes the answer from the results. When I report numbers to a client, I use one number per claim, the most recent one, and I know exactly what it measures. Two measurements that seem to disagree make the client trust neither."*

### Kako uporediti framework i sopstveno rešenje
Ne održavaju se dve verzije paralelno, jer se svaka izmena onda radi dvaput. Napravi se druga verzija **samo dela koji se poredi** (petlje), sa istim alatima i **istim evalima**. Uporede se pass rate, brzina i količina koda, rezultat ide u ADR, a eksperiment se zamrzne. (U planu: M10, LangGraph u Pythonu.)

**Kako reći:** *"I don't pick frameworks by opinion. I ran the same eval suite against both and wrote down the numbers in an ADR."*

---

## Kako rade LLM-ovi

### Sampling i temperatura
Model za svaki sledeći token dobije listu verovatnoća i iz nje **izvlači** token, ne uzima uvek najverovatniji. Temperatura određuje koliko je izvlačenje nasumično: na 0 uvek pobedi najverovatniji token, a na višoj temperaturi manje verovatni tokeni češće dolaze na red. Model ne vidi reči nego tokene, kao vektore; kroz *attention* tokeni utiču jedan na drugi, pa ista reč dobija značenje iz konteksta.

Eksperiment (M1, gemma4, isto pitanje „jedan grad za vikend u decembru“): na temperaturi 0 svih 5 odgovora je bilo **identično, slovo po slovo**. Na temperaturi 1 svih 5 je bilo različito, a jednom je predložen London umesto Beča.

Temperatura 0 nije lek za greške: daje **istu** grešku svaki put i krije koliko je ponašanje nestabilno. Kod hosting API-ja ni 0 nije garantovano deterministična (batching, numerika na GPU-u). Na novijim Claude modelima (npr. Haiku 5.5) temperatura se uopšte ne može menjati; ponašanje se kontroliše promptom, alatima i kodom, a pouzdanost se meri evalima sa više pokretanja.

**Kako reći:** *"The model predicts a probability distribution over the next token and samples from it; temperature controls how random that sampling is. Setting it to zero makes outputs repeatable, not correct, so I make the important parts deterministic in code and measure the rest with repeated evals."*

### Zašto srpski troši više tokena
Tokenizer ne prevodi; on seče tekst na delove iz fiksnog „rečnika“ (stotine hiljada komada), naučenog uglavnom na engleskom tekstu. Česta engleska reč je jedan token, a srpska reč koje nema u rečniku se iseče na više delova. Slova sa kvačicama i ćirilica su u UTF-8 po dva bajta, i ređe se javljaju u podacima za učenje, pa se seku još sitnije.

Eksperiment (M1, gemma4, ista rečenica o putu u Rim):

| | znakova | reči | tokena | tokena po reči | u odnosu na engleski |
|---|---|---|---|---|---|
| engleski | 165 | 31 | 35 | 1,13 | 1,00× |
| srpski, latinica | 144 | 27 | 47 | 1,74 | 1,34× |
| srpski, ćirilica | 144 | 27 | 56 | 2,07 | 1,60× |

Srpski tekst je **kraći** u znakovima i rečima, a ima **više** tokena. Ćirilica je skuplja od latinice za isti tekst. Odnos zavisi od tokenizera: gemma ima veliki višejezični rečnik, drugi modeli mogu dati drugačije brojke, pa se meri na modelu koji se koristi.

Posledice za klijenta sa korisnicima na srpskom: veća cena (ulaz i izlaz), kontekst se brže puni, sporiji odgovori (izlaz se generiše token po token), često i slabiji kvalitet na jezicima kojih je manje u podacima za učenje, i slabiji embeddings za pretragu (M5).

**Kako reći:** *"Tokenizers are trained mostly on English, so other languages split into more tokens. I measured it on our model: the same sentence in Serbian took 1.3x the tokens in Latin script and 1.6x in Cyrillic. That affects cost, latency, how fast the context fills up and often quality, so for a non-English client I measure on their real texts before quoting a price."*

### Stop reasons
Svaki odgovor modela ima `stop_reason`: zašto je model prestao da piše. Agent petlja na osnovu njega odlučuje šta dalje (`server/agent/agent.ts`).

| vrednost | značenje | naša petlja |
|---|---|---|
| `end_turn` | model je sam završio odgovor (sa alatima ili bez njih) | `return`, odgovor je gotov |
| `tool_use` | model traži alat | izvrši alate, vrati rezultate, nova runda |
| `max_tokens` | odgovor je presečen na granici koju **mi** zadajemo za jedan odgovor (Ollama 1.024, Claude 16.000) | greška |
| `stop_sequence` | model je napisao niz koji smo zadali kao znak za kraj | ne koristimo |
| `refusal` | Claude odbija iz bezbednosnih razloga | greška u `provider.ts` |

**Česta zabuna:** `max_tokens` **nije** context window. To je granica za dužinu jednog odgovora; kontekst može biti skoro prazan. Zato compact ili veći kontekst ne pomažu.

Zašto greška, a ne presečen odgovor: presečen tekst izgleda kao ceo odgovor, a presečen poziv alata ima nevažeći ulaz (`{"city": "Ro`), pa bi alat radio sa pogrešnim podacima. Bolje glasno pući nego tiho pogrešiti. Umesto greške: povećati `max_tokens`, nastaviti odgovor (presečen tekst se vrati modelu da nastavi), tražiti kraći odgovor promptom, ili prikazati delimičan tekst uz upozorenje (samo za tekst, nikad za poziv alata).

**Dve granice, dve popravke (napamet):**

| šta je udarilo u granicu | granica        | ko je određuje | popravka                                                                                                        |
| ------------------------ | -------------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| jedan odgovor            | `max_tokens`   | mi, u zahtevu  | veći `max_tokens`, ili kraći odgovor (pravilo u system promptu, zadatak podeljen na korake)                     |
| ceo razgovor             | context window | model, fiksno  | manje slati (sažmi stare poruke, skrati rezultate alata) ili model sa većim prozorom. Prozor se **ne povećava** |

**Moja zamka (ponovljena 22. 12. 2026):** kad pitanje pomene „previše tokena“, automatski kažem „context window“. Prvo pitanje: *da li je pukao jedan odgovor ili ceo razgovor?*

**Moj odgovor (21. 12. 2026):** `tool_use` tačno, `end_turn` skoro (mislio sam da dolazi tek posle alata), `stop_sequence` nisam znao. Za `max_tokens` sam mislio da je pun kontekst i predložio compact; to je zabuna iz tabele iznad.

**Kako reći:** *"The agent loop is driven by stop_reason: tool_use means run the tools and loop again, end_turn means the answer is done. max_tokens is the output cap I set per response, not the context window, so I treat it as an error, because a truncated tool call has broken input. The fix is a higher cap or continuing the response, not a bigger context."*

**Kako reći (kolega kaže „compact it“):** *"No. max_tokens caps the output of one response, so the conversation still fits in the context window; compacting won't help. I'd raise max_tokens, or ask for a shorter answer in the system prompt, or split the task into steps. We throw on max_tokens because a truncated tool call has incomplete JSON input. Compacting is the fix only when the whole conversation hits the context window, which is fixed by the model and can't be raised."*

### Streaming i time-to-first-token
**Streaming:** server šalje svaki deo odgovora čim nastane, umesto da čeka ceo odgovor. Model ne radi brže i server ne radi ništa paralelno (alati se pokreću tek posle poziva modela); menja se samo kada korisnik vidi tekst.

**Dve latencije:** *actual (total) latency* je stvarno vreme do celog odgovora, *perceived latency* je koliko korisniku deluje da traje. Streaming popravlja samo perceived.

**TTFT (time-to-first-token):** vreme od trenutka kad korisnik pošalje poruku do pojave prvog tokena na ekranu. Meri se odvojeno jer pokazuje perceived latency: streaming ne menja ukupno vreme, pa je TTFT broj koji pokazuje da li je pomogao.

U praksi: TTFT je loš i kad je ukupno vreme dobro ako agent prvo poziva alate bez teksta (zato UI prikazuje status alata). Dug prompt kvari TTFT jer model prvo mora da obradi ceo ulaz (kod nas ~3.500 tokena); prompt caching (M7) skraćuje baš to.

**Moj odgovor (21. 12. 2026):** do definicija sam došao uz više hintova. Prvo sam rekao da u toku streaminga „radimo u pozadini i zovemo alate“ (pogrešno), pa „streaming is calling a model“ (pogrešno), pa „TTFT is time until first token“ (ponavlja ime), pa „merenje počinje odmah“ (ne imenuje događaj). **Lekcija:** definicija mora da kaže od kog do kog događaja, imenovano.

**NDJSON, SSE ili WebSockets.** WebSocket je trajna dvosmerna veza; SSE je HTTP odgovor kroz koji samo server šalje događaje (`EventSource`, sam se ponovo poveže, ali samo GET); NDJSON preko `fetch`-a je običan POST čiji se odgovor čita red po red (to radimo mi). Tokom odgovora LLM-a podaci idu samo od servera ka browseru, pa je WebSocket više nego što treba, a „više“ košta: server drži svaku vezu otvorenu, pri deployu sve veze puknu i svaki klijent mora ponovo da se poveže, a proxy i load balanceri moraju da ih podrže. Običan HTTP radi sa svim postojećim alatima (auth, logovi, load balanceri). Mi smo uzeli NDJSON umesto SSE jer šaljemo POST sa istorijom razgovora, a `EventSource` radi samo sa GET.

**Kako reći (transport):** *"During an LLM answer data only flows from server to browser, so I use a streamed HTTP response, SSE or NDJSON, not WebSockets. A WebSocket means the server holds every connection open, they all drop on deploy and every client has to reconnect; plain HTTP works with the load balancers, auth and logging the client already has."*

**Kako reći:** *"Streaming means the server sends each part of the answer as soon as it's generated. It doesn't make the model faster; it cuts perceived latency. That's why I track time-to-first-token, from when the user sends the message until the first token appears, separately from total latency."*

### Context window, context rot i lost in the middle
**Context window** je granica koliko tokena staje u **jedan poziv**: ulaz (system prompt, opisi alata, cela istorija, rezultati alata) plus izlaz. Model nema pamćenje između poziva; sve što „zna“ o razgovoru je ono što mu ponovo pošaljemo.

**Context rot:** kvalitet opada kako kontekst raste, i pre nego što se napuni. Pažnja se deli na više tokena, a više je nebitnog teksta koji odvlači. Veći prozor ne znači da treba sve staviti u njega.

**Lost in the middle:** model najbolje koristi početak i kraj konteksta, a najlakše propusti ono u sredini. Noviji modeli su bolji nego ranije, ali efekat nije nestao, naročito kod malih lokalnih modela.

U našem agentu: pravila su u system promptu na početku, a novo pitanje je na kraju. U dugom razgovoru pravila odu daleko od kraja, a rezultati alata od pre deset poruka završe u sredini. Lekovi: kraći kontekst (sažimanje istorije, M2), skraćivanje velikih rezultata alata (M3), dohvatanje samo relevantnog umesto „sve u prompt“ (RAG, M5) i pod-agenti sa čistim kontekstom (eksperti u `team.ts` dobijaju samo svoj zadatak).

**Pitanje:** *"The conversation gets long and the model starts ignoring its rules. What do you do?"*

**Kako reći:** *"A bigger context window doesn't mean you should fill it: quality drops as context grows, and the middle gets the least attention. I keep the context small and relevant: summarize old turns, trim large tool results, retrieve only what's needed, and give sub-agents a clean context for their task."*

### Extended thinking
**Definicija (jedna rečenica):** *Extended thinking is when the model first generates reasoning tokens, its own step-by-step notes, and only then writes the answer.* Nije poseban mehanizam: model i dalje samo generiše sledeći token, ali svaki token odgovora vidi zapisane međukorake, kao računanje na papiru umesto napamet.

Kod Claudea je danas uglavnom **adaptive** (model sam bira koliko da razmišlja), dubina se podešava preko `effort` (`low` … `max`). Tekst razmišljanja je podrazumevano sakriven (prazan blok, ili sažetak uz `display: "summarized"`), **ali se plaća**.

| | sa thinkingom |
|---|---|
| kvalitet | bolji kad ima više koraka i odluka |
| cena | raste: tokeni razmišljanja su izlazni, najskuplji (Haiku 5.5: izlaz $0.50 vs ulaz $0.10 po milionu) |
| latencija | raste ukupno vreme i **TTFT vidljivog odgovora** |

**TTFT zamka:** prvi token sa servera stiže rano (thinking), ali ako je sakriven, korisnik gleda prazan ekran. Meri se *time to first visible token*. UX popravka: status „Thinking…“ ili sažetak razmišljanja.

**Kad da, kad ne (travel-ai):**
- Da: *"Should I go to Rome or Paris for 5 days in May with a budget of 400 euros?"*: više alata za oba grada, poređenje sa uslovima, pa izbor.
- Ne: *"Weather in Paris now?"*: jedan alat, nema odluke; thinking samo dodaje cenu i čekanje.
- Nikad za računanje datuma: to radi kod (`startDay` u `get_trip_weather`), tačno i besplatno.

**Kako proveravam:** isti eval dva puta, sa thinkingom i bez njega, pa poredim tri brojke: **pass rate** (kvalitet), **latenciju** i **usage** (tokeni, cena). Thinking ostaje samo ako rast pass rate-a opravdava cenu i čekanje.

**Moje zamke (22. 12. 2026):** definicija kružna („prostor gde model radi extended thinking“); primer sa datumima (kosi se sa pravilom da kod računa); „proveriću evalsima“ bez brojki; previdim uslov „hidden“ u pitanju.

**Kako reći:** *"Extended thinking means the model generates reasoning tokens before the answer. It helps on multi-step decisions, like comparing two cities against a budget, but those tokens are billed as output and delay the first visible token. So I'd enable it per route, not globally: on for planning questions, off for simple lookups, and I'd decide by running the same eval with and without it and comparing pass rate, latency and cost."*

### Izbor modela: mali ili veliki
Tri ose: **kvalitet, cena, brzina**. Veći model je obično bolji, ali skuplji i sporiji (primer sa AWS-a: na istom zahtevu 2,4 puta sporiji i oko 10 puta skuplji). Pravilo: **kreni od najmanjeg modela koji prolazi eval**, ne obrnuto; veliki model je lako izabrati, a teško opravdati klijentu.

- Mali: *"Weather in Paris now?"*: jedan alat, nema odluke.
- Veliki (možda): *"Should I go to Rome or Paris for 5 days in May with 400 euros?"*: više alata i izbor između opcija.
- **Routing** (M7): ne mora jedan model za sve; laka pitanja malom, teška velikom.

**Kako proveravam:** isti eval na oba modela, pa poredim pass rate, latenciju i cenu.

**Brojka iz projekta:** gemma4 lokalno 35/36 (97%), Claude Haiku 5.5 33/36 (92%) na istom evalu. Mali lokalni model je bio bolji, zato se meri, a ne pretpostavlja.

**Moje zamke (22. 12. 2026):** „large model for complex computations“ (računa kod, ne model); „smaller when something specific“ bez primera; bez provere dok me nisi pitao.

**Kako reći:** *"I start with the smallest model that passes my eval, because it's cheaper and faster. A simple lookup like 'Weather in Paris now?' needs one tool and no decision, so a small model is enough. A question like 'Should I go to Rome or Paris for 5 days in May with 400 euros?' needs several tools and a decision between options, so it may need a larger model. I don't have to pick one model for everything: I can route easy questions to the small model and hard ones to the large one. To check, I run the same eval on both models and compare pass rate, latency and cost. On our eval, local gemma4 scored 35 out of 36 and Claude Haiku 5.5 scored 33 out of 36, so the small local model was actually better there. That's why I measure instead of assuming."*

### Izbor modela: lokalni ili API (i Bedrock između)
Klijent kaže: *"We can't send customer data outside our company."*

| opcija | podaci | kvalitet | brzina | cena |
|---|---|---|---|---|
| Anthropic API direktno | izlaze do Anthropica | najbolji | brz (njihovi GPU-ovi) | po tokenu |
| **Claude preko Amazon Bedrocka** (Google: Vertex AI) | ostaju u **klijentovom** cloud nalogu i regionu | isti modeli | brz | po tokenu, preko AWS-a |
| lokalni model (on-premise) | ne izlaze sa njihovih servera | slabiji | zavisi od hardvera (kod mene gemma4 na 4 GB VRAM, ~9 s po eval pokretanju) | nema cene po tokenu, ali GPU, struja i održavanje; isplati se tek kod velikog obima |

**Bedrock:** AWS-ova usluga preko koje firma koristi Claude iz **svog** AWS naloga. Važe njihova AWS pravila, logovi i ugovor sa AWS-om, koji velike firme već imaju. Zato ga banke i bolnice traže. Vežba u M9.

**Prvi korak kao FDE:** pitati šta tačno znači „outside our company“ (ne smeju van firme, van svog clouda, van zemlje?). Odgovor bira red u tabeli.

**Moje zamke (22. 12. 2026):** nisam znao za Bedrock (pomislio sam na MCP, koji nema veze sa tim gde model radi); „cost is much smaller“ za lokalni bez fiksnih troškova; „don't lose data“ umesto „don't lose quality and speed“.

**Kako reći:** *"Before going local, I'd ask what 'outside our company' means. If their data can stay in their own cloud account, I'd use Claude through Amazon Bedrock, so they keep the data private and don't lose model quality and speed. A local model is the last option, when no data can leave their own servers: it's weaker and slower, and there's no per-token price, but they pay for GPUs and the people who run them. Either way, I'd run our eval on the chosen model before promising anything."*

## Prompt i context engineering (M2)

### Definicije u jednoj rečenici
- **System prompt:** uputstvo koje model dobija pre razgovora: uloga, pravila, alati i format odgovora.
- **XML tagovi u promptu:** oznake (`<rules>`, `<format>`) koje odvajaju delove prompta, pa model zna šta je pravilo, a šta podatak.
- **Verzionisan prompt:** prompt u fajlu sa brojem verzije i hashom sadržaja. Eval ispisuje koja verzija je testirana. Kod nas `server/prompts/*.md`.
- **Hash vs verzija:** verziju menja čovek kad promeni značenje. Hash se menja sam na svaku promenu bajta, pa hvata i izmenu koju niko nije upisao.
- **Dokaz refaktora:** kad premeštaš prompt bez promene značenja, uporedi izlaz pre i posle bajt po bajt. Ako je identičan, eval ne mora ponovo.
- **Overfitting na eval set:** prompt doteran da prođe baš eval pitanja, a ne slična pitanja korisnika. Zato je primer u promptu „on Friday“, a eval pita za subotu.
- **Structured output:** odgovor u obliku koji kod može da pročita (JSON po šemi), a ne slobodan tekst.
- **Context engineering:** odluka šta ulazi u kontekst u svakom koraku (istorija, rezultati alata, sažetak) i šta se izbacuje.
- **Sažimanje istorije:** kad razgovor pređe prag, stare poruke se zamene kratkim sažetkom, a poslednje poruke ostaju doslovno.
- **Kontrolni eksperiment:** isti eval bez nove funkcije, da se vidi da li je problem od nje ili od nečeg drugog.

### Few-shot prompting
**Definicija:** u promptu je 2–5 primera ulaza i željenog izlaza, pa model kopira obrazac umesto da ga pogađa iz pravila.

- **Kod nas:** `server/prompts/budget-expert.md`: *"the two of us" is 2 people, "my wife, me and our child" is 3 people, "me and two friends" is 3 people.*
- **Pomaže** za format izlaza, ton i granične slučajeve koje je teško opisati pravilom.
- **Smeta** kad model kopira površinu primera: svi primeri o Parizu, pa odgovori vuku ka Parizu; svi daju „3 people“, pa model češće kaže 3. Primeri koštaju i tokene u svakom pozivu.
- **Pravila:** primeri raznovrsni i nisu eval pitanja („on Friday“, a eval pita subotu).
- **Kako proveravam:** eval slučajevi sa vrednostima kojih nema u primerima („just me“ = 1, „me, my parents and two cousins“ = 5).
- **Nalaz (25. 12. 2026):** dva od tri naša primera daju 3. Za M3 reviziju.
- **Nalaz (27. 12. 2026):** dva eval pitanja („the two of us“, „my wife me and our kid“) su skoro kopije primera, pa bi prolazila jer je odgovor došapnut (*eval leakage*). A taj prompt koristi samo tim, koji evali ne pokreću: izmena ne bi bila izmerena. Popravka ide u M4, kad evali dobiju tim.

**Kako reći:** *"Few-shot means putting a few input and output examples in the prompt so the model copies the pattern. It helps with format and edge cases, but the model can copy the surface too: if every example says three people, it leans towards three. So I keep the examples varied, never use eval questions as examples, and test with values that aren't in the examples."*

### "How would you guarantee that an LLM returns valid JSON?"
Garantovati ne možeš, ali možeš da proveriš i da se oporaviš. Kod nas (`POST /api/itinerary`): model mora da pozove alat čija je ulazna šema baš itinerer, šema je iz Zoda (`z.toJSONSchema`, jedan izvor), odgovor se validira Zodom, pa ima jedan retry sa porukom o grešci, a onda jasna greška korisniku. Totale računa kod, ne model.

**Kako reći:** *"I can't guarantee it, so I validate and recover. I give the model a tool whose input schema is the itinerary, generated from the same Zod schema I validate with. If validation fails, I retry once with the error message, then return a clear error. Totals are computed in code. On our eval it was valid 24 out of 24 times on the first try, but it takes about 45 seconds on the local model, so latency is the next problem."*

### "The conversation gets long and the model forgets things. What do you do?"
Prvo zašto: kontekst ima granicu (Claude vrati 400, Ollama tiho odseče početak), a i pre granice model lošije koristi sredinu (*lost in the middle*), i svaki korak skuplje košta. Kod nas: procena tokena (dužina / 4), preko 1.500 se starije poruke sažmu, poslednjih 6 ostaje, sažetak se čuva u bazi i ide u system prompt. Rez je uvek pre korisnikovog pitanja, nikad između `tool_use` i `tool_result`, jer bi API vratio grešku.

**Kako reći:** *"First I'd check whether we're hitting the context limit or just losing facts in a long history. In our agent, once the history passes a token estimate, older messages are summarized and stored, and the last few stay word for word. I never cut between a tool call and its result, because the API rejects that. Then I measure: a long-conversation eval went 1 out of 10 with the first summary prompt, the control without summary was 9 out of 10, and after rewording the summary section it was 7 out of 10. So summarizing costs some accuracy, and I'd say that to the client."*

### "Why do you cut the history only before a user question?"
Svaki `tool_result` mora da ima svoj `tool_use` u prethodnoj poruci asistenta. Ako bi rez razdvojio par, `tool_use` bi otišao u sažetak, a `tool_result` bi ostao bez para, pa API odbije ceo zahtev (400). Ne „staje na pola“. Rez pre korisnikovog pitanja drži ceo krug (pitanje, tool pozivi, odgovor) na jednoj strani. Kod: `findCut` u `server/agent/history.ts`, sa unit testom.

**Moja zamka (25. 12. 2026):** „it would stop at half“ umesto „the API rejects the request“.

**Kako reći:** *"Every tool_result must follow its tool_use, so if the cut split them, the API would reject the request with a 400. Cutting right before a user question keeps each full turn on one side of the cut."*

### "Why was the summary eval 7/10, but 9/10 without a summary? What do you tell the client?"
Podatak se **nije izgubio**: sažetak je u svakom pokretanju imao 3 osobe, 4 noći i 120€ (moj nalaz iz evala). Model manje veruje činjenicama iz sažetka nego korisnikovim rečima, pa je u neuspelim pokretanjima tražio potvrdu ili sam računao 4 × 120 bez alata. Klijentu: sažimanje je trade-off, a ne besplatna optimizacija.

**Moja zamka (25. 12. 2026):** „some data is lost“ umesto „the data is there, but the model trusts it less“.

**Kako reći:** *"The facts weren't lost: the summary had them every time. The model just trusted them less than the user's own words, so it asked again or did the math itself."*

**Kako reći klijentu:** *"Summarizing keeps long chats within the model's limits and keeps the cost down, but it costs some accuracy: on our test, 7 out of 10 with a summary versus 9 out of 10 without. We measure that on every change, and we can tune when we summarize, so you choose the balance between cost and accuracy."*

### "You changed the prompt and one case got better. How do you know nothing else broke?"
Jedna izmena, pa ceo eval, više pokretanja po slučaju. Ako je deo prompta bajt po bajt isti za ostale slučajeve (kao sa sažetkom, koji postoji samo u dugim razgovorima), dovoljan je eval tog slučaja.

**Kako reći:** *"One change at a time, then the full eval with several runs per case, because one run can be luck. When I split our prompt into XML sections, the full eval stayed at 44 out of 45, same as before, so the change was safe even though it didn't help the small model."*

### Moje zamke iz M2
- „Najtačnije je najbolje“: tačno brojanje tokena je skuplje i postoji samo za Claude; procena je bila dovoljna i radi za oba modela.
- Odgovor modela je delovao odsečeno „kao da je pun kontekst“, a zapravo je eval skraćivao ispis na 200 znakova. Prvo proveri alat za merenje.

## Agenti (M4)

### Definicije u jednoj rečenici
- **Workflow:** tok je unapred zadat u kodu (korak 1, pa 2, pa 3); model popunjava korake.
- **Agent:** model sam bira sledeći korak i alat, u petlji, dok ne završi.
- **Orchestrator-workers:** koordinator deli posao ekspertima i spaja njihove odgovore (naš `team`).
- **Routing / handoff:** pitanje se prosledi pravom ekspertu, koji odgovara direktno (naš `handoff`).

### Lestvica složenosti: kod → jedan poziv → workflow → agent (M4, 28. 12. 2026; Anthropic, *Building effective agents*)
Počni od najnižeg nivoa koji radi; penji se samo kad merenje pokaže da treba.

| Nivo | Šta je | Kada | Kod nas |
|---|---|---|---|
| **0. Običan kod** | Bez modela | Odgovor je tačno izračunljiv: računanje, datumi, pravila, validacija | `estimate_budget`, `trip-dates.ts`, „saturday“ → datum, tip sobe iz broja gostiju |
| **1. Jedan poziv modela** | Augmented LLM: model + alati, pretraga, memorija | Jedan jezički zadatak: sažmi, klasifikuj, izvuci, prevedi | Sažetak dugog razgovora |
| **2. Workflow** | Više poziva, **tok određuje kod** | Koraci se znaju unapred, treba predvidljivost | Itinerer (poziv → Zod → retry), `team` |
| **3. Agent** | **Model sam bira korake** u petlji dok ne završi | Koraci se ne znaju unapred, treba fleksibilnost; vredi veće latencije i cene | Chat agent, uz `MAX_STEPS` i potvrdu rezervacije |

**Pet workflow obrazaca (nivo 2):**

| Obrazac | Šta je | Kada | Kod nas |
|---|---|---|---|
| **Prompt chaining** | Izlaz jednog poziva je ulaz sledećeg; između može provera u kodu | Fiksni koraci; brzina za tačnost | Itinerer: poziv, Zod provera, retry sa greškom |
| **Routing** | Prvi korak klasifikuje ulaz i šalje ga na specijalizovan put | Različita pitanja traže različitu obradu | `handoff`; M4 zadatak 4 („vreme sada“ → jedan alat) |
| **Parallelization** | Više poziva odjednom pa spajanje: *sectioning* (svako svoj deo) ili *voting* (isti zadatak više puta) | Nezavisni delovi ili više mišljenja | Paralelni alati (`Promise.all`); više pokretanja u evalu liči na voting |
| **Orchestrator-workers** | Centralni model sam deli posao na podzadatke i spaja odgovore | Podzadaci se ne znaju unapred | `team`: koordinator i eksperti |
| **Evaluator-optimizer** | Jedan generiše, drugi ocenjuje i vraća feedback, u petlji | Jasni kriterijumi, a feedback stvarno popravlja | Najbliže: LLM sudija u evalu (samo ocenjuje, ne vraća feedback) |

**Kako reći:** *"Our app uses several of these: prompt chaining with a validation step for the itinerary, parallel tool calls, orchestrator-workers in the team mode, and a single agent with a human checkpoint for bookings. I picked each by what the task needed, and measured the team against the single agent."*

### "When would you NOT use an agent?" (M4, 28. 12. 2026; Anthropic, *Building effective agents*)
**Počni od najjednostavnijeg; složenost dodaj tek kad merenje pokaže da treba.**

| Rešenje | Kada | Primer iz projekta |
|---|---|---|
| **Jedan poziv modela** (uz dobre podatke i primere) | Najčešće je dovoljno, pa prvo to | Itinerer: jedan poziv, JSON, Zod provera |
| **Workflow** (koraci zadati u kodu) | Zadatak je dobro definisan, treba predvidljivost | „Vreme u gradu X sada“: uvek isti alat (M4 zadatak 4) |
| **Agent** (model bira korake) | Koraci se ne znaju unapred, treba fleksibilnost | Chat: model bira vreme, budžet ili rezervaciju |

**Kada NE agent:**
- Ishod je isti svaki put: dovoljan je `if` ili fiksni koraci.
- Latencija i cena su važniji od fleksibilnosti: agent radi više koraka, pa je sporiji i skuplji.
- Greška je skupa, a ne može da se uhvati: workflow, ili agent sa potvrdom čoveka (naša rezervacija).

Isti princip je ADR-0003 na nivou tima: složenije rešenje, izmereno sporije i lošije, pa ostaje jedan agent.

**A kada ni workflow ni agent?**
- **Jedan poziv modela:** zadatak je jedan korak (sažmi, klasifikuj, izvuci podatke, prevedi). Kod nas: itinerer, sažetak dugog razgovora.
- **Bez modela, običan kod:** problem je deterministički, postoji tačan odgovor. Računanje, datumi i brojanje (`estimate_budget`, `trip-dates.ts`, „saturday“ → datum, tip sobe iz broja gostiju); pravila i provere (validacija, `if`, regex, SQL); i kad odgovor mora da bude tačan svaki put ili objašnjiv revizoru (novac, pravo, medicina).
- Pravilo: **model razume jezik, kod računa.**

**Lestvica u jednoj rečenici:** *"If code can compute the answer, I don't use a model at all. If it's one language task, one model call. A workflow when the steps are known, and an agent only when the model has to choose them, and only if the flexibility is worth the extra latency and cost."*

**Kako reći:** *"Start with the simplest thing that works: a single model call, then a fixed workflow, and an agent only when the steps can't be known in advance. Agents trade latency and cost for flexibility, so I only pay that when I need the flexibility, and I measure it."*

### "Did you ever replace an agent with something simpler?" (M4 zadatak 4, 29. 12. 2026)
**Routing** = korak koji klasifikuje ulaz i šalje ga na pravi put; ne odgovara, nego bira ko odgovara.

**Key facts:**
- „Vreme u gradu X sada“ ima uvek iste korake, a agent je trošio 2 poziva modela (izbor alata među 6, pa prepisivanje rezultata).
- Workflow: router (1 kratak poziv, samo `{intent, city}`) → kod zove `get_weather` → šablon. Broj ide direktno iz alata, model ga ne prepisuje.
- Merenje (4 pitanja × 10, gemma4): workflow **40/40**, ~2 s, 1 poziv; agent 36/40, ~5 s, 2,1 poziva. Agent je padao jer izostavi broj iz alata ili vrati prazan odgovor.
- Najveći rizik routinga je pogrešno usmerenje: **0/40** (subota, dva grada, budžet, „And in Madrid?“ su otišli agentu).
- Skrivena cena: pitanje koje router pošalje agentu plaća jedan poziv viška. Zato prvo besplatan filter u kodu (reč „weather“, „cold“, „vreme“…), pa tek onda router. Sve sumnjivo i greška alata idu agentu.
- Medijana, ne prosek: prvo pokretanje 47 s (Ollama učitava model) bi pokvarilo prosek.
- Šta ne znamo: koliko često se ovo pita. Kod klijenta prvo logovi, pa odluka ([ADR-0004](decisions/0004-weather-now-workflow.md)).

**Kako reći:** *"One question type always took the same steps, so I replaced the agent there with a workflow: a short router call picks the path, code calls the weather tool, and a template writes the answer. I measured both on the same questions: the workflow was right 40 of 40 times against the agent's 36, in about 2 seconds instead of 5, with one model call instead of two, and the router never sent a wrong question to it. The trade-off is a plainer answer and a small extra call when a weather question goes on to the agent, so a free keyword check in code runs before the router."*

### "Single agent or multi-agent? How did you decide?" (M4, 27. 12. 2026)
**Key facts:**
- Isti eval (17 slučajeva × 3), isti kod, gemma4: jedan agent **49/51**, tim **46/51**.
- Tim je **1,7×** sporiji (34,9 s naspram 20,6 s po pokretanju) i troši **2,4×** više ulaznih tokena.
- Tim zna samo ono što pokrivaju eksperti: „local food, Lisbon“ 0/3 (jedan agent 3/3).
- Svako prepričavanje je mesto gde se podatak gubi: Madrid (5 ljudi) 7/10 dok je koordinator brojao, sve greške „3 people“ od koordinatora; 10/10 kad prepisuje korisnikove reči.
- Gde tim pobeđuje: dug razgovor 3/3 naspram 1/3, jer ekspert za budžet ima samo `estimate_budget` pa ne može da preskoči alat. Uža uloga = predvidljivije ponašanje.
- Odluka: jedan agent ostaje podrazumevan ([ADR-0003](decisions/0003-single-agent-over-team.md)).

**Kako reći:** *"I didn't pick the multi-agent design because it sounds advanced; I measured both on the same eval. The single agent passed 49 of 51, the team 46, and the team was 1.7 times slower with 2.4 times more input tokens. Two lessons: every hand-off is a place where data gets lost, the coordinator miscounted travelers until I had it pass the user's own words; and a team only knows what its experts cover, so it couldn't answer a simple food question. The team did win on one case, because a narrow expert can't skip the tool. So I kept the single agent and took that idea back instead."*

### Few-shot i eval leakage: šta se stvarno desilo (M4, 27. 12. 2026)
- Sumnja: primeri sa „3 people“ guraju model ka 3. Izmena primera (2, 3, 4, 6 ljudi, bez eval fraza) uklonila je leakage, a Prag i Atina su i dalje 3/3, znači nisu prolazili samo zbog došaptavanja.
- Ali Madrid je i dalje padao, i ispis pitanja koordinatora je pokazao da greši **koordinator**, ne ekspert sa primerima. Jedan agent bez ijednog primera: 10/10.
- **Pouka:** pre popravke nađi *gde* nastaje greška (ispiši međukorake), inače popravljaš pogrešno mesto. I 3 pokretanja lažu: Madrid 1/3 pa 7/10 na istom kodu.

### Human-in-the-loop: definicije u jednoj rečenici (M4, 28. 12. 2026)
- **Human-in-the-loop:** agent predlaže akciju sa posledicama, čovek je odobri, tek onda se izvrši.
- **Enforced in code, not in the prompt:** petlja ne poziva alat dok ne stigne odobrenje; prompt može da se ignoriše, kod ne može.
- **Idempotentnost:** ista operacija ponovljena više puta ima isti efekat kao jednom (dupli klik = jedna rezervacija).
- **Transakcija:** više upisa koji uspeju svi ili nijedan (status, rezervacija i rezultat alata u istoriji).
- **DTO / API contract:** oblik podataka koji ide preko mreže, definisan na jednom mestu (`shared/api.ts`) i uvezen sa obe strane.

### "Your agent can take actions with consequences. How do you keep it from doing the wrong thing?" (M4, 28. 12. 2026)
**Key facts:**
- Alat (kod) `create_booking_request` je naš, ne MCP, jer upisuje u našu bazu. Model ga vidi kao svaki drugi alat.
- **Pauza u petlji:** kad model traži taj alat, `runAgent` ga ne izvršava; pošalje `confirm` događaj i završi zahtev. Poziv čeka u tabeli `pending_actions`. HTTP veza se ne drži otvorenom dok korisnik razmišlja.
- **Provera pre pitanja:** kod proveri ulaz (datum postoji, nije u prošlosti) i dopuni ga (datum odlaska, ukupna cena, tip sobe). Neispravan ulaz ide modelu kao greška, korisnik ga nikad ne vidi.
- **Klik:** ruta prima samo id poziva i da/ne. U jednoj transakciji: status menja samo ako je još `pending`, upiše rezervaciju **iz sačuvanog pregleda, ne iz browsera**, doda rezultat alata u istoriju. Drugi klik → 409, bez druge rezervacije.
- **Nova poruka umesto klika** = „not confirmed“ (API traži rezultat za svaki poziv alata). UI to sprečava, server svejedno obradi.
- **Eval:** model mora da prepozna nameru (Rim) i ne sme da tvrdi „booked“; bez datuma mora da pita (Beč).
- **Nalaz:** alat je tražio `YYYY-MM-DD`, model je u pola pokretanja pitao korisnika za datum → alat prima „saturday“, kod računa datum: **5/10 → 9/10**; tip sobe iz broja gostiju u kodu: **10/10**.

**Kako reći:** *"I added a booking action with a human in the loop. The model proposes the booking, code validates it, the user approves it, and the database guarantees it runs once. The check is in the agent loop, not in the prompt: the loop never executes that tool until the confirm endpoint is called. That endpoint only takes the tool call id and yes or no; the booking data comes from what we stored and showed the user, so the client can't change it. One transaction flips the status only if it's still pending, so a double click gets a 409 instead of a second booking. And the eval caught a design mistake of mine: I asked the model for an exact date, and half the time it asked the user instead. Letting it pass the day name and resolving the date in code took it from 5 in 10 to 10 in 10."*

**Zamke:**
- „Rekao sam modelu u promptu da pita za potvrdu“ nije human-in-the-loop: model može da preskoči. Kontrola mora u kodu.
- Ne čuvaj podatke za izvršenje u browseru: klijent šalje samo odluku.
- Zaštita od duplog klika u UI-ju (disabled dugme) nije dovoljna: dva taba ili direktan API poziv. Garancija je u bazi (`WHERE status = 'pending'`).

### "The model returned an empty answer. What do you do?" (M4, 28. 12. 2026)
- Nalaz iz ručne probe: posle potvrde rezervacije gemma4 je vratio 1 token i prazan sadržaj; UI je prikazao prazan oblačić, a prazna poruka je sačuvana u istoriji (Claude API takvu istoriju odbija).
- Ispravka u petlji: prazan odgovor (bez teksta i bez alata) se traži još jednom; drugi prazan → jasna greška korisniku, ništa se ne čuva. Oba poziva se računaju u cenu.
- **Kako reći:** *"I treat model output like any external input: validate it before I use or store it. An empty answer is never valid, so the loop asks once more, and if it's empty again the user gets a clear error instead of a blank message, and nothing broken goes into the history."*

### "Why types shared between client and server?" (M4, 28. 12. 2026)
- Pre: `BookingPreview` i događaji toka postojali su dva puta, na serveru i na frontendu; preimenovano polje bi puklo tek u browseru.
- Posle: `shared/api.ts`, samo tipovi (bez serverskog koda u browseru). Proba: preimenovan `checkOut` → `tsc` prijavio greške i na serveru i u `BookingCard.tsx`.
- Unutrašnji tipovi ostaju pored koda koji ih koristi; nema jednog fajla sa 50 nepovezanih interfejsa.
- Umesto TS `enum`: union tip ili `as const` niz (`ROOM_TYPES`) iz kog nastaju i tip i Zod šema. Projekat ima `erasableSyntaxOnly`, pa `enum` ne bi ni prošao.
- **Kako reći:** *"Types disappear at runtime, so I use them for the compiler and Zod for the boundary. The wire shapes live in one shared module both sides import, so contract drift breaks the build instead of the page."*

## JavaScript sitnice koje se pitaju

### AbortController
**Definicija:** objekat kojim kod otkazuje započet asinhroni posao, npr. `fetch`. Kontroler otkazuje, a njegov `signal` sluša.

- Jedan kontroler se otkazuje samo jednom, pa svaki zahtev dobija nov.
- Kod nas (`ItineraryPage.tsx`): ref drži poslednji kontroler, da novi submit ili napuštanje stranice otkažu stari. Svaki zahtev proverava **svoj** lokalni `controller.signal.aborted`, ne `ref.current`, jer bi stari zahtev gledao novi kontroler i prepisao novi plan starim.
- Otkazan `fetch` ne zaustavlja server: on i dalje generiše (otvoreno za M7).

**Kako reći:** *"Each request gets its own AbortController. A ref keeps the latest one so a new submit or leaving the page can cancel it, but each request checks its own signal, so a cancelled request never overwrites newer state."*


### `% 7 || 7`
`(dan - danas + 7) % 7` daje 0–6. Kad je rezultat 0 (danas je baš taj dan), `0` je *falsy*, pa `|| 7` vraća 7, što znači sledeću nedelju.
