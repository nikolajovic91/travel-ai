const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function describe(date: Date): string {
  // Local date parts, so the weekday and the date always match.
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${WEEKDAYS[date.getDay()]} ${date.getFullYear()}-${month}-${day}`;
}

/**
 * Today's date plus the next week, day by day. Small models cannot reliably
 * turn "from Saturday to Tuesday" into dates, but they can look them up here.
 */
export function calendarText(now = new Date()): string {
  const nextDays: string[] = [];
  for (let offset = 1; offset <= 7; offset++) {
    const day = new Date(now);
    day.setDate(now.getDate() + offset);
    nextDays.push(describe(day));
  }
  return `Today is ${describe(now)}. Next days: ${nextDays.join(", ")}.`;
}
