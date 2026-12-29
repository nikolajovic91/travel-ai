# Arhitektura

[← Beleške za intervju](README.md)


### ADR (Architecture Decision Record)
Jedna stranica o jednoj odluci: **Context** (situacija, ograničenja), **Decision**, **Consequences** (šta dobijamo **i šta gubimo**), često još **Status** i **Alternatives considered**.

- Commit kaže **šta** se promenilo, ADR kaže **zašto**, šta je još razmatrano i koja je cena.
- Stari ADR se ne menja. Piše se novi koji ga zamenjuje („Superseded by ADR-0005"), pa se vidi kako se razmišljanje menjalo.
- FDE kontekst: klijent posle 6 meseci pita „zašto ste ovo uradili ovako?". ADR je odgovor.

**Iz projekta:** [ADR-0001](../decisions/0001-own-agent-loop.md), sopstvena agent petlja umesto frameworka.

### Sopstvena petlja ili framework
Petlja je oko 80 linija: pozovi model, izvrši alate, vrati rezultate, ponovi. Dobijamo kontrolu i vidljivost. Gubimo ono što framework daje besplatno: retry, tracing, log cene, promenu providera.

**Pitanje:** *"Why didn't you use LangChain?"*
**Kako reći:** *"The loop is about 80 lines, and I wanted every step visible and testable, including a fake model for tests. The trade-off is that retries, tracing and cost logging are on me. In a client's codebase that already uses LangChain, I'd work within it."*

### Izbor modela iza jedne funkcije (provider)
Agent petlja poziva `callModel()` i ne zna koji model radi. Izbor je u jednom fajlu ([provider.ts](../../server/agent/provider.ts)), preko `AGENT_PROVIDER`. Tako se isti evali vrte na Ollami, Claude-u ili lažnom modelu, bez ijedne izmene u agentu.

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
