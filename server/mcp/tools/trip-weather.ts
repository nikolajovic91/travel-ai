import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolError, toolText } from "../shared/tool-result.ts";
import { getClimate } from "./climate.ts";
import { getForecastForDates } from "./forecast.ts";

// Open-Meteo forecasts 16 days, counting today.
const FORECAST_DAYS = 16;

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function monthsBetween(startDate: string, endDate: string): number[] {
  const months: number[] = [];
  const cursor = new Date(`${startDate.slice(0, 7)}-01T00:00:00Z`);
  const last = new Date(`${endDate.slice(0, 7)}-01T00:00:00Z`);
  while (cursor <= last && months.length < 12) {
    months.push(cursor.getUTCMonth() + 1);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

/**
 * The model only says when the trip is. Choosing between a real forecast and
 * monthly climate is plain date math, so the code does it, not the model.
 */
async function getTripWeather(
  city: string,
  startDate: string,
  endDate: string,
): Promise<string> {
  if (endDate < startDate) {
    throw new Error("Poslednji dan putovanja je pre prvog dana.");
  }

  const today = new Date().toISOString().slice(0, 10);
  const lastForecastDay = addDays(today, FORECAST_DAYS - 1);
  if (startDate >= today && endDate <= lastForecastDay) {
    return getForecastForDates(city, startDate, endDate);
  }

  const climates = await Promise.all(
    monthsBetween(startDate, endDate).map((month) => getClimate(city, month)),
  );
  return [
    `Period ${startDate} do ${endDate} nije u narednih ${FORECAST_DAYS} dana, pa prognoza ne postoji. Ovo je prosečna klima za taj period, ne prognoza:`,
    ...climates,
  ].join("\n");
}

export function registerTripWeatherTool(server: McpServer) {
  server.registerTool(
    "get_trip_weather",
    {
      description:
        "Vraća vreme za period putovanja. Sam bira izvor: za datume u narednih 16 dana daje prognozu po danima, a za kasnije datume prosečnu klimu za te mesece. Koristi za svako pitanje o vremenu tokom putovanja.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "Naziv konkretnog grada na engleskom, u osnovnom obliku, npr. Madrid ili Rome",
          ),
        startDate: z.iso
          .date()
          .describe("Prvi dan putovanja, u obliku YYYY-MM-DD"),
        endDate: z.iso
          .date()
          .describe(
            "Poslednji dan putovanja, u obliku YYYY-MM-DD. Ako je poznat samo mesec, pošalji poslednji dan tog meseca.",
          ),
      },
    },
    async ({ city, startDate, endDate }) => {
      try {
        return toolText(await getTripWeather(city, startDate, endDate));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
