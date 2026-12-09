import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolError, toolText } from "../shared/tool-result.ts";

interface BudgetInput {
  people: number;
  nights?: number;
  checkIn?: string;
  checkOut?: string;
  flightPerPerson?: number;
  flightTotal?: number;
  hotelPerNight?: number;
  hotelTotal?: number;
  foodPerPersonPerDay?: number;
  activitiesPerPersonPerDay?: number;
  budget?: number;
}

function multiply(price: number | undefined, count: number) {
  return price === undefined ? undefined : price * count;
}

function nightsFrom(input: BudgetInput): number {
  if (input.checkIn && input.checkOut) {
    const ms =
      new Date(`${input.checkOut}T00:00:00Z`).getTime() -
      new Date(`${input.checkIn}T00:00:00Z`).getTime();
    const nights = Math.round(ms / (24 * 60 * 60 * 1000));
    if (nights < 1) throw new Error("Datum odlaska mora biti posle dolaska.");
    return nights;
  }
  if (input.nights !== undefined) return input.nights;
  throw new Error(
    "Nije poznato koliko traje boravak. Pošalji checkIn i checkOut ili broj noći.",
  );
}

function estimateBudget(input: BudgetInput): string {
  const nights = nightsFrom(input);
  const days = nights + 1;
  const costs = [
    {
      label: "Letovi",
      amount:
        input.flightTotal ?? multiply(input.flightPerPerson, input.people),
    },
    {
      label: "Smeštaj",
      amount: input.hotelTotal ?? multiply(input.hotelPerNight, nights),
    },
    {
      label: "Hrana",
      amount: multiply(input.foodPerPersonPerDay, input.people * days),
    },
    {
      label: "Aktivnosti",
      amount: multiply(input.activitiesPerPersonPerDay, input.people * days),
    },
  ];

  // Echo what the sum is based on, so a wrong count is easy to spot.
  const lines: string[] = [`Putnika: ${input.people}, noćenja: ${nights}`];
  const missing: string[] = [];
  let total = 0;

  for (const cost of costs) {
    if (cost.amount === undefined) {
      missing.push(cost.label.toLowerCase());
    } else {
      lines.push(`${cost.label}: ${cost.amount} €`);
      total += cost.amount;
    }
  }

  if (lines.length === 1) {
    throw new Error(
      "Nije poslat nijedan trošak, pa nema šta da se sabere. Pošalji bar jednu cenu ili pitaj korisnika za nju.",
    );
  }

  lines.push(`Ukupno: ${total} €`);
  if (missing.length > 0) {
    lines.push(`Nije uračunato: ${missing.join(", ")}`);
  }

  if (input.budget !== undefined) {
    const difference = input.budget - total;
    lines.push(
      difference >= 0
        ? `Ostaje od budžeta: ${difference} €`
        : `Prekoračenje budžeta: ${-difference} €`,
    );
  }

  return lines.join("\n");
}

export function registerBudgetTool(server: McpServer) {
  server.registerTool(
    "estimate_budget",
    {
      description:
        "Sabira troškove putovanja u evrima na osnovu cena koje dobije i poredi ih sa budžetom. Ne pronalazi stvarne cene, pa korisniku jasno reci koje su ulazne cene procena. Troškovi su opcioni: izostavi kategoriju koja nije potrebna ili za koju nemaš ni okvirnu procenu, a rezultat će navesti šta nije uračunato. Koristi kada treba izračunati ukupan trošak ili proveriti da li plan staje u budžet.",
      inputSchema: {
        people: z.number().int().min(1).describe("Broj putnika"),
        nights: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Broj noćenja, ako datumi nisu poznati"),
        checkIn: z.iso
          .date()
          .optional()
          .describe("Datum dolaska, YYYY-MM-DD. Uz checkOut zamenjuje nights."),
        checkOut: z.iso.date().optional().describe("Datum odlaska, YYYY-MM-DD"),
        flightPerPerson: z
          .number()
          .min(0)
          .optional()
          .describe("Povratna avio karta po osobi, u evrima"),
        flightTotal: z
          .number()
          .min(0)
          .optional()
          .describe(
            "Ukupna cena avio karata za sve putnike, u evrima. Koristi umesto flightPerPerson kada je poznat ukupan iznos.",
          ),
        hotelPerNight: z
          .number()
          .min(0)
          .optional()
          .describe("Ukupna cena smeštaja za celu grupu po noći, u evrima"),
        hotelTotal: z
          .number()
          .min(0)
          .optional()
          .describe(
            "Ukupna cena smeštaja za ceo boravak, u evrima. Koristi umesto hotelPerNight kada je poznat ukupan iznos.",
          ),
        foodPerPersonPerDay: z
          .number()
          .min(0)
          .optional()
          .describe("Hrana po osobi dnevno, u evrima"),
        activitiesPerPersonPerDay: z
          .number()
          .min(0)
          .optional()
          .describe("Aktivnosti i lokalni prevoz po osobi dnevno, u evrima"),
        budget: z
          .number()
          .min(0)
          .optional()
          .describe("Ukupan budžet u evrima, ako je poznat"),
      },
    },
    async (input) => {
      try {
        return toolText(estimateBudget(input));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
