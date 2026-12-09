import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fetchJson, findPlace } from "../shared/open-meteo.ts";
import { toolError, toolText } from "../shared/tool-result.ts";

const weatherSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    wind_speed_10m: z.number(),
  }),
});

async function getWeather(city: string): Promise<string> {
  const place = await findPlace(city);

  const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
  weatherUrl.searchParams.set("latitude", String(place.latitude));
  weatherUrl.searchParams.set("longitude", String(place.longitude));
  weatherUrl.searchParams.set("current", "temperature_2m,wind_speed_10m");
  const { current } = weatherSchema.parse(await fetchJson(weatherUrl));

  return `${place.name}, ${place.country}: ${current.temperature_2m}°C, vetar ${current.wind_speed_10m} km/h.`;
}

export function registerWeatherTool(server: McpServer) {
  server.registerTool(
    "get_weather",
    {
      description:
        "Vraća trenutnu temperaturu i brzinu vetra za zadati grad. Koristi kada korisnik pita kakvo je vreme sada na destinaciji. Ne daje prognozu za naredne dane.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "Naziv grada na engleskom, u osnovnom obliku, npr. Belgrade ili Rome",
          ),
      },
    },
    async ({ city }) => {
      try {
        return toolText(await getWeather(city));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
