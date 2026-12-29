# Dizajn alata i MCP (M3)

[← Beleške za intervju](README.md)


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
