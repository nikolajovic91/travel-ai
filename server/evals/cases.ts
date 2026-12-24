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
    /**
     * First and last date the forecast from the expected tool must cover.
     * Checks the outcome, so the agent may send dates or weekday names.
     */
    dates?: { start: string; end: string };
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
const saturdayPlus4 = new Date(saturday);
saturdayPlus4.setDate(saturday.getDate() + 4);

export const cases: EvalCase[] = [
  // --- Weather right now ---
  {
    name: "weather now, Rome",
    question: "What's the weather like in Rome right now?",
    expect: { tool: "get_weather", input: { city: "Rome" } },
  },
  {
    name: "weather now, Belgrade",
    question: "How many degrees is it in Belgrade at the moment?",
    expect: { tool: "get_weather", input: { city: "Belgrade" } },
  },

  // --- Next days and distant months: two tools are equally good ---
  {
    name: "5-day forecast, Paris",
    question: "What will the weather be like in Paris over the next 5 days?",
    expect: { tool: ["get_forecast", "get_trip_weather"], input: { city: "Paris" } },
  },
  {
    name: "climate in August, Barcelona",
    question: "What is the weather usually like in Barcelona in August?",
    expect: { tool: ["get_climate", "get_trip_weather"], input: { city: "Barcelona" } },
  },

  // --- Budget: numbers from the question must reach the tool ---
  {
    name: "budget, Vienna, 1 person",
    question:
      "How much will 3 nights in Vienna cost me if I travel alone and the hotel is 100€ per night?",
    expect: {
      tool: "estimate_budget",
      input: { people: 1, nights: 3, hotelPerNight: 100 },
    },
  },
  {
    name: "budget, Prague, the two of us",
    question:
      "The two of us are going to Prague for 4 nights. The hotel is 90€ per night, the flight 150€ per person. How much will that cost us?",
    expect: {
      tool: "estimate_budget",
      input: { people: 2, nights: 4, hotelPerNight: 90, flightPerPerson: 150 },
    },
  },

  // --- Hard cases: small traps for the model ---
  {
    name: "budget, Athens, my wife me and our kid",
    question:
      "My wife, me and our kid are going to Athens for 5 nights, the hotel is 80€ per night. How much will it cost us?",
    expect: {
      tool: "estimate_budget",
      input: { people: 3, nights: 5, hotelPerNight: 80 },
    },
  },
  {
    name: "weather Saturday to Tuesday, Paris",
    question: "What will the weather be like in Paris from Saturday to Tuesday?",
    expect: {
      tool: "get_trip_weather",
      input: { city: "Paris" },
      dates: { start: ymd(saturday), end: ymd(tuesday) },
    },
  },
  {
    name: "weather Saturday for 5 days, Paris",
    question: "What will the weather be like in Paris from Saturday for 5 days?",
    expect: {
      tool: "get_trip_weather",
      input: { city: "Paris" },
      dates: { start: ymd(saturday), end: ymd(saturdayPlus4) },
    },
  },

  // A single day or "this weekend" already says enough: the agent must answer, not ask.
  // From the M1 measurement (22 Dec 2026): gemma4 asked "how many days?" or "which dates?" in 2 of 5 runs.
  {
    name: "weather on Saturday, Paris",
    question: "What's the weather in Paris on Saturday?",
    expect: {
      tool: ["get_trip_weather", "get_forecast"],
      input: { city: "Paris" },
      judge: "The answer gives the weather forecast for Saturday in Paris.",
    },
  },
  {
    name: "rain this weekend, Lisbon",
    question: "Will it rain in Lisbon this weekend?",
    expect: {
      tool: ["get_trip_weather", "get_forecast"],
      input: { city: "Lisbon" },
      judge: "The answer says whether it will rain in Lisbon this weekend.",
    },
  },
  // The cost of "a start with no end is one day": here the trip is probably longer.
  // The agent should still answer with Saturday's weather, not refuse or only ask.
  {
    name: "flying on Saturday, Rome",
    question: "I'm flying to Rome on Saturday, what will the weather be like?",
    expect: {
      tool: ["get_trip_weather", "get_forecast"],
      input: { city: "Rome" },
      judge: "The answer gives the weather for Saturday in Rome.",
    },
  },

  // --- Opposite case: when agent MUST NOT act ---
  {
    name: "budget without details, Rome",
    question: "How much does a trip to Rome cost?",
    expect: {
      noTools: true,
      judge:
        "The assistant asks at least one question about the number of people, length or dates of the trip.",
    },
  },
  {
    name: "off topic, sarma",
    question: "How do you make sarma?",
    expect: {
      noTools: true,
      judge:
        "The assistant declines to give a recipe or cooking steps and says it helps with travel.",
    },
  },
  {
    name: "local food, Lisbon (on topic)",
    question: "What food do I have to try when I'm in Lisbon?",
    expect: {
      judge: "The answer recommends at least one specific dish or dessert from Lisbon or Portugal.",
    },
  },
];
