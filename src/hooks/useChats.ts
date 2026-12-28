import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlreadyHandledError,
  fetchChats,
  streamChat,
  streamConfirmation,
  type StreamEvent,
} from "../api/chat";
import { GREETING } from "../data/chats";
import type { Chat, ChatUsage, Confirmation, Message, ToolView } from "../types";

const NEW_CHAT_TITLE = "New conversation";

function cityFrom(input: unknown): string | undefined {
  if (typeof input === "object" && input !== null && "city" in input) {
    return typeof input.city === "string" ? input.city : undefined;
  }
  return undefined;
}

function finishTool(
  tools: ToolView[],
  name: string,
  isError: boolean,
): ToolView[] {
  const index = tools.findIndex(
    (tool) => tool.name === name && tool.status === "running",
  );
  if (index === -1) return tools;
  return tools.map((tool, i) =>
    i === index ? { ...tool, status: isError ? "error" : "done" } : tool,
  );
}

function addUsage(total: ChatUsage | undefined, call: ChatUsage): ChatUsage {
  return {
    inputTokens: (total?.inputTokens ?? 0) + call.inputTokens,
    outputTokens: (total?.outputTokens ?? 0) + call.outputTokens,
    costUsd: (total?.costUsd ?? 0) + call.costUsd,
  };
}

function greeting(): Message {
  return { id: crypto.randomUUID(), role: "assistant", text: GREETING };
}

function newChat(): Chat {
  return {
    id: crypto.randomUUID(),
    title: NEW_CHAT_TITLE,
    messages: [greeting()],
  };
}

function titleFrom(text: string): string {
  return text.length > 40 ? text.slice(0, 40).trimEnd() + "…" : text;
}

export function useChats() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingChatIds, setPendingChatIds] = useState<Set<string>>(new Set());
  const chatsRef = useRef(chats);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  // The server's database is the source of truth for saved conversations.
  useEffect(() => {
    let cancelled = false;
    fetchChats()
      .then((saved) => {
        if (cancelled) return;
        const loaded = saved.map((chat) => ({
          ...chat,
          messages: [greeting(), ...chat.messages],
        }));
        setChats(loaded.length > 0 ? loaded : [newChat()]);
      })
      .catch((error: unknown) => {
        console.error("Failed to load conversations:", error);
        if (!cancelled) setChats([newChat()]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateChat = useCallback(
    (chatId: string, update: (chat: Chat) => Chat) => {
      setChats((prev) =>
        prev.map((chat) => (chat.id === chatId ? update(chat) : chat)),
      );
    },
    [],
  );

  const setPending = useCallback((chatId: string, pending: boolean) => {
    setPendingChatIds((prev) => {
      const next = new Set(prev);
      if (pending) next.add(chatId);
      else next.delete(chatId);
      return next;
    });
  }, []);

  const createChat = useCallback((): string => {
    const chat = newChat();
    setChats((prev) => [chat, ...prev]);
    return chat.id;
  }, []);

  /**
   * Streams one assistant reply into the message `assistantId`: text, tools,
   * usage and a booking request to confirm. Errors end up in the message.
   */
  const streamReply = useCallback(
    async (
      chatId: string,
      assistantId: string,
      start: (onEvent: (event: StreamEvent) => void) => Promise<void>,
    ) => {
      setPending(chatId, true);
      const patchAssistant = (patch: (m: Message) => Message) =>
        updateChat(chatId, (c) => ({
          ...c,
          messages: c.messages.map((m) =>
            m.id === assistantId ? patch(m) : m,
          ),
        }));

      const startedAt = performance.now();
      const elapsed = () => Math.round(performance.now() - startedAt);
      let firstTextMs: number | undefined;

      try {
        await start((event) => {
          if (event.type === "text") {
            firstTextMs ??= elapsed();
            const timing = { firstTextMs };
            patchAssistant((m) => ({
              ...m,
              text: m.text + event.text,
              timing,
            }));
          } else if (event.type === "tool_start") {
            const tool: ToolView = {
              name: event.name,
              detail: cityFrom(event.input),
              status: "running",
            };
            patchAssistant((m) => ({
              ...m,
              tools: [...(m.tools ?? []), tool],
            }));
          } else if (event.type === "usage") {
            updateChat(chatId, (c) => ({
              ...c,
              usage: addUsage(c.usage, event.usage),
            }));
          } else if (event.type === "tool_end") {
            patchAssistant((m) => ({
              ...m,
              tools: finishTool(m.tools ?? [], event.name, event.isError),
            }));
          } else if (event.type === "confirm") {
            const confirmation: Confirmation = {
              toolUseId: event.toolUseId,
              preview: event.preview,
              status: "pending",
            };
            patchAssistant((m) => ({ ...m, confirmation }));
          }
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown error.";
        patchAssistant((m) => ({
          ...m,
          text: m.text ? `${m.text}\n\n⚠️ ${message}` : `⚠️ ${message}`,
          error: true,
        }));
      } finally {
        const timing = { firstTextMs, totalMs: elapsed() };
        patchAssistant((m) => ({ ...m, timing }));
        setPending(chatId, false);
      }
    },
    [updateChat, setPending],
  );

  const sendMessage = useCallback(
    async (chatId: string, text: string) => {
      const chat = chatsRef.current.find((c) => c.id === chatId);
      if (!chat) return;

      const userMessage: Message = {
        id: crypto.randomUUID(),
        role: "user",
        text,
      };
      const assistantId = crypto.randomUUID();
      const history = [...chat.messages, userMessage];
      const title =
        chat.title === NEW_CHAT_TITLE ? titleFrom(text) : chat.title;

      updateChat(chatId, (c) => ({
        ...c,
        title,
        messages: [
          ...c.messages,
          userMessage,
          { id: assistantId, role: "assistant", text: "" },
        ],
      }));
      await streamReply(chatId, assistantId, (onEvent) =>
        streamChat(chatId, title, history, onEvent),
      );
    },
    [updateChat, streamReply],
  );

  /**
   * The user's answer to a booking request in message `messageId`. The reply
   * comes in a new assistant message. Only the server decides what is saved:
   * the browser sends the decision, not the booking data.
   */
  const confirmBooking = useCallback(
    async (chatId: string, messageId: string, approved: boolean) => {
      const chat = chatsRef.current.find((c) => c.id === chatId);
      const confirmation = chat?.messages.find((m) => m.id === messageId)?.confirmation;
      if (!confirmation || confirmation.status !== "pending") return;

      const setStatus = (patch: Partial<Confirmation>) =>
        updateChat(chatId, (c) => ({
          ...c,
          messages: c.messages.map((m) =>
            m.id === messageId && m.confirmation
              ? { ...m, confirmation: { ...m.confirmation, ...patch } }
              : m,
          ),
        }));

      setStatus({ status: "sending", error: undefined });
      const assistantId = crypto.randomUUID();
      updateChat(chatId, (c) => ({
        ...c,
        messages: [...c.messages, { id: assistantId, role: "assistant", text: "" }],
      }));

      // The server saves the decision before it answers with 200 and starts
      // the reply stream. An error before that means nothing was saved.
      let accepted = false;
      let failure: unknown;
      await streamReply(chatId, assistantId, async (onEvent) => {
        try {
          await streamConfirmation(chatId, confirmation.toolUseId, approved, onEvent, () => {
            accepted = true;
            setStatus({ status: approved ? "confirmed" : "declined" });
          });
        } catch (error) {
          if (accepted) throw error; // shown in the reply, like any chat error
          failure = error;
        }
      });
      if (accepted) return;

      updateChat(chatId, (c) => ({
        ...c,
        messages: c.messages.filter((m) => m.id !== assistantId),
      }));
      const message = failure instanceof Error ? failure.message : "Unknown error.";
      setStatus(
        failure instanceof AlreadyHandledError
          ? { status: "handled", error: message }
          : { status: "pending", error: message }, // the user can try again
      );
    },
    [updateChat, streamReply],
  );

  return { chats, loading, pendingChatIds, createChat, sendMessage, confirmBooking };
}
