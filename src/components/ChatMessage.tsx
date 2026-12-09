import type { Message, MessageTiming, ToolStatus } from "../types";

interface ChatMessageProps extends Message {
  typing?: boolean;
}

const TOOL_LABELS: Record<string, string> = {
  get_weather: "Trenutno vreme",
  get_forecast: "Prognoza",
  get_climate: "Klima",
  get_trip_weather: "Vreme za putovanje",
  estimate_budget: "Budžet",
  ask_weather_expert: "Stručnjak za vreme",
  ask_budget_expert: "Stručnjak za budžet",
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
    parts.push(`prvi tekst za ${seconds(timing.firstTextMs)}`);
  }
  if (timing.totalMs !== undefined) {
    parts.push(`ceo odgovor za ${seconds(timing.totalMs)}`);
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
        <div className="message__bubble">
          {typing ? (
            <span className="typing" aria-label="Asistent piše">
              <span />
              <span />
              <span />
            </span>
          ) : (
            text
          )}
        </div>
        {timing && <div className="message__timing">{timingText(timing)}</div>}
      </div>
    </div>
  );
}

export default ChatMessage;
