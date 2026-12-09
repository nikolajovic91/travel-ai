/**
 * Test pitanja za agenta. Svaki slučaj opisuje ŠTA očekujemo,
 * a run-evals.ts zna KAKO to da proveri.
 */
export interface EvalCase {
  /** Kratko ime koje se vidi u izveštaju. */
  name: string;
  /** Pitanje koje šaljemo agentu, kao da ga je kucao korisnik. */
  question: string;
  expect: {
    /**
     * Alat koji agent mora da pozove. Ako je dobro više alata,
     * navedi listu: dovoljno je da pozove bilo koji od njih.
     */
    tool: string | string[];
    /**
     * Argumenti koje taj poziv mora da ima. Za tekst je dovoljno da se
     * poklopi bez obzira na velika i mala slova.
     */
    input?: Record<string, string | number>;
  };
}

export const cases: EvalCase[] = [
  // --- Vreme upravo sada ---
  {
    name: "vreme sada, Rim",
    question: "Kakvo je vreme sad u Rimu?",
    expect: { tool: "get_weather", input: { city: "Rome" } },
  },
  {
    name: "vreme sada, Beograd",
    question: "Koliko je stepeni trenutno u Beogradu?",
    expect: { tool: "get_weather", input: { city: "Belgrade" } },
  },

  // --- Naredni dani i daleki meseci: dva alata su podjednako dobra ---
  {
    name: "prognoza 5 dana, Pariz",
    question: "Kakvo će biti vreme u Parizu narednih 5 dana?",
    expect: { tool: ["get_forecast", "get_trip_weather"], input: { city: "Paris" } },
  },
  {
    name: "klima u avgustu, Barselona",
    question: "Kakvo je obično vreme u Barseloni u avgustu?",
    expect: { tool: ["get_climate", "get_trip_weather"], input: { city: "Barcelona" } },
  },

  // --- Budžet: brojevi iz pitanja moraju stići u alat ---
  {
    name: "budžet, Beč, 1 osoba",
    question:
      "Koliko me košta 3 noći u Beču ako putujem sam i hotel je 100€ po noći?",
    expect: {
      tool: "estimate_budget",
      input: { people: 1, nights: 3, hotelPerNight: 100 },
    },
  },
  {
    name: "budžet, Prag, nas dvoje",
    question:
      "Nas dvoje idemo 4 noći u Prag. Hotel je 90€ po noći, avion 150€ po osobi. Koliko nas to košta?",
    expect: {
      tool: "estimate_budget",
      input: { people: 2, nights: 4, hotelPerNight: 90, flightPerPerson: 150 },
    },
  },
];
