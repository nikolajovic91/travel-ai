import type { Chat, Message } from "../types";

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_start"; name: string; input: unknown }
  | { type: "tool_end"; name: string; isError: boolean }
  | { type: "error"; message: string }
  | { type: "done" };

/** Loads the saved conversations, newest first. */
export async function fetchChats(): Promise<Chat[]> {
  const response = await fetch("/api/chats");
  if (!response.ok) {
    throw new Error(`Server nije dostupan (${response.status}).`);
  }
  return (await response.json()) as Chat[];
}

/**
 * Sends the conversation to the backend and calls `onText` for every streamed
 * chunk of the assistant's reply. Throws if the request or the stream fails.
 */
export async function streamChat(
  chatId: string,
  title: string,
  messages: Message[],
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chatId,
      title,
      messages: messages
        .filter((m) => !m.error)
        .map(({ role, text }) => ({ role, text })),
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error(
      `Server nije dostupan (${response.status}). Da li je pokrenut API server?`,
    );
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

  const handle = (line: string) => {
    if (!line.trim()) return;
    const event = JSON.parse(line) as StreamEvent;
    if (event.type === "error") throw new Error(event.message);
    onEvent(event);
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(handle);
  }
  handle(buffer);
}
