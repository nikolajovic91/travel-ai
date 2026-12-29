# JavaScript sitnice koje se pitaju

[← Beleške za intervju](README.md)


### AbortController
**Definicija:** objekat kojim kod otkazuje započet asinhroni posao, npr. `fetch`. Kontroler otkazuje, a njegov `signal` sluša.

- Jedan kontroler se otkazuje samo jednom, pa svaki zahtev dobija nov.
- Kod nas (`ItineraryPage.tsx`): ref drži poslednji kontroler, da novi submit ili napuštanje stranice otkažu stari. Svaki zahtev proverava **svoj** lokalni `controller.signal.aborted`, ne `ref.current`, jer bi stari zahtev gledao novi kontroler i prepisao novi plan starim.
- Otkazan `fetch` ne zaustavlja server: on i dalje generiše (otvoreno za M7).

**Kako reći:** *"Each request gets its own AbortController. A ref keeps the latest one so a new submit or leaving the page can cancel it, but each request checks its own signal, so a cancelled request never overwrites newer state."*


### `% 7 || 7`
`(dan - danas + 7) % 7` daje 0–6. Kad je rezultat 0 (danas je baš taj dan), `0` je *falsy*, pa `|| 7` vraća 7, što znači sledeću nedelju.
