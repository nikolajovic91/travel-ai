import { z } from "zod";

/** What the client sends to POST /api/itinerary. */
export const ItineraryRequest = z.object({
  city: z.string().trim().min(1).max(80),
  // Ollama answers with at most 1024 tokens, which fits about five days.
  days: z.number().int().min(1).max(5),
  interests: z.string().trim().max(200).optional(),
});
export type ItineraryRequest = z.infer<typeof ItineraryRequest>;

const Activity = z.object({
  time: z.enum(["morning", "afternoon", "evening"]),
  name: z.string().min(1).describe("Short name of a real place or activity, e.g. Colosseum tour"),
  estimatedCostEur: z
    .number()
    .min(0)
    .describe("Estimated cost per person in euros; 0 for free things"),
});

const Day = z.object({
  day: z.number().int().min(1),
  title: z.string().min(1).describe("Theme of the day, e.g. Ancient Rome"),
  activities: z.array(Activity).min(1).max(4),
});

/**
 * What the model must fill in. The same schema checks the model's answer and,
 * through z.toJSONSchema, tells the model the shape, so the two never drift apart.
 * There is no total: adding up is the code's job.
 */
export const ModelItinerary = z.object({
  city: z.string().min(1),
  days: z.array(Day).min(1),
});
export type ModelItinerary = z.infer<typeof ModelItinerary>;

/** What the API returns: the model's plan plus totals worked out in code. */
export interface Itinerary {
  city: string;
  days: (ModelItinerary["days"][number] & { totalCostEur: number })[];
  totalCostEur: number;
}

/**
 * Checks the schema cannot express: the plan must match the request.
 * Returns the problems, in words the model can act on.
 */
export function contentProblems(plan: ModelItinerary, request: ItineraryRequest): string[] {
  const problems: string[] = [];
  if (plan.days.length !== request.days) {
    problems.push(`The user asked for ${request.days} days, but the plan has ${plan.days.length}.`);
  }
  plan.days.forEach((day, index) => {
    if (day.day !== index + 1) {
      problems.push(`Days must be numbered 1, 2, 3 in order; entry ${index + 1} has day ${day.day}.`);
    }
  });
  return problems;
}

export function withTotals(plan: ModelItinerary): Itinerary {
  const round = (value: number) => Math.round(value * 100) / 100;
  const days = plan.days.map((day) => ({
    ...day,
    totalCostEur: round(day.activities.reduce((sum, a) => sum + a.estimatedCostEur, 0)),
  }));
  return {
    city: plan.city,
    days,
    totalCostEur: round(days.reduce((sum, day) => sum + day.totalCostEur, 0)),
  };
}
