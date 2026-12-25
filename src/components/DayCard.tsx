import type { Itinerary } from "../api/itinerary";
import { euros } from "../format";

type Day = Itinerary["days"][number];

function DayCard({ day, title, activities, totalCostEur }: Day) {
  return (
    <article className="day-card">
      <header className="day-card__header">
        <span className="day-card__number">Day {day}</span>
        <h2 className="day-card__title">{title}</h2>
      </header>

      <ul className="day-card__activities">
        {activities.map((activity, index) => (
          <li key={index} className="activity">
            <span className="activity__time">{activity.time}</span>
            <span className="activity__name">{activity.name}</span>
            <span className="activity__cost">{euros(activity.estimatedCostEur)}</span>
          </li>
        ))}
      </ul>

      <footer className="day-card__total">
        Day total <strong>{euros(totalCostEur)}</strong>
      </footer>
    </article>
  );
}

export default DayCard;
