import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fetchJson, findPlace } from "../shared/open-meteo.ts";
import { toolError, toolText } from "../shared/tool-result.ts";

const forecastSchema = z.object({
  daily: z.object({
    time: z.array(z.string()),
    temperature_2m_min: z.array(z.number()),
    temperature_2m_max: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()),
  }),
});

async function fetchForecast(
  city: string,
  range: Record<string, string>,
): Promise<string> {
  const place = await findPlace(city);

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(place.latitude));
  url.searchParams.set("longitude", String(place.longitude));
  url.searchParams.set(
    "daily",
    "temperature_2m_min,temperature_2m_max,precipitation_probability_max",
  );
  for (const [key, value] of Object.entries(range)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("timezone", "auto");
  const { daily } = forecastSchema.parse(await fetchJson(url));

  const lines = daily.time.map((date, i) => {
    const rain = daily.precipitation_probability_max[i];
    const rainText = rain === null ? "nema podatka" : `${rain}%`;
    return `${date}: ${daily.temperature_2m_min[i]}°C do ${daily.temperature_2m_max[i]}°C, šansa za kišu ${rainText}`;
  });

  return [`Prognoza za ${place.name}, ${place.country}:`, ...lines].join("\n");
}

function getForecast(city: string, days: number): Promise<string> {
  return fetchForecast(city, { forecast_days: String(days) });
}

export function getForecastForDates(
  city: string,
  startDate: string,
  endDate: string,
): Promise<string> {
  return fetchForecast(city, { start_date: startDate, end_date: endDate });
}

export function registerForecastTool(server: McpServer) {
  server.registerTool(
    "get_forecast",
    {
      description:
        "Vraća dnevnu prognozu za grad: datum, najnižu i najvišu temperaturu i šansu za kišu. Počinje od današnjeg dana i pokriva najviše 16 dana. Koristi za planiranje putovanja i pitanja o narednim danima. Za datume dalje od 16 dana nema podataka.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "Naziv grada na engleskom, u osnovnom obliku, npr. Belgrade ili Rome",
          ),
        days: z
          .number()
          .int()
          .min(1)
          .max(16)
          .describe("Broj dana prognoze, računajući i današnji"),
      },
    },
    async ({ city, days }) => {
      try {
        return toolText(await getForecast(city, days));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
