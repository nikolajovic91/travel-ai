import type { ChatView, StreamEvent } from "../../shared/api";
import type { Message } from "../types";

export type { StreamEvent };


/** The server already has a decision for this request: nothing more to send. */
export class AlreadyHandledError extends Error {}

/** Loads the saved conversations, newest first. */
export async function fetchChats(): Promise<ChatView[]> {
  const response = await fetch("/api/chats");
  if (!response.ok) {
    throw new Error(`Server is unavailable (${response.status}).`);
  }
  return (await response.json()) as ChatView[];
}

/**
 * Sends the conversation to the backend and calls `onEvent` for every streamed
 * event of the assistant's reply. Throws if the request or the stream fails.
 */
export function streamChat(
  chatId: string,
  title: string,
  messages: Message[],
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const body = {
    chatId,
    title,
    messages: messages
      .filter((m) => !m.error)
      .map(({ role, text }) => ({ role, text })),
  };
  return streamEvents("/api/chat", body, onEvent, signal);
}

/**
 * Sends the user's decision on a booking request. The server saves it and
 * streams the assistant's reply, like a chat message.
 */
export function streamConfirmation(
  chatId: string,
  toolUseId: string,
  approved: boolean,
  onEvent: (event: StreamEvent) => void,
  onSaved: () => void,
): Promise<void> {
  return streamEvents(
    `/api/chats/${encodeURIComponent(chatId)}/confirm`,
    { toolUseId, approved },
    onEvent,
    undefined,
    onSaved,
  );
}

async function streamEvents(
  url: string,
  body: unknown,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
  onOpen?: () => void,
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (response.status === 409) {
    const { error } = (await response.json()) as { error: string };
    throw new AlreadyHandledError(error);
  }
  if (!response.ok || !response.body) {
    throw new Error(
      `Server is unavailable (${response.status}). Is the API server running?`,
    );
  }
  onOpen?.();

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
