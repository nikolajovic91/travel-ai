// Type-only imports: the shapes come from the server's schema, so the UI and
// the API cannot drift apart, and zod does not end up in the browser bundle.
import type { Itinerary, ItineraryRequest } from "../../server/itinerary/schema";

export type { Itinerary, ItineraryRequest };

/**
 * Asks the backend for a day-by-day plan. Throws with the server's message on
 * 400 (bad input) and 502 (the model gave no valid plan).
 */
export async function fetchItinerary(
  request: ItineraryRequest,
  signal?: AbortSignal,
): Promise<Itinerary> {
  const response = await fetch("/api/itinerary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Server is unavailable (${response.status}).`);
  }
  return (await response.json()) as Itinerary;
}
