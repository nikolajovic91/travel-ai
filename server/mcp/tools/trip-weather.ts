import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolError, toolText } from "../shared/tool-result.ts";
import { getClimate } from "./climate.ts";
import { getForecastForDates } from "./forecast.ts";
import {
  addDays,
  resolveTripDates,
  START_DAYS,
  WEEKDAYS,
  type TripDatesInput,
} from "./trip-dates.ts";

// Open-Meteo forecasts 16 days, counting today.
const FORECAST_DAYS = 16;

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
  dates: TripDatesInput,
): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const { startDate, endDate } = resolveTripDates(dates, today);
  if (endDate < startDate) {
    throw new Error("Trip end date is before the start date.");
  }

  const lastForecastDay = addDays(today, FORECAST_DAYS - 1);
  if (startDate >= today && endDate <= lastForecastDay) {
    return getForecastForDates(city, startDate, endDate);
  }

  const climates = await Promise.all(
    monthsBetween(startDate, endDate).map((month) => getClimate(city, month)),
  );
  return [
    `Period ${startDate} to ${endDate} is not within the next ${FORECAST_DAYS} days, so no forecast available. This is average climate for that period, not a forecast:`,
    ...climates,
  ].join("\n");
}

export function registerTripWeatherTool(server: McpServer) {
  server.registerTool(
    "get_trip_weather",
    {
      description:
        "Returns weather for a trip period. Automatically chooses source: for dates within next 16 days gives day-by-day forecast, for later dates gives average climate for those months. Use for any question about weather during a trip. For dates send startDate and endDate; for weekday names like \"from Saturday to Tuesday\" send startDay and endDay instead; for a length like \"for 5 days\" or \"4 nights\" send days or nights. The tool works out the dates.",
      inputSchema: {
        city: z
          .string()
          .describe(
            "Specific city name in English, in basic form, e.g. Madrid or Rome",
          ),
        startDate: z.iso
          .date()
          .optional()
          .describe(
            "First day of trip, in format YYYY-MM-DD. Takes priority over startDay.",
          ),
        endDate: z.iso
          .date()
          .optional()
          .describe(
            "Last day of trip, in format YYYY-MM-DD. If only month is known, send the last day of that month.",
          ),
        startDay: z
          .enum(START_DAYS)
          .optional()
          .describe(
            'Day the trip starts, when the user names a day instead of a date. Means the next such day; if today is that day, the one a week from today. For "this weekend" send "weekend": the tool uses the coming Saturday and Sunday.',
          ),
        endDay: z
          .enum(WEEKDAYS)
          .optional()
          .describe(
            "Weekday the trip ends. Send only if the user named the end day; never work it out from a length. Means the first such day after the start.",
          ),
        days: z
          .number()
          .int()
          .min(0)
          .max(16)
          .optional()
          .describe(
            "Trip length in days, when the user says e.g. \"for 5 days\". The start day counts. Copy the user's number. For a single day, like \"on Saturday\", send 1.",
          ),
        nights: z
          .number()
          .int()
          .min(1)
          .max(15)
          .optional()
          .describe(
            "Trip length in nights, when the user says e.g. \"4 nights\". Copy the user's number.",
          ),
      },
    },
    async ({ city, ...dates }) => {
      try {
        return toolText(await getTripWeather(city, dates));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}
