export type MessageRole = "user" | "assistant";

export interface Message {
  id: string;
  role: MessageRole;
  text: string;
  /** Set on an assistant message whose request failed; excluded from the history sent to the API. */
  error?: boolean;
  tools?: ToolCall[];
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
}
export type ToolStatus = "running" | "done" | "error";

export interface ToolCall {
  name: string;
  detail?: string;
  status: ToolStatus;
}
