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
    const rainText = rain === null ? "no data" : `${rain}%`;
    return `${date}: ${daily.temperature_2m_min[i]}°C to ${daily.temperature_2m_max[i]}°C, chance of rain ${rainText}`;
  });

  return [`Forecast for ${place.name}, ${place.country}:`, ...lines].join("\n");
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
        "Returns the daily forecast for a city: date, lowest and highest temperature, and chance of rain. Starts today and covers at most 16 days. Use only for general questions about the coming days, like \"what will the weather be like this week\". Do not use it when the user names days, dates or a trip length, like \"from Monday to Thursday\" or \"for a week\": use get_trip_weather instead, which works out the dates. There is no data for dates more than 16 days ahead.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "City name in English, in basic form, e.g. Belgrade or Rome",
          ),
        days: z
          .number()
          .int()
          .min(1)
          .max(16)
          .describe("Number of forecast days, including today"),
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
