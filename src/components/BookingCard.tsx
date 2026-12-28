import type { Confirmation } from "../types";

interface BookingCardProps {
  confirmation: Confirmation;
  onDecide: (approved: boolean) => void;
}

const ROOM_LABELS: Record<string, string> = {
  single: "Single room",
  double: "Double room",
  family: "Family room",
};

const STATUS_TEXT: Record<Confirmation["status"], string> = {
  pending: "Nothing is booked until you confirm.",
  sending: "Sending…",
  confirmed: "✓ Confirmed: booking request sent.",
  declined: "Cancelled: nothing was booked.",
  handled: "This request was already handled.",
};

function euros(value: number): string {
  return `€${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** A booking request the agent prepared, with the buttons that decide it. */
function BookingCard({ confirmation, onDecide }: BookingCardProps) {
  const { preview, status, error } = confirmation;
  const open = status === "pending";

  return (
    <section className={`booking booking--${status}`} aria-label="Booking request">
      <h2 className="booking__title">Booking request: {preview.city}</h2>
      <dl className="booking__details">
        <dt>Dates</dt>
        <dd>
          {preview.checkIn} → {preview.checkOut} ({preview.nights}{" "}
          {preview.nights === 1 ? "night" : "nights"})
        </dd>
        <dt>Guests</dt>
        <dd>
          {preview.guests}, {ROOM_LABELS[preview.roomType] ?? preview.roomType}
        </dd>
        {preview.maxPricePerNight !== undefined && (
          <>
            <dt>Budget</dt>
            <dd>
              up to {euros(preview.maxPricePerNight)} per night
              {preview.maxTotal !== undefined && ` (${euros(preview.maxTotal)} in total)`}
            </dd>
          </>
        )}
        {preview.notes && (
          <>
            <dt>Notes</dt>
            <dd>{preview.notes}</dd>
          </>
        )}
      </dl>
      <p className="booking__status">{STATUS_TEXT[status]}</p>
      {error && <p className="booking__error">⚠️ {error}</p>}
      {open && (
        <div className="booking__actions">
          <button type="button" className="booking__confirm" onClick={() => onDecide(true)}>
            Confirm
          </button>
          <button type="button" className="booking__cancel" onClick={() => onDecide(false)}>
            Cancel
          </button>
        </div>
      )}
    </section>
  );
}

export default BookingCard;
