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

  return `${place.name}, ${place.country}: ${current.temperature_2m}°C, wind ${current.wind_speed_10m} km/h.`;
}

export function registerWeatherTool(server: McpServer) {
  server.registerTool(
    "get_weather",
    {
      description:
        "Returns current temperature and wind speed for a given city. Use when the user asks what the weather is now at a destination. Does not provide forecast for coming days.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "City name in English, in basic form, e.g. Belgrade or Rome",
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
