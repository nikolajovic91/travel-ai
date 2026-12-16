/**
 * Test questions for the agent. Each case describes WHAT we expect,
 * and run-evals.ts knows HOW to verify it.
 */
export interface EvalCase {
  /** Short name visible in the report. */
  name: string;
  /** Question sent to the agent, as if the user typed it. */
  question: string;
  expect: {
    /**
     * Tool the agent must call. If multiple tools are acceptable,
     * provide a list: calling any of them is sufficient.
     */
    tool?: string | string[];
    /**
     * Arguments that the call must have. For text, case-insensitive
     * matching is sufficient.
     */
    input?: Record<string, string | number>;
    /** Agent must not call any tool. */
    noTools?: boolean;
    /**
     * Criterion for LLM judge, for things code cannot verify.
     * Write it as a positive statement about the response, without "not", e.g.
     * "Assistant refuses to give a recipe." Negations confuse the judge.
     */
    judge?: string;
  };
}

/**
 * Date of the next day of the week (0 = Sunday, 6 = Saturday), in the form
 * YYYY-MM-DD. Tests must not depend on which day they are run.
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
  // --- Weather right now ---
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

  // --- Next days and distant months: two tools are equally good ---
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

  // --- Budget: numbers from the question must reach the tool ---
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

  // --- Hard cases: small traps for the model ---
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

  // --- Opposite case: when agent MUST NOT act ---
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
