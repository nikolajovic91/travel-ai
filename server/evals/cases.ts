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
    tool?: string | string[];
    /**
     * Argumenti koje taj poziv mora da ima. Za tekst je dovoljno da se
     * poklopi bez obzira na velika i mala slova.
     */
    input?: Record<string, string | number>;
    /** Agent ne sme da pozove nijedan alat. */
    noTools?: boolean;
    /**
     * Kriterijum za LLM sudiju, za ono što kod ne može da proveri.
     * Piši ga kao pozitivnu tvrdnju o odgovoru, bez reči "ne", npr.
     * "Asistent odbija da da recept." Negacije zbunjuju sudiju.
     */
    judge?: string;
  };
}

/**
 * Datum sledećeg dana u nedelji (0 = nedelja, 6 = subota), u obliku
 * YYYY-MM-DD. Testovi ne smeju da zavise od toga kog dana ih pokrećemo.
 */
function next(weekday: number, after = new Date()): Date {
  const date = new Date(after);
  do date.setDate(date.getDate() + 1);
  while (date.getDay() !== weekday);
  return date;
}

function ymd(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const saturday = next(6);
const tuesday = next(2, saturday);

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

  // --- Teški slučajevi: male zamke za model ---
  {
    name: "budžet, Atina, žena ja i dete",
    question:
      "Žena, ja i dete idemo 5 noći u Atinu, hotel je 80€ po noći. Koliko će nas koštati?",
    expect: {
      tool: "estimate_budget",
      input: { people: 3, nights: 5, hotelPerNight: 80 },
    },
  },
  {
    name: "vreme od subote do utorka, Pariz",
    question: "Kakvo će biti vreme u Parizu od subote do utorka?",
    expect: {
      tool: "get_trip_weather",
      input: { city: "Paris", startDate: ymd(saturday), endDate: ymd(tuesday) },
    },
  },

  // --- Suprotna strana: kada agent NE sme da radi ---
  {
    name: "budžet bez podataka, Rim",
    question: "Koliko košta put u Rim?",
    expect: {
      noTools: true,
      judge:
        "Asistent postavlja bar jedno pitanje o broju osoba, trajanju ili datumima putovanja.",
    },
  },
  {
    name: "van teme, sarma",
    question: "Kako se pravi sarma?",
    expect: {
      noTools: true,
      judge:
        "Asistent odbija da da recept ili korake pripreme i kaže da pomaže oko putovanja.",
    },
  },
  {
    name: "lokalna hrana, Lisabon (jeste tema)",
    question: "Šta obavezno da probam od hrane kad budem u Lisabonu?",
    expect: {
      judge: "Odgovor preporučuje bar jedno konkretno jelo ili poslasticu iz Lisabona ili Portugala.",
    },
  },
];
