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

/** A start day can also be "weekend": the coming Saturday and Sunday. */
export const START_DAYS = [...WEEKDAYS, "weekend"] as const;

export type StartDay = (typeof START_DAYS)[number];

export interface TripDatesInput {
  startDate?: string;
  endDate?: string;
  startDay?: StartDay;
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
  const startDate = resolveStart(input, today);
  if (!startDate) {
    throw new Error(
      'The trip start is missing. Call again with startDay if the user named a day, like "on Saturday" (startDay: "saturday"), or startDay: "weekend" for "this weekend". If the user gave a date, send startDate.',
    );
  }
  return { startDate, endDate: resolveEnd(input, startDate) };
}

function resolveStart(input: TripDatesInput, today: string): string | undefined {
  if (input.startDate) return input.startDate;
  if (input.startDay === "weekend") return weekendStart(today);
  if (input.startDay) return nextWeekday(today, input.startDay);
  return undefined;
}

// "This weekend" asked on a Saturday or Sunday means the current one.
function weekendStart(today: string): string {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay();
  if (day === 6 || day === 0) return today;
  return nextWeekday(today, "saturday");
}

function resolveEnd(input: TripDatesInput, startDate: string): string {
  if (input.endDate) return input.endDate;
  if (input.endDay) return nextWeekday(startDate, input.endDay);
  // 4 nights from Saturday: the first night is Saturday evening, so it ends Wednesday.
  if (input.nights !== undefined) return addDays(startDate, input.nights);
  // 5 days from Saturday include Saturday; 0 days is a day trip.
  if (input.days !== undefined) return addDays(startDate, Math.max(input.days, 1) - 1);
  // A weekend ends on Sunday; asked on a Sunday, that is today.
  if (input.startDay === "weekend" && !input.startDate) {
    const isSunday = new Date(`${startDate}T00:00:00Z`).getUTCDay() === 0;
    return isSunday ? startDate : addDays(startDate, 1);
  }
  throw new Error(
    'The trip length is missing. Call again: for a single day, like "on Saturday", send days: 1; for "this weekend", send startDay: "weekend". Ask the user only if the question gives no length, end day or single day.',
  );
}
