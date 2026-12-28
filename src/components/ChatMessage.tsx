import type { Message, MessageTiming, ToolStatus } from "../types";
import BookingCard from "./BookingCard";

interface ChatMessageProps extends Message {
  typing?: boolean;
  onDecide?: (approved: boolean) => void;
}

const TOOL_LABELS: Record<string, string> = {
  get_weather: "Current weather",
  get_forecast: "Forecast",
  get_climate: "Climate",
  get_trip_weather: "Trip weather",
  estimate_budget: "Budget",
  ask_weather_expert: "Weather expert",
  ask_budget_expert: "Budget expert",
  create_booking_request: "Booking request",
};

const STATUS_ICONS: Record<ToolStatus, string> = {
  running: "⏳",
  done: "✓",
  error: "⚠️",
};

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

function timingText(timing: MessageTiming): string {
  const parts: string[] = [];
  if (timing.firstTextMs !== undefined) {
    parts.push(`first text in ${seconds(timing.firstTextMs)}`);
  }
  if (timing.totalMs !== undefined) {
    parts.push(`full answer in ${seconds(timing.totalMs)}`);
  }
  return parts.join(" · ");
}

function ChatMessage({
  role,
  text,
  error,
  typing,
  tools,
  timing,
  confirmation,
  onDecide,
}: ChatMessageProps) {
  return (
    <div
      className={`message message--${role}` + (error ? " message--error" : "")}
    >
      <div className="message__avatar" aria-hidden="true">
        {role === "assistant" ? "✈️" : "N"}
      </div>
      <div className="message__body">
        {tools && tools.length > 0 && (
          <ul className="message__tools">
            {tools.map((tool, index) => (
              <li key={index} className={`tool tool--${tool.status}`}>
                {STATUS_ICONS[tool.status]}{" "}
                {TOOL_LABELS[tool.name] ?? tool.name}
                {tool.detail ? `: ${tool.detail}` : ""}
              </li>
            ))}
          </ul>
        )}
        {/* No bubble when the assistant only called a tool, like a booking request. */}
        {(typing || text) && (
          <div className="message__bubble">
            {typing ? (
              <span className="typing" aria-label="Assistant is typing">
                <span />
                <span />
                <span />
              </span>
            ) : (
              text
            )}
          </div>
        )}
        {confirmation && (
          <BookingCard confirmation={confirmation} onDecide={(approved) => onDecide?.(approved)} />
        )}
        {timing && <div className="message__timing">{timingText(timing)}</div>}
      </div>
    </div>
  );
}

export default ChatMessage;
