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

/** A non-2xx answer, kept apart so the retry can tell 4xx from 5xx. */
export class HttpStatusError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Open-Meteo returned status ${status}.`);
    this.status = status;
  }
}

/** What the model reads when every attempt failed. Written for the model. */
export const UNAVAILABLE_MESSAGE =
  "Weather data is unavailable right now: the weather service did not respond. Tell the user you cannot get the weather at the moment and suggest trying again later. Do not guess temperatures or any other numbers.";

/**
 * Worth trying again: the service was slow, unreachable, rate limited or had
 * an internal error. Any other 4xx would fail the same way again.
 */
export function isRetryable(error: unknown): boolean {
  if (error instanceof HttpStatusError)
    return error.status === 429 || error.status >= 500;
  if (!(error instanceof Error)) return false;
  // fetch() throws TypeError on network errors, the timeout signal a TimeoutError.
  return (
    error instanceof TypeError ||
    error.name === "TimeoutError" ||
    error.name === "AbortError"
  );
}

type Fetch = (url: URL, init: { signal: AbortSignal }) => Promise<Response>;

/** Everything is injectable so tests run without network or real waiting. */
export interface FetchOptions {
  fetch?: Fetch;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  attempts?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
}

/** Real fetch, or a simulated outage for the evals (OPEN_METEO_DOWN=1). */
const defaultFetch: Fetch = (url, init) =>
  process.env.OPEN_METEO_DOWN === "1"
    ? Promise.reject(new TypeError("fetch failed (OPEN_METEO_DOWN=1)"))
    : fetch(url, init);

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * GET a JSON body with a timeout per attempt and retries with exponential
 * backoff and jitter. Worst case with the defaults: 3 × 5 s + ~2 s of waiting.
 */
export async function fetchJson(
  url: URL,
  options: FetchOptions = {},
): Promise<unknown> {
  const {
    fetch: doFetch = defaultFetch,
    sleep = wait,
    random = Math.random,
    attempts = 3,
    timeoutMs = 5_000,
    baseDelayMs = 500,
  } = options;

  for (let attempt = 1; ; attempt++) {
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await doFetch(url, { signal });
      if (!response.ok) throw new HttpStatusError(response.status);
      return await response.json();
    } catch (error) {
      if (!isRetryable(error)) throw error;
      if (attempt >= attempts)
        throw new Error(UNAVAILABLE_MESSAGE, { cause: error });
      // 500 ms, then 1000 ms, each plus up to 50% random extra, so many
      // clients that failed together don't all retry at the same moment.
      const delay = baseDelayMs * 2 ** (attempt - 1);
      await sleep(delay + delay * 0.5 * random());
    }
  }
}

export async function findPlace(city: string) {
  const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geoUrl.searchParams.set("name", city);
  geoUrl.searchParams.set("count", "1");
  const geo = geoSchema.parse(await fetchJson(geoUrl));

  const place = geo.results?.[0];
  if (!place) throw new Error(`Could not find city "${city}".`);
  return place;
}
