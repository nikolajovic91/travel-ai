# Kako rade LLM-ovi (M1)

[← Beleške za intervju](README.md)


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
