# Beleške za intervju

Objašnjenja iz rada na travel-ai i pitanja koja mogu da dođu na FDE intervjuu. Objašnjenje je na srpskom, a „Kako reći“ na engleskom, jer je intervju na engleskom. Svaka tema ima primer iz ovog projekta: intervjueri traže baš to.

---

## Uzorni odgovori

### "How does your agent work, and how do you know it works?" (M0)
Odgovor ima dva dela: **kako radi** (tok) i **kako znaš** (merenje). Lako se preskoči prvi deo. Ne tvrdi "radi dobro" uopšteno: reci na čemu je izmereno.

> *"A user question goes to the model together with tool descriptions. The model picks a tool, my loop runs it over MCP (weather or budget), sends the result back, and repeats until the model answers. Anything deterministic, like dates or sums, is done in code, because small models get it wrong.*
>
> *I know it works from two layers of tests. Unit tests check that code, in milliseconds. Evals check the model's behavior on 12 scenarios, each run several times, with code checks and an LLM judge.*
>
> *Example: when I switched from a local model to Claude Haiku, the off-topic case went from 3/3 to 0/3, because Haiku gave a recipe. The scope rule had never been in the prompt; the small model just happened to decline. I added the rule and got 5/5 on both models."*

---

## Evals

### Eval-driven development
Izmeri, promeni **jednu** stvar, izmeri ponovo. Bez merenja ne znaš da li si nešto popravio ili samo promenio.

**Iz projekta:** „Saturday to Tuesday" je padao 0/3. Prebacili smo računanje datuma u kod, pa je bilo 3/3.

**Kako reći:** *"I treat agent bugs like regressions: first a failing eval case, then one change, then re-run. Otherwise you can't tell a fix from noise."*

### Zašto se isto pitanje pokreće više puta
Model ne odgovara isto svaki put. Jedno prolazno pokretanje ništa ne dokazuje. 3/3, 2/5 i 0/3 su različite priče.

**Kako reći:** *"LLM output is non-deterministic, so a single pass means little. I run each case several times and look at the pass rate."*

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

### Unit test vs eval
Kod koji računa (datumi, budžet) je deterministički: unit test, milisekunde, bez LLM-a. Eval proverava ponašanje modela: sporo, više pokretanja, ponekad sudija. Za testiranje funkcija „danas" se prosleđuje kao parametar, da test ne zavisi od dana kad se pokreće.

**Pitanje:** *"How do you test an agent?"* U slojevima: unit testovi za alate, evals za ponašanje agenta, pa ručna provera u aplikaciji.

---

## Dizajn alata

### Računanje ide u kod, ne u model
Mali modeli ne umeju pouzdano da računaju (datumi, sabiranje). Model treba da radi ono što radi dobro: da prepiše reči iz pitanja („saturday", „5"). Alat izračuna. Isto važi za `estimate_budget`: model daje cene, kod sabira.

**Kako reći:** *"Let the model extract, let the code compute. Anything deterministic goes into the tool."*

### Opisi alata i poruke o greškama pišu se za model
Opis kaže kada se alat koristi i šta ne može. Poruka o grešci kaže modelu šta da uradi umesto toga. Primer: „The trip length is unknown. Ask the user how many days…". Alat ne može da pita korisnika, ali ovako kaže modelu da pita.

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
Ollama za isti prompt prijavljuje nekoliko stotina ulaznih tokena, a Claude oko 3.600. Ollama verovatno broji samo deo prompta koji nije bio u njenom kešu. Takođe, svaki model ima svoj tokenizer, pa se ni broj tokena za isti tekst ne poklapa. Za procenu cene meri na modelu koji ćeš plaćati.

**Kako reći:** *"I estimate cost from the provider's own usage numbers on real traffic, not from token counts of a different model."*

### Kako se računa cena poziva
Odgovor vraća `usage.input_tokens` i `usage.output_tokens`; cena po milionu tokena je poznata unapred. Cena = `ulaz / 1e6 × ulazna cena + izlaz / 1e6 × izlazna cena`. Agent pravi više poziva po pitanju (model → alat → model), pa se sabira po pozivu. Izlazni tokeni su obično 5× skuplji od ulaznih.

**Pitanje:** *"How would you estimate what this costs in production?"* Izmeri tokene po razgovoru na evalima, pomnoži cenom, pa očekivanim brojem razgovora dnevno.

### Kako uporediti framework i sopstveno rešenje
Ne održavaju se dve verzije paralelno, jer se svaka izmena onda radi dvaput. Napravi se druga verzija **samo dela koji se poredi** (petlje), sa istim alatima i **istim evalima**. Uporede se pass rate, brzina i količina koda, rezultat ide u ADR, a eksperiment se zamrzne. (U planu: M10, LangGraph u Pythonu.)

**Kako reći:** *"I don't pick frameworks by opinion. I ran the same eval suite against both and wrote down the numbers in an ADR."*

---

## JavaScript sitnice koje se pitaju

### `% 7 || 7`
`(dan - danas + 7) % 7` daje 0–6. Kad je rezultat 0 (danas je baš taj dan), `0` je *falsy*, pa `|| 7` vraća 7, što znači sledeću nedelju.
