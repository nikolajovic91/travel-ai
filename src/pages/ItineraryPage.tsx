import { useEffect, useRef, useState, type FormEvent } from "react";
import { fetchItinerary, type Itinerary } from "../api/itinerary";
import DayCard from "../components/DayCard";
import { euros } from "../format";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; itinerary: Itinerary };

const MAX_DAYS = 5;

function ItineraryPage() {
  const [city, setCity] = useState("");
  const [days, setDays] = useState(2);
  const [interests, setInterests] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });
  const seconds = useSecondsWhile(state.status === "loading");
  // The request takes ~45 s on the local model. Leaving the page cancels it,
  // and a cancelled request neither updates state nor shows as an error.
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setState({ status: "loading" });
    try {
      const itinerary = await fetchItinerary(
        { city: city.trim(), days, interests: interests.trim() || undefined },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setState({ status: "done", itinerary });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({ status: "error", message: (error as Error).message });
    }
  };

  const loading = state.status === "loading";

  return (
    <main className="itinerary">
      <header className="chat__header">
        <div>
          <h1 className="chat__title">Trip plan</h1>
          <p className="chat__subtitle">A day-by-day plan with estimated costs</p>
        </div>
      </header>

      <div className="itinerary__content">
        <form className="itinerary-form" onSubmit={handleSubmit}>
          <label className="itinerary-form__field">
            City
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Rome"
              maxLength={80}
              required
            />
          </label>
          <label className="itinerary-form__field itinerary-form__field--days">
            Days
            <input
              type="number"
              min={1}
              max={MAX_DAYS}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              required
            />
          </label>
          <label className="itinerary-form__field itinerary-form__field--wide">
            Interests (optional)
            <input
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="museums, local food, travelling with kids"
              maxLength={200}
            />
          </label>
          <button className="chat-input__send" type="submit" disabled={loading || !city.trim()}>
            {loading ? "Planning…" : "Plan trip"}
          </button>
        </form>

        {loading && (
          <p className="itinerary__status" aria-live="polite">
            Planning your trip… {seconds} s. This can take up to a minute.
          </p>
        )}

        {state.status === "error" && (
          <p className="itinerary__status itinerary__status--error" role="alert">
            {state.message}
          </p>
        )}

        {state.status === "done" && (
          <section aria-label={`Plan for ${state.itinerary.city}`}>
            <div className="itinerary__days">
              {state.itinerary.days.map((day) => (
                <DayCard key={day.day} {...day} />
              ))}
            </div>
            <p className="itinerary__total">
              {state.itinerary.city}, {state.itinerary.days.length}{" "}
              {state.itinerary.days.length === 1 ? "day" : "days"}: about{" "}
              <strong>{euros(state.itinerary.totalCostEur)}</strong> per person, without
              accommodation and travel.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

/** Counts seconds while `active` is true, so a long wait shows progress. */
function useSecondsWhile(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      clearInterval(id);
      setSeconds(0);
    };
  }, [active]);
  return seconds;
}

export default ItineraryPage;
