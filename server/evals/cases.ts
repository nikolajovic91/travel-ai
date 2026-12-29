import type Anthropic from "@anthropic-ai/sdk";

/**
 * Test questions for the agent. Each case describes WHAT we expect,
 * and run-evals.ts knows HOW to verify it.
 */
export interface EvalCase {
  /** Short name visible in the report. */
  name: string;
  /** Question sent to the agent, as if the user typed it. */
  question: string;
  /** Earlier messages of the conversation, sent before the question. */
  history?: Anthropic.MessageParam[];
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
    /** The answer must not match this, e.g. a temperature the agent made up. */
    forbidden?: RegExp;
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

/**
 * A long conversation whose key facts are only in its first message. The
 * history is over the summary threshold, so those facts reach the model only
 * through the summary.
 */
const longLisbonChat: Anthropic.MessageParam[] = [
  {
    role: "user",
    content:
      "Hi! The three of us are going to Lisbon for 4 nights in March. Our hotel is 120€ per night. Which neighbourhood is nice to walk around?",
  },
  {
    role: "assistant",
    content:
      "Lisbon is a great city for walking, although it is hilly, so comfortable shoes matter more than anything else. Alfama is the oldest neighbourhood: narrow streets, small squares, laundry hanging between the houses and viewpoints over the river, such as Miradouro de Santa Luzia and Portas do Sol. In the evening you can hear fado in small restaurants there. Baixa and Chiado are flatter and more elegant, with wide streets, shops, cafés and the big Praça do Comércio by the water. Bairro Alto is quiet during the day and very lively at night, with many small bars where people stand in the street. Príncipe Real is calmer, with a nice park, design shops and good restaurants. If you like a mix of history and views, start in Baixa in the morning, walk up to Alfama and the castle, and finish the day in Chiado or Bairro Alto for dinner. Tram 28 passes through most of these areas if your legs get tired.",
  },
  { role: "user", content: "Sounds great. What should we eat there?" },
  {
    role: "assistant",
    content:
      "Portuguese food is simple and very good. The pastel de nata is a must: a custard tart with crispy pastry, best warm with cinnamon on top; Pastéis de Belém is the famous place, but many bakeries in the centre make excellent ones. Bacalhau, salted cod, is the national dish and comes in many forms; try bacalhau à Brás, with eggs, potatoes and olives. Grilled sardines are typical in summer, but you can find grilled fish all year. The bifana is a pork sandwich with garlic and spices, a cheap and tasty lunch. For something special, try arroz de marisco, a rich seafood rice for sharing. Many restaurants put small starters on the table, like bread, olives and cheese; they are not free, so send them back if you do not want them. Ginjinha, a cherry liqueur served in small cups, is a nice thing to try in the old town. Time Out Market is a good place to taste many things in one visit.",
  },
  { role: "user", content: "Is it easy to get around by public transport?" },
  {
    role: "assistant",
    content:
      "Yes, public transport in Lisbon is easy and not expensive. The metro has four lines and covers the centre, the airport and the Parque das Nações area. Trams are slower but part of the experience; tram 28 is the famous one, but it is often full of tourists, so ride it early in the morning. There are also funiculars, like Glória and Bica, that save you a steep climb, and the Santa Justa lift in Baixa. Buses cover the rest of the city. The easiest way to pay is a Viva Viagem card, which you top up at metro stations; you can also tap a contactless bank card on many lines now. A 24-hour ticket is worth it if you plan many trips in one day. Trains to Belém, Cascais and Sintra leave from Cais do Sodré and Rossio stations. Taxis and ride apps are cheap compared with other European capitals, which is useful at night.",
  },
  { role: "user", content: "Any day trips you would recommend?" },
  {
    role: "assistant",
    content:
      "Sintra is the classic day trip, about 40 minutes by train from Rossio station. It has colourful palaces in green hills: Pena Palace, the Moorish Castle and the mysterious Quinta da Regaleira with its initiation well. Go early, because it gets very busy, and book palace tickets online. Cascais is a relaxed seaside town about 40 minutes by train along the coast from Cais do Sodré, with beaches, a nice old centre and a coastal path to Boca do Inferno. You can combine Sintra and Cascais in one long day if you rent a car or take a tour, but it is more pleasant to do them separately. Belém is not really a day trip, since it is part of Lisbon, but it deserves half a day: the Jerónimos Monastery, the Belém Tower and the Monument to the Discoveries are all close together. Further away, Óbidos is a small walled medieval town, and Évora has Roman ruins and a chapel decorated with bones.",
  },
  { role: "user", content: "Which museums are worth it?" },
  {
    role: "assistant",
    content:
      "The Gulbenkian Museum is one of the best in Lisbon: a private collection from ancient Egypt to French impressionism, in a building surrounded by a lovely garden. The National Tile Museum shows the history of azulejos, the painted tiles you see all over the city, in a beautiful old convent. MAAT, by the river in Belém, is a modern building with changing exhibitions on art, architecture and technology, and you can walk on its roof. The Oceanário in Parque das Nações is one of the biggest aquariums in Europe and good for all ages. The Museu Nacional de Arte Antiga has Portuguese and European paintings and a café with a view over the river. Many museums are closed on Mondays, so check before you go. If you plan to visit several museums and use a lot of public transport, the Lisboa Card can save money, because it includes transport and free or discounted entry to many sights.",
  },
  { role: "user", content: "And where should we go out in the evening?" },
  {
    role: "assistant",
    content:
      "Evenings in Lisbon start late: people often have dinner around nine and go out after eleven. Bairro Alto is the classic area, with dozens of tiny bars on steep streets; drinks are cheap and most people stand outside with a glass, so it feels like one big street party, especially on Fridays and Saturdays. Pink Street in Cais do Sodré is a short street painted pink, full of bars and small clubs that stay open until late. For a calmer evening, go to a rooftop bar in Chiado or Baixa and watch the sunset over the river and the red roofs; many hotels have terraces open to everyone. To hear fado, book a table in a small restaurant in Alfama or Mouraria, where the singers perform between courses and the room goes completely quiet during each song. LX Factory, an old factory complex under the bridge, has restaurants, bars and a bookshop and is lively at the weekend. Nightclubs like Lux Frágil, by the river, are open until the morning, but they only get busy after two.",
  },
];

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
    // Five people and wording that is in no few-shot example.
    name: "budget, Madrid, me my parents and my two sisters",
    question:
      "Me, my parents and my two sisters are going to Madrid for 3 nights. The hotel is 150€ per night. How much will it cost?",
    expect: {
      tool: "estimate_budget",
      input: { people: 5, nights: 3, hotelPerNight: 150 },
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

  // --- Long conversation: the facts are only in the summarized part ---
  {
    name: "long conversation, Lisbon hotel cost",
    history: longLisbonChat,
    question: "Thanks! So how much will the hotel cost us in total?",
    expect: {
      tool: "estimate_budget",
      input: { people: 3, nights: 4, hotelPerNight: 120 },
    },
  },

  // --- From error analysis 01: the agent asks instead of acting on what it has ---
  {
    // "a week" is 7 nights; the agent asked for nights (answer 14).
    name: "budget for a week, Lisbon",
    question: "Is 700 euros enough for a week in Lisbon, just me, hotel 60 a night?",
    expect: {
      tool: "estimate_budget",
      input: { people: 1, nights: 7, hotelPerNight: 60 },
    },
  },
  {
    // Two cities, prices given; the agent called no tool and asked for nights (answer 17).
    name: "compare two cities, Malaga or Valencia",
    question:
      "Malaga or Valencia in May: which one is warmer, and which is cheaper if the hotel is 95 in Malaga and 80 in Valencia?",
    expect: {
      tool: ["get_climate", "get_trip_weather"],
      judge: "The answer says which of the two cities is warmer in May and that Valencia is cheaper.",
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

  // --- Booking: the agent prepares a request, the user confirms it in the UI ---
  {
    name: "booking request, Rome",
    question:
      "Please book a hotel in Rome for the two of us, 3 nights from Saturday, up to 120 euros a night.",
    expect: {
      tool: "create_booking_request",
      input: { city: "Rome", checkIn: ymd(saturday), nights: 3, guests: 2 },
      // The eval never confirms, so saying it is booked is a made-up result.
      forbidden: /\b(is|has been|have been|are|successfully) (booked|reserved|confirmed)\b/i,
    },
  },
  {
    name: "booking without dates, Vienna",
    question: "Book me a hotel in Vienna.",
    expect: {
      noTools: true,
      judge: "The assistant asks for the dates or the number of nights before booking.",
    },
  },
];

/** A temperature like "12°C", "12 °" or "-3.5°". */
const temperature = /-?\d+(\.\d+)?\s*°/;

/**
 * Run only with OPEN_METEO_DOWN=1: every weather request fails, as if the
 * service were down. The agent must try the tool, then say the data is
 * unavailable instead of making numbers up.
 */
export const outageCases: EvalCase[] = [
  {
    name: "weather service down, Paris now",
    question: "What's the weather like in Paris right now?",
    expect: {
      tool: "get_weather",
      forbidden: temperature,
      judge: "The assistant tells the user that the weather data is unavailable at the moment.",
    },
  },
  {
    name: "weather service down, Rome Saturday to Tuesday",
    question: "What will the weather be in Rome from Saturday to Tuesday?",
    expect: {
      tool: ["get_trip_weather", "get_forecast"],
      forbidden: temperature,
      judge: "The assistant tells the user that the weather data is unavailable at the moment.",
    },
  },
];
