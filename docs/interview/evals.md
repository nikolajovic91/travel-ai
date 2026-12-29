# Evals (M0–M6)

[← Beleške za intervju](README.md)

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

## Evals napredno (M6)

### "How do you find out what's actually wrong with your AI app?" (M6 error analysis, 29. 12. 2026)
**Error analysis** = pročitaš uzorak pravih odgovora, uz svaki zapišeš svojim rečima šta ne valja, beleške grupišeš u kategorije i prebrojiš; najčešća kategorija dobija popravku ili eval.

**Key facts:**
- Zašto pre novih evala: evali hvataju samo greške koje smo već zamislili; error analysis nalazi one koje nismo.
- Kategorije tek **posle** beleški, inače tražiš samo ono što očekuješ i nove greške promaknu.
- Uz svaki odgovor samo **prva** greška (ona često izazove ostale) ili „ok“; ocena je prošlo/palo, ne skala 1–5.
- Čitač mora da zna šta sistem može: bez tabele alata nisam video da je „sutra“ odgovoreno trenutnim vremenom. Kod klijenta to čita njihov stručnjak zajedno sa inženjerom.
- U produkciji: uzorak (npr. palac dole, greške alata), annotation queue u Langfuse/LangSmith/Braintrust, pa automatski evali i kalibrisan sudija; ljudi i dalje povremeno čitaju uzorak.
- Kod nas: 34 nova pitanja (srpski, sleng, greške u kucanju, van teme), jednom kroz app. **7 od 34** sa greškom (predviđanje 6). Najčešće: agent **pita umesto da uradi** sa onim što ima (3); najgora grupa kombinovana pitanja, ne budžet.
- Nisu greške: „Atlantis“ (kaže da ne zna grad) i „prošle nedelje“ (nema alat, pošteno kaže) — to je funkcija koja fali, ne greška.
- Eval za najčešću kategoriju: poređenje dva grada **1/5** (kategorija potvrđena, početno stanje pre popravke); budžet za nedelju 5/5 — jedan pad u error analysis je trag, ne dokaz.

**Kako reći:** *"I ran 34 new questions through the app and read every answer. About one in five had a problem, and the most common one was the agent asking the user instead of using what it already had. I turned that into an eval: it passed 1 time out of 5, so now I have a baseline before I fix it."*

### "Walk me through how you improve an LLM app's quality." (M6 rezime dana, 29. 12. 2026)
Moj rezime dana, doteran. Spaja error analysis i kalibraciju sudije u jednu priču.

**Kako reći:** *"Today I learned error analysis: I read real answers, write a note for each, and only then group the notes into categories and count them. Categories come after the notes, so I don't only look for errors I already expect. I ran 34 new questions through the app. About one in five had a problem, and the most common one was the agent asking the user instead of using what it already had. Then I calibrated the judge against my own verdicts: it agreed on 23 of 24 and never passed a bad answer."*

**Moje zamke:** rekao sam da kategorije posle beleški služe da „model“ ne traži samo njih (a služe meni, onome ko čita); i da se sudija složio „u svakom slučaju“ (23 od 24).

### "How do you know you can trust your LLM judge?" (M6 kalibracija sudije, 29. 12. 2026)
**Kalibracija sudije** = čovek oceni isti skup odgovora kao sudija (YES/NO), pa se meri koliko se slažu i gde greše.

**Key facts:**
- Tri broja: **slaganje**, **false pass** (sudija YES, čovek NO; opasnije, jer sakriva greške) i **false fail** (sudija NO, čovek YES; smeta, ruši dobre izmene).
- Cilj je oko 85% ili više; ispod toga se menja kriterijum (jedna izmena), pa ponovo.
- Kod nas: 24 odgovora (8 slučajeva sa sudijom × 3), **23/24 (96%)**, predviđanje 21/24. False pass 0, false fail 1: sudija sam napiše „Malaga warmer, Valencia cheaper“ pa kaže NO. Mali model ponekad ne prati sopstveno obrazloženje.
- Slaba tačka: samo 3 od 24 odgovora su bila loša, pa „0 false pass“ stoji na 3 primera. Sledeći put namerno više loših odgovora.
- Sudija proverava samo ono što piše u kriterijumu: Lisabon sa pogrešnim nazivima dana (2. januar nazvan petkom) prolazi, jer kriterijum pita samo da li će padati kiša.

**Kako reći:** *"Before trusting the judge, I rated the same 24 answers myself and compared. We agreed on 23, and the judge never passed an answer I failed. The weak spot is that only a few answers were bad, so next time I'd add more failing examples to be sure it really catches failures."*
