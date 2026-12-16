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
    if (nights < 1) throw new Error("Checkout date must be after check-in date.");
    return nights;
  }
  if (input.nights !== undefined) return input.nights;
  throw new Error(
    "Duration of stay is unknown. Send checkIn and checkOut or number of nights.",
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
      "No costs were sent, so there is nothing to sum. Send at least one price or ask the user for it.",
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
        "Sums travel costs in euros based on prices received and compares them to budget. Does not find real prices, so clearly tell the user which input prices are estimates. Costs are optional: omit a category that is not needed or for which you don't have even an approximate estimate, and the result will state what was not included. Use when you need to calculate total cost or check if the plan fits the budget.",
      inputSchema: {
        people: z.number().int().min(1).describe("Number of travelers"),
        nights: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Number of nights, if dates are unknown"),
        checkIn: z.iso
          .date()
          .optional()
          .describe("Check-in date, YYYY-MM-DD. With checkOut replaces nights."),
        checkOut: z.iso.date().optional().describe("Check-out date, YYYY-MM-DD"),
        flightPerPerson: z
          .number()
          .min(0)
          .optional()
          .describe("Round-trip flight per person, in euros"),
        flightTotal: z
          .number()
          .min(0)
          .optional()
          .describe(
            "Total flight cost for all travelers, in euros. Use instead of flightPerPerson when total is known.",
          ),
        hotelPerNight: z
          .number()
          .min(0)
          .optional()
          .describe("Total accommodation cost for entire group per night, in euros"),
        hotelTotal: z
          .number()
          .min(0)
          .optional()
          .describe(
            "Total accommodation cost for entire stay, in euros. Use instead of hotelPerNight when total is known.",
          ),
        foodPerPersonPerDay: z
          .number()
          .min(0)
          .optional()
          .describe("Food per person per day, in euros"),
        activitiesPerPersonPerDay: z
          .number()
          .min(0)
          .optional()
          .describe("Activities and local transport per person per day, in euros"),
        budget: z
          .number()
          .min(0)
          .optional()
          .describe("Total budget in euros, if known"),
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
