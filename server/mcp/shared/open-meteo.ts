import { z } from "zod";

const geoSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        country: z.string(),
        latitude: z.number(),
        longitude: z.number(),
      }),
    )
    .optional(),
});

export async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok)
    throw new Error(`Open-Meteo je vratio status ${response.status}.`);
  return response.json();
}

export async function findPlace(city: string) {
  const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geoUrl.searchParams.set("name", city);
  geoUrl.searchParams.set("count", "1");
  const geo = geoSchema.parse(await fetchJson(geoUrl));

  const place = geo.results?.[0];
  if (!place) throw new Error(`Nisam pronašao grad "${city}".`);
  return place;
}
