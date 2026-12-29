# Agenti (M4)

[← Beleške za intervju](README.md)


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
- Šta ne znamo: koliko često se ovo pita. Kod klijenta prvo logovi, pa odluka ([ADR-0004](../decisions/0004-weather-now-workflow.md)).

**Kako reći:** *"One question type always took the same steps, so I replaced the agent there with a workflow: a short router call picks the path, code calls the weather tool, and a template writes the answer. I measured both on the same questions: the workflow was right 40 of 40 times against the agent's 36, in about 2 seconds instead of 5, with one model call instead of two, and the router never sent a wrong question to it. The trade-off is a plainer answer and a small extra call when a weather question goes on to the agent, so a free keyword check in code runs before the router."*

### "Single agent or multi-agent? How did you decide?" (M4, 27. 12. 2026)
**Key facts:**
- Isti eval (17 slučajeva × 3), isti kod, gemma4: jedan agent **49/51**, tim **46/51**.
- Tim je **1,7×** sporiji (34,9 s naspram 20,6 s po pokretanju) i troši **2,4×** više ulaznih tokena.
- Tim zna samo ono što pokrivaju eksperti: „local food, Lisbon“ 0/3 (jedan agent 3/3).
- Svako prepričavanje je mesto gde se podatak gubi: Madrid (5 ljudi) 7/10 dok je koordinator brojao, sve greške „3 people“ od koordinatora; 10/10 kad prepisuje korisnikove reči.
- Gde tim pobeđuje: dug razgovor 3/3 naspram 1/3, jer ekspert za budžet ima samo `estimate_budget` pa ne može da preskoči alat. Uža uloga = predvidljivije ponašanje.
- Odluka: jedan agent ostaje podrazumevan ([ADR-0003](../decisions/0003-single-agent-over-team.md)).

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
