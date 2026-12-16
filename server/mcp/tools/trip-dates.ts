export const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export interface TripDatesInput {
  startDate?: string;
  endDate?: string;
  startDay?: Weekday;
  endDay?: Weekday;
  days?: number;
  nights?: number;
}

export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

// Strictly after, so "Saturday" asked on a Saturday means next week's.
function nextWeekday(after: string, day: Weekday): string {
  const from = new Date(`${after}T00:00:00Z`).getUTCDay();
  const ahead = (WEEKDAYS.indexOf(day) - from + 7) % 7 || 7;
  return addDays(after, ahead);
}

/**
 * Small models cannot reliably turn "from Saturday to Tuesday" into dates, so
 * they send the day names or the trip length and this does the math. An
 * explicit date wins over a day name, and a named end wins over a length.
 * All dates are YYYY-MM-DD.
 */
export function resolveTripDates(
  input: TripDatesInput,
  today: string,
): { startDate: string; endDate: string } {
  const startDate =
    input.startDate ?? (input.startDay && nextWeekday(today, input.startDay));
  if (!startDate) {
    throw new Error(
      "The trip start is unknown. Send startDate, or startDay if the user named a weekday.",
    );
  }
  return { startDate, endDate: resolveEnd(input, startDate) };
}

function resolveEnd(input: TripDatesInput, startDate: string): string {
  if (input.endDate) return input.endDate;
  if (input.endDay) return nextWeekday(startDate, input.endDay);
  // 4 nights from Saturday: the first night is Saturday evening, so it ends Wednesday.
  if (input.nights !== undefined) return addDays(startDate, input.nights);
  // 5 days from Saturday include Saturday; 0 days is a day trip.
  if (input.days !== undefined) return addDays(startDate, Math.max(input.days, 1) - 1);
  throw new Error(
    'The trip length is unknown. Ask the user how many days or nights the trip is, or until which day. For a single day, like "on Saturday", send days: 1.',
  );
}
