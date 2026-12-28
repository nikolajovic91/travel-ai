import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ROOM_TYPES, type BookingPreview, type RoomType } from "../../shared/api.ts";
import { addDays, nextWeekday, WEEKDAYS, type Weekday } from "../mcp/tools/trip-dates.ts";

export type { BookingPreview };

export const BOOKING_TOOL = "create_booking_request";

/** What the model sends. Dates and totals are computed in code, not by the model. */
export const BookingInput = z.object({
  city: z.string().trim().min(1).describe("City of the hotel, as the user wrote it."),
  checkIn: z
    .string()
    .trim()
    .min(1)
    .describe(
      'Check-in day as the user said it: a day name like "saturday", or "today" or "tomorrow". ' +
        "Send a YYYY-MM-DD date only if the user gave a date. The app turns day names into dates.",
    ),
  nights: z.int().min(1).max(30).describe("Number of nights, 1 to 30."),
  guests: z.int().min(1).max(10).describe("Number of people staying, 1 to 10."),
  roomType: z
    .enum(ROOM_TYPES)
    .optional()
    .describe("Only if the user asked for a room type. Otherwise leave it out: the app picks one from the number of guests."),
  maxPricePerNight: z
    .number()
    .positive()
    .optional()
    .describe("Most the user wants to pay per night for the room, in euros. Only if the user said it."),
  notes: z
    .string()
    .max(300)
    .optional()
    .describe("Wishes like \"near the center\" or \"late check-in\", in the user's words."),
});
export type BookingInput = z.infer<typeof BookingInput>;

export type BookingCheck =
  | { ok: true; preview: BookingPreview }
  | { ok: false; error: string };

const schema: Record<string, unknown> = { ...z.toJSONSchema(BookingInput) };
delete schema.$schema;

export const bookingTool: Anthropic.Tool = {
  name: BOOKING_TOOL,
  description:
    "Creates a hotel booking request. Use it only when the user asks to book or reserve a hotel, " +
    "not for price questions (use estimate_budget for those). The app shows the request to the user, " +
    "and nothing is booked until they confirm it. You get the result after they decide, so never say " +
    "the booking is done before that. If the city, check-in date, number of nights or number of guests " +
    "is missing, ask the user first instead of guessing.",
  input_schema: schema as Anthropic.Tool.InputSchema,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS_AHEAD = 365;

/** Local calendar date as YYYY-MM-DD. */
export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Days since 1970 for a YYYY-MM-DD date, or null if there is no such day (2027-02-30). */
function dayNumber(iso: string): number | null {
  const [year, month, day] = iso.split("-").map(Number);
  const time = Date.UTC(year, month - 1, day);
  const back = new Date(time);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() !== month - 1 || back.getUTCDate() !== day) {
    return null;
  }
  return time / DAY_MS;
}

function fromDayNumber(days: number): string {
  return new Date(days * DAY_MS).toISOString().slice(0, 10);
}

/** The room the user gets when they did not ask for one. */
export function roomTypeFor(guests: number): RoomType {
  if (guests === 1) return "single";
  if (guests === 2) return "double";
  return "family";
}

/**
 * Turns what the user said into a YYYY-MM-DD date, the same way the weather
 * tools do: "saturday" is the coming Saturday. Undefined if it is neither.
 */
export function resolveCheckIn(value: string, today: string): string | undefined {
  const word = value.toLowerCase();
  if (word === "today") return today;
  if (word === "tomorrow") return addDays(today, 1);
  if ((WEEKDAYS as readonly string[]).includes(word)) return nextWeekday(today, word as Weekday);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return undefined;
}

/**
 * Checks the model's input in code before the user is asked to confirm, so the
 * user never sees a request that could not be saved. Errors are written for the
 * model: what is wrong and what to do.
 */
export function checkBooking(input: unknown, today: Date): BookingCheck {
  const parsed = BookingInput.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: `Invalid booking request: ${z.prettifyError(parsed.error)}. Fix the input, or ask the user for what is missing, then call again.`,
    };
  }
  const todayIso = isoDate(today);
  const checkInDate = resolveCheckIn(parsed.data.checkIn, todayIso);
  if (!checkInDate) {
    return {
      ok: false,
      error: `checkIn "${parsed.data.checkIn}" is not a day name or a YYYY-MM-DD date. Call again with the day name the user said, like "saturday".`,
    };
  }
  const booking = {
    ...parsed.data,
    checkIn: checkInDate,
    roomType: parsed.data.roomType ?? roomTypeFor(parsed.data.guests),
  };
  const checkIn = dayNumber(booking.checkIn);
  if (checkIn === null) {
    return { ok: false, error: `${booking.checkIn} is not a real date. Call again with the day name or date the user said.` };
  }
  const todayNumber = dayNumber(todayIso)!;
  if (checkIn < todayNumber) {
    return { ok: false, error: `Check-in ${booking.checkIn} is in the past. Ask the user for a future date.` };
  }
  if (checkIn - todayNumber > MAX_DAYS_AHEAD) {
    return { ok: false, error: "Bookings can be made at most one year ahead. Tell the user." };
  }

  const preview: BookingPreview = { ...booking, checkOut: fromDayNumber(checkIn + booking.nights) };
  if (booking.maxPricePerNight !== undefined) {
    preview.maxTotal = Math.round(booking.maxPricePerNight * booking.nights * 100) / 100;
  }
  return { ok: true, preview };
}

/** The tool result the model gets after the user confirms. */
export function bookingCreatedText(id: number, preview: BookingPreview): string {
  return (
    `Booking request #${id} was created: ${preview.city}, ${preview.checkIn} to ${preview.checkOut} ` +
    `(${preview.nights} nights), ${preview.guests} guests, ${preview.roomType} room. ` +
    "It is a request, not a confirmed reservation: the travel agency will contact the user. Tell the user this."
  );
}

export const DECLINED_TEXT = "The user declined the booking request. Nothing was booked.";
export const NOT_CONFIRMED_TEXT =
  "The user wrote a new message instead of confirming the booking request, so nothing was booked.";
