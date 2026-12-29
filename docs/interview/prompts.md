# Prompt i context engineering (M2)

[← Beleške za intervju](README.md)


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
