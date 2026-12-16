import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fetchJson, findPlace } from "../shared/open-meteo.ts";
import { toolError, toolText } from "../shared/tool-result.ts";

const climateSchema = z.object({
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_min: z.array(z.number().nullable()),
    temperature_2m_max: z.array(z.number().nullable()),
    precipitation_sum: z.array(z.number().nullable()),
  }),
});

function average(values: number[]): number {
  const sum = values.reduce((total, value) => total + value, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

export async function getClimate(city: string, month: number): Promise<string> {
  const place = await findPlace(city);

  const now = new Date();
  const currentMonth = now.getUTCMonth() + 1;
  const lastYear =
    month < currentMonth ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const firstYear = lastYear - 4;
  const monthText = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(lastYear, month, 0)).getUTCDate();

  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", String(place.latitude));
  url.searchParams.set("longitude", String(place.longitude));
  url.searchParams.set("start_date", `${firstYear}-${monthText}-01`);
  url.searchParams.set("end_date", `${lastYear}-${monthText}-${lastDay}`);
  url.searchParams.set(
    "daily",
    "temperature_2m_min,temperature_2m_max,precipitation_sum",
  );
  url.searchParams.set("timezone", "auto");
  const { daily } = climateSchema.parse(await fetchJson(url));

  const minTemps: number[] = [];
  const maxTemps: number[] = [];
  let totalRain = 0;
  let rainyDays = 0;

  daily.time.forEach((date, i) => {
    if (date.slice(5, 7) !== monthText) return;

    const min = daily.temperature_2m_min[i];
    const max = daily.temperature_2m_max[i];
    const rain = daily.precipitation_sum[i];
    if (min === null || max === null || rain === null) return;

    minTemps.push(min);
    maxTemps.push(max);
    totalRain += rain;
    if (rain >= 1) rainyDays += 1;
  });

  if (minTemps.length === 0) {
    throw new Error(`No climate data for "${city}".`);
  }

  const years = lastYear - firstYear + 1;
  return `Climate for ${place.name}, ${place.country}, month ${month} (average ${firstYear}-${lastYear}): low ${average(minTemps)}°C, high ${average(maxTemps)}°C, about ${Math.round(totalRain / years)} mm of rain and ${Math.round(rainyDays / years)} rainy days per month.`;
}

export function registerClimateTool(server: McpServer) {
  server.registerTool(
    "get_climate",
    {
      description:
        "Returns typical weather for a city in a given month, based on the average of the last 5 years: lowest and highest temperature, amount of rain, and number of rainy days. Use for trips more than 16 days ahead and for choosing the best time to travel. This is not a forecast for a specific date.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "Name of a specific city in English, not a country or island, e.g. Rome or Port Louis",
          ),
        month: z.number().int().min(1).max(12).describe("Month from 1 to 12"),
      },
    },
    async ({ city, month }) => {
      try {
        return toolText(await getClimate(city, month));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
