import Anthropic from "@anthropic-ai/sdk";
import express from "express";

import { runAgent, type AgentEvent } from "./agent/agent.ts";
import { onModelUsage, providerName } from "./agent/provider.ts";
import { connectTravelTools } from "./agent/mcp-tools.ts";
import { teamAgent } from "./agent/team.ts";
import { travelAgent } from "./agent/travel-agent.ts";
import {
  appendMessages,
  listChats,
  loadMessages,
  saveChat,
} from "./db/chat-store.ts";
import { toMessageViews } from "./db/chat-view.ts";

const PORT = Number(process.env.PORT ?? 3001);

interface ChatRequestMessage {
  role: "user" | "assistant";
  text: string;
}

const travelTools = await connectTravelTools();

const app = express();
app.use(express.json({ limit: "1mb" }));

function toApiMessages(
  messages: ChatRequestMessage[],
): Anthropic.MessageParam[] {
  // The API requires the conversation to start with a user turn, so drop the
  // assistant greeting(s) the UI shows before the user's first message.
  const firstUser = messages.findIndex((m) => m.role === "user");
  if (firstUser === -1) return [];
  return messages
    .slice(firstUser)
    .filter((m) => m.text.trim())
    .map((m) => ({ role: m.role, content: m.text }));
}

app.get("/api/chats", (_req, res) => {
  res.json(
    listChats().map((chat) => ({
      id: chat.id,
      title: chat.title,
      messages: toMessageViews(loadMessages(chat.id)),
    })),
  );
});

app.post("/api/chat", async (req, res) => {
  const body = req.body as {
    chatId?: string;
    title?: string;
    messages?: ChatRequestMessage[];
  };
  const chatId = typeof body.chatId === "string" ? body.chatId : undefined;
  const textHistory = toApiMessages(
    Array.isArray(body.messages) ? body.messages : [],
  );
  const question = textHistory.at(-1);
  if (!question || question.role !== "user") {
    res.status(400).json({ error: "No user message." });
    return;
  }

  // The database keeps the full history, tool calls included. A chat that is
  // not in the database yet starts from the text history the browser sent.
  const saved = chatId ? loadMessages(chatId) : [];
  const messages = saved.length > 0 ? [...saved, question] : textHistory;
  const saveNewMessages = () => {
    if (!chatId) return;
    saveChat(chatId, body.title ?? "Conversation");
    appendMessages(chatId, messages.slice(saved.length));
  };

  // Newline-delimited JSON events: {type:"text"|"error"|"done", ...}
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  const send = (event: Record<string, unknown>) =>
    res.write(JSON.stringify(event) + "\n");

  try {
    const onEvent = (event: AgentEvent) => send(event);

    const mode = process.env.AGENT_MODE;
    const agent =
      mode === "team" || mode === "handoff"
        ? await teamAgent(
            travelTools,
            onEvent,
            typeof question.content === "string" ? question.content : "",
            mode === "handoff",
          )
        : await travelAgent(travelTools);
    await runAgent(agent, messages, onEvent);
    saveNewMessages();
    send({ type: "done" });
  } catch (error) {
    console.error("Agent error:", error);
    const message =
      error instanceof Anthropic.AuthenticationError
        ? "The server has no valid Claude credentials."
        : "Agent failed to complete the response.";
    send({ type: "error", message });
  } finally {
    res.end();
  }
});

onModelUsage((usage) => {
  console.log(
    `[${usage.model}] ${usage.inputTokens} in, ${usage.outputTokens} out, $${usage.costUsd.toFixed(5)}`,
  );
});

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT} (${providerName()})`);
});
