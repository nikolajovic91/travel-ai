# Beleške za intervju

Objašnjenja iz rada na travel-ai i pitanja koja mogu da dođu na FDE intervjuu. Objašnjenje je na srpskom, a „Kako reći“ na engleskom, jer je intervju na engleskom. Svaka tema ima primer iz ovog projekta: intervjueri traže baš to.


## Teme

- [Uzorni odgovori](model-answers.md)
- [Kako rade LLM-ovi (M1)](llm-basics.md)
- [Prompt i context engineering (M2)](prompts.md)
- [Dizajn alata i MCP (M3)](tools-mcp.md)
- [Arhitektura](architecture.md)
- [Agenti (M4)](agents.md)
- [Evals (M0–M6)](evals.md)
- [JavaScript sitnice](javascript.md)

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

## Šta me ističe na intervjuu (opšti obrazac)

Ovo važi za skoro svako tehničko pitanje, ne samo za kontekst. Dobar odgovor ima ovaj redosled:

1. **Mehanizam, pa simptom.** Prvo zašto se dešava (jedna rečenica), tek onda kako se zove. Imenovanje pojma bez uzroka zvuči kao naučeno napamet.
2. **Više mera, poređanih.** Ne jedno rešenje, nego 3–4, i koje bih prvo probao i zašto (najjeftinije i najjednostavnije prvo).
3. **Kako proveravam.** Eval ili metrika, pre i posle. To je rečenica koja razlikuje FDE-a od nekoga ko samo nabraja tehnike. **Ovo mi stalno fali.**
4. **Trade-off ili cena.** Šta gubim (sažimanje gubi detalje, pod-agent ne vidi ceo razgovor) i koliko košta. Pokazuje da mislim kao neko ko isporučuje klijentu.
5. **Primer iz mog projekta.** Jedan konkretan slučaj sa brojkom („Haiku 0/3 pa 5/5“, „Ollama 1.661 pa 35 tokena“, „A u Rimu?“ kod tima). Primer se pamti duže od definicije.

Provera pre nego što završim odgovor: *da li sam rekao zašto, šta bih uradio, kako bih znao da radi i šta to košta?*
