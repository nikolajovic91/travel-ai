import type { ChatUsage, MessageView } from "../shared/api";

// Shapes the server sends live in shared/api.ts; only UI-side additions are here.
export type {
  BookingPreview,
  ChatUsage,
  Confirmation,
  ConfirmationStatus,
  ToolStatus,
  ToolView,
} from "../shared/api";

export type MessageRole = MessageView["role"];

/** A message as the server sends it, plus what only the browser knows. */
export interface Message extends MessageView {
  /** Set on an assistant message whose request failed; excluded from the history sent to the API. */
  error?: boolean;
  timing?: MessageTiming;
}

/** How long the assistant took, in milliseconds since the message was sent. */
export interface MessageTiming {
  firstTextMs?: number;
  totalMs?: number;
}

export interface Chat {
  id: string;
  title: string;
  messages: Message[];
  usage?: ChatUsage;
}
